import { check, Failure } from './engine.mjs'
import {
  uid,
  hash,
  identity,
  dbAccess,
  atomic,
  readConfig,
  me,
  profile,
  asInt,
  byId,
  canModerate,
  canManage,
  line,
} from './db.mjs'
import { adminData, inspect, protocol, govern, finance, report } from './admin.mjs'
import {
  roomCode,
  roomList,
  roomView,
  summaryCols,
  readMembers,
  table,
  play,
  expire,
  sweep,
} from './matches.mjs'
import { types } from '../lib/rules.mjs'

const output = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  })
const limit = 12288
async function readBody(req) {
  check(req.method === 'POST', 'Для API используйте POST.', 405)
  const origin = req.headers.get('Origin')
  check(
    (!origin || origin === new URL(req.url).origin) &&
      req.headers.get('X-Duel') === '1' &&
      !['cross-site', 'same-site'].includes(req.headers.get('Sec-Fetch-Site')),
    'Недоступный источник запроса.',
    403,
  )
  check(/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type') || ''), 'Нужны данные JSON.', 415)
  check(Number(req.headers.get('Content-Length') || 0) <= limit, 'Запрос слишком большой.', 413)
  const stream = req.body?.getReader()
  check(stream, 'Отсутствуют данные.')
  const bytes = new Uint8Array(limit)
  let length = 0
  for (;;) {
    const { value, done } = await stream.read()
    if (done) break
    check(length + value.length <= limit, 'Запрос слишком большой.', 413)
    bytes.set(value, length)
    length += value.length
  }
  let b
  try {
    b = JSON.parse(new TextDecoder().decode(bytes.subarray(0, length)))
  } catch {
    check(false, 'Не удалось прочитать запрос.')
  }
  check(b && typeof b === 'object' && typeof b.op === 'string', 'Неизвестный формат.')
  return b
}
async function account(db, auth, now) {
  if (!auth.auth) return null
  let player = await db.one('SELECT * FROM players WHERE auth=?', auth.auth)
  if (!player && auth.guest && auth.signed) {
    const old = await db.one("SELECT * FROM players WHERE auth=? AND kind='guest'", auth.guest)
    if (old) {
      try {
        await db.run(
          "UPDATE players SET kind='member',auth=?,rev=rev+1 WHERE id=? AND auth=? AND kind='guest'",
          auth.auth,
          old.id,
          auth.guest,
        )
      } catch (e) {
        if (!/players.auth/.test(e.message)) throw e
      }
      player = await db.one('SELECT * FROM players WHERE auth=?', auth.auth)
    }
  }
  if (!player) return null
  if ((auth.root && player.role !== 'owner') || (!auth.root && player.role === 'owner')) {
    const role = auth.root ? 'owner' : 'player'
    await db.run('UPDATE players SET role=?,rev=rev+1 WHERE id=? AND auth=?', role, player.id, auth.auth)
    player = await db.one('SELECT * FROM players WHERE auth=?', auth.auth)
  }
  if (!player) return null
  if (player.active) {
    const expireAt = await db.one('SELECT until,status FROM rooms WHERE id=?', player.active)
    if (expireAt && expireAt.until <= now) {
      await expire(db, player.active)
      player = await db.one('SELECT * FROM players WHERE auth=?', auth.auth)
    }
  }
  if (player && player.seen < now - 18000) {
    await db.run('UPDATE players SET seen=? WHERE id=? AND seen<?', now, player.id, now - 18000)
    player.seen = now
  }
  return player
}
async function register(db, req, auth, b, now) {
  check(
    auth.auth,
    'Чтобы создать профиль, разрешите хранение данных или войдите через ChatGPT.',
    401,
    'signin',
  )
  const source = await hash(
    'player:' + Math.floor(now / 86400000) + ':' + (req.headers.get('CF-Connecting-IP') || auth.auth),
  )
  return atomic(db, async (tx) => {
    const cfg = await tx.config()
    check(auth.root || cfg.registrations, 'Создание профилей временно закрыто.', 403)
    const { name, slug, face } = profile(b)
    if (await db.one('SELECT id FROM players WHERE auth=?', auth.auth)) return { ok: true }
    if (!auth.signed) {
      const n = await db.one("SELECT count(*) AS n FROM players WHERE source=? AND kind='guest'", source)
      check(n.n < 25, 'Достигнут лимит гостевых профилей за день. Войдите через ChatGPT.', 429)
      tx.guard("(SELECT count(*) FROM players WHERE source=? AND kind='guest')<25", source)
    }
    const id = uid()
    tx.add(
      'INSERT INTO players(id,auth,kind,name,slug,face,role,created,seen,source) VALUES(?,?,?,?,?,?,?,?,?,?)',
      id,
      auth.auth,
      auth.signed ? 'member' : 'guest',
      name,
      slug,
      face,
      auth.root ? 'owner' : 'player',
      now,
      now,
      source,
    )
    if (auth.root) tx.log({ id }, 'owner', id, 'Вход владельца клуба')
    return { ok: true }
  })
}
async function view(db, auth, p, now, b) {
  const page = b.page
  const config = await readConfig(db)
  const result = { now, signed: auth.signed, isOwner: auth.root, me: me(p), config }
  const q = db.q
  if (page === 'admin' && !canModerate(p)) {
    const [stats, tables, games] = await db.batch([
      q(
        "SELECT count(*) AS users, count(*) FILTER(WHERE seen>=? AND ban='') AS online FROM players",
        now - 60000,
      ),
      q(
        "SELECT count(*) AS tables FROM rooms WHERE bot=0 AND hidden=0 AND status IN ('waiting','playing') AND until>?",
        now,
      ),
      q("SELECT game,count(*) AS n FROM rooms WHERE status='done' AND bot=0 GROUP BY game"),
    ])
    result.overview = { ...stats[0], ...tables[0], games, played: games.reduce((t, g) => t + g.n, 0) }
  }
  if (p) {
    const [pending, newNotes, alerts] = await db.batch([
      q('SELECT id,amount,created FROM requests WHERE pending=?', p.id),
      q('SELECT count(*) AS total FROM notices WHERE pid=? AND seen=0', p.id),
      q('SELECT * FROM notices WHERE pid=? ORDER BY created DESC,rowid DESC LIMIT 25', p.id),
    ])
    result.pending = pending[0] || null
    result.unread = newNotes[0].total
    result.alerts = alerts
  }
  if (canModerate(p)) {
    const queues = await db.one(
      "SELECT (SELECT count(*) FROM reports WHERE status='pending') AS reports,(SELECT count(*) FROM requests WHERE status='pending') AS requests",
    )
    result.attention = queues.reports + (canManage(p) ? queues.requests : 0)
  }
  if (page === 'home') {
    const [online, waiting] = await db.batch([
      q("SELECT count(*) AS total FROM players WHERE seen>=? AND ban=''", now - 60000),
      q(
        'SELECT ' +
          summaryCols +
          " FROM rooms WHERE hidden=0 AND bot=0 AND status='waiting' AND until>? ORDER BY created DESC LIMIT 120",
        now,
      ),
    ])
    result.online = online[0].total
    result.open = await roomList(db, waiting)
  }
  if (page === 'leaders') {
    const game = b.game
    if (types.includes(game)) {
      const standings = `WITH matches AS (
      SELECT a AS pid,'a' AS side,outcome FROM rooms WHERE status='done' AND bot=0 AND game=?
      UNION ALL SELECT b,'b',outcome FROM rooms WHERE status='done' AND bot=0 AND game=?),
    totals AS (SELECT pid,count(*) FILTER (WHERE side=outcome) AS wins,count(*) FILTER (WHERE outcome='draw') AS draws,count(*) AS n FROM matches GROUP BY pid)
    SELECT p.id,p.name,p.face,t.wins,t.draws,t.n-t.wins-t.draws AS losses,t.wins*3+t.draws AS score FROM totals t JOIN players p ON p.id=t.pid WHERE p.ban='' ORDER BY score DESC,t.wins DESC,losses,p.id LIMIT 100`
      result.leaders = await db.all(standings, game, game)
    } else
      result.leaders = await db.all(
        "SELECT id,name,face,wins,draws,losses,score FROM players WHERE wins+draws+losses>0 AND ban='' ORDER BY score DESC,wins DESC,losses,id LIMIT 100",
      )
  }
  if (!p) return result
  if (page === 'history' || page === 'wallet') {
    const offset = asInt(b.offset || 0, 0, 500000)
    if (page === 'history') {
      const mode = b.mode === 'training' ? ' AND bot=1' : b.mode === 'players' ? ' AND bot=0' : ''
      const more = types.includes(b.game) ? ' AND game=?' : ''
      const sql = ' FROM rooms WHERE (a=? OR b=?)' + mode + more
      const args = [p.id, p.id, ...(more ? [b.game] : [])]
      const [stats, data] = await db.batch([
        q('SELECT count(*) AS total' + sql, ...args),
        q('SELECT ' + summaryCols + sql + ' ORDER BY updated DESC LIMIT 20 OFFSET ?', ...args, offset),
      ])
      result.history = { rows: await roomList(db, data), total: stats[0].total, offset }
    } else {
      const [reserved, requests, ledger, stats, reports] = await db.batch([
        q('SELECT stake FROM rooms WHERE id=?', p.active || '-'),
        q(
          'SELECT id,note,amount,paid,status,reply,created,closed FROM requests WHERE pid=? ORDER BY created DESC LIMIT 30',
          p.id,
        ),
        q(
          'SELECT * FROM ledger WHERE pid=? ORDER BY created DESC,rowid DESC LIMIT 25 OFFSET ?',
          p.id,
          offset,
        ),
        q('SELECT count(*) AS total FROM ledger WHERE pid=?', p.id),
        q(
          'SELECT id,room,note,status,reply,created,closed FROM reports WHERE pid=? ORDER BY created DESC LIMIT 20',
          p.id,
        ),
      ])
      result.wallet = {
        reserved: reserved[0]?.stake || 0,
        requests,
        ledger,
        total: stats[0].total,
        offset,
        reports,
      }
    }
  }
  if (page === 'admin' && canModerate(p)) {
    await sweep(db, 2)
    result.admin = await adminData(db, p, b, now)
  }
  return result
}
async function eraseGuest(tx, p, b) {
  check(
    p.kind === 'guest' && p.role === 'player' && p.name === b.confirm,
    'Укажите точный ник своего гостевого профиля.',
    403,
  )
  check(!p.active && !p.coins, 'Закройте активный стол. Профиль с монетами нельзя удалить.', 409)
  const condition = `NOT EXISTS(SELECT 1 FROM ledger WHERE pid=?) AND NOT EXISTS(SELECT 1 FROM requests WHERE pid=? AND status!='cancelled')
   AND NOT EXISTS(SELECT 1 FROM reports WHERE pid=? OR opponent=?) AND NOT EXISTS(SELECT 1 FROM audit WHERE ref=?)
   AND NOT EXISTS(SELECT 1 FROM notices n JOIN rooms r ON r.id=n.link WHERE n.pid=? AND n.kind='invite' AND r.status='waiting' AND r.until>?)`
  const args = [p.id, p.id, p.id, p.id, p.id, p.id, tx.now]
  const permitted = await tx.db.one('SELECT ' + condition + ' AS ok', ...args)
  check(
    permitted.ok,
    'Проверьте приглашения на реванш. Удаление недоступно при наличии операций с монетами, обращений или решений администрации.',
    409,
  )
  tx.guard(condition, ...args)
  tx.add('DELETE FROM players WHERE id=?', p.id)
  for (const name of ['actions', 'requests', 'notices']) tx.add('DELETE FROM ' + name + ' WHERE pid=?', p.id)
  tx.add(
    `DELETE FROM rooms WHERE (a=? OR b=?) AND status IN ('void','done') AND stake=0
   AND NOT EXISTS(SELECT 1 FROM players WHERE id=rooms.a OR id=rooms.b)`,
    p.id,
    p.id,
  )
  return { ok: true }
}
async function dispatch(req, env) {
  const b = await readBody(req)
  const now = Date.now(),
    db = dbAccess(env.DB)
  const auth = await identity(req, env)
  let p = await account(db, auth, now)
  if (b.op === 'sync') return view(db, auth, p, now, b)
  if (b.op === 'register') {
    if (!p) await register(db, req, auth, b, now)
    p = await account(db, auth, now)
    return { me: me(p), signed: auth.signed }
  }
  if (b.op === 'lookup') {
    const id = roomCode(b.id)
    const r = await db.one(
      'SELECT ' + summaryCols + ",data FROM rooms WHERE id=? AND status='waiting' AND until>?",
      id,
      now,
    )
    check(r, 'Стол закрыт, занят или код введён неверно.', 404)
    const wait = JSON.parse(r.data)
    check(
      !wait?.invite || wait.invite === p?.id || r.a === p?.id,
      'Этот вызов адресован другому игроку.',
      403,
    )
    return { match: { ...(await roomList(db, [r]))[0], personal: !!wait?.invite } }
  }
  check(p, 'Войдите или создайте игровой профиль.', 401, 'signin')
  if (b.op === 'room') {
    let r = await db.one('SELECT * FROM rooms WHERE id=?', roomCode(b.id))
    check(r && (r.a === p.id || r.b === p.id), 'Игра не найдена в вашем профиле.', 404)
    const by = await readMembers(db, [r])
    const room = roomView(r, p, by.get(r.a), by.get(r.b))
    const invite = r.status === 'done' && JSON.parse(r.data)?.replay
    if (invite) {
      const current = await db.one(
        "SELECT a FROM rooms WHERE id=? AND status='waiting' AND until>?",
        invite,
        now,
      )
      if (current && current.a !== p.id) room.rematch = invite
    }
    return {
      room,
      now,
      me: me(p),
      ...(b.meta ? { meta: await view(db, auth, p, now, { page: 'room' }) } : {}),
    }
  }
  if (b.op === 'seen') {
    if (b.id) await db.run('UPDATE notices SET seen=1 WHERE pid=? AND seen=0 AND id=?', p.id, byId(b.id))
    else
      await db.run(
        'UPDATE notices SET seen=1 WHERE pid=? AND seen=0 AND created<=?',
        p.id,
        asInt(b.before, 0, now + 60000),
      )
    return { ok: true }
  }
  if (b.op === 'inspect') return inspect(db, p, b)
  if (b.op === 'protocol') return protocol(db, p, b)
  return atomic(db, async (tx) => {
    const actor = await tx.player(p.id)
    check(
      actor.auth === auth.auth && (!actor.ban || ['report', 'withdraw'].includes(b.op)),
      'Доступ приостановлен. ' + actor.ban,
      403,
    )
    check(actor.role !== 'owner' || auth.root, 'Проверьте вход владельца.', 403)
    check(typeof b.requestId === 'string' && /^[a-f0-9]{32}$/.test(b.requestId), 'Отсутствует ID действия.')
    const key = p.id + '.' + b.requestId
    if (await db.one('SELECT id FROM actions WHERE id=?', key)) return { duplicate: true }
    tx.add('INSERT INTO actions(id,pid,created) VALUES(?,?,?)', key, p.id, now)
    if (Math.random() < 0.05)
      tx.add(
        'DELETE FROM actions WHERE id IN (SELECT id FROM actions WHERE created<? LIMIT 200)',
        now - 2 * 86400000,
      )
    if (b.op === 'erase') return eraseGuest(tx, actor, b)
    if (b.op === 'edit') {
      const settings = profile(b)
      tx.change(actor, settings)
      return { ok: true }
    }
    if (['create', 'quick', 'join', 'practice', 'rematch'].includes(b.op)) return table(tx, actor, b)
    if (['move', 'resign', 'cancel', 'cheer', 'void', 'refuse'].includes(b.op)) {
      if (b.op === 'void') b.reason = line(b.reason, 3)
      return play(tx, actor, b)
    }
    if (['request', 'approve', 'decline', 'withdraw'].includes(b.op)) return finance(tx, actor, b)
    if (b.op === 'report') return report(tx, actor, b)
    return govern(tx, actor, b)
  })
}
export async function api(req, env) {
  try {
    return output(await dispatch(req, env))
  } catch (e) {
    if (e instanceof Failure) return output({ message: e.message, code: e.code }, e.status)
    // Keep request data and account details out of diagnostics.
    console.error('Duel storage error', String(e.message).split(':').slice(0, 2).join(':').slice(0, 100))
    return output(
      { message: 'Сервис временно недоступен. Проверьте соединение и обновите данные.', code: 'storage' },
      503,
    )
  }
}
