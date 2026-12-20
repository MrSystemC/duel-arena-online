import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Ban,
  ChevronRight,
  Coins,
  Download,
  FileClock,
  Gamepad2,
  LayoutDashboard,
  Mail,
  MessageSquare,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  Shield,
  UsersRound,
  Wallet,
} from 'lucide-react'
import { useClub } from './state'
import {
  api,
  canAdmin,
  canFinance,
  date,
  fullDate,
  games,
  ledgerNames,
  num,
  requestNames,
  roleNames,
  roomNames,
  signed,
  title,
  type AdminView,
  type Ask,
  type Bag,
  type Config,
  type Entry,
  type ModalSpec,
  type Report,
  type Room,
  type User,
} from './model'
import {
  Amount,
  Avatar,
  Copy,
  Cta,
  Dialog,
  Empty,
  Flag,
  GameName,
  GameSelect,
  Heading,
  Icon,
  Pager,
  Pl,
  Problem,
  Select,
  Spinner,
  Stat,
  Switch,
  Transcript,
} from './ui'
import { PublicAdmin } from './PublicAdmin'
import { demoMode } from './demo'

const tabs: Record<string, { name: string; icon: typeof Shield; manager?: boolean }> = {
  overview: { name: 'Обзор', icon: LayoutDashboard },
  requests: { name: 'Пополнения', icon: Coins, manager: true },
  players: { name: 'Игроки', icon: UsersRound },
  tables: { name: 'Столы', icon: Gamepad2 },
  ledger: { name: 'Операции', icon: ReceiptText, manager: true },
  reports: { name: 'Обращения', icon: MessageSquare },
  audit: { name: 'Аудит', icon: FileClock, manager: true },
  settings: { name: 'Настройки', icon: Settings, manager: true },
}
const auditLabels: Record<string, string> = {
  approve: 'Пополнение',
  decline: 'Отказ',
  adjust: 'Корректировка',
  role: 'Смена роли',
  block: 'Блокировка',
  unblock: 'Разблокировка',
  message: 'Сообщение',
  respond: 'Ответ игроку',
  settings: 'Настройки',
  void: 'Отмена партии',
  owner: 'Владелец',
}
const fields: Record<string, Record<string, string>> = {
  requests: {
    '': 'Все запросы',
    pending: 'Ожидают',
    approved: 'Одобрены',
    rejected: 'Отклонены',
    cancelled: 'Отменены',
  },
  players: {
    '': 'Все игроки',
    online: 'В сети',
    blocked: 'Блокировки',
    member: 'С аккаунтом',
    staff: 'Команда',
  },
  tables: { '': 'Все столы', active: 'Открытые и в игре', ...roomNames, bot: 'Тренировки' },
  ledger: { '': 'Все операции', ...ledgerNames },
  reports: { '': 'Все обращения', pending: 'В работе', closed: 'Закрыты' },
  audit: { '': 'Все события', ...auditLabels },
}
function Overview({ data: d }: { data: AdminView }) {
  const c = useClub(),
    manager = canFinance(c.user)
  const today = Math.floor(c.data.now / 86400000)
  const days = Array.from({ length: 7 }, (_, i) => today - 6 + i)
  const week = days.map((day) => ({
    day: new Date(day * 86400000).toLocaleDateString('ru-RU', {
      timeZone: 'UTC',
      day: '2-digit',
      month: '2-digit',
    }),
    value: d.week.find((v: Bag) => v.day === day)?.games || 0,
  }))
  const peak = Math.max(1, ...week.map((v) => v.value))
  const reconciled = manager && d.granted + d.adjusted === d.coins + d.locked && d.recorded === d.coins
  const count = games.reduce((s, g) => s + (d.games.find((row: Bag) => row.game === g)?.games || 0), 0)
  const stat = (tab: string, label: string, n: number, status = '') => (
    <button className="panel metric-button" key={label} onClick={() => c.go({ page: 'admin', tab, status })}>
      <Stat value={num(n)} label={label} />
      <ChevronRight />
    </button>
  )
  return (
    <>
      <div className="dash-metrics">
        {stat('players', 'Всего игроков', d.users)}
        {stat('players', 'Сейчас онлайн', d.online, 'online')}
        {stat('tables', 'Активные столы', d.counts.tables, 'active')}
        {stat('reports', 'Обращения', d.counts.reports, 'pending')}
        {manager && (
          <>
            {stat('requests', 'Ждут монеты', d.counts.requests, 'pending')}
            {stat('ledger', 'На балансах', d.coins)}
            {stat('tables', 'В ставках', d.locked, 'active')}
            {stat('ledger', 'Начислено сегодня', d.issued, 'topup')}
          </>
        )}
      </div>
      <div className="dash-charts">
        <div className="panel">
          <h3>Партии за неделю</h3>
          <div className="week-graph">
            {week.map((x) => (
              <div key={x.day}>
                <b>{x.value}</b>
                <i style={{ height: Math.max(3, (110 * x.value) / peak) }} />
                <small>{x.day}</small>
              </div>
            ))}
          </div>
        </div>
        <div className="panel">
          <h3>Популярность игр</h3>
          {games.map((game) => {
            const n = d.games.find((row: Bag) => row.game === game)?.games || 0
            return (
              <div key={game} className="pop-row">
                <span>{title[game]}</span>
                <div>
                  <i style={{ width: count ? (n / count) * 100 + '%' : '0' }} />
                </div>
                <b>{num(n)}</b>
              </div>
            )
          })}
        </div>
      </div>
      <div className="panel facts">
        <span>
          Новых игроков сегодня <b>{d.newcomers}</b>
        </span>
        <span>
          Заблокировано <b>{d.blocked}</b>
        </span>
        <span>
          Завершено партий <b>{num(count)}</b>
        </span>
      </div>
      {manager && (
        <details className="panel check-ledger">
          <summary>
            Сверка монет{' '}
            <Flag tone={reconciled ? 'green' : 'red'}>
              {reconciled ? 'Баланс сходится' : 'Есть расхождение'}
            </Flag>
            <ChevronRight />
          </summary>
          <Detail name="Одобрено за всё время">{num(d.granted)}</Detail>
          <Detail name="Корректировки">{signed(d.adjusted)}</Detail>
          <Detail name="У игроков и в ставках">{num(d.coins + d.locked)}</Detail>
          <Detail name="Остаток по журналу операций">{num(d.recorded)}</Detail>
          <p className="hint">
            Баланс игроков вместе со ставками должен совпадать с суммой начислений и корректировок. Сумма всех
            записей в журнале равна свободному остатку на счетах.
          </p>
        </details>
      )}
      <p className="hint">
        Итоги онлайн-партий без тренировок. День начинается в 00:00 UTC. Начисления учитывают одобренные
        запросы. Активность определяется за последнюю минуту.
      </p>
    </>
  )
}
function SettingsPanel({ config }: { config: Config }) {
  const c = useClub()
  const [form, set] = useState({ ...config })
  const numField = (
    k: 'maxStake' | 'maxRequest' | 'seconds' | 'waitMinutes',
    label: string,
    min: number,
    max: number,
  ) => (
    <label>
      {label}
      <input
        type="number"
        value={form[k] || ''}
        min={min}
        max={max}
        required
        onChange={(e) => set({ ...form, [k]: Number(e.target.value) })}
      />
      <small>
        {num(min)}–{num(max)}
      </small>
    </label>
  )
  const toggle = (k: 'paused' | 'registrations' | 'stakes', label: string, desc: string) => (
    <Switch checked={form[k]} change={(v) => set({ ...form, [k]: v })} desc={desc}>
      {label}
    </Switch>
  )
  const stale = config.rev !== form.rev
  return (
    <form
      className="stack admin-settings"
      onSubmit={(e) => {
        e.preventDefault()
        c.open({
          kind: 'confirm',
          heading: 'Изменить настройки?',
          desc: 'Обновление будет видно всем игрокам. Лимиты и таймеры применяются к новым столам. Начатые игры продолжатся.',
          button: 'Применить',
          accept: () =>
            c.action('settings', { config: form }, 'Настройки сохранены', () =>
              set({ ...form, rev: form.rev + 1 }),
            ),
        })
      }}
    >
      <div className="panel stack">
        <h3>Режим работы</h3>
        {toggle('paused', 'Пауза новых партий', 'Завершить текущие партии можно будет в штатном режиме.')}
        {toggle('registrations', 'Регистрация', 'Разрешить создание игровых профилей.')}
        {toggle('stakes', 'Ставки в монетах', 'При выключении останутся игры без ставки.')}
      </div>
      <div className="panel stack">
        <h3>Лимиты и таймеры</h3>
        <div className="field-grid">
          {numField('maxStake', 'Максимальная ставка', 1, 1000000)}
          {numField('maxRequest', 'Лимит одного запроса', 1, 1000000)}
          {numField('seconds', 'Ход, секунд', 30, 300)}
          {numField('waitMinutes', 'Ожидание, минут', 2, 60)}
        </div>
      </div>
      <div className="panel stack">
        <h3>Доступные игры</h3>
        {games.map((g) => (
          <Switch
            key={g}
            checked={!form.disabled.includes(g)}
            change={(on) =>
              set({ ...form, disabled: on ? form.disabled.filter((t) => g !== t) : [...form.disabled, g] })
            }
          >
            <GameName game={g} />
          </Switch>
        ))}
      </div>
      <div className="panel stack">
        <h3>Объявление клуба</h3>
        <label>
          Текст на страницах игроков
          <textarea
            rows={3}
            maxLength={260}
            placeholder="Оставьте пустым, чтобы скрыть объявление"
            value={form.banner}
            onChange={(e) => set({ ...form, banner: e.target.value })}
          />
        </label>
        {stale && <Problem text="Другой сотрудник обновил настройки. Загрузите актуальную версию." />}
        <div className="row">
          <button className="btn sun" disabled={stale || c.busy} type="submit">
            Сохранить
          </button>
          <button type="button" className="btn light" onClick={() => set({ ...config })}>
            {stale ? 'Загрузить' : 'Отменить правки'}
          </button>
        </div>
      </div>
    </form>
  )
}
function DataRow({ tab, row: r }: { tab: string; row: any }) {
  const { open } = useClub()
  const player = (name = r.name, face = r.face) => <Pl player={{ name, face }} small />
  const go = (m: ModalSpec) => () => open(m)
  if (tab === 'requests')
    return (
      <button className="admin-row" onClick={go({ kind: 'adminRequest', ticket: r })}>
        <div>
          {player()}
          <small>{date(r.created)}</small>
        </div>
        <div>
          <Amount n={r.amount} />
          <small>{r.paid ? 'Зачислено ' + num(r.paid) : r.note || 'Без комментария'}</small>
        </div>
        <Flag tone={r.status === 'pending' ? 'yellow' : r.status === 'approved' ? 'green' : ''}>
          {requestNames[r.status]}
        </Flag>
        <ChevronRight />
      </button>
    )
  if (tab === 'players')
    return (
      <button className="admin-row" onClick={go({ kind: 'adminPlayer', pid: r.id })}>
        <div>
          {player()}
          <small>{r.kind === 'guest' ? 'Гость' : roleNames[r.role]}</small>
        </div>
        <div>
          {r.coins != null && <Amount n={r.coins} />}
          <small>Активность · {date(r.seen)}</small>
        </div>
        <Flag tone={r.ban ? 'red' : r.active ? 'green' : ''}>
          {r.ban ? 'Блокировка' : r.active ? 'За столом' : 'Свободен'}
        </Flag>
        <ChevronRight />
      </button>
    )
  if (tab === 'tables')
    return (
      <button className="admin-row" onClick={go({ kind: 'adminTable', match: r })}>
        <div>
          <GameName game={r.game} />
          <small>
            {r.id} · {r.bot ? 'Бот' : r.hidden ? 'Закрытый' : 'Открытый'}
          </small>
        </div>
        <div>
          <b>
            {r.a.name}
            {r.b ? ' / ' + r.b.name : ''}
          </b>
          <small>
            {date(r.updated)} · {r.stake ? num(r.stake) + ' мон.' : 'Без ставки'}
          </small>
        </div>
        <Flag tone={r.status === 'playing' ? 'green' : r.status === 'waiting' ? 'yellow' : ''}>
          {roomNames[r.status]}
        </Flag>
        <ChevronRight />
      </button>
    )
  if (tab === 'reports')
    return (
      <button className="admin-row" onClick={go({ kind: 'adminReport', ticket: r })}>
        <div>
          {player()}
          <small>{date(r.created)}</small>
        </div>
        <div>
          <b>{r.room}</b>
          <small>{r.note}</small>
        </div>
        <Flag tone={r.status === 'pending' ? 'yellow' : ''}>{requestNames[r.status]}</Flag>
        <ChevronRight />
      </button>
    )
  if (tab === 'ledger')
    return (
      <button className="admin-row" onClick={go({ kind: 'adminLog', entry: r, ledger: true })}>
        <div>
          {player()}
          <small>{date(r.created)}</small>
        </div>
        <div>
          <b>{ledgerNames[r.kind]}</b>
          <small>{r.note}</small>
        </div>
        <b className={r.delta > 0 ? 'positive' : ''}>{signed(r.delta)}</b>
        <ChevronRight />
      </button>
    )
  return (
    <button className="admin-row" onClick={go({ kind: 'adminLog', entry: r })}>
      <div>
        {player()}
        <small>{date(r.created)}</small>
      </div>
      <div>
        <b>{auditLabels[r.kind]}</b>
        <small>{r.detail}</small>
      </div>
      <small>{r.ref}</small>
      <ChevronRight />
    </button>
  )
}
function AdminList({ d }: { d: AdminView }) {
  const c = useClub(),
    q = c.query,
    tab = d.tab
  const [search, write] = useState(q.search || '')
  const apply = (change: Bag) => c.go({ ...q, offset: 0, ...change }, true)
  const [exporting, set] = useState(false)
  const cancel = useRef(false)
  useEffect(
    () => () => {
      cancel.current = true
    },
    [],
  )
  const exportFile = async () => {
    set(true)
    try {
      const rows: Bag[] = []
      for (let offset = 0; offset < Math.max(1, d.total); offset += 40) {
        if (cancel.current) return
        const res = await api('sync', { ...q, offset })
        if (!res.admin) throw Error('Проверьте права.')
        rows.push(...res.admin.rows)
        if (!res.admin.rows.length || offset >= 4960) break
      }
      if (cancel.current) return
      const unique = Array.from(new Map(rows.map((r) => [r.id, r])).values())
      const url = URL.createObjectURL(
        new Blob([JSON.stringify({ time: new Date().toISOString(), filters: q, rows: unique }, null, 2)], {
          type: 'application/json',
        }),
      )
      const a = document.createElement('a')
      a.href = url
      a.download = 'duel-' + tab + '-' + new Date().toISOString().slice(0, 10) + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      c.notify('Выгружено записей · ' + unique.length)
    } catch (e) {
      c.notify((e as Error).message)
    } finally {
      set(false)
    }
  }
  return (
    <>
      <div className="admin-filters">
        <form
          className="searchbox"
          onSubmit={(e) => {
            e.preventDefault()
            apply({ search })
          }}
        >
          <input
            type="search"
            aria-label="Поиск"
            maxLength={60}
            placeholder="Ник или ID"
            value={search}
            onChange={(e) => write(e.target.value)}
          />
          <button type="submit" className="icon" aria-label="Найти">
            <Search />
          </button>
        </form>
        <Select
          label="Фильтр"
          value={q.status || ''}
          onChange={(v) => apply({ status: v })}
          options={fields[tab]}
        />
        {tab === 'tables' && <GameSelect value={q.game || ''} change={(game) => apply({ game })} />}
        {canFinance(c.user) && (
          <button
            className="btn light small"
            title="JSON по текущему фильтру, до 5000 строк"
            disabled={!d.total || exporting}
            onClick={exportFile}
          >
            <Download />
            {exporting ? 'Выгрузка…' : 'JSON'}
          </button>
        )}
      </div>
      <div className="spread result-count">
        <span>Найдено · {num(d.total)}</span>
        {(q.status || q.search || q.game) && (
          <button
            className="under"
            onClick={() => {
              write('')
              c.go({ page: 'admin', tab }, true)
            }}
          >
            Сбросить фильтры
          </button>
        )}
      </div>
      <div className="panel admin-list">
        {d.rows.length ? (
          d.rows.map((row) => <DataRow key={row.id} tab={tab} row={row} />)
        ) : (
          <Empty
            heading="Записей нет"
            body="Когда появятся данные, они отобразятся в этом разделе."
            art={null}
          />
        )}
        <Pager total={d.total} limit={d.limit} offset={d.offset} onChange={(offset) => apply({ offset })} />
      </div>
      {canFinance(c.user) && (
        <p className="hint">Выгрузка включает до 5 000 последних записей по текущему фильтру.</p>
      )}
    </>
  )
}
export function Admin() {
  const c = useClub(),
    d = c.data.admin
  const u = c.user
  const tab = c.query.tab || 'overview'
  if (!canAdmin(u)) return <PublicAdmin />
  return (
    <>
      <Heading
        actions={
          <>
            <Flag tone="yellow">
              {demoMode ? 'Демо · ' : ''}
              {roleNames[u!.role]}
            </Flag>
            {!demoMode && (
              <a href="/admin/demo" className="btn light small">
                Демоверсия
              </a>
            )}
          </>
        }
      >
        Управление
      </Heading>
      <div className="admin-layout">
        <aside className="admin-nav">
          {Object.entries(tabs)
            .filter(([, item]) => canFinance(u) || !item.manager)
            .map(([v, item]) => {
              const Glyph = item.icon
              const count = d?.counts[v as keyof typeof d.counts]
              return (
                <button
                  key={v}
                  className={tab === v ? 'active' : ''}
                  onClick={() =>
                    c.go({
                      page: 'admin',
                      tab: v,
                      status: ['requests', 'reports'].includes(v) ? 'pending' : '',
                    })
                  }
                >
                  <Glyph />
                  {item.name}
                  {count ? <b>{count}</b> : null}
                </button>
              )
            })}
        </aside>
        <div className="admin-main">
          <div className="spread">
            <h2>{tabs[tab]?.name || 'Раздел'}</h2>
            <Icon
              label="Обновить данные"
              className="outlined"
              disabled={c.busy}
              onClick={() => void c.refresh()}
            >
              <RefreshCw />
            </Icon>
          </div>
          {!d || d.tab !== tab ? (
            c.offline ? null : (
              <Spinner />
            )
          ) : tab === 'overview' ? (
            <Overview data={d} />
          ) : tab === 'settings' ? (
            <SettingsPanel config={d.config} />
          ) : (
            <AdminList key={tab} d={d} />
          )}
        </div>
      </div>
    </>
  )
}

