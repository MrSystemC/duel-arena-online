import { useEffect, useState } from 'react'
import {
  Clock3,
  Plus,
  Play,
  KeyRound,
  SlidersHorizontal,
  Info,
  Zap,
  Gamepad2,
  Dices,
  LockKeyhole,
} from 'lucide-react'
import { games, names, lengths, num, title, type Game, type Room } from './model'
import { coinsText } from '../lib/rules.mjs'
import { useClub } from './state'
import { Amount, Art, Bolt, bot, Coin, Cta, Empty, GameName, GameSelect, Icon, Pl, Segments } from './ui'
function Rays() {
  const spikes = Array.from({ length: 34 }, (_, i) => {
    const a = (i / 34) * Math.PI * 2
    const point = (alpha: number, r: number) =>
      [(50 + r * Math.cos(alpha)).toFixed(2), (57 + r * Math.sin(alpha)).toFixed(2)].join(',')
    return (
      'M' + point(a, 16 + ((i * 137) % 27)) + ' L' + point(a - 0.07, 92) + ' L' + point(a + 0.023, 92) + 'Z'
    )
  }).join('')
  return (
    <svg className="rays" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={spikes} fill="currentColor" />
    </svg>
  )
}
function Spark({ className }: { className: string }) {
  return (
    <svg className={'spark ' + className} viewBox="0 0 32 40" aria-hidden="true">
      <path
        d="M16 1Q16 18 31 20Q16 21 16 39Q14 21 1 20Q14 18 16 1Z"
        stroke="#141418"
        fill="white"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
    </svg>
  )
}
function GameTile({ game: g }: { game: Game }) {
  const { data, open } = useClub()
  const disabled = data.config.disabled.includes(g) || data.config.paused
  return (
    <button
      aria-label={'Выбрать игру «' + title[g] + '»'}
      className={'game-card tone-' + g + (disabled ? ' locked' : '')}
      onClick={() => open({ kind: 'setup', game: g })}
    >
      <span className="paint">
        <Rays />
        <i className="dots" />
        <i className="flare" />
      </span>
      <span className="card-title">
        {names[g].map((s) => (
          <span key={s}>{s}</span>
        ))}
      </span>
      <Art game={g} />
      <Spark className="s1" />
      <Spark className="s2" />
      <span className="card-base">
        <span className="duration">
          {disabled ? (
            <>
              <LockKeyhole />
              Пауза
            </>
          ) : (
            <>
              <Clock3 />
              {lengths[g]}
            </>
          )}
        </span>
        <span className="play-dot">
          <Play fill="currentColor" />
        </span>
      </span>
    </button>
  )
}
export function Stake({
  amount,
  set,
  dark = false,
  custom = true,
}: {
  amount: number
  set: (v: number) => void
  dark?: boolean
  custom?: boolean
}) {
  const { user, data } = useClub()
  const max = data.config.maxStake
  const values = [0, 10, 50, 100].filter((i) => i <= max)
  const [own, toggle] = useState(custom && !values.includes(amount))
  if (!data.config.stakes) return <p className="hint">Сейчас доступны только партии без ставки.</p>
  return (
    <div className={'stake-picker' + (dark ? ' dark' : '')}>
      <div className="stake-choices">
        {values.map((n) => (
          <button
            type="button"
            className={amount === n && !own ? 'selected' : ''}
            aria-pressed={amount === n && !own}
            key={n}
            onClick={() => {
              set(n)
              toggle(false)
            }}
          >
            {n ? (
              <>
                <Coin />
                {n}
              </>
            ) : dark ? (
              '0'
            ) : (
              'Без ставки'
            )}
          </button>
        ))}
        {custom && (
          <button
            type="button"
            className={own ? 'selected' : ''}
            aria-pressed={own}
            onClick={() => {
              toggle(!own)
              set(0)
            }}
          >
            Своя
          </button>
        )}
      </div>
      {own && (
        <label>
          Сумма от 1 до {num(max)}
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max={max}
            required
            value={amount || ''}
            onChange={(e) => set(Number(e.target.value))}
            placeholder="Введите сумму"
          />
        </label>
      )}
      {!dark && amount > 0 && (
        <div className="spread hint">
          <span>
            Банк партии <b>{num(amount * 2)}</b>
          </span>
          <span>
            Доступно <b>{num(user?.coins || 0)}</b>
          </span>
        </div>
      )}
    </div>
  )
}
function Matchmaker() {
  const { user, data, start, busy, go } = useClub()
  const [choice, pick] = useState('')
  const [stake, set] = useState(0)
  const pool = games.filter((t) => !data.config.disabled.includes(t))
  const g = pool.includes(choice as Game) ? choice : ''
  const amount = data.config.stakes && stake <= data.config.maxStake ? stake : 0
  const funded = user && amount > user.coins
  return (
    <aside className="matchmaker">
      <i className="dots" />
      <Bolt />
      <h2>Быстрая игра</h2>
      <p>Подберём соперника или откроем новый стол.</p>
      <div className="pick-game">
        <Dices />
        <GameSelect value={g} change={pick} available={pool} any="Любая игра" />
      </div>
      <div className="stake-line">
        <b>Ставка</b>
        <span>{amount ? coinsText(amount) : 'Без ставки'}</span>
      </div>
      <Stake amount={amount} set={set} dark custom={false} />
      {user?.active ? (
        <Cta onClick={() => go({ page: 'room', id: user.active! })}>Вернуться за стол</Cta>
      ) : (
        <Cta
          disabled={busy || !pool.length || data.config.paused}
          onClick={() => start({ op: 'quick', game: g || 'any', stake: amount })}
        >
          <Zap fill="currentColor" />
          {data.config.paused ? 'Игры на паузе' : funded ? 'Пополнить баланс' : 'Найти соперника'}
        </Cta>
      )}
    </aside>
  )
}
function Waiting({ r }: { r: Room }) {
  const { user, go, requirePlayer, busy } = useClub()
  const own = user?.id === r.a.id
  return (
    <div className="table-line">
      <GameName game={r.game} />
      <Pl player={r.a} />
      <Amount n={r.stake} free />
      <button
        className="btn join"
        disabled={busy}
        onClick={() => (own ? go({ page: 'room', id: r.id }) : requirePlayer({ kind: 'join', match: r }))}
      >
        {own ? 'За стол' : 'Играть'}
      </button>
    </div>
  )
}
function Tables() {
  const { data, open, start, loading, user } = useClub()
  const [g, pick] = useState('')
  const [who, choose] = useState('all')
  const [cost, filter] = useState('all')
  const [more, expand] = useState(false)
  const [count, size] = useState(7)
  const active = data.open.filter(
    (r) =>
      (!g || r.game === g) &&
      (cost === 'all' || (cost === 'free' ? !r.stake : !!r.stake)) &&
      who !== 'bot' &&
      !data.config.disabled.includes(r.game) &&
      (!r.stake || (data.config.stakes && r.stake <= data.config.maxStake)),
  )
  const practice = games.filter(
    (t) => (!g || g === t) && !data.config.disabled.includes(t) && who !== 'players' && cost !== 'stake',
  )
  const total = active.length + practice.length
  useEffect(() => size(7), [who, cost, g])
  return (
    <section className="tables">
      <div className="spread table-header">
        <h2>Игровые столы</h2>
        <div className="row filters">
          <GameSelect value={g} change={pick} />
          <Icon
            label="Фильтры столов"
            className={more || cost !== 'all' || who !== 'all' ? 'chosen' : ''}
            aria-expanded={more}
            onClick={() => expand(!more)}
          >
            <SlidersHorizontal />
          </Icon>
        </div>
      </div>
      {more && (
        <div className="filter-extra">
          <Segments value={who} change={choose} options={{ all: 'Все', players: 'Игроки', bot: 'Боты' }} />
          <Segments
            value={cost}
            change={filter}
            options={{ all: 'Все ставки', free: 'Без ставки', stake: 'Ставка' }}
          />
        </div>
      )}
      {total && !data.config.paused ? (
        <div className="table-list panel">
          <div className="table-line titles">
            <span>Игра</span>
            <span>Соперник</span>
            <span>Ставка</span>
            <span />
          </div>
          {active.slice(0, count).map((r) => (
            <Waiting r={r} key={r.id} />
          ))}
          {practice.slice(0, Math.max(0, count - active.length)).map((t) => (
            <div className="table-line" key={t}>
              <GameName game={t} />
              <Pl player={bot(t)} />
              <Amount n={0} free />
              <button
                className="btn join"
                onClick={() =>
                  user
                    ? start({ op: 'practice', game: t })
                    : open({ kind: 'setup', game: t, mode: 'practice' })
                }
              >
                Играть
              </button>
            </div>
          ))}
          {count < total && (
            <button className="load-more" onClick={() => size(count + 10)}>
              Ещё столы · {total - count}
            </button>
          )}
        </div>
      ) : (
        <div className="panel">
          <Empty
            heading={
              data.config.paused
                ? 'Игры на паузе'
                : loading
                  ? 'Проверяем столы…'
                  : 'Свободных столов пока нет'
            }
            art="dice"
            body={
              data.config.paused
                ? 'Начатые партии можно закончить.'
                : 'Измените фильтры или пригласите друга за свой стол.'
            }
            action={
              !data.config.paused && (
                <button
                  className="btn sun"
                  onClick={() => open({ kind: 'setup', mode: 'create', game: g || 'cards' })}
                >
                  <Plus />
                  Создать стол
                </button>
              )
            }
          />
        </div>
      )}
      {practice.length > 0 && (
        <div className="note row">
          <Info />
          Партии с ботами проходят без ставок и не влияют на рейтинг.
        </div>
      )}
    </section>
  )
}
export function Home() {
  const { data, open, user, go } = useClub()
  const newTable = () =>
    user?.active ? go({ page: 'room', id: user.active }) : open({ kind: 'setup', mode: 'create' })
  return (
    <>
      <div className="lobby-head">
        <div className="row">
          <h1>
            Игровое <span className="mark">лобби</span>
          </h1>
          <span className="online">
            <i />
            {data.now ? num(data.online) : '—'} онлайн
          </span>
        </div>
        <div className="row actions">
          <button className="btn light" onClick={() => open({ kind: 'join' })}>
            <KeyRound />
            Войти по коду
          </button>
          <button className="btn sun" onClick={newTable}>
            {user?.active ? (
              <>
                <Gamepad2 />
                Мой стол
              </>
            ) : (
              <>
                <Plus />
                Создать стол
              </>
            )}
          </button>
        </div>
      </div>
      <section className="deck" aria-label="Выберите игру">
        {games.map((t) => (
          <GameTile key={t} game={t} />
        ))}
      </section>
      <div className="lobby-grid">
        <Tables />
        <Matchmaker />
      </div>
    </>
  )
}
