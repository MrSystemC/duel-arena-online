import { useEffect, useState } from 'react'
import {
  BookOpen,
  ChevronLeft,
  Clock3,
  Flag as FlagIcon,
  Globe2,
  LockKeyhole,
  MessageCircle,
  RefreshCw,
  Swords,
} from 'lucide-react'
import { other, quickText, coinsText } from '../lib/rules.mjs'
import { address, date, rival, title, type Bag, type Match, type Side } from './model'
import { Amount, Art, Avatar, Copy, Icon, Spinner, Transcript } from './ui'
import { useClub } from './state'
import { Battle, Noughts, Simultaneous, TwentyOne } from './Boards'
import { resultLabel } from './Pages'

function Clock({ until }: { until: number }) {
  const c = useClub()
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 500)
    return () => clearInterval(id)
  }, [])
  const seconds = Math.max(0, Math.ceil((until - now - c.delta) / 1000))
  return (
    <span aria-label="Оставшееся время" className={'timer' + (seconds <= 10 ? ' hurry' : '')}>
      <Clock3 />
      {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
    </span>
  )
}
function Waiting({ r }: { r: Match }) {
  const c = useClub()
  return (
    <div className={'waiting-view tone-' + r.game}>
      <div className="waiting-hero">
        <Art game={r.game} />
        <div>
          <div className="row">
            {r.hidden ? <LockKeyhole /> : <Globe2 />}
            {r.hidden ? 'Закрытый стол' : 'Открытый стол'}
          </div>
          <h2>
            {r.invite ? 'Ждём ответа' : 'Ждём соперника'}
            <span className="ellipsis-anim">…</span>
          </h2>
          <p>
            {r.invite
              ? 'Вызов на реванш отправлен. Принять его может только ваш соперник по прошлой партии.'
              : r.hidden
                ? 'Поделитесь кодом или ссылкой с другом. В лобби этот стол не виден.'
                : 'Стол виден в лобби. Отправьте другу ссылку, чтобы он мог присоединиться.'}
          </p>
        </div>
      </div>
      <div className="waiting-info">
        {!r.invite && (
          <>
            <div className="invite-code">
              <span>Код стола</span>
              <div className="row">
                <b>{r.id}</b>
                <Copy compact label="Скопировать код" value={r.id} />
              </div>
            </div>
            <Copy value={address(r.id)} label="Скопировать ссылку" />
          </>
        )}
        <div className="spread">
          <span>Ваша ставка</span>
          <Amount n={r.stake} free />
        </div>
        <div className="spread">
          <span>Осталось времени</span>
          <Clock until={r.until} />
        </div>
        <p className="hint">
          Партия начнётся автоматически, когда сядет второй игрок. При отмене или окончании ожидания ставка
          возвращается.
        </p>
        <button
          className="btn light block"
          disabled={c.busy}
          onClick={() =>
            c.open({
              kind: 'confirm',
              heading: 'Закрыть стол?',
              desc: 'Приглашение перестанет действовать.' + (r.stake ? ' Монеты вернутся на баланс.' : ''),
              button: 'Закрыть стол',
              accept: () =>
                c.action('cancel', { id: r.id }, 'Стол закрыт', () => c.go({ page: 'home' }, true)),
            })
          }
        >
          Отменить ожидание
        </button>
      </div>
    </div>
  )
}
function Player({ r, side }: { r: Match; side: Side }) {
  const p = r[side]!,
    s = r.state
  const turn = r.status === 'playing' && (s.turn ? s.turn === side : !s.ready[side])
  const who = r.side === side ? 'Вы' : p.bot ? 'Бот' : 'Соперник'
  return (
    <div className={'duelist' + (turn ? ' turn' : '') + (r.outcome === side ? ' victorious' : '')}>
      <Avatar face={p.face} size={52} />
      <div>
        <small>
          {who}
          {r.game === 'xo'
            ? ' · ' + (s.x === side ? 'X' : 'O')
            : turn
              ? ' · ход'
              : s.ready?.[side] && r.status === 'playing'
                ? ' · готов'
                : ''}
        </small>
        <b className="ell">{p.name}</b>
      </div>
      {s.tally && <strong>{s.tally[side]}</strong>}
    </div>
  )
}
function Cheers({ r }: { r: Match }) {
  const c = useClub()
  const [open, toggle] = useState(false)
  const latest = r.cheers.at(-1)
  return (
    <div className="cheers">
      <div className="row">
        <button className="btn light small" aria-expanded={open} onClick={() => toggle(!open)}>
          <MessageCircle />
          Фразы
        </button>
        {latest && (
          <span className="ell">
            <b>{latest.side === r.side ? 'Вы' : r[latest.side]?.name}</b> · {quickText[latest.pick]}
          </span>
        )}
      </div>
      {open && (
        <div className="chip-list">
          {quickText.map((text, i) => (
            <button
              disabled={c.busy}
              key={i}
              onClick={() => {
                toggle(false)
                void c.action('cheer', { id: r.id, pick: i })
              }}
            >
              {text}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
function Result({ r }: { r: Match }) {
  const c = useClub()
  const win = r.outcome === r.side,
    draw = r.outcome === 'draw',
    cancelled = r.outcome === 'void'
  const practice = !!r.bot
  const opponent = rival(r, c.user!.id)
  const again = () =>
    practice
      ? c.start({ op: 'practice', game: r.game })
      : c.open({ kind: 'setup', game: r.game, amount: r.stake, mode: 'create', hidden: r.hidden })
  const replay = () => {
    if (r.rematch) return c.open({ kind: 'join', code: r.rematch })
    if (c.user!.coins < r.stake) return c.open({ kind: 'request' })
    c.open({
      kind: 'confirm',
      heading: 'Вызвать на реванш?',
      desc:
        'Соперник ' +
        opponent!.name +
        ' получит личное приглашение в «' +
        title[r.game] +
        '». ' +
        (r.stake
          ? 'Ставка · ' + coinsText(r.stake) + '. Если соперник не согласится, ставка вернётся.'
          : 'Повторная партия пройдёт без ставки.'),
      button: 'Вызвать',
      positive: true,
      accept: () => c.action('rematch', { id: r.id }),
    })
  }
  const canReplay = !practice && !cancelled && opponent && !opponent.removed && !c.user?.active
  return (
    <div className="match-outcome">
      <div className="row">
        {win ? <Art game="cup" /> : draw ? <Swords /> : <Art game={r.game} />}
        <div>
          <h2>{cancelled ? 'Стол закрыт' : resultLabel(r, c.user!.id)}</h2>
          <p>{r.reason}</p>
          {r.stake > 0 && (
            <b>
              {cancelled || draw
                ? 'Возврат ставки · ' + coinsText(r.stake)
                : win
                  ? 'Выигрыш · ' + coinsText(r.stake * 2)
                  : 'Проигрыш · ' + coinsText(r.stake)}
            </b>
          )}
          {!cancelled && !practice && <small>Рейтинг · +{win ? 3 : draw ? 1 : 0}</small>}
        </div>
      </div>
      <div className="row result-buttons">
        <button className="btn light" onClick={() => c.go({ page: 'home' })}>
          В лобби
        </button>
        {c.user?.active ? (
          <button className="btn sun" onClick={() => c.go({ page: 'room', id: c.user!.active! })}>
            Мой стол
          </button>
        ) : (
          <>
            <button className={'btn ' + (canReplay ? 'light' : 'sun')} onClick={again}>
              <RefreshCw />
              {canReplay ? 'Новый стол' : 'Ещё раз'}
            </button>
            {canReplay && (
              <button className="btn sun" onClick={replay}>
                <Swords />
                {r.rematch ? 'Принять вызов' : 'Реванш'}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
function ActiveBoard({ r }: { r: Match }) {
  const c = useClub()
  const live = r.status === 'playing'
  const s = r.state
  const game = r.game
  const board = { cards: TwentyOne, dice: Simultaneous, sea: Battle, xo: Noughts, rps: Simultaneous }
  const Board = board[game]
  const move = (data: Bag) => {
    void c.action('move', {
      id: r.id,
      step: s.step,
      hand: s.hand?.length,
      round: s.rounds?.length,
      move: data,
    })
  }
  return (
    <>
      {!live && <Result r={r} />}
      {s && r.b && (
        <div className={'arena panel tone-' + game}>
          <div className="scoreboard">
            <Player side={r.side} r={r} />
            <div className="score-mid">
              {live ? <Clock key={r.id} until={r.until} /> : <b>VS</b>}
              {r.stake ? (
                <span>
                  Банк <Amount n={r.stake * 2} />
                </span>
              ) : (
                <small>{r.bot ? 'Тренировка' : 'Без ставки'}</small>
              )}
            </div>
            <Player side={other(r.side) as Side} r={r} />
          </div>
          <div className="playmat">
            <i className="dots" />
            <Board r={r} move={move} live={live} />
          </div>
          {live && (
            <div className="arena-footer">
              {r.bot ? <span>Без ставок и очков рейтинга</span> : <Cheers r={r} />}
              <button
                className="text-button red"
                onClick={() =>
                  c.open({
                    kind: 'confirm',
                    heading: r.bot ? 'Завершить тренировку?' : 'Сдаться?',
                    desc: r.bot
                      ? 'Результат не повлияет на рейтинг и баланс.'
                      : 'Победа будет присуждена сопернику.' + (r.stake ? ' Он получит обе ставки.' : ''),
                    button: r.bot ? 'Завершить' : 'Сдаться',
                    accept: () => c.action('resign', { id: r.id }),
                  })
                }
              >
                {r.bot ? 'Завершить' : 'Сдаться'}
              </button>
            </div>
          )}
        </div>
      )}
      {!live && <Transcript match={r} events={r.events} />}
    </>
  )
}
export function RoomPage() {
  const c = useClub(),
    r = c.room
  if (!r)
    return c.offline ? null : (
      <div className="screen-loading">
        <Spinner text="Открываем стол…" />
      </div>
    )
  return (
    <div key={r.id} className={'room-view' + (r.game === 'sea' ? ' wide' : '')}>
      <div className="room-heading">
        <div className="row">
          <Icon label="В лобби" className="outlined" onClick={() => c.go({ page: 'home' })}>
            <ChevronLeft />
          </Icon>
          <div>
            <h1>{title[r.game]}</h1>
            <small>
              Стол {r.id} · {date(r.created)}
            </small>
          </div>
        </div>
        <div className="row">
          <button className="btn light small" onClick={() => c.open({ kind: 'help', game: r.game })}>
            <BookOpen />
            <span>Правила</span>
          </button>
          {r.b && !r.bot && !rival(r, c.user!.id)?.removed && (
            <Icon label="Сообщить о проблеме" onClick={() => c.open({ kind: 'report', id: r.id })}>
              <FlagIcon />
            </Icon>
          )}
        </div>
      </div>
      {r.status === 'waiting' ? <Waiting r={r} /> : <ActiveBoard r={r} />}
    </div>
  )
}
