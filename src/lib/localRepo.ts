/**
 * Local mode: the whole backend runs in the browser (localStorage) and every open tab/window
 * of the app stays in sync live through BroadcastChannel. It enforces the same role rules as the
 * Firestore security rules, so the app behaves the same once Firebase is connected.
 * Each tab can be a different user (session is per tab), which makes multi-user testing easy.
 */
import type { Repo, GameChange } from './repo'
import { RepoError } from './repo'
import type {
  AuditEntry, FinalResult, Game, GameFilter, GameSnapshot, Group, GroupEvent, GroupMember, GroupWithRole,
  NewGameInput, Profile, Role, Round, Score, SetScoreInput, EventKind,
} from './types'
import { canManage, canScore, canView } from './types'
import { makeGroupCode, normalizeCode, nowIso, uid } from './util'

interface DB {
  profiles: Profile[]
  groups: Group[]
  members: GroupMember[]
  games: Game[]
  players: import('./types').GamePlayer[]
  rounds: Round[]
  scores: Score[]
  audit: (Omit<AuditEntry, 'round_number' | 'player_name' | 'changed_by_name'>)[]
  events: GroupEvent[]
}

const KEY = '5c-local-db-v1'
const UKEY = '5c-local-uid'
const VKEY = '5c-local-ver'
const empty = (): DB => ({ profiles: [], groups: [], members: [], games: [], players: [], rounds: [], scores: [], audit: [], events: [] })

type Msg = { t: 'game'; gameId: string; score?: Score } | { t: 'event'; e: GroupEvent } | { t: 'groups' } | { t: 'auth' }

export class LocalRepo implements Repo {
  mode = 'local' as const
  private bc: BroadcastChannel | null = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('5c-local') : null
  private bus = new EventTarget()
  private storage: Storage
  private session: Storage

