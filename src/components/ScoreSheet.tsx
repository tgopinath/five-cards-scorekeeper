import { memo, useEffect, useMemo, useRef } from 'react'
import type { GamePlayer, Round, Score, ScoringRule } from '../lib/types'
import { cellKey, rankPlayers, roundProgress } from '../lib/scoring'
import { plural } from '../lib/util'

interface Props {
  players: GamePlayer[]
  rounds: Round[]
  map: Map<string, Score>
  totals: Map<string, number>
  rule: ScoringRule
  editable: boolean
  selected?: string | null
  flash: Set<string>
  highlightWinner?: boolean
  compact?: boolean
  onCell: (round: Round, player: GamePlayer) => void
  onRoundHeader: (round: Round) => void
  onAddRound?: () => void
}

/**
 * The ruled-paper notebook. Players are rows, rounds are columns (latest on the right),
 * player names stick to the left margin and totals stick to the right edge.
 */
export const ScoreSheet = memo(function ScoreSheet(p: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const prevRounds = useRef(p.rounds.length)

  // keep the newest round in view
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (p.rounds.length > prevRounds.current || prevRounds.current === 0) el.scrollTo({ left: el.scrollWidth, behavior: prevRounds.current ? 'smooth' : 'auto' })
    prevRounds.current = p.rounds.length
  }, [p.rounds.length])

  // Live ranks only count rounds everyone has finished, so a player who hasn't been
  // written down yet doesn't jump to first place mid-round.
  const { ranks, anyScore } = useMemo(() => {
    const done = p.rounds.filter((r) => roundProgress(r, p.players, p.map).complete)
    const t = new Map<string, number>()
    for (const pl of p.players) t.set(pl.id, done.reduce((a, r) => a + (p.map.get(cellKey(r.id, pl.id))?.score ?? 0), 0))
    const m = new Map<string, number | null>()
    for (const r of rankPlayers(p.players, t, p.rule)) m.set(r.game_player_id, r.rank)
    return { ranks: m, anyScore: done.length > 0 }
  }, [p.players, p.rounds, p.map, p.rule])

  return (
    <div ref={ref} className={`notebook ${p.compact ? 'compact' : ''}`} role="region" aria-label="Score sheet" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th className="c-name" scope="col">Player</th>
            {p.rounds.map((r) => (
              <th key={r.id} className="c-round" scope="col">
                <button onClick={() => p.onRoundHeader(r)} aria-label={`Round ${r.round_number} options${r.round_note ? ', has note' : ''}`}>
                  R{r.round_number}{r.round_note && <span className="note-dot" />}
                </button>
              </th>
            ))}
            {p.onAddRound && <th className="c-add" scope="col"><button onClick={p.onAddRound} aria-label="Add round">+R{p.rounds.length + 1}</button></th>}
            <th className="c-fill" aria-hidden="true" />
            <th className="c-total" scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {p.players.map((pl) => {
            const rank = ranks.get(pl.id)
            const isWinner = !!p.highlightWinner && anyScore && rank === 1
            return (
              <tr key={pl.id} className={isWinner ? 'winner' : ''}>
                <th className="c-name" scope="row" title={pl.player_name}>
                  {p.rule !== 'none' && anyScore && <span className="c-rank" aria-label={`rank ${rank}`}>{rank}</span>}
                  {pl.player_name}
                </th>
                {p.rounds.map((r) => {
                  const k = cellKey(r.id, pl.id)
                  const s = p.map.get(k)
                  const v = s?.score
                  const has = v !== null && v !== undefined
                  return (
                    <td key={r.id} className="c-round">
                      <button
                        className={`cell ${has ? '' : 'empty'} ${has && v! < 0 ? 'neg' : ''} ${p.selected === k ? 'selected' : ''} ${p.flash.has(k) ? 'flash' : ''}`}
                        disabled={!p.editable}
                        onClick={() => p.onCell(r, pl)}
                        aria-label={`${pl.player_name}, round ${r.round_number}: ${has ? v : 'empty'}`}
                      >
                        {has ? v : p.editable ? '·' : ''}
                      </button>
                    </td>
                  )
                })}
                {p.onAddRound && <td className="c-add" />}
                <td className="c-fill" />
                <td className="c-total num" aria-label={`${pl.player_name} total`}><span key={p.totals.get(pl.id) ?? 0} className="tot-v">{p.totals.get(pl.id) ?? 0}</span></td>
              </tr>
            )
          })}
        </tbody>
        {p.rounds.length > 0 && (
          <tfoot>
            <tr>
              <td className="c-name">{plural(p.players.length, 'player')}</td>
              {p.rounds.map((r) => {
                let n = 0
                for (const pl of p.players) { const s = p.map.get(cellKey(r.id, pl.id)); if (s && s.score !== null) n++ }
                return <td key={r.id} className="c-round">{n === p.players.length ? '✓' : `${n}/${p.players.length}`}</td>
              })}
              {p.onAddRound && <td className="c-add" />}
              <td className="c-fill" />
              <td className="c-total" />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
})
