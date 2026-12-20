import { useEffect, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Check,
  ChevronRight,
  Coins,
  Gamepad2,
  KeyRound,
  LockKeyhole,
  LogIn,
  LogOut,
  Plus,
  ShieldCheck,
  Trophy,
  UserRound,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react'
import {
  api,
  canAdmin,
  date,
  ensureKey,
  forgetGuest,
  games,
  lengths,
  moneyRules,
  num,
  roleNames,
  rules,
  signin,
  signout,
  title,
  type Game,
  type Room,
  type ModalSpec,
} from './model'
import {
  Amount,
  Art,
  Avatar,
  Coin,
  Copy,
  Cta,
  Dialog,
  Empty,
  Flag,
  GameSelect,
  Pl,
  Segments,
  Spinner,
  Switch,
} from './ui'
import { useClub } from './state'
import { Stake } from './Home'
import { AdminDialog } from './Admin'
import { coinsText } from '../lib/rules.mjs'

function LoginLink({ children = 'Войти через ChatGPT' }: { children?: ReactNode }) {
  return (
    <a
      className="btn light block"
      href={signin()}
      target="_top"
      onClick={() => {
        try {
          sessionStorage.setItem('duel.login', '1')
        } catch {}
      }}
    >
      <LogIn />
      {children}
    </a>
  )
}
function Profile({ m }: { m: ModalSpec }) {
  const c = useClub()
  const { user } = c
  const [name, set] = useState(user?.name || '')
  const [face, choose] = useState(user?.face || 0)
  const disabled = !user && !c.data.config.registrations && !c.data.isOwner
  async function submit() {
    if (!c.data.signed && !ensureKey())
      throw new Error('Включите сохранение данных в браузере или войдите через ChatGPT.')
    const res = await c.invoke(user ? 'edit' : 'register', { name: name.trim(), face })
    await c.refresh(true)
    c.open(null)
    if (m.next?.kind === 'launch') {
      const body = m.next.body
      if ((body.stake || 0) > res.me.coins) {
        c.open({ kind: 'request' })
        return
      }
      const result = await c.invoke(body.op, body)
      if (result.roomId) c.go({ page: 'room', id: result.roomId })
    } else if (m.next) c.open(m.next)
    else c.notify(user ? 'Профиль обновлён' : 'Добро пожаловать в клуб!')
  }
  return (
    <Dialog title={user ? 'Редактировать профиль' : c.data.isOwner ? 'Профиль владельца' : 'Игровой профиль'}>
      {disabled ? (
        <p>Создание новых профилей на паузе. Если у вас уже есть аккаунт, войдите через ChatGPT.</p>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void c.run(submit)
          }}
        >
          <div className="avatars">
            {['Енот', 'Лис', 'Медведь', 'Панда', 'Акула', 'Кот'].map((a, i) => (
              <button
                type="button"
                aria-label={a}
                aria-pressed={i === face}
                onClick={() => choose(i)}
                key={a}
              >
                <Avatar face={i} size={52} />
              </button>
            ))}
          </div>
          <label>
            Ваш ник
            <input
              placeholder="Например, Комета"
              required
              minLength={2}
              maxLength={20}
              autoComplete="nickname"
              value={name}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {!user && (
            <p className="hint">
              {c.data.signed
                ? 'Профиль привяжется к вашему аккаунту ChatGPT.'
                : 'Ключ доступа гостя сохранится в этом браузере. Для игры с других устройств привяжите ChatGPT.'}{' '}
              Ник, аватар и статистика видны другим игрокам.
            </p>
          )}
          <Cta submit disabled={name.trim().length < 2}>
            {user ? 'Сохранить' : c.data.signed ? 'Создать профиль' : 'Играть как гость'}
          </Cta>
        </form>
      )}
      {!c.data.signed && !user && (
        <>
          <div className="or">или</div>
          <LoginLink />
          <p className="hint">Вход по аккаунту даёт доступ с разных устройств.</p>
        </>
      )}
    </Dialog>
  )
}
function Account() {
  const c = useClub(),
    p = c.user!
  return (
    <Dialog title="Мой профиль">
      <div className="row profile-summary">
        <Avatar face={p.face} size={68} />
        <div className="grow">
          <h3>{p.name}</h3>
          <span>{p.kind === 'guest' ? 'Гость в этом браузере' : roleNames[p.role]}</span>
        </div>
        <Amount n={p.coins} />
      </div>
      <div className="small-stats">
        <span>
          Победы<b>{num(p.wins)}</b>
        </span>
        <span>
          Ничьи<b>{num(p.draws)}</b>
        </span>
        <span>
          Поражения<b>{num(p.losses)}</b>
        </span>
      </div>
      <div className="profile-actions">
        <button onClick={() => c.open({ kind: 'profile' })}>
          <UserRound />
          Изменить профиль
          <ChevronRight />
        </button>
        <button onClick={() => c.go({ page: 'wallet' })}>
          <Wallet />
          Баланс и операции
          <ChevronRight />
        </button>
        <button onClick={() => c.open({ kind: 'request' })}>
          <Plus />
          Запрос на пополнение
          <ChevronRight />
        </button>
        {canAdmin(p) && (
          <button onClick={() => c.go({ page: 'admin' })}>
            <ShieldCheck />
            Администрирование{c.data.attention ? ' · ' + c.data.attention : ''}
            <ChevronRight />
          </button>
        )}
        <button onClick={c.switchSound}>
          {c.sound ? <Volume2 /> : <VolumeX />}
          {c.sound ? 'Выключить звук' : 'Включить звук'}
          <ChevronRight />
        </button>
        <button onClick={() => c.open({ kind: 'help' })}>
          <BookOpen />
          Правила игр
          <ChevronRight />
        </button>
      </div>
      <div className="row spread identity">
        <small>ID · {p.id}</small>
        <Copy value={p.id} compact label="Скопировать ID" />
      </div>
      {c.data.signed ? (
        <a className="btn light block" target="_top" href={signout}>
          <LogOut />
          Выйти из аккаунта
        </a>
      ) : (
        <>
          <LoginLink>Привязать ChatGPT</LoginLink>
          <p className="hint">
            При первом входе гостевой профиль привяжется к аккаунту. Если профиль уже есть, откроется он. До
            привязки очистка браузера приведёт к потере доступа.
          </p>
        </>
      )}
      {p.kind === 'guest' && (
        <button className="text-button red" onClick={() => c.open({ kind: 'erase' })}>
          Удалить гостевой профиль
        </button>
      )}
    </Dialog>
  )
}
function EraseGuest() {
  const c = useClub(),
    p = c.user!
  const [confirm, write] = useState('')
  return (
    <Dialog title="Удалить профиль?" back={() => c.open({ kind: 'account' })}>
      <p>
        Ваш ник, профиль и место в рейтинге исчезнут без возможности восстановления. В истории соперников
        останутся результаты без вашего ника.
      </p>
      <p className="hint">
        Удаление доступно гостям без активной партии, операций с монетами, неотменённых запросов, обращений и
        решений администрации.
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (confirm === p.name)
            void c.action('erase', { confirm }, 'Гостевой профиль удалён', () => {
              forgetGuest()
              c.go({ page: 'home' }, true)
            })
        }}
      >
        <label>
          Для подтверждения введите «{p.name}»
          <input
            required
            autoComplete="off"
            maxLength={20}
            value={confirm}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <Cta
          submit
          color="coral"
          disabled={confirm !== p.name || !!p.active || !!p.coins || !!c.data.pending}
        >
          Удалить безвозвратно
        </Cta>
      </form>
    </Dialog>
  )
}
function InlineRules({ game }: { game: Game }) {
  return (
    <details className="rules">
      <summary>
        <BookOpen />
        Как играть
        <ChevronRight />
      </summary>
      {rules[game].map((text) => (
        <p key={text}>{text}</p>
      ))}
    </details>
  )
}
function Setup({ m }: { m: ModalSpec }) {
  const c = useClub()
  const [g, pick] = useState<Game>(
    m.game || games.find((t) => !c.data.config.disabled.includes(t)) || 'cards',
  )
  const [mode, choose] = useState<string>(m.mode || 'quick')
  const [hidden, hide] = useState<boolean>(m.hidden || false)
  const [amount, stake] = useState<number>(m.amount || 0)
  const config = c.data.config
  const cash = mode !== 'practice' && config.stakes ? amount : 0
  const disabled = config.disabled.includes(g) || config.paused
  const need = !!c.user && cash > c.user.coins
  const active = c.user?.active
  const button = active
    ? 'Вернуться за стол'
    : disabled
      ? 'Игры на паузе'
      : need
        ? 'Запрос на пополнение'
        : mode === 'practice'
          ? 'Играть с ботом'
          : mode === 'quick'
            ? 'Найти соперника'
            : 'Создать стол'
  return (
    <Dialog title={m.mode === 'create' ? 'Создать стол' : 'Начать игру'}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          c.start({ op: mode, game: g, hidden, stake: cash })
        }}
      >
        <div className={'choose-game tone-' + g}>
          <Art game={g} />
          <div className="grow">
            <GameSelect value={g} change={(v) => pick(v as Game)} only />
            <small>1 на 1 · {lengths[g]}</small>
          </div>
        </div>
        <InlineRules game={g} />
        <Segments
          value={mode}
          change={choose}
          options={{ quick: 'Поиск', create: 'Свой стол', practice: 'Тренировка' }}
        />
        {mode === 'create' ? (
          <Switch
            checked={hidden}
            change={hide}
            desc={
              hidden
                ? 'Вход по коду или ссылке. В общем списке стола не будет.'
                : 'Ваш стол будет виден в лобби всем игрокам.'
            }
          >
            Закрытый стол
          </Switch>
        ) : (
          <p className="subtle">
            {mode === 'quick'
              ? 'Ищем открытый стол с такими же условиями. Если никто не ждёт, создадим ваш.'
              : 'Игра с ботом. Баланс и рейтинг не изменятся.'}
          </p>
        )}
        {mode !== 'practice' && (
          <div className="stack small">
            <b>Ставка с игрока</b>
            <Stake amount={amount} set={stake} />
            {cash > 0 && (
              <p className="hint">
                Игровые монеты нельзя купить или вывести. Победитель получает банк. При ничьей или отмене
                ставка возвращается.
              </p>
            )}
          </div>
        )}
        {disabled && <p className="hint">Администратор временно приостановил новые партии.</p>}
        <Cta submit disabled={(disabled && !active) || (cash > config.maxStake && !active)}>
          <Gamepad2 />
          {button}
        </Cta>
      </form>
    </Dialog>
  )
}
function Join({ m }: { m: ModalSpec }) {
  const c = useClub()
  const [code, set] = useState<string>(m.code || '')
  const [match, found] = useState<Room | null>(m.match || null)
  const [checking, wait] = useState(!!m.code && !m.match)
  const [error, warn] = useState('')
  useEffect(() => {
    let stop = false
    if (m.code && !m.match)
      void api('lookup', { id: m.code })
        .then((d) => {
          if (!stop) found(d.match)
        })
        .catch((e) => {
          if (!stop) warn(e.message)
        })
        .finally(() => {
          if (!stop) wait(false)
        })
    return () => {
      stop = true
    }
  }, [m.code, m.match])
  if (checking)
    return (
      <Dialog title="Приглашение">
        <Spinner text="Проверяем стол…" />
      </Dialog>
    )
  if (!match)
    return (
      <Dialog title="Войти по коду">
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            warn('')
            void c.run(async () => found((await api('lookup', { id: code })).match))
          }}
        >
          <p>Получите код стола от создателя партии. Он состоит из десяти букв и цифр.</p>
          <label>
            Код стола
            <input
              autoComplete="off"
              autoCapitalize="characters"
              className="room-input"
              placeholder="XXXXXXXXXX"
              value={code}
              required
              minLength={10}
              maxLength={10}
              onChange={(e) =>
                set(
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, '')
                    .slice(0, 10),
                )
              }
            />
          </label>
          {error && <p className="danger-text">{error}</p>}
          <Cta submit disabled={code.length !== 10}>
            <KeyRound />
            Найти стол
          </Cta>
        </form>
      </Dialog>
    )
  const g = match.game
  const active = c.user?.active
  return (
    <Dialog title={match.personal ? 'Приглашение на реванш' : 'Приглашение за стол'}>
      <div className={'choose-game tone-' + g}>
        <Art game={g} />
        <div>
          <h3>{title[g]}</h3>
          <small>
            {match.hidden ? 'Закрытый' : 'Открытый'} стол · {match.id}
          </small>
        </div>
      </div>
      <div className="spread">
        <b>Соперник</b>
        <Pl player={match.a} />
      </div>
      <div className="spread">
        <b>Ваша ставка</b>
        <Amount n={match.stake} free />
      </div>
      <InlineRules game={g} />
      <p className="hint">
        {match.stake ? moneyRules : 'Игра без ставки. Результат учитывается в рейтинге.'}
      </p>
      <Cta onClick={() => c.start({ op: 'join', id: match.id, stake: match.stake })}>
        {active
          ? 'Вернуться за свой стол'
          : c.user && c.user.coins < match.stake
            ? 'Запрос на пополнение'
            : 'Присоединиться'}
      </Cta>
      {match.personal && c.user && match.a.id !== c.user.id && (
        <button
          className="text-button red"
          disabled={c.busy}
          onClick={() => c.action('refuse', { id: match.id }, 'Приглашение отклонено')}
        >
          Отклонить вызов
        </button>
      )}
    </Dialog>
  )
}
function Request() {
  const c = useClub()
  const max = c.data.config.maxRequest
  const [n, set] = useState(String(Math.min(500, max)))
  const [note, write] = useState('')
  const pending = c.data.pending
  return (
    <Dialog title="Запрос на пополнение">
      <div className="balance-line spread">
        <b>Доступно</b>
        <Amount n={c.user?.coins || 0} />
      </div>
      {pending ? (
        <>
          <div className="spread">
            <b>Запрошено {num(pending.amount)}</b>
            <Flag tone="yellow">На рассмотрении</Flag>
          </div>
          <p>
            Администратор ещё не ответил на запрос от {date(pending.created)}. Новый запрос станет доступен
            после решения или отмены.
          </p>
          <Cta onClick={() => c.go({ page: 'wallet' })}>Открыть баланс</Cta>
          <button
            className="text-button red"
            onClick={() =>
              c.open({
                kind: 'confirm',
                heading: 'Отменить запрос?',
                desc: 'Заявка будет снята с рассмотрения. Сумма · ' + coinsText(pending.amount) + '.',
                button: 'Отменить запрос',
                accept: () => c.action('withdraw', { id: pending.id }, 'Запрос отменён'),
              })
            }
          >
            Отменить запрос
          </button>
        </>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void c.action('request', { amount: Number(n), note }, '', () => c.open({ kind: 'requestSent' }))
          }}
        >
          <label>
            Количество игровых монет
            <input
              type="number"
              value={n}
              min="1"
              max={max}
              inputMode="numeric"
              required
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {max >= 100 && (
            <div className="chip-list">
              {[100, 500, 1000, 5000]
                .filter((x) => x <= max)
                .map((x) => (
                  <button
                    type="button"
                    key={x}
                    className={+n === x ? 'selected' : ''}
                    onClick={() => set(String(x))}
                  >
                    {num(x)}
                  </button>
                ))}
            </div>
          )}
          <label>
            Комментарий <span className="optional">необязательно</span>
            <textarea
              rows={2}
              maxLength={200}
              value={note}
              onChange={(e) => write(e.target.value)}
              placeholder="Сообщение администратору"
            />
          </label>
          <p className="hint">
            Максимум за запрос — {coinsText(max)}. Начисление вручную после решения администрации. Монеты не
            имеют денежной стоимости, их нельзя купить или вывести.
          </p>
          <Cta submit disabled={!n}>
            <Coins />
            Отправить запрос
          </Cta>
        </form>
      )}
    </Dialog>
  )
}
function Alerts() {
  const c = useClub()
  const list = c.data.alerts
  return (
    <Dialog title="Уведомления">
      {!list.length ? (
        <Empty
          heading="Здесь пока тихо"
          art={null}
          body="Здесь появятся итоги партий, ответы администрации и начисления."
        />
      ) : (
        <>
          {c.data.unread > 0 && (
            <button
              className="text-button"
              onClick={() => c.action('seen', { before: c.data.now }, 'Уведомления прочитаны')}
            >
              <Check />
              Отметить все прочитанными
            </button>
          )}
          <div className="notices">
            {list.map((n) => (
              <button
                key={n.id}
                className={n.seen ? '' : 'fresh'}
                onClick={() =>
                  c.action('seen', { id: n.id }, '', () => {
                    if (n.kind === 'invite' && n.link !== c.user?.active)
                      c.open({ kind: 'join', code: n.link })
                    else if (n.link)
                      c.go(n.link === 'wallet' ? { page: 'wallet' } : { page: 'room', id: n.link })
                  })
                }
              >
                <span>
                  <small>{date(n.created)}</small>
                  {n.message}
                </span>
                {n.link && <ChevronRight />}
              </button>
            ))}
          </div>
        </>
      )}
    </Dialog>
  )
}
function Help({ m }: { m: ModalSpec }) {
  const [g, set] = useState<Game>(m.game || 'cards')
  return (
    <Dialog title="Правила клуба" big>
      <div className={'choose-game tone-' + g}>
        <Art game={g} />
        <div className="grow">
          <GameSelect value={g} only change={(v) => set(v as Game)} />
        </div>
      </div>
      <div className="rule-list">
        {rules[g].map((t) => (
          <p key={t}>{t}</p>
        ))}
      </div>
      <details className="rules">
        <summary>
          <Coin />
          Монеты и ставки
          <ChevronRight />
        </summary>
        <p>{moneyRules}</p>
        <p>
          Профиль начинает с нуля. Нажмите плюс рядом с балансом, заполните «Запрос на пополнение» и дождитесь
          решения администрации. Монеты существуют только внутри клуба. Их нельзя обменять на деньги или
          призы.
        </p>
      </details>
      <details className="rules">
        <summary>
          <Trophy />
          Рейтинг и тренировки
          <ChevronRight />
        </summary>
        <p>
          Победа над игроком даёт 3 очка, ничья — 1, поражение — 0. При равенстве выше игрок с большим числом
          побед и меньшим числом поражений. Размер ставки на рейтинг не влияет. Игры с ботом и отменённые
          партии не учитываются.
        </p>
      </details>
      <details className="rules">
        <summary>
          <LockKeyhole />
          Приглашения и доступ
          <ChevronRight />
        </summary>
        <p>
          При создании стола включите «Закрытый стол». Отправьте код или ссылку только сопернику. Кто первым
          войдёт по коду, займёт второе место. Для реванша приглашение получает конкретный игрок.
        </p>
        <p>
          Возврат к партии доступен через «Мои партии». Закрытие страницы не останавливает таймер. Для
          сообщения о проблеме откройте партию и нажмите на флажок.
        </p>
        <p>
          Ключ гостя хранится в браузере. Сервер хранит профиль, партии, баланс и обращения. Сотрудники клуба
          видят закрытые столы и могут разобрать протокол после завершения игры. Результаты всех онлайн-партий
          входят в общий рейтинг.
        </p>
        <p>
          Для игры с другого устройства привяжите ChatGPT. Не указывайте личные данные в нике и сообщениях.
        </p>
      </details>
    </Dialog>
  )
}
export function Dialogs() {
  const c = useClub(),
    m = c.modal
  if (!m) return null
  if (m.kind.startsWith('admin')) return <AdminDialog key={m.kind} m={m} />
  switch (m.kind) {
    case 'profile':
      return <Profile m={m} />
    case 'account':
      return c.user ? <Account /> : null
    case 'erase':
      return c.user?.kind === 'guest' ? <EraseGuest /> : null
    case 'setup':
      return <Setup m={m} />
    case 'join':
      return <Join m={m} />
    case 'request':
      return <Request />
    case 'requestSent':
      return (
        <Dialog title="Запрос отправлен">
          <div className="success-art">
            <Check />
          </div>
          <p>Администрация получила запрос. Ответ появится в уведомлениях и в разделе «Баланс».</p>
          <Cta onClick={() => c.go({ page: 'wallet' })}>Перейти к балансу</Cta>
        </Dialog>
      )
    case 'alerts':
      return <Alerts />
    case 'help':
      return <Help m={m} />
    case 'blocked':
      return (
        <Dialog title="Доступ приостановлен">
          <p>{c.user?.ban}</p>
          <Cta onClick={() => c.go({ page: 'wallet' })}>Баланс и обращения</Cta>
        </Dialog>
      )
    case 'confirm':
      return (
        <Dialog title={m.heading}>
          <p>{m.desc}</p>
          <div className="dialog-actions">
            <button className="btn light" onClick={c.close}>
              Назад
            </button>
            <button className={'btn ' + (m.positive ? 'sun' : 'coral')} disabled={c.busy} onClick={m.accept}>
              {m.button}
            </button>
          </div>
        </Dialog>
      )
    case 'report':
      return (
        <Dialog title="Обращение по партии">
          <p>Стол {m.id}. Опишите ситуацию. Администратор увидит участников и результат игры.</p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const note = new FormData(e.currentTarget).get('note')
              void c.action('report', { id: m.id, note }, 'Обращение отправлено администрации')
            }}
          >
            <label>
              Описание
              <textarea
                name="note"
                minLength={5}
                maxLength={500}
                required
                rows={4}
                placeholder="Что произошло?"
              />
            </label>
            <Cta submit>Отправить обращение</Cta>
          </form>
        </Dialog>
      )
    default:
      return null
  }
}
