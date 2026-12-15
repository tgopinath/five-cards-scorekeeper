import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { repo } from '../lib/backend'
import type { AuditEntry, GamePlayer, Round, ScoringRule } from '../lib/types'
import { canManage, canScore } from '../lib/types'
import { useGame } from '../state/useGame'
import { useApp } from '../state/app'
import { useSettings, setSettings } from '../lib/settings'
import { ScoreSheet } from '../components/ScoreSheet'
import { QuickEntry, ScoreEntry } from '../components/Entry'
import { AppBar, BottomSheet, Confirm, Empty, Icon, MenuButton, Shell, Skeleton } from '../components/ui'
import { cellKey, rankPlayers, roundProgress, ruleLabel, winners } from '../lib/scoring'
import { fmtDate, timeAgo } from '../lib/util'
import { exportImage, exportPdf, resultsText } from '../lib/export'
import { useWakeLock } from '../state/wakeLock'
import { recordFinished } from '../lib/baniantree'

export function GameScreen() {
  const { id } = useParams()
  const nav = useNavigate()
  const { user, toast, online } = useApp()
  const settings = useSettings()
  const g = useGame(id)
  const { snap } = g
  const [cell, setCell] = useState<{ round: Round; player: GamePlayer } | null>(null)
  const [quick, setQuick] = useState<Round | null>(null)
  const [roundMenu, setRoundMenu] = useState<Round | null>(null)
  const [audit, setAudit] = useState<AuditEntry[] | null>(null)
  const [finish, setFinish] = useState(false)
  const [editGame, setEditGame] = useState(false)
  const [addPlayer, setAddPlayer] = useState(false)
  const [delGame, setDelGame] = useState(false)
  const [, tick] = useState(0)

  const editable = !!snap && snap.game.status === 'active' && canScore(snap.my_role)
  useWakeLock(!!snap && snap.game.status === 'active' && settings.wakeLock)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15000); return () => clearInterval(t) }, [])

  const lastRound = snap?.rounds.at(-1) ?? null
  const progress = useMemo(() => (snap && lastRound ? roundProgress(lastRound, snap.players, g.map) : null), [snap, lastRound, g.map])

  if (g.loading) return <Shell tabs={false}><AppBar title="Loading…" back /><main className="page"><Skeleton rows={6} /></main></Shell>
  if (g.error || !snap) return (
    <Shell tabs={false}><AppBar title="Game" back="/home" />
      <main className="page"><Empty title={g.error?.kind === 'forbidden' ? 'No access' : 'Game not found'} action={<Link className="btn" to="/home">Go home</Link>}>{g.error?.message}</Empty></main>
    </Shell>
  )

  const { game, players, rounds } = snap
  const live = game.status === 'active'

  const newRound = async () => {
    const r = await g.addRound()
    if (r) setQuick(r)
  }
  const saveAll = async (vals: { player: GamePlayer; value: number | null }[]) => {
    if (!quick) return
    await Promise.all(vals.map((v) => g.setScore(quick.id, v.player.id, v.value)))
    const filled = players.filter((p) => { const s = g.map.get(cellKey(quick.id, p.id)); return vals.find((v) => v.player.id === p.id) ? vals.find((v) => v.player.id === p.id)!.value !== null : s && s.score !== null }).length
    if (vals.length) toast(filled === players.length ? `Round ${quick.round_number} saved` : `Saved ${filled}/${players.length} — finish later`, { tone: 'success' })
  }
  const doFinish = async () => {
    const results = rankPlayers(players, g.totalMap, game.scoring_rule)
    const w = game.scoring_rule === 'none' ? [] : winners(results)
    try {
      await repo.finishGame(game.id, results, w.length ? w.map((x) => x.player_name).join(' & ') : null)
      recordFinished(game.id, players.length, rounds.length, w.length)
      nav(`/game/${game.id}/summary`, { replace: true })
    } catch (e) { toast((e as Error).message, { tone: 'error' }) }
  }
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) toast(ok, { tone: 'success' }); g.reload() } catch (e) { toast((e as Error).message, { tone: 'error' }) } }
  const share = async (kind: 'png' | 'pdf' | 'text') => {
    try {
      if (kind === 'text') {
        const t = resultsText(snap)
        if (navigator.share) await navigator.share({ text: t }).catch(() => {})
        else { await navigator.clipboard.writeText(t); toast('Results copied', { tone: 'success' }) }
        return
      }
      const r = await (kind === 'png' ? exportImage(snap) : exportPdf(snap))
      if (r === 'downloaded') toast(kind === 'png' ? 'Image saved' : 'PDF saved', { tone: 'success' })
    } catch (e) { toast('Export failed: ' + (e as Error).message, { tone: 'error' }) }
  }

  return (
    <Shell tabs={false}>
      <AppBar back={`/g/${game.group_id}`}
        title={game.game_name || 'Score sheet'}
        sub={<>{snap.group.group_name} · {live ? 'Live' : 'Final'}</>}
        actions={<>
          {editable && <button className="icon-btn" aria-label="Undo last entry" disabled={!g.undoCount} onClick={g.undo}><Icon name="undo" /></button>}
          <MenuButton items={[
            { label: 'Quick entry for this round', icon: 'list', onClick: () => lastRound && setQuick(lastRound), hidden: !editable || !lastRound },
            { label: 'Add player', icon: 'plus', onClick: () => setAddPlayer(true), hidden: !editable },
            { label: 'Edit game details', icon: 'edit', onClick: () => setEditGame(true), hidden: !editable },
            { label: 'Score history', icon: 'history', onClick: () => repo.auditLog(game.id).then(setAudit).catch((e) => toast(e.message, { tone: 'error' })) },
            { label: settings.entryMode === 'keypad' ? 'Use phone keyboard' : 'Use big keypad', icon: 'pencil', onClick: () => setSettings({ entryMode: settings.entryMode === 'keypad' ? 'keyboard' : 'keypad' }), hidden: !editable },
            { label: 'Share as image', icon: 'image', onClick: () => share('png'), divider: true },
            { label: 'Share as PDF', icon: 'file', onClick: () => share('pdf') },
            { label: 'Share results as text', icon: 'share', onClick: () => share('text') },
            { label: 'Play again (same players)', icon: 'copygame', onClick: () => nav(`/new-game?from=${game.id}`), hidden: !canScore(snap.my_role) },
            { label: 'Final results', icon: 'trophy', onClick: () => nav(`/game/${game.id}/summary`), hidden: live },
            { label: 'Reopen game', icon: 'edit', onClick: () => run(() => repo.reopenGame(game.id), 'Game reopened'), hidden: live || !canManage(snap.my_role) },
            { label: 'Delete game', icon: 'trash', onClick: () => setDelGame(true), danger: true, hidden: !canManage(snap.my_role), divider: true },
          ]} />
        </>} />

      <div className="sheet-head">
        <span className="pair"><span className="label">GAME:</span> <span className="val">{game.game_name || snap.group.group_name}</span></span>
        <span className="pair"><span className="label">DATE:</span> <span className="val">{fmtDate(game.game_date)}</span></span>
      </div>
      <div className="sheet-status">
        {live ? <span className="badge live">Live</span> : <span className="badge done"><Icon name="lock" size={12} /> Final</span>}
        {lastRound && <span>Round {lastRound.round_number}{progress && !progress.complete ? ` · ${progress.filled}/${progress.total} entered` : ''}</span>}
        <span>· {ruleLabel[game.scoring_rule]}</span>
        {g.lastUpdated && <span>· updated {timeAgo(g.lastUpdated)}</span>}
        {!canScore(snap.my_role) && <span className="badge">View only</span>}
        {!online && <span className="badge warn">Offline · saving on device</span>}
      </div>

      {rounds.length === 0 ? (
        <div className="page" style={{ paddingTop: 0 }}>
          <ScoreSheet players={players} rounds={rounds} map={g.map} totals={g.totalMap} rule={game.scoring_rule} editable={false} flash={g.flash} onCell={() => {}} onRoundHeader={() => {}} />
          <Empty title={editable ? 'Play your first round' : 'Waiting for the first round'}>{editable ? 'When the hand is done, tap Add round and write everyone’s score.' : 'Scores appear here the moment the scorekeeper writes them.'}</Empty>
        </div>
      ) : (
        <ScoreSheet players={players} rounds={rounds} map={g.map} totals={g.totalMap} rule={game.scoring_rule}
          editable={editable} flash={g.flash} highlightWinner={!live || players.length > 1} compact={players.length > 12}
          selected={cell ? cellKey(cell.round.id, cell.player.id) : null}
          onCell={(round, player) => setCell({ round, player })}
          onRoundHeader={(r) => setRoundMenu(r)}
          onAddRound={editable ? newRound : undefined} />
      )}
      <div style={{ height: 96 }} />

      {editable ? (
        <div className="sheet-bar">
          <button className="btn soft" onClick={() => setFinish(true)} disabled={!rounds.length}><Icon name="flag" size={18} />Finish</button>
          {lastRound && progress && !progress.complete
            ? <button className="btn primary" onClick={() => setQuick(lastRound)}><Icon name="pencil" size={18} />Enter round {lastRound.round_number}</button>
            : <button className="btn primary" onClick={newRound}><Icon name="plus" size={20} />Add round {rounds.length + 1}</button>}
        </div>
      ) : !live ? (
        <div className="sheet-bar"><Link className="btn primary" to={`/game/${game.id}/summary`}><Icon name="trophy" size={18} />See final results</Link></div>
      ) : null}

      {cell && user && (
        <ScoreEntry round={cell.round} player={cell.player} players={players} map={g.map} myId={user.id}
          onSave={(v) => g.setScore(cell.round.id, cell.player.id, v)}
          onMove={(p) => p && setCell({ round: cell.round, player: p })}
          onClose={() => setCell(null)} />
      )}
      {quick && <QuickEntry round={quick} players={players} map={g.map} onSaveAll={saveAll} onClose={() => setQuick(null)} />}
      {roundMenu && <RoundSheet round={roundMenu} editable={editable} canDelete={editable && canManage(snap.my_role)} onClose={() => setRoundMenu(null)}
        onQuick={() => { setQuick(roundMenu); setRoundMenu(null) }}
        onSaveNote={(n) => run(() => repo.updateRound(roundMenu.id, game.id, { round_note: n }), 'Note saved')}
        onDelete={() => run(() => repo.deleteRound(roundMenu.id, game.id), `Round ${roundMenu.round_number} deleted`)} />}

      <BottomSheet open={!!audit} onClose={() => setAudit(null)} label="Score history">
        <h3>Score history</h3>
        {audit?.length === 0 ? <p className="muted">No scores written yet.</p> : (
          <ul className="list" style={{ maxHeight: '60dvh', overflow: 'auto' }}>
            {audit?.map((a) => (
              <li key={a.id} className="row" style={{ cursor: 'default', minHeight: 56 }}>
                <div className="grow">
                  <div className="title" style={{ fontWeight: 600 }}>{a.player_name} · R{a.round_number}: {a.previous_score ?? '—'} → <strong>{a.new_score ?? '—'}</strong></div>
                  <div className="meta">{a.changed_by_name} · {new Date(a.changed_at).toLocaleString()}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </BottomSheet>

      <Confirm open={finish} onClose={() => setFinish(false)} title="Finish this game?" confirm="Finish & show results"
        body={<>The score sheet will be locked{progress && !progress.complete ? ` — round ${lastRound!.round_number} still has ${progress.total - progress.filled} empty score(s), which count as nothing` : ''}. Admins can reopen it later.</>}
        onConfirm={doFinish} />
      <Confirm open={delGame} onClose={() => setDelGame(false)} danger title="Delete this game?" confirm="Delete game"
        body="All rounds and scores in this game are permanently deleted for everyone. This cannot be undone."
        onConfirm={() => run(async () => { await repo.deleteGame(game.id); nav(`/g/${game.group_id}`, { replace: true }) }, 'Game deleted')} />
      {editGame && <EditGameSheet name={game.game_name} rule={game.scoring_rule} date={game.game_date} players={players} onClose={() => setEditGame(false)}
        onSave={(p) => run(() => repo.updateGame(game.id, p), 'Game updated')}
        onRename={(pl, n) => run(() => repo.renamePlayer(pl.id, game.id, n))} />}
      {addPlayer && <AddPlayerSheet onClose={() => setAddPlayer(false)} onAdd={(n) => run(() => repo.addPlayer(game.id, n), `${n} added`)} />}
    </Shell>
  )
}

function RoundSheet({ round, editable, canDelete, onClose, onQuick, onSaveNote, onDelete }: { round: Round; editable: boolean; canDelete: boolean; onClose: () => void; onQuick: () => void; onSaveNote: (n: string | null) => void; onDelete: () => void }) {
  const [note, setNote] = useState(round.round_note ?? '')
  const [confirm, setConfirm] = useState(false)
  return (
    <BottomSheet open onClose={onClose} label={`Round ${round.round_number}`}>
      <h3 className="hand" style={{ fontSize: 30, fontWeight: 600 }}>Round {round.round_number}</h3>
      <p className="small muted" style={{ marginTop: -8 }}>Started {new Date(round.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
      <label className="field"><span>Round note</span>
        <textarea className="input" rows={3} maxLength={200} disabled={!editable} placeholder={editable ? 'e.g. Bala declared, double points' : 'No note'} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="stack">
        {editable && <button className="btn primary block" disabled={note === (round.round_note ?? '')} onClick={() => { onSaveNote(note || null); onClose() }}>Save note</button>}
        {editable && <button className="btn block" onClick={onQuick}><Icon name="list" size={18} />Edit all scores in this round</button>}
        {canDelete && <button className="btn danger block" onClick={() => setConfirm(true)}><Icon name="trash" size={18} />Delete round</button>}
      </div>
      <Confirm open={confirm} onClose={() => setConfirm(false)} danger title={`Delete round ${round.round_number}?`} confirm="Delete round"
        body="Its scores are removed and later rounds are renumbered." onConfirm={() => { onDelete(); onClose() }} />
    </BottomSheet>
  )
}

function EditGameSheet({ name, rule, date, players, onClose, onSave, onRename }: { name: string; rule: ScoringRule; date: string; players: GamePlayer[]; onClose: () => void; onSave: (p: { game_name: string; scoring_rule: ScoringRule; game_date: string }) => void; onRename: (p: GamePlayer, n: string) => void }) {
  const [n, setN] = useState(name)
  const [r, setR] = useState(rule)
  const [d, setD] = useState(date)
  const [names, setNames] = useState<Record<string, string>>(Object.fromEntries(players.map((p) => [p.id, p.player_name])))
  return (
    <BottomSheet open onClose={onClose} label="Edit game">
      <h3>Edit game</h3>
      <label className="field"><span>Game name</span><input className="input" value={n} maxLength={60} onChange={(e) => setN(e.target.value)} /></label>
      <label className="field"><span>Date</span><input className="input" type="date" value={d} onChange={(e) => setD(e.target.value)} /></label>
      <div className="field"><span>Who wins?</span>
        <div className="seg">{(['lowest', 'highest', 'none'] as const).map((x) => <button key={x} className={r === x ? 'on' : ''} onClick={() => setR(x)}>{x === 'lowest' ? 'Lowest' : x === 'highest' ? 'Highest' : 'None'}</button>)}</div>
      </div>
      <div className="field"><span>Player names</span>
        {players.map((p) => <input key={p.id} className="input" style={{ marginBottom: 6 }} value={names[p.id]} maxLength={40} onChange={(e) => setNames((s) => ({ ...s, [p.id]: e.target.value }))} />)}
      </div>
      <button className="btn primary block" onClick={() => {
        onSave({ game_name: n.trim(), scoring_rule: r, game_date: d })
        players.forEach((p) => { if (names[p.id].trim() && names[p.id].trim() !== p.player_name) onRename(p, names[p.id]) })
        onClose()
      }}>Save changes</button>
    </BottomSheet>
  )
}

function AddPlayerSheet({ onClose, onAdd }: { onClose: () => void; onAdd: (n: string) => void }) {
  const [n, setN] = useState('')
  return (
    <BottomSheet open onClose={onClose} label="Add player">
      <h3>Add a player</h3>
      <p className="small muted" style={{ marginTop: -6 }}>They start with empty cells for earlier rounds.</p>
      <label className="field"><span>Name</span><input className="input" autoFocus value={n} maxLength={40} onChange={(e) => setN(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && n.trim()) { onAdd(n.trim()); onClose() } }} /></label>
      <button className="btn primary block" disabled={!n.trim()} onClick={() => { onAdd(n.trim()); onClose() }}>Add player</button>
    </BottomSheet>
  )
}
