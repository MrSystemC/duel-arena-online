import { memoryDB, localCalls, checked } from '../lib/memory.mjs'
import { api } from '../server/api.mjs'

export async function createSandbox(sql, wasm) {
  const DB = await memoryDB(sql, wasm)
  const get = localCalls(api, { DB, CLUB_OWNER_EMAIL: 'manager@training.invalid' }, 'X-Duel')
  const admin = checked(get('manager'))
  await admin('register', { name: 'Директор', face: 0 })
  const people = []
  for (const [i, name] of [
    'Комета',
    'Искра',
    'Север',
    'Панда',
    'Коралл',
    'Вихрь',
    'Спутник',
    'Астра',
  ].entries()) {
    const p = checked(get('player' + i))
    const { me } = await p('register', { name, face: (i + 1) % 6 })
    people.push(p)
    if (i < 5) {
      const req = await p('request', { amount: 200 + 100 * i })
      await admin('approve', { id: req.id, amount: 200 + 100 * i, reply: 'Стартовый баланс' })
    } else
      await p('request', {
        amount: [350, 500, 700][i - 5],
        note: ['Хочу сыграть в морской бой', 'На турнир выходного дня', 'Для игры с друзьями'][i - 5],
      })
    if (i === 4) await admin('role', { pid: me.id, role: 'mod', reason: 'Помощь на турнире' })
  }
  for (const [i, game] of ['xo', 'rps', 'sea', 'dice', 'cards', 'xo', 'rps', 'dice'].entries()) {
    DB.prepare('UPDATE players SET last_room=0').run()
    const a = people[i % 4],
      b = people[(i + 1) % 4]
    const { roomId: id } = await a('create', { game, stake: 10, hidden: i % 2 === 0 })
    await b('join', { id })
    if (game === 'rps') {
      for (let round = 0; round < 2; round++) {
        await a('move', { id, round, move: { pick: 1 } })
        await b('move', { id, round, move: { pick: 2 } })
      }
    } else if (game === 'dice') {
      for (let round = 0; round < 3; round++) {
        await a('move', { id, round, move: { kind: 'roll' } })
        await b('move', { id, round, move: { kind: 'roll' } })
      }
    } else if ((await a('room', { id })).room.status === 'playing') await a('resign', { id })
    if (i === 0) await b('report', { id, note: 'Проверьте, пожалуйста, результат последней партии.' })
    DB.prepare('UPDATE rooms SET created=created-?,updated=updated-? WHERE id=?')
      .bind((i % 7) * 86400000, (i % 7) * 86400000, id)
      .run()
  }
  DB.prepare('UPDATE players SET last_room=0').run()
  const { roomId: id } = await people[1]('create', { game: 'sea', stake: 25 })
  await people[2]('join', { id })
  await people[0]('create', { game: 'cards', stake: 10 })
  return { run: get('manager'), close: () => DB.close() }
}
