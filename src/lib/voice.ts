// Spoken round summaries (device speech, no network). Off by default; switch on in Settings.
import type { FinalResult } from './types'

export const voiceSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

export function speak(text: string) {
  if (!voiceSupported()) return
  try {
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    const v = speechSynthesis.getVoices().find((x) => /en[-_]IN/i.test(x.lang)) || speechSynthesis.getVoices().find((x) => /^en/i.test(x.lang))
    if (v) u.voice = v
    u.lang = v?.lang || 'en-IN'
    u.rate = 0.95
    speechSynthesis.speak(u)
  } catch { /* speech is optional */ }
}

/** "Round 4 done. Kumar leads on 30. Arun 35. Bala 40." Ranked order when there is a rule, sheet order otherwise. */
export function roundText(round: number, results: FinalResult[], ranked: boolean, end?: string): string {
  const parts = [`Round ${round} done.`]
  if (ranked && results.length) {
    const top = results.filter((r) => r.rank === 1)
    parts.push(top.length > 1 ? `${top.map((r) => r.player_name).join(' and ')} share the lead on ${top[0].total}.` : `${top[0].player_name} leads on ${top[0].total}.`)
    results.filter((r) => r.rank !== 1).forEach((r) => parts.push(`${r.player_name} ${r.total}.`))
  } else results.forEach((r) => parts.push(`${r.player_name} ${r.total}.`))
  if (end) parts.push(`${end}.`)
  return parts.join(' ')
}
