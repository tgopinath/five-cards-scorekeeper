import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { repo } from '../lib/backend'
import type { Game, Group, GroupMember, Role } from '../lib/types'
import { canManage, canScore, canView } from '../lib/types'
import { useApp } from '../state/app'
import { AppBar, Avatar, BottomSheet, Confirm, Empty, Icon, MenuButton, Shell, Skeleton, Switch, roleLabel } from '../components/ui'
import { inviteLink, isValidCode, normalizeCode, plural } from '../lib/util'
import { playerStats } from '../lib/scoring'
import { GameRow } from './Home'

export function CreateGroup() {
  const nav = useNavigate()
  const { toast } = useApp()
  const [name, setName] = useState('')
  const [approval, setApproval] = useState(false)
  const [role, setRole] = useState<'scorekeeper' | 'viewer'>('scorekeeper')
  const [busy, setBusy] = useState(false)
  const ideas = ['Weekend Friends', 'Office Team', 'Family Games', 'Sunday Gang']
  const create = async () => {
    if (!name.trim()) return
    setBusy(true)
    try {
      const g = await repo.createGroup(name, { requires_approval: approval, default_role: role })
      toast(`Group created · ${g.group_code}`, { tone: 'success' })
      nav(`/g/${g.id}?invite=1`, { replace: true })
    } catch (e) { toast((e as Error).message, { tone: 'error' }); setBusy(false) }
  }
  return (
    <Shell tabs={false}>
      <AppBar title="New group" back />
      <main className="page notab">
        <label className="field"><span>Group name</span>
          <input className="input" autoFocus placeholder="Weekend Friends" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
        </label>
        <div className="chips">{ideas.map((i) => <button key={i} className="chip" onClick={() => setName(i)}>{i}</button>)}</div>
        <div className="section-title"><h2>Who can do what</h2></div>
        <div className="row" style={{ cursor: 'default' }}>
          <div className="grow"><div className="title">Approve new members</div><div className="meta" style={{ whiteSpace: 'normal' }}>People with the Group ID must wait for you to let them in.</div></div>
          <Switch checked={approval} onChange={setApproval} label="Approve new members" />
        </div>
        <div style={{ padding: '14px 0' }}>
          <div className="title" style={{ fontWeight: 650, marginBottom: 8 }}>New members can</div>
          <div className="seg">
            <button className={role === 'scorekeeper' ? 'on' : ''} onClick={() => setRole('scorekeeper')}>Enter scores</button>
            <button className={role === 'viewer' ? 'on' : ''} onClick={() => setRole('viewer')}>Only view</button>
          </div>
        </div>
        <button className="btn primary block" style={{ marginTop: 16 }} disabled={!name.trim() || busy} onClick={create}>{busy ? 'Creating…' : 'Create group'}</button>
      </main>
    </Shell>
  )
}

export function JoinGroup() {
  const { code: urlCode } = useParams()
  const { user, toast } = useApp()
  const nav = useNavigate()
  const [code, setCode] = useState(urlCode ? normalizeCode(urlCode) : '')
  const [name, setName] = useState(user?.display_name ?? '')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(false)
  const norm = normalizeCode(code)
  const valid = isValidCode(norm)
  const join = async () => {
    if (!valid) return
    setBusy(true)
    try {
      const r = await repo.joinGroup(norm, name)
      if (r.role === 'pending') setPending(true)
      else { toast('You joined the group', { tone: 'success' }); nav(`/g/${r.group_id}`, { replace: true }) }
    } catch (e) { toast((e as Error).message, { tone: 'error' }) } finally { setBusy(false) }
  }

  if (pending) return (
    <Shell tabs={false}><AppBar title="Request sent" back="/home" />
      <main className="page notab">
        <Empty title="Waiting for approval">The group admin needs to let you in. You'll see the group's games as soon as they do.</Empty>
        <Link className="btn primary block" to="/home">Back to home</Link>
      </main>
    </Shell>
  )
  return (
    <Shell tabs={false}>
      <AppBar title="Join a group" back />
      <main className="page notab" style={{ maxWidth: 440 }}>
        <p className="hand" style={{ fontSize: 24, marginTop: 0 }}>Ask the group owner for the Group ID, or open their invite link.</p>
        <label className="field"><span>Group ID</span>
          <input className="input code" placeholder="5C-AB1234" autoCapitalize="characters" autoComplete="off" value={code} maxLength={12}
            onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && join()} />
          {code && !valid && <div className="hint">Format: 5C- then 2 letters and 4 numbers</div>}
        </label>
        <label className="field"><span>Your name in this group</span>
          <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn primary block" disabled={!valid || busy || !name.trim()} onClick={join}>{busy ? 'Joining…' : 'Join group'}</button>
      </main>
    </Shell>
  )
}