function Detail({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="spread detail">
      <span>{name}</span>
      <b>{children}</b>
    </div>
  )
}
function RequestReview({ r }: { r: Ask }) {
  const c = useClub()
  const [amount, write] = useState(String(r.amount))
  const [reply, respond] = useState('')
  const [mode, pick] = useState<'approve' | 'decline'>('approve')
  const approved = mode === 'approve'
  return (
    <Dialog title="Запрос на пополнение">
      <div className="spread">
        <Pl player={r} />
        <button className="under" onClick={() => c.open({ kind: 'adminPlayer', pid: r.pid })}>
          Профиль
        </button>
      </div>
      <Detail name="Дата">{fullDate(r.created)}</Detail>
      <Detail name="Запрос">
        <Amount n={r.amount} />
      </Detail>
      {r.coins != null && (
        <Detail name="На балансе">
          <Amount n={r.coins} />
        </Detail>
      )}
      {!!r.ban && <Problem text={'Игрок заблокирован. ' + r.ban} />}
      {r.note && <p className="quote">{r.note}</p>}
      {r.status === 'pending' ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void c.action(
              mode,
              { id: r.id, amount: Number(amount), reply },
              approved ? 'Монеты зачислены' : 'Запрос отклонён',
            )
          }}
        >
          <div className="segments">
            <button type="button" className={approved ? 'selected' : ''} onClick={() => pick('approve')}>
              Одобрить
            </button>
            <button type="button" className={!approved ? 'selected' : ''} onClick={() => pick('decline')}>
              Отклонить
            </button>
          </div>
          {approved && (
            <label>
              Сумма начисления
              <input
                type="number"
                min={1}
                max={r.amount}
                required
                value={amount}
                onChange={(e) => write(e.target.value)}
              />
            </label>
          )}
          <label>
            {approved ? 'Комментарий игроку' : 'Причина отказа'}
            <textarea
              rows={2}
              minLength={approved ? 0 : 3}
              maxLength={200}
              required={!approved}
              value={reply}
              onChange={(e) => respond(e.target.value)}
            />
          </label>
          <Cta submit disabled={!!r.ban && approved} color={approved ? 'sun' : 'coral'}>
            {approved ? 'Начислить ' + num(Number(amount)) : 'Отклонить запрос'}
          </Cta>
        </form>
      ) : (
        <>
          <Detail name="Решение">{requestNames[r.status]}</Detail>
          <Detail name="Начислено">
            <Amount n={r.paid} />
          </Detail>
          {r.reply && <p>{r.reply}</p>}
        </>
      )}
    </Dialog>
  )
}
function PlayerReview({ pid }: { pid: string }) {
  const c = useClub()
  const [details, set] = useState<{ player: User; recent: Room[]; ledger: Entry[] } | null>(null)
  const [error, warn] = useState('')
  useEffect(() => {
    let closed = false
    void api('inspect', { pid })
      .then((d) => {
        if (!closed) set(d as any)
      })
      .catch((e) => {
        if (!closed) warn(e.message)
      })
    return () => {
      closed = true
    }
  }, [pid])
  const p = details?.player
  const actor = c.user!
  function open(op: string) {
    c.open({ kind: 'adminAction', op, player: p })
  }
  if (!details || !p)
    return <Dialog title="Данные игрока">{error ? <Problem text={error} /> : <Spinner />}</Dialog>
  const canEdit = actor.role === 'owner' || p.role === 'player'
  return (
    <Dialog title="Данные игрока" big>
      <div className="row profile-summary">
        <Avatar face={p.face} size={62} />
        <div className="grow">
          <h3>{p.name}</h3>
          <span>
            {roleNames[p.role]} · {p.kind === 'member' ? 'ChatGPT' : 'Гость'}
          </span>
        </div>
        {p.coins != null && <Amount n={p.coins} />}
      </div>
      <div className="spread">
        <small>ID · {p.id}</small>
        <Copy value={p.id} compact />
      </div>
      <Detail name="В клубе с">{date(p.created)}</Detail>
      <Detail name="Последняя активность">{fullDate(p.seen!)}</Detail>
      <Detail name="Победы / ничьи / поражения">
        {p.wins} / {p.draws} / {p.losses}
      </Detail>
      {p.ban && <Problem text={'Блокировка · ' + p.ban} />}
      {p.active && (
        <button className="under" onClick={() => c.go({ page: 'admin', tab: 'tables', search: p.active! })}>
          Стол {p.active}
        </button>
      )}
      <div className="admin-buttons">
        {canFinance(actor) && canEdit && !p.ban && (
          <button className="btn sun" onClick={() => open('adjust')}>
            <Wallet />
            Баланс
          </button>
        )}
        <button className="btn light" onClick={() => open('message')}>
          <Mail />
          Сообщение
        </button>
        {actor.role === 'owner' && p.role !== 'owner' && p.kind === 'member' && !p.ban && (
          <button className="btn light" onClick={() => open('role')}>
            <Shield />
            Роль
          </button>
        )}
        {canEdit && p.role !== 'owner' && (
          <button className="btn light" onClick={() => open(p.ban ? 'unblock' : 'block')}>
            <Ban />
            {p.ban ? 'Разблокировать' : 'Заблокировать'}
          </button>
        )}
      </div>
      {actor.role === 'owner' && p.kind === 'guest' && (
        <p className="hint">Для назначения роли сотрудника игроку нужно привязать ChatGPT.</p>
      )}
      {canFinance(actor) && (
        <div className="row">
          <button className="under" onClick={() => c.go({ page: 'admin', tab: 'requests', search: p.id })}>
            Все запросы
          </button>
          <button className="under" onClick={() => c.go({ page: 'admin', tab: 'ledger', search: p.id })}>
            Все операции
          </button>
        </div>
      )}
      {details.recent.length > 0 && (
        <details className="rules">
          <summary>
            Последние партии
            <ChevronRight />
          </summary>
          {details.recent.map((r) => (
            <button
              className="admin-compact"
              key={r.id}
              onClick={() => c.open({ kind: 'adminTable', match: r })}
            >
              <span>
                {title[r.game]} · {roomNames[r.status]}
              </span>
              <small>{date(r.updated)}</small>
            </button>
          ))}
        </details>
      )}
      {details.ledger.length > 0 && (
        <details className="rules">
          <summary>
            Последние операции
            <ChevronRight />
          </summary>
          {details.ledger.map((e) => (
            <button
              className="admin-compact"
              key={e.id}
              onClick={() => c.open({ kind: 'adminLog', entry: e, ledger: true })}
            >
              <span>
                {ledgerNames[e.kind]} · {date(e.created)}
              </span>
              <b>{signed(e.delta)}</b>
            </button>
          ))}
        </details>
      )}
    </Dialog>
  )
}
function ActionForm({ m }: { m: ModalSpec }) {
  const c = useClub(),
    p = m.player as User,
    op = m.op
  const [role, set] = useState(p.role)
  const [amount, write] = useState('')
  const [reason, note] = useState('')
  const [negative, minus] = useState(false)
  const delta = Number(amount) * (negative ? -1 : 1)
  const heading = (
    {
      message: 'Сообщение',
      block: 'Заблокировать игрока',
      unblock: 'Снять блокировку',
      role: 'Роль сотрудника',
      adjust: 'Изменить баланс',
    } as Record<string, string>
  )[op]
  return (
    <Dialog title={heading} back={() => c.open({ kind: 'adminPlayer', pid: p.id })}>
      <div className="spread">
        <Pl player={p} />
        {p.coins != null && <Amount n={p.coins} />}
      </div>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void c.action(
            op,
            { pid: p.id, reason, message: reason, amount: delta, role },
            'Действие выполнено',
            () => c.open({ kind: 'adminPlayer', pid: p.id }),
          )
        }}
      >
        {op === 'adjust' && (
          <>
            <div className="segments">
              <button type="button" onClick={() => minus(false)} className={!negative ? 'selected' : ''}>
                Начислить
              </button>
              <button type="button" onClick={() => minus(true)} className={negative ? 'selected' : ''}>
                Списать
              </button>
            </div>
            <label>
              Сумма
              <input
                type="number"
                min={1}
                max={negative ? Math.min(p.coins, 1000000) : 1000000}
                required
                value={amount}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <Detail name="Ожидаемый баланс">{num(p.coins + delta)}</Detail>
          </>
        )}
        {op === 'role' && (
          <>
            <Select
              label="Новая роль"
              options={{ player: 'Игрок', mod: 'Модератор', admin: 'Администратор' }}
              value={role}
              onChange={set}
            />
            <p className="hint">
              Модератор управляет столами, игроками и спорами. Администратор также получает доступ к финансам,
              настройкам и журналу аудита.
            </p>
          </>
        )}
        <label>
          {op === 'message' ? 'Личное уведомление' : 'Основание'}
          <textarea
            required
            minLength={3}
            rows={3}
            value={reason}
            maxLength={op === 'message' ? 350 : 200}
            onChange={(e) => note(e.target.value)}
          />
        </label>
        <Cta
          submit
          color={negative || op === 'block' ? 'coral' : 'sun'}
          disabled={op === 'role' && p.role === role}
        >
          {op === 'message'
            ? 'Отправить'
            : op === 'adjust'
              ? (negative ? 'Списать ' : 'Начислить ') + num(Number(amount))
              : 'Подтвердить'}
        </Cta>
      </form>
    </Dialog>
  )
}
function TableReview({ match }: { match: Room }) {
  const c = useClub()
  const [record, set] = useState<Bag | null>(null)
  const [error, warn] = useState('')
  const [version, refresh] = useState(0)
  useEffect(() => {
    let stop = false
    void api('protocol', { id: match.id })
      .then((result) => {
        if (!stop) {
          set(result)
          warn('')
        }
      })
      .catch((e) => {
        if (!stop) warn(e.message)
      })
    return () => {
      stop = true
    }
  }, [match.id, version])
  const r: Room = record?.match || match
  return (
    <Dialog title="Проверка стола" big>
      <div className="spread">
        <GameName game={r.game} />
        <Flag>{roomNames[r.status]}</Flag>
      </div>
      <Detail name="Код">{r.id}</Detail>
      <Detail name="Доступ">{r.bot ? 'Бот' : r.hidden ? 'Закрытый' : 'Открытый'}</Detail>
      <Detail name="Создан">{fullDate(r.created)}</Detail>
      <Detail name={r.until ? 'Крайний срок' : 'Завершён'}>{fullDate(r.until || r.updated)}</Detail>
      <Detail name="Ставка с игрока">
        <Amount n={r.stake} free />
      </Detail>
      {[r.a, r.b].map(
        (p) =>
          p &&
          !p.bot && (
            <button
              key={p.id}
              disabled={p.removed}
              className="admin-compact"
              onClick={() => c.open({ kind: 'adminPlayer', pid: p.id })}
            >
              <Pl player={p} />
              <ChevronRight />
            </button>
          ),
      )}
      {r.reason && <p>{r.reason}</p>}
      {r.status === 'done' && (
        <Detail name="Результат">
          {r.outcome === 'draw' ? 'Ничья' : 'Победитель · ' + (r.outcome === 'a' ? r.a.name : r.b?.name)}
        </Detail>
      )}
      {error ? (
        <Problem text={error} />
      ) : !record ? (
        <Spinner />
      ) : (
        <>
          {r.status !== 'waiting' && <Detail name="Ходов">{record.steps}</Detail>}
          <Transcript match={r} events={record.events} />
          {!!record.ledger?.length && (
            <details className="rules">
              <summary>
                Движение монет
                <ChevronRight />
              </summary>
              {record.ledger.map((e: Entry) => (
                <div className="movement" key={e.id}>
                  <div className="grow">
                    <b>
                      {e.name} · {ledgerNames[e.kind]}
                    </b>
                    <small>{fullDate(e.created)}</small>
                  </div>
                  <strong className={e.delta > 0 ? 'positive' : ''}>{signed(e.delta)}</strong>
                </div>
              ))}
            </details>
          )}
        </>
      )}
      {r.status === 'playing' && (
        <p className="hint">Пока идёт игра, ходы и закрытые данные недоступны даже сотрудникам клуба.</p>
      )}
      {(!!r.until || !!error) && (
        <button className="under" onClick={() => refresh((v) => v + 1)}>
          <RefreshCw />
          Обновить статус
        </button>
      )}
      {!r.bot && !!r.until && (
        <details className="rules">
          <summary>
            Принудительно закрыть
            <ChevronRight />
          </summary>
          <p>Партия отменится. Обе ставки вернутся игрокам, рейтинг останется прежним.</p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              void c.action(
                'void',
                { id: r.id, reason: new FormData(e.currentTarget).get('reason') },
                'Стол закрыт',
              )
            }}
          >
            <label>
              Причина
              <textarea rows={2} required name="reason" minLength={3} maxLength={200} />
            </label>
            <Cta submit color="coral">
              Закрыть с возвратом ставок
            </Cta>
          </form>
        </details>
      )}
    </Dialog>
  )
}
function ResponseForm({ r }: { r: Report }) {
  const c = useClub()
  return (
    <Dialog title="Обращение игрока">
      <Detail name="Дата">{fullDate(r.created)}</Detail>
      <button className="admin-compact" onClick={() => c.open({ kind: 'adminPlayer', pid: r.pid })}>
        Автор · {r.name}
        <ChevronRight />
      </button>
      <button className="admin-compact" onClick={() => c.open({ kind: 'adminPlayer', pid: r.opponent })}>
        Соперник · {r.target}
        <ChevronRight />
      </button>
      <button className="under" onClick={() => c.go({ page: 'admin', tab: 'tables', search: r.room })}>
        Стол {r.room}
      </button>
      <p className="quote">{r.note}</p>
      {r.status === 'pending' ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void c.action(
              'respond',
              { id: r.id, reply: new FormData(e.currentTarget).get('reply') },
              'Ответ отправлен',
            )
          }}
        >
          <label>
            Ответ автору
            <textarea rows={4} minLength={3} maxLength={400} name="reply" required />
          </label>
          <Cta submit>Ответить и закрыть</Cta>
        </form>
      ) : (
        <p>Решение · {r.reply}</p>
      )}
    </Dialog>
  )
}
export function AdminDialog({ m }: { m: ModalSpec }) {
  const c = useClub()
  if (!canAdmin(c.user)) return null
  switch (m.kind) {
    case 'adminRequest':
      return <RequestReview r={m.ticket} />
    case 'adminPlayer':
      return <PlayerReview pid={m.pid} />
    case 'adminAction':
      return <ActionForm m={m} />
    case 'adminTable':
      return <TableReview match={m.match} />
    case 'adminReport':
      return <ResponseForm r={m.ticket} />
    case 'adminLog': {
      const e = m.entry
      return (
        <Dialog title={m.ledger ? 'Запись баланса' : 'Журнал действий'}>
          <Detail name="Действие">{m.ledger ? ledgerNames[e.kind] : auditLabels[e.kind]}</Detail>
          <Detail name="Время">{fullDate(e.created)}</Detail>
          <Detail name={m.ledger ? 'Игрок' : 'Сотрудник'}>
            <button className="under" onClick={() => c.open({ kind: 'adminPlayer', pid: e.pid || e.actor })}>
              {e.name || 'Открыть профиль'}
            </button>
          </Detail>
          <Detail name="ID операции">{e.id}</Detail>
          <Detail name="Связанный объект">{e.ref}</Detail>
          {m.ledger && (
            <>
              <Detail name="Сумма">{signed(e.delta)}</Detail>
              <Detail name="Остаток">{num(e.balance)}</Detail>
            </>
          )}
          <p className="quote">{e.detail || e.note}</p>
        </Dialog>
      )
    }
    default:
      return null
  }
}
