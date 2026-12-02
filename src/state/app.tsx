import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { repo } from '../lib/backend'
import type { GroupEvent, Profile } from '../lib/types'
import { getSettings, useSettings } from '../lib/settings'

interface Toast { id: number; text: string; tone?: 'info' | 'error' | 'success'; action?: { label: string; run: () => void } }

interface AppCtx {
  user: Profile | null
  ready: boolean
  setUser: (p: Profile | null) => void
  toast: (text: string, opts?: Omit<Toast, 'id' | 'text'>) => void
  unread: number
  online: boolean
}

const Ctx = createContext<AppCtx>(null as unknown as AppCtx)
export const useApp = () => useContext(Ctx)

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null)
  const [ready, setReady] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [events, setEvents] = useState<GroupEvent[]>([])
  const [online, setOnline] = useState(navigator.onLine)
  const settings = useSettings()
  const n = useRef(0)

  const toast = useCallback((text: string, opts: Omit<Toast, 'id' | 'text'> = {}) => {
    const id = ++n.current
    setToasts((t) => [...t.slice(-2), { id, text, ...opts }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts.action ? 6000 : 3200)
  }, [])

  useEffect(() => {
    repo.currentUser().then((u) => { setUser(u); setReady(true) }).catch(() => setReady(true))
    return repo.onAuthChange((u) => setUser(u))
  }, [])

  // writes that were queued offline and later refused by the server
  useEffect(() => {
    const h = (e: Event) => toast(String((e as CustomEvent).detail), { tone: 'error' })
    window.addEventListener('5c-sync-error', h)
    return () => window.removeEventListener('5c-sync-error', h)
  }, [toast])

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  // in-app notifications
  useEffect(() => {
    if (!user) return
    repo.events(50).then(setEvents).catch(() => {})
    return repo.subscribeEvents((e) => setEvents((list) => (list.some((x) => x.id === e.id) ? list : [e, ...list])))
  }, [user])

  const unread = events.filter((e) => e.created_at > settings.eventsSeenAt).length

  return (
    <Ctx.Provider value={{ user, ready, setUser, toast, unread, online }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone ?? 'info'}`}>
            <span>{t.text}</span>
            {t.action && <button className="toast-action" onClick={() => { t.action!.run(); setToasts((x) => x.filter((y) => y.id !== t.id)) }}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

export function haptic() {
  if (getSettings().haptics) try { navigator.vibrate?.(8) } catch { /* ignore */ }
}
