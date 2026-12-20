import { begin, check, visible, takeTurn, timeOut } from './engine.mjs'
import {
  types,
  titles,
  other,
  bots,
  rand,
  quickText,
  cardRank,
  cardSuit,
  countCards,
  gestures,
  sum,
  coinsText,
} from '../lib/rules.mjs'
import { asInt, person, byId, atomic, canModerate } from './db.mjs'
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const code = () => Array.from({ length: 10 }, () => alphabet[rand(alphabet.length)]).join('')
const still = (r) => ['waiting', 'playing'].includes(r.status)
export const roomCode = (v) => {
  const id = byId(v).toUpperCase().replace(/[\s-]/gu, '')
  check(/^[A-HJ-NP-Z2-9]{10}$/.test(id), 'Код стола состоит из 10 символов.')
  return id
}
const pastPlayer = (player, id) =>
  player ? person(player) : id ? { id, name: 'Бывший игрок', face: 0, removed: true } : null
export const roomInfo = (r, a, b) => ({
  id: r.id,
  game: r.game,
  stake: r.stake,
  status: r.status,
  hidden: !!r.hidden,
  bot: !!r.bot,
  created: r.created,
  updated: r.updated,
  until: r.until,
  seconds: r.seconds,
  rev: r.rev,
  outcome: r.outcome,
  reason: r.reason,
  a: pastPlayer(a, r.a),
  b: r.bot ? { ...bots[r.game], id: 'bot', bot: true } : pastPlayer(b, r.b),
})
export function roomView(r, p, a, b) {
  const side = r.a === p.id ? 'a' : r.b === p.id ? 'b' : null
  check(side, 'Доступ только для участников стола.', 403)
  const s = JSON.parse(r.data)
  const game = visible(s, side, r.status === 'done')
  return {
    ...roomInfo(r, a, b),
    side,
    state: game,
    cheers: s?.cheers || [],
    invite: s?.invite || null,
    events: r.status === 'done' ? s?.events || [] : [],
  }
}
// Record only server-confirmed moves. The transcript is inaccessible until settlement.
const event = (s, at, by, text) => {
  ;(s.events ??= []).push({ at, by, text })
}
const cardsText = (hand) =>
  hand.map((card) => cardRank(card) + cardSuit(card)).join(' ') + ' · ' + countCards(hand)
function beginDuel(game, now) {
  const s = begin(game)
  if (game === 'cards') for (const by of ['a', 'b']) event(s, now, by, 'Раздача · ' + cardsText(s.hands[by]))
  if (game === 'xo') event(s, now, s.x, 'Играет за X и ходит первым')
  return s
}
function record(s, side, move, previousRounds, now) {
  if (s.game === 'cards')
    event(s, now, side, (move.kind === 'hit' ? 'Ещё карта' : 'Стоп') + ' · ' + cardsText(s.hands[side]))
  else if (s.game === 'sea') {
    if (move.kind === 'deploy' && !s.last) event(s, now, side, 'Флот готов')
    else {
      const hits = { miss: 'мимо', hit: 'попадание', sunk: 'потоплен' }
      event(s, now, side, s.last.label + ' · ' + hits[s.last.hit])
    }
  } else if (s.game === 'xo') {
    event(s, now, side, (s.x === side ? 'X' : 'O') + ' · ' + 'АБВ'[s.last % 3] + (1 + Math.floor(s.last / 3)))
  } else if (s.rounds.length > previousRounds) {
    // Record both choices together, never a choice awaiting its opponent.
    const row = s.rounds.at(-1)
    for (const by of ['a', 'b']) {
      const value = s.game === 'dice' ? row[by].join(' + ') + ' = ' + sum(row[by]) : gestures[row[by]]
      event(s, now, by, 'Раунд ' + s.rounds.length + ' · ' + value)
    }
  }
}
export const readMembers = async (db, rows) => {
  const ids = [...new Set(rows.flatMap((r) => [r.a, r.b]).filter(Boolean))]
  const players = []
  while (ids.length) {
    const slice = ids.splice(0, 75)
    players.push(
      ...(await db.all(
        'SELECT id,name,face,wins,losses,draws,score FROM players WHERE id IN (' +
          slice.map(() => '?').join(',') +
          ')',
        ...slice,
      )),
    )
  }
  return new Map(players.map((p) => [p.id, p]))
}
export async function roomList(db, rows) {
  const members = await readMembers(db, rows)
  return rows.map((r) => roomInfo(r, members.get(r.a), members.get(r.b)))
}
export const summaryCols =
  'id,game,stake,hidden,bot,a,b,status,created,updated,until,seconds,rev,outcome,reason'
