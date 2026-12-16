import { useSyncExternalStore } from 'react'

export interface Settings {
  theme: 'light' | 'dark' | 'system'
  wakeLock: boolean
  scoreAlerts: boolean // toast when someone else changes a score
  haptics: boolean
  entryMode: 'keypad' | 'keyboard'
  voice: boolean // read out totals after each complete round
  eventsSeenAt: string
}

const KEY = '5c-settings-v1'
const defaults: Settings = { theme: 'light', wakeLock: true, scoreAlerts: true, haptics: true, entryMode: 'keypad', voice: false, eventsSeenAt: new Date(0).toISOString() }

let state: Settings = (() => {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return defaults }
})()
const subs = new Set<() => void>()

export function getSettings() { return state }
export function setSettings(patch: Partial<Settings>) {
  state = { ...state, ...patch }
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignore */ }
  applyTheme()
  subs.forEach((f) => f())
}
export function useSettings(): Settings {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state)
}

export function applyTheme() {
  const dark = state.theme === 'dark' || (state.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1E2228' : '#FFFEF7')
}
