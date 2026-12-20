import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { demoMode } from './demo'
import {
  api,
  initial,
  local,
  random,
  save,
  ServerError,
  type Bag,
  type Match,
  type ModalSpec,
  type Model,
  type Page,
  type Query,
} from './model'
export const route = (hash: string): Query => {
  const [p, id] = hash.replace(/^#\/?/, '').split('/')
  if (p === 'room' && id) return { page: 'room', id }
  if (p === 'admin') return { page: 'admin', tab: id || 'overview' }
  return { page: (['wallet', 'leaders', 'history'].includes(p) ? p : 'home') as Page }
}
export const destination = (q: Query) =>
  '#' + q.page + (q.page === 'room' ? '/' + q.id : q.page === 'admin' && q.tab ? '/' + q.tab : '')
let audio: AudioContext | undefined
function enableAudio() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  } catch {}
}
function chime(kind: string) {
  if (!audio || audio.state !== 'running') return
  const audioBus = audio
  const notes =
    kind === 'win'
      ? [523, 659, 784, 1047]
      : kind === 'lose'
        ? [330, 262]
        : kind === 'alert'
          ? [622, 830]
          : kind === 'done'
            ? [659, 784]
            : [415]
  notes.forEach((f, i) => {
    const tone = audioBus.createOscillator(),
      v = audioBus.createGain(),
      start = audioBus.currentTime + i * 0.088
    tone.type = 'triangle'
    tone.frequency.value = f
    v.gain.setValueAtTime(0.0001, start)
    v.gain.exponentialRampToValueAtTime(0.082, start + 0.009)
    v.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
    tone.connect(v).connect(audioBus.destination)
    tone.start(start)
    tone.stop(start + 0.2)
  })
}
function parseInvite() {
  const part = location.hash.match(/^#join\/([a-zA-Z0-9-]{8,14})$/)
  return part ? { kind: 'join', code: part[1].toUpperCase() } : null
}
const firstAddress = () =>
  demoMode
    ? location.hash.startsWith('#admin/')
      ? location.hash
      : '#admin'
    : /^\/admin\/?$/.test(location.pathname) && !location.hash
      ? '#admin'
      : location.hash
export function useController() {
  const [query, setQuery] = useState<Query>(() => route(firstAddress()))
  const [data, setData] = useState<Model>(initial)
  const [room, setRoom] = useState<Match | null>(null)
  const [delta, shift] = useState(0)
  const [modal, show] = useState<ModalSpec | null>(demoMode ? null : parseInvite)
  const [busy, lock] = useState(false)
  const [loading, load] = useState(true)
  const [offline, network] = useState('')
  const [issue, report] = useState('')
  const [toast, say] = useState('')
  const [sound, setSound] = useState(() => local('sound') !== 'off')
  const serial = useRef(0),
    working = useRef(false),
    timer = useRef(0),
    lastRoom = useRef<Match | null>(null)
  const lastNotice = useRef<string | null>(null),
    soundEnabled = useRef(sound)
  const attention = useRef<number | undefined>(undefined),
    lastMeta = useRef(0)
  const queryRef = useRef(query),
    modalRef = useRef(modal)
  const notify = useCallback((text: string) => {
    say(text)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => say(''), 3900)
  }, [])
  const fx = useCallback((name = 'click') => {
    if (soundEnabled.current) chime(name)
  }, [])
  const switchSound = () => {
    const next = !sound
    soundEnabled.current = next
    setSound(next)
    save('sound', next ? 'on' : 'off')
    if (next) {
      enableAudio()
      fx('done')
    }
    notify(next ? 'Звук включён' : 'Звук выключен')
  }
  const open = useCallback((m: ModalSpec | null) => {
    modalRef.current = m
    show(m)
    report('')
  }, [])
  const close = useCallback(() => {
    if (!working.current) {
      open(null)
      if (location.hash.startsWith('#join/')) history.replaceState(null, '', '/#home')
    }
  }, [open])
  const go = useCallback(
    (q: Query, replace = false) => {
      const target = destination(q)
      const prev = queryRef.current
      const change = prev.page !== q.page || prev.id !== q.id || prev.tab !== q.tab
      const base = demoMode ? '/admin/demo' : '/'
      if (location.hash !== target || location.pathname !== base) {
        if (replace) history.replaceState(null, '', base + target)
        else history.pushState(null, '', base + target)
      }
      serial.current++
      queryRef.current = q
      setQuery(q)
      open(null)
      network('')
      load(true)
      if (change) {
        lastRoom.current = null
        setRoom(null)
        window.scrollTo(0, 0)
      }
    },
    [open],
  )
  const refresh = useCallback(
    async (override = false) => {
      if (working.current && !override) return
      const q = queryRef.current
      const n = ++serial.current
      const alerts = (d: Model) => {
        const newest = d.alerts?.[0]
        if (newest?.id && lastNotice.current !== null && newest.id !== lastNotice.current && !newest.seen) {
          fx('alert')
          notify(newest.message)
        } else if (
          d.attention !== undefined &&
          attention.current !== undefined &&
          d.attention > attention.current
        ) {
          fx('alert')
          notify('В панели управления есть новые запросы или обращения')
        }
        attention.current = d.attention
        lastNotice.current = newest?.id || ''
        lastMeta.current = Date.now()
      }
      try {
        if (q.page === 'room') {
          const d = await api('room', {
            id: q.id,
            meta: override || !lastRoom.current || Date.now() - lastMeta.current > 12000,
          })
          if (n !== serial.current) return
          const next = d.room as Match
          const prev = lastRoom.current
          if (next.rematch && prev && !prev.rematch && !d.meta) {
            fx('alert')
            notify('Вас вызывают на реванш')
          } else if (prev && prev.id === next.id && next.rev !== prev.rev) {
            if (next.status === 'done' || next.status === 'void') {
              fx(
                next.outcome === next.side
                  ? 'win'
                  : next.outcome === 'draw' || next.status === 'void'
                    ? 'done'
                    : 'lose',
              )
              if (prev.status === 'playing' || prev.status === 'waiting') window.scrollTo(0, 0)
            } else if (prev.status === 'waiting') fx('alert')
            else if (next.state?.step !== prev.state?.step) fx('done')
          }
          lastRoom.current = next
          setRoom(next)
          shift(d.now - Date.now())
          if (d.meta) alerts(d.meta)
          setData((d0) => ({ ...d0, ...d.meta, now: d.now, me: d.me, signed: d.me?.kind === 'member' }))
        } else {
          const d = (await api('sync', q)) as Model
          if (n !== serial.current) return
          setData({ ...initial, ...d })
          shift(d.now - Date.now())
          alerts(d)
          if (!d.me && d.signed && d.isOwner && q.page === 'admin' && !modalRef.current)
            open({ kind: 'profile' })
          try {
            if (d.signed && sessionStorage.getItem('duel.login')) {
              sessionStorage.removeItem('duel.login')
              if (!d.me && !modalRef.current) open({ kind: 'profile' })
            }
          } catch {}
        }
        network('')
      } catch (e) {
        if (n !== serial.current) return
        if (e instanceof ServerError && e.status && q.page === 'room' && [401, 403, 404].includes(e.status)) {
          notify(e.message)
          go({ page: 'home' }, true)
        } else if (
          e instanceof ServerError &&
          e.status === 403 &&
          q.page === 'admin' &&
          q.tab !== 'overview'
        ) {
          notify(e.message)
          setData((d) => ({ ...d, admin: undefined }))
          go({ page: 'admin', tab: 'overview' }, true)
        } else network((e as Error).message)
      } finally {
        if (n === serial.current) load(false)
      }
    },
    [go, open, notify, fx],
  )
  useEffect(() => {
    let stop = false,
      t = 0
    async function tick() {
      if (!document.hidden && !working.current) await refresh()
      if (!stop) {
        const live = lastRoom.current?.status
        const ended = live === 'done' || live === 'void'
        const speed = ended
          ? live === 'done' &&
            !lastRoom.current?.bot &&
            Date.now() - (lastRoom.current?.updated || 0) < 180000
            ? 4800
            : 24000
          : live === 'waiting'
            ? 2400
            : 1650
        t = window.setTimeout(tick, query.page === 'room' ? speed : query.page === 'home' ? 6500 : 9000)
      }
    }
    void tick()
    const wake = () => {
      if (!document.hidden) void refresh()
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      stop = true
      clearTimeout(t)
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [query, refresh])
  useEffect(() => {
    const onBack = () => {
      serial.current++
      const q = route(firstAddress())
      queryRef.current = q
      setQuery(q)
      open(demoMode ? null : parseInvite())
      setRoom(null)
      lastRoom.current = null
      network('')
      load(true)
    }
    const audioStart = () => {
      if (soundEnabled.current) enableAudio()
    }
    window.addEventListener('popstate', onBack)
    window.addEventListener('pointerdown', audioStart, { once: true })
    window.addEventListener('keydown', audioStart, { once: true })
    return () => {
      clearTimeout(timer.current)
      window.removeEventListener('popstate', onBack)
      window.removeEventListener('pointerdown', audioStart)
      window.removeEventListener('keydown', audioStart)
    }
  }, [open])
  const run = useCallback(
    async (fn: () => Promise<void>) => {
      if (working.current) return
      working.current = true
      lock(true)
      report('')
      serial.current++
      try {
        await fn()
      } catch (e) {
        if (e instanceof ServerError && ['conflict', 'funds', 'ended', 'active', 'occupied'].includes(e.code))
          await refresh(true)
        if (modalRef.current) report((e as Error).message)
        else notify((e as Error).message)
      } finally {
        working.current = false
        lock(false)
        load(false)
      }
    },
    [refresh, notify],
  )
  const invoke = useCallback(async (op: string, body: Bag = {}) => {
    const args = { ...body, requestId: random() }
    try {
      return await api(op, args)
    } catch (e) {
      if (e instanceof ServerError && e.code === 'offline') {
        // Automatic retry uses the exact same idempotency key.
        const repeated = await api(op, args)
        if (repeated.duplicate && ['quick', 'create', 'join', 'practice', 'rematch'].includes(op)) {
          const fresh = await api('sync', { page: 'history' })
          const match = fresh.me?.active || fresh.history?.rows[0]?.id
          if (match) return { roomId: match }
        }
        return repeated
      }
      throw e
    }
  }, [])
  const action = useCallback(
    (op: string, body: Bag = {}, message = '', after?: () => void) =>
      run(async () => {
        const r = await invoke(op, body)
        if (r.roomId) {
          const current = queryRef.current
          if (current.page === 'room' && current.id === r.roomId) {
            open(null)
            await refresh(true)
          } else go({ page: 'room', id: r.roomId })
        } else {
          await refresh(true)
          open(null)
        }
        if (message) notify(message)
        if (after) after()
      }),
    [go, open, notify, run, invoke, refresh],
  )
  function requirePlayer(next: ModalSpec) {
    if (data.me?.ban) {
      open({ kind: 'blocked' })
      return
    }
    if (data.me?.active && ['setup', 'join', 'launch'].includes(next.kind)) {
      go({ page: 'room', id: data.me.active })
      return
    }
    open(data.me ? next : { kind: 'profile', next })
  }
  function start(body: Bag) {
    if (!data.me) return requirePlayer({ kind: 'launch', body })
    if (data.me.active) return go({ page: 'room', id: data.me.active })
    if (data.me.ban) return open({ kind: 'blocked' })
    if ((body.stake || 0) > data.me.coins) return open({ kind: 'request' })
    return action(body.op, body)
  }
  return {
    data,
    user: data.me,
    loading,
    room,
    delta,
    query,
    go,
    refresh,
    modal,
    open,
    close,
    action,
    run,
    invoke,
    busy,
    issue,
    offline,
    toast,
    notify,
    fx,
    sound,
    switchSound,
    requirePlayer,
    start,
  }
}
export type Club = ReturnType<typeof useController>
export const Context = createContext<Club | null>(null)
export function useClub() {
  return useContext(Context)!
}
