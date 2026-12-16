/**
 * Firebase backend: Firestore (+ offline persistence) and Firebase Auth.
 *
 * Layout
 *   users/{uid}                         profile
 *   codes/{code}                        { group_id, group_name } – only maps a Group ID to a group
 *   groups/{gid}                        group
 *   groups/{gid}/members/{uid}          membership + role
 *   groups/{gid}/events/{id}            activity feed (in-app notifications)
 *   games/{id}                          game (players embedded)
 *   games/{id}/rounds/{rid}
 *   games/{id}/scores/{rid}_{pid}       one document per cell → no duplicates
 *   games/{id}/audit/{id}               score change history
 *
 * Permissions are enforced by firestore.rules. Offline: Firestore queues writes on the device and
 * syncs them when the connection returns; writes the server later rejects raise a "5c-sync-error".
 */
import { initializeApp, type FirebaseApp } from 'firebase/app'
import {
  getAuth, onAuthStateChanged, signInAnonymously, signOut, sendSignInLinkToEmail, isSignInWithEmailLink,
  signInWithEmailLink, signInWithPopup, signInWithRedirect, GoogleAuthProvider, OAuthProvider, type Auth, type User,
} from 'firebase/auth'
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, collectionGroup, doc, getDoc,
  getDocFromCache, getDocs, setDoc, updateDoc, writeBatch, query, where, orderBy, limit, onSnapshot, getCountFromServer,
  type Firestore, type DocumentReference, type Query,
} from 'firebase/firestore'
import type { Repo, GameChange } from './repo'
import { RepoError } from './repo'
import type {
  AuditEntry, EventKind, FinalResult, Game, GameFilter, GamePlayer, GameSnapshot, Group, GroupEvent, GroupMember,
  GroupWithRole, NewGameInput, Profile, Role, Round, Score, SetScoreInput,
} from './types'
import { canManage, canView } from './types'
import { makeGroupCode, normalizeCode, nowIso, uid } from './util'

export interface FirebaseEnv { apiKey: string; authDomain: string; projectId: string; appId: string; storageBucket?: string; messagingSenderId?: string }

type GameDoc = Omit<Game, 'group_name'> & { players: GamePlayer[] }

function toErr(e: unknown): RepoError {
  if (e instanceof RepoError) return e
  const err = e as { code?: string; message?: string }
  const c = err?.code ?? ''
  if (c === 'permission-denied' || c === 'auth/admin-restricted-operation') return new RepoError('You do not have permission for this', 'forbidden')
  if (c === 'unavailable' || c === 'auth/network-request-failed') return new RepoError('You are offline', 'network')
  if (c === 'not-found') return new RepoError('Not found', 'notfound')
  if (c === 'auth/operation-not-allowed') return new RepoError('This sign-in method is not turned on for this app yet', 'invalid')
  if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return new RepoError('Sign-in was cancelled', 'invalid')
  return new RepoError(err?.message?.replace(/^Firebase: /, '') || 'Something went wrong')
}

/** Resolve when the server confirms, or after a short wait if the write is queued offline. */
async function commit(p: Promise<void>, what: string) {
  let queued = false
  const t = new Promise<void>((res) => setTimeout(() => { queued = true; res() }, 2500))
  p.catch((e) => {
    if (queued) window.dispatchEvent(new CustomEvent('5c-sync-error', { detail: `${what} could not be saved: ${toErr(e).message}` }))
  })
  try { await Promise.race([p, t]) } catch (e) { throw toErr(e) }
}

const data = <T,>(s: { id: string; data(): unknown }) => ({ ...(s.data() as object), id: s.id }) as T

export class FirebaseRepo implements Repo {
  mode = 'firebase' as const
  app: FirebaseApp
  auth: Auth
  db: Firestore
  private profile: Profile | null = null
  private authReady: Promise<void>

