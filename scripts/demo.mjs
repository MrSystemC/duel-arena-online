import { readFile, readdir } from 'node:fs/promises'
import { build } from 'esbuild'
export async function demoHtml(asset, html) {
  const migrations = (await readdir('drizzle')).filter((name) => name.endsWith('.sql')).sort()
  const sql = (await Promise.all(migrations.map((file) => readFile('drizzle/' + file, 'utf8')))).join('\n')
  const wasm = asset(
    'preview-db',
    'wasm',
    await readFile('node_modules/sql.js/dist/sql-wasm-browser.wasm'),
    'application/wasm',
  )
  const src =
    'import {createSandbox} from "./app/demo-entry.mjs";export async function create(){const r=await fetch(' +
    JSON.stringify(wasm) +
    ',{credentials:"omit"}); if(!r.ok)throw Error("database load");return createSandbox(' +
    JSON.stringify(sql) +
    ',new Uint8Array(await r.arrayBuffer()))}'
  const code = (
    await build({
      stdin: { contents: src, resolveDir: process.cwd() },
      bundle: true,
      format: 'esm',
      target: 'es2022',
      minify: true,
      platform: 'browser',
      write: false,
    })
  ).outputFiles[0].text
  const url = asset('sandbox', 'js', code, 'application/javascript; charset=utf-8')
  return html.replace(
    '</head>',
    '<meta name="robots" content="noindex"><meta name="demo-module" content="' + url + '"></head>',
  )
}
