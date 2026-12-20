import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy as Clipboard,
  LoaderCircle,
  X,
  TriangleAlert,
} from 'lucide-react'
import { useClub } from './state'
import { games, num, robots, title, type Game, type Person, type Room, type RoundEvent } from './model'
export const joinClass = (...x: unknown[]) => x.filter(Boolean).join(' ')
export function Bolt({ className = '' }: { className?: string }) {
  return (
    <svg className={'bolt ' + className} viewBox="0 0 64 72" fill="none" aria-hidden="true">
      <path
        d="M25 5 5 40h20L12 69 60 28H39L57 5Z"
        fill="#161519"
        stroke="#161519"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path
        d="M22 3 3 37h21L12 66 57 25H36L54 3Z"
        fill="#ffda25"
        stroke="#161519"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path d="M23 7 11 29l15-18h12l7-4Z" fill="white" />
    </svg>
  )
}
export function Coin() {
  return (
    <svg className="coin" viewBox="0 0 32 32" fill="none" aria-label="монет">
      <circle cx="16" cy="16.5" r="14" fill="#f3a322" stroke="#171617" strokeWidth="2.4" />
      <circle cx="16" cy="14.8" r="12.6" fill="#ffdc35" stroke="#191619" strokeWidth="1.7" />
      <path d="M6.7 12.5a9.5 9.5 0 0 1 7-6.7" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
      <path d="m16 7 2.4 4.9 5.3.8-3.85 3.8.9 5.4L16 19.3l-4.8 2.6.95-5.4-3.85-3.8 5.3-.8Z" fill="#231c12" />
    </svg>
  )
}
export function Amount({ n, free = false }: { n: number; free?: boolean }) {
  if (free && !n) return <span className="noStake">Без ставки</span>
  return (
    <span className="amount">
      <Coin />
      {num(n)}
    </span>
  )
}
export function Art({ game }: { game: Game | 'cup' }) {
  return <span aria-hidden="true" className={'art art-' + game} />
}
export function Avatar({ face = 0, size = 40 }: { face?: number; size?: number }) {
  return (
    <span className={'avatar face' + face} style={{ width: size, height: size }} aria-hidden="true">
      <i />
    </span>
  )
}
export function Pl({ player, small = false }: { player: Partial<Person>; small?: boolean }) {
  return (
    <span className="person">
      <Avatar face={player.face} size={small ? 30 : 37} />
      <b className="ell">{player.name}</b>
      {player.bot && <em className="bot-badge">Бот</em>}
    </span>
  )
}
export function GameName({ game, txt = title[game] }: { game: Game; txt?: string }) {
  return (
    <span className="gamename">
      <i className={'tinygame tone-' + game}>
        <Art game={game} />
      </i>
      <b>{txt}</b>
    </span>
  )
}
export const bot = (g: Game) => ({ ...robots[g], id: 'bot', bot: true })
export function Icon({
  label,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      className={joinClass('icon', className)}
      title={label}
      aria-label={label}
      {...props}
    />
  )
}
export function Copy({
  value,
  label = 'Скопировать',
  compact = false,
}: {
  value: string
  label?: string
  compact?: boolean
}) {
  const [done, set] = useState(false)
  const t = useRef(0)
  const c = useClub()
  useEffect(() => () => clearTimeout(t.current), [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      const input = document.createElement('textarea')
      input.value = value
      input.style.position = 'fixed'
      input.style.opacity = '0'
      ;(document.querySelector('dialog[open]') || document.body).appendChild(input)
      input.select()
      let ok = false
      try {
        ok = document.execCommand('copy')
      } finally {
        input.remove()
      }
      if (!ok) {
        c.notify('Выделите текст и скопируйте вручную')
        return
      }
    }
    set(true)
    clearTimeout(t.current)
    t.current = window.setTimeout(() => set(false), 2300)
  }
  return (
    <button
      type="button"
      className={compact ? 'icon' : 'btn light copy'}
      onClick={copy}
      title={label}
      aria-label={label}
    >
      {done ? <Check /> : <Clipboard />}
      {!compact && (done ? 'Скопировано' : label)}
    </button>
  )
}
export function Select({
  value,
  onChange,
  label,
  options,
  disabled = false,
}: {
  value: string
  onChange: (s: string) => void
  label: string
  options: Record<string, string>
  disabled?: boolean
}) {
  return (
    <span className="select">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {Object.entries(options).map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
      <ChevronDown />
    </span>
  )
}
export function GameSelect({
  value,
  change,
  any = 'Все игры',
  only = false,
  available = games,
}: {
  value: string
  change: (v: string) => void
  any?: string
  only?: boolean
  available?: readonly Game[]
}) {
  return (
    <Select
      value={value}
      label="Игра"
      options={{ ...(!only ? { '': any } : {}), ...Object.fromEntries(available.map((g) => [g, title[g]])) }}
      onChange={change}
    />
  )
}
export function Segments({
  value,
  change,
  options,
}: {
  value: string
  change: (v: string) => void
  options: Record<string, string>
}) {
  return (
    <div className="segments">
      {Object.entries(options).map(([key, label]) => (
        <button
          type="button"
          key={key}
          aria-pressed={key === value}
          className={key === value ? 'selected' : ''}
          onClick={() => change(key)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
export function Switch({
  checked,
  change,
  children,
  desc,
  disabled = false,
}: {
  checked: boolean
  change: (v: boolean) => void
  children: ReactNode
  desc?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="switch"
      onClick={() => change(!checked)}
      disabled={disabled}
    >
      <span>
        <b>{children}</b>
        {desc && <small>{desc}</small>}
      </span>
      <i />
    </button>
  )
}
export function Heading({
  children,
  actions,
  small = false,
}: {
  children: ReactNode
  actions?: ReactNode
  small?: boolean
}) {
  return (
    <div className={'section-head' + (small ? ' slight' : '')}>
      <div>
        <h1>{children}</h1>
      </div>
      {actions && <div className="row actions">{actions}</div>}
    </div>
  )
}
export function Empty({
  heading,
  body,
  action,
  art = 'cup',
}: {
  heading: string
  body?: string
  action?: ReactNode
  art?: Game | 'cup' | null
}) {
  return (
    <div className="empty">
      {art && <Art game={art} />}
      <h3>{heading}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  )
}
export function Spinner({ text = 'Загружаем…' }: { text?: string }) {
  return (
    <span className="spinner">
      <LoaderCircle className="rotate" />
      {text}
    </span>
  )
}
export function Problem({ text }: { text: string }) {
  return text ? (
    <div className="problem" role="alert">
      <TriangleAlert />
      {text}
    </div>
  ) : null
}
export function Dialog({
  title,
  children,
  big = false,
  custom = '',
  back,
}: {
  title: string
  children: ReactNode
  big?: boolean
  custom?: string
  back?: () => void
}) {
  const c = useClub()
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const start = useRef(false)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={joinClass(big && 'big', custom)}
      onCancel={(e) => {
        e.preventDefault()
        c.close()
      }}
      onPointerDown={(e) => {
        start.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (start.current && e.target === e.currentTarget) c.close()
      }}
    >
      <div className="dialog-inside">
        <div className="dialog-head">
          {back && (
            <Icon label="Назад" onClick={back}>
              <ChevronLeft />
            </Icon>
          )}
          <h2 id={id}>{title}</h2>
          <Icon label="Закрыть" onClick={c.close} disabled={c.busy}>
            <X />
          </Icon>
        </div>
        {children}
        <Problem text={c.issue} />
      </div>
    </dialog>
  )
}
export function Pager({
  total,
  offset,
  limit,
  onChange,
}: {
  total: number
  offset: number
  limit: number
  onChange: (n: number) => void
}) {
  if (!offset && total <= limit) return null
  return (
    <div className="pager">
      <span>
        {Math.min(offset + 1, total)}–{Math.min(total, offset + limit)} из {num(total)}
      </span>
      <div className="row">
        <Icon
          label="Предыдущая страница"
          onClick={() => onChange(Math.max(offset - limit, 0))}
          disabled={!offset}
        >
          <ChevronLeft />
        </Icon>
        <Icon
          label="Следующая страница"
          onClick={() => onChange(offset + limit)}
          disabled={offset + limit >= total}
        >
          <ChevronRight />
        </Icon>
      </div>
    </div>
  )
}
export function Cta({
  children,
  disabled = false,
  color = 'sun',
  onClick,
  submit = false,
}: {
  children: ReactNode
  disabled?: boolean
  color?: string
  onClick?: () => void
  submit?: boolean
}) {
  const { busy } = useClub()
  return (
    <button
      className={'btn block ' + color}
      type={submit ? 'submit' : 'button'}
      onClick={onClick}
      disabled={disabled || busy}
    >
      {busy ? <Spinner text="Подождите" /> : children}
    </button>
  )
}
export function Flag({ children, tone = '' }: { children: ReactNode; tone?: string }) {
  return <span className={'flag ' + tone}>{children}</span>
}
export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}
export function Transcript({ match, events }: { match: Room; events?: RoundEvent[] }) {
  if (!events?.length) return null
  return (
    <details className="rules transcript">
      <summary>
        Протокол партии
        <ChevronRight />
      </summary>
      <ol>
        {events.map((event, i) => (
          <li key={i}>
            <time>{new Date(event.at).toLocaleTimeString('ru-RU')}</time>
            <b className="ell">{match[event.by]?.name}</b>
            <span>{event.text}</span>
          </li>
        ))}
      </ol>
    </details>
  )
}