  constructor(env: FirebaseEnv) {
    this.app = initializeApp(env)
    this.auth = getAuth(this.app)
    this.db = initializeFirestore(this.app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
    this.authReady = new Promise((res) => { const u = onAuthStateChanged(this.auth, () => { u(); res() }) })
    this.finishEmailLink()
  }

  // ───────── auth ─────────
  private async finishEmailLink() {
    if (!isSignInWithEmailLink(this.auth, window.location.href)) return
    let email = localStorage.getItem('5c-email-for-link')
    if (!email) email = window.prompt('Confirm your email to finish signing in') ?? ''
    if (!email) return
    try {
      const { user } = await signInWithEmailLink(this.auth, email, window.location.href)
      await this.ensureProfile(user, localStorage.getItem('5c-name-for-link') || undefined)
      localStorage.removeItem('5c-email-for-link'); localStorage.removeItem('5c-name-for-link')
      window.history.replaceState(null, '', '/home')
    } catch (e) { window.dispatchEvent(new CustomEvent('5c-sync-error', { detail: toErr(e).message })) }
  }
  private async ensureProfile(u: User, name?: string): Promise<Profile> {
    const ref = doc(this.db, 'users', u.uid)
    let snap = null
    try { snap = await getDoc(ref) } catch { try { snap = await getDocFromCache(ref) } catch { /* none */ } }
    if (snap?.exists()) {
      this.profile = data<Profile>(snap)
      if (name && name !== this.profile.display_name) return this.updateProfile({ display_name: name })
      return this.profile
    }
    const p: Profile = {
      id: u.uid,
      display_name: (name || u.displayName || u.email?.split('@')[0] || 'Player').trim().slice(0, 40),
      email: u.email ?? null, avatar_url: u.photoURL ?? null, is_guest: u.isAnonymous, created_at: nowIso(),
    }
    await commit(setDoc(ref, p), 'Profile')
    return (this.profile = p)
  }
  private me(): Profile {
    if (!this.profile) throw new RepoError('Please sign in first', 'forbidden')
    return this.profile
  }
  async currentUser() {
    await this.authReady
    const u = this.auth.currentUser
    if (!u) return (this.profile = null)
    if (this.profile?.id === u.uid) return this.profile
    return this.ensureProfile(u)
  }
  onAuthChange(cb: (p: Profile | null) => void) {
    return onAuthStateChanged(this.auth, async (u) => {
      if (!u) { this.profile = null; cb(null); return }
      if (this.profile?.id === u.uid) { cb(this.profile); return }
      cb(await this.ensureProfile(u).catch(() => null))
    })
  }
  async signInGuest(name: string) {
    try {
      const { user } = await signInAnonymously(this.auth)
      return await this.ensureProfile(user, name.trim() || 'Guest')
    } catch (e) { throw toErr(e) }
  }
  async signInEmail(email: string, name?: string) {
    try {
      await sendSignInLinkToEmail(this.auth, email.trim(), { url: `${window.location.origin}/home`, handleCodeInApp: true })
      localStorage.setItem('5c-email-for-link', email.trim())
      if (name) localStorage.setItem('5c-name-for-link', name)
      return 'link-sent' as const
    } catch (e) { throw toErr(e) }
  }
  async signInOAuth(provider: 'google' | 'apple') {
    const p = provider === 'google' ? new GoogleAuthProvider() : new OAuthProvider('apple.com')
    try {
      // popups are blocked in installed iOS PWAs → use redirect there
      const standalone = matchMedia('(display-mode: standalone)').matches
      if (standalone) await signInWithRedirect(this.auth, p)
      else { const { user } = await signInWithPopup(this.auth, p); await this.ensureProfile(user) }
    } catch (e) { throw toErr(e) }
  }
  async signOut() { await signOut(this.auth); this.profile = null }
  async updateProfile(patch: { display_name?: string }) {
    const me = this.me()
    const name = patch.display_name?.trim().slice(0, 40)
    if (!name) return me
    await commit(updateDoc(doc(this.db, 'users', me.id), { display_name: name }), 'Profile')
    // keep the name in every group membership in sync
    const ms = await getDocs(query(collectionGroup(this.db, 'members'), where('user_id', '==', me.id))).catch(() => null)
    if (ms) { const b = writeBatch(this.db); ms.docs.forEach((d) => b.update(d.ref, { display_name: name })); b.commit().catch(() => {}) }
    return (this.profile = { ...me, display_name: name })
  }

  // ───────── groups ─────────
  private async myMemberships(): Promise<GroupMember[]> {
    const me = this.me()
    try {
      const s = await getDocs(query(collectionGroup(this.db, 'members'), where('user_id', '==', me.id)))
      return s.docs.map((d) => data<GroupMember>(d))
    } catch (e) { throw toErr(e) }
  }
  private memberRef(gid: string, userId: string) { return doc(this.db, 'groups', gid, 'members', userId) }
  private async myRole(gid: string): Promise<Role | null> {
    const ref = this.memberRef(gid, this.me().id)
    try { const s = await getDoc(ref); return s.exists() ? (s.data().role as Role) : null } catch {
      try { const s = await getDocFromCache(ref); return s.exists() ? (s.data().role as Role) : null } catch { return null }
    }
  }
  async myGroups(): Promise<GroupWithRole[]> {
    const ms = await this.myMemberships()
    const out = await Promise.all(ms.map(async (m) => {
      const base = { id: m.group_id, group_code: '', group_name: (m as GroupMember & { group_name?: string }).group_name ?? 'Group', owner_id: '', requires_approval: true, default_role: 'viewer' as const, created_at: m.joined_at }
      if (!canView(m.role)) return { ...base, my_role: m.role, member_count: 0, active_games: 0 }
      const g = await getDoc(doc(this.db, 'groups', m.group_id)).then((s) => (s.exists() ? data<Group>(s) : null)).catch(() => null)
      if (!g) return null
      const [mc, ac] = await Promise.all([
        getCountFromServer(collection(this.db, 'groups', g.id, 'members')).then((c) => c.data().count).catch(() => 0),
        getCountFromServer(query(collection(this.db, 'games'), where('group_id', '==', g.id), where('status', '==', 'active'))).then((c) => c.data().count).catch(() => 0),
      ])
      return { ...g, my_role: m.role, member_count: mc, active_games: ac }
    }))
    return (out.filter(Boolean) as GroupWithRole[]).sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
  async getGroup(id: string) {
    const role = await this.myRole(id)
    if (!role) return null
    if (!canView(role)) return { group: { id, group_code: '', group_name: 'Waiting for approval', owner_id: '', requires_approval: true, default_role: 'viewer' as const, created_at: nowIso() }, my_role: role }
    const s = await getDoc(doc(this.db, 'groups', id)).catch(() => getDocFromCache(doc(this.db, 'groups', id)))
    return s.exists() ? { group: data<Group>(s), my_role: role } : null
  }
  async createGroup(name: string, opts: { requires_approval?: boolean; default_role?: 'viewer' | 'scorekeeper' } = {}) {
    const me = this.me()
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = makeGroupCode()
      const ref = doc(collection(this.db, 'groups'))
      const g: Group = { id: ref.id, group_code: code, group_name: name.trim().slice(0, 60) || 'My Group', owner_id: me.id, requires_approval: !!opts.requires_approval, default_role: opts.default_role ?? 'scorekeeper', created_at: nowIso() }
      const b = writeBatch(this.db)
      b.set(ref, g)
      b.set(doc(this.db, 'codes', code), { group_id: g.id, group_name: g.group_name, requires_approval: g.requires_approval, default_role: g.default_role })
      b.set(this.memberRef(g.id, me.id), { id: me.id, user_id: me.id, group_id: g.id, group_name: g.group_name, display_name: me.display_name, role: 'owner', joined_at: nowIso() })
      try { await b.commit(); return g } catch (e) {
        if (toErr(e).kind === 'forbidden') continue // code already taken → the rules refuse to overwrite it; try another
        throw toErr(e)
      }
    }
    throw new RepoError('Could not create a unique Group ID, please try again')
  }
  async updateGroup(id: string, patch: Partial<Pick<Group, 'group_name' | 'requires_approval' | 'default_role'>>) {
    const b = writeBatch(this.db)
    b.update(doc(this.db, 'groups', id), patch)
    const g = await getDoc(doc(this.db, 'groups', id))
    b.update(doc(this.db, 'codes', g.data()!.group_code), patch) // the join screen reads name + join policy from here
    if (patch.group_name) {
      const ms = await getDocs(collection(this.db, 'groups', id, 'members'))
      ms.docs.forEach((d) => b.update(d.ref, { group_name: patch.group_name }))
    }
    await commit(b.commit(), 'Group')
  }
  private async deleteAll(q: Query) {
    const s = await getDocs(q)
    for (let i = 0; i < s.docs.length; i += 400) {
      const b = writeBatch(this.db)
      s.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref))
      await b.commit()
    }
  }
  async deleteGroup(id: string) {
    const me = this.me()
    try {
      const g = await getDoc(doc(this.db, 'groups', id))
      if (g.data()?.owner_id !== me.id) throw new RepoError('Only the owner can delete a group', 'forbidden')
      const games = await getDocs(query(collection(this.db, 'games'), where('group_id', '==', id)))
      for (const gm of games.docs) await this.deleteGame(gm.id)
      await this.deleteAll(query(collection(this.db, 'groups', id, 'events')))
      const ms = await getDocs(collection(this.db, 'groups', id, 'members'))
      const b = writeBatch(this.db)
      ms.docs.filter((d) => d.id !== me.id).forEach((d) => b.delete(d.ref))
      b.delete(doc(this.db, 'codes', g.data()!.group_code))
      await b.commit()
      const b2 = writeBatch(this.db)
      b2.delete(this.memberRef(id, me.id))
      b2.delete(doc(this.db, 'groups', id))
      await b2.commit()
    } catch (e) { throw toErr(e) }
  }
  async joinGroup(code: string, displayName: string) {
    const me = this.me()
    const c = await getDoc(doc(this.db, 'codes', normalizeCode(code))).catch((e) => { throw toErr(e) })
    if (!c.exists()) throw new RepoError('No group found with that ID. Check the code and try again.', 'notfound')
    const { group_id, group_name, requires_approval, default_role } = c.data() as { group_id: string; group_name: string; requires_approval: boolean; default_role: Role }
    const existing = await this.myRole(group_id)
    if (existing) return { group_id, role: existing }
    const name = displayName.trim().slice(0, 40) || me.display_name
    const role: Role = requires_approval ? 'pending' : default_role
    const b = writeBatch(this.db)
    b.set(this.memberRef(group_id, me.id), { id: me.id, user_id: me.id, group_id, group_name, display_name: name, joined_at: nowIso(), role })
    if (role !== 'pending') b.set(doc(collection(this.db, 'groups', group_id, 'events')), this.ev(group_id, 'member_joined', `${name} joined the group`))
    try { await b.commit() } catch (e) { throw toErr(e) }
    return { group_id, role }
  }
  async members(groupId: string) {
    try {
      const s = await getDocs(collection(this.db, 'groups', groupId, 'members'))
      const order: Record<Role, number> = { owner: 0, admin: 1, scorekeeper: 2, viewer: 3, pending: 4 }
      return s.docs.map((d) => ({ ...data<GroupMember>(d), id: `${groupId}/${d.id}` })).sort((a, b) => order[a.role] - order[b.role] || a.display_name.localeCompare(b.display_name))
    } catch (e) { throw toErr(e) }
  }
  /** Member ids are "{groupId}/{userId}" so the screens can address them without knowing the group. */
  private splitMember(memberId: string) {
    const [gid, userId] = memberId.includes('/') ? memberId.split('/') : ['', memberId]
    return { gid, userId }
  }
  async setMemberRole(memberId: string, role: Exclude<Role, 'owner' | 'pending'>) {
    const { gid, userId } = this.splitMember(memberId)
    const ref = this.memberRef(gid, userId)
    const m = await getDoc(ref)
    if (!m.exists()) throw new RepoError('Member not found', 'notfound')
    const b = writeBatch(this.db)
    b.update(ref, { role })
    if (m.data().role === 'pending') b.set(doc(collection(this.db, 'groups', gid, 'events')), this.ev(gid, 'member_joined', `${m.data().display_name} joined the group`))
    await commit(b.commit(), 'Role change')
  }
  async removeMember(memberId: string) {
    const { gid, userId } = this.splitMember(memberId)
    const b = writeBatch(this.db)
    b.delete(this.memberRef(gid, userId))
    await commit(b.commit(), 'Member removal')
  }

  // ───────── games ─────────
  private ev(group_id: string, kind: EventKind, text: string, game_id: string | null = null): Omit<GroupEvent, 'id'> & { actor: string } {
    return { group_id, kind, text, game_id, created_at: nowIso(), actor: this.me().id }
  }
  private toGame(d: GameDoc, groupName?: string): Game {
    const { players: _p, ...g } = d
    return { ...g, group_name: groupName }
  }
  async listGames(f: GameFilter) {
    const ms = (await this.myMemberships()).filter((m) => canView(m.role) && (!f.groupId || m.group_id === f.groupId))
    const want = (f.offset ?? 0) + (f.limit ?? 20)
    const lists = await Promise.all(ms.map(async (m) => {
      const cons = [where('group_id', '==', m.group_id), ...(f.status ? [where('status', '==', f.status)] : []), orderBy('started_at', 'desc'), limit(f.search || f.from || f.to ? 500 : want)]
      const s = await getDocs(query(collection(this.db, 'games'), ...cons)).catch(() => null)
      return s ? s.docs.map((d) => this.toGame(data<GameDoc>(d), (m as GroupMember & { group_name?: string }).group_name)) : []
    }))
    const q = f.search?.trim().toLowerCase()
    return lists.flat()
      .filter((g) => (!f.from || g.game_date >= f.from) && (!f.to || g.game_date <= f.to))
      .filter((g) => !q || g.game_name.toLowerCase().includes(q) || (g.group_name ?? '').toLowerCase().includes(q) || (g.winner_names ?? '').toLowerCase().includes(q) || (g.player_names ?? []).some((n) => n.toLowerCase().includes(q)))
      .sort((a, b) => b.started_at.localeCompare(a.started_at))
      .slice(f.offset ?? 0, want)
  }
  async createGame(input: NewGameInput) {
    const me = this.me()
    const names = input.players.map((n) => n.trim()).filter(Boolean)
    if (!names.length) throw new RepoError('Add at least one player')
    const ref = doc(this.db, 'games', input.id)
    const exists = await getDocFromCache(ref).then((s) => s.exists()).catch(() => false)
    const g: GameDoc = {
      id: input.id, group_id: input.group_id, game_name: input.game_name.trim().slice(0, 60), created_by: me.id, scoring_rule: input.scoring_rule,
      status: 'active', game_date: input.game_date, started_at: nowIso(), completed_at: null, updated_at: nowIso(),
      player_count: names.length, round_count: 0, winner_names: null, final_results: null, player_names: names,
      players: names.map((n, i) => ({ id: uid(), game_id: input.id, player_name: n.slice(0, 40), user_id: null, player_order: i + 1 })),
      ...(input.end_rule ? { end_rule: input.end_rule } : {}),
    }
    if (exists) return this.toGame(g)
    const b = writeBatch(this.db)
    b.set(ref, g)
    b.set(doc(collection(this.db, 'groups', input.group_id, 'events')), this.ev(input.group_id, 'game_started', `${g.game_name || 'A game'} started`, g.id))
    await commit(b.commit(), 'Game')
    return this.toGame(g)
  }
  private async read<T>(ref: DocumentReference): Promise<T | null> {
    let s
    try { s = await getDoc(ref) } catch (e) {
      if (toErr(e).kind !== 'network') throw toErr(e)
      s = await getDocFromCache(ref)
    }
    return s.exists() ? data<T>(s) : null
  }
  async getSnapshot(gameId: string): Promise<GameSnapshot | null> {
    const me = this.me()
    let gd: GameDoc | null
    try { gd = await this.read<GameDoc>(doc(this.db, 'games', gameId)) } catch (e) {
      const err = toErr(e)
      if (err.kind === 'forbidden') throw new RepoError('You are not a member of this group yet', 'forbidden')
      throw err
    }
    if (!gd) return null
    const [group, role, rounds, scores] = await Promise.all([
      this.read<Group>(doc(this.db, 'groups', gd.group_id)),
      this.read<GroupMember>(this.memberRef(gd.group_id, me.id)),
      getDocs(query(collection(this.db, 'games', gameId, 'rounds'), orderBy('round_number'))),
      getDocs(collection(this.db, 'games', gameId, 'scores')),
    ])
    return {
      game: this.toGame(gd, group?.group_name),
      group: group!,
      my_role: role?.role ?? 'viewer',
      players: [...gd.players].sort((a, b) => a.player_order - b.player_order),
      rounds: rounds.docs.map((d) => data<Round>(d)),
      scores: scores.docs.map((d) => data<Score>(d)),
    }
  }
  private gameRef(id: string) { return doc(this.db, 'games', id) }
  async addRound(gameId: string, roundId: string) {
    const rRef = doc(this.db, 'games', gameId, 'rounds', roundId)
    const already = await getDocFromCache(rRef).catch(() => null)
    if (already?.exists()) return data<Round>(already)
    const g = await this.read<GameDoc>(this.gameRef(gameId))
    if (!g) throw new RepoError('Game not found', 'notfound')
    if (g.status !== 'active') throw new RepoError('This game is finished. Ask an admin to reopen it.', 'forbidden')
    const n = g.round_count + 1
    const r: Round = { id: roundId, game_id: gameId, round_number: n, round_note: null, created_at: nowIso() }
    // The rules only accept round N when the game's counter moves from N-1 to N in the same write,
    // so two phones adding "round 5" at the same moment can never create duplicates.
    const b = writeBatch(this.db)
    b.set(rRef, r)
    b.update(this.gameRef(gameId), { round_count: n, updated_at: nowIso() })
    b.set(doc(collection(this.db, 'groups', g.group_id, 'events')), this.ev(g.group_id, 'round_added', `Round ${n} added to ${g.game_name || 'a game'}`, gameId))
    await commit(b.commit(), `Round ${n}`)
    return r
  }
  async updateRound(roundId: string, gameId: string, patch: { round_note: string | null }) {
    await commit(updateDoc(doc(this.db, 'games', gameId, 'rounds', roundId), { round_note: patch.round_note?.trim().slice(0, 200) || null }), 'Round note')
  }
  async deleteRound(roundId: string, gameId: string) {
    try {
      const [rs, ss] = await Promise.all([
        getDocs(query(collection(this.db, 'games', gameId, 'rounds'), orderBy('round_number'))),
        getDocs(query(collection(this.db, 'games', gameId, 'scores'), where('round_id', '==', roundId))),
      ])
      const b = writeBatch(this.db)
      ss.docs.forEach((d) => b.delete(d.ref))
      b.delete(doc(this.db, 'games', gameId, 'rounds', roundId))
      const rest = rs.docs.filter((d) => d.id !== roundId)
      rest.forEach((d, i) => { if (d.data().round_number !== i + 1) b.update(d.ref, { round_number: i + 1 }) })
      b.update(this.gameRef(gameId), { round_count: rest.length, updated_at: nowIso() })
      await b.commit()
    } catch (e) { throw toErr(e) }
  }
  async setScore(input: SetScoreInput) {
    const me = this.me()
    if (input.score !== null && (!Number.isInteger(input.score) || Math.abs(input.score) > 999999)) throw new RepoError('Invalid score')
    const ref = doc(this.db, 'games', input.game_id, 'scores', `${input.round_id}_${input.game_player_id}`)
    const prevSnap = await getDocFromCache(ref).catch(() => null)
    const prev = prevSnap?.exists() ? (prevSnap.data().score as number | null) : null
    const [g, r] = await Promise.all([
      getDocFromCache(this.gameRef(input.game_id)).then((s) => s.data() as GameDoc | undefined).catch(() => undefined),
      getDocFromCache(doc(this.db, 'games', input.game_id, 'rounds', input.round_id)).then((s) => s.data() as Round | undefined).catch(() => undefined),
    ])
    const now = nowIso()
    const b = writeBatch(this.db)
    b.set(ref, { id: ref.id, game_id: input.game_id, round_id: input.round_id, game_player_id: input.game_player_id, score: input.score, entered_by: me.id, entered_by_name: me.display_name, updated_at: now })
    b.set(doc(collection(this.db, 'games', input.game_id, 'audit')), {
      score_id: ref.id, game_id: input.game_id, previous_score: prev, new_score: input.score, changed_by: me.id, changed_by_name: me.display_name, changed_at: now,
      round_number: r?.round_number ?? 0, player_name: g?.players.find((p) => p.id === input.game_player_id)?.player_name ?? '?',
    })
    b.update(this.gameRef(input.game_id), { updated_at: now })
    await commit(b.commit(), 'Score')
  }
  private async patchPlayers(gameId: string, fn: (ps: GamePlayer[]) => GamePlayer[]) {
    const g = await this.read<GameDoc>(this.gameRef(gameId))
    if (!g) throw new RepoError('Game not found', 'notfound')
    const players = fn([...g.players]).sort((a, b) => a.player_order - b.player_order)
    await commit(updateDoc(this.gameRef(gameId), { players, player_count: players.length, player_names: players.map((p) => p.player_name), updated_at: nowIso() }), 'Players')
  }
  async addPlayer(gameId: string, name: string) {
    await this.patchPlayers(gameId, (ps) => [...ps, { id: uid(), game_id: gameId, player_name: name.trim().slice(0, 40), user_id: null, player_order: Math.max(0, ...ps.map((p) => p.player_order)) + 1 }])
  }
  async renamePlayer(playerId: string, gameId: string, name: string) {
    await this.patchPlayers(gameId, (ps) => ps.map((p) => (p.id === playerId ? { ...p, player_name: name.trim().slice(0, 40) } : p)))
  }
  async updateGame(gameId: string, patch: Partial<Pick<Game, 'game_name' | 'scoring_rule' | 'game_date' | 'end_rule'>>) {
    await commit(updateDoc(this.gameRef(gameId), { ...patch, updated_at: nowIso() }), 'Game')
  }
  async finishGame(gameId: string, results: FinalResult[], winnerNames: string | null) {
    if (!navigator.onLine) throw new RepoError('Reconnect to finish the game, so everyone gets the final scores.', 'network')
    const g = await this.read<GameDoc>(this.gameRef(gameId))
    if (!g) throw new RepoError('Game not found', 'notfound')
    const b = writeBatch(this.db)
    b.update(this.gameRef(gameId), { status: 'completed', completed_at: nowIso(), updated_at: nowIso(), final_results: results, winner_names: winnerNames })
    b.set(doc(collection(this.db, 'groups', g.group_id, 'events')), this.ev(g.group_id, 'game_completed', `${g.game_name || 'A game'} finished${winnerNames ? ` — winner: ${winnerNames}` : ''}`, gameId))
    try { await b.commit() } catch (e) { throw toErr(e) }
  }
  async reopenGame(gameId: string) {
    const g = await this.read<GameDoc>(this.gameRef(gameId))
    if (!g) throw new RepoError('Game not found', 'notfound')
    if (!canManage(await this.myRole(g.group_id))) throw new RepoError('Only owners and admins can reopen games', 'forbidden')
    const b = writeBatch(this.db)
    b.update(this.gameRef(gameId), { status: 'active', completed_at: null, updated_at: nowIso() })
    b.set(doc(collection(this.db, 'groups', g.group_id, 'events')), this.ev(g.group_id, 'game_reopened', `${g.game_name || 'A game'} was reopened`, gameId))
    try { await b.commit() } catch (e) { throw toErr(e) }
  }
  async deleteGame(gameId: string) {
    try {
      for (const sub of ['scores', 'audit', 'rounds']) await this.deleteAll(query(collection(this.db, 'games', gameId, sub)))
      const b = writeBatch(this.db)
      b.delete(this.gameRef(gameId))
      await b.commit()
    } catch (e) { throw toErr(e) }
  }
  async auditLog(gameId: string): Promise<AuditEntry[]> {
    try {
      const s = await getDocs(query(collection(this.db, 'games', gameId, 'audit'), orderBy('changed_at', 'desc'), limit(300)))
      return s.docs.map((d) => data<AuditEntry>(d))
    } catch (e) { throw toErr(e) }
  }

  // ───────── live ─────────
  subscribeGame(gameId: string, cb: (c: GameChange) => void) {
    let first = { game: true, rounds: true, scores: true }
    const err = () => {}
    const u1 = onSnapshot(this.gameRef(gameId), (s) => { if (first.game) { first.game = false; return } if (!s.metadata.hasPendingWrites) cb({ type: 'refresh' }) }, err)
    const u2 = onSnapshot(collection(this.db, 'games', gameId, 'rounds'), (s) => { if (first.rounds) { first.rounds = false; return } if (!s.metadata.hasPendingWrites) cb({ type: 'refresh' }) }, err)
    const u3 = onSnapshot(collection(this.db, 'games', gameId, 'scores'), (s) => {
      if (first.scores) { first.scores = false; return }
      for (const ch of s.docChanges()) {
        if (ch.doc.metadata.hasPendingWrites) continue // our own optimistic write
        if (ch.type === 'removed') { cb({ type: 'refresh' }); continue }
        cb({ type: 'score', score: data<Score>(ch.doc) })
      }
    }, err)
    return () => { u1(); u2(); u3(); first = { game: false, rounds: false, scores: false } }
  }
  async events(n = 50) {
    const ms = (await this.myMemberships().catch(() => [])).filter((m) => canView(m.role))
    const lists = await Promise.all(ms.map((m) =>
      getDocs(query(collection(this.db, 'groups', m.group_id, 'events'), orderBy('created_at', 'desc'), limit(n)))
        .then((s) => s.docs.map((d) => ({ ...data<GroupEvent>(d), group_name: (m as GroupMember & { group_name?: string }).group_name })))
        .catch(() => [] as GroupEvent[])))
    return lists.flat().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, n)
  }
  subscribeEvents(cb: (e: GroupEvent) => void) {
    const unsubs: (() => void)[] = []
    let dead = false
    const since = nowIso()
    this.myMemberships().then((ms) => {
      if (dead) return
      for (const m of ms.filter((x) => canView(x.role))) {
        unsubs.push(onSnapshot(query(collection(this.db, 'groups', m.group_id, 'events'), where('created_at', '>', since)), (s) => {
          for (const ch of s.docChanges()) if (ch.type === 'added' && !ch.doc.metadata.hasPendingWrites) cb({ ...data<GroupEvent>(ch.doc), group_name: (m as GroupMember & { group_name?: string }).group_name })
        }, () => {}))
      }
    }).catch(() => {})
    return () => { dead = true; unsubs.forEach((u) => u()) }
  }
  subscribeGroups(cb: () => void) {
    if (!this.profile) return () => {}
    let t: ReturnType<typeof setTimeout> | undefined
    const fire = () => { clearTimeout(t); t = setTimeout(cb, 250) }
    const unsubs: (() => void)[] = []
    let skip = true
    const watched = new Set<string>()
    const top = onSnapshot(query(collectionGroup(this.db, 'members'), where('user_id', '==', this.profile.id)), (s) => {
      if (!skip) fire()
      skip = false
      for (const d of s.docs) {
        const m = data<GroupMember>(d)
        if (!canView(m.role) || watched.has(m.group_id)) continue
        watched.add(m.group_id)
        let firstG = true
        unsubs.push(onSnapshot(query(collection(this.db, 'games'), where('group_id', '==', m.group_id)), () => { if (firstG) { firstG = false; return } fire() }, () => {}))
      }
    }, () => {})
    return () => { clearTimeout(t); top(); unsubs.forEach((u) => u()) }
  }
}

