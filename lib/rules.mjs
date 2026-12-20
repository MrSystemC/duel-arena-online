export const types = ['cards', 'dice', 'sea', 'xo', 'rps']
export const titles = {
  cards: '21',
  dice: 'Кости',
  sea: 'Морской бой',
  xo: 'Крестики-нолики',
  rps: 'Камень, ножницы, бумага',
}
export const bots = {
  cards: { name: 'Фокс', face: 1 },
  dice: { name: 'Бруно', face: 2 },
  sea: { name: 'Акула', face: 4 },
  xo: { name: 'Панда', face: 3 },
  rps: { name: 'Искра', face: 5 },
}
export const gestures = ['Камень', 'Ножницы', 'Бумага']
export const fleet = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1]
export const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]
export const other = (side) => (side === 'a' ? 'b' : 'a')
export const point = (i) => 'АБВГДЕЖЗИК'[i % 10] + (Math.floor(i / 10) + 1)
export function around(i) {
  const a = []
  for (let j = Math.max(0, Math.floor(i / 10) - 1); j <= Math.min(9, Math.floor(i / 10) + 1); j++)
    for (let k = Math.max(0, (i % 10) - 1); k <= Math.min(9, (i % 10) + 1); k++) a.push(j * 10 + k)
  return a
}
export function fits(ships, ship) {
  if (!ship.length || ship.some((i) => !Number.isInteger(i) || i < 0 || i > 99)) return false
  const step = ship.length > 1 ? ship[1] - ship[0] : 1
  if (step !== 1 && step !== 10) return false
  if (step === 1 && Math.floor(ship[0] / 10) !== Math.floor(ship.at(-1) / 10)) return false
  const busy = new Set(ships.flatMap((s) => s.flatMap(around)))
  return ship.every((i, k) => i === ship[0] + k * step && !busy.has(i))
}
export function isFleet(ships) {
  if (!Array.isArray(ships) || ships.length !== 10 || !ships.every((s) => Array.isArray(s) && s.length <= 4))
    return false
  const sizes = ships.map((s) => s.length).sort((a, b) => b - a)
  return ships.every((s, i) => sizes[i] === fleet[i] && fits(ships.slice(0, i), s))
}
export function rand(max) {
  const u = new Uint32Array(1)
  do {
    crypto.getRandomValues(u)
  } while (u[0] >= Math.floor(4294967296 / max) * max)
  return u[0] % max
}
export function makeShip(start, len, vertical) {
  return Array.from({ length: len }, (_, i) => start + (vertical ? 10 : 1) * i)
}
export function arrange() {
  for (let n = 0; n < 64; n++) {
    const ships = []
    for (const size of fleet) {
      let chosen = null
      for (let i = 0; i < 180; i++) {
        const ship = makeShip(rand(100), size, rand(2) === 1)
        if (fits(ships, ship)) {
          chosen = ship
          break
        }
      }
      if (!chosen) break
      ships.push(chosen)
    }
    if (ships.length === 10) return ships
  }
  throw new Error('Не удалось расставить флот. Попробуйте ещё раз.')
}
export function countCards(cards) {
  let sum = 0,
    aces = 0
  for (const c of cards) {
    const rank = c % 13
    if (rank === 0) aces++
    sum += rank === 0 ? 11 : Math.min(10, rank + 1)
  }
  while (sum > 21 && aces > 0) {
    sum -= 10
    aces--
  }
  return sum
}
export const cardRank = (i) => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][i % 13]
export const cardSuit = (i) => ['♠', '♥', '♣', '♦'][Math.floor(i / 13)]
export const sum = (xs) => xs.reduce((a, b) => a + b, 0)
export const compare = (a, b) => (a === b ? 'draw' : a > b ? 'a' : 'b')
export const gestureResult = (a, b) => (a === b ? 'draw' : (a + 1) % 3 === b ? 'a' : 'b')
export function coinsText(value) {
  const n = Math.abs(value)
  const suffix =
    n % 100 >= 11 && n % 100 <= 14
      ? 'монет'
      : n % 10 === 1
        ? 'монета'
        : [2, 3, 4].includes(n % 10)
          ? 'монеты'
          : 'монет'
  return value.toLocaleString('ru-RU') + ' ' + suffix
}
export const quickText = ['Привет!', 'Удачи!', 'Хороший ход!', 'Спасибо за игру!', 'Реванш?', 'Секунду…']
