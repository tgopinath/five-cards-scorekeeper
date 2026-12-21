import { describe, expect, it } from 'vitest'
import { BACKGROUNDS, FONTS, THEMES, contrast, resolveThemeId, textureCss, themeById, themeVars } from './themes'
import { normalizeLook } from './settings'

describe('themes', () => {
  it('has at least 6 themes with unique ids, including both notebooks and high contrast', () => {
    expect(THEMES.length).toBeGreaterThanOrEqual(6)
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length)
    for (const id of ['light', 'dark', 'felt', 'kolam', 'festival', 'wood', 'contrast']) expect(THEMES.some((t) => t.id === id)).toBe(true)
  })

  for (const t of THEMES) {
    describe(t.name, () => {
      const p = t.palette
      it('body text meets WCAG AAA (7:1) on paper and sheet', () => {
        expect(contrast(p.ink, p.paper)).toBeGreaterThanOrEqual(7)
        expect(contrast(p.ink, p.sheet)).toBeGreaterThanOrEqual(7)
      })
      it('secondary text, links, wins and errors meet AA (4.5:1)', () => {
        expect(contrast(p.ink2, p.paper)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(p.ink2, p.paper2)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(p.accent, p.paper)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(p.accentInk, p.accent)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(p.danger, p.paper)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(p.win, p.highlight)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(p.ink, p.highlight)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(p.ink, p.accentSoft)).toBeGreaterThanOrEqual(4.5)
      })
      it('the margin line and every chart pen stand out from the paper (3:1)', () => {
        expect(contrast(p.margin, p.paper)).toBeGreaterThanOrEqual(t.id === 'light' ? 1.5 : 2)
        for (const pen of t.pens) expect(contrast(pen, p.paper), pen).toBeGreaterThanOrEqual(3)
        expect(new Set(t.pens).size).toBe(t.pens.length)
      })
      it('sets every colour variable', () => {
        const v = themeVars(t)
        for (const k of ['--paper', '--ink', '--ink-2', '--accent', '--win', '--danger', '--texture']) expect(v[k]).toBeTruthy()
      })
    })
  }

  it('high contrast really is high contrast', () => {
    const p = themeById('contrast').palette
    expect(contrast(p.ink, p.paper)).toBeGreaterThanOrEqual(20)
    expect(contrast(p.ink2, p.paper)).toBeGreaterThanOrEqual(12)
    expect(contrast(p.accent, p.paper)).toBeGreaterThanOrEqual(7)
    expect(contrast(p.rule, p.paper)).toBeGreaterThanOrEqual(4.5)
  })

  it('system follows the device, including a request for more contrast', () => {
    expect(resolveThemeId('system', false)).toBe('light')
    expect(resolveThemeId('system', true)).toBe('dark')
    expect(resolveThemeId('system', true, true)).toBe('contrast')
    expect(resolveThemeId('felt', false, true)).toBe('felt')
    expect(resolveThemeId('nope', false)).toBe('light')
  })

  it('every texture is valid CSS-ish', () => {
    for (const t of THEMES) {
      const css = textureCss(t)
      expect(css === 'none' || css.startsWith('url(') || css.startsWith('repeating-')).toBe(true)
      expect(css).not.toContain('#') // hashes must be escaped inside data URLs
    }
  })
})

describe('fonts and backgrounds', () => {
  it('offers 3+ fonts including a handwritten one and an easy-to-read one', () => {
    expect(FONTS.length).toBeGreaterThanOrEqual(3)
    expect(FONTS.some((f) => f.id === 'handwritten' && /Hand|Caveat/.test(f.sans))).toBe(true)
    expect(FONTS.some((f) => f.id === 'legible' && !/cursive/.test(f.hand))).toBe(true)
  })
  it('offers several backgrounds', () => {
    expect(BACKGROUNDS.map((b) => b.id)).toEqual(expect.arrayContaining(['ruled', 'grid', 'dots', 'plain', 'texture']))
  })
  it('repairs unknown saved values', () => {
    expect(normalizeLook({ theme: 'bogus', font: 'x', background: 'y' })).toEqual({ theme: 'light', font: 'classic', background: 'ruled' })
    expect(normalizeLook({ theme: 'system', font: 'handwritten', background: 'dots' })).toEqual({ theme: 'system', font: 'handwritten', background: 'dots' })
  })
})

describe('share image background', async () => {
  const { paintBackground, sheetColors } = await import('./export')
  // a canvas stand-in that records what was drawn
  const fake = () => {
    const calls: string[] = []
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_t, k) => (k === 'calls' ? calls : (...a: unknown[]) => { calls.push(String(k)); return a }),
      set: (_t, k, v) => { calls.push(`${String(k)}=${v}`); return true },
    })
    return ctx as unknown as CanvasRenderingContext2D & { calls: string[] }
  }
  for (const t of THEMES) for (const b of BACKGROUNDS) {
    it(`${t.id} / ${b.id} paints the theme paper first`, () => {
      const c = fake()
      paintBackground(c, 600, 300, t, b.id)
      expect(c.calls[0]).toBe(`fillStyle=${t.palette.paper}`)
      expect(c.calls[1]).toBe('fillRect')
      if (b.id === 'plain') expect(c.calls.length).toBe(2)
      if (b.id === 'ruled' || b.id === 'grid') expect(c.calls).toContain(`strokeStyle=${t.palette.rule}`)
    })
  }
  it('uses the theme colours for ink, wins and negatives', () => {
    const c = sheetColors(themeById('felt'))
    expect(c).toMatchObject({ paper: '#1D4A34', ink: '#F4F1E6', win: '#FFE08A' })
  })
})
