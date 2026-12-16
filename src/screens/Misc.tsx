import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { repo, isLocal } from '../lib/backend'
import type { Game, GroupEvent, GroupWithRole } from '../lib/types'
import { useApp } from '../state/app'
import { setSettings, useSettings } from '../lib/settings'
import { AppBar, Avatar, Confirm, Empty, Icon, Shell, Skeleton, Switch } from '../components/ui'
import { GameRow } from './Home'
import { statsFor } from '../lib/scoring'
import { timeAgo } from '../lib/util'

const PAGE = 20

export function History() {
  const [sp, setSp] = useSearchParams()
  const [groups, setGroups] = useState<GroupWithRole[]>([])
  const [games, setGames] = useState<Game[] | null>(null)
  const [more, setMore] = useState(false)
  const [q, setQ] = useState(sp.get('q') ?? '')
  const groupId = sp.get('group') ?? ''
  const status = (sp.get('status') ?? '') as '' | 'active' | 'completed'
  const from = sp.get('from') ?? ''
  const to = sp.get('to') ?? ''
  const seq = useRef(0)

  useEffect(() => { repo.myGroups().then(setGroups).catch(() => {}) }, [])
  const load = useCallback(async (offset = 0) => {
    const n = ++seq.current
    const list = await repo.listGames({ groupId: groupId || undefined, status: status || undefined, search: q || undefined, from: from || undefined, to: to || undefined, offset, limit: PAGE }).catch(() => [])
    if (n !== seq.current) return
    setGames((cur) => (offset ? [...(cur ?? []), ...list] : list))
    setMore(list.length === PAGE)
  }, [groupId, status, q, from, to])
  useEffect(() => { const t = setTimeout(() => load(0), q ? 250 : 0); return () => clearTimeout(t) }, [load, q])

  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }) }

  return (
    <Shell>
      <AppBar title="Game history" />
      <main className="page">
        <label className="field" style={{ marginBottom: 10 }}>
          <span className="sr">Search games</span>
          <input className="input" type="search" placeholder="Search game, player or winner" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="chips">
          <button className={`chip ${!status ? 'on' : ''}`} onClick={() => set('status', '')}>All</button>
          <button className={`chip ${status === 'active' ? 'on' : ''}`} onClick={() => set('status', 'active')}>Live</button>
          <button className={`chip ${status === 'completed' ? 'on' : ''}`} onClick={() => set('status', 'completed')}>Finished</button>
          <span style={{ width: 8, flex: 'none' }} />
          <button className={`chip ${!groupId ? 'on' : ''}`} onClick={() => set('group', '')}>All groups</button>
          {groups.map((g) => <button key={g.id} className={`chip ${groupId === g.id ? 'on' : ''}`} onClick={() => set('group', g.id)}>{g.group_name}</button>)}
        </div>
        <div className="grid2" style={{ marginBottom: 8 }}>
          <label className="field" style={{ margin: 0 }}><span>From</span><input className="input" type="date" value={from} onChange={(e) => set('from', e.target.value)} /></label>
          <label className="field" style={{ margin: 0 }}><span>To</span><input className="input" type="date" value={to} onChange={(e) => set('to', e.target.value)} /></label>
        </div>
        {games === null ? <Skeleton rows={5} /> : games.length === 0 ? <Empty title="No games found">{q || groupId || from || to || status ? 'Try clearing the filters.' : 'Start a game and it will be saved here.'}</Empty> : (
          <ul className="list" style={{ marginTop: 12 }}>{games.map((g) => <GameRow key={g.id} g={g} />)}</ul>
        )}
        {more && <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => load(games?.length ?? 0)}>Load more</button>}
      </main>
    </Shell>
  )
}

const kindIcon: Record<string, string> = { member_joined: 'user', game_started: 'plus', round_added: 'list', game_completed: 'trophy', game_reopened: 'edit' }

export function Notifications() {
  const [events, setEvents] = useState<GroupEvent[] | null>(null)
  const settings = useSettings()
  const seenAt = useRef(settings.eventsSeenAt)
  useEffect(() => {
    repo.events(100).then(setEvents).catch(() => setEvents([]))
    const unsub = repo.subscribeEvents((e) => setEvents((l) => [e, ...(l ?? [])]))
    setSettings({ eventsSeenAt: new Date().toISOString() })
    return () => { unsub(); setSettings({ eventsSeenAt: new Date().toISOString() }) }
  }, [])
  return (
    <Shell>
      <AppBar title="Notifications" />
      <main className="page">
        <div className="row" style={{ cursor: 'default' }}>
          <div className="grow"><div className="title">Score change alerts</div><div className="meta" style={{ whiteSpace: 'normal' }}>Show a note when someone else edits a score in the game you're watching.</div></div>
          <Switch checked={settings.scoreAlerts} onChange={(v) => setSettings({ scoreAlerts: v })} label="Score change alerts" />
        </div>
        <div className="section-title"><h2>Activity</h2></div>
        {events === null ? <Skeleton rows={4} /> : events.length === 0 ? <Empty title="All quiet">Joins, new games, rounds and winners from your groups show up here.</Empty> : (
          <ul className="list">{events.map((e) => (
            <li key={e.id}>
              <Link className="row" to={e.game_id ? (e.kind === 'game_completed' ? `/game/${e.game_id}/summary` : `/game/${e.game_id}`) : `/g/${e.group_id}`}
                style={e.created_at > seenAt.current ? { background: 'color-mix(in srgb, var(--accent-soft) 60%, transparent)' } : undefined}>
                <span className="avatar"><Icon name={kindIcon[e.kind] ?? 'bell'} size={18} /></span>
                <div className="grow"><div className="title" style={{ whiteSpace: 'normal', fontWeight: 600 }}>{e.text}</div><div className="meta">{e.group_name} · {timeAgo(e.created_at)}</div></div>
              </Link>
            </li>
          ))}</ul>
        )}
      </main>
    </Shell>
  )
}

