import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup, id } from './setup.mjs'
import { types, countCards, isFleet, arrange, other, sum } from '../lib/rules.mjs'
import { begin, visible, takeTurn } from '../server/engine.mjs'

test('21 · гибкий туз, скрытая колода и расчёт результата для двух аккаунтов', async (t) => {
  assert.equal(countCards([0, 13, 9]), 12)
  assert.equal(countCards([12, 0]), 21)
  assert.equal(countCards([0, 13, 26, 39]), 14)
  const { a, b, create, grant, start, wallet } = setup(t)
  await create()
  await grant(a)
  await grant(b)
  const rid = await start('cards', 50)
  for (const client of [a, b]) {
    const r = (await client('room', { id: rid })).room
    assert.equal(r.state.deck, undefined)
    assert.equal(r.state.hands, undefined)
    if (r.status === 'done') break
    assert.ok(r.state.opponent.every((n) => n === null))
    if (r.state.can) await client('move', { id: rid, hand: r.state.hand.length, move: { kind: 'stand' } })
  }
  const r = (await a('room', { id: rid })).room
  assert.equal(r.status, 'done')
  const u = countCards(r.state.hand),
    v = countCards(r.state.opponent)
  assert.equal(r.outcome, u === v ? 'draw' : u > v ? 'a' : 'b')
  assert.equal((await wallet(a)).me.coins + (await wallet(b)).me.coins, 1000)
})
test('Кости · тайна броска, повтор и одновременные ходы в трёх раундах', async (t) => {
  const { a, b, create, start } = setup(t)
  await create()
  const rid = await start('dice')
  for (let round = 0; round < 3; round++) {
    const data = { id: rid, round, move: { kind: 'roll', dice: [6, 6] } }
    if (round === 0) {
      const requestId = id()
      await a('move', { ...data, requestId })
      assert.equal((await a('move', { ...data, requestId })).duplicate, true)
      await a('move', data, 409)
      const s = (await b('room', { id: rid })).room.state
      assert.equal(s.pick, null)
      assert.deepEqual(s.rounds, [])
      assert.ok(!s.picks)
      await b('move', data)
      await b('move', data, 409)
    } else await Promise.all([a('move', data), b('move', data)])
  }
  const r = (await b('room', { id: rid })).room
  assert.equal(r.status, 'done')
  for (const side of ['a', 'b']) {
    assert.equal(r.state.tally[side], sum(r.state.rounds.flatMap((x) => x[side])))
    assert.ok(r.state.rounds.flatMap((x) => x[side]).every((n) => Number.isInteger(n) && n >= 1 && n <= 6))
  }
  assert.ok((await a('sync', { page: 'leaders', game: 'dice' })).leaders.length === 2)
})
test('Морской бой · 100 расстановок, редактирование, скрытый флот, повторные попадания и победа', async (t) => {
  for (let i = 0; i < 100; i++) assert.equal(isFleet(arrange()), true)
  assert.ok(!isFleet([[0, 1], [2, 3], 0]))
  assert.ok(!isFleet(Array(10).fill([0])))
  const { a, b, create, start, grant, wallet } = setup(t)
  await create()
  await grant(a)
  await grant(b)
  const rid = await start('sea', 25, true)
  const A = arrange(),
    B = arrange()
  await a('move', { id: rid, move: { kind: 'deploy', ships: Array(10).fill([0]) } }, 400)
  await a('move', { id: rid, move: { kind: 'deploy', ships: A } })
  const pre = (await b('room', { id: rid })).room.state
  assert.equal(pre.enemy, null)
  assert.equal(pre.ships, null)
  await b('move', { id: rid, move: { kind: 'deploy', ships: B } })
  const first = (await a('room', { id: rid })).room.state
  assert.equal(first.enemy, null)
  assert.deepEqual(first.ships, A)
  const p = first.turn === 'a' ? a : b
  const q = p === a ? b : a
  let step = first.step
  const targets = (p === a ? B : A).flat()
  await q('move', { id: rid, step, move: { cell: 2 } }, 409)
  await p('move', { id: rid, step, move: { cell: 123 } }, 400)
  for (const cell of targets) {
    await p('move', { id: rid, step, move: { cell } })
    if (step === first.step) {
      await p('move', { id: rid, step, move: { cell } }, 409)
      await p('move', { id: rid, step: step + 1, move: { cell } }, 400)
    }
    step++
  }
  const done = (await p('room', { id: rid })).room
  assert.equal(done.outcome, first.turn)
  assert.equal(done.state.radar.sunk.length, 10)
  assert.equal((await wallet(p)).me.coins, 525)
  assert.equal((await wallet(q)).me.coins, 475)
})
test('Крестики-нолики · очередь, ничья, возврат, счёт игроков', async (t) => {
  const { a, b, create, grant, start, wallet } = setup(t)
  await create()
  await grant(a)
  await grant(b)
  const id = await start('xo', 40)
  const first = (await a('room', { id })).room.state.x === 'a' ? a : b
  const second = first === a ? b : a
  await second('move', { id, step: 0, move: { cell: 3 } }, 409)
  for (const [step, cell] of [0, 1, 2, 4, 3, 5, 7, 6, 8].entries()) {
    const client = step % 2 ? second : first
    await client('move', { id, step, move: { cell } })
  }
  const done = (await a('room', { id })).room
  assert.equal(done.status, 'done')
  assert.equal(done.outcome, 'draw')
  assert.equal((await wallet(a)).me.draws, 1)
  assert.equal((await wallet(a)).me.coins, 500)
  assert.equal((await wallet(b)).me.coins, 500)
})
test('Камень, ножницы, бумага · быстрый подбор, секретность жестов, до двух побед', async (t) => {
  const { a, b, create, grant, start, wallet } = setup(t)
  await create()
  await grant(a)
  await grant(b)
  const [x, y] = await Promise.all([
    a('quick', { game: 'rps', stake: 25 }),
    b('quick', { game: 'rps', stake: 25 }),
  ])
  assert.equal(x.roomId, y.roomId)
  const id = x.roomId
  await a('move', { id, round: 0, move: { pick: 3 } }, 400)
  for (const [round, choice] of [
    [0, 0],
    [2, 0],
    [0, 2],
    [0, 1],
    [1, 1],
    [2, 0],
  ].entries()) {
    await a('move', { id, round, move: { pick: choice[0] } })
    const waiting = (await b('room', { id })).room
    assert.equal(waiting.state.pick, null)
    assert.ok(!waiting.state.picks)
    if (round === 0) await a('cheer', { id, pick: 1 })
    await b('move', { id, round, move: { pick: choice[1] } })
    if (round === 3) break
  }
  const result = (await a('room', { id })).room
  assert.equal(result.status, 'done')
  assert.equal(result.state.tally[result.side], 2)
  assert.equal(result.state.tally[other(result.side)], 1)
  assert.equal((await wallet(a)).me.coins, 525)
  assert.equal((await wallet(b)).me.coins, 475)
})
test('Тренировки · все игры проходимы, бот не участвует в рейтинге и переводах', async (t) => {
  for (const g of types)
    for (let k = 0; k < 8; k++) {
      let s = begin(g, true)
      for (let i = 0; !s.outcome && i < 200; i++) {
        const v = visible(s, 'a')
        assert.ok(v.can, g + ' waiting for bot')
        if (g === 'sea') {
          if (s.phase === 'setup') takeTurn(s, 'a', { kind: 'deploy', ships: arrange() }, true)
          else {
            const cell = Array.from({ length: 100 }, (_, j) => j).find(
              (j) => ![...v.radar.water, ...v.radar.hits, ...v.radar.misses].includes(j),
            )
            takeTurn(s, 'a', { cell }, true)
          }
        } else if (g === 'cards') takeTurn(s, 'a', { kind: countCards(v.hand) < 17 ? 'hit' : 'stand' }, true)
        else if (g === 'dice') takeTurn(s, 'a', { kind: 'roll' }, true)
        else if (g === 'rps') takeTurn(s, 'a', { pick: i % 3 }, true)
        else takeTurn(s, 'a', { cell: v.board.indexOf(null) }, true)
      }
      assert.ok(s.outcome)
    }
  const { a, create, wallet } = setup(t)
  await create()
  const { roomId } = await a('practice', { game: 'dice', stake: 100 })
  for (let i = 0; i < 3; i++) await a('move', { id: roomId, round: i, move: { kind: 'roll' } })
  const w = await wallet(a)
  assert.equal(w.me.score, 0)
  assert.equal(w.wallet.total, 0)
  assert.equal((await a('sync', { page: 'leaders' })).leaders.length, 0)
})
