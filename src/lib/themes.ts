/**
 * Looks: colour themes, font sets and backgrounds.
 *
 * Pure data + helpers (no DOM), so the same values drive the CSS variables on screen,
 * the score chart's pen colours and the canvas used for share images / PDFs.
 */

export type ThemeId = 'light' | 'dark' | 'felt' | 'kolam' | 'festival' | 'wood' | 'chalk' | 'contrast'
export type FontId = 'classic' | 'handwritten' | 'rounded' | 'legible'
export type BackgroundId = 'ruled' | 'grid' | 'dots' | 'plain' | 'texture'
export type TextureKind = 'grain' | 'felt' | 'kolam' | 'sparkle' | 'wood' | 'chalk' | 'none'

export interface Palette {
  paper: string; paper2: string; sheet: string
  rule: string; margin: string; line: string
  ink: string; ink2: string; ink3: string
  accent: string; accentInk: string; accentSoft: string
  highlight: string; win: string; danger: string; dangerSoft: string
  pencil: string; scrim: string
}

export interface Theme {
  id: ThemeId
  name: string
  blurb: string
  dark: boolean
  palette: Palette
  /** pen colours for the score chart, readable on `paper` */
  pens: string[]
  texture: TextureKind
  /** extra CSS variables (for example a stronger focus ring) */
  extra?: Record<string, string>
}

const P = (p: Palette) => p

