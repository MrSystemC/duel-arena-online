import { check, Failure } from './engine.mjs'
import { types } from '../lib/rules.mjs'
const hex = (bytes) => Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')
export const uid = () => hex(crypto.getRandomValues(new Uint8Array(12)))
export const hash = async (s) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))
export const defaults = {
  disabled: [],
  paused: false,
  stakes: true,
  maxStake: 5000,
  maxRequest: 10000,
  seconds: 90,
  waitMinutes: 15,
  banner: '',
  registrations: true,
}
export const asInt = (val, min, max) => {
  check(
    Number.isSafeInteger(val) && val >= min && val <= max,
    'Допустимы целые числа от ' + min + ' до ' + max + '.',
  )
  return val
}
export function line(s, min = 0, max = 200) {
  check(typeof s === 'string', 'Нужно заполнить текстовое поле.')
  const v = s.normalize('NFKC').replace(/\s+/gu, ' ').trim()
  check(
    !/[\p{Cc}\p{Cf}]/u.test(v) && v.length >= min && v.length <= max,
    'Длина текста от ' + min + ' до ' + max + ' символов.',
  )
  return v
}
export function profile(b) {
  const name = line(b.name, 2, 20)
  check(
    /^[\p{L}\p{N}][\p{L}\p{N}_. -]*$/u.test(name),
    'Для ника используйте буквы, цифры, пробел, точку, дефис или подчёркивание.',
  )
  const slug = name.toLocaleLowerCase('ru')
  check(
    !/(admin|moderator|support|админ|модератор|поддержк|техпомощь)/i.test(slug),
    'Служебное имя занято. Выберите другой ник.',
  )
  return { name, slug, face: asInt(b.face, 0, 5) }
}
export function settings(input) {
  for (const k of ['paused', 'stakes', 'registrations'])
    check(typeof input[k] === 'boolean', 'Проверьте переключатели.')
  check(Array.isArray(input.disabled) && input.disabled.every((x) => types.includes(x)), 'Неизвестный режим.')
  return {
    paused: input.paused,
    stakes: input.stakes,
    registrations: input.registrations,
    maxStake: asInt(input.maxStake, 1, 1000000),
    maxRequest: asInt(input.maxRequest, 1, 1000000),
    seconds: asInt(input.seconds, 30, 300),
    waitMinutes: asInt(input.waitMinutes, 2, 60),
    banner: line(input.banner, 0, 260),
    disabled: [...new Set(input.disabled)],
  }
}
export const canModerate = (p) =>
  p && ['owner', 'admin', 'mod'].includes(p.role) && p.kind === 'member' && !p.ban
export const canManage = (p) => canModerate(p) && ['owner', 'admin'].includes(p.role)
export const owner = (p) => canManage(p) && p.role === 'owner'
export const byId = (value) => {
  check(typeof value === 'string' && value.length <= 64 && value.length > 0, 'Неверный идентификатор.')
  return value
}
export function dbAccess(db) {
  const q = (sql, ...params) => (params.length ? db.prepare(sql).bind(...params) : db.prepare(sql))
  return {
    q,
    one: (...v) => q(...v).first(),
    all: async (...v) => (await q(...v).all()).results,
    run: (...v) => q(...v).run(),
    batch: async (list) => (await db.batch(list)).map((row) => row.results),
  }
}
export async function identity(req, env) {
  const sso = req.headers.get('oai-authenticated-user-id')
  const mail = (req.headers.get('oai-authenticated-user-email') || '').trim().toLowerCase()
  const device = req.headers.get('X-Player') || ''
  const guest = /^[0-9a-f]{64}$/.test(device) ? await hash('guest:' + device) : null
  return {
    auth: sso ? await hash('user:' + sso) : guest,
    guest,
    signed: !!sso,
    root: !!(sso && mail && env.CLUB_OWNER_EMAIL && mail === env.CLUB_OWNER_EMAIL.trim().toLowerCase()),
  }
}
export const person = (p) =>
  p
    ? { id: p.id, name: p.name, face: p.face, wins: p.wins, losses: p.losses, draws: p.draws, score: p.score }
    : null
export const me = (p) =>
  p
    ? {
        ...person(p),
        active: p.active,
        kind: p.kind,
        coins: p.coins,
        role: p.role,
        ban: p.ban,
        created: p.created,
      }
    : null
export const configRow = (row) => ({ ...defaults, ...(row ? JSON.parse(row.data) : {}), rev: row?.rev ?? -1 })
export async function readConfig(db) {
  return configRow(await db.one("SELECT * FROM config WHERE id='main'"))
}

