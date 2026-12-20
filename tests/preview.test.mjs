import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bundle } from '../scripts/bundle.mjs'
import { site } from '../server/site.mjs'
import { setup } from './setup.mjs'
import { readFile, mkdir, rm, writeFile } from 'node:fs/promises'
import { createSandbox } from '../app/demo-entry.mjs'
import { checked } from '../lib/memory.mjs'

test('Публичная сводка · нет заявок, балансов, ников или кодов закрытых столов', async (t) => {
  const { a, b, root, create, call } = setup(t)
  await create()
  await a('request', { amount: 200, note: 'Личный комментарий' })
  const { roomId } = await a('create', { game: 'sea', hidden: true, stake: 0 })
  for (const f of [b, call({})]) {
    const summary = await f('sync', { page: 'admin', tab: 'requests', demo: true })
    assert.equal(summary.admin, undefined)
    assert.equal(summary.overview.users, 4)
    assert.equal(summary.overview.tables, 0)
    assert.equal(Object.keys(summary.overview).length, 5)
    for (const field of ['Личный комментарий', 'Роберт', roomId, 'pendingRequest', 'adminRows'])
      assert.equal(JSON.stringify(summary).includes(field), false)
  }
  assert.equal((await root('sync', { page: 'admin', tab: 'requests' })).admin.total, 1)
})

test('Демоверсия в сборке · рабочие действия локальны и исчезают при сбросе', async (t) => {
  const assets = await bundle()
  const handler = site(assets)
  const req = (path) => handler.fetch(new Request('https://preview.invalid' + path), {})
  const pg = await req('/admin/demo')
  assert.equal(pg.status, 200)
  assert.match(pg.headers.get('content-security-policy'), /wasm-unsafe-eval/)
  assert.ok(!(await req('/admin')).headers.get('content-security-policy').includes('wasm-unsafe-eval'))
  const src = (await pg.text()).match(/name="demo-module" content="([^"]+)"/)[1]
  await mkdir('.duel', { recursive: true })
  await writeFile('.duel/preview-test.mjs', assets[src].data)
  t.after(() => rm('.duel/preview-test.mjs', { force: true }))
  const original = globalThis.fetch
  let wasmCalls = 0
  globalThis.fetch = async (path, init) => {
    assert.match(path, /^\/preview-db-[a-f0-9]{12}\.wasm$/)
    assert.equal(init.credentials, 'omit')
    wasmCalls++
    return req(path)
  }
  t.after(() => {
    globalThis.fetch = original
  })
  const mod = await import('../.duel/preview-test.mjs')
  const demo = await mod.create()
  t.after(() => demo.close())
  const call = checked(demo.run)
  const admin = async (tab) => (await call('sync', { page: 'admin', tab })).admin
  const d = await admin('overview')
  assert.deepEqual(d.counts, { requests: 3, reports: 1, tables: 2 })
  assert.equal(d.granted + d.adjusted, d.coins + d.locked)
  const ticket = (await admin('requests')).rows.find((row) => row.status === 'pending')
  await call('approve', { id: ticket.id, amount: 20 })
  assert.equal((await admin('overview')).counts.requests, 2)
  const report = (await admin('reports')).rows[0]
  await call('respond', { id: report.id, reply: 'Работает' })
  assert.equal((await admin('overview')).counts.reports, 0)
  const r = (await admin('tables')).rows.find((x) => x.status === 'playing')
  await call('void', { id: r.id, reason: 'Проверка отмены' })
  assert.equal((await admin('overview')).counts.tables, 1)
  const cfg = (await admin('settings')).config
  await call('settings', { config: { ...cfg, seconds: 60 } })
  assert.equal((await admin('settings')).config.seconds, 60)
  assert.ok((await admin('audit')).total >= 4)
  assert.equal(wasmCalls, 1)
  const fresh = await createSandbox(await readFile('drizzle/0000_arena.sql', 'utf8'))
  const freshData = (await checked(fresh.run)('sync', { page: 'admin', tab: 'overview' })).admin
  assert.equal(freshData.counts.requests, 3)
  fresh.close()
})
