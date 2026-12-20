import { ChartNoAxesCombined, RotateCcw, ShieldCheck, MousePointerClick, LockKeyhole } from 'lucide-react'
import { useClub } from './state'
import { games, num, roleNames } from './model'
import { Art, Bolt, GameName, Heading, Flag, Spinner } from './ui'
export function DemoHeader() {
  return (
    <header className="top">
      <div className="frame training-hdr">
        <a className="brand row" href="/" title="К платформе">
          <Bolt />
          <span>Дуэль</span>
        </a>
        <div className="demo-message">
          <b>Интерактивная демоверсия</b>
          <span>Изменения действуют только в этой вкладке.</span>
        </div>
        <div className="row">
          <button className="btn light small" onClick={() => location.reload()}>
            <RotateCcw />
            Сбросить
          </button>
          <a className="btn sun small" href="/admin">
            Выйти из демо
          </a>
        </div>
      </div>
    </header>
  )
}
export function PublicAdmin() {
  const c = useClub(),
    d = c.data.overview
  if (!d)
    return c.offline ? null : (
      <div className="screen-loading">
        <Spinner />
      </div>
    )
  const max = Math.max(1, ...d.games.map((g) => g.n))
  return (
    <>
      <Heading
        actions={
          <Flag tone="green">
            <ChartNoAxesCombined />
            Публичный обзор
          </Flag>
        }
      >
        Управление
      </Heading>
      <div className="open-admin">
        <div className="open-intro panel">
          <div>
            <h2>Панель клуба</h2>
            <p>
              Проверьте, как обрабатываются заявки, закрываются столы и меняются правила. В демоверсии всё
              работает на учебных данных.
            </p>
            <div className="row">
              <a className="btn sun" href="/admin/demo">
                <MousePointerClick />
                Попробовать демо
              </a>
              {!c.data.signed ? (
                <a className="btn light" href="/signin-with-chatgpt?return_to=/admin" target="_top">
                  <ShieldCheck />
                  Вход сотрудника
                </a>
              ) : !c.user ? (
                <button className="btn light" onClick={() => c.open({ kind: 'profile' })}>
                  Создать профиль
                </button>
              ) : null}
            </div>
            {c.data.signed && c.user && (
              <p className="hint">
                Ваша роль · {roleNames[c.user.role]}. Права сотрудников назначает владелец сайта.
              </p>
            )}
          </div>
          <Art game="cup" />
        </div>
        <div className="open-metrics">
          {Object.entries({
            Игроков: d.users,
            'В сети': d.online,
            'Публичных столов': d.tables,
            'Сыграно партий': d.played,
          }).map(([label, n]) => (
            <div key={label} className="panel">
              <span>{label}</span>
              <b>{num(n)}</b>
            </div>
          ))}
        </div>
        <section className="panel summary-games">
          <h3>Завершённые партии</h3>
          {games.map((g) => {
            const n = d.games.find((t) => t.game === g)?.n || 0
            return (
              <div key={g} className={'row tone-' + g}>
                <GameName game={g} />
                <div className="bar-rail">
                  <i style={{ width: (100 * n) / max + '%' }} />
                </div>
                <b>{num(n)}</b>
              </div>
            )
          })}
        </section>
        <p className="note row">
          <LockKeyhole />
          Здесь показана общая статистика клуба без тренировок. Рабочие операции доступны сотрудникам после
          входа.
        </p>
      </div>
    </>
  )
}
