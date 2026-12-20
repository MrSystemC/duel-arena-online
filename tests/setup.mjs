import { api } from '../server/api.mjs'
import { makeDB } from '../scripts/local-db.mjs'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
export const id = () => randomBytes(16).toString('hex')
export function setup(t) {
  const DB = makeDB()
  t.after(() => DB.close())
  const call =
    (headers) =>
    async (op, data = {}, status = 200) => {
      const req = new Request('https://arena.example/api', {
        method: 'POST',
        headers: {
          'X-Duel': '1',
          'Content-Type': 'application/json',
          Origin: 'https://arena.example',
          ...headers,
        },
        body: JSON.stringify({ requestId: id(), ...data, op }),
      })
      const res = await api(req, { DB, CLUB_OWNER_EMAIL: 'manager@example.test' })
      const json = await res.json()
      assert.ok(
        [status].flat().includes(res.status),
        op + ' expected ' + status + ' got ' + res.status + ' ' + JSON.stringify(json).slice(0, 160),
      )
      return { ...json, http: res.status }
    }
  const guest = () => call({ 'X-Player': id() + id() })
  const member = (u) =>
    call({ 'oai-authenticated-user-id': u, 'oai-authenticated-user-email': u + '@example.test' })
  const a = guest(),
    b = guest(),
    c = guest(),
    root = member('manager')
  const create = async () => {
    for (const [f, name] of [
      [a, 'Роберт'],
      [b, 'Пепе'],
      [c, 'Борис'],
      [root, 'Алиса'],
    ])
      await f('register', { name, face: 2 })
  }
  const wallet = async (f) => await f('sync', { page: 'wallet' })
  const grant = async (f, amount = 500) => {
    const { id } = await f('request', { amount })
    await root('approve', { id, amount })
  }
  const start = async (game, stake = 0, hidden = false) => {
    const { roomId } = await a('create', { game, stake, hidden })
    await b('join', { id: roomId })
    return roomId
  }
  return { DB, a, b, c, guest, call, root, member, create, wallet, grant, start }
}