// D1 batch is atomic. Verify optimistic revisions inside that same batch before the first write.
// A failed assertion invalidates the batch, including payments, notifications and audit entries.
export class Tx {
  constructor(db, now = Date.now()) {
    this.db = db
    this.now = now
    this.writes = []
    this.constraints = []
    this.rows = new Map()
    this.dirty = new Set()
  }
  guard(sql, ...args) {
    this.constraints.push([sql, args])
  }
  add(sql, ...args) {
    this.writes.push(this.db.q(sql, ...args))
  }
  async read(table, id) {
    const key = table + ':' + id
    if (this.rows.has(key)) return this.rows.get(key)
    const row = await this.db.one('SELECT * FROM ' + table + ' WHERE id=?', byId(id))
    if (row) this.watch(table, row)
    else this.guard('NOT EXISTS(SELECT 1 FROM ' + table + ' WHERE id=?)', id)
    return row
  }
  watch(table, row) {
    this.rows.set(table + ':' + row.id, row)
    this.guard('EXISTS(SELECT 1 FROM ' + table + ' WHERE id=? AND rev=?)', row.id, row.rev)
    return row
  }
  async player(id) {
    const p = await this.read('players', id)
    check(p, 'Игрок не найден.', 404)
    return p
  }
  async config() {
    return configRow(await this.read('config', 'main'))
  }
  update(table, row, changes) {
    const fields = Object.keys(changes)
    const key = table + ':' + row.id
    const first = !this.dirty.has(key)
    let query = 'UPDATE ' + table + ' SET ' + fields.map((f) => f + '=?').join(',')
    if (first) {
      query += ',rev=rev+1'
      this.dirty.add(key)
      row.rev++
    }
    this.add(query + ' WHERE id=?', ...Object.values(changes), row.id)
    Object.assign(row, changes)
  }
  change(p, changes) {
    this.update('players', p, changes)
  }
  money(p, delta, kind, ref, note) {
    if (!delta) return
    const coins = p.coins + delta
    check(
      Number.isSafeInteger(coins) && coins >= 0,
      'Не хватает монет. Отправьте запрос на пополнение.',
      409,
      'funds',
    )
    this.change(p, { coins })
    this.add(
      'INSERT INTO ledger(id,pid,delta,balance,kind,ref,note,created) VALUES(?,?,?,?,?,?,?,?)',
      uid(),
      p.id,
      delta,
      coins,
      kind,
      ref,
      note,
      this.now,
    )
  }
  notice(pid, message, kind = 'info', link = '') {
    this.add(
      'INSERT INTO notices(id,pid,message,kind,link,created) VALUES(?,?,?,?,?,?)',
      uid(),
      pid,
      message,
      kind,
      link,
      this.now,
    )
  }
  log(actor, kind, ref, detail) {
    this.add(
      'INSERT INTO audit(id,actor,kind,ref,detail,created) VALUES(?,?,?,?,?,?)',
      uid(),
      actor.id,
      kind,
      ref,
      detail,
      this.now,
    )
  }
  async commit() {
    if (!this.writes.length) return
    const checks = this.constraints.map(([sql]) => '(' + sql + ')').join(' AND ')
    if (checks)
      this.writes.unshift(
        this.db.q(
          'INSERT INTO preconditions(id) SELECT NULL WHERE NOT (' + checks + ')',
          ...this.constraints.flatMap((v) => v[1]),
        ),
      )
    return this.db.batch(this.writes)
  }
}
export async function atomic(db, task) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const tx = new Tx(db)
    try {
      const res = await task(tx)
      await tx.commit()
      return res
    } catch (e) {
      if (e instanceof Failure) throw e
      if (/preconditions\.id|players\.auth|rooms\.id|config\.id/i.test(e.message)) continue
      if (/players\.slug/i.test(e.message)) throw new Failure(409, 'Этот ник уже занят. Выберите другой.')
      if (/requests\.pending/i.test(e.message))
        throw new Failure(409, 'Предыдущий запрос ещё на рассмотрении.')
      if (/reports\.pid/i.test(e.message)) throw new Failure(409, 'Обращение по этой игре уже отправлено.')
      if (/actions\.id/i.test(e.message))
        throw new Failure(409, 'Это действие уже выполнено. Обновите данные.')
      throw e
    }
  }
  throw new Failure(409, 'Данные уже изменились. Обновите страницу и повторите.', 'conflict')
}
