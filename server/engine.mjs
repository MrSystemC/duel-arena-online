import {
  types,
  lines,
  arrange,
  other,
  rand,
  isFleet,
  around,
  sum,
  compare,
  countCards,
  gestureResult,
  point,
} from '../lib/rules.mjs'

export class Failure extends Error {
  constructor(status, message, code = 'invalid') {
    super(message)
    this.status = status
    this.code = code
  }
}
export function check(value, message, status = 400, code = 'invalid') {
  if (!value) throw new Failure(status, message, code)
}
const sides = ['a', 'b']
const pair = (v) => ({ a: v, b: v })
const end = (s, outcome, reason) => {
  s.outcome = outcome
  s.reason = reason
  s.turn = null
}
const bothReady = (s) => s.ready.a && s.ready.b
const score21 = (h) => (countCards(h) > 21 ? -1 : countCards(h))
function cardsFinished(s) {
  if (!bothReady(s)) return
  const a = score21(s.hands.a),
    b = score21(s.hands.b)
  end(
    s,
    compare(a, b),
    a === -1 && b === -1
      ? 'Перебор у обоих'
      : a === -1 || b === -1
        ? 'Перебор'
        : a === b
          ? 'Поровну очков'
          : 'Ближе к 21',
  )
}
export function begin(game, bot = false) {
  check(types.includes(game), 'Нет такой игры.')
  const s = { game, ready: pair(false), turn: null, outcome: null, reason: '', step: 0 }
  if (game === 'cards') {
    const deck = Array.from({ length: 52 }, (_, i) => i)
    for (let i = 51; i > 0; i--) {
      const j = rand(i + 1)
      ;[deck[i], deck[j]] = [deck[j], deck[i]]
    }
    s.hands = { a: [deck.pop(), deck.pop()], b: [deck.pop(), deck.pop()] }
    s.deck = deck
    for (const side of sides) s.ready[side] = countCards(s.hands[side]) === 21
    cardsFinished(s)
  }
  if (game === 'rps' || game === 'dice') {
    s.picks = pair(null)
    s.tally = pair(0)
    s.rounds = []
  }
  if (game === 'xo') {
    s.turn = rand(2) ? 'a' : 'b'
    s.x = s.turn
    s.board = Array(9).fill(null)
    s.line = []
    s.last = null
  }
  if (game === 'sea') {
    s.phase = 'setup'
    s.ships = pair(null)
    s.shots = { a: [], b: [] }
    s.last = null
  }
  if (bot) autoplay(s)
  return s
}
const playing = (s, p) => !s.outcome && (s.turn ? s.turn === p : !s.ready[p])
function placePick(s, p, move) {
  const t = s.game
  if (t === 'rps') {
    check(Number.isInteger(move.pick) && move.pick >= 0 && move.pick <= 2, 'Выберите жест.')
    s.picks[p] = move.pick
  } else {
    check(move.kind === 'roll', 'Нужно бросить кости.')
    s.picks[p] = [rand(6) + 1, rand(6) + 1]
  }
  s.ready[p] = true
  if (!bothReady(s)) return
  const { a, b } = s.picks
  let winner
  if (t === 'dice') {
    winner = compare(sum(a), sum(b))
    s.tally.a += sum(a)
    s.tally.b += sum(b)
  } else {
    winner = gestureResult(a, b)
    if (winner !== 'draw') s.tally[winner]++
  }
  s.rounds.push({ a, b, winner })
  s.ready = pair(false)
  s.picks = pair(null)
  if (t === 'dice' && s.rounds.length === 3) end(s, compare(s.tally.a, s.tally.b), 'Сумма за три раунда')
  if (t === 'rps' && (Math.max(s.tally.a, s.tally.b) === 2 || s.rounds.length >= 9))
    end(s, compare(s.tally.a, s.tally.b), s.rounds.length >= 9 ? 'Лимит раундов' : 'Две победы')
}
export function radar(ships, shots) {
  const used = new Set(shots)
  const occupied = new Set(ships?.flat() || [])
  const hits = shots.filter((i) => occupied.has(i))
  const misses = shots.filter((i) => !occupied.has(i))
  const sunk = ships ? ships.filter((x) => x.every((i) => used.has(i))) : []
  const water = [...new Set(sunk.flatMap((x) => x.flatMap(around)))].filter((i) => !used.has(i))
  return { hits, misses, sunk, water }
}
function moveSea(s, p, move) {
  if (s.phase === 'setup') {
    check(
      move.kind === 'deploy' && isFleet(move.ships),
      'Нужны 10 прямых кораблей. Между кораблями оставьте зазор в одну клетку.',
    )
    s.ships[p] = move.ships
    s.ready[p] = true
    if (bothReady(s)) {
      s.turn = rand(2) ? 'a' : 'b'
      s.phase = 'battle'
      s.ready = pair(false)
    }
    return
  }
  const cell = move.cell
  check(Number.isInteger(cell) && cell >= 0 && cell < 100, 'Выберите клетку.')
  const fleet = s.ships[other(p)],
    shots = s.shots[p]
  check(!shots.includes(cell) && !radar(fleet, shots).water.includes(cell), 'Здесь уже нельзя стрелять.')
  shots.push(cell)
  const ship = fleet.find((x) => x.includes(cell))
  const hit = ship ? (ship.every((i) => shots.includes(i)) ? 'sunk' : 'hit') : 'miss'
  s.last = { p, cell, hit, label: point(cell) }
  if (!ship) s.turn = other(p)
  else if (fleet.every((x) => x.every((i) => shots.includes(i)))) end(s, p, 'Весь флот уничтожен')
}
function doMove(s, p, move) {
  check(playing(s, p), 'Сейчас ход соперника. Обновите игру.', 409)
  check(move && typeof move === 'object', 'Некорректный ход.')
  const t = s.game
  if (t === 'xo') {
    const i = move.cell
    check(Number.isInteger(i) && i >= 0 && i < 9 && s.board[i] === null, 'Выберите свободную клетку.')
    s.board[i] = p
    s.last = i
    s.turn = other(p)
    const line = lines.find((l) => l.every((x) => s.board[x] === p))
    if (line) {
      s.line = line
      end(s, p, 'Три в ряд')
    } else if (s.board.every(Boolean)) end(s, 'draw', 'Поле заполнено')
  } else if (t === 'rps' || t === 'dice') placePick(s, p, move)
  else if (t === 'cards') {
    check(['stand', 'hit'].includes(move.kind), 'Возьмите карту или остановитесь.')
    if (move.kind === 'hit') s.hands[p].push(s.deck.pop())
    if (move.kind === 'stand' || countCards(s.hands[p]) >= 21) s.ready[p] = true
    cardsFinished(s)
  } else moveSea(s, p, move)
  s.step++
}
function targetBot(s) {
  const r = radar(s.ships.a, s.shots.b)
  const used = new Set([...s.shots.b, ...r.water])
  const targets = r.hits
    .filter((k) => !r.sunk.flat().includes(k))
    .flatMap((i) =>
      around(i).filter(
        (k) => !used.has(k) && (i % 10 === k % 10 || Math.floor(i / 10) === Math.floor(k / 10)),
      ),
    )
  if (targets.length) return targets[rand(targets.length)]
  const free = Array.from({ length: 100 }, (_, i) => i).filter((i) => !used.has(i))
  return free[rand(free.length)]
}
function ai(s) {
  if (s.game === 'sea')
    return s.phase === 'setup' ? { kind: 'deploy', ships: arrange() } : { cell: targetBot(s) }
  if (s.game === 'cards') return { kind: countCards(s.hands.b) < 17 ? 'hit' : 'stand' }
  if (s.game === 'dice') return { kind: 'roll' }
  if (s.game === 'rps') return { pick: rand(3) }
  for (const p of ['b', 'a']) {
    const l = lines.find((l) => l.filter((i) => s.board[i] === p).length === 2 && l.some((i) => !s.board[i]))
    if (l) return { cell: l.find((i) => !s.board[i]) }
  }
  const opts = s.board.map((v, i) => (v === null ? i : -1)).filter((x) => x !== -1)
  return { cell: opts.includes(4) && rand(3) ? 4 : opts[rand(opts.length)] }
}
function autoplay(s) {
  const rounds = s.rounds?.length || 0
  for (let tries = 0; tries < 110 && playing(s, 'b'); tries++) {
    doMove(s, 'b', ai(s))
    if ((s.rounds?.length || 0) > rounds) break
  }
}
export function takeTurn(s, p, move, bot = false) {
  doMove(s, p, move)
  if (bot && !s.outcome) autoplay(s)
  return s
}
export function timeOut(s) {
  const pending = sides.filter((p) => playing(s, p))
  if (pending.length === 1) return { outcome: other(pending[0]), reason: 'Время на ход истекло' }
  return { outcome: 'void', reason: 'Время вышло у обоих' }
}
export function visible(s, p, finished = false) {
  if (!s?.game) return null
  const q = other(p)
  const result = { game: s.game, ready: s.ready, turn: s.turn, step: s.step, can: !finished && playing(s, p) }
  if (s.game === 'xo') return { ...result, x: s.x, board: s.board, last: s.last, line: s.line }
  if (s.game === 'cards')
    return { ...result, hand: s.hands[p], opponent: finished ? s.hands[q] : s.hands[q].map(() => null) }
  if (s.game === 'sea')
    return {
      ...result,
      phase: s.phase,
      ships: s.ships[p],
      enemy: finished ? s.ships[q] : null,
      home: radar(s.ships[p], s.shots[q]),
      radar: radar(s.ships[q], s.shots[p]),
      last: s.last,
    }
  return { ...result, rounds: s.rounds, tally: s.tally, pick: s.picks[p] }
}
