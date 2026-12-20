export const demoMode = typeof location !== 'undefined' && /^\/admin\/demo\/?$/.test(location.pathname)
type Transport = (op: string, body: Record<string, unknown>) => Promise<Response>
let ready: Promise<{ run: Transport }> | undefined
async function initialize() {
  const path = document.querySelector<HTMLMetaElement>('meta[name=demo-module]')?.content
  if (!path || !/^\/sandbox-[a-f0-9]{12}\.js$/.test(path)) throw Error('Модуль недоступен')
  const entry = await import(path)
  return await entry.create()
}
export async function simulate(op: string, body: Record<string, unknown>) {
  if (!demoMode) throw Error('Доступно только в демоверсии')
  try {
    ready ??= initialize()
    return await (await ready).run(op, body)
  } catch {
    ready = undefined
    return Response.json(
      {
        message:
          'Не удалось запустить демонстрацию в этом браузере. Включите WebAssembly и обновите страницу.',
        code: 'demo',
      },
      { status: 503 },
    )
  }
}
