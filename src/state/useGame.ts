import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { repo } from '../lib/backend'
import { RepoError } from '../lib/repo'
import type { GameSnapshot, Score } from '../lib/types'
import { cellKey, scoreMap, totals } from '../lib/scoring'
import { nowIso, uid } from '../lib/util'
import { useApp } from './app'
import { getSettings } from '../lib/settings'

interface UndoEntry { round_id: string; game_player_id: string; prev: number | null }

export function useGame(gameId: string | undefined) {
  const { user, toast } = useApp()
  const [snap, setSnap] = useState<GameSnapshot | null>(null)
  const [error, setError] = useState<RepoError | null>(null)
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)
  const [flash, setFlash] = useState<Set<string>>(new Set())
  const undoStack = useRef<UndoEntry[]>([])
  const [undoCount, setUndoCount] = useState(0)
  const snapRef = useRef(snap)
  snapRef.current = snap

  const reload = useCallback(async () => {
    if (!gameId) return
    try {
      const s = await repo.getSnapshot(gameId)
      if (!s) setError(new RepoError('This game does not exist or was deleted', 'notfound'))
      else { setSnap(s); setError(null); setLastUpdated(s.game.updated_at) }
    } catch (e) {
      setError(e instanceof RepoError ? e : new RepoError(String(e)))
    } finally { setLoading(false) }
  }, [gameId])

  useEffect(() => { setLoading(true); setSnap(null); undoStack.current = []; setUndoCount(0); reload() }, [reload])

  const flashCell = (k: string) => {
    setFlash((f) => new Set(f).add(k))
    setTimeout(() => setFlash((f) => { const n = new Set(f); n.delete(k); return n }), 1600)
  }

  // live updates
  useEffect(() => {
    if (!gameId) return
    let t: ReturnType<typeof setTimeout> | undefined
    const unsub = repo.subscribeGame(gameId, (c) => {
      if (c.type === 'refresh') { clearTimeout(t); t = setTimeout(reload, 120); return }
      const s = c.score
      setSnap((cur) => {
        if (!cur) return cur
        const others = cur.scores.filter((x) => !(x.round_id === s.round_id && x.game_player_id === s.game_player_id))
        return { ...cur, scores: [...others, s] }
      })
      setLastUpdated(s.updated_at || nowIso())
      if (s.entered_by !== user?.id) {
        const cur = snapRef.current
        flashCell(cellKey(s.round_id, s.game_player_id))
        if (cur && getSettings().scoreAlerts) {
          const p = cur.players.find((x) => x.id === s.game_player_id)
          const r = cur.rounds.find((x) => x.id === s.round_id)
          if (p && r) toast(`${s.entered_by_name ?? 'Someone'} set ${p.player_name} · R${r.round_number} to ${s.score ?? '—'}`)
        }
      }
    })
    return () => { clearTimeout(t); unsub() }
  }, [gameId, reload, user?.id, toast])

  const map = useMemo(() => scoreMap(snap?.scores ?? []), [snap])
  const totalMap = useMemo(() => totals(snap?.players ?? [], snap?.scores ?? []), [snap])

  /** Optimistic write with rollback on failure. */
  const setScore = useCallback(async (round_id: string, game_player_id: string, score: number | null, opts: { undoable?: boolean } = {}) => {
    const cur = snapRef.current
    if (!cur || !user) return false
    const k = cellKey(round_id, game_player_id)
    const existing = cur.scores.find((s) => s.round_id === round_id && s.game_player_id === game_player_id)
    const prev = existing?.score ?? null
    if (prev === score && (existing || score === null)) return true
    const optimistic: Score = { id: existing?.id ?? uid(), game_id: cur.game.id, round_id, game_player_id, score, entered_by: user.id, entered_by_name: user.display_name, updated_at: nowIso() }
    setSnap((s) => s && { ...s, scores: [...s.scores.filter((x) => cellKey(x.round_id, x.game_player_id) !== k), optimistic] })
    if (opts.undoable !== false) { undoStack.current.push({ round_id, game_player_id, prev }); if (undoStack.current.length > 50) undoStack.current.shift(); setUndoCount(undoStack.current.length) }
    try {
      await repo.setScore({ id: optimistic.id, game_id: cur.game.id, round_id, game_player_id, score })
      setLastUpdated(nowIso())
      return true
    } catch (e) {
      // rollback
      setSnap((s) => s && { ...s, scores: [...s.scores.filter((x) => cellKey(x.round_id, x.game_player_id) !== k), ...(existing ? [existing] : [])] })
      if (opts.undoable !== false) { undoStack.current.pop(); setUndoCount(undoStack.current.length) }
      toast(e instanceof Error ? e.message : 'Could not save score', { tone: 'error' })
      return false
    }
  }, [user, toast])

  const undo = useCallback(async () => {
    const last = undoStack.current.pop()
    setUndoCount(undoStack.current.length)
    if (!last) return
    const ok = await setScore(last.round_id, last.game_player_id, last.prev, { undoable: false })
    if (ok) toast('Undone')
  }, [setScore, toast])

  const addRound = useCallback(async () => {
    const cur = snapRef.current
    if (!cur) return null
    const id = uid()
    const optimistic = { id, game_id: cur.game.id, round_number: (cur.rounds.at(-1)?.round_number ?? 0) + 1, round_note: null, created_at: nowIso() }
    setSnap((s) => s && { ...s, rounds: [...s.rounds, optimistic] })
    try {
      const r = await repo.addRound(cur.game.id, id)
      if (r.round_number) setSnap((s) => s && { ...s, rounds: s.rounds.map((x) => (x.id === id ? r : x)) })
      return optimistic
    } catch (e) {
      setSnap((s) => s && { ...s, rounds: s.rounds.filter((x) => x.id !== id) })
      toast(e instanceof Error ? e.message : 'Could not add round', { tone: 'error' })
      return null
    }
  }, [toast])

  return { snap, error, loading, reload, map, totalMap, setScore, undo, undoCount, addRound, lastUpdated, flash, setSnap }
}