  constructor(storage?: Storage, session?: Storage) {
    this.storage = storage ?? localStorage
    this.session = session ?? sessionStorage
    this.bc?.addEventListener('message', (ev) => {
      if (ev.data?.t === 'auth') return // auth is per tab
      this.bus.dispatchEvent(new CustomEvent('msg', { detail: ev.data }))
    })
    if (typeof window !== 'undefined') window.addEventListener('pagehide', () => this.flush())
    // storage event fallback (other tabs) for browsers without BroadcastChannel
    if (!this.bc && typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY) this.bus.dispatchEvent(new CustomEvent('msg', { detail: { t: 'groups' } })) })
  }

  // ───────── storage ─────────
  // Parsed copy is reused until another tab bumps the version stamp; writes go straight to storage.
  private cache: DB | null = null
  private cacheVer: string | null = null
  private outgoing: Msg[] = []
  private timer: ReturnType<typeof setTimeout> | null = null
  private load(): DB {
    const ver = this.storage.getItem(VKEY)
    if (this.cache && ver === this.cacheVer) return this.cache
    try { this.cache = { ...empty(), ...JSON.parse(this.storage.getItem(KEY) || '{}') } } catch { this.cache = empty() }
    this.cacheVer = ver
    return this.cache!
  }
  private save(db: DB) {
    this.storage.setItem(KEY, JSON.stringify(db))
    const ver = uid()
    this.storage.setItem(VKEY, ver)
    this.cache = db
    this.cacheVer = ver
  }
  /** Tell other tabs what changed, collapsing bursts into one refresh. */
  flush() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null }
    const out = this.outgoing.splice(0)
    // collapse bursts: one refresh per game instead of hundreds of messages
    const seen = new Set<string>()
    for (const m of out.reverse()) {
      const k = m.t === 'game' ? `g:${m.gameId}:${out.length > 20 ? '' : m.score?.id ?? ''}` : m.t === 'event' ? `e:${m.e.id}` : m.t
      if (seen.has(k)) continue
      seen.add(k)
      const msg = m.t === 'game' && out.length > 20 ? { t: 'game' as const, gameId: m.gameId } : m
      try { this.bc?.postMessage(msg) } catch { /* ignore */ }
    }
  }
  private emit(m: Msg) {
    this.bus.dispatchEvent(new CustomEvent('msg', { detail: m }))
    this.outgoing.push(m)
    this.timer ??= setTimeout(() => this.flush(), 40)
  }
  private tx<T>(fn: (db: DB) => T): T {
    const db = this.load()
    try {
      const r = fn(db)
      this.save(db)
      return r
    } catch (e) {
      this.cache = null // drop any half-applied change
      throw e
    }
  }
  private uidNow(): string | null {
    return this.session.getItem(UKEY) || this.storage.getItem(UKEY)
  }
  private me(db: DB): Profile {
    const id = this.uidNow()
    const p = id && db.profiles.find((x) => x.id === id)
    if (!p) throw new RepoError('Please sign in first', 'forbidden')
    return p
  }
  private roleIn(db: DB, groupId: string, userId: string): Role | null {
    return db.members.find((m) => m.group_id === groupId && m.user_id === userId)?.role ?? null
  }
  private gameOf(db: DB, gameId: string) {
    const g = db.games.find((x) => x.id === gameId)
    if (!g) throw new RepoError('Game not found', 'notfound')
    return g
  }
  private assert(ok: boolean, msg = 'You do not have permission for this') {
    if (!ok) throw new RepoError(msg, 'forbidden')
  }
  private event(db: DB, group_id: string, kind: EventKind, text: string, game_id: string | null = null) {
    const e: GroupEvent = { id: uid(), group_id, kind, text, game_id, created_at: nowIso() }
    db.events.push(e)
    if (db.events.length > 500) db.events.splice(0, db.events.length - 500)
    queueMicrotask(() => this.emit({ t: 'event', e }))
  }
  private touch(g: Game) { g.updated_at = nowIso() }

  // ───────── auth ─────────
  async currentUser() {
    const id = this.uidNow()
    return id ? this.load().profiles.find((p) => p.id === id) ?? null : null
  }
  onAuthChange(cb: (p: Profile | null) => void) {
    const h = (e: Event) => { if ((e as CustomEvent).detail?.t === 'auth') this.currentUser().then(cb) }
    this.bus.addEventListener('msg', h)
    return () => this.bus.removeEventListener('msg', h)
  }
  private setUser(id: string | null) {
    if (id) { this.session.setItem(UKEY, id); this.storage.setItem(UKEY, id) } else { this.session.removeItem(UKEY); this.storage.removeItem(UKEY) }
    this.bus.dispatchEvent(new CustomEvent('msg', { detail: { t: 'auth' } }))
  }
  async signInGuest(name: string) {
    const p: Profile = { id: uid(), display_name: name.trim().slice(0, 40) || 'Guest', is_guest: true, created_at: nowIso(), email: null }
    this.tx((db) => db.profiles.push(p))
    this.setUser(p.id)
    return p
  }
  async signInEmail(email: string, name?: string) {
    const e = email.trim().toLowerCase()
    const p = this.tx((db) => {
      let p = db.profiles.find((x) => x.email === e)
      if (!p) { p = { id: uid(), display_name: (name || e.split('@')[0]).slice(0, 40), email: e, is_guest: false, created_at: nowIso() }; db.profiles.push(p) }
      return p
    })
    this.setUser(p.id)
    return p
  }
  async signInOAuth() {
    throw new RepoError('Google and Apple sign-in need Firebase. Use email or guest in local mode.', 'invalid')
  }
  async signOut() { this.setUser(null) }
  async updateProfile(patch: { display_name?: string }) {
    const p = this.tx((db) => {
      const me = this.me(db)
      if (patch.display_name?.trim()) {
        me.display_name = patch.display_name.trim().slice(0, 40)
        db.members.filter((m) => m.user_id === me.id).forEach((m) => (m.display_name = me.display_name))
      }
      return { ...me }
    })
    this.emit({ t: 'groups' })
    return p
  }

  // ───────── groups ─────────
  async myGroups(): Promise<GroupWithRole[]> {
    const db = this.load()
    const me = this.me(db)
    return db.members
      .filter((m) => m.user_id === me.id)
      .map((m) => {
        const g = db.groups.find((x) => x.id === m.group_id)!
        return {
          ...g,
          my_role: m.role,
          member_count: db.members.filter((x) => x.group_id === g.id && x.role !== 'pending').length,
          active_games: canView(m.role) ? db.games.filter((x) => x.group_id === g.id && x.status === 'active').length : 0,
        }
      })
      .filter((g) => g.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
  async getGroup(id: string) {
    const db = this.load()
    const me = this.me(db)
    const g = db.groups.find((x) => x.id === id)
    const role = this.roleIn(db, id, me.id)
    if (!g || !role) return null
    return { group: g, my_role: role }
  }
  async createGroup(name: string, opts: { requires_approval?: boolean; default_role?: 'viewer' | 'scorekeeper' } = {}) {
    const g = this.tx((db) => {
      const me = this.me(db)
      let code = makeGroupCode()
      while (db.groups.some((x) => x.group_code === code)) code = makeGroupCode()
      const g: Group = { id: uid(), group_code: code, group_name: name.trim().slice(0, 60) || 'My Group', owner_id: me.id, requires_approval: !!opts.requires_approval, default_role: opts.default_role ?? 'scorekeeper', created_at: nowIso() }
      db.groups.push(g)
      db.members.push({ id: uid(), group_id: g.id, user_id: me.id, display_name: me.display_name, role: 'owner', joined_at: nowIso() })
      return g
    })
    this.emit({ t: 'groups' })
    return g
  }
  async updateGroup(id: string, patch: Partial<Pick<Group, 'group_name' | 'requires_approval' | 'default_role'>>) {
    this.tx((db) => {
      const me = this.me(db)
      this.assert(canManage(this.roleIn(db, id, me.id)))
      const g = db.groups.find((x) => x.id === id)!
      Object.assign(g, patch)
    })
    this.emit({ t: 'groups' })
  }
  async deleteGroup(id: string) {
    this.tx((db) => {
      const me = this.me(db)
      this.assert(this.roleIn(db, id, me.id) === 'owner', 'Only the owner can delete a group')
      const gameIds = new Set(db.games.filter((g) => g.group_id === id).map((g) => g.id))
      db.groups = db.groups.filter((g) => g.id !== id)
      db.members = db.members.filter((m) => m.group_id !== id)
      db.games = db.games.filter((g) => !gameIds.has(g.id))
      db.players = db.players.filter((p) => !gameIds.has(p.game_id))
      db.rounds = db.rounds.filter((r) => !gameIds.has(r.game_id))
      db.scores = db.scores.filter((s) => !gameIds.has(s.game_id))
      db.audit = db.audit.filter((a) => !gameIds.has(a.game_id))
      db.events = db.events.filter((e) => e.group_id !== id)
    })
    this.emit({ t: 'groups' })
  }
  async joinGroup(code: string, displayName: string) {
    const r = this.tx((db) => {
      const me = this.me(db)
      const g = db.groups.find((x) => x.group_code === normalizeCode(code))
      if (!g) throw new RepoError('No group found with that ID. Check the code and try again.', 'notfound')
      const existing = this.roleIn(db, g.id, me.id)
      if (existing) return { group_id: g.id, role: existing }
      const role: Role = g.requires_approval ? 'pending' : g.default_role
      const name = displayName.trim().slice(0, 40) || me.display_name
      db.members.push({ id: uid(), group_id: g.id, user_id: me.id, display_name: name, role, joined_at: nowIso() })
      if (role !== 'pending') this.event(db, g.id, 'member_joined', `${name} joined the group`)
      return { group_id: g.id, role }
    })
    this.emit({ t: 'groups' })
    return r
  }
  async members(groupId: string) {
    const db = this.load()
    const me = this.me(db)
    this.assert(canView(this.roleIn(db, groupId, me.id)))
    const order: Record<Role, number> = { owner: 0, admin: 1, scorekeeper: 2, viewer: 3, pending: 4 }
    return db.members.filter((m) => m.group_id === groupId).sort((a, b) => order[a.role] - order[b.role] || a.display_name.localeCompare(b.display_name))
  }
  async setMemberRole(memberId: string, role: Exclude<Role, 'owner' | 'pending'>) {
    this.tx((db) => {
      const me = this.me(db)
      const m = db.members.find((x) => x.id === memberId)
      if (!m) throw new RepoError('Member not found', 'notfound')
      const my = this.roleIn(db, m.group_id, me.id)
      this.assert(canManage(my))
      this.assert(m.role !== 'owner', 'The owner role cannot be changed')
      this.assert(role !== 'admin' || my === 'owner', 'Only the owner can assign admins')
      const wasPending = m.role === 'pending'
      m.role = role
      if (wasPending) this.event(db, m.group_id, 'member_joined', `${m.display_name} joined the group`)
    })
    this.emit({ t: 'groups' })
  }
  async removeMember(memberId: string) {
    this.tx((db) => {
      const me = this.me(db)
      const m = db.members.find((x) => x.id === memberId)
      if (!m) return
      this.assert(m.role !== 'owner', 'The owner cannot be removed')
      this.assert(m.user_id === me.id || canManage(this.roleIn(db, m.group_id, me.id)))
      db.members = db.members.filter((x) => x.id !== memberId)
    })
    this.emit({ t: 'groups' })
  }

  // ───────── games ─────────
  private decorate(db: DB, g: Game): Game {
    return { ...g, group_name: db.groups.find((x) => x.id === g.group_id)?.group_name }
  }
  async listGames(f: GameFilter) {
    const db = this.load()
    const me = this.me(db)
    const visible = new Set(db.members.filter((m) => m.user_id === me.id && canView(m.role)).map((m) => m.group_id))
    const q = f.search?.trim().toLowerCase()
    let list = db.games.filter((g) => visible.has(g.group_id))
    if (f.groupId) list = list.filter((g) => g.group_id === f.groupId)
    if (f.status) list = list.filter((g) => g.status === f.status)
    if (f.from) list = list.filter((g) => g.game_date >= f.from!)
    if (f.to) list = list.filter((g) => g.game_date <= f.to!)
    const decorated = list.map((g) => this.decorate(db, g))
    const filtered = q
      ? decorated.filter((g) => g.game_name.toLowerCase().includes(q) || (g.group_name ?? '').toLowerCase().includes(q) || (g.player_names ?? []).some((n) => n.toLowerCase().includes(q)))
      : decorated
    filtered.sort((a, b) => b.started_at.localeCompare(a.started_at))
    const off = f.offset ?? 0
    return filtered.slice(off, off + (f.limit ?? 20))
  }
  async createGame(input: NewGameInput) {
    const names = input.players.map((n) => n.trim()).filter(Boolean)
    if (!names.length) throw new RepoError('Add at least one player')
    const g = this.tx((db) => {
      const me = this.me(db)
      this.assert(canScore(this.roleIn(db, input.group_id, me.id)), 'Only scorekeepers and admins can start games')
      const dup = db.games.find((x) => x.id === input.id)
      if (dup) return dup
      const g: Game = {
        id: input.id, group_id: input.group_id, game_name: input.game_name.trim().slice(0, 60), created_by: me.id, scoring_rule: input.scoring_rule,
        status: 'active', game_date: input.game_date, started_at: nowIso(), completed_at: null, updated_at: nowIso(),
        player_count: names.length, round_count: 0, winner_names: null, final_results: null, player_names: names,
        ...(input.end_rule ? { end_rule: input.end_rule } : {}),
      }
      db.games.push(g)
      names.forEach((n, i) => db.players.push({ id: uid(), game_id: g.id, player_name: n.slice(0, 40), user_id: null, player_order: i + 1 }))
      this.event(db, g.group_id, 'game_started', `${g.game_name || 'A game'} started`, g.id)
      return g
    })
    this.emit({ t: 'groups' })
    return g
  }
  async getSnapshot(gameId: string): Promise<GameSnapshot | null> {
    const db = this.load()
    const me = this.me(db)
    const g = db.games.find((x) => x.id === gameId)
    if (!g) return null
    const role = this.roleIn(db, g.group_id, me.id)
    if (!canView(role)) throw new RepoError('You are not a member of this group yet', 'forbidden')
    const names = new Map(db.profiles.map((p) => [p.id, p.display_name]))
    return {
      game: this.decorate(db, g),
      group: db.groups.find((x) => x.id === g.group_id)!,
      my_role: role!,
      players: db.players.filter((p) => p.game_id === gameId).sort((a, b) => a.player_order - b.player_order),
      rounds: db.rounds.filter((r) => r.game_id === gameId).sort((a, b) => a.round_number - b.round_number),
      scores: db.scores.filter((s) => s.game_id === gameId).map((s) => ({ ...s, entered_by_name: names.get(s.entered_by) })),
    }
  }
  private writable(db: DB, gameId: string, manage = false) {
    const me = this.me(db)
    const g = this.gameOf(db, gameId)
    const role = this.roleIn(db, g.group_id, me.id)
    this.assert(manage ? canManage(role) : canScore(role), manage ? 'Only owners and admins can do this' : 'You can view this game but not edit scores')
    this.assert(g.status === 'active', 'This game is finished. Ask an admin to reopen it.')
    return { me, g }
  }
  async addRound(gameId: string, roundId: string) {
    const r = this.tx((db) => {
      const { g } = this.writable(db, gameId)
      const ex = db.rounds.find((x) => x.id === roundId)
      if (ex) return ex
      const n = Math.max(0, ...db.rounds.filter((x) => x.game_id === gameId).map((x) => x.round_number)) + 1
      const r: Round = { id: roundId, game_id: gameId, round_number: n, round_note: null, created_at: nowIso() }
      db.rounds.push(r)
      g.round_count = n
      this.touch(g)
      this.event(db, g.group_id, 'round_added', `Round ${n} added to ${g.game_name || 'a game'}`, g.id)
      return r
    })
    this.emit({ t: 'game', gameId })
    return r
  }
  async updateRound(roundId: string, gameId: string, patch: { round_note: string | null }) {
    this.tx((db) => {
      const { g } = this.writable(db, gameId)
      const r = db.rounds.find((x) => x.id === roundId)
      if (r) r.round_note = patch.round_note?.trim().slice(0, 200) || null
      this.touch(g)
    })
    this.emit({ t: 'game', gameId })
  }
  async deleteRound(roundId: string, gameId: string) {
    this.tx((db) => {
      const { g } = this.writable(db, gameId, true)
      db.rounds = db.rounds.filter((r) => r.id !== roundId)
      db.scores = db.scores.filter((s) => s.round_id !== roundId)
      // renumber remaining rounds so columns stay sequential
      db.rounds.filter((r) => r.game_id === gameId).sort((a, b) => a.round_number - b.round_number).forEach((r, i) => (r.round_number = i + 1))
      g.round_count = db.rounds.filter((r) => r.game_id === gameId).length
      this.touch(g)
    })
    this.emit({ t: 'game', gameId })
  }
  async setScore(input: SetScoreInput) {
    const s = this.tx((db) => {
      const { me, g } = this.writable(db, input.game_id)
      if (!db.rounds.some((r) => r.id === input.round_id && r.game_id === g.id)) throw new RepoError('Round not found', 'notfound')
      if (!db.players.some((p) => p.id === input.game_player_id && p.game_id === g.id)) throw new RepoError('Player not found', 'notfound')
      if (input.score !== null && (!Number.isInteger(input.score) || Math.abs(input.score) > 999999)) throw new RepoError('Invalid score')
      let s = db.scores.find((x) => x.round_id === input.round_id && x.game_player_id === input.game_player_id)
      const prev = s ? s.score : null
      if (s && prev === input.score) return null
      if (!s) { s = { id: input.id, game_id: g.id, round_id: input.round_id, game_player_id: input.game_player_id, score: input.score, entered_by: me.id, updated_at: nowIso() }; db.scores.push(s) }
      else { s.score = input.score; s.entered_by = me.id; s.updated_at = nowIso() }
      db.audit.push({ id: uid(), score_id: s.id, game_id: g.id, previous_score: prev, new_score: input.score, changed_by: me.id, changed_at: nowIso() })
      this.touch(g)
      return { ...s, entered_by_name: me.display_name }
    })
    if (s) this.emit({ t: 'game', gameId: input.game_id, score: s })
  }
  async addPlayer(gameId: string, name: string) {
    this.tx((db) => {
      const { g } = this.writable(db, gameId)
      const ps = db.players.filter((p) => p.game_id === gameId)
      db.players.push({ id: uid(), game_id: gameId, player_name: name.trim().slice(0, 40), user_id: null, player_order: Math.max(0, ...ps.map((p) => p.player_order)) + 1 })
      g.player_count = ps.length + 1
      g.player_names = [...ps.map((p) => p.player_name), name.trim()]
      this.touch(g)
    })
    this.emit({ t: 'game', gameId })
  }
  async renamePlayer(playerId: string, gameId: string, name: string) {
    this.tx((db) => {
      const { g } = this.writable(db, gameId)
      const p = db.players.find((x) => x.id === playerId)
      if (p && name.trim()) p.player_name = name.trim().slice(0, 40)
      g.player_names = db.players.filter((x) => x.game_id === gameId).sort((a, b) => a.player_order - b.player_order).map((x) => x.player_name)
      this.touch(g)
    })
    this.emit({ t: 'game', gameId })
  }
  async updateGame(gameId: string, patch: Partial<Pick<Game, 'game_name' | 'scoring_rule' | 'game_date' | 'end_rule'>>) {
    this.tx((db) => {
      const { g } = this.writable(db, gameId)
      Object.assign(g, patch)
      this.touch(g)
    })
    this.emit({ t: 'game', gameId })
  }
  async finishGame(gameId: string, results: FinalResult[], winnerNames: string | null) {
    this.tx((db) => {
      const { g } = this.writable(db, gameId)
      g.status = 'completed'
      g.completed_at = nowIso()
      g.final_results = results
      g.winner_names = winnerNames
      g.round_count = db.rounds.filter((r) => r.game_id === gameId).length
      this.touch(g)
      this.event(db, g.group_id, 'game_completed', `${g.game_name || 'A game'} finished${winnerNames ? ` — winner: ${winnerNames}` : ''}`, g.id)
    })
    this.emit({ t: 'game', gameId })
    this.emit({ t: 'groups' })
  }
  async reopenGame(gameId: string) {
    this.tx((db) => {
      const me = this.me(db)
      const g = this.gameOf(db, gameId)
      this.assert(canManage(this.roleIn(db, g.group_id, me.id)), 'Only owners and admins can reopen games')
      g.status = 'active'
      g.completed_at = null
      this.touch(g)
      this.event(db, g.group_id, 'game_reopened', `${g.game_name || 'A game'} was reopened`, g.id)
    })
    this.emit({ t: 'game', gameId })
    this.emit({ t: 'groups' })
  }
  async deleteGame(gameId: string) {
    this.tx((db) => {
      const me = this.me(db)
      const g = this.gameOf(db, gameId)
      this.assert(canManage(this.roleIn(db, g.group_id, me.id)), 'Only owners and admins can delete games')
      db.games = db.games.filter((x) => x.id !== gameId)
      db.players = db.players.filter((x) => x.game_id !== gameId)
      db.rounds = db.rounds.filter((x) => x.game_id !== gameId)
      db.scores = db.scores.filter((x) => x.game_id !== gameId)
      db.audit = db.audit.filter((x) => x.game_id !== gameId)
    })
    this.emit({ t: 'game', gameId })
    this.emit({ t: 'groups' })
  }
  async auditLog(gameId: string): Promise<AuditEntry[]> {
    const snap = await this.getSnapshot(gameId)
    if (!snap) return []
    const db = this.load()
    const names = new Map(db.profiles.map((p) => [p.id, p.display_name]))
    const scoreById = new Map(db.scores.map((s) => [s.id, s]))
    const roundNo = new Map(snap.rounds.map((r) => [r.id, r.round_number]))
    const pName = new Map(snap.players.map((p) => [p.id, p.player_name]))
    return db.audit
      .filter((a) => a.game_id === gameId)
      .reverse() // newest first, stable when timestamps tie
      .map((a) => {
        const s = scoreById.get(a.score_id)
        return { ...a, round_number: s ? roundNo.get(s.round_id) ?? 0 : 0, player_name: s ? pName.get(s.game_player_id) ?? '?' : '?', changed_by_name: names.get(a.changed_by) ?? 'Someone' }
      })
      .sort((a, b) => b.changed_at.localeCompare(a.changed_at))
  }

  // ───────── live ─────────
  subscribeGame(gameId: string, cb: (c: GameChange) => void) {
    const h = (e: Event) => {
      const m = (e as CustomEvent).detail as Msg
      if (m.t === 'game' && m.gameId === gameId) cb(m.score ? { type: 'score', score: m.score } : { type: 'refresh' })
    }
    this.bus.addEventListener('msg', h)
    return () => this.bus.removeEventListener('msg', h)
  }
  async events(limit = 50) {
    const db = this.load()
    const me = this.me(db)
    const visible = new Set(db.members.filter((m) => m.user_id === me.id && canView(m.role)).map((m) => m.group_id))
    const gname = new Map(db.groups.map((g) => [g.id, g.group_name]))
    return db.events.filter((e) => visible.has(e.group_id)).map((e) => ({ ...e, group_name: gname.get(e.group_id) })).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit)
  }
  subscribeEvents(cb: (e: GroupEvent) => void) {
    const h = async (ev: Event) => {
      const m = (ev as CustomEvent).detail as Msg
      if (m.t !== 'event') return
      const db = this.load()
      const id = this.uidNow()
      if (id && canView(this.roleIn(db, m.e.group_id, id))) cb({ ...m.e, group_name: db.groups.find((g) => g.id === m.e.group_id)?.group_name })
    }
    this.bus.addEventListener('msg', h)
    return () => this.bus.removeEventListener('msg', h)
  }
  subscribeGroups(cb: () => void) {
    let t: ReturnType<typeof setTimeout> | undefined
    const h = (ev: Event) => {
      const m = (ev as CustomEvent).detail as Msg
      if (m.t === 'groups' || m.t === 'event' || (m.t === 'game' && !m.score)) { clearTimeout(t); t = setTimeout(cb, 150) }
    }
    this.bus.addEventListener('msg', h)
    return () => this.bus.removeEventListener('msg', h)
  }
}
