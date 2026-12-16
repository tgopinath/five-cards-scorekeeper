import type {
  AuditEntry, FinalResult, Game, GameFilter, GameSnapshot, Group, GroupEvent, GroupMember, GroupWithRole,
  NewGameInput, Profile, Role, Round, SetScoreInput,
} from './types'

export type GameChange =
  | { type: 'score'; score: import('./types').Score }
  | { type: 'refresh' }

export interface Repo {
  mode: 'local' | 'firebase'
  // auth
  currentUser(): Promise<Profile | null>
  onAuthChange(cb: (p: Profile | null) => void): () => void
  signInGuest(name: string): Promise<Profile>
  signInEmail(email: string, name?: string): Promise<'link-sent' | Profile>
  signInOAuth(provider: 'google' | 'apple'): Promise<void>
  signOut(): Promise<void>
  updateProfile(patch: { display_name?: string }): Promise<Profile>

  // groups
  myGroups(): Promise<GroupWithRole[]>
  getGroup(id: string): Promise<{ group: Group; my_role: Role } | null>
  createGroup(name: string, opts?: { requires_approval?: boolean; default_role?: 'viewer' | 'scorekeeper' }): Promise<Group>
  updateGroup(id: string, patch: Partial<Pick<Group, 'group_name' | 'requires_approval' | 'default_role'>>): Promise<void>
  deleteGroup(id: string): Promise<void>
  joinGroup(code: string, displayName: string): Promise<{ group_id: string; role: Role }>
  members(groupId: string): Promise<GroupMember[]>
  setMemberRole(memberId: string, role: Exclude<Role, 'owner' | 'pending'>): Promise<void>
  removeMember(memberId: string): Promise<void>

  // games
  listGames(f: GameFilter): Promise<Game[]>
  createGame(input: NewGameInput): Promise<Game>
  getSnapshot(gameId: string): Promise<GameSnapshot | null>
  addRound(gameId: string, roundId: string): Promise<Round>
  updateRound(roundId: string, gameId: string, patch: { round_note: string | null }): Promise<void>
  deleteRound(roundId: string, gameId: string): Promise<void>
  setScore(input: SetScoreInput): Promise<void>
  addPlayer(gameId: string, name: string): Promise<void>
  renamePlayer(playerId: string, gameId: string, name: string): Promise<void>
  updateGame(gameId: string, patch: Partial<Pick<Game, 'game_name' | 'scoring_rule' | 'game_date' | 'end_rule'>>): Promise<void>
  finishGame(gameId: string, results: FinalResult[], winnerNames: string | null): Promise<void>
  reopenGame(gameId: string): Promise<void>
  deleteGame(gameId: string): Promise<void>
  auditLog(gameId: string): Promise<AuditEntry[]>

  // live
  subscribeGame(gameId: string, cb: (c: GameChange) => void): () => void
  events(limit?: number): Promise<GroupEvent[]>
  subscribeEvents(cb: (e: GroupEvent) => void): () => void
  subscribeGroups(cb: () => void): () => void
}

export class RepoError extends Error {
  kind: 'network' | 'forbidden' | 'notfound' | 'invalid'
  constructor(message: string, kind: 'network' | 'forbidden' | 'notfound' | 'invalid' = 'invalid') {
    super(message)
    this.kind = kind
  }
}

export const isNetworkError = (e: unknown) =>
  (e instanceof RepoError && e.kind === 'network') ||
  (e instanceof TypeError && /fetch|network/i.test(e.message)) ||
  (typeof navigator !== 'undefined' && navigator.onLine === false)
