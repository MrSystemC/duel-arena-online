import { useState } from 'react'
import { coinsText } from '../lib/rules.mjs'
import { ChevronRight, CircleHelp, Gamepad2, Plus, ReceiptText, ShieldCheck } from 'lucide-react'
import {
  date,
  ledgerNames,
  num,
  requestNames,
  rival,
  roomNames,
  sideOf,
  signed,
  type Entry,
  type Game,
  type Room,
} from './model'
import { useClub } from './state'
import {
  Amount,
  Art,
  Coin,
  Cta,
  Empty,
  Flag,
  GameName,
  GameSelect,
  Heading,
  Pager,
  Pl,
  Segments,
  Spinner,
  Stat,
} from './ui'
export function Access({
  heading,
  body,
  admin = false,
}: {
  heading: string
  body?: string
  admin?: boolean
}) {
  const c = useClub()
  return (
    <div className="panel gated">
      <Empty
        heading={heading}
        body={
          body ||
          'Создайте игровой профиль. В него попадут результаты партий, баланс и запросы на пополнение.'
        }
        art={admin ? null : 'dice'}
        action={
          <div className="row">
            {admin && !c.data.signed ? (
              <a className="btn sun" href="/signin-with-chatgpt?return_to=/%23admin" target="_top">
                <ShieldCheck />
                Войти через ChatGPT
              </a>
            ) : !admin || (c.data.isOwner && !c.user) ? (
              <button className="btn sun" onClick={() => c.open({ kind: 'profile' })}>
                Создать профиль
              </button>
            ) : null}
            <button className="btn light" onClick={() => c.go({ page: 'home' })}>
              В лобби
            </button>
          </div>
        }
      />
    </div>
  )
}
export function Leaders() {
  const { data, go, query, loading, user, open } = useClub()
  const list = data.leaders
  return (
    <>
      <Heading
        actions={
          <GameSelect
            value={query.game || ''}
            change={(g) => go({ page: 'leaders', game: g as Game }, true)}
          />
        }
      >
        Рейтинг игроков
      </Heading>
      <div className="rating-info panel">
        <Art game="cup" />
        <div>
          <h3>Считаем победы с игроками</h3>
          <p>
            Победа приносит 3 очка, ничья — 1. В таблице до 100 лучших игроков. Тренировки и отмены не
            учитываются.
          </p>
        </div>
        <button className="btn light" onClick={() => open({ kind: 'help' })}>
          <CircleHelp />
          Правила
        </button>
      </div>
      <div className="panel board-list">
        {!list.length ? (
          loading ? (
            <Spinner />
          ) : (
            <Empty
              heading="Первое место свободно"
              body="Завершите партию с другим игроком, чтобы войти в рейтинг."
              action={
                <button className="btn sun" onClick={() => go({ page: 'home' })}>
                  Выбрать игру
                </button>
              }
            />
          )
        ) : (
          <>
            <div className="leader-row titles">
              <span>Место</span>
              <span>Игрок</span>
              <span>Победы</span>
              <span>Ничьи</span>
              <span>Поражения</span>
              <span>Очки</span>
            </div>
            {list.map((p, i) => (
              <div className={'leader-row' + (p.id === user?.id ? ' mine' : '')} key={p.id}>
                <div className={'rank rank' + i}>{i + 1}</div>
                <Pl player={p} />
                <span>{num(p.wins)}</span>
                <span>{num(p.draws)}</span>
                <span>{num(p.losses)}</span>
                <b>{num(p.score)}</b>
              </div>
            ))}
          </>
        )}
      </div>
    </>
  )
}
export function resultLabel(r: Room, id: string) {
  return r.status === 'done'
    ? r.outcome === 'draw'
      ? 'Ничья'
      : r.outcome === sideOf(r, id)
        ? 'Победа'
        : 'Поражение'
    : roomNames[r.status]
}
export function History() {
  const c = useClub(),
    { user: u, data, query, go } = c
  if (!u) return <Access heading="Мои партии" />
  const h = data.history
  const n = u.wins + u.draws + u.losses
  return (
    <>
      <Heading
        actions={
          <button className="btn sun" onClick={() => go({ page: 'home' })}>
            <Gamepad2 />В лобби
          </button>
        }
      >
        Мои партии
      </Heading>
      <div className="stats panel">
        <Stat label="Онлайн-партии" value={num(n)} />
        <Stat label="Победы" value={num(u.wins)} />
        <Stat label="Ничьи" value={num(u.draws)} />
        <Stat label="Поражения" value={num(u.losses)} />
        <Stat label="Очки" value={num(u.score)} />
      </div>
      <div className="subhead">
        <Segments
          options={{ all: 'Все', players: 'С игроками', training: 'С ботами' }}
          value={query.mode || 'all'}
          change={(mode) => go({ ...query, mode, offset: 0 }, true)}
        />
        <GameSelect
          value={query.game || ''}
          change={(g) => go({ ...query, game: g as Game, offset: 0 }, true)}
        />
      </div>
      {!h ? (
        <Spinner />
      ) : (
        <div className="panel">
          {h.rows.length ? (
            <>
              {h.rows.map((r) => {
                const opp = rival(r, u.id)
                const result = resultLabel(r, u.id)
                return (
                  <button className="history-row" key={r.id} onClick={() => go({ page: 'room', id: r.id })}>
                    <GameName game={r.game} />
                    {opp ? <Pl player={opp} small /> : <span>Нет соперника</span>}
                    <time>{date(r.updated)}</time>
                    <Amount n={r.stake} free />
                    <Flag
                      tone={
                        result === 'Победа'
                          ? 'green'
                          : result === 'Поражение'
                            ? 'red'
                            : r.until
                              ? 'yellow'
                              : ''
                      }
                    >
                      {result}
                    </Flag>
                    <ChevronRight />
                  </button>
                )
              })}
              <Pager
                offset={h.offset}
                limit={20}
                total={h.total}
                onChange={(offset) => go({ ...query, offset }, true)}
              />
            </>
          ) : (
            <Empty
              art="dice"
              heading="Партий пока нет"
              body="Здесь будут завершённые и текущие игры."
              action={
                <button className="btn sun" onClick={() => go({ page: 'home' })}>
                  Выбрать игру
                </button>
              }
            />
          )}
        </div>
      )}
    </>
  )
}
export function Movements({ entries }: { entries: Entry[] }) {
  const c = useClub()
  return (
    <>
      {entries.map((e) => (
        <div key={e.id} className="movement">
          <span className={'m-icon ' + (e.delta > 0 ? 'plus' : 'minus')}>
            <Coin />
          </span>
          <div className="grow">
            <b>{ledgerNames[e.kind]}</b>
            <p>{e.note}</p>
            <small>
              {date(e.created)}
              {['stake', 'win', 'refund'].includes(e.kind) && (
                <>
                  {' '}
                  ·{' '}
                  <button className="under" onClick={() => c.go({ page: 'room', id: e.ref })}>
                    Стол {e.ref}
                  </button>
                </>
              )}
            </small>
          </div>
          <div className="end-text">
            <strong className={e.delta > 0 ? 'positive' : ''}>{signed(e.delta)}</strong>
            <small>Остаток {num(e.balance)}</small>
          </div>
        </div>
      ))}
    </>
  )
}
export function WalletPage() {
  const c = useClub(),
    { data, user: u, query, go } = c
  const [tab, choose] = useState('operations')
  if (!u) return <Access heading="Баланс" />
  const w = data.wallet
  const pending = data.pending
  return (
    <>
      <Heading>Баланс</Heading>
      <div className="wallet-grid">
        <section className="wallet-side">
          <div className="panel wallet-card">
            <i className="dots" />
            <span>Доступно для игры</span>
            <Amount n={u.coins} />
            <div className="spread">
              <b>За столом</b>
              <Amount n={w?.reserved || 0} />
            </div>
            <Cta onClick={() => c.requirePlayer({ kind: 'request' })}>
              {pending ? (
                <>
                  <ReceiptText />
                  Запрос на рассмотрении
                </>
              ) : (
                <>
                  <Plus />
                  Запрос на пополнение
                </>
              )}
            </Cta>
          </div>
          <p className="hint">
            Монеты используются только внутри клуба. Их нельзя купить, продать или обменять на деньги.
          </p>
          <button className="text-button" onClick={() => c.open({ kind: 'help' })}>
            <CircleHelp />
            Как работают ставки
          </button>
        </section>
        <section className="wallet-list">
          <Segments
            options={{ operations: 'Операции', requests: 'Запросы', reports: 'Обращения' }}
            value={tab}
            change={choose}
          />
          {!w ? (
            <Spinner />
          ) : (
            <div className="panel">
              {tab === 'operations' ? (
                w.ledger.length ? (
                  <>
                    <Movements entries={w.ledger} />
                    <Pager
                      limit={25}
                      total={w.total}
                      offset={w.offset}
                      onChange={(offset) => go({ ...query, offset }, true)}
                    />
                  </>
                ) : (
                  <Empty
                    heading="Операций пока нет"
                    body="Здесь появятся начисления, ставки и результаты партий."
                    art="cards"
                  />
                )
              ) : tab === 'requests' ? (
                w.requests.length ? (
                  <>
                    {w.requests.map((r) => (
                      <article className="ticket" key={r.id}>
                        <div className="spread">
                          <Amount n={r.amount} />
                          <Flag
                            tone={r.status === 'pending' ? 'yellow' : r.status === 'approved' ? 'green' : ''}
                          >
                            {requestNames[r.status]}
                          </Flag>
                        </div>
                        <small>{date(r.created)}</small>
                        {r.note && <p>{r.note}</p>}
                        {r.paid > 0 && <b className="positive">Зачислено {coinsText(r.paid)}</b>}
                        {r.reply && <p>Администрация · {r.reply}</p>}
                        {r.status === 'pending' && (
                          <button className="under" onClick={() => c.open({ kind: 'request' })}>
                            Открыть запрос
                          </button>
                        )}
                      </article>
                    ))}
                    <p className="limited hint">Последние 30 запросов</p>
                  </>
                ) : (
                  <Empty
                    heading="Нет запросов"
                    art={null}
                    body="Запрос на пополнение заполняется здесь, в разделе баланса."
                  />
                )
              ) : w.reports.length ? (
                <>
                  {w.reports.map((r) => (
                    <article className="ticket" key={r.id}>
                      <div className="spread">
                        <button className="under" onClick={() => go({ page: 'room', id: r.room })}>
                          Стол {r.room}
                        </button>
                        <Flag>{requestNames[r.status]}</Flag>
                      </div>
                      <small>{date(r.created)}</small>
                      <p>{r.note}</p>
                      {r.reply && <p>Ответ · {r.reply}</p>}
                    </article>
                  ))}
                  <p className="limited hint">Последние 20 обращений</p>
                </>
              ) : (
                <Empty
                  art={null}
                  heading="Обращений нет"
                  body="Чтобы сообщить о проблеме, откройте нужную партию и нажмите на флажок."
                />
              )}
            </div>
          )}
        </section>
      </div>
    </>
  )
}
