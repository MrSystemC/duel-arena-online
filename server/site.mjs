import { api } from './api.mjs'
const basic = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cache-Control': 'no-cache',
  'Content-Security-Policy':
    "default-src 'self'; base-uri 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; object-src 'none'; connect-src 'self'; form-action 'self'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com https://*.openai.com",
}
export function site(files) {
  return {
    async fetch(req, env) {
      const path = new URL(req.url).pathname
      if (path === '/api') return api(req, env)
      const headers = new Headers(basic)
      if (!['GET', 'HEAD'].includes(req.method))
        return new Response('Method not allowed', { headers, status: 405 })
      const demo = ['/admin/demo', '/admin/demo/', '/demo.html'].includes(path)
      if (demo)
        headers.set(
          'Content-Security-Policy',
          basic['Content-Security-Policy'].replace(
            "script-src 'self'",
            "script-src 'self' 'wasm-unsafe-eval'",
          ),
        )
      const name = demo ? '/demo.html' : ['/', '/admin', '/admin/'].includes(path) ? '/index.html' : path
      const asset = files[name]
      if (!asset || !asset.type) return new Response('Такой страницы нет.', { headers, status: 404 })
      headers.set('Content-Type', asset.type)
      if (asset.hash) {
        headers.set('Cache-Control', 'public,max-age=31536000,immutable')
        headers.set('ETag', '"' + asset.hash + '"')
        if (req.headers.get('If-None-Match') === '"' + asset.hash + '"')
          return new Response(null, { status: 304, headers })
      }
      const data =
        req.method === 'HEAD'
          ? null
          : asset.binary
            ? Uint8Array.from(atob(asset.data), (c) => c.charCodeAt(0))
            : asset.data
      return new Response(data, { headers })
    },
  }
}