export const THEMES: Theme[] = [
  {
    id: 'light', name: 'Paper notebook', blurb: 'Cream ruled paper, blue ink', dark: false, texture: 'grain',
    palette: P({ paper: '#FFFEF7', paper2: '#FBF8EC', sheet: '#FFFEF9', rule: '#D8E5F0', margin: '#E7A6A6', line: '#E4E0D2', ink: '#30343B', ink2: '#6B6B6B', ink3: '#A3A6AA', accent: '#315D8A', accentInk: '#FFFFFF', accentSoft: '#E6EEF6', highlight: '#EAF2E8', win: '#3A7547', danger: '#B5483F', dangerSoft: '#F8E7E4', pencil: '#E9B949', scrim: 'rgba(48, 52, 59, 0.32)' }),
    pens: ['#315D8A', '#C0392B', '#2E8B57', '#8E44AD', '#D35400', '#16A085', '#7F6000', '#B03A6F', '#2C3E50', '#5D6D7E'],
  },
  {
    id: 'dark', name: 'Dark notebook', blurb: 'Easy on the eyes at night', dark: true, texture: 'grain',
    palette: P({ paper: '#1E2228', paper2: '#23282F', sheet: '#23282F', rule: '#2F3944', margin: '#7A4447', line: '#333A42', ink: '#E8E4D8', ink2: '#A3A39C', ink3: '#6E716F', accent: '#8DB3DA', accentInk: '#14202C', accentSoft: '#26313D', highlight: '#263A2C', win: '#8CCB98', danger: '#E58A80', dangerSoft: '#3A2624', pencil: '#E9B949', scrim: 'rgba(0, 0, 0, 0.5)' }),
    pens: ['#8DB3DA', '#F08A7E', '#7DD3A0', '#C9A0F0', '#F5B26B', '#5FD3C4', '#E8D36A', '#F28DBF', '#B0BEC5', '#A5D6A7'],
  },
  {
    id: 'felt', name: 'Green felt table', blurb: 'Card-table baize with gold trim', dark: true, texture: 'felt',
    palette: P({ paper: '#1D4A34', paper2: '#22553C', sheet: '#22553C', rule: '#2C6446', margin: '#C9A227', line: '#2F5E45', ink: '#F4F1E6', ink2: '#C5D5CA', ink3: '#8FA898', accent: '#F2C14E', accentInk: '#1A2E22', accentSoft: '#2B5E42', highlight: '#2E6A48', win: '#FFE08A', danger: '#FFA596', dangerSoft: '#4A2F2A', pencil: '#F2C14E', scrim: 'rgba(0, 0, 0, 0.5)' }),
    pens: ['#FFE08A', '#FFFFFF', '#FF9E8A', '#9AD8FF', '#E3B5FF', '#B8F28C', '#FFB55E', '#7FF0D8', '#F6A6D2', '#D9D9D9'],
  },
  {
    id: 'kolam', name: 'Kolam', blurb: 'Rice-flour patterns, kumkum red', dark: false, texture: 'kolam',
    palette: P({ paper: '#FBF3E4', paper2: '#F5E8D0', sheet: '#FFF9EE', rule: '#EAD7B5', margin: '#E0A030', line: '#E8D6B6', ink: '#3A2418', ink2: '#6B4E3D', ink3: '#A98E79', accent: '#A8322D', accentInk: '#FFFFFF', accentSoft: '#F6E0D4', highlight: '#F3E6C4', win: '#266830', danger: '#B3261E', dangerSoft: '#F9E0DC', pencil: '#E0A030', scrim: 'rgba(58, 36, 24, 0.35)' }),
    pens: ['#A8322D', '#2F7A3B', '#1F5F8B', '#B26B00', '#7B3F99', '#0E7C7B', '#8C5A3C', '#C2185B', '#3A2418', '#556B2F'],
  },
  {
    id: 'festival', name: 'Festival lights', blurb: 'Deep plum with marigold sparkle', dark: true, texture: 'sparkle',
    palette: P({ paper: '#2A1638', paper2: '#331C44', sheet: '#331C44', rule: '#45285A', margin: '#E8508A', line: '#4A2C5E', ink: '#FFF4E0', ink2: '#D9C3DF', ink3: '#9C83A8', accent: '#FFB627', accentInk: '#2A1638', accentSoft: '#47285C', highlight: '#4A2A55', win: '#FFD166', danger: '#FF8FA3', dangerSoft: '#4A1F33', pencil: '#FFB627', scrim: 'rgba(0, 0, 0, 0.55)' }),
    pens: ['#FFB627', '#FF6FA8', '#6FE3FF', '#B8F28C', '#FFFFFF', '#C79BFF', '#FF9F6B', '#7FF0D8', '#FFE08A', '#F0A6FF'],
  },
  {
    id: 'wood', name: 'Wooden table', blurb: 'Warm walnut and cream chalk', dark: true, texture: 'wood',
    palette: P({ paper: '#4A2F1D', paper2: '#553722', sheet: '#553722', rule: '#654129', margin: '#D89A55', line: '#664229', ink: '#FBEBD3', ink2: '#E3CBAD', ink3: '#B0916F', accent: '#F4B860', accentInk: '#2E1C10', accentSoft: '#654128', highlight: '#674A24', win: '#C6EC8C', danger: '#FFA99B', dangerSoft: '#5A2B22', pencil: '#F4B860', scrim: 'rgba(0, 0, 0, 0.5)' }),
    pens: ['#F4B860', '#FFFFFF', '#9AD8FF', '#C6EC8C', '#FF9E8A', '#E3B5FF', '#7FF0D8', '#FFD9A0', '#F6A6D2', '#D9D9D9'],
  },
  {
    id: 'chalk', name: 'Chalkboard', blurb: 'Slate board, chalk numbers', dark: true, texture: 'chalk',
    palette: P({ paper: '#2B3530', paper2: '#313C36', sheet: '#313C36', rule: '#3E4A43', margin: '#E8A0A0', line: '#404C45', ink: '#F1F1EA', ink2: '#C8CFC9', ink3: '#8D9790', accent: '#9AD1F5', accentInk: '#14262F', accentSoft: '#3A4A50', highlight: '#3B4C3F', win: '#B9F2A1', danger: '#FFA8A8', dangerSoft: '#4A3030', pencil: '#F5E79E', scrim: 'rgba(0, 0, 0, 0.5)' }),
    pens: ['#9AD1F5', '#FFFFFF', '#F5E79E', '#FFA8A8', '#B9F2A1', '#E3B5FF', '#FFC48A', '#7FF0D8', '#F6A6D2', '#D9D9D9'],
  },
  {
    id: 'contrast', name: 'High contrast', blurb: 'Black on white, bold lines', dark: false, texture: 'none',
    palette: P({ paper: '#FFFFFF', paper2: '#F2F2F2', sheet: '#FFFFFF', rule: '#767676', margin: '#B00020', line: '#000000', ink: '#000000', ink2: '#1F1F1F', ink3: '#4D4D4D', accent: '#0033A0', accentInk: '#FFFFFF', accentSoft: '#DCE6FF', highlight: '#FFF2A8', win: '#005A1F', danger: '#B00020', dangerSoft: '#FFE3E6', pencil: '#C77700', scrim: 'rgba(0, 0, 0, 0.6)' }),
    pens: ['#0033A0', '#B00020', '#005A1F', '#6A1B9A', '#8A4B00', '#00695C', '#000000', '#AD1457', '#37474F', '#4E342E'],
    extra: { '--focus': '0 0 0 3px #000000, 0 0 0 5px #FFFFFF' },
  },
]