function useGroup(id: string | undefined) {
  const [data, setData] = useState<{ group: Group; my_role: Role } | null | undefined>(undefined)
  const load = useCallback(() => { if (id) repo.getGroup(id).then(setData).catch(() => setData(null)) }, [id])
  useEffect(() => { load(); return repo.subscribeGroups(load) }, [load])
  return { data, reload: load }
}

export function InviteSheet({ group, open, onClose }: { group: Group; open: boolean; onClose: () => void }) {
  const { toast } = useApp()
  const [qr, setQr] = useState('')
  const link = inviteLink(group.group_code)
  useEffect(() => { if (open) QRCode.toDataURL(link, { margin: 1, width: 220, color: { dark: '#30343B', light: '#FFFFFF' } }).then(setQr) }, [open, link])
  const msg = `Join "${group.group_name}" on 5 Cards to see our scores live.\nGroup ID: ${group.group_code}\n${link}`
  const copy = async (t: string, what: string) => { try { await navigator.clipboard.writeText(t); toast(`${what} copied`, { tone: 'success' }) } catch { toast('Copy failed', { tone: 'error' }) } }
  return (
    <BottomSheet open={open} onClose={onClose} label="Invite to group">
      <h3>Invite to {group.group_name}</h3>
      {qr && <div className="qr"><img src={qr} width={200} height={200} alt={`QR code to join ${group.group_name}`} /></div>}
      <div className="code-big" style={{ margin: '14px 0 4px' }}>{group.group_code}</div>
      <p className="hint" style={{ textAlign: 'center', marginTop: 0 }}>{group.requires_approval ? 'New members need your approval.' : 'Anyone with this ID can join.'}</p>
      <div className="share-grid">
        <button className="btn soft" onClick={() => copy(group.group_code, 'Group ID')}><Icon name="copy" size={18} />Copy ID</button>
        <button className="btn soft" onClick={() => copy(link, 'Invite link')}><Icon name="link" size={18} />Copy link</button>
        <a className="btn soft" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#25D366" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.3-.5 0-1 .2-3.2-.7-2.7-1.1-4.4-3.9-4.5-4-.1-.2-1.1-1.5-1.1-2.8 0-1.3.7-2 1-2.3.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.1.1.3 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 2 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.6-.1 1.2z"/></svg>
          WhatsApp
        </a>
        <button className="btn soft" onClick={async () => {
          if (navigator.share) { try { await navigator.share({ title: `Join ${group.group_name}`, text: msg }) } catch { /* cancelled */ } } else copy(msg, 'Invite')
        }}><Icon name="share" size={18} />More…</button>
      </div>
    </BottomSheet>
  )
}

