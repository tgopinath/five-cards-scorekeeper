import { useEffect, useRef, useState } from 'react'
import type { GamePlayer, Round, Score } from '../lib/types'
import { cellKey, parseScore } from '../lib/scoring'
import { BottomSheet, Icon } from './ui'
import { haptic } from '../state/app'
import { useSettings } from '../lib/settings'
import { timeAgo } from '../lib/util'

const toStr = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v))

/** Tap-a-cell entry: big notebook display + numeric keypad, "Save & next" walks down the column. */
export function ScoreEntry({ round, player, players, map, myId, onSave, onMove, onClose }: {
  round: Round; player: GamePlayer; players: GamePlayer[]; map: Map<string, Score>; myId: string
  onSave: (v: number | null) => Promise<boolean>
  onMove: (p: GamePlayer | null) => void
  onClose: () => void
}) {
  const settings = useSettings()
  const live = map.get(cellKey(round.id, player.id))
  const [text, setText] = useState(toStr(live?.score))
  const base = useRef<number | null>(live?.score ?? null)
  const [conflict, setConflict] = useState<Score | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // reset when moving to another cell
  useEffect(() => {
    const s = map.get(cellKey(round.id, player.id))
    setText(toStr(s?.score)); base.current = s?.score ?? null; setConflict(null)
    if (settings.entryMode === 'keyboard') setTimeout(() => inputRef.current?.select(), 30)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round.id, player.id])

  const idx = players.findIndex((p) => p.id === player.id)
  const next = players[idx + 1] ?? null
  const prev = players[idx - 1] ?? null
  const parsed = parseScore(text)
  const invalid = parsed === undefined

  const press = (k: string) => {
    haptic()
    setText((t) => {
      if (k === '⌫') return t.slice(0, -1)
      if (k === '±') return t.startsWith('-') ? t.slice(1) : '-' + t
      if (t.replace('-', '').length >= 6) return t
      if (t === '0') return k
      if (t === '-0') return '-' + k
      return t + k
    })
  }

  const commit = async (goNext: boolean, force = false) => {
    if (invalid) return
    const current = map.get(cellKey(round.id, player.id))
    const cur = current?.score ?? null
    // someone else changed this cell while it was open → let the user decide
    if (!force && current && current.entered_by !== myId && cur !== base.current && cur !== parsed) { setConflict(current); return }
    const ok = await onSave(parsed as number | null)
    if (!ok) return
    if (goNext && next) onMove(next)
    else onClose()
  }

  // physical keyboard support on desktop
  useEffect(() => {
    if (settings.entryMode === 'keyboard') return
    const h = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === '-') press('±')
      else if (e.key === 'Backspace') press('⌫')
      else if (e.key === 'Enter') { e.preventDefault(); commit(true) }
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  return (
    <BottomSheet open onClose={onClose} label={`Score for ${player.player_name}`}>
      <div className="entry-head">
        <button className="icon-btn" disabled={!prev} onClick={() => prev && onMove(prev)} aria-label="Previous player"><Icon name="up" /></button>
        <div className="who">
          <span className="hand muted" style={{ fontSize: 20 }}>Round {round.round_number}</span>
          <strong>{player.player_name}</strong>
        </div>
        <button className="icon-btn" disabled={!next} onClick={() => next && onMove(next)} aria-label="Next player"><Icon name="down" /></button>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
      </div>

      {conflict ? (
        <div className="banner" style={{ marginBottom: 12 }}>
          <strong>{conflict.entered_by_name ?? 'Someone'}</strong> changed this score to <strong>{conflict.score ?? 'empty'}</strong> {timeAgo(conflict.updated_at)} while you were editing.
          <div className="grid2" style={{ marginTop: 10 }}>
            <button className="btn sm soft" onClick={() => { setText(toStr(conflict.score)); base.current = conflict.score; setConflict(null); onClose() }}>Keep {conflict.score ?? 'empty'}</button>
            <button className="btn sm primary" onClick={() => commit(true, true)}>Use mine ({parsed ?? 'empty'})</button>
          </div>
        </div>
      ) : null}

      <div className={`entry-display ${text === '' ? 'placeholder' : ''}`}>
        {settings.entryMode === 'keyboard' ? (
          <input ref={inputRef} inputMode="numeric" pattern="-?[0-9]*" aria-label="Score" value={text} placeholder="—"
            onChange={(e) => setText(e.target.value.replace(/[^0-9-]/g, '').slice(0, 7))}
            onKeyDown={(e) => { if (e.key === 'Enter') commit(true) }} />
        ) : (text === '' ? '—' : text)}
      </div>
      {invalid && <div className="err" style={{ textAlign: 'center', marginTop: -6, marginBottom: 8 }}>Enter a whole number</div>}

      {settings.entryMode === 'keypad' && (
        <div className="keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => <button key={k} className="key" onClick={() => press(k)}>{k}</button>)}
          <button className="key fn" onClick={() => press('±')} aria-label="Toggle negative">+/−</button>
          <button className="key" onClick={() => press('0')}>0</button>
          <button className="key fn" onClick={() => press('⌫')} aria-label="Backspace">⌫</button>
        </div>
      )}
      <div className="entry-actions">
        <button className="btn soft" onClick={() => setText('')}>Clear</button>
        <button className="btn primary" disabled={invalid} onClick={() => commit(true)}>{next ? 'Save & next' : 'Save'}</button>
      </div>
      {live && <div className="entry-meta">Last written by {live.entered_by_name ?? 'someone'} · {timeAgo(live.updated_at)}</div>}
    </BottomSheet>
  )
}

/** Fill a whole round at once. Empty fields stay empty, so a round can be saved half-done. */
export function QuickEntry({ round, players, map, onSaveAll, onClose }: {
  round: Round; players: GamePlayer[]; map: Map<string, Score>
  onSaveAll: (values: { player: GamePlayer; value: number | null }[]) => Promise<void>
  onClose: () => void
}) {
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(players.map((p) => [p.id, toStr(map.get(cellKey(round.id, p.id))?.score)])))
  const [saving, setSaving] = useState(false)
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const bad = players.filter((p) => parseScore(vals[p.id] ?? '') === undefined)
  const filled = players.filter((p) => (vals[p.id] ?? '').trim() !== '' && parseScore(vals[p.id]) !== null).length

  useEffect(() => { setTimeout(() => refs.current[players.findIndex((p) => !vals[p.id])]?.focus(), 80) }, []) // eslint-disable-line

  const save = async () => {
    if (bad.length) return
    setSaving(true)
    const changed = players
      .map((p) => ({ player: p, value: parseScore(vals[p.id] ?? '') as number | null }))
      .filter(({ player, value }) => (map.get(cellKey(round.id, player.id))?.score ?? null) !== value)
    await onSaveAll(changed)
    setSaving(false)
    onClose()
  }

  return (
    <BottomSheet open onClose={onClose} label={`Quick entry for round ${round.round_number}`}>
      <div className="entry-head">
        <div className="who">
          <span className="hand muted" style={{ fontSize: 20 }}>Quick entry</span>
          <strong>Round {round.round_number}</strong>
        </div>
        <span className="badge">{filled}/{players.length} filled</span>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
      </div>
      <div className="qe-list">
        {players.map((p, i) => {
          const v = vals[p.id] ?? ''
          return (
            <div className="qe-row" key={p.id}>
              <label htmlFor={`qe-${p.id}`}>{p.player_name}</label>
              <button className="sign" aria-label={`Make ${p.player_name}'s score negative`} onClick={() => setVals((s) => ({ ...s, [p.id]: v.startsWith('-') ? v.slice(1) : '-' + v }))}>±</button>
              <input
                id={`qe-${p.id}`} ref={(el) => { refs.current[i] = el }}
                inputMode="numeric" enterKeyHint={i === players.length - 1 ? 'done' : 'next'} autoComplete="off"
                value={v} placeholder="—" aria-invalid={parseScore(v) === undefined}
                style={parseScore(v) === undefined ? { borderColor: 'var(--danger)' } : undefined}
                onChange={(e) => setVals((s) => ({ ...s, [p.id]: e.target.value.replace(/[^0-9-]/g, '').slice(0, 7) }))}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const n = refs.current[i + 1]; if (n) n.focus(); else save() } }}
              />
            </div>
          )
        })}
      </div>
      {bad.length > 0 && <div className="err" style={{ marginBottom: 8 }}>Fix {bad.map((b) => b.player_name).join(', ')} — scores must be whole numbers.</div>}
      <button className="btn primary block" disabled={saving || bad.length > 0} onClick={save}>
        {saving ? 'Saving…' : filled === players.length ? 'Save round' : `Save ${filled} of ${players.length} (finish later)`}
      </button>
    </BottomSheet>
  )
}