export function Profile() {
  const { user, setUser, toast } = useApp()
  const nav = useNavigate()
  const [name, setName] = useState(user?.display_name ?? '')
  const [games, setGames] = useState<Game[]>([])
  const [out, setOut] = useState(false)
  useEffect(() => { repo.listGames({ status: 'completed', limit: 500 }).then(setGames).catch(() => {}) }, [])
  if (!user) return null
  const st = statsFor(user.display_name, games)
  return (
    <Shell>
      <AppBar title="Profile" actions={<Link to="/settings" className="icon-btn" aria-label="Settings"><Icon name="settings" /></Link>} />
      <main className="page">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
          <span style={{ transform: 'scale(1.5)', margin: '0 10px' }}><Avatar name={user.display_name} /></span>
          <div>
            <div className="hand" style={{ fontSize: 32, lineHeight: 1 }}>{user.display_name}</div>
            <div className="small muted">{user.is_guest ? 'Guest' : user.email}{isLocal ? ' · local mode' : ''}</div>
          </div>
        </div>
        <label className="field"><span>Display name</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            <button className="btn" disabled={!name.trim() || name === user.display_name} onClick={async () => { try { setUser(await repo.updateProfile({ display_name: name })); toast('Name updated', { tone: 'success' }) } catch (e) { toast((e as Error).message, { tone: 'error' }) } }}>Save</button>
          </div>
        </label>
        <div className="section-title"><h2>My stats</h2></div>
        {st ? (
          <div className="stat-grid">
            <div className="stat"><div className="k">Games played</div><div className="v">{st.played}</div></div>
            <div className="stat"><div className="k">Games won</div><div className="v">{st.wins}</div></div>
            <div className="stat"><div className="k">Win %</div><div className="v">{st.winPct}%</div></div>
            <div className="stat"><div className="k">Average total</div><div className="v">{st.avgTotal}</div></div>
            <div className="stat"><div className="k">Best total</div><div className="v">{st.bestTotal ?? '—'}</div></div>
            <div className="stat"><div className="k">Highest</div><div className="v">{st.highestTotal}</div></div>
            <div className="stat"><div className="k">Lowest</div><div className="v">{st.lowestTotal}</div></div>
          </div>
        ) : <p className="muted small">Stats appear once you finish a game where a player is named “{user.display_name}”.</p>}
        <div className="stack" style={{ marginTop: 28 }}>
          <Link className="btn soft block" to="/settings"><Icon name="settings" size={18} />Settings</Link>
          <button className="btn danger block" onClick={() => setOut(true)}>Sign out</button>
        </div>
      </main>
      <Confirm open={out} onClose={() => setOut(false)} title="Sign out?" confirm="Sign out" danger
        body={user.is_guest ? 'You are a guest. If you sign out you cannot sign back in to this guest account.' : undefined}
        onConfirm={async () => { await repo.signOut(); setUser(null); nav('/', { replace: true }) }} />
    </Shell>
  )
}

export function Settings() {
  const s = useSettings()
  const row = (title: string, meta: string, control: React.ReactNode) => (
    <div className="row" style={{ cursor: 'default' }}>
      <div className="grow"><div className="title">{title}</div><div className="meta" style={{ whiteSpace: 'normal' }}>{meta}</div></div>
      {control}
    </div>
  )
  return (
    <Shell tabs={false}>
      <AppBar title="Settings" back />
      <main className="page notab">
        <div className="field"><span>Appearance</span>
          <div className="seg">
            {(['light', 'dark', 'system'] as const).map((t) => <button key={t} className={s.theme === t ? 'on' : ''} onClick={() => setSettings({ theme: t })}>{t === 'light' ? 'Paper' : t === 'dark' ? 'Dark notebook' : 'System'}</button>)}
          </div>
        </div>
        <div className="field"><span>Score entry</span>
          <div className="seg">
            <button className={s.entryMode === 'keypad' ? 'on' : ''} onClick={() => setSettings({ entryMode: 'keypad' })}>Big keypad</button>
            <button className={s.entryMode === 'keyboard' ? 'on' : ''} onClick={() => setSettings({ entryMode: 'keyboard' })}>Phone keyboard</button>
          </div>
        </div>
        <div className="list">
          {row('Keep screen awake', 'While a live game is open, the screen will not turn off.', <Switch checked={s.wakeLock} onChange={(v) => setSettings({ wakeLock: v })} label="Keep screen awake" />)}
          {row('Score change alerts', 'Note when someone else changes a score.', <Switch checked={s.scoreAlerts} onChange={(v) => setSettings({ scoreAlerts: v })} label="Score change alerts" />)}
          {row('Read scores aloud', 'After each complete round, the phone says who leads and every total.', <Switch checked={s.voice} onChange={(v) => setSettings({ voice: v })} label="Read scores aloud" />)}
          {row('Vibration', 'A light tap when you press keypad keys.', <Switch checked={s.haptics} onChange={(v) => setSettings({ haptics: v })} label="Vibration" />)}
        </div>
        <p className="small muted" style={{ marginTop: 24 }}>5 Cards Scorekeeper · {isLocal ? 'Local mode (this device)' : 'Cloud sync on'} · v1.0</p>
      </main>
    </Shell>
  )
}
