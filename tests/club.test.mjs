import test from 'node:test'
import assert from 'node:assert/strict'
import React, { act } from 'react'
import { create } from 'react-test-renderer'
import { build } from 'esbuild'
import { mkdir, rm } from 'node:fs/promises'
import { api } from '../server/api.mjs'
import { makeDB } from '../scripts/local-db.mjs'
import { setup } from './setup.mjs'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const blank = () => {}
function storage() {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }
}
const stubs = { addEventListener: blank, removeEventListener: blank }
const location = { origin: 'https://test.example', hash: '#home', pathname: '/' }
const navigate = (_, title, url) => {
  location.hash = url.split('/').slice(1).join('/')
  location.pathname = '/'
}
for (const [k, v] of Object.entries({
  window: { ...stubs, scrollTo: blank, setTimeout, clearTimeout },
  location,
  history: { pushState: navigate, replaceState: navigate },
  localStorage: storage(),
  sessionStorage: storage(),
  document: { ...stubs, hidden: false, body: { style: {} } },
}))
  Object.defineProperty(globalThis, k, { value: v, configurable: true })
const path = '.duel/club-test.mjs'
await mkdir('.duel', { recursive: true })
await build({
  stdin: {
    contents: "export * from './app/Layout';export * from './app/state'",
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  outfile: path,
  external: ['react', 'react-dom', 'lucide-react'],
})
const { Context, useController, Layout } = await import('../' + path)
await rm(path)
const flatten = (x) => (typeof x === 'string' ? x : x.children.map(flatten).join(''))
async function screen(t, db, auth = {}, hash = '#home') {
  const env = { CLUB_OWNER_EMAIL: 'manager@example.test', DB: db }
  const pending = new Set()
  globalThis.fetch = async (path, init) => {
    const request = api(
      new Request(location.origin + path, {
        ...init,
        headers: { ...init.headers, ...auth, Origin: location.origin },
      }),
      env,
    )
    pending.add(request)
    try {
      return await request
    } finally {
      pending.delete(request)
    }
  }
  location.hash = hash
  let view,
    tree,
    mounted = true
  function Hook() {
    view = useController()
    return React.createElement(Context.Provider, { value: view }, React.createElement(Layout))
  }
  const flush = () =>
    act(async () => {
      await Promise.all([...pending])
      await new Promise((r) => setImmediate(r))
    })
  const step = async (fn) => {
    await act(async () => {
      await fn(view)
    })
    await flush()
    for (let i = 0; i < 32 && (view.busy || view.loading || pending.size); i++) await flush()
    assert.ok(!pending.size && !view.busy && !view.loading, 'Ожидание ответа ' + view.query.page)
  }
  const close = async () => {
    if (mounted)
      await act(async () => {
        tree.unmount()
        mounted = false
      })
  }
  t.after(close)
  await step(() => {
    tree = create(React.createElement(Hook), {
      createNodeMock: (el) => (el.type === 'dialog' ? { showModal: blank, close: blank } : null),
    })
  })
  const find = (type, filter) => tree.root.findAllByType(type).find(filter)
  const button = (label) => find('button', (x) => flatten(x) === label || x.props['aria-label'] === label)
  const click = (label) =>
    step(() => {
      const el = button(label)
      assert.ok(el, 'Missing button ' + label)
      assert.ok(!el.props.disabled, 'Disabled ' + label)
      return el.props.onClick()
    })
  const input = (key, value) =>
    step(() => {
      const el = find('input', (x) => x.props.placeholder === key || x.props.type === key)
      assert.ok(el, key)
      el.props.onChange({ target: { value } })
    })
  const submit = () =>
    step(async () => {
      const form = tree.root.findAllByType('form').at(-1)
      assert.ok(form)
      await form.props.onSubmit({ preventDefault: blank })
    })
  return {
    get v() {
      return view
    },
    get text() {
      return flatten(tree.root)
    },
    step,
    click,
    button,
    input,
    submit,
    close,
    find,
  }
}
const owner = { 'oai-authenticated-user-id': 'one', 'oai-authenticated-user-email': 'manager@example.test' }
test('Управление через React · регистрация, пять карточек, пополнение и разбор заявки владельцем', async (t) => {
  const db = makeDB()
  t.after(() => db.close())
  const guest = await screen(t, db)
  assert.ok(guest.text.includes('Игровое лобби'))
  for (const title of ['21', 'Кости', 'Морской бой', 'Крестики-нолики', 'Камень, ножницы, бумага']) {
    await guest.click('Выбрать игру «' + title + '»')
    assert.equal(guest.v.modal.kind, 'setup')
    assert.ok(guest.text.includes('Тренировка'))
    await guest.click('Закрыть')
  }
  await guest.click('Запрос на пополнение')
  await guest.input('Например, Комета', 'Тестовый игрок')
  await guest.submit()
  assert.equal(guest.v.user.kind, 'guest')
  assert.equal(guest.v.modal.kind, 'request')
  await guest.input('number', '120')
  await guest.submit()
  assert.equal(guest.v.data.pending.amount, 120)
  await guest.click('Перейти к балансу')
  assert.equal(guest.v.query.page, 'wallet')
  await guest.click('Запросы')
  assert.ok(guest.text.includes('На рассмотрении'))
  const guestKey = localStorage.getItem('duel.v1.key')
  await guest.close()
  localStorage.removeItem('duel.v1.key')
  const manager = await screen(t, db, { ...owner, 'X-Player': '' }, '#admin')
  assert.equal(manager.v.modal.kind, 'profile')
  await manager.input('Например, Комета', 'Владелец')
  await manager.submit()
  assert.equal(manager.v.user.role, 'owner')
  assert.equal(manager.v.data.admin.tab, 'overview')
  await manager.click('Пополнения1')
  assert.equal(manager.v.data.admin.rows.length, 1)
  await manager.step(() => manager.find('button', (x) => x.props.className === 'admin-row').props.onClick())
  assert.equal(manager.v.modal.kind, 'adminRequest')
  await manager.submit()
  assert.equal(manager.v.modal, null)
  assert.equal(manager.v.data.admin.rows.length, 0)
  for (const tab of ['players', 'tables', 'ledger', 'reports', 'audit', 'settings']) {
    await manager.step((c) => c.go({ page: 'admin', tab }))
    assert.equal(manager.v.data.admin.tab, tab)
    assert.ok(!manager.v.offline)
  }
  await manager.close()
  localStorage.setItem('duel.v1.key', guestKey)
  const back = await screen(t, db)
  assert.equal(back.v.user.coins, 120)
  await back.click('Уведомления')
  assert.ok(back.text.includes('Начислено 120'))
  await back.click('Отметить все прочитанными')
  assert.equal(back.v.data.unread, 0)
})
test('Игровые компоненты · запуск, ходы и возврат из всех пяти тренировок', async (t) => {
  const db = makeDB()
  t.after(() => db.close())
  const client = await screen(t, db)
  await client.click('Войти или создать профиль')
  await client.input('Например, Комета', 'Проверка UI')
  await client.submit()
  for (const game of ['cards', 'dice', 'sea', 'xo', 'rps']) {
    db.prepare('UPDATE players SET last_room=0').run()
    await client.step((c) => c.start({ op: 'practice', game }))
    assert.equal(client.v.query.page, 'room')
    if (!client.v.room) await client.step((c) => c.refresh())
    assert.ok(client.v.room, 'Missing ' + game)
    assert.equal(client.v.room.game, game)
    assert.ok(!client.v.offline)
    if (game === 'cards' && client.v.room.state.can) await client.click('Стоп')
    if (game === 'dice') for (let i = 0; i < 3; i++) await client.click('Бросить кости')
    if (game === 'rps') await client.click('Ножницы')
    if (game === 'sea') {
      await client.click('Авторасстановка')
      await client.click('Флот готов')
      assert.equal(client.v.room.state.phase, 'battle')
      if (client.v.room.state.can) await client.click('А1 · пусто')
    }
    if (game === 'xo')
      await client.step(() =>
        client
          .find('button', (b) => b.props['aria-label']?.startsWith('Клетка') && !b.props.disabled)
          .props.onClick(),
      )
    if (client.v.room.status === 'playing') {
      const rid = client.v.room.id
      await client.step((c) => c.action('resign', { id: rid }))
    }
    assert.equal(client.v.user.active, null)
    await client.step((c) => c.go({ page: 'history' }))
    assert.ok(client.v.data.history.rows.length)
    await client.step((c) => c.go({ page: 'home' }))
  }
  assert.equal(client.v.user.coins, 0)
})
test('Две сессии · закрытый стол из формы, партия, персональный реванш, отклонение и удаление гостя', async (t) => {
  const { DB, b, c, create } = setup(t)
  await create()
  const first = await screen(t, DB)
  await first.click('Создать стол')
  await first.step(() =>
    first.find('select', (e) => e.props.value === 'cards').props.onChange({ target: { value: 'rps' } }),
  )
  await first.step(() => first.find('button', (e) => e.props.role === 'switch').props.onClick())
  await first.submit()
  assert.equal(first.v.modal.kind, 'profile')
  await first.input('Например, Комета', 'Космос')
  await first.submit()
  assert.equal(first.v.query.page, 'room')
  assert.equal(first.v.room.status, 'waiting')
  assert.ok(first.v.room.hidden)
  const id = first.v.room.id
  assert.equal(first.v.room.game, 'rps')
  assert.equal((await c('sync', { page: 'home' })).open.length, 0)
  const invite = (await b('lookup', { id })).match
  assert.equal(invite.a.name, 'Космос')
  await b('join', { id })
  await first.step((v) => v.refresh())
  assert.equal(first.v.room.status, 'playing')
  for (let round = 0; round < 2; round++) {
    await first.click('Бумага')
    await b('move', { id, round, move: { pick: 0 } })
    await first.step((v) => v.refresh())
  }
  assert.equal(first.v.room.status, 'done')
  assert.ok(first.text.includes('Протокол партии'))
  DB.prepare('UPDATE players SET last_room=0').run()
  await first.click('Реванш')
  await first.click('Вызвать')
  assert.equal(first.v.room.status, 'waiting')
  assert.ok(first.text.includes('Вызов на реванш отправлен'))
  assert.ok(!first.button('Скопировать ссылку'))
  await b('refuse', { id: first.v.room.id })
  await first.step((v) => v.refresh())
  assert.equal(first.v.room.status, 'void')
  await first.step((v) => v.go({ page: 'home' }))
  await first.click('Мой профиль')
  await first.click('Удалить гостевой профиль')
  await first.step(() =>
    first
      .find('input', (e) => e.props.autoComplete === 'off' && e.props.required)
      .props.onChange({ target: { value: 'Космос' } }),
  )
  await first.submit()
  assert.equal(first.v.user, null)
  assert.equal(localStorage.getItem('duel.v1.key'), null)
})

test('Приглашение по ссылке · вход без учётной записи, отказ от реванша через уведомление', async (t) => {
  const { DB, a, create } = setup(t)
  await create()
  const { roomId } = await a('create', { game: 'dice', hidden: true, stake: 0 })
  const client = await screen(t, DB, {}, '#join/' + roomId)
  assert.ok(client.text.includes('Приглашение за стол'))
  await client.click('Присоединиться')
  await client.input('Например, Комета', 'Сатурн')
  await client.submit()
  assert.equal(client.v.user.kind, 'guest')
  assert.equal(client.v.room.id, roomId)
  assert.equal(client.v.room.status, 'playing')
  for (let round = 0; round < 3; round++) {
    await a('move', { id: roomId, round, move: { kind: 'roll' } })
    await client.click('Бросить кости')
  }
  assert.equal(client.v.room.status, 'done')
  DB.prepare('UPDATE players SET last_room=0').run()
  await client.step((v) => v.go({ page: 'home' }))
  const rematch = await a('rematch', { id: roomId })
  await client.step((v) => v.refresh())
  await client.click('Уведомления')
  await client.step(() =>
    client.find('button', (el) => flatten(el).includes('приглашает на реванш')).props.onClick(),
  )
  assert.ok(client.text.includes('Приглашение на реванш'))
  await client.click('Отклонить вызов')
  assert.equal((await a('room', { id: rematch.roomId })).room.status, 'void')
})

test('Владелец · фильтр по ID, корректировка и сверка балансов с резервом и возвратом', async (t) => {
  const { DB, a, root, create, grant } = setup(t)
  await create()
  await grant(a, 550)
  const { roomId } = await a('create', { game: 'xo', hidden: true, stake: 60 })
  const manager = await screen(
    t,
    DB,
    {
      'oai-authenticated-user-id': 'manager',
      'oai-authenticated-user-email': 'manager@example.test',
      'X-Player': '',
    },
    '#admin',
  )
  assert.ok(manager.text.includes('Баланс сходится'))
  assert.equal(manager.v.data.admin.granted, 550)
  assert.equal(manager.v.data.admin.coins, 490)
  assert.equal(manager.v.data.admin.locked, 60)
  await manager.step((v) => v.go({ page: 'admin', tab: 'tables', search: roomId }))
  assert.equal(manager.v.data.admin.rows.length, 1)
  await manager.step(() => manager.find('button', (el) => el.props.className === 'admin-row').props.onClick())
  assert.ok(manager.text.includes('Движение монет'))
  await manager.click('Закрыть')
  await root('void', { id: roomId, reason: 'Сверка начислений' })
  const { me } = await a('sync', { page: 'wallet' })
  await manager.step((v) => v.go({ page: 'admin', tab: 'players', search: me.id }))
  assert.equal(manager.v.data.admin.rows.length, 1)
  await manager.step(() => manager.find('button', (el) => el.props.className === 'admin-row').props.onClick())
  assert.ok(manager.text.includes('Все запросы'))
  await manager.step(() =>
    manager
      .find('button', (el) => flatten(el) === 'Баланс' && el.props.className === 'btn sun')
      .props.onClick(),
  )
  await manager.click('Списать')
  await manager.input('number', '35')
  await manager.step(() =>
    manager.find('textarea', () => true).props.onChange({ target: { value: 'Сверка начислений' } }),
  )
  await manager.submit()
  assert.equal((await a('sync', { page: 'wallet' })).me.coins, 515)
  await manager.step((v) => v.go({ page: 'admin', tab: 'overview' }))
  assert.ok(manager.text.includes('Баланс сходится'))
  assert.equal(manager.v.data.admin.adjusted, -35)
  assert.equal(manager.v.data.admin.locked, 0)
})
