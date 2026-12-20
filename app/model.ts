import { titles, bots } from '../lib/rules.mjs'
import { demoMode, simulate } from './demo'
export const games = ['cards', 'dice', 'sea', 'xo', 'rps'] as const
export type Game = (typeof games)[number]
export const title: Record<Game, string> = titles
export const robots: Record<Game, { name: string; face: number }> = bots
export const names: Record<Game, string[]> = {
  cards: ['21'],
  dice: ['Кости'],
  sea: ['Морской', 'бой'],
  xo: ['Крестики-', 'нолики'],
  rps: ['Камень,', 'ножницы, бумага'],
}
export const lengths: Record<Game, string> = {
  cards: '2–3 мин',
  dice: '1–2 мин',
  sea: '10–15 мин',
  xo: '1–2 мин',
  rps: '1–2 мин',
}
export const rules: Record<Game, string[]> = {
  cards: [
    'Ближе к 21 без перебора. Оба игрока получают по две карты из одной колоды в 52 карты. Карт соперника до конца партии не видно.',
    'Берите карты по одной или нажмите «Стоп». Карты от 2 до 10 дают свой номинал, валет, дама и король дают 10, туз — 11 или 1. При 21 и выше набор завершается автоматически.',
    'Когда оба остановились, выигрывает больший результат до 21. Равный счёт или перебор у обоих означает ничью. Общий таймер действует на весь набор карт.',
  ],
  dice: [
    'В каждом из трёх раундов оба соперника бросают по две шестигранные кости. Результат броска определяет сервер.',
    'Соперник увидит ваш результат после своего броска. Выигрывает тот, у кого по итогам трёх раундов больше очков. При равной сумме объявляется ничья.',
  ],
  sea: [
    'На поле 10 × 10 разместите 10 кораблей. Один занимает четыре клетки, два — по три, три — по две и четыре — по одной. Между кораблями нужен зазор по всем сторонам, включая диагонали.',
    'Нажмите «Авторасстановка» или выберите длину и направление корабля. Нажатие по установленному кораблю убирает его с поля. На подготовку даётся минимум три минуты.',
    'Первый ход определит жребий. Стреляйте по полю соперника. Попадание даёт ещё один ход. После промаха стреляет соперник. Победа за тем, кто первым уничтожит весь флот.',
  ],
  xo: [
    'Нужно выстроить три своих знака в ряд по вертикали, горизонтали или диагонали.',
    'Жребий определит, кто играет крестиками и ходит первым. Игроки по очереди ставят по одному знаку. Если свободных клеток не осталось и нет линии, объявляется ничья.',
  ],
  rps: [
    'Выберите один из трёх жестов. Сервер откроет оба жеста только после того, как выбор сделают оба игрока.',
    'Камень бьёт ножницы, ножницы режут бумагу, бумага накрывает камень. Одинаковые жесты дают ничью в раунде.',
    'Побеждает тот, кто первым выиграет два раунда. После девятого раунда сравниваем очки. При равенстве — ничья.',
  ],
}
export const moneyRules =
  'Ставку резервируем при посадке за стол. Победитель получает обе ставки. При ничьей или отмене каждый получает свою обратно. При сдаче или пропуске хода побеждает соперник. Если оба пропустили одновременный ход, ставки возвращаются.'
export const roleNames: Record<string, string> = {
  owner: 'Владелец',
  admin: 'Администратор',
  mod: 'Модератор',
  player: 'Игрок',
}
export const ledgerNames: Record<string, string> = {
  topup: 'Пополнение',
  stake: 'Ставка',
  refund: 'Возврат',
  win: 'Выигрыш',
  adjust: 'Корректировка',
}
export const requestNames: Record<string, string> = {
  approved: 'Одобрен',
  pending: 'На рассмотрении',
  rejected: 'Отклонён',
  cancelled: 'Отменён',
  closed: 'Закрыт',
}
export const roomNames: Record<string, string> = {
  playing: 'Идёт игра',
  waiting: 'Ожидание',
  void: 'Отменена',
  done: 'Завершена',
}
export const num = (n: number) => n.toLocaleString('ru-RU')
export const date = (n: number) =>
  new Date(n).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const fullDate = (n: number) => new Date(n).toLocaleString('ru-RU')
