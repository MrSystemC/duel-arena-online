import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup, id } from './setup.mjs'
test('Запросы на пополнение, однократное начисление, права и сохранение баланса', async (t) => {
  const { create, a, b, root, wallet } = setup(t)
  await create()
  assert.equal((await wallet(a)).me.coins, 0)
  const r = await a('request', { amount: 200, note: 'Первая игра' })
  const ticket = (await root('sync', { page: 'admin', tab: 'requests' })).admin.rows[0]
  assert.equal(ticket.id, r.id)
  await b('withdraw', { id: r.id }, 403)
  await a('approve', { id: r.id, amount: 200 }, 403)
  const decisions = await Promise.all(
    Array.from({ length: 6 }, () => root('approve', { id: r.id, amount: 117 }, [200, 409])),
  )
  assert.equal(decisions.filter((d) => d.http === 200).length, 1)
  const w = await wallet(a)
  assert.equal(w.me.coins, 117)
  assert.equal(w.wallet.ledger.length, 1)
  assert.equal(w.wallet.requests[0].status, 'approved')
  const requestId = id()
  await root('adjust', { pid: w.me.id, amount: -17, reason: 'Сверка', requestId })
  await root('adjust', { pid: w.me.id, amount: -17, reason: 'Сверка', requestId })
  await root('adjust', { pid: w.me.id, amount: -102, reason: 'Сверка' }, 409)
  assert.equal((await wallet(a)).me.coins, 100)
})
test('Закрытый стол, конкурирующие игроки, возвраты и однократная выплата', async (t) => {
  const { create, a, b, c, root, grant, wallet } = setup(t)
  await create()
  for (const f of [a, b, c]) await grant(f)
  const { roomId: r } = await a('create', { stake: 60, hidden: true, game: 'dice' })
  assert.equal((await c('sync', { page: 'home' })).open.length, 0)
  await c('room', { id: r }, 404)
  const entrants = await Promise.all([b, c].map((f) => f('join', { id: r }, [200, 409])))
  assert.equal(entrants.filter((e) => e.http === 200).length, 1)
  const winner = entrants[0].http === 200 ? b : c
  const outsider = winner === b ? c : b
  await outsider('move', { id: r, round: 0, move: { kind: 'roll' } }, 403)
  await outsider('room', { id: r }, 404)
  const actions = await Promise.all([a('resign', { id: r }, [200, 409]), a('resign', { id: r }, [200, 409])])
  assert.equal(actions.filter((q) => q.http === 200).length, 1)
  assert.equal((await wallet(winner)).me.coins, 560)
  assert.equal((await wallet(a)).me.coins, 440)
  assert.equal((await wallet(outsider)).me.coins, 500)
  const { roomId: r2 } = await outsider('create', { stake: 140, game: 'sea' })
  await a('join', { id: r2 })
  await root('void', { id: r2, reason: 'Обращение игроков' })
  assert.equal((await wallet(outsider)).me.coins, 500)
  assert.equal((await wallet(a)).me.coins, 440)
  assert.equal((await wallet(a)).me.losses, 1)
})
test('Роли персонала, ограничения игр и контроль профилей', async (t) => {
  const { create, a, b, root, wallet, member, call } = setup(t)
  await create()
  const p = (await wallet(a)).me
  const m = member('mod')
  const { me } = await m('register', { name: 'Денис', face: 1 })
  await a('role', { pid: p.id, role: 'admin', reason: 'Попытка' }, 403)
  await root('role', { pid: p.id, role: 'admin', reason: 'Гостевой вход' }, 403)
  await root('role', { pid: me.id, role: 'mod', reason: 'Помощь игрокам' })
  await m('sync', { page: 'admin', tab: 'requests' }, 403)
  await m('adjust', { pid: p.id, amount: 10, reason: 'Попытка' }, 403)
  await m('block', { pid: p.id, reason: 'Нарушение' })
  await a('create', { game: 'xo', stake: 0 }, 403)
  await root('unblock', { pid: p.id, reason: 'Разрешено' })
  const cfg = (await root('sync', { page: 'admin', tab: 'settings' })).config
  await root('settings', { config: { ...cfg, disabled: ['xo'], maxStake: 10 } })
  await root('settings', { config: { ...cfg, maxStake: 20 } }, 409)
  await a('create', { game: 'xo', stake: 0 }, 409)
  const { roomId: r } = await a('create', { game: 'sea', stake: 0 })
  await b('join', { id: r })
  await b('report', { id: r, note: 'Тестовое обращение' })
  const rep = (await m('sync', { page: 'admin', tab: 'reports' })).admin.rows[0]
  await m('respond', { id: rep.id, reply: 'Обращение проверено' })
  assert.equal((await wallet(b)).wallet.reports[0].status, 'closed')
  await m('void', { id: r, reason: 'Решение судьи' })
  for (const tab of ['overview', 'players', 'tables', 'requests', 'ledger', 'reports', 'audit', 'settings']) {
    const { admin } = await root('sync', { page: 'admin', tab, search: '' })
    assert.equal(admin.tab, tab)
    assert.ok(!JSON.stringify(admin).includes('"auth":'))
  }
  const cross = call({ Origin: 'https://bad.example' })
  await cross('sync', { page: 'home' }, 403)
})
test('Авторизация гостя, перенос в свой аккаунт, отключение старого ключа', async (t) => {
  const { call, member, root } = setup(t)
  const key = id() + id()
  const device = call({ 'X-Player': key })
  const account = call({
    'X-Player': key,
    'oai-authenticated-user-id': 'member',
    'oai-authenticated-user-email': 'user@example.test',
  })
  const p = await device('register', { name: 'Гость-42', face: 5 })
  const signed = await account('sync', { page: 'home' })
  assert.equal(signed.me.id, p.me.id)
  assert.equal(signed.me.kind, 'member')
  assert.equal((await device('sync', { page: 'home' })).me, null)
  assert.equal((await member('member')('sync', { page: 'home' })).me.id, p.me.id)
  assert.equal((await root('sync', { page: 'home' })).isOwner, true)
})
test('Таймер стола закрывает ожидание и разблокирует монеты', async (t) => {
  const { create, a, DB, grant, wallet } = setup(t)
  await create()
  await grant(a)
  const { roomId } = await a('create', { game: 'rps', stake: 30 })
  assert.equal((await wallet(a)).me.coins, 470)
  DB.prepare('UPDATE rooms SET until=1 WHERE id=?').bind(roomId).run()
  const w = await wallet(a)
  assert.equal(w.me.active, null)
  assert.equal(w.me.coins, 500)
  assert.equal((await a('room', { id: roomId })).room.status, 'void')
})
