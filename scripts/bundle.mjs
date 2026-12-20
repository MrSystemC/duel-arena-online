import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build, transform } from 'esbuild'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { demoHtml } from './demo.mjs'
const read = (path) => readFile(path, 'utf8')
const fontNames = {
  GOLOS: '@fontsource-variable/golos-text',
  UNBOUND: '@fontsource-variable/unbounded',
  RUSSO: '@fontsource/russo-one',
}
export async function bundle() {
  const files = {}
  function asset(label, ext, data, type) {
    const hash = createHash('sha256').update(data).digest('hex').slice(0, 12)
    const url = '/' + label + '-' + hash + '.' + ext
    const binary = typeof data !== 'string'
    files[url] = { hash, type, binary, data: binary ? data.toString('base64') : data }
    return url
  }
  const js = (
    await build({
      entryPoints: ['app/main.tsx'],
      write: false,
      bundle: true,
      jsx: 'automatic',
      format: 'esm',
      target: 'es2022',
      platform: 'browser',
      minify: true,
      define: { 'process.env.NODE_ENV': '"production"' },
    })
  ).outputFiles[0].text
  const script = asset('club', 'js', js, 'application/javascript; charset=utf-8')
  const icon = asset('duel', 'svg', await read('assets/bolt.svg'), 'image/svg+xml')
  const links = {}
  for (const [key, pkg] of Object.entries(fontNames))
    for (const subset of ['cyrillic', 'latin']) {
      const label = pkg.split('/')[1] + '-' + subset
      const path =
        'node_modules/' + pkg + '/files/' + label + '-' + (key === 'RUSSO' ? '400' : 'wght') + '-normal.woff2'
      links[key + '_' + (subset === 'latin' ? 'LAT' : 'CYR')] = asset(
        label,
        'woff2',
        await readFile(path),
        'font/woff2',
      )
    }
  const sprite = await readFile('assets/games.png'),
    avatars = await readFile('assets/avatars.png')
  await Promise.all(
    ['cards', 'dice', 'sea', 'xo', 'rps', 'cup'].map(async (game, i) => {
      const x = [0, 501, 1005, 0, 495, 1024][i],
        w = [501, 504, 531, 495, 529, 512][i]
      const y = i < 3 ? 0 : 512
      const webp = await sharp(sprite)
        .extract({ left: x, top: y, width: w, height: 512 })
        .resize(480, 480, { fit: 'contain', background: '#00000000' })
        .webp({ quality: 93, alphaQuality: 94 })
        .toBuffer()
      links['ART_' + game.toUpperCase()] = asset(game, 'webp', webp, 'image/webp')
      const avatar = await sharp(avatars)
        .extract({ left: (i % 3) * 512, top: y, width: 512, height: 512 })
        .resize(184, 184, { fit: 'contain', background: '#00000000' })
        .webp({ quality: 93, alphaQuality: 94 })
        .toBuffer()
      links['AVA_' + i] = asset('face' + i, 'webp', avatar, 'image/webp')
    }),
  )
  let styles = (
    await Promise.all(
      ['base', 'home', 'pages', 'arena', 'public', 'mobile'].map((n) => read('app/' + n + '.css')),
    )
  ).join('\n')
  styles = styles.replace(/url\(\s*['"]?([A-Z_0-9]+)['"]?\s*\)/g, (_, label) => {
    if (!links[label]) throw new Error('Unresolved resource ' + label)
    return 'url(' + links[label] + ')'
  })
  for (const [k, url] of Object.entries(links))
    if (!styles.includes(url)) throw new Error('CSS omitted resource ' + k)
  const css = await transform(styles, {
    loader: 'css',
    minify: true,
    target: ['chrome100', 'safari16', 'firefox105'],
  })
  const sheet = asset('club', 'css', css.code, 'text/css; charset=utf-8')
  const preload = ['GOLOS_CYR', 'UNBOUND_CYR', 'RUSSO_CYR']
    .map((k) => '<link rel="preload" href="' + links[k] + '" as="font" type="font/woff2" crossorigin>')
    .join('')
  const images = ['CARDS', 'DICE', 'SEA', 'XO', 'RPS']
    .map((k) => '<link rel="preload" href="' + links['ART_' + k] + '" as="image">')
    .join('')
  const html = `<!doctype html><html lang="ru"><head>
 <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
 <title>Дуэль · Игровое лобби</title><meta name="theme-color" content="#ffdb29">
 <meta name="description" content="Онлайн-игры один на один. 21, Кости, Морской бой, Крестики-нолики и Камень, ножницы, бумага. Играйте с друзьями или тренируйтесь с ботами.">
 <link rel="icon" href="${icon}" type="image/svg+xml">${preload}${images}
 <link rel="stylesheet" href="${sheet}"><script type="module" src="${script}"></script>
 </head><body><div id="root"><noscript>Для игры включите JavaScript в браузере.</noscript></div></body></html>`
  files['/index.html'] = { type: 'text/html; charset=utf-8', data: html }
  files['/demo.html'] = { type: 'text/html; charset=utf-8', data: await demoHtml(asset, html) }
  const notices = await Promise.all(
    ['react', 'react-dom', 'scheduler', 'lucide-react', 'sql.js', ...Object.values(fontNames)].map(
      async (lib) => lib + '\n' + (await read('node_modules/' + lib + '/LICENSE')),
    ),
  )
  files['/licenses.txt'] = { type: 'text/plain; charset=utf-8', data: notices.join('\n\n') }
  return Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await bundle()
  const code = (
    await build({
      stdin: {
        contents: 'import {site} from "./server/site.mjs";export default site(' + JSON.stringify(files) + ')',
        resolveDir: process.cwd(),
      },
      bundle: true,
      write: false,
      platform: 'browser',
      target: 'es2022',
      format: 'esm',
      minify: true,
    })
  ).outputFiles[0].text
  await mkdir('worker', { recursive: true })
  await writeFile('worker/index.js', code)
  console.log('Built Duel Arena Worker', Buffer.byteLength(code), 'bytes')
}
