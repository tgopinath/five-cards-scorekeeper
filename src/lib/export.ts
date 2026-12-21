import type { GameSnapshot } from './types'
import { cellKey, rankPlayers, ruleLabel, scoreMap, totals, winners } from './scoring'
import { fmtDate, plural } from './util'
import { activeLook } from './settings'
import type { BackgroundId, Theme } from './themes'

type Look = ReturnType<typeof activeLook>

/** Canvas colours for a theme (the same palette the screen uses). */
export function sheetColors(t: Theme) {
  const p = t.palette
  return { paper: p.paper, rule: p.rule, margin: p.margin, ink: p.ink, ink2: p.ink2, accent: p.accent, hi: p.highlight, win: p.win, neg: p.danger }
}

/** Small seeded random so textures come out the same on every export. */
function rng(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646 }

/** Paints the chosen background (ruled, grid, dots, plain or the theme's texture) onto the sheet. */
export function paintBackground(c: CanvasRenderingContext2D, W: number, H: number, theme: Theme, bg: BackgroundId) {
  const C = sheetColors(theme)
  c.fillStyle = C.paper; c.fillRect(0, 0, W, H)
  if (bg === 'plain') return
  if (bg === 'texture' || theme.texture !== 'none') {
    const r = rng(42)
    c.save()
    switch (theme.texture) {
      case 'wood':
        for (let x = 0; x < W; x += 3 + r() * 9) { c.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.06})`; c.fillRect(x, 0, 1 + r() * 2, H) }
        break
      case 'kolam':
        c.strokeStyle = C.accent; c.globalAlpha = 0.09; c.lineWidth = 1.4
        for (let y = 0; y < H + 64; y += 64) for (let x = 0; x < W + 64; x += 64) {
          c.beginPath(); c.arc(x + 32, y + 32, 24, 0, Math.PI * 2); c.stroke()
          c.beginPath(); c.moveTo(x + 32, y + 18); c.lineTo(x + 46, y + 32); c.lineTo(x + 32, y + 46); c.lineTo(x + 18, y + 32); c.closePath(); c.stroke()
        }
        c.globalAlpha = 0.3; c.fillStyle = C.margin
        for (let y = 0; y < H + 64; y += 64) for (let x = 0; x < W + 64; x += 64) { c.beginPath(); c.arc(x + 32, y + 32, 2, 0, Math.PI * 2); c.arc(x, y, 2, 0, Math.PI * 2); c.fill() }
        break
      case 'sparkle':
        for (let i = 0; i < (W * H) / 2400; i++) { c.globalAlpha = 0.3 + r() * 0.3; c.fillStyle = r() < 0.75 ? C.accent : C.margin; c.beginPath(); c.arc(r() * W, r() * H, 0.8 + r() * 0.9, 0, Math.PI * 2); c.fill() }
        break
      case 'none':
        break
      default: { // grain, felt, chalk: fine specks
        const n = (W * H) / (theme.texture === 'grain' ? 90 : 40)
        c.fillStyle = theme.dark ? '#FFFFFF' : '#7A6A40'
        for (let i = 0; i < n; i++) { c.globalAlpha = (theme.texture === 'grain' ? 0.05 : 0.09) * r(); c.fillRect(r() * W, r() * H, 1, 1) }
      }
    }
    c.restore()
  }
  if (bg === 'texture') return
  c.strokeStyle = C.rule; c.lineWidth = 1
  if (bg === 'dots') {
    c.fillStyle = C.rule
    for (let y = 12; y < H; y += 24) for (let x = 12; x < W; x += 24) { c.beginPath(); c.arc(x, y, 1.4, 0, Math.PI * 2); c.fill() }
    return
  }
  for (let y = 32; y < H; y += 32) { c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); c.stroke() }
  if (bg === 'grid') for (let x = 32; x < W; x += 32) { c.beginPath(); c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, H); c.stroke() }
}

/** Draws the score sheet onto a canvas (crisp, no DOM screenshotting) in the device's chosen look. */
export async function renderSheet(snap: GameSnapshot, scale = 2, look: Look = activeLook()): Promise<HTMLCanvasElement> {
  const C = sheetColors(look.theme)
  const SANS = look.font.sans, HAND = look.font.hand
  const first = (f: string) => f.split(',')[0]
  try { await Promise.all([document.fonts.load(`600 22px ${first(HAND)}`), document.fonts.load(`600 16px ${first(SANS)}`), document.fonts.load(`800 16px ${first(SANS)}`)]) } catch { /* fallback fonts */ }
  const { game, players, rounds } = snap
  const map = scoreMap(snap.scores)
  const tot = totals(players, snap.scores)
  const ranked = rankPlayers(players, tot, game.scoring_rule)
  const win = new Set(game.status === 'completed' || snap.scores.length ? winners(ranked).map((w) => w.game_player_id) : [])
  const rankOf = new Map(ranked.map((r) => [r.game_player_id, r.rank]))

  const ctx0 = document.createElement('canvas').getContext('2d')!
  ctx0.font = `600 17px "BT Emoji", ${SANS}`
  const nameW = Math.max(150, ...players.map((p) => ctx0.measureText(p.player_name).width + 64)) + 20
  const colW = 58, totW = 84, rowH = 40, headH = 128, theadH = 44, left = 56, footH = 56
  const W = Math.max(560, left + nameW + rounds.length * colW + totW + 32)
  const H = headH + theadH + players.length * rowH + footH

  const cv = document.createElement('canvas')
  cv.width = Math.ceil(W * scale); cv.height = Math.ceil(H * scale)
  const c = cv.getContext('2d')!
  c.scale(scale, scale)
  paintBackground(c, W, H, look.theme, look.background)
  // red margin
  c.strokeStyle = C.margin; c.lineWidth = 2
  c.beginPath(); c.moveTo(left - 12, 0); c.lineTo(left - 12, H); c.stroke()

  // header
  c.fillStyle = C.ink2; c.font = `600 22px "BT Emoji", ${HAND}`
  c.fillText('GAME:', left, 44); c.fillText('DATE:', left, 80)
  c.fillStyle = C.ink; c.font = `700 28px "BT Emoji", ${HAND}`
  c.fillText(game.game_name || snap.group.group_name, left + 70, 44)
  c.fillText(fmtDate(game.game_date), left + 70, 80)
  c.fillStyle = C.ink2; c.font = `500 13px "BT Emoji", ${SANS}`
  c.fillText(`${snap.group.group_name} · ${ruleLabel[game.scoring_rule]} · ${game.status === 'completed' ? 'Final' : 'In progress'}`, left, 108)

  const y0 = headH
  const xName = left, xR = left + nameW, xT = xR + rounds.length * colW
  // column header
  c.fillStyle = C.paper; c.fillRect(0, y0, W, theadH)
  c.font = `600 22px "BT Emoji", ${HAND}`; c.fillStyle = C.ink2
  c.fillText('Player', xName, y0 + 29)
  c.fillStyle = C.accent; c.textAlign = 'center'
  rounds.forEach((r, i) => c.fillText(`R${r.round_number}`, xR + i * colW + colW / 2, y0 + 29))
  c.fillStyle = C.ink; c.textAlign = 'right'; c.fillText('Total', xT + totW - 12, y0 + 29)
  c.textAlign = 'left'
  c.strokeStyle = C.rule; c.lineWidth = 2
  c.beginPath(); c.moveTo(0, y0 + theadH); c.lineTo(W, y0 + theadH); c.stroke()

  players.forEach((p, i) => {
    const y = y0 + theadH + i * rowH
    c.fillStyle = win.has(p.id) ? C.hi : C.paper
    c.fillRect(0, y + 1, W, rowH - 1)
    c.strokeStyle = C.rule; c.lineWidth = 1
    c.beginPath(); c.moveTo(0, y + rowH + 0.5); c.lineTo(W, y + rowH + 0.5); c.stroke()
    const mid = y + rowH / 2 + 6
    if (game.scoring_rule !== 'none') { c.fillStyle = C.ink2; c.font = `700 12px "BT Emoji", ${SANS}`; c.fillText(String(rankOf.get(p.id) ?? ''), xName, mid) }
    c.fillStyle = C.ink; c.font = `650 17px "BT Emoji", ${SANS}`
    c.fillText(p.player_name, xName + 22, mid)
    c.textAlign = 'center'; c.font = `550 17px "BT Emoji", ${SANS}`
    rounds.forEach((r, j) => {
      const s = map.get(cellKey(r.id, p.id))
      if (s && s.score !== null) { c.fillStyle = s.score < 0 ? C.neg : C.ink; c.fillText(String(s.score), xR + j * colW + colW / 2, mid) }
    })
    c.textAlign = 'right'; c.font = `800 19px "BT Emoji", ${SANS}`; c.fillStyle = win.has(p.id) ? C.win : C.ink
    c.fillText(String(tot.get(p.id) ?? 0), xT + totW - 12, mid)
    c.textAlign = 'left'
  })
  // vertical lines
  const yb = y0 + theadH + players.length * rowH
  c.strokeStyle = C.margin; c.lineWidth = 2
  c.beginPath(); c.moveTo(xR - 8, y0); c.lineTo(xR - 8, yb); c.stroke()
  c.strokeStyle = C.ink; c.lineWidth = 1.5
  c.beginPath(); c.moveTo(xT + 0.5, y0); c.lineTo(xT + 0.5, yb); c.stroke()

  c.fillStyle = C.ink2; c.font = `500 12px "BT Emoji", ${SANS}`
  const w = winners(ranked)
  const foot = game.scoring_rule !== 'none' && snap.scores.length && w.length ? `Winner: ${w.map((x) => x.player_name).join(' & ')}  ·  ` : ''
  c.fillText(`${foot}${plural(rounds.length, 'round')} · ${plural(players.length, 'player')} · 5 Cards Scorekeeper`, left, yb + 32)
  return cv
}

const fileBase = (snap: GameSnapshot) => `5cards-${(snap.game.game_name || snap.group.group_name).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${snap.game.game_date}`

async function deliver(blob: Blob, name: string, title: string) {
  const file = new File([blob], name, { type: blob.type })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return 'shared' } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled' }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  return 'downloaded'
}

export async function exportImage(snap: GameSnapshot) {
  const cv = await renderSheet(snap)
  const blob = await new Promise<Blob>((res) => cv.toBlob((b) => res(b!), 'image/png'))
  return deliver(blob, `${fileBase(snap)}.png`, 'Score sheet')
}

export async function exportPdf(snap: GameSnapshot) {
  const [{ jsPDF }, cv] = await Promise.all([import('jspdf'), renderSheet(snap)])
  const w = cv.width / 2, h = cv.height / 2
  const pdf = new jsPDF({ orientation: w > h ? 'landscape' : 'portrait', unit: 'pt', format: [w + 40, h + 40] })
  pdf.addImage(cv.toDataURL('image/png'), 'PNG', 20, 20, w, h)
  return deliver(pdf.output('blob'), `${fileBase(snap)}.pdf`, 'Score sheet')
}

export function resultsText(snap: GameSnapshot) {
  const tot = totals(snap.players, snap.scores)
  const ranked = rankPlayers(snap.players, tot, snap.game.scoring_rule)
  const lines = ranked.map((r) => `${r.rank ? r.rank + '. ' : '• '}${r.player_name} — ${r.total}`)
  const w = winners(ranked)
  return [
    `🃏 ${snap.game.game_name || snap.group.group_name} · ${fmtDate(snap.game.game_date)}`,
    snap.game.scoring_rule !== 'none' && w.length ? `🏆 Winner: ${w.map((x) => x.player_name).join(' & ')}` : '',
    '', ...lines, '', `${plural(snap.rounds.length, 'round')} · kept with 5 Cards Scorekeeper`,
  ].filter((l, i) => l !== '' || i > 1).join('\n')
}