export const signed = (n: number) => (n > 0 ? '+' : '') + num(n)
export type Person = {
  id: string
  name: string
  face: number
  wins: number
  losses: number
  draws: number
  score: number
  bot?: boolean
  removed?: boolean
}
export type User = Person & {
  kind: string
  ban: string
  coins: number
  active: string | null
  role: string
  created: number
  seen?: number
}
export type Config = {
  rev: number
  disabled: Game[]
  paused: boolean
  registrations: boolean
  stakes: boolean
  maxRequest: number
  maxStake: number
  seconds: number
  waitMinutes: number
  banner: string
}
export type Side = 'a' | 'b'
export type Room = {
  id: string
  game: Game
  stake: number
  hidden: boolean
  bot: boolean
  personal?: boolean
  status: 'waiting' | 'playing' | 'done' | 'void'
  outcome: Side | 'draw' | 'void' | null
  reason: string | null
  created: number
  updated: number
  seconds: number
  until: number
  rev: number
  a: Person
  b: Person | null
}
export type RoundEvent = { at: number; by: Side; text: string }
export type Match = Room & {
  side: Side
  state: any
  invite?: string
  rematch?: string
  events?: RoundEvent[]
  cheers: { side: Side; pick: number; time: number }[]
}
export type Ask = {
  id: string
  note: string
  amount: number
  paid: number
  status: string
  reply: string
  created: number
  closed: number
  pid: string
  name: string
  face: number
  coins?: number
  ban?: string
}
export type Entry = {
  id: string
  delta: number
  balance: number
  note: string
  kind: string
  ref: string
  created: number
  name?: string
  face?: number
  pid?: string
}
export type Notice = {
  id: string
  message: string
  created: number
  seen: number
  kind: string
  link: string
}
export type Report = {
  id: string
  room: string
  note: string
  status: string
  reply: string
  created: number
  name: string
  target: string
  pid: string
  opponent: string
}
export type AdminView = {
  tab: string
  counts: { requests: number; tables: number; reports: number }
  rows: any[]
  total: number
  offset: number
  limit: number
  [prop: string]: any
}
export type Model = {
  me: User | null
  now: number
  signed: boolean
  isOwner: boolean
  config: Config
  pending: Ask | null
  alerts: Notice[]
  unread: number
  online: number
  open: Room[]
  leaders: Person[]
  history?: { rows: Room[]; total: number; offset: number }
  wallet?: {
    requests: Ask[]
    ledger: Entry[]
    total: number
    offset: number
    reserved: number
    reports: Report[]
  }
  admin?: AdminView
  overview?: {
    users: number
    online: number
    tables: number
    played: number
    games: { game: Game; n: number }[]
  }
  attention?: number
}
export type Page = 'home' | 'history' | 'wallet' | 'leaders' | 'admin' | 'room'
export type Query = {
  page: Page
  id?: string
  offset?: number
  mode?: string
  game?: Game | ''
  tab?: string
  search?: string
  status?: string
}
export type Bag = Record<string, any>
export interface ModalSpec extends Bag {
  kind: string
}
export const initial: Model = {
  me: null,
  signed: false,
  isOwner: false,
  now: 0,
  config: {
    rev: -1,
    disabled: [],
    paused: false,
    registrations: true,
    stakes: true,
    maxRequest: 10000,
    maxStake: 5000,
    seconds: 90,
    waitMinutes: 15,
    banner: '',
  },
  pending: null,
  alerts: [],
  unread: 0,
  online: 0,
  open: [],
  leaders: [],
}
export const sideOf = (r: Room, id: string) => (r.a.id === id ? 'a' : 'b')
export const rival = (r: Room, id: string) => (r.a.id === id ? r.b : r.a)
export const canAdmin = (u?: User | null) => u?.kind === 'member' && u.role !== 'player' && !u.ban
export const canFinance = (u?: User | null) => canAdmin(u) && u?.role !== 'mod'
export function random(bytes = 16) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
export function local(key: string) {
  try {
    return localStorage.getItem('duel.v1.' + key)
  } catch {
    return null
  }
}
export function save(key: string, value: string) {
  try {
    localStorage.setItem('duel.v1.' + key, value)
    return true
  } catch {
    return false
  }
}
let key = local('key') || ''
export function forgetGuest() {
  key = ''
  try {
    localStorage.removeItem('duel.v1.key')
  } catch {}
}
export function ensureKey() {
  if (!key) {
    const fresh = random(32)
    if (!save('key', fresh)) return false
    key = fresh
  }
  return true
}
export class ServerError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
  ) {
    super(message)
  }
}
export async function api(op: string, data: Bag = {}) {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 14000)
  try {
    const res = demoMode
      ? await simulate(op, data)
      : await fetch('/api', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          redirect: 'error',
          headers: { 'Content-Type': 'application/json', 'X-Duel': '1', ...(key ? { 'X-Player': key } : {}) },
          body: JSON.stringify({ ...data, op }),
          signal: abort.signal,
        })
    const body = await res.json()
    if (!res.ok) throw new ServerError(body.message || 'Запрос не выполнен', body.code, res.status)
    return body as Bag
  } catch (err) {
    if (err instanceof ServerError) throw err
    throw new ServerError('Нет ответа сервера. Проверьте подключение и повторите.', 'offline', 0)
  } finally {
    clearTimeout(timer)
  }
}
export const address = (code: string) => location.origin + '/#join/' + code
export const signin = () =>
  '/signin-with-chatgpt?return_to=' +
  encodeURIComponent('/' + (location.hash || (/^\/admin\/?$/.test(location.pathname) ? '#admin' : '#home')))
export const signout = '/signout-with-chatgpt?return_to=/'