export function GroupDashboard() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data } = useGroup(id)
  const [tab, setTab] = useState<'games' | 'board'>('games')
  const [games, setGames] = useState<Game[] | null>(null)
  const [invite, setInvite] = useState(() => new URLSearchParams(location.search).has('invite'))
  const [pendingCount, setPendingCount] = useState(0)
  const role = data?.my_role

  const load = useCallback(() => {
    if (!id || !canView(role)) return
    repo.listGames({ groupId: id, limit: 200 }).then(setGames).catch(() => setGames([]))
    if (canManage(role)) repo.members(id).then((m) => setPendingCount(m.filter((x) => x.role === 'pending').length)).catch(() => {})
  }, [id, role])
  useEffect(() => { load(); return repo.subscribeGroups(load) }, [load])

  if (data === undefined) return <Shell><AppBar title="" back /><main className="page"><Skeleton rows={5} /></main></Shell>
  if (data === null) return <Shell><AppBar title="Group" back /><main className="page"><Empty title="Group not found">You may have been removed, or the group was deleted.</Empty></main></Shell>
  const { group } = data
  if (role === 'pending') return (
    <Shell><AppBar title="Waiting for approval" back /><main className="page"><Empty title="Almost there">An admin of this group needs to approve you before you can see its scores.</Empty></main></Shell>
  )
  const active = games?.filter((g) => g.status === 'active') ?? []
  const done = games?.filter((g) => g.status === 'completed') ?? []
  const stats = playerStats(done)

  return (
    <Shell>
      <AppBar title={group.group_name} sub={`${group.group_code} · ${roleLabel[role!]}`} back="/groups" actions={<>
        <button className="icon-btn" aria-label="Invite" onClick={() => setInvite(true)}><Icon name="qr" /></button>
        <MenuButton items={[
          { label: pendingCount ? `Members (${pendingCount} waiting)` : 'Members', icon: 'groups', onClick: () => nav(`/g/${group.id}/members`) },
          { label: 'Group settings', icon: 'settings', onClick: () => nav(`/g/${group.id}/settings`), hidden: !canManage(role) },
          { label: 'Game history', icon: 'history', onClick: () => nav(`/history?group=${group.id}`) },
        ]} />
      </>} />
      <main className="page">
        {pendingCount > 0 && <Link to={`/g/${group.id}/members`} className="banner" style={{ display: 'block', marginBottom: 12, textDecoration: 'none' }}>{pendingCount} {pendingCount === 1 ? 'person is' : 'people are'} waiting to join — review →</Link>}
        {canScore(role) && <Link className="btn primary block" to={`/new-game?group=${group.id}`}><Icon name="plus" size={20} />New game in this group</Link>}
        <div className="seg" style={{ marginTop: 16 }}>
          <button className={tab === 'games' ? 'on' : ''} onClick={() => setTab('games')}>Games</button>
          <button className={tab === 'board' ? 'on' : ''} onClick={() => setTab('board')}>Leaderboard</button>
        </div>
        {tab === 'games' ? <>
          <div className="section-title"><h2>Live now</h2></div>
          {games === null ? <Skeleton /> : active.length === 0 ? <p className="muted small">No game in progress.</p> : <ul className="list">{active.map((g) => <GameRow key={g.id} g={g} showGroup={false} />)}</ul>}
          <div className="section-title"><h2>Completed</h2></div>
          {games === null ? <Skeleton /> : done.length === 0 ? <Empty title="No finished games yet" /> : <ul className="list">{done.map((g) => <GameRow key={g.id} g={g} showGroup={false} />)}</ul>}
        </> : <>
          <div className="stat-grid" style={{ marginTop: 16 }}>
            <div className="stat"><div className="k">Games played</div><div className="v">{done.length}</div></div>
            <div className="stat"><div className="k">Players</div><div className="v">{stats.length}</div></div>
            <div className="stat"><div className="k">Top winner</div><div className="v" style={{ fontSize: 18 }}>{stats[0]?.wins ? stats[0].name : '—'}</div></div>
          </div>
          {stats.length === 0 ? <Empty title="Finish a game to start the leaderboard" /> : (
            <div style={{ overflowX: 'auto', marginTop: 12 }}>
              <table className="lb">
                <thead><tr><th>Player</th><th>Played</th><th>Wins</th><th>Win %</th><th>Avg</th><th>Best</th></tr></thead>
                <tbody>{stats.map((s, i) => (
                  <tr key={s.name}><td className="nm">{i < 3 && s.wins ? ['🥇', '🥈', '🥉'][i] + ' ' : ''}{s.name}</td><td>{s.played}</td><td><strong>{s.wins}</strong></td><td>{s.winPct}%</td><td>{s.avgTotal}</td><td>{s.bestTotal ?? '—'}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>}
      </main>
      <InviteSheet group={group} open={invite} onClose={() => setInvite(false)} />
    </Shell>
  )
}

export function GroupMembers() {
  const { id } = useParams()
  const { user, toast } = useApp()
  const nav = useNavigate()
  const { data } = useGroup(id)
  const [members, setMembers] = useState<GroupMember[] | null>(null)
  const [edit, setEdit] = useState<GroupMember | null>(null)
  const [confirm, setConfirm] = useState<GroupMember | null>(null)
  const load = useCallback(() => { if (id) repo.members(id).then(setMembers).catch(() => setMembers([])) }, [id])
  useEffect(() => { load(); return repo.subscribeGroups(load) }, [load])
  const role = data?.my_role
  const run = async (f: () => Promise<void>, ok: string) => { try { await f(); toast(ok, { tone: 'success' }); load() } catch (e) { toast((e as Error).message, { tone: 'error' }) } }
  const pending = members?.filter((m) => m.role === 'pending') ?? []
  const approved = members?.filter((m) => m.role !== 'pending') ?? []
  const me = members?.find((m) => m.user_id === user?.id)

  return (
    <Shell tabs={false}>
      <AppBar title="Members" sub={data?.group.group_name} back />
      <main className="page notab">
        {pending.length > 0 && canManage(role) && <>
          <div className="section-title"><h2>Waiting to join</h2></div>
          <ul className="list">{pending.map((m) => (
            <li key={m.id} className="row" style={{ cursor: 'default' }}>
              <Avatar name={m.display_name} />
              <div className="grow"><div className="title">{m.display_name}</div><div className="meta">Requested to join</div></div>
              <button className="btn sm ghost" onClick={() => run(() => repo.removeMember(m.id), 'Request declined')}>Decline</button>
              <button className="btn sm primary" onClick={() => run(() => repo.setMemberRole(m.id, data!.group.default_role), `${m.display_name} approved`)}>Approve</button>
            </li>
          ))}</ul>
        </>}
        <div className="section-title"><h2>{plural(approved.length, 'member')}</h2></div>
        {members === null ? <Skeleton /> : <ul className="list">{approved.map((m) => (
          <li key={m.id}>
            <button className="row" disabled={!canManage(role) || m.role === 'owner' || m.user_id === user?.id} onClick={() => setEdit(m)} style={{ cursor: canManage(role) && m.role !== 'owner' ? 'pointer' : 'default' }}>
              <Avatar name={m.display_name} />
              <div className="grow"><div className="title">{m.display_name}{m.user_id === user?.id ? ' (you)' : ''}</div><div className="meta">{roleLabel[m.role]}</div></div>
              {canManage(role) && m.role !== 'owner' && m.user_id !== user?.id && <span className="chev"><Icon name="chev" size={18} /></span>}
            </button>
          </li>
        ))}</ul>}
        <div className="banner" style={{ marginTop: 20 }}>
          <strong>Owner & Admin</strong> manage members and games · <strong>Scorekeeper</strong> enters and edits scores · <strong>Viewer</strong> watches scores live.
        </div>
        {me && me.role !== 'owner' && <button className="btn danger block" style={{ marginTop: 20 }} onClick={() => setConfirm(me)}>Leave group</button>}
      </main>
      <BottomSheet open={!!edit} onClose={() => setEdit(null)} label="Member role">
        {edit && <>
          <h3>{edit.display_name}</h3>
          <div className="stack">
            {(['admin', 'scorekeeper', 'viewer'] as const).map((r) => (
              <button key={r} className={`btn block ${edit.role === r ? 'primary' : 'soft'}`} disabled={r === 'admin' && role !== 'owner'}
                onClick={() => { run(() => repo.setMemberRole(edit.id, r), `${edit.display_name} is now ${roleLabel[r]}`); setEdit(null) }}>
                {roleLabel[r]}{edit.role === r ? ' ✓' : ''}
              </button>
            ))}
            {role !== 'owner' && <p className="hint" style={{ margin: 0 }}>Only the owner can make admins.</p>}
            <button className="btn danger block" onClick={() => { setConfirm(edit); setEdit(null) }}>Remove from group</button>
          </div>
        </>}
      </BottomSheet>
      <Confirm open={!!confirm} onClose={() => setConfirm(null)} danger
        title={confirm?.user_id === user?.id ? 'Leave this group?' : `Remove ${confirm?.display_name}?`}
        body={confirm?.user_id === user?.id ? 'You will lose access to its games until someone invites you again.' : 'They will lose access to this group’s games.'}
        confirm={confirm?.user_id === user?.id ? 'Leave group' : 'Remove'}
        onConfirm={() => confirm && run(async () => { await repo.removeMember(confirm.id); if (confirm.user_id === user?.id) nav('/groups', { replace: true }) }, confirm.user_id === user?.id ? 'You left the group' : 'Member removed')} />
    </Shell>
  )
}

export function GroupSettings() {
  const { id } = useParams()
  const nav = useNavigate()
  const { toast } = useApp()
  const { data } = useGroup(id)
  const [name, setName] = useState('')
  const [del, setDel] = useState(false)
  useEffect(() => { if (data) setName(data.group.group_name) }, [data])
  if (!data) return <Shell tabs={false}><AppBar title="Group settings" back /><main className="page notab"><Skeleton /></main></Shell>
  const { group, my_role } = data
  if (!canManage(my_role)) return <Shell tabs={false}><AppBar title="Group settings" back /><main className="page notab"><Empty title="Admins only">Only the owner and admins can change these settings.</Empty></main></Shell>
  const save = async (patch: Parameters<typeof repo.updateGroup>[1], msg = 'Saved') => { try { await repo.updateGroup(group.id, patch); toast(msg, { tone: 'success' }) } catch (e) { toast((e as Error).message, { tone: 'error' }) } }
  return (
    <Shell tabs={false}>
      <AppBar title="Group settings" sub={group.group_name} back />
      <main className="page notab">
        <label className="field"><span>Group name</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            <button className="btn" disabled={!name.trim() || name === group.group_name} onClick={() => save({ group_name: name.trim() }, 'Name updated')}>Save</button>
          </div>
        </label>
        <div className="field"><span>Group ID</span><div className="code-big" style={{ textAlign: 'left', fontSize: 24 }}>{group.group_code}</div></div>
        <div className="section-title"><h2>Access</h2></div>
        <div className="row" style={{ cursor: 'default' }}>
          <div className="grow"><div className="title">Approve new members</div><div className="meta" style={{ whiteSpace: 'normal' }}>When on, the Group ID alone does not reveal any scores.</div></div>
          <Switch checked={group.requires_approval} onChange={(v) => save({ requires_approval: v })} label="Approve new members" />
        </div>
        <div style={{ padding: '14px 0' }}>
          <div style={{ fontWeight: 650, marginBottom: 8 }}>New members can</div>
          <div className="seg">
            <button className={group.default_role === 'scorekeeper' ? 'on' : ''} onClick={() => save({ default_role: 'scorekeeper' })}>View & enter scores</button>
            <button className={group.default_role === 'viewer' ? 'on' : ''} onClick={() => save({ default_role: 'viewer' })}>Only view</button>
          </div>
          <p className="hint">Change individual people from <Link to={`/g/${group.id}/members`}>Members</Link>.</p>
        </div>
        {my_role === 'owner' && <>
          <div className="section-title"><h2>Danger zone</h2></div>
          <button className="btn danger block" onClick={() => setDel(true)}><Icon name="trash" size={18} />Delete group</button>
        </>}
      </main>
      <Confirm open={del} onClose={() => setDel(false)} danger title={`Delete ${group.group_name}?`} confirm="Delete forever"
        body="All games, scores and history in this group are permanently deleted for every member. This cannot be undone."
        onConfirm={async () => { try { await repo.deleteGroup(group.id); toast('Group deleted'); nav('/groups', { replace: true }) } catch (e) { toast((e as Error).message, { tone: 'error' }) } }} />
    </Shell>
  )
}
