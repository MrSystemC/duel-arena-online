import { useState } from 'react'
import { Check, Dices, Hand, HandFist, Plus, RotateCcw, RotateCw, Scissors, Shuffle, X } from 'lucide-react'
import {
  arrange,
  cardRank,
  cardSuit,
  countCards,
  fits,
  fleet,
  gestures,
  isFleet,
  makeShip,
  other,
  point,
  sum,
} from '../lib/rules.mjs'
import { useClub } from './state'
import { type Bag, type Match } from './model'
import { Art, Flag, Icon } from './ui'

type BoardProps = { r: Match; move: (data: Bag) => void; live: boolean }
export function Noughts({ r, move, live }: BoardProps) {
  const { busy } = useClub()
  const s = r.state
  return (
    <div className="xo-area">
      {live && (
        <div className="turn-tip">
          {s.can ? 'Выберите свободную клетку' : 'Ходит соперник'} · Вы играете за{' '}
          {r.side === s.x ? 'X' : 'O'}
        </div>
      )}
      <div className="xo-grid" role="group" aria-label="Игровое поле">
        {s.board.map((item: string | null, i: number) => (
          <button
            key={i}
            className={(s.line.includes(i) ? 'win-cell ' : '') + (s.last === i ? 'new' : '')}
            disabled={busy || !live || !s.can || !!item}
            aria-label={'Клетка ' + (i + 1) + (item ? ', ' + (item === s.x ? 'крестик' : 'нолик') : '')}
            onClick={() => move({ cell: i })}
          >
            {item ? (
              item === s.x ? (
                <X className="cross" />
              ) : (
                <i className="zero" />
              )
            ) : (
              <span className="preview-mark">{s.x === r.side ? '×' : '○'}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
const Hands = [HandFist, Scissors, Hand]
const handLabel = (i: number) => gestures[i]
function Gesture({ i }: { i: number }) {
  const Glyph = Hands[i]
  return (
    <span className={'gesture gesture' + i}>
      <Glyph />
    </span>
  )
}
const pips = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
function Cube({ n, idx }: { n: number; idx: number }) {
  return (
    <span role="img" aria-label={'Выпало ' + n} className={'cube c' + idx}>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={pips[n - 1]?.includes(i) ? 'pip' : ''} />
      ))}
    </span>
  )
}
function Pair({ pair, small = false }: { pair: number[]; small?: boolean }) {
  return (
    <div className={'pair' + (small ? ' small' : '')}>
      {pair.map((n, i) => (
        <Cube key={i} n={n} idx={i} />
      ))}
    </div>
  )
}
function RoundResults({ r, dice }: { r: Match; dice: boolean }) {
  const s = r.state,
    p = r.side,
    q = other(p)
  if (!s.rounds.length) return null
  return (
    <div className="rounds">
      {[...s.rounds].reverse().map((row: any, i) => {
        const label = (v: any) => (dice ? v.join(' + ') + ' = ' + sum(v) : handLabel(v))
        return (
          <div key={s.rounds.length - i} className="round-row">
            <small>Раунд {s.rounds.length - i}</small>
            <b>{label(row[p])}</b>
            <Flag tone={row.winner === p ? 'green' : row.winner === q ? 'red' : ''}>
              {row.winner === p ? 'Вы' : row.winner === q ? 'Соперник' : 'Ничья'}
            </Flag>
            <b>{label(row[q])}</b>
          </div>
        )
      })}
    </div>
  )
}
export function Simultaneous({ r, move, live }: BoardProps) {
  const { busy } = useClub()
  const s = r.state,
    dice = r.game === 'dice',
    p = r.side,
    q = other(p)
  const last = s.rounds.at(-1),
    waiting = s.ready[p]
  const round = s.rounds.length + 1
  return (
    <div className="simul">
      <div className="round-heading">
        {live ? 'Раунд ' + round + (dice ? ' из 3' : ' · До двух побед') : 'Итоги раундов'}
      </div>
      {live && (
        <div className="turn-tip">
          {waiting
            ? 'Выбор сделан. Ждём соперника.'
            : s.ready[q]
              ? 'Соперник уже готов. Ваш ход!'
              : dice
                ? 'Бросайте обе кости'
                : 'Выберите один из трёх жестов'}
        </div>
      )}
      {dice ? (
        <div key={'dice' + round + String(waiting)} className="dice-stage">
          {waiting ? (
            <>
              <Pair pair={s.pick} />
              <strong>У вас {sum(s.pick)}</strong>
            </>
          ) : last ? (
            <div className="versus-pairs">
              <div>
                <Pair small pair={last[p]} />
                <b>Вы · {sum(last[p])}</b>
              </div>
              <i>VS</i>
              <div>
                <Pair small pair={last[q]} />
                <b>Соперник · {sum(last[q])}</b>
              </div>
            </div>
          ) : (
            <Art game="dice" />
          )}
          {live && !waiting && (
            <button className="btn sun big-play" disabled={busy} onClick={() => move({ kind: 'roll' })}>
              <Dices />
              Бросить кости
            </button>
          )}
        </div>
      ) : (
        <div className="gesture-list">
          {live
            ? gestures.map((g, i) => (
                <button
                  aria-pressed={s.pick === i}
                  key={g}
                  className={'gesture-btn' + (s.pick === i ? ' picked' : '')}
                  disabled={!s.can || busy}
                  onClick={() => move({ pick: i })}
                >
                  <Gesture i={i} />
                  <b>{g}</b>
                </button>
              ))
            : last && (
                <>
                  <div className="hand-final">
                    <Gesture i={last[p]} />
                    <b>Вы</b>
                  </div>
                  <i>VS</i>
                  <div className="hand-final">
                    <Gesture i={last[q]} />
                    <b>Соперник</b>
                  </div>
                </>
              )}
        </div>
      )}
      <RoundResults r={r} dice={dice} />
    </div>
  )
}
function PlayingCard({ n }: { n: number | null }) {
  if (n == null)
    return (
      <div aria-label="Закрытая карта" className="playing-card back">
        <i>Д</i>
      </div>
    )
  const suit = cardSuit(n),
    rank = cardRank(n)
  return (
    <div className={'playing-card' + ('♥♦'.includes(suit) ? ' red-card' : '')} aria-label={rank + ' ' + suit}>
      <span>
        {rank}
        <i>{suit}</i>
      </span>
      <b>{suit}</b>
      <span>
        {rank}
        <i>{suit}</i>
      </span>
    </div>
  )
}
function CardRow({ hand, mine, ready }: { hand: (number | null)[]; mine?: boolean; ready: boolean }) {
  const score = hand.every((n) => n !== null) ? countCards(hand) : null
  return (
    <div className="card-row">
      <div className="card-score">
        {mine ? 'Ваши карты' : 'Карты соперника'}{' '}
        {score !== null ? (
          <Flag tone={score === 21 ? 'green' : score > 21 ? 'red' : ''}>
            {score}
            {score > 21 ? ' · перебор' : ''}
          </Flag>
        ) : ready ? (
          <Flag>Готов</Flag>
        ) : null}
      </div>
      <div className={'hand-row' + (hand.length > 4 ? ' many' : '')}>
        {hand.map((n, i) => (
          <PlayingCard n={n} key={i} />
        ))}
      </div>
    </div>
  )
}
export function TwentyOne({ r, live, move }: BoardProps) {
  const { busy } = useClub()
  const s = r.state
  return (
    <div className="cards-area">
      <CardRow hand={s.opponent} ready={s.ready[other(r.side)]} />
      <div className="separator" />
      <CardRow hand={s.hand} mine ready={s.ready[r.side]} />
      {live &&
        (s.can ? (
          <div className="play-actions">
            <button className="btn sun" disabled={busy} onClick={() => move({ kind: 'hit' })}>
              <Plus />
              Ещё карту
            </button>
            <button className="btn light" disabled={busy} onClick={() => move({ kind: 'stand' })}>
              <Hand />
              Стоп
            </button>
          </div>
        ) : (
          <div className="turn-tip">Набор завершён. Ждём соперника.</div>
        ))}
    </div>
  )
}
type Scan = { hits: number[]; misses: number[]; sunk: number[][]; water: number[] }
const none: Scan = { hits: [], misses: [], sunk: [], water: [] }
const cells = Array.from({ length: 100 }, (_, i) => i)
function Grid({
  label,
  ships = [],
  scan = none,
  last,
  click,
  preview = [],
  over,
}: {
  label: string
  ships?: number[][]
  scan?: Scan
  last?: number
  click?: (n: number) => void
  preview?: number[]
  over?: (i: number) => void
}) {
  const occupied = new Set(ships.flat()),
    sunk = new Set(scan.sunk.flat())
  return (
    <div className="ocean" role="group" aria-label={label} onPointerLeave={() => over?.(-1)}>
      <div className="ocean-header">
        <span />
        {Array.from('АБВГДЕЖЗИК').map((col) => (
          <span key={col}>{col}</span>
        ))}
      </div>
      {cells.map((i) => {
        const hit = scan.hits.includes(i),
          miss = scan.misses.includes(i),
          water = scan.water.includes(i)
        const type = sunk.has(i)
          ? 'sunk'
          : hit
            ? 'hit'
            : miss
              ? 'miss'
              : water
                ? 'water'
                : occupied.has(i)
                  ? 'ship'
                  : preview.includes(i)
                    ? 'preview'
                    : ''
        const name =
          type === 'sunk'
            ? 'потоплен'
            : hit
              ? 'попадание'
              : miss
                ? 'промах'
                : water
                  ? 'вода'
                  : type === 'ship'
                    ? 'корабль'
                    : 'пусто'
        return (
          <div className="sea-item" key={i}>
            {i % 10 === 0 && <span>{Math.floor(i / 10) + 1}</span>}
            <button
              aria-label={point(i) + ' · ' + name}
              data-cell={i}
              className={type + (last === i ? ' last' : '')}
              disabled={!click || hit || miss || water}
              onPointerEnter={() => over?.(i)}
              onClick={() => click?.(i)}
            >
              {hit ? <X /> : miss || water ? <i /> : null}
            </button>
          </div>
        )
      })}
    </div>
  )
}
function FleetSetup({ move }: { move: BoardProps['move'] }) {
  const c = useClub()
  const [ships, store] = useState<number[][]>(() => arrange())
  const [vertical, rotate] = useState(false)
  const [selected, select] = useState(4)
  const [hover, over] = useState(-1)
  const left = fleet
    .filter((n, i) => fleet.indexOf(n) === i)
    .map((n) => ({
      size: n,
      n: fleet.filter((k) => k === n).length - ships.filter((s) => s.length === n).length,
    }))
  const length =
    left.find((x) => x.size === selected && x.n > 0)?.size || left.find((x) => x.n > 0)?.size || 0
  const preview = hover >= 0 ? makeShip(hover, length, vertical) : []
  function place(i: number) {
    const existing = ships.find((ship) => ship.includes(i))
    if (existing) {
      store(ships.filter((k) => k !== existing))
      select(existing.length)
      return
    }
    if (!length) {
      c.notify('Флот в сборе. Уберите корабль, чтобы переставить его.')
      return
    }
    const next = makeShip(i, length, vertical)
    if (!fits(ships, next)) {
      c.notify('Корабли должны помещаться на поле и не касаться друг друга')
      return
    }
    store([...ships, next])
  }
  return (
    <div className="placement">
      <Grid
        label="Расстановка"
        ships={ships}
        click={place}
        preview={fits(ships, preview) ? preview : []}
        over={over}
      />
      <section className="placement-controls">
        <h3>Расставьте флот · {ships.length}/10</h3>
        <p>Нажмите на корабль, чтобы убрать его. Выберите длину и поставьте корабль на поле.</p>
        <div className="fleet-choices">
          {left.map((x) => (
            <button
              key={x.size}
              disabled={!x.n}
              aria-pressed={length === x.size}
              onClick={() => select(x.size)}
            >
              <span>
                {Array.from({ length: x.size }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
              {x.n ? '× ' + x.n : <Check />}
            </button>
          ))}
        </div>
        <div className="row">
          <button className="btn light" onClick={() => rotate(!vertical)}>
            <RotateCw />
            {vertical ? 'Вертикально' : 'Горизонтально'}
          </button>
          <Icon label="Очистить поле" onClick={() => store([])}>
            <RotateCcw />
          </Icon>
        </div>
        <button className="btn light block" onClick={() => store(arrange())}>
          <Shuffle />
          Авторасстановка
        </button>
        <button
          className="btn sun block"
          disabled={!isFleet(ships) || c.busy}
          onClick={() => move({ kind: 'deploy', ships })}
        >
          <Check />
          Флот готов
        </button>
      </section>
    </div>
  )
}
export function Battle({ r, move, live }: BoardProps) {
  const s = r.state,
    { busy } = useClub()
  const [own, toggle] = useState(false)
  const deploy = s.phase === 'setup'
  if (live && deploy && s.can) return <FleetSetup move={move} />
  const last = s.last
  const shot = last
    ? (last.p === r.side ? 'Ваш выстрел' : 'Соперник') +
      ' · ' +
      last.label +
      ' · ' +
      (last.hit === 'sunk' ? 'Потоплен!' : last.hit === 'hit' ? 'Попадание' : 'Мимо')
    : ''
  return (
    <div className="sea-game">
      {live && (
        <b className="turn-tip">
          {deploy
            ? 'Ваш флот готов. Соперник расставляет корабли.'
            : s.can
              ? 'Ваш ход. Выберите цель.'
              : 'Соперник выбирает цель.'}
        </b>
      )}
      {shot && <div className="last-shot">{shot}</div>}
      {!deploy && (
        <div className="sea-tabs">
          <button aria-pressed={!own} onClick={() => toggle(false)}>
            Соперник
          </button>
          <button aria-pressed={own} onClick={() => toggle(true)}>
            Мой флот
          </button>
        </div>
      )}
      <div className={'battle-grid' + (deploy ? ' single' : '')}>
        {!deploy && (
          <section className={own ? 'mobile-hide' : ''}>
            <h3>Поле соперника · {10 - s.radar.sunk.length}/10</h3>
            <Grid
              label="Поле соперника"
              scan={s.radar}
              ships={s.enemy || []}
              last={last?.p === r.side ? last.cell : undefined}
              click={live && s.can && !busy ? (i) => move({ cell: i }) : undefined}
            />
          </section>
        )}
        <section className={!own && !deploy ? 'mobile-hide' : ''}>
          <h3>Мой флот · {10 - s.home.sunk.length}/10</h3>
          <Grid
            label="Мой флот"
            scan={s.home}
            ships={s.ships || []}
            last={last && last.p !== r.side ? last.cell : undefined}
          />
        </section>
      </div>
    </div>
  )
}
