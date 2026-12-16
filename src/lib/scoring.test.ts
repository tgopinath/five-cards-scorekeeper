import { describe, expect, it, beforeEach } from 'vitest'
import { parseScore, rankPlayers, totals, winners, playerStats, roundProgress, scoreMap } from './scoring'
import type { Game, GamePlayer, Score } from './types'
import { LocalRepo } from './localRepo'
import { isValidCode, normalizeCode, makeGroupCode } from './util'

const P = (id: string, name: string, order: number): GamePlayer => ({ id, game_id: 'g', player_name: name, user_id: null, player_order: order })
const S = (round: string, pid: string, score: number | null): Score => ({ id: `${round}${pid}`, game_id: 'g', round_id: round, game_player_id: pid, score, entered_by: 'u', updated_at: '' })

describe('scoring engine', () => {
  const players = [P('a', 'Arun', 1), P('b', 'Bala', 2), P('k', 'Kumar', 3)]
  const scores = [S('r1', 'a', 10), S('r2', 'a', 20), S('r3', 'a', 5), S('r1', 'b', 15), S('r2', 'b', 5), S('r3', 'b', 20), S('r1', 'k', 5), S('r2', 'k', 10), S('r3', 'k', 15)]

  it('sums the example from the spec', () => {
    const t = totals(players, scores)
    expect([t.get('a'), t.get('b'), t.get('k')]).toEqual([35, 40, 30])
  })
  it('lowest wins → Kumar', () => {
    expect(winners(rankPlayers(players, totals(players, scores), 'lowest')).map((w) => w.player_name)).toEqual(['Kumar'])
  })
  it('highest wins → Bala', () => {
    expect(winners(rankPlayers(players, totals(players, scores), 'highest')).map((w) => w.player_name)).toEqual(['Bala'])
  })
  it('no ranking keeps order and has no winner', () => {
    const r = rankPlayers(players, totals(players, scores), 'none')
    expect(r.map((x) => x.rank)).toEqual([null, null, null])
    expect(winners(r)).toEqual([])
  })
  it('ties share a rank (1,1,3)', () => {
    const t = new Map([['a', 10], ['b', 10], ['k', 20]])
    expect(rankPlayers(players, t, 'lowest').map((r) => r.rank)).toEqual([1, 1, 3])
  })
  it('empty cells are not counted and negatives work', () => {
    const t = totals(players, [S('r1', 'a', null), S('r1', 'b', -7), S('r2', 'b', 3)])
    expect(t.get('a')).toBe(0)
    expect(t.get('b')).toBe(-4)
  })
  it('round progress counts only entered cells', () => {
    const map = scoreMap([S('r1', 'a', 1), S('r1', 'b', null)])
    expect(roundProgress({ id: 'r1', game_id: 'g', round_number: 1, round_note: null, created_at: '' }, players, map)).toEqual({ filled: 1, total: 3, complete: false })
  })
  it('parses score input safely', () => {
    expect(parseScore('15')).toBe(15)
    expect(parseScore('-20')).toBe(-20)
    expect(parseScore('')).toBe(null)
    expect(parseScore('1.5')).toBe(undefined)
    expect(parseScore('abc')).toBe(undefined)
    expect(parseScore('99999999')).toBe(undefined)
  })
  it('player stats across games', () => {
    const mk = (results: [string, number, number][], rule: 'lowest' | 'highest' = 'lowest'): Game => ({
      id: Math.random() + '', group_id: 'g', game_name: '', created_by: 'u', scoring_rule: rule, status: 'completed', game_date: '2026-12-01', started_at: '', completed_at: '', updated_at: '',
      player_count: results.length, round_count: 3, winner_names: null, final_results: results.map(([n, t, r]) => ({ game_player_id: n, player_name: n, total: t, rank: r })),
    })
    const s = playerStats([mk([['Arun', 30, 1], ['Bala', 40, 2]]), mk([['Arun', 50, 2], ['bala', 20, 1]])])
    const arun = s.find((x) => x.name === 'Arun')!
    expect(arun).toMatchObject({ played: 2, wins: 1, winPct: 50, avgTotal: 40, bestTotal: 30, highestTotal: 50, lowestTotal: 30 })
    expect(s.find((x) => x.name.toLowerCase() === 'bala')!.played).toBe(2) // names match case-insensitively
  })
})

