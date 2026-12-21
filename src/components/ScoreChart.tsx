import type { GamePlayer } from '../lib/types'
import { activeTheme, useSettings } from '../lib/settings'

/** Running totals, one line per player, drawn like a pen chart on the score sheet. */
export function ScoreChart({ players, series, rounds }: { players: GamePlayer[]; series: Record<string, number[]>; rounds: number }) {
  // pen colours come from the chosen theme (each one is tested for 3:1 contrast on its paper)
  const PENS = activeTheme(useSettings()).pens
  if (!rounds) return <p className="muted">The chart appears after the first round.</p>
  const W = 340, H = 220, L = 40, R = 12, T = 12, B = 28
  const all = players.flatMap((p) => series[p.id] ?? [])
  const lo = Math.min(0, ...all), hi = Math.max(1, ...all)
  const x = (i: number) => L + (rounds === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (rounds - 1))
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1))
  const ticks = [lo, Math.round((lo + hi) / 2), hi]
  const step = Math.max(1, Math.ceil(rounds / 8))
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Running totals over ${rounds} rounds`}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--rule)" /><text fontFamily="var(--sans)" x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-2)">{t}</text></g>)}
        <line x1={L} x2={L} y1={T} y2={H - B} stroke="var(--margin)" />
        {Array.from({ length: rounds }, (_, i) => (i % step === 0 || i === rounds - 1) && <text key={i} fontFamily="var(--sans)" x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--ink-2)">R{i + 1}</text>)}
        {players.map((p, k) => {
          const s = series[p.id] ?? []
          const c = PENS[k % PENS.length]
          return <g key={p.id}>
            <polyline fill="none" stroke={c} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={s.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
            {s.length > 0 && <circle cx={x(s.length - 1)} cy={y(s[s.length - 1])} r="3.5" fill={c} />}
          </g>
        })}
      </svg>
      <figcaption style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 8 }}>
        {players.map((p, k) => <span key={p.id} className="small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span aria-hidden style={{ width: 14, height: 3, borderRadius: 2, background: PENS[k % PENS.length] }} />{p.player_name} · {(series[p.id] ?? []).at(-1) ?? 0}
        </span>)}
      </figcaption>
    </figure>
  )
}
