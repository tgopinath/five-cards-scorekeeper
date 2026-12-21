import type { KeyboardEvent, ReactNode } from 'react'
import { activeTheme, setSettings, useSettings } from '../lib/settings'
import { BACKGROUNDS, FONTS, THEMES, textureCss, type BackgroundId, type Theme } from '../lib/themes'

/** Arrow keys move between options in a radiogroup (WAI-ARIA radio pattern). */
function arrows(e: KeyboardEvent<HTMLDivElement>) {
  const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']
  if (!keys.includes(e.key)) return
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'))
  const i = items.indexOf(document.activeElement as HTMLButtonElement)
  if (i < 0) return
  e.preventDefault()
  const next = items[(i + (keys.indexOf(e.key) < 2 ? 1 : -1) + items.length) % items.length]
  next.focus(); next.click()
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  const id = `lp-${label.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <div className="field">
      <span id={id}>{label}</span>
      <div className="look-grid" role="radiogroup" aria-labelledby={id} onKeyDown={arrows}>{children}</div>
    </div>
  )
}

function Option({ checked, onPick, children, label }: { checked: boolean; onPick: () => void; children: ReactNode; label: string }) {
  return <button type="button" role="radio" aria-checked={checked} aria-label={label} tabIndex={checked ? 0 : -1} className="look-card" onClick={onPick}>{children}</button>
}

function Swatch({ t, bg }: { t: Theme; bg: BackgroundId }) {
  const p = t.palette
  const lines = `linear-gradient(to bottom, transparent 15px, ${p.rule} 15px)`
  const tex = textureCss(t)
  const image = bg === 'plain' ? 'none' : bg === 'texture' ? tex : `${lines}, ${tex}`
  return (
    <span className="swatch" aria-hidden style={{ backgroundColor: p.paper, backgroundImage: image }}>
      <span className="m" style={{ background: p.margin }} />
      <span className="w hand" style={{ color: p.ink }}>Aa</span>
      <span className="d">{t.pens.slice(0, 4).map((c) => <i key={c} style={{ background: c }} />)}</span>
      <span className="n" style={{ color: p.win }}>35</span>
    </span>
  )
}

/** Settings → Looks: theme, font and background, saved on this device. */
export function LookPicker() {
  const s = useSettings()
  const current = activeTheme(s)
  return (
    <>
      <Group label="Theme">
        <Option checked={s.theme === 'system'} onPick={() => setSettings({ theme: 'system' })} label="Match this device: paper, dark notebook or high contrast">
          <span className="swatch" aria-hidden style={{ background: 'linear-gradient(135deg, #FFFEF7 0 50%, #1E2228 50% 100%)' }} />
          <span className="t">Match device</span>
          <span className="b">Paper, dark or high contrast, as the phone asks</span>
        </Option>
        {THEMES.map((t) => (
          <Option key={t.id} checked={s.theme === t.id} onPick={() => setSettings({ theme: t.id })} label={`${t.name}: ${t.blurb}`}>
            <Swatch t={t} bg={s.background} />
            <span className="t">{t.name}</span>
            <span className="b">{t.blurb}</span>
          </Option>
        ))}
      </Group>
      <Group label="Font">
        {FONTS.map((f) => (
          <Option key={f.id} checked={s.font === f.id} onPick={() => setSettings({ font: f.id })} label={`${f.name}: ${f.blurb}`}>
            <span className="font-sample" style={{ fontFamily: f.sans }}>Round 3 · 35</span>
            <span className="t">{f.name}</span>
            <span className="b">{f.blurb}</span>
          </Option>
        ))}
      </Group>
      <Group label="Background">
        {BACKGROUNDS.map((b) => {
          const p = current.palette
          const img = b.id === 'ruled' ? `linear-gradient(to bottom, transparent 11px, ${p.rule} 11px)`
            : b.id === 'grid' ? `linear-gradient(to bottom, transparent 11px, ${p.rule} 11px), linear-gradient(to right, transparent 11px, ${p.rule} 11px)`
            : b.id === 'dots' ? `radial-gradient(circle, ${p.rule} 1.3px, transparent 1.8px)`
            : b.id === 'texture' ? textureCss(current) : 'none'
          const size = b.id === 'ruled' ? '100% 12px' : b.id === 'grid' ? '100% 12px, 12px 100%' : b.id === 'dots' ? '12px 12px' : 'auto'
          return (
            <Option key={b.id} checked={s.background === b.id} onPick={() => setSettings({ background: b.id })} label={b.name}>
              <span className="bg-sample" aria-hidden style={{ backgroundImage: img, backgroundSize: size }} />
              <span className="t">{b.name}</span>
            </Option>
          )
        })}
      </Group>
      <p className="hint">Saved on this device. The score sheet, chart and shared images use the same look. Everyone else keeps their own.</p>
    </>
  )
}
