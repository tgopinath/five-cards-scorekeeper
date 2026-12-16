import type { EndRule, FinalResult, Game, GamePlayer, Round, Score, ScoringRule } from './types'

/** Map key for a cell. */
export const cellKey = (roundId: string, playerId: string) => `${roundId}:${playerId}`

export function scoreMap(scores: Score[]): Map<string, Score> {
  const m = new Map<string, Score>()
  for (const s of scores) m.set(cellKey(s.round_id, s.game_player_id), s)
  return m
}

/** Totals ignore empty cells (null / missing) — they are not treated as 0-entries. */
export function totals(players: GamePlayer[], scores: Score[]): Map<string, number> {
  const t = new Map<string, number>()
  for (const p of players) t.set(p.id, 0)
  for (const s of scores) {
    if (s.score === null || s.score === undefined) continue
    if (!t.has(s.game_player_id)) continue
    t.set(s.game_player_id, (t.get(s.game_player_id) ?? 0) + s.score)
  }
  return t
}

/** Number of scores entered per player (non-empty). */
export function enteredCounts(players: GamePlayer[], scores: Score[]): Map<string, number> {
  const c = new Map<string, number>()
  for (const p of players) c.set(p.id, 0)
  for (const s of scores) if (s.score !== null && c.has(s.game_player_id)) c.set(s.game_player_id, c.get(s.game_player_id)! + 1)
  return c
}

/**
 * Competition ranking ("1224"): ties share a rank.
 * rule 'none' → rank null for everyone.
 */
export function rankPlayers(players: GamePlayer[], totalsMap: Map<string, number>, rule: ScoringRule): FinalResult[] {
  const rows = players.map((p) => ({ game_player_id: p.id, player_name: p.player_name, total: totalsMap.get(p.id) ?? 0, rank: null as number | null, order: p.player_order }))
  if (rule === 'none') return rows.sort((a, b) => a.order - b.order).map(({ order: _o, ...r }) => r)
  const dir = rule === 'lowest' ? 1 : -1
  rows.sort((a, b) => dir * (a.total - b.total) || a.order - b.order)
  let lastTotal: number | null = null
  let lastRank = 0
  rows.forEach((r, i) => {
    if (lastTotal === null || r.total !== lastTotal) { lastRank = i + 1; lastTotal = r.total }
    r.rank = lastRank
  })
  return rows.map(({ order: _o, ...r }) => r)
}

export function winners(results: FinalResult[]): FinalResult[] {
  return results.filter((r) => r.rank === 1)
}

/** A round is complete when every player has a non-empty score in it. */
export function roundProgress(round: Round, players: GamePlayer[], map: Map<string, Score>) {
  let filled = 0
  for (const p of players) {
    const s = map.get(cellKey(round.id, p.id))
    if (s && s.score !== null) filled++
  }
  return { filled, total: players.length, complete: filled === players.length && players.length > 0 }
}

/** Parse a user-typed score. Returns undefined when invalid, null when empty. */
export function parseScore(input: string): number | null | undefined {
  const t = input.trim().replace(/\s+/g, '').replace('−', '-')
  if (t === '' || t === '-') return null
  if (!/^[+-]?\d{1,6}$/.test(t)) return undefined
  const n = Number(t)
  if (!Number.isSafeInteger(n) || Math.abs(n) > 999999) return undefined
  return n
}

/** Running total per player after each round (rounds in order). series[playerId][i] = total after round i+1. */
export function cumulative(players: GamePlayer[], rounds: Round[], map: Map<string, Score>): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  const sorted = [...rounds].sort((a, b) => a.round_number - b.round_number)
  for (const p of players) {
    let t = 0
    out[p.id] = sorted.map((r) => { const s = map.get(cellKey(r.id, p.id)); if (s && s.score !== null) t += s.score; return t })
  }
  return out
}

/** Has the game's optional end rule been reached? Only complete rounds count. */
export function endReached(rule: EndRule | null | undefined, players: GamePlayer[], rounds: Round[], map: Map<string, Score>, totalsMap: Map<string, number>): { reached: boolean; text: string } {
  if (!rule || !players.length || !rounds.length) return { reached: false, text: '' }
  const last = [...rounds].sort((a, b) => a.round_number - b.round_number).at(-1)!
  if (!roundProgress(last, players, map).complete) return { reached: false, text: '' }
  if (rule.kind === 'rounds') {
    const done = rounds.length >= rule.value
    return { reached: done, text: done ? `All ${rule.value} rounds played` : '' }
  }
  const hit = players.filter((p) => (totalsMap.get(p.id) ?? 0) >= rule.value)
  return { reached: hit.length > 0, text: hit.length ? `${hit.map((p) => p.player_name).join(' & ')} reached ${rule.value}` : '' }
}

export const endLabel = (rule: EndRule | null | undefined) =>
  !rule ? 'No end set' : rule.kind === 'rounds' ? `Ends after ${rule.value} rounds` : `Ends when someone reaches ${rule.value}`

export const ruleLabel: Record<ScoringRule, string> = {
  lowest: 'Lowest total wins',
  highest: 'Highest total wins',
  none: 'No ranking — totals only',
}

// ---------- Statistics ----------

export interface PlayerStats {
  name: string
  played: number
  wins: number
  winPct: number
  avgTotal: number
  bestTotal: number | null // best according to each game's rule
  highestTotal: number | null
  lowestTotal: number | null
}

const norm = (n: string) => n.trim().toLowerCase()

export function playerStats(games: Game[]): PlayerStats[] {
  const by = new Map<string, PlayerStats & { sum: number; bestScoreRaw: number | null }>()
  for (const g of games) {
    if (g.status !== 'completed' || !g.final_results) continue
    for (const r of g.final_results) {
      const k = norm(r.player_name)
      let s = by.get(k)
      if (!s) {
        s = { name: r.player_name.trim(), played: 0, wins: 0, winPct: 0, avgTotal: 0, bestTotal: null, highestTotal: null, lowestTotal: null, sum: 0, bestScoreRaw: null }
        by.set(k, s)
      }
      s.played++
      s.sum += r.total
      if (r.rank === 1) s.wins++
      s.highestTotal = s.highestTotal === null ? r.total : Math.max(s.highestTotal, r.total)
      s.lowestTotal = s.lowestTotal === null ? r.total : Math.min(s.lowestTotal, r.total)
      if (g.scoring_rule === 'lowest') s.bestTotal = s.bestTotal === null ? r.total : Math.min(s.bestTotal, r.total)
      else if (g.scoring_rule === 'highest') s.bestTotal = s.bestTotal === null ? r.total : Math.max(s.bestTotal, r.total)
    }
  }
  return [...by.values()]
    .map(({ sum, bestScoreRaw: _b, ...s }) => ({ ...s, avgTotal: s.played ? Math.round((sum / s.played) * 10) / 10 : 0, winPct: s.played ? Math.round((s.wins / s.played) * 100) : 0 }))
    .sort((a, b) => b.wins - a.wins || b.winPct - a.winPct || b.played - a.played || a.name.localeCompare(b.name))
}

export function statsFor(name: string, games: Game[]): PlayerStats | null {
  return playerStats(games).find((s) => norm(s.name) === norm(name)) ?? null
}
