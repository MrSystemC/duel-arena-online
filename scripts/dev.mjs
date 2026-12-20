import { createServer } from 'node:http'
import { site } from '../server/site.mjs'
import { bundle } from './bundle.mjs'
import { makeDB } from './local-db.mjs'
const args = process.argv.slice(2)
const opt = (flag, d) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : d)
const port = Number(opt('--port', process.env.PORT || 4173)),
  host = opt('--host', '127.0.0.1')
const env = { DB: makeDB('.duel/local.sqlite') }
const devOwner = args.includes('--as-owner')
if (devOwner) {
  if (host !== '127.0.0.1') throw new Error('Локальный профиль владельца работает только на loopback')
  env.CLUB_OWNER_EMAIL = 'operator@example.invalid'
}
let app = site(await bundle())
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + req.headers.host)
    if (devOwner && url.host !== '127.0.0.1:' + port) {
      res.writeHead(403)
      res.end()
      return
    }
    const headers = new Headers(req.headers)
    headers.delete('oai-authenticated-user-id')
    headers.delete('oai-authenticated-user-email')
    if (devOwner) {
      headers.set('oai-authenticated-user-id', 'offline-owner')
      headers.set('oai-authenticated-user-email', env.CLUB_OWNER_EMAIL)
    }
    if (url.pathname === '/' && req.method === 'GET') app = site(await bundle())
    const r = await app.fetch(
      new Request(url, {
        method: req.method,
        headers,
        ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: req, duplex: 'half' }),
      }),
      env,
    )
    res.writeHead(r.status, Object.fromEntries(r.headers))
    res.end(Buffer.from(await r.arrayBuffer()))
  } catch (e) {
    console.error(e.message)
    res.writeHead(500)
    res.end('Ошибка локальной сборки')
  }
})
server.listen(port, host, () => console.log('Local: http://' + host + ':' + port))
