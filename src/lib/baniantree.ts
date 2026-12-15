/**
 * Baniantree account (games.baniantreee.com). When the scorekeeper runs inside the
 * games site, the SDK sends trophies and a few counters (games recorded, biggest
 * table, longest game) to the player's account — never the score sheets
 * themselves. On its own the SDK keeps them in this browser. Everything is
 * optional: without the SDK the app is unchanged.
 */
interface BaniantreeSDK {
  ready(): Promise<{ embedded: boolean }>
  trophy(id: string, title: string, emoji: string): Promise<unknown>
  save(data: unknown): Promise<unknown>
  load(): Promise<unknown>
}
const sdk = () => (window as unknown as { Baniantree?: BaniantreeSDK }).Baniantree

interface Counters { games: number; maxPlayers: number; maxRounds: number }
const KEY = '5c-bt-counters'
const KEYS = ['games', 'maxPlayers', 'maxRounds'] as const
const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0)

function readCounters(): Counters {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, unknown>
    return { games: num(d.games), maxPlayers: num(d.maxPlayers), maxRounds: num(d.maxRounds) }
  } catch { return { games: 0, maxPlayers: 0, maxRounds: 0 } }
}
function writeCounters(c: Counters) {
  try { localStorage.setItem(KEY, JSON.stringify(c)) } catch { /* ignore */ }
  cloudSave(c)
}

function award(id: string, title: string, emoji: string) {
  try { sdk()?.trophy(id, title, emoji).catch(() => {}) } catch { /* optional */ }
}
function awardFor(c: Counters) {
  if (c.games >= 1) award('first-game', 'First game recorded', '📝')
  if (c.games >= 10) award('ten-games', 'Ten games recorded', '🔟')
  if (c.games >= 50) award('fifty-games', 'Fifty games recorded', '🏅')
  if (c.maxPlayers >= 6) award('full-table', 'Full table', '🃏')
  if (c.maxRounds >= 20) award('long-night', 'Long night', '🌙')
}

let cloudReady = false
let timer: ReturnType<typeof setTimeout> | undefined
function cloudSave(c: Counters) {
  if (!cloudReady) return
  clearTimeout(timer)
  const snap = { v: 1, ...c }
  timer = setTimeout(() => { try { sdk()?.save(snap).catch(() => {}) } catch { /* optional */ } }, 1500)
}

const SEEN = '5c-bt-finished'
/** Call after a game is finished (counts only, the sheet itself is never sent). */
export function recordFinished(gameId: string, players: number, rounds: number, winners: number) {
  try {
    const c = readCounters()
    let seen: string[] = []
    try { seen = JSON.parse(localStorage.getItem(SEEN) || '[]') } catch { /* ignore */ }
    if (!Array.isArray(seen)) seen = []
    // A reopened and re-finished game is only counted once.
    if (!seen.includes(gameId)) {
      c.games += 1
      try { localStorage.setItem(SEEN, JSON.stringify([...seen, gameId].slice(-200))) } catch { /* ignore */ }
    }
    c.maxPlayers = Math.max(c.maxPlayers, players)
    c.maxRounds = Math.max(c.maxRounds, rounds)
    writeCounters(c)
    awardFor(c)
    if (winners > 1) award('dead-heat', 'Dead heat', '🤝')
  } catch { /* optional */ }
}

async function cloudLoad() {
  try {
    const s = sdk()
    if (!s || !(await s.ready()).embedded) return
    const d = await s.load()
    const c = readCounters()
    if (d && typeof d === 'object' && (d as { v?: unknown }).v === 1) {
      for (const k of KEYS) c[k] = Math.max(c[k], num((d as Record<string, unknown>)[k]))
    }
    cloudReady = true
    writeCounters(c)
    awardFor(c)
  } catch { /* optional */ }
}

export function initBaniantree() {
  try {
    if (sdk()) cloudLoad()
    else document.getElementById('btsdk')?.addEventListener('load', cloudLoad)
  } catch { /* optional */ }
}
