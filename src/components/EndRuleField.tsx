import type { EndRule } from '../lib/types'

/** "Ends when someone reaches 100" or "Ends after 10 rounds", or open-ended. The app asks before finishing. */
export function EndRuleField({ value, onChange }: { value: EndRule | null; onChange: (v: EndRule | null) => void }) {
  const kind = value?.kind ?? 'none'
  return (
    <div className="field"><span>End of game</span>
      <div className="seg">
        <button className={kind === 'none' ? 'on' : ''} onClick={() => onChange(null)}>No end</button>
        <button className={kind === 'score' ? 'on' : ''} onClick={() => onChange({ kind: 'score', value: value?.kind === 'score' ? value.value : 100 })}>Target score</button>
        <button className={kind === 'rounds' ? 'on' : ''} onClick={() => onChange({ kind: 'rounds', value: value?.kind === 'rounds' ? value.value : 10 })}>Rounds</button>
      </div>
      {value && (
        <input className="input" style={{ marginTop: 8 }} inputMode="numeric" aria-label={value.kind === 'score' ? 'Target score' : 'Number of rounds'}
          value={value.value || ''} onChange={(ev) => { const v = Math.min(value.kind === 'rounds' ? 200 : 99999, Math.max(0, Number(ev.target.value.replace(/\D/g, '')) || 0)); onChange({ ...value, value: v }) }} />
      )}
      <div className="hint">{value ? (value.kind === 'score' ? `When any total reaches ${value.value || '…'}, the app offers to finish the game.` : `After round ${value.value || '…'} is complete, the app offers to finish the game.`) : 'Play until you choose Finish.'}</div>
    </div>
  )
}
