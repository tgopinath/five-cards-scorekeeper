import { useMemo, type CSSProperties } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { repo } from '../lib/backend'
import { canManage, canScore } from '../lib/types'
import { useGame } from '../state/useGame'
import { useApp } from '../state/app'
import { AppBar, Empty, Icon, Shell, Skeleton } from '../components/ui'
import { rankPlayers, ruleLabel, winners } from '../lib/scoring'
import { fmtDate } from '../lib/util'
import { exportImage, exportPdf, resultsText } from '../lib/export'

/** Game summary + winner / final results. */
export function Summary() {
  const { id } = useParams()
  const nav = useNavigate()
  const { toast } = useApp()
  const g = useGame(id)
  const snap = g.snap
  const results = useMemo(() => (snap ? rankPlayers(snap.players, g.totalMap, snap.game.scoring_rule) : []), [snap, g.totalMap])

  if (g.loading) return <Shell tabs={false}><AppBar title="Results" back /><main className="page"><Skeleton rows={5} /></main></Shell>
  if (!snap) return <Shell tabs={false}><AppBar title="Results" back="/home" /><main className="page"><Empty title="Game not found">{g.error?.message}</Empty></main></Shell>

  const { game } = snap
  const w = game.scoring_rule === 'none' ? [] : winners(results)
  const share = async (k: 'png' | 'pdf' | 'text') => {
    try {
      if (k === 'text') {
        const t = resultsText(snap)
        if (navigator.share) await navigator.share({ text: t }).catch(() => {})
        else { await navigator.clipboard.writeText(t); toast('Results copied', { tone: 'success' }) }
      } else if ((await (k === 'png' ? exportImage(snap) : exportPdf(snap))) === 'downloaded') toast('Saved to downloads', { tone: 'success' })
    } catch (e) { toast((e as Error).message, { tone: 'error' }) }
  }
  const avgRound = snap.rounds.length ? Math.round((results.reduce((a, r) => a + r.total, 0) / results.length / snap.rounds.length) * 10) / 10 : 0

  return (
    <Shell tabs={false}>
      <AppBar title={game.game_name || 'Final results'} sub={`${snap.group.group_name} · ${fmtDate(game.game_date)}`} back={`/g/${game.group_id}`} />
      <main className="page notab">
        {game.status === 'active' && <div className="banner" style={{ marginBottom: 12 }}>This game is still in progress — these are the current standings.</div>}
        {w.length > 0 && game.status === 'completed' && <Confetti />}
        <div className="podium">
          {w.length ? <>
            <div className="crown" aria-hidden="true">🏆</div>
            <div className="hand muted" style={{ fontSize: 22 }}>{w.length > 1 ? 'Tied for the win' : 'Winner'}</div>
            <div className="winner">{w.map((x) => x.player_name).join(' & ')}</div>
            <div className="muted small" style={{ marginTop: 6 }}>{w[0].total} points · {ruleLabel[game.scoring_rule]}</div>
          </> : <>
            <div className="hand" style={{ fontSize: 34 }}>Final totals</div>
            <div className="muted small">No ranking for this game</div>
          </>}
        </div>

        <div style={{ borderTop: '2px solid var(--rule)' }}>
          {results.map((r) => (
            <div key={r.game_player_id} className={`result-row ${r.rank === 1 && game.scoring_rule !== 'none' ? 'first' : ''}`}>
              <span className="rank">{r.rank ?? '•'}</span>
              <span className="name">{r.player_name}</span>
              <span className="tot">{r.total}</span>
              <span style={{ width: 12 }} />
            </div>
          ))}
        </div>

        <div className="stat-grid" style={{ marginTop: 20 }}>
          <div className="stat"><div className="k">Rounds</div><div className="v">{snap.rounds.length}</div></div>
          <div className="stat"><div className="k">Players</div><div className="v">{snap.players.length}</div></div>
          <div className="stat"><div className="k">Avg / round</div><div className="v">{avgRound}</div></div>
        </div>

        <div className="section-title"><h2>Share</h2></div>
        <div className="share-grid">
          <button className="btn soft" onClick={() => share('png')}><Icon name="image" size={18} />Image</button>
          <button className="btn soft" onClick={() => share('pdf')}><Icon name="file" size={18} />PDF</button>
          <button className="btn soft" onClick={() => share('text')}><Icon name="share" size={18} />Text</button>
          <Link className="btn soft" to={`/game/${game.id}`}><Icon name="list" size={18} />Score sheet</Link>
        </div>
        <div className="stack" style={{ marginTop: 20 }}>
          {canScore(snap.my_role) && <Link className="btn primary block" to={`/new-game?from=${game.id}`}><Icon name="copygame" size={18} />Play again with same players</Link>}
          {game.status === 'completed' && canManage(snap.my_role) && (
            <button className="btn ghost block" onClick={async () => { try { await repo.reopenGame(game.id); nav(`/game/${game.id}`) } catch (e) { toast((e as Error).message, { tone: 'error' }) } }}>Reopen game for corrections</button>
          )}
        </div>
      </main>
    </Shell>
  )
}

const CONFETTI_COLORS = ['var(--accent)', 'var(--pencil)', 'var(--margin)', 'var(--win)', 'var(--rule)']
/** One short burst of paper confetti (24 pieces, CSS only; hidden with reduced motion). */
function Confetti() {
  const pieces = useMemo(() => Array.from({ length: 24 }, (_, i) => ({
    '--x': `${(i * 37 + 11) % 100}%`,
    '--c': CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    '--d': `${2.2 + ((i * 7) % 10) / 10}s`,
    '--delay': `${((i * 13) % 9) / 20}s`,
    '--drift': `${((i * 29) % 80) - 40}px`,
    '--spin': `${((i * 53) % 2 ? 1 : -1) * (360 + ((i * 41) % 360))}deg`,
  }) as CSSProperties), [])
  return <div className="confetti" aria-hidden="true">{pieces.map((st, i) => <i key={i} style={st} />)}</div>
}
