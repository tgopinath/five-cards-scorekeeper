export type Role = 'owner' | 'admin' | 'scorekeeper' | 'viewer' | 'pending'
export type ScoringRule = 'lowest' | 'highest' | 'none'
export type GameStatus = 'active' | 'completed'
/** Optional end: when any total reaches a score, or after a number of rounds. */
export interface EndRule { kind: 'score' | 'rounds'; value: number }

export interface Profile {
  id: string
  display_name: string
  email?: string | null
  avatar_url?: string | null
  is_guest: boolean
  created_at: string
}

export interface Group {
  id: string
  group_code: string
  group_name: string
  owner_id: string
  requires_approval: boolean
  default_role: 'viewer' | 'scorekeeper'
  created_at: string
}

export interface GroupWithRole extends Group {
  my_role: Role
  member_count: number
  active_games: number
}

export interface GroupMember {
  id: string
  group_id: string
  user_id: string
  display_name: string
  role: Role
  joined_at: string
}

export interface FinalResult {
  game_player_id: string
  player_name: string
  total: number
  rank: number | null
}

export interface Game {
  id: string
  group_id: string
  group_name?: string
  game_name: string
  created_by: string
  scoring_rule: ScoringRule
  status: GameStatus
  game_date: string // yyyy-mm-dd
  started_at: string
  completed_at: string | null
  updated_at: string
  player_count: number
  round_count: number
  winner_names: string | null
  final_results: FinalResult[] | null
  player_names?: string[]
  end_rule?: EndRule | null
}

export interface GamePlayer {
  id: string
  game_id: string
  player_name: string
  user_id: string | null
  player_order: number
}

export interface Round {
  id: string
  game_id: string
  round_number: number
  round_note: string | null
  created_at: string
}

export interface Score {
  id: string
  game_id: string
  round_id: string
  game_player_id: string
  score: number | null // null = cleared / empty
  entered_by: string
  entered_by_name?: string
  updated_at: string
}

export interface AuditEntry {
  id: string
  game_id: string
  score_id: string
  round_number: number
  player_name: string
  previous_score: number | null
  new_score: number | null
  changed_by: string
  changed_by_name: string
  changed_at: string
}

export interface GameSnapshot {
  game: Game
  group: Group
  my_role: Role
  players: GamePlayer[]
  rounds: Round[]
  scores: Score[]
}

export type EventKind = 'member_joined' | 'game_started' | 'round_added' | 'game_completed' | 'game_reopened'

export interface GroupEvent {
  id: string
  group_id: string
  group_name?: string
  game_id: string | null
  kind: EventKind
  text: string
  created_at: string
}

export interface GameFilter {
  groupId?: string
  status?: GameStatus
  search?: string
  from?: string
  to?: string
  offset?: number
  limit?: number
}

export interface NewGameInput {
  id: string
  group_id: string
  game_name: string
  scoring_rule: ScoringRule
  game_date: string
  players: string[]
  end_rule?: EndRule | null
}

export interface SetScoreInput {
  id: string
  game_id: string
  round_id: string
  game_player_id: string
  score: number | null
}

export const canScore = (r?: Role | null) => r === 'owner' || r === 'admin' || r === 'scorekeeper'
export const canManage = (r?: Role | null) => r === 'owner' || r === 'admin'
export const canView = (r?: Role | null) => !!r && r !== 'pending'
