import { check } from './engine.mjs'
import { coinsText } from '../lib/rules.mjs'
import { canModerate, canManage, owner, asInt, line, byId, uid, settings, me, readConfig } from './db.mjs'
import { roomList, summaryCols, roomCode } from './matches.mjs'
export const trimmedPlayer = 'id,kind,name,face,role,ban,coins,active,wins,losses,draws,score,created,seen'
const day = 86400000
export async function finance(tx, p, b) {
  if (b.op === 'request') {
    const cfg = await tx.config()
    const amount = asInt(b.amount, 1, cfg.maxRequest)
    const note = line(b.note || '')
    check(
      tx.now - p.last_request >= 30000,
      'Новый запрос можно отправить через 30 секунд после предыдущего.',
      429,
    )
    const req = uid()
    tx.add(
      "INSERT INTO requests(id,pid,amount,note,status,pending,created) VALUES(?,?,?,?,'pending',?,?)",
      req,
      p.id,
      amount,
      note,
      p.id,
      tx.now,
    )
    tx.change(p, { last_request: tx.now })
    return { id: req }
  }
  const cancel = b.op === 'withdraw'
  check(cancel || canManage(p), 'Доступ только для администратора.', 403)
  const request = await tx.read('requests', b.id)
  check(request && request.status === 'pending', 'Запрос уже обработан.', 409)
  if (cancel) check(request.pid === p.id, 'Чужой запрос.', 403)
  else check(['approve', 'decline'].includes(b.op), 'Неизвестное действие.')
  const player = await tx.player(request.pid)
  const paid = b.op === 'approve' ? asInt(b.amount, 1, request.amount) : 0
  const status = cancel ? 'cancelled' : paid ? 'approved' : 'rejected'
  const reply = cancel ? '' : line(b.reply || '', paid ? 0 : 3)
  if (paid) {
    check(!player.ban, 'Нельзя пополнить счёт заблокированного игрока.', 409)
    check(player.id !== p.id || owner(p), 'Свой запрос может одобрить только владелец.', 403)
    tx.money(player, paid, 'topup', request.id, reply || 'Запрос на пополнение')
  }
  tx.update('requests', request, { pending: null, actor: p.id, closed: tx.now, status, paid, reply })
  if (!cancel) {
    tx.notice(
      player.id,
      (paid ? 'Начислено ' + coinsText(paid) + '.' : 'Запрос отклонён.') + (reply ? ' ' + reply : ''),
      'wallet',
      'wallet',
    )
    tx.log(
      p,
      b.op,
      request.id,
      player.name + ' · ' + paid + ' из ' + request.amount + (reply ? ' · ' + reply : ''),
    )
  }
  return { ok: true }
}
export async function report(tx, p, b) {
  const r = await tx.read('rooms', roomCode(b.id))
  check(
    r && !r.bot && r.b && (p.id === r.a || p.id === r.b),
    'Обращение доступно только участникам онлайн-партии.',
    403,
  )
  check(tx.now - p.last_report >= 60000, 'Обращения можно отправлять раз в минуту.', 429)
  const note = line(b.note, 5, 500)
  const opponent = await tx.player(p.id === r.a ? r.b : r.a)
  tx.change(p, { last_report: tx.now })
  tx.add(
    "INSERT INTO reports(id,pid,room,opponent,note,status,created) VALUES(?,?,?,?,?,'pending',?)",
    uid(),
    p.id,
    r.id,
    opponent.id,
    note,
    tx.now,
  )
  return { ok: true }
}
export async function govern(tx, p, b) {
  check(canModerate(p), 'Недостаточно прав.', 403)
  const roleNames = { player: 'Игрок', admin: 'Администратор', mod: 'Модератор' }
  if (b.op === 'respond') {
    const r = await tx.read('reports', b.id)
    check(r && r.status === 'pending', 'Это обращение уже закрыто.', 409)
    check(![r.pid, r.opponent].includes(p.id) || owner(p), 'Спор должен разрешить другой сотрудник.', 403)
    const reply = line(b.reply, 3, 400)
    tx.update('reports', r, { status: 'closed', actor: p.id, closed: tx.now, reply })
    tx.notice(r.pid, 'Ответ по игре ' + r.room + ' · ' + reply, 'report', r.room)
    tx.log(p, b.op, r.id, r.room + ' · ' + reply)
  } else if (b.op === 'settings') {
    check(canManage(p), 'Недостаточно прав.', 403)
    const previous = await tx.config()
    check(b.config && previous.rev === b.config.rev, 'Настройки изменились. Откройте раздел заново.', 409)
    const next = settings(b.config)
    if (previous.rev === -1) tx.add("INSERT INTO config(id,data) VALUES('main',?)", JSON.stringify(next))
    else tx.add("UPDATE config SET data=?,rev=rev+1 WHERE id='main'", JSON.stringify(next))
    const diff = Object.keys(next).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(previous[k]))
    check(diff.length, 'Настройки уже сохранены.')
    const labels = {
      paused: 'Пауза',
      registrations: 'Регистрация',
      stakes: 'Ставки',
      maxStake: 'Макс. ставка',
      maxRequest: 'Макс. запрос',
      seconds: 'Время хода',
      waitMinutes: 'Ожидание',
      disabled: 'Отключены',
      banner: 'Объявление',
    }
    tx.log(
      p,
      'settings',
      'main',
      diff
        .map(
          (k) =>
            labels[k] +
            ' — ' +
            (typeof next[k] === 'boolean' ? (next[k] ? 'да' : 'нет') : String(next[k]) || 'нет'),
        )
        .join(' · '),
    )
  } else {
    const target = await tx.player(byId(b.pid))
    const log = (description) => tx.log(p, b.op, target.id, target.name + ' · ' + description)
    if (b.op === 'role') {
      check(
        owner(p) && target.role !== 'owner' && target.kind === 'member' && target.id !== p.id,
        'Сотрудником можно сделать только игрока с входом через ChatGPT. Роли назначает владелец.',
        403,
      )
      check(
        Object.hasOwn(roleNames, b.role) && !target.ban && target.role !== b.role,
        'Укажите новую роль активного игрока.',
      )
      const reason = line(b.reason, 3)
      tx.change(target, { role: b.role })
      tx.notice(target.id, 'Назначена роль «' + roleNames[b.role] + '».', 'info')
      log(roleNames[b.role] + ' · ' + reason)
    } else if (b.op === 'adjust') {
      check(canManage(p) && (target.role === 'player' || owner(p)), 'Недостаточно прав.', 403)
      check(!target.ban, 'Сначала разблокируйте профиль.')
      const amount = asInt(b.amount, -1000000, 1000000)
      check(amount !== 0, 'Укажите ненулевую сумму.')
      const reason = line(b.reason, 3)
      tx.money(target, amount, 'adjust', uid(), reason)
      tx.notice(
        target.id,
        'Корректировка баланса ' + (amount > 0 ? '+' : '') + amount + ' · ' + reason,
        'wallet',
        'wallet',
      )
      log((amount > 0 ? '+' : '') + amount + ' · ' + reason)
    } else if (b.op === 'block' || b.op === 'unblock') {
      check(
        target.id !== p.id && target.role !== 'owner' && (target.role === 'player' || owner(p)),
        'Доступ к профилю ограничен.',
        403,
      )
      const reason = line(b.reason, 3)
      check(b.op === 'block' ? !target.ban : !!target.ban, 'Статус игрока уже изменился.', 409)
      check(!target.active, 'Сначала отмените текущую партию и верните ставки.', 409)
      tx.change(target, { ban: b.op === 'block' ? reason : '' })
      tx.notice(
        target.id,
        (b.op === 'block' ? 'Игры приостановлены. ' : 'Доступ восстановлен. ') + reason,
        'info',
      )
      log(reason)
    } else if (b.op === 'message') {
      const msg = line(b.message, 2, 350)
      tx.notice(target.id, 'Администрация · ' + msg, 'info')
      log(msg)
    } else check(false, 'Неизвестная операция.', 404)
  }
  return { ok: true }
}
const playerStats =
  'p.id,p.kind,p.name,p.face,p.role,p.ban,p.active,p.wins,p.losses,p.draws,p.score,p.created,p.seen'