export async function settlement(tx, r, outcome, reason, game) {
  check(still(r), 'Партия уже завершена.', 409)
  const a = await tx.player(r.a),
    b = r.b ? await tx.player(r.b) : null
  const voided = outcome === 'void'
  const draw = outcome === 'draw'
  const title = titles[r.game]
  const invite = r.status === 'waiting' && JSON.parse(r.data)?.invite
  if (invite) {
    tx.add(
      "UPDATE notices SET kind='info',link='',seen=1,message=? WHERE pid=? AND link=? AND kind='invite'",
      'Вызов на реванш закрыт. ' + reason + '.',
      invite,
      r.id,
    )
  }
  for (const [p, side] of [
    [a, 'a'],
    [b, 'b'],
  ]) {
    if (!p) continue
    check(p.active === r.id, 'Состояние стола изменилось.', 409)
    const won = outcome === side
    const updates = { active: null }
    const rated = !voided && !r.bot
    if (rated) {
      if (draw) updates.draws = p.draws + 1
      else if (won) updates.wins = p.wins + 1
      else updates.losses = p.losses + 1
      updates.score = p.score + (won ? 3 : draw ? 1 : 0)
    }
    tx.change(p, updates)
    if (voided || draw) tx.money(p, r.stake, 'refund', r.id, title + ' · ' + reason)
    else if (won) tx.money(p, r.stake * 2, 'win', r.id, title + ' · выигрыш')
    if (!r.bot) {
      const text = voided ? 'Возврат' : draw ? 'Ничья' : won ? 'Победа' : 'Поражение'
      tx.notice(
        p.id,
        title +
          ' · ' +
          (voided && !r.stake ? 'Стол закрыт' : text) +
          '. ' +
          reason +
          (reason.match(/[.!?…]$/) ? '' : '.') +
          (r.stake
            ? ' ' +
              (draw || voided
                ? 'Ставка возвращена.'
                : won
                  ? 'Выигрыш · ' + coinsText(r.stake * 2) + '.'
                  : 'Ставка проиграна.')
            : ''),
        'room',
        r.id,
      )
    }
  }
  tx.update('rooms', r, {
    status: voided ? 'void' : 'done',
    outcome,
    reason,
    until: 0,
    updated: tx.now,
    ...(game ? { data: JSON.stringify(game) } : {}),
  })
}
async function advance(tx, r, s, restart = true) {
  if (s.outcome) return settlement(tx, r, s.outcome, s.reason, s)
  const until = restart
    ? tx.now + (s.phase === 'setup' ? Math.max(180, r.seconds) : r.seconds) * 1000
    : r.until
  tx.update('rooms', r, { status: 'playing', data: JSON.stringify(s), updated: tx.now, until })
}
export async function expire(db, id) {
  return atomic(db, async (tx) => {
    const r = await tx.read('rooms', id)
    if (!r || !still(r) || tx.now < r.until) return false
    const timeout =
      r.status === 'waiting'
        ? { outcome: 'void', reason: 'Истекло время ожидания' }
        : timeOut(JSON.parse(r.data))
    await settlement(tx, r, timeout.outcome, timeout.reason)
    return true
  })
}
export async function sweep(db, limit = 3) {
  const rows = await db.all(
    "SELECT id FROM rooms WHERE status IN ('waiting','playing') AND until<=? ORDER BY until LIMIT ?",
    Date.now(),
    limit,
  )
  for (const row of rows) await expire(db, row.id)
}
function available(p) {
  check(!p.ban, 'Доступ к играм приостановлен.', 403)
  check(!p.active, 'У вас уже есть открытый стол. Сначала завершите текущую партию.', 409, 'active')
}
function allow(cfg, game, stake) {
  check(!cfg.paused, 'Открытие новых игр временно приостановлено.', 409)
  check(types.includes(game) && !cfg.disabled.includes(game), 'Эта игра временно недоступна.', 409)
  check(!stake || (cfg.stakes && stake <= cfg.maxStake), 'Ставка превышает действующий лимит.', 409)
}
async function join(tx, p, id, cfg) {
  const r = await tx.read('rooms', id)
  check(
    r && r.status === 'waiting' && r.until > tx.now,
    'Стол уже занят, закрыт или код неверен.',
    409,
    'occupied',
  )
  check(r.a !== p.id, 'Нужен другой игрок.')
  const wait = JSON.parse(r.data)
  check(!wait?.invite || wait.invite === p.id, 'Это персональное приглашение для другого игрока.', 403)
  allow(cfg, r.game, r.stake)
  const host = await tx.player(r.a)
  check(!host.ban && host.active === id, 'Создатель стола недоступен.', 409)
  if (wait?.invite)
    tx.add(
      "UPDATE notices SET kind='room',seen=1,message=? WHERE pid=? AND link=? AND kind='invite'",
      'Вызов на реванш принят. ' + titles[r.game] + '.',
      p.id,
      r.id,
    )
  tx.change(p, { active: id })
  tx.money(p, -r.stake, 'stake', id, titles[r.game] + ' · ставка')
  tx.update('rooms', r, { b: p.id })
  await advance(tx, r, beginDuel(r.game, tx.now))
  return { roomId: id }
}
export async function table(tx, p, b) {
  available(p)
  const cfg = await tx.config()
  if (b.op === 'join') return join(tx, p, roomCode(b.id), cfg)
  const rematch = b.op === 'rematch'
  let recipient, previous, stored
  if (rematch) {
    previous = await tx.read('rooms', roomCode(b.id))
    check(
      previous && previous.status === 'done' && !previous.bot && (p.id === previous.a || p.id === previous.b),
      'Реванш доступен только участникам завершённой партии.',
      403,
    )
    stored = JSON.parse(previous.data)
    if (stored.replay) {
      const current = await tx.read('rooms', stored.replay)
      if (current?.status === 'waiting' && current.until > tx.now) {
        check(current.a !== p.id, 'Приглашение уже отправлено.', 409)
        return join(tx, p, current.id, cfg)
      }
      check(!current || current.updated < tx.now - 30000, 'Новый вызов можно отправить через 30 секунд.', 429)
    }
    recipient = await tx.player(previous.a === p.id ? previous.b : previous.a)
    check(!recipient.ban && !recipient.active, 'Соперник занят или недоступен.', 409)
    b = { ...b, game: previous.game, stake: previous.stake }
  }
  const bot = b.op === 'practice',
    quick = b.op === 'quick',
    hidden = rematch || (b.hidden === true && !bot && !quick)
  const stake = bot ? 0 : asInt(b.stake, 0, 1000000)
  check(bot || p.coins >= stake, 'Не хватает монет. Отправьте запрос на пополнение.', 409, 'funds')
  let game = b.game
  if (quick) {
    const pool = types.filter((t) => !cfg.disabled.includes(t) && (game === 'any' || t === game))
    check(pool.length, 'Нет доступных игр.')
    const eligible =
      "status='waiting' AND hidden=0 AND bot=0 AND stake=? AND game IN (" +
      pool.map(() => '?').join(',') +
      ') AND until>?'
    const args = [stake, ...pool, tx.now]
    const found = await tx.db.one(
      'SELECT id FROM rooms WHERE ' + eligible + ' ORDER BY created LIMIT 1',
      ...args,
    )
    if (found) return join(tx, p, found.id, cfg)
    tx.guard('NOT EXISTS(SELECT 1 FROM rooms WHERE ' + eligible + ')', ...args)
    game = pool[rand(pool.length)]
  }
  allow(cfg, game, stake)
  check(tx.now - p.last_room >= 1000, 'Слишком часто. Подождите секунду.', 429)
  const id = code()
  const state = bot ? begin(game, true) : rematch ? { invite: recipient.id } : null
  const until = bot
    ? tx.now + 1000 * (game === 'sea' ? Math.max(180, cfg.seconds) : cfg.seconds)
    : tx.now + cfg.waitMinutes * 60000
  tx.add(
    'INSERT INTO rooms(id,game,stake,hidden,bot,a,status,data,created,updated,until,seconds) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
    id,
    game,
    stake,
    Number(hidden || bot),
    Number(bot),
    p.id,
    bot ? 'playing' : 'waiting',
    JSON.stringify(state),
    tx.now,
    tx.now,
    until,
    cfg.seconds,
  )
  tx.change(p, { active: id, last_room: tx.now })
  tx.money(p, -stake, 'stake', id, titles[game] + ' · ставка')
  if (rematch) {
    tx.update('rooms', previous, { data: JSON.stringify({ ...stored, replay: id }) })
    tx.notice(
      recipient.id,
      p.name +
        ' приглашает на реванш в «' +
        titles[game] +
        '». ' +
        (stake ? 'Ставка · ' + coinsText(stake) + '.' : 'Без ставки.'),
      'invite',
      id,
    )
  }
  if (state?.outcome) {
    // A natural 21 for both players is possible on the very first deal.
    tx.change(p, { active: null })
    tx.add(
      "UPDATE rooms SET status='done',outcome=?,reason=?,until=0 WHERE id=?",
      state.outcome,
      state.reason,
      id,
    )
  }
  return { roomId: id }
}
export async function play(tx, p, b) {
  const id = roomCode(b.id)
  const r = await tx.read('rooms', id)
  check(r && still(r), 'Партия уже завершена.', 409, 'ended')
  if (b.op === 'refuse') {
    check(r.status === 'waiting' && JSON.parse(r.data)?.invite === p.id, 'Приглашение уже недоступно.', 409)
    await settlement(tx, r, 'void', 'Соперник отклонил вызов')
    return { ok: true }
  }
  if (b.op === 'void') {
    check(canModerate(p), 'Недостаточно прав.', 403)
    check(
      p.role === 'owner' || (p.id !== r.a && p.id !== r.b),
      'Свою партию нельзя отменить через панель управления. Обратитесь к другому сотруднику.',
      403,
    )
    check(!r.bot, 'Тренировку закрывает сам игрок.')
    const reason = b.reason
    await settlement(tx, r, 'void', 'Отменено администрацией. ' + reason)
    tx.log(p, 'void', r.id, reason)
    return { ok: true }
  }
  check(p.active === id && (r.a === p.id || r.b === p.id), 'Партия недоступна.', 403)
  if (r.status === 'waiting') {
    check(b.op === 'cancel', 'Ожидайте соперника.')
    await settlement(tx, r, 'void', 'Стол закрыт создателем')
    return { roomId: id }
  }
  check(r.until > tx.now, 'Время на ход истекло.', 409, 'ended')
  const side = r.a === p.id ? 'a' : 'b'
  const s = JSON.parse(r.data)
  if (b.op === 'resign') {
    await settlement(tx, r, r.bot ? 'void' : other(side), r.bot ? 'Тренировка остановлена' : 'Игрок сдался')
  } else if (b.op === 'cheer') {
    check(!r.bot, 'Доступно только в игре с соперником.')
    const pick = asInt(b.pick, 0, quickText.length - 1)
    const prev = s.cheers || []
    check(
      !prev.some((item) => item.side === side && item.time > tx.now - 3000),
      'Подождите три секунды.',
      429,
    )
    s.cheers = [...prev.slice(-9), { side, pick, time: tx.now }]
    tx.update('rooms', r, { data: JSON.stringify(s) })
  } else {
    check(b.op === 'move', 'Стол уже занят.', 409)
    // Concurrent choices for a simultaneous round are accepted independently. A late retry
    // cannot count as a move in the next round.
    if (['dice', 'rps'].includes(r.game)) check(b.round === s.rounds.length, 'Раунд уже завершён.', 409)
    else if (r.game === 'sea' && s.phase === 'setup')
      check(b.move?.kind === 'deploy', 'Сначала расставьте флот.')
    else if (r.game === 'cards') check(b.hand === s.hands[side].length, 'Количество карт изменилось.', 409)
    else check(b.step === s.step, 'На поле уже другой ход.', 409)
    const oldRounds = s.rounds?.length || 0
    takeTurn(s, side, b.move, !!r.bot)
    if (!r.bot) record(s, side, b.move, oldRounds, tx.now)
    const restart = !!s.turn || s.rounds?.length > oldRounds || (!!r.bot && r.game === 'cards')
    await advance(tx, r, s, restart)
  }
  return { roomId: id }
}
