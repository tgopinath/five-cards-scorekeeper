import { useSyncExternalStore } from 'react'
import { BACKGROUNDS, FONTS, THEMES, fontById, resolveThemeId, themeById, themeVars, type BackgroundId, type FontId, type Theme, type ThemeId } from './themes'

export interface Settings {
  /** a theme id from themes.ts, or 'system' ('light' = paper notebook, 'dark' = dark notebook) */
  theme: ThemeId | 'system'
  font: FontId
  background: BackgroundId
  wakeLock: boolean
  scoreAlerts: boolean // toast when someone else changes a score
  haptics: boolean
  entryMode: 'keypad' | 'keyboard'
  voice: boolean // read out totals after each complete round
  eventsSeenAt: string
}

const KEY = '5c-settings-v1'
const defaults: Settings = { theme: 'light', font: 'classic', background: 'ruled', wakeLock: true, scoreAlerts: true, haptics: true, entryMode: 'keypad', voice: false, eventsSeenAt: new Date(0).toISOString() }

/** Unknown saved values (older or newer app versions) fall back to the defaults. */
export function normalizeLook(s: { theme?: unknown; font?: unknown; background?: unknown }) {
  const theme = s.theme === 'system' || THEMES.some((t) => t.id === s.theme) ? (s.theme as Settings['theme']) : defaults.theme
  const font = FONTS.some((f) => f.id === s.font) ? (s.font as FontId) : defaults.font
  const background = BACKGROUNDS.some((b) => b.id === s.background) ? (s.background as BackgroundId) : defaults.background
  return { theme, font, background }
}

let state: Settings = (() => {
  try {
    const raw = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }
    return { ...raw, ...normalizeLook(raw) }
  } catch { return defaults }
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

const media = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches

/** The theme actually showing right now (resolves 'system'). */
export function activeTheme(s: Settings = state): Theme {
  return themeById(resolveThemeId(s.theme, media('(prefers-color-scheme: dark)'), media('(prefers-contrast: more)')))
}

/** Everything the canvas exporter needs to draw in the same look as the screen. */
export function activeLook(s: Settings = state) {
  return { theme: activeTheme(s), font: fontById(s.font), background: s.background }
}

export function applyTheme() {
  const t = activeTheme()
  const root = document.documentElement
  root.dataset.theme = t.dark ? 'dark' : 'light' // base light/dark rules in index.css
  root.dataset.look = t.id
  root.dataset.bg = state.background
  root.dataset.font = state.font
  for (const [k, v] of Object.entries(themeVars(t))) root.style.setProperty(k, v)
  const f = fontById(state.font)
  root.style.setProperty('--sans', f.sans)
  root.style.setProperty('--hand', f.hand)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.palette.paper)
}