const pick = (val, allowed) => (allowed.includes(val) ? val : '')
export async function adminData(db, p, b, now) {
  check(canModerate(p), 'Войдите под аккаунтом сотрудника.', 403)
  const manager = canManage(p)
  const tab = b.tab || 'overview'
  const tabs = [
    'overview',
    'players',
    'tables',
    'reports',
    ...(manager ? ['requests', 'ledger', 'audit', 'settings'] : []),
  ]
  check(tabs.includes(tab), 'Раздел доступен только администратору.', 403)
  const q = db.q
  const counts = await db.one(
    "SELECT (SELECT count(*) FROM requests WHERE status='pending') AS requests,(SELECT count(*) FROM reports WHERE status='pending') AS reports,(SELECT count(*) FROM rooms WHERE status IN ('playing','waiting') AND until>? AND bot=0) AS tables",
    now,
  )
  if (!manager) delete counts.requests
  const base = { tab, counts }
  if (tab === 'overview') {
    const start = Math.floor(now / day) * day
    const [u, g, r, week, money] = await db.batch([
      q(
        "SELECT count(*) AS users,coalesce(sum(coins),0) AS coins,count(*) FILTER(WHERE seen>=?) AS online,count(*) FILTER(WHERE created>=?) AS newcomers,count(*) FILTER(WHERE ban!='') AS blocked FROM players",
        now - 60000,
        start,
      ),
      q(
        "SELECT game,count(*) AS games FROM rooms WHERE status='done' AND bot=0 GROUP BY game ORDER BY games DESC",
      ),
      q(
        "SELECT coalesce(sum(CASE WHEN status='playing' THEN 2*stake ELSE stake END),0) AS locked FROM rooms WHERE status IN ('waiting','playing')",
      ),
      q(
        "SELECT CAST(updated/86400000 AS INTEGER) AS day,count(*) AS games FROM rooms WHERE status='done' AND bot=0 AND updated>=? GROUP BY 1",
        start - day * 6,
      ),
      q(
        `SELECT
       coalesce(sum(paid) FILTER (WHERE closed>=?),0) AS issued,
       coalesce(sum(paid),0) AS granted,
       (SELECT coalesce(sum(delta),0) FROM ledger WHERE kind='adjust') AS adjusted,
       (SELECT coalesce(sum(delta),0) FROM ledger) AS recorded
      FROM requests WHERE status='approved'`,
        start,
      ),
    ])
    if (!manager) delete u[0].coins
    return { ...base, ...u[0], ...(manager ? { ...r[0], ...money[0] } : {}), games: g, week }
  }
  if (tab === 'settings') return { ...base, config: await readConfig(db) }
  const offset = asInt(b.offset || 0, 0, 1000000)
  const limit = 40
  const search = line(b.search || '', 0, 60).toLocaleLowerCase('ru')
  const cond = [],
    args = []
  let fields = '',
    from = '',
    order = ''
  const where = (sql, ...params) => {
    cond.push(sql)
    args.push(...params)
  }
  const match = (...fs) => {
    if (search)
      where('(' + fs.map((f) => 'instr(lower(' + f + '),?)>0').join(' OR ') + ')', ...fs.map(() => search))
  }
  const status = b.status
  if (tab === 'players') {
    fields = playerStats + (manager ? ',p.coins' : '')
    from = 'players p'
    order = 'p.created'
    match('p.slug', 'p.id')
    if (status === 'blocked') where("p.ban!=''")
    if (status === 'staff') where("p.role!='player'")
    if (status === 'online') where('p.seen>=?', now - 60000)
    if (status === 'member') where("p.kind='member'")
  } else if (tab === 'tables') {
    fields = summaryCols
      .split(',')
      .map((k) => 'r.' + k)
      .join(',')
    from = 'rooms r LEFT JOIN players p ON p.id=r.a LEFT JOIN players t ON t.id=r.b'
    order = 'r.updated'
    match('p.slug', 't.slug', 'r.id')
    if (pick(status, ['waiting', 'playing', 'done', 'void'])) where('r.status=?', status)
    if (status === 'active') where("r.status IN ('waiting','playing') AND r.bot=0")
    if (status === 'bot') where('r.bot=1')
    if (b.game) where('r.game=?', byId(b.game))
  } else {
    const audit = tab === 'audit',
      reports = tab === 'reports'
    fields =
      'r.*,p.name,p.face' + (reports ? ',t.name AS target' : tab === 'requests' ? ',p.coins,p.ban' : '')
    from =
      tab +
      ' r JOIN players p ON p.id=r.' +
      (audit ? 'actor' : 'pid') +
      (reports ? ' LEFT JOIN players t ON t.id=r.opponent' : '')
    order = 'r.created'
    match(
      'p.slug',
      'p.id',
      'r.id',
      ...(reports
        ? ['r.room', 't.slug', 'r.opponent']
        : audit
          ? ['r.ref']
          : tab === 'ledger'
            ? ['r.ref']
            : []),
    )
    if (status) where('r.' + (['ledger', 'audit'].includes(tab) ? 'kind' : 'status') + '=?', byId(status))
  }
  const tail = ' FROM ' + from + (cond.length ? ' WHERE ' + cond.join(' AND ') : '')
  const [stats, data] = await db.batch([
    q('SELECT count(*) AS total' + tail, ...args),
    q(
      'SELECT ' + fields + tail + ' ORDER BY ' + order + ' DESC,1 DESC LIMIT ? OFFSET ?',
      ...args,
      limit,
      offset,
    ),
  ])
  return {
    ...base,
    offset,
    limit,
    total: stats[0].total,
    rows: tab === 'tables' ? await roomList(db, data) : data,
  }
}
export async function inspect(db, p, b) {
  check(canModerate(p), 'Доступ закрыт.', 403)
  const id = byId(b.pid)
  const target = await db.one('SELECT ' + trimmedPlayer + ' FROM players WHERE id=?', id)
  check(target, 'Профиль не найден.', 404)
  const manager = canManage(p)
  const member = me(target)
  if (!manager) delete member.coins
  const rows = await db.all(
    'SELECT ' + summaryCols + ' FROM rooms WHERE a=? OR b=? ORDER BY updated DESC LIMIT 8',
    id,
    id,
  )
  return {
    player: { ...member, seen: target.seen },
    recent: await roomList(db, rows),
    ledger: manager
      ? await db.all('SELECT * FROM ledger WHERE pid=? ORDER BY created DESC,rowid DESC LIMIT 15', id)
      : [],
  }
}
export async function protocol(db, p, b) {
  check(canModerate(p), 'Доступ закрыт.', 403)
  const r = await db.one('SELECT * FROM rooms WHERE id=?', roomCode(b.id))
  check(r, 'Стол не найден.', 404)
  const [match] = await roomList(db, [r])
  const state = JSON.parse(r.data)
  const ledger = canManage(p)
    ? await db.all(
        "SELECT l.id,l.pid,l.delta,l.kind,l.created,p.name,p.face FROM ledger l JOIN players p ON p.id=l.pid WHERE l.ref=? AND l.kind IN ('stake','win','refund') ORDER BY l.created,l.rowid",
        r.id,
      )
    : []
  return { match, events: r.status === 'done' ? state?.events || [] : [], steps: state?.step || 0, ledger }
}
