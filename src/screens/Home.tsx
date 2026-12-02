import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { repo, isLocal } from '../lib/backend'
import type { Game, GroupWithRole } from '../lib/types'
import { useApp } from '../state/app'
import { AppBar, Empty, Icon, LogoMark, Shell, Skeleton } from '../components/ui'
import { fmtShort, plural } from '../lib/util'

export function GameRow({ g, showGroup = true }: { g: Game; showGroup?: boolean }) {
  return (
    <li>
      <Link className="row" to={g.status === 'completed' ? `/game/${g.id}/summary` : `/game/${g.id}`}>
        <div className="grow">
          <div className="title">{g.game_name || 'Untitled game'}</div>
          <div className="meta">
            {showGroup && g.group_name ? `${g.group_name} · ` : ''}{fmtShort(g.game_date)} · {plural(g.player_count, 'player')} · {plural(g.round_count, 'round')}
            {g.status === 'completed' && g.winner_names ? ` · 🏆 ${g.winner_names}` : ''}
          </div>
        </div>
        {g.status === 'active' ? <span className="badge live">Live</span> : <span className="badge done">Final</span>}
        <span className="chev"><Icon name="chev" size={18} /></span>
      </Link>
    </li>
  )
}

export function GroupRow({ g }: { g: GroupWithRole }) {
  return (
    <li>
      <Link className="row" to={`/g/${g.id}`}>
        <span className="avatar" style={{ borderRadius: 12 }}>{g.group_name.slice(0, 2).toUpperCase()}</span>
        <div className="grow">
          <div className="title">{g.group_name}</div>
          <div className="meta">{g.my_role === 'pending' ? 'Waiting for approval' : `${plural(g.member_count, 'member')} · ${g.group_code}`}</div>
        </div>
        {g.active_games > 0 && <span className="badge live">{g.active_games} live</span>}
        <span className="chev"><Icon name="chev" size={18} /></span>
      </Link>
    </li>
  )
}

export function useGroupsAndGames() {
  const [groups, setGroups] = useState<GroupWithRole[] | null>(null)
  const [games, setGames] = useState<Game[] | null>(null)
  const { toast } = useApp()
  const load = useCallback(() => {
    repo.myGroups().then(setGroups).catch((e) => { setGroups([]); toast(e.message, { tone: 'error' }) })
    repo.listGames({ limit: 12 }).then(setGames).catch(() => setGames([]))
  }, [toast])
  useEffect(() => { load(); return repo.subscribeGroups(load) }, [load])
  return { groups, games, reload: load }
}

export function Home() {
  const { user, online } = useApp()
  const { groups, games } = useGroupsAndGames()
  const active = games?.filter((g) => g.status === 'active') ?? []
  const recent = games?.filter((g) => g.status === 'completed').slice(0, 5) ?? []
  const hour = new Date().getHours()

  return (
    <Shell>
      <AppBar title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><LogoMark size={30} /><span className="hand" style={{ fontSize: 30 }}>5 Cards</span></span>} />
      <main className="page">
        {!online && <div className="banner offline" style={{ marginBottom: 12 }}>You're offline. Scores you enter are saved and will sync when you reconnect.</div>}
        <p className="hand" style={{ fontSize: 26, margin: '4px 0 16px' }}>Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, {user?.display_name}.</p>
        <div className="grid2">
          <Link className="action-tile primary" to="/new-game"><Icon name="plus" size={26} /><div><strong>Create new game</strong><br /><small>Add players & start</small></div></Link>
          <Link className="action-tile" to="/join"><Icon name="link" size={26} /><div><strong>Join a group</strong><br /><small>With a Group ID</small></div></Link>
        </div>

        {active.length > 0 && <>
          <div className="section-title"><h2>Playing now</h2></div>
          <ul className="list">{active.map((g) => <GameRow key={g.id} g={g} />)}</ul>
        </>}

        <div className="section-title"><h2>My groups</h2><Link to="/groups/new">+ New group</Link></div>
        {groups === null ? <Skeleton /> : groups.length === 0
          ? <Empty title="No groups yet">Create a group for your regular table — Weekend Friends, Office Team, Family…</Empty>
          : <ul className="list">{groups.slice(0, 4).map((g) => <GroupRow key={g.id} g={g} />)}</ul>}
        {groups && groups.length > 4 && <Link className="btn ghost block" to="/groups">See all {groups.length} groups</Link>}

        <div className="section-title"><h2>Recent games</h2><Link to="/history">History</Link></div>
        {games === null ? <Skeleton /> : recent.length === 0
          ? <Empty title="Nothing finished yet">Finished games and their winners show up here.</Empty>
          : <ul className="list">{recent.map((g) => <GameRow key={g.id} g={g} />)}</ul>}

        {isLocal && <p className="small muted" style={{ marginTop: 24 }}>Local mode · open this app in another tab and sign in as a friend to watch scores update live.</p>}
      </main>
    </Shell>
  )
}

export function Groups() {
  const { groups } = useGroupsAndGames()
  return (
    <Shell>
      <AppBar title="Groups" actions={<Link className="icon-btn" to="/groups/new" aria-label="New group"><Icon name="plus" /></Link>} />
      <main className="page">
        <div className="grid2" style={{ marginBottom: 8 }}>
          <Link className="btn primary" to="/groups/new">New group</Link>
          <Link className="btn" to="/join">Join with ID</Link>
        </div>
        <div className="section-title"><h2>My groups</h2></div>
        {groups === null ? <Skeleton /> : groups.length === 0
          ? <Empty title="No groups yet">Groups keep your players, live games and history together.</Empty>
          : <ul className="list">{groups.map((g) => <GroupRow key={g.id} g={g} />)}</ul>}
      </main>
    </Shell>
  )
}
