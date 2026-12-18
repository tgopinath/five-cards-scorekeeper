import type { EndRule, ScoringRule } from './types'

/** Ready-made setups for popular games: who wins and when the game ends. Tapping one on the
 *  New game screen fills these in; everything can still be changed before starting. */
export interface GameTemplate { id: string; name: string; rule: ScoringRule; end: EndRule | null; note: string }

export const TEMPLATES: GameTemplate[] = [
  { id: 'five-cards', name: '5 Cards', rule: 'lowest', end: null, note: 'Lowest total wins' },
  { id: 'rummy-201', name: 'Pool Rummy 201', rule: 'lowest', end: { kind: 'score', value: 201 }, note: 'Lowest wins; 201 points is out' },
  { id: 'rummy-101', name: 'Pool Rummy 101', rule: 'lowest', end: { kind: 'score', value: 101 }, note: 'Lowest wins; 101 points is out' },
  { id: 'uno', name: 'Uno', rule: 'highest', end: { kind: 'score', value: 500 }, note: 'First to 500 points wins' },
  { id: 'hearts', name: 'Hearts', rule: 'lowest', end: { kind: 'score', value: 100 }, note: 'Ends when someone reaches 100; lowest wins' },
  { id: 'spades', name: 'Spades', rule: 'highest', end: { kind: 'score', value: 500 }, note: 'First to 500 points wins' },
  { id: 'twenty-nine', name: '29', rule: 'highest', end: { kind: 'score', value: 6 }, note: 'First team to 6 game points wins' },
  { id: 'golf', name: 'Golf (cards)', rule: 'lowest', end: { kind: 'rounds', value: 9 }, note: '9 holes; lowest total wins' },
  { id: 'phase-10', name: 'Phase 10', rule: 'lowest', end: { kind: 'rounds', value: 10 }, note: 'Lowest score breaks ties' },
  { id: 'yahtzee', name: 'Yahtzee', rule: 'highest', end: { kind: 'rounds', value: 13 }, note: '13 turns; highest total wins' },
  { id: 'carrom', name: 'Carrom', rule: 'highest', end: { kind: 'score', value: 25 }, note: 'First to 25 board points wins' },
  { id: 'scrabble', name: 'Scrabble', rule: 'highest', end: null, note: 'Highest total wins' },
]
