import { sqliteTable, text, integer, uniqueIndex, index, check } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
const key = () => text('id').primaryKey().notNull()
const rev = () => integer('rev').notNull().default(0)
const str = (n: string) => text(n).notNull()
const num = (n: string) => integer(n).notNull()
const zero = (n: string) => num(n).default(0)
export const players = sqliteTable(
  'players',
  {
    id: key(),
    auth: str('auth').unique(),
    kind: str('kind'),
    name: str('name'),
    slug: str('slug').unique(),
    face: num('face'),
    role: str('role'),
    ban: str('ban').default(''),
    coins: zero('coins'),
    active: text('active'),
    wins: zero('wins'),
    losses: zero('losses'),
    draws: zero('draws'),
    score: zero('score'),
    created: num('created'),
    seen: num('seen'),
    source: str('source'),
    lastRequest: zero('last_request'),
    lastReport: zero('last_report'),
    lastRoom: zero('last_room'),
    rev: rev(),
  },
  (t) => [
    index('scores').on(t.score, t.wins),
    index('recent').on(t.seen),
    index('origin').on(t.source, t.created),
    index('playerSince').on(t.created),
    check('nonnegative', sql`${t.coins}>=0`),
  ],
)
export const rooms = sqliteTable(
  'rooms',
  {
    id: key(),
    game: str('game'),
    stake: num('stake'),
    hidden: num('hidden'),
    bot: num('bot'),
    a: str('a'),
    b: text('b'),
    status: str('status'),
    data: str('data'),
    outcome: text('outcome'),
    reason: text('reason'),
    created: num('created'),
    updated: num('updated'),
    until: num('until'),
    seconds: num('seconds'),
    rev: rev(),
  },
  (t) => [
    index('waiting').on(t.status, t.hidden, t.game, t.stake),
    index('deadline').on(t.status, t.until),
    index('byHost').on(t.a, t.updated),
    index('byGuest').on(t.b, t.updated),
    index('lastGame').on(t.updated),
  ],
)
export const requests = sqliteTable(
  'requests',
  {
    id: key(),
    pid: str('pid'),
    amount: num('amount'),
    paid: zero('paid'),
    note: str('note'),
    status: str('status'),
    pending: text('pending'),
    reply: str('reply').default(''),
    actor: text('actor'),
    created: num('created'),
    closed: zero('closed'),
    rev: rev(),
  },
  (t) => [
    uniqueIndex('oneRequest').on(t.pending),
    index('byRequestOwner').on(t.pid, t.created),
    index('pendingRequest').on(t.status, t.created),
  ],
)
export const ledger = sqliteTable(
  'ledger',
  {
    id: key(),
    pid: str('pid'),
    delta: num('delta'),
    balance: num('balance'),
    kind: str('kind'),
    ref: str('ref'),
    note: str('note'),
    created: num('created'),
  },
  (t) => [
    index('byWallet').on(t.pid, t.created),
    index('operations').on(t.created),
    uniqueIndex('movement').on(t.pid, t.kind, t.ref),
  ],
)
export const reports = sqliteTable(
  'reports',
  {
    id: key(),
    pid: str('pid'),
    room: str('room'),
    opponent: text('opponent'),
    note: str('note'),
    status: str('status'),
    reply: str('reply').default(''),
    actor: text('actor'),
    created: num('created'),
    closed: zero('closed'),
    rev: rev(),
  },
  (t) => [index('openReport').on(t.status, t.created), uniqueIndex('oneReport').on(t.pid, t.room)],
)
export const notices = sqliteTable(
  'notices',
  {
    id: key(),
    pid: str('pid'),
    message: str('message'),
    kind: str('kind'),
    link: str('link'),
    seen: zero('seen'),
    created: num('created'),
  },
  (t) => [index('byUser').on(t.pid, t.created), index('byRead').on(t.pid, t.seen)],
)
export const audit = sqliteTable(
  'audit',
  {
    id: key(),
    actor: str('actor'),
    kind: str('kind'),
    ref: str('ref'),
    detail: str('detail'),
    created: num('created'),
  },
  (t) => [index('auditTime').on(t.created)],
)
export const config = sqliteTable('config', { id: key(), rev: rev(), data: str('data') })
// An assertion inserts NULL only on a stale read, aborting its D1 transaction.
export const locks = sqliteTable('preconditions', { id: key() })
export const actions = sqliteTable(
  'actions',
  { id: key(), pid: str('pid'), created: num('created') },
  (t) => [index('expiredActions').on(t.created)],
)
