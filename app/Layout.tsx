import { useEffect } from 'react'
import {
  Bell,
  BookOpen,
  ChevronDown,
  Gamepad2,
  History,
  Megaphone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { canAdmin, num, type Page } from './model'
import { useClub } from './state'
import { Avatar, Bolt, Coin, Icon, Spinner } from './ui'
import { Home } from './Home'
import { Dialogs } from './Dialogs'
import { History as HistoryPage, Leaders, WalletPage } from './Pages'
import { RoomPage } from './Room'
import { Admin } from './Admin'
import { DemoHeader } from './PublicAdmin'
import { demoMode } from './demo'

const nav: Record<string, { label: string; glyph: typeof Bell }> = {
  home: { label: 'Лобби', glyph: Gamepad2 },
  history: { label: 'Мои партии', glyph: History },
  leaders: { label: 'Рейтинг', glyph: Trophy },
}
function Header() {
  const c = useClub(),
    p = c.user
  const balance = p?.coins || 0
  const short =
    balance >= 10000
      ? new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 }).format(balance)
      : num(balance)
  const openWallet = () =>
    p ? c.go({ page: 'wallet' }) : c.open({ kind: 'profile', next: { kind: 'request' } })
  return (
    <header className="top">
      <div className="frame top-inner">
        <button className="brand" onClick={() => c.go({ page: 'home' })} aria-label="Дуэль · В лобби">
          <Bolt />
          <span>Дуэль</span>
        </button>
        <nav aria-label="Разделы клуба">
          {Object.entries(nav).map(([v, item]) => {
            const Glyph = item.glyph
            return (
              <button
                key={v}
                aria-current={c.query.page === v ? 'page' : undefined}
                onClick={() => c.go({ page: v as Page })}
              >
                <Glyph />
                {item.label}
              </button>
            )
          })}
        </nav>
        <div className="tools">
          <Icon
            className="sound"
            label={c.sound ? 'Выключить звук' : 'Включить звук'}
            aria-pressed={c.sound}
            onClick={c.switchSound}
          >
            {c.sound ? <Volume2 /> : <VolumeX />}
          </Icon>
          <Icon className="bell" label="Уведомления" onClick={() => c.open({ kind: 'alerts' })}>
            <Bell />
            {!!c.data.unread && <i>{Math.min(99, c.data.unread)}</i>}
          </Icon>
          <div className="wallet-pill">
            <button aria-label="Баланс" title={'Баланс · ' + num(balance)} onClick={openWallet}>
              <Coin />
              <span className="full-balance">{num(balance)}</span>
              <span className="short-balance">{short}</span>
            </button>
            <Icon label="Запрос на пополнение" onClick={() => c.requirePlayer({ kind: 'request' })}>
              <Plus />
            </Icon>
          </div>
          {canAdmin(p) && (
            <Icon className="admin-key" label="Администрирование" onClick={() => c.go({ page: 'admin' })}>
              <ShieldCheck />
              {!!c.data.attention && <i>{Math.min(99, c.data.attention)}</i>}
            </Icon>
          )}
          <button
            className="account"
            aria-label={p ? 'Мой профиль' : 'Войти или создать профиль'}
            onClick={() => c.open({ kind: p ? 'account' : 'profile' })}
          >
            <Avatar face={p?.face} size={40} />
            <span className="ell">{p?.name || (c.data.signed ? 'Профиль' : 'Войти')}</span>
            <ChevronDown />
          </button>
        </div>
      </div>
    </header>
  )
}
export function Layout() {
  const c = useClub(),
    data = c.data,
    page = c.query.page,
    p = c.user
  useEffect(() => {
    document.title =
      (nav[page]?.label ||
        ({ wallet: 'Баланс', room: 'Игровой стол', admin: 'Управление' } as Record<string, string>)[page]) +
      ' · Дуэль'
  }, [page])
  return (
    <div className={'site page-' + page}>
      {demoMode ? <DemoHeader /> : <Header />}
      <main className="frame">
        {data.config.banner && page !== 'room' && (
          <div className="notice-line">
            <Megaphone />
            {data.config.banner}
          </div>
        )}
        {c.offline && (
          <div role="alert" className="notice-line error">
            <span>{c.offline}</span>
            <button className="under" onClick={() => c.refresh()}>
              <RefreshCw />
              Обновить
            </button>
          </div>
        )}
        {p?.ban && page !== 'admin' && (
          <div className="notice-line error">Доступ к играм приостановлен. {p.ban}</div>
        )}
        {p?.active && page !== 'room' && page !== 'admin' && (
          <div className="notice-line">
            <Gamepad2 />
            <span>У вас есть открытый стол</span>
            <button className="under" onClick={() => c.go({ page: 'room', id: p.active! })}>
              Вернуться в игру
            </button>
          </div>
        )}
        {page === 'home' ? (
          <Home />
        ) : page !== 'room' && !data.now && !c.offline ? (
          <div className="screen-loading">
            <Spinner />
          </div>
        ) : page === 'history' ? (
          <HistoryPage />
        ) : page === 'leaders' ? (
          <Leaders />
        ) : page === 'wallet' ? (
          <WalletPage />
        ) : page === 'admin' ? (
          <Admin />
        ) : (
          <RoomPage />
        )}
      </main>
      <footer className="frame">
        <span>Дуэль · Игровые монеты не имеют денежной стоимости</span>
        <div className="row">
          <button onClick={() => c.open({ kind: 'help' })}>
            <BookOpen />
            Правила
          </button>
          <button onClick={() => c.go({ page: 'admin' })}>
            <ShieldCheck />
            Управление
          </button>
        </div>
      </footer>
      <Dialogs />
      {c.toast && (
        <div role="status" className="toast" key={c.toast}>
          {c.toast}
        </div>
      )}
    </div>
  )
}