export const FONTS: { id: FontId; name: string; blurb: string; sans: string; hand: string }[] = [
  { id: 'classic', name: 'Classic', blurb: 'Clean numbers, handwritten titles', sans: "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", hand: "'Caveat', 'Segoe Print', 'Bradley Hand', cursive" },
  { id: 'handwritten', name: 'Handwritten', blurb: 'Everything in pencil', sans: "'Patrick Hand', 'Segoe Print', 'Bradley Hand', cursive", hand: "'Caveat', 'Segoe Print', 'Bradley Hand', cursive" },
  { id: 'rounded', name: 'Rounded', blurb: 'Soft and friendly', sans: "'Nunito', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", hand: "'Caveat', 'Segoe Print', 'Bradley Hand', cursive" },
  { id: 'legible', name: 'Easy to read', blurb: 'Atkinson Hyperlegible, no script', sans: "'Atkinson Hyperlegible', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", hand: "'Atkinson Hyperlegible', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
]

export const BACKGROUNDS: { id: BackgroundId; name: string }[] = [
  { id: 'ruled', name: 'Ruled' },
  { id: 'grid', name: 'Grid' },
  { id: 'dots', name: 'Dots' },
  { id: 'plain', name: 'Plain' },
  { id: 'texture', name: 'Theme texture' },
]

export const themeById = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0]
export const fontById = (id: string) => FONTS.find((f) => f.id === id) ?? FONTS[0]
export const backgroundById = (id: string) => BACKGROUNDS.find((b) => b.id === id) ?? BACKGROUNDS[0]

/** 'system' follows the device: high contrast when it asks for more contrast, else dark or paper. */
export function resolveThemeId(choice: string, prefersDark: boolean, prefersMoreContrast = false): ThemeId {
  if (choice === 'system') return prefersMoreContrast ? 'contrast' : prefersDark ? 'dark' : 'light'
  return themeById(choice).id
}

/** CSS custom properties for a theme (set on <html>). */
export function themeVars(t: Theme): Record<string, string> {
  const p = t.palette
  return {
    '--paper': p.paper, '--paper-2': p.paper2, '--sheet': p.sheet,
    '--rule': p.rule, '--margin': p.margin, '--line': p.line,
    '--ink': p.ink, '--ink-2': p.ink2, '--ink-3': p.ink3,
    '--accent': p.accent, '--accent-ink': p.accentInk, '--accent-soft': p.accentSoft,
    '--highlight': p.highlight, '--win': p.win, '--danger': p.danger, '--danger-soft': p.dangerSoft,
    '--pencil': p.pencil, '--scrim': p.scrim,
    '--texture': textureCss(t),
    ...(t.extra ?? {}),
  }
}

const svg = (s: string) => `url("data:image/svg+xml;utf8,${s.replace(/#/g, '%23').replace(/"/g, "'")}")`

/** The theme's own background texture as a CSS background-image. */
export function textureCss(t: Theme): string {
  const p = t.palette
  switch (t.texture) {
    case 'felt':
    case 'chalk':
    case 'grain': {
      const a = t.texture === 'grain' ? 0.035 : t.texture === 'felt' ? 0.12 : 0.09
      const v = t.dark ? '1 1 1' : '0.5 0.45 0.3'
      const [r, g, b] = v.split(' ')
      return svg(`<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140"><filter id="n"><feTurbulence baseFrequency="${t.texture === 'felt' ? 1.2 : 0.9}" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  0 0 0 ${a} 0"/></filter><rect width="140" height="140" filter="url(#n)"/></svg>`)
    }
    case 'kolam':
      return svg(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><g fill="none" stroke="${p.accent}" stroke-opacity=".09" stroke-width="1.4"><path d="M32 8 C44 8 56 20 56 32 C56 44 44 56 32 56 C20 56 8 44 8 32 C8 20 20 8 32 8 Z"/><path d="M32 18 L46 32 L32 46 L18 32 Z"/></g><g fill="${p.margin}" fill-opacity=".3"><circle cx="32" cy="32" r="2"/><circle cx="0" cy="0" r="2"/><circle cx="64" cy="0" r="2"/><circle cx="0" cy="64" r="2"/><circle cx="64" cy="64" r="2"/></g></svg>`)
    case 'sparkle':
      return svg(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><g fill="${p.accent}"><circle cx="14" cy="22" r="1.4" fill-opacity=".55"/><circle cx="78" cy="10" r="1" fill-opacity=".4"/><circle cx="104" cy="64" r="1.6" fill-opacity=".5"/><circle cx="40" cy="92" r="1.2" fill-opacity=".45"/><circle cx="66" cy="54" r="0.9" fill-opacity=".35"/></g><g fill="${p.margin}"><circle cx="96" cy="104" r="1.2" fill-opacity=".45"/><circle cx="24" cy="62" r="0.9" fill-opacity=".4"/></g></svg>`)
    case 'wood':
      return `repeating-linear-gradient(92deg, rgba(0,0,0,0.07) 0 2px, transparent 2px 11px, rgba(255,255,255,0.03) 11px 13px, transparent 13px 29px), repeating-linear-gradient(88deg, transparent 0 60px, rgba(0,0,0,0.06) 60px 64px, transparent 64px 140px)`
    default:
      return 'none'
  }
}

/* ───── contrast maths (WCAG 2.x) ───── */
function lin(c: number) { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
export function luminance(hex: string) {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16)
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}
