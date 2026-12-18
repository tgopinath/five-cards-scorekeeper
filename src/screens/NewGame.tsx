import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { repo } from '../lib/backend'
import type { EndRule, GroupWithRole, ScoringRule } from '../lib/types'
import { EndRuleField } from '../components/EndRuleField'
import { canScore } from '../lib/types'
import { useApp } from '../state/app'
import { AppBar, Icon, Shell } from '../components/ui'
import { todayIso, uid } from '../lib/util'
import { ruleLabel } from '../lib/scoring'
import { TEMPLATES } from '../lib/templates'

interface P { key: string; name: string }

export function NewGame() {
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const { user, toast } = useApp()
  const [groups, setGroups] = useState<GroupWithRole[] | null>(null)
  const [groupId, setGroupId] = useState(sp.get('group') ?? '')
  const [newGroup, setNewGroup] = useState('')
  const [name, setName] = useState('')
  const [date, setDate] = useState(todayIso())
  const [rule, setRule] = useState<ScoringRule>('lowest')
  const [endRule, setEndRule] = useState<EndRule | null>(null)
  const [players, setPlayers] = useState<P[]>([{ key: uid(), name: user?.display_name ?? '' }, { key: uid(), name: '' }])
  const [tpl, setTpl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [bulk, setBulk] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const gameId = useRef(uid()) // idempotency: double taps never create two games
  const refs = useRef<Record<string, HTMLInputElement | null>>({})
  const focusKey = useRef<string | null>(null)

  useEffect(() => {
    repo.myGroups().then((gs) => {
      const usable = gs.filter((g) => canScore(g.my_role))
      setGroups(usable)
      setGroupId((cur) => cur || usable[0]?.id || '__new')
    }).catch(() => setGroups([]))
  }, [])

  // Duplicate game: same players & rule as a previous game
  useEffect(() => {
    const from = sp.get('from')
    if (!from) return
    repo.getSnapshot(from).then((s) => {
      if (!s) return
      setPlayers(s.players.map((p) => ({ key: uid(), name: p.player_name })))
      setRule(s.game.scoring_rule)
      setEndRule(s.game.end_rule ?? null)
      setGroupId(s.game.group_id)
      if (s.game.game_name) setName(s.game.game_name.replace(/ \(\d+\)$/, '') + '')
    }).catch(() => {})
  }, [sp])

  useEffect(() => { if (focusKey.current) { refs.current[focusKey.current]?.focus(); focusKey.current = null } })

  const add = (after?: number) => {
    const p = { key: uid(), name: '' }
    focusKey.current = p.key
    setPlayers((ps) => { const n = [...ps]; n.splice(after === undefined ? n.length : after + 1, 0, p); return n })
  }
  const move = (i: number, d: -1 | 1) => setPlayers((ps) => { const n = [...ps]; const j = i + d; if (j < 0 || j >= n.length) return ps; [n[i], n[j]] = [n[j], n[i]]; return n })
  const remove = (i: number) => setPlayers((ps) => ps.filter((_, k) => k !== i))
  const names = players.map((p) => p.name.trim()).filter(Boolean)
  const dupes = names.filter((n, i) => names.findIndex((m) => m.toLowerCase() === n.toLowerCase()) !== i)
  const needsGroup = groupId === '__new'

  const applyBulk = () => {
    const list = bulkText.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean)
    if (list.length) setPlayers((ps) => [...ps.filter((p) => p.name.trim()), ...list.map((n) => ({ key: uid(), name: n.slice(0, 40) }))])
    setBulk(false); setBulkText('')
  }

  const start = async () => {
    if (!names.length) { toast('Add at least one player', { tone: 'error' }); return }
    if (dupes.length) { toast(`Two players are called ${dupes[0]} — make names unique`, { tone: 'error' }); return }
    setBusy(true)
    try {
      let gid = groupId
      if (needsGroup) gid = (await repo.createGroup(newGroup.trim() || 'My Games')).id
      const g = await repo.createGame({ id: gameId.current, group_id: gid, game_name: name, scoring_rule: rule, game_date: date, players: names, end_rule: endRule && endRule.value > 0 ? endRule : null })
      nav(`/game/${g.id}`, { replace: true })
    } catch (e) { toast((e as Error).message, { tone: 'error' }); setBusy(false) }
  }

  return (
    <Shell tabs={false}>
      <AppBar title="New game" back />
      <main className="page notab">
        {!sp.get('from') && <div className="field"><span>Start from a game</span>
          <div className="chips" role="list">
            {TEMPLATES.map((t) => (
              <button key={t.id} role="listitem" className={'chip' + (tpl === t.id ? ' on' : '')} onClick={() => {
                setTpl(t.id); setRule(t.rule); setEndRule(t.end)
                setName((n) => (!n || TEMPLATES.some((x) => x.name === n) ? t.name : n))
              }}>{t.name}</button>
            ))}
          </div>
          {tpl && <div className="hint">{TEMPLATES.find((t) => t.id === tpl)!.note}. You can still change anything below.</div>}
        </div>}
        <label className="field"><span>Game name (optional)</span>
          <input className="input" placeholder="Friday night" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="grid2">
          <label className="field"><span>Group</span>
            <select className="input" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              {groups?.map((g) => <option key={g.id} value={g.id}>{g.group_name}</option>)}
              <option value="__new">+ New group…</option>
            </select>
          </label>
          <label className="field"><span>Date</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value || todayIso())} />
          </label>
        </div>
        {needsGroup && <label className="field"><span>New group name</span>
          <input className="input" placeholder="Weekend Friends" maxLength={60} value={newGroup} onChange={(e) => setNewGroup(e.target.value)} />
        </label>}
        <div className="field"><span>Who wins?</span>
          <div className="seg">
            {(['lowest', 'highest', 'none'] as const).map((r) => <button key={r} className={rule === r ? 'on' : ''} onClick={() => setRule(r)}>{r === 'lowest' ? 'Lowest' : r === 'highest' ? 'Highest' : 'No ranking'}</button>)}
          </div>
          <div className="hint">{ruleLabel[rule]}. You can change this until the game is finished.</div>
        </div>
        <EndRuleField value={endRule} onChange={setEndRule} />

        <div className="section-title"><h2>Players · {names.length}</h2><button className="btn ghost sm" onClick={() => setBulk((b) => !b)}>{bulk ? 'Cancel' : 'Paste a list'}</button></div>
        {bulk ? (
          <div className="field">
            <textarea className="input" rows={6} placeholder={'Arun\nBala\nKumar\nRavi'} value={bulkText} onChange={(e) => setBulkText(e.target.value)} />
            <button className="btn block" style={{ marginTop: 8 }} onClick={applyBulk}>Add these players</button>
          </div>
        ) : (
          <div style={{ borderTop: '1px solid var(--rule)' }}>
            {players.map((p, i) => (
              <div className="player-row" key={p.key}>
                <span className="n">{i + 1}</span>
                <input ref={(el) => { refs.current[p.key] = el }} value={p.name} maxLength={40} placeholder={`Player ${i + 1} name`} aria-label={`Player ${i + 1} name`}
                  enterKeyHint="next"
                  style={dupes.some((d) => d.toLowerCase() === p.name.trim().toLowerCase()) ? { color: 'var(--danger)' } : undefined}
                  onChange={(e) => setPlayers((ps) => ps.map((x) => (x.key === p.key ? { ...x, name: e.target.value } : x)))}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (i === players.length - 1) add(); else refs.current[players[i + 1].key]?.focus() } }} />
                <button className="icon-btn" aria-label={`Move ${p.name || 'player'} up`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="up" size={18} /></button>
                <button className="icon-btn" aria-label={`Move ${p.name || 'player'} down`} disabled={i === players.length - 1} onClick={() => move(i, 1)}><Icon name="down" size={18} /></button>
                <button className="icon-btn" aria-label={`Remove ${p.name || 'player'}`} disabled={players.length === 1} onClick={() => remove(i)}><Icon name="x" size={18} /></button>
              </div>
            ))}
            <button className="row" style={{ color: 'var(--accent)', fontWeight: 650 }} onClick={() => add()}><Icon name="plus" /> Add player</button>
          </div>
        )}
        <div style={{ height: 88 }} />
      </main>
      <div className="sheet-bar" style={{ left: 0 }}>
        <button className="btn primary block" disabled={busy || !names.length || (!groups)} onClick={start}>{busy ? 'Starting…' : `Start game with ${names.length} player${names.length === 1 ? '' : 's'}`}</button>
      </div>
    </Shell>
  )
}