describe('group codes', () => {
  it('generates readable unique-format codes', () => {
    for (let i = 0; i < 200; i++) expect(isValidCode(makeGroupCode())).toBe(true)
  })
  it('normalizes typed codes', () => {
    expect(normalizeCode('ab1234')).toBe('5C-AB1234')
    expect(normalizeCode(' 5c ab-1234 ')).toBe('5C-AB1234')
  })
})

class MemStorage implements Storage {
  m = new Map<string, string>()
  get length() { return this.m.size }
  clear() { this.m.clear() }
  getItem(k: string) { return this.m.get(k) ?? null }
  key(i: number) { return [...this.m.keys()][i] ?? null }
  removeItem(k: string) { this.m.delete(k) }
  setItem(k: string, v: string) { this.m.set(k, v) }
}

describe('local backend (same rules as Supabase RLS)', () => {
  let shared: MemStorage
  let arun: LocalRepo, bala: LocalRepo
  beforeEach(async () => {
    shared = new MemStorage()
    arun = new LocalRepo(shared, new MemStorage())
    bala = new LocalRepo(shared, new MemStorage())
    await arun.signInGuest('Arun')
    await bala.signInGuest('Bala')
  })

  it('create group → game with 100 players → 12 rounds → totals', async () => {
    const g = await arun.createGroup('Weekend Friends')
    expect(isValidCode(g.group_code)).toBe(true)
    const names = Array.from({ length: 100 }, (_, i) => `Player ${i + 1}`)
    const game = await arun.createGame({ id: 'game1', group_id: g.id, game_name: 'Big', scoring_rule: 'lowest', game_date: '2026-12-02', players: names })
    const again = await arun.createGame({ id: 'game1', group_id: g.id, game_name: 'Big', scoring_rule: 'lowest', game_date: '2026-12-02', players: names })
    expect(again.id).toBe(game.id) // idempotent create
    const snap0 = (await arun.getSnapshot(game.id))!
    for (let r = 1; r <= 12; r++) {
      const round = await arun.addRound(game.id, `round${r}`)
      await arun.addRound(game.id, `round${r}`) // retry is a no-op: no duplicate rounds
      for (const p of snap0.players) await arun.setScore({ id: `${round.id}-${p.id}`, game_id: game.id, round_id: round.id, game_player_id: p.id, score: p.player_order })
    }
    const snap = (await arun.getSnapshot(game.id))!
    expect(snap.rounds.map((r) => r.round_number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(snap.scores.length).toBe(1200)
    const t = totals(snap.players, snap.scores)
    expect(t.get(snap.players[0].id)).toBe(12)
    expect(t.get(snap.players[99].id)).toBe(1200)
  })

  it('editing a score keeps one cell and writes the audit log', async () => {
    const g = await arun.createGroup('G')
    const game = await arun.createGame({ id: 'x', group_id: g.id, game_name: '', scoring_rule: 'lowest', game_date: '2026-12-02', players: ['A', 'B'] })
    const r = await arun.addRound(game.id, 'r1')
    const snap = (await arun.getSnapshot(game.id))!
    const pid = snap.players[0].id
    await arun.setScore({ id: 's1', game_id: game.id, round_id: r.id, game_player_id: pid, score: 10 })
    await arun.setScore({ id: 's2', game_id: game.id, round_id: r.id, game_player_id: pid, score: 15 })
    expect((await arun.getSnapshot(game.id))!.scores).toHaveLength(1)
    const log = await arun.auditLog(game.id)
    expect(log.map((l) => [l.previous_score, l.new_score])).toEqual([[10, 15], [null, 10]])
    expect(log[0].changed_by_name).toBe('Arun')
  })

  it('group ID alone does not expose a private group', async () => {
    const g = await arun.createGroup('Private', { requires_approval: true })
    const game = await arun.createGame({ id: 'p', group_id: g.id, game_name: '', scoring_rule: 'lowest', game_date: '2026-12-02', players: ['A'] })
    const j = await bala.joinGroup(g.group_code.toLowerCase(), 'Bala')
    expect(j.role).toBe('pending')
    await expect(bala.getSnapshot(game.id)).rejects.toThrow()
    expect(await bala.listGames({})).toHaveLength(0)
    const m = (await arun.members(g.id)).find((x) => x.display_name === 'Bala')!
    await arun.setMemberRole(m.id, 'viewer')
    expect((await bala.getSnapshot(game.id))!.my_role).toBe('viewer')
  })

  it('viewers cannot write; finished games are locked; only admins reopen', async () => {
    const g = await arun.createGroup('G', { default_role: 'viewer' })
    await bala.joinGroup(g.group_code, 'Bala')
    const game = await arun.createGame({ id: 'v', group_id: g.id, game_name: '', scoring_rule: 'lowest', game_date: '2026-12-02', players: ['A'] })
    const r = await arun.addRound(game.id, 'r1')
    const pid = (await arun.getSnapshot(game.id))!.players[0].id
    await expect(bala.setScore({ id: 'z', game_id: game.id, round_id: r.id, game_player_id: pid, score: 3 })).rejects.toThrow(/view/i)
    await expect(bala.addRound(game.id, 'r2')).rejects.toThrow()
    await arun.finishGame(game.id, [], null)
    await expect(arun.setScore({ id: 'z', game_id: game.id, round_id: r.id, game_player_id: pid, score: 3 })).rejects.toThrow(/finished/i)
    await expect(bala.reopenGame(game.id)).rejects.toThrow()
    await arun.reopenGame(game.id)
    await arun.setScore({ id: 'z', game_id: game.id, round_id: r.id, game_player_id: pid, score: 3 })
  })

  it('scorekeepers can enter scores; owner can promote to admin', async () => {
    const g = await arun.createGroup('G')
    await bala.joinGroup(g.group_code, 'Bala')
    const game = await arun.createGame({ id: 'k', group_id: g.id, game_name: '', scoring_rule: 'highest', game_date: '2026-12-02', players: ['A', 'B'] })
    const r = await bala.addRound(game.id, 'r1')
    const pid = (await bala.getSnapshot(game.id))!.players[1].id
    await bala.setScore({ id: 'q', game_id: game.id, round_id: r.id, game_player_id: pid, score: -5 })
    expect(totals((await arun.getSnapshot(game.id))!.players, (await arun.getSnapshot(game.id))!.scores).get(pid)).toBe(-5)
    const m = (await arun.members(g.id)).find((x) => x.display_name === 'Bala')!
    await expect(bala.setMemberRole(m.id, 'admin')).rejects.toThrow()
    await arun.setMemberRole(m.id, 'admin')
    await bala.reopenGame(game.id) // admins may reopen
  })
})

describe('chart and end rule', () => {
  const players = [P('a', 'Arun', 1), P('b', 'Bala', 2)]
  const R = (id: string, n: number) => ({ id, game_id: 'g', round_number: n, round_note: null, created_at: '' })
  const rounds = [R('r2', 2), R('r1', 1)]
  const scores = [S('r1', 'a', 10), S('r1', 'b', 30), S('r2', 'a', 25), S('r2', 'b', null)]
  it('running totals follow round order and skip empty cells', async () => {
    const { cumulative } = await import('./scoring')
    const c = cumulative(players, rounds, scoreMap(scores))
    expect(c.a).toEqual([10, 35])
    expect(c.b).toEqual([30, 30])
  })
  it('end rule waits for a complete round, then checks score or rounds', async () => {
    const { endReached } = await import('./scoring')
    const m = scoreMap(scores)
    expect(endReached({ kind: 'score', value: 30 }, players, rounds, m, totals(players, scores)).reached).toBe(false) // round 2 incomplete
    const full = [...scores.slice(0, 3), S('r2', 'b', 1)]
    const fm = scoreMap(full)
    const r = endReached({ kind: 'score', value: 31 }, players, rounds, fm, totals(players, full))
    expect(r.reached).toBe(true)
    expect(r.text).toContain('Arun')
    expect(endReached({ kind: 'rounds', value: 2 }, players, rounds, fm, totals(players, full)).reached).toBe(true)
    expect(endReached({ kind: 'rounds', value: 3 }, players, rounds, fm, totals(players, full)).reached).toBe(false)
    expect(endReached(null, players, rounds, fm, totals(players, full)).reached).toBe(false)
  })
})
