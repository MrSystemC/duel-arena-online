import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { bundle } from '../scripts/bundle.mjs'
import { site } from '../server/site.mjs'
import { makeDB } from '../scripts/local-db.mjs'
test('Производственная сборка · HTML, защита, 21 статический ресурс и публичный API', async (t) => {
  const assets = await bundle()
  const handler = site(assets)
  const DB = makeDB()
  t.after(() => DB.close())
  const call = (path, init) =>
    handler.fetch(new Request('https://club.example' + path, init), {
      DB,
      CLUB_OWNER_EMAIL: 'not-for-clients@example.invalid',
    })
  const main = await call('/')
  assert.ok(main.headers.get('Content-Security-Policy').includes("script-src 'self'"))
  assert.equal(main.headers.get('Referrer-Policy'), 'no-referrer')
  assert.equal(main.headers.get('Cache-Control'), 'no-cache')
  const markup = await main.text()
  assert.equal(await (await call('/admin')).text(), markup)
  assert.equal(await (await call('/admin/')).text(), markup)
  assert.match(markup, /<html lang="ru">/)
  assert.match(markup, /Дуэль · Игровое лобби/)
  const all = new Set([...markup.matchAll(/(?:href|src)="(\/[^"]+)"/g)].map((m) => m[1]))
  const css = [...all].find((k) => k.endsWith('.css'))
  for (const [, url] of assets[css].data.matchAll(/url\(["']?(\/[^"')]+)["']?\)/g)) all.add(url)
  assert.equal(all.size, 21)
  for (const path of all) {
    const res = await call(path)
    assert.equal(res.status, 200, path)
    const content = new Uint8Array(await res.arrayBuffer())
    const hash = createHash('sha256').update(content).digest('hex').slice(0, 12)
    assert.ok(path.includes(hash))
    assert.ok(res.headers.get('Cache-Control').includes('immutable'))
    assert.equal((await call(path, { headers: { 'If-None-Match': '"' + hash + '"' } })).status, 304)
    if (/\.(js|css)$/.test(path)) {
      const txt = new TextDecoder().decode(content)
      for (const secret of [
        'not-for-clients',
        'CLUB_OWNER_EMAIL',
        'oai-authenticated-user-email',
        'operator@example.invalid',
        'url(ART_',
        'url(AVA_',
      ])
        assert.equal(txt.includes(secret), false)
    }
  }
  assert.equal((await call('/admin', { method: 'HEAD' })).body, null)
  assert.equal((await call('/licenses.txt')).status, 200)
  for (const path of [
    '/env',
    '/.env',
    '/.openai/hosting.json',
    '/drizzle/0000_arena.sql',
    '/server/site.mjs',
    '/404',
  ])
    assert.equal((await call(path)).status, 404, path)
  const output = await call('/api', {
    method: 'POST',
    headers: { Origin: 'https://club.example', 'Content-Type': 'application/json', 'X-Duel': '1' },
    body: JSON.stringify({ op: 'sync', page: 'admin' }),
  })
  const data = await output.json()
  assert.equal(output.status, 200)
  assert.equal(data.signed, false)
  assert.equal(data.isOwner, false)
  assert.equal(data.me, null)
  assert.equal(data.admin, undefined)
})
