export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })

// Unambiguous letters (no I, O) so codes are easy to read aloud.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export function makeGroupCode(): string {
  const a = new Uint32Array(6)
  crypto.getRandomValues(a)
  const l = LETTERS[a[0] % LETTERS.length] + LETTERS[a[1] % LETTERS.length]
  const d = [a[2], a[3], a[4], a[5]].map((n) => n % 10).join('')
  return `5C-${l}${d}`
}

/** Accepts "ab1234", "5c ab1234", "5C-AB1234" → "5C-AB1234" */
export function normalizeCode(input: string): string {
  const t = input.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const body = t.startsWith('5C') ? t.slice(2) : t
  return `5C-${body}`
}
export const isValidCode = (c: string) => /^5C-[A-Z]{2}\d{4}$/.test(c)

export const nowIso = () => new Date().toISOString()
export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function fmtDate(d: string | null | undefined): string {
  if (!d) return ''
  const date = d.length === 10 ? new Date(d + 'T00:00:00') : new Date(d)
  return date.toLocaleDateString(undefined, { day: '2-digit', month: 'long', year: 'numeric' })
}
export function fmtShort(d: string): string {
  const date = d.length === 10 ? new Date(d + 'T00:00:00') : new Date(d)
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}
export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 10) return 'just now'
  if (s < 60) return `${Math.floor(s)}s ago`
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return fmtShort(iso)
}

/** 1 player, 2 players */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export const initials = (n: string) =>
  n.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '?'

export const appUrl = () => (import.meta.env.VITE_PUBLIC_URL as string | undefined)?.replace(/\/$/, '') || window.location.origin

export const inviteLink = (code: string) => `${appUrl()}/join/${code}`

export function vibrate(ms = 10) {
  try { navigator.vibrate?.(ms) } catch { /* ignore */ }
}
