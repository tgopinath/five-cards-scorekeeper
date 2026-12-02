import type { GameSnapshot } from './types'
import { cellKey, rankPlayers, ruleLabel, scoreMap, totals, winners } from './scoring'
import { fmtDate, plural } from './util'

const C = { paper: '#FFFEF7', rule: '#D8E5F0', margin: '#E7A6A6', ink: '#30343B', ink2: '#777777', accent: '#315D8A', hi: '#EAF2E8', win: '#3D7A4A', neg: '#B5483F' }

/** Draws the ruled-paper score sheet onto a canvas (crisp, no DOM screenshotting). */
export async function renderSheet(snap: GameSnapshot, scale = 2): Promise<HTMLCanvasElement> {
  try { await Promise.all([document.fonts.load('600 22px Caveat'), document.fonts.load('600 16px Inter'), document.fonts.load('800 16px Inter')]) } catch { /* fallback fonts */ }
  const { game, players, rounds } = snap
  const map = scoreMap(snap.scores)
  const tot = totals(players, snap.scores)
  const ranked = rankPlayers(players, tot, game.scoring_rule)
  const win = new Set(game.status === 'completed' || snap.scores.length ? winners(ranked).map((w) => w.game_player_id) : [])
  const rankOf = new Map(ranked.map((r) => [r.game_player_id, r.rank]))

  const ctx0 = document.createElement('canvas').getContext('2d')!
  ctx0.font = '600 17px Inter, system-ui, sans-serif'
  const nameW = Math.max(150, ...players.map((p) => ctx0.measureText(p.player_name).width + 64)) + 20
  const colW = 58, totW = 84, rowH = 40, headH = 128, theadH = 44, left = 56, footH = 56
  const W = Math.max(560, left + nameW + rounds.length * colW + totW + 32)
  const H = headH + theadH + players.length * rowH + footH

  const cv = document.createElement('canvas')
  cv.width = Math.ceil(W * scale); cv.height = Math.ceil(H * scale)
  const c = cv.getContext('2d')!
  c.scale(scale, scale)
  c.fillStyle = C.paper; c.fillRect(0, 0, W, H)
  // background ruling
  c.strokeStyle = C.rule; c.lineWidth = 1
  for (let y = 32; y < H; y += 32) { c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); c.stroke() }
  // red margin
  c.strokeStyle = C.margin; c.lineWidth = 2
  c.beginPath(); c.moveTo(left - 12, 0); c.lineTo(left - 12, H); c.stroke()

  // header
  c.fillStyle = C.ink2; c.font = '600 22px Caveat, cursive'
  c.fillText('GAME:', left, 44); c.fillText('DATE:', left, 80)
  c.fillStyle = C.ink; c.font = '700 28px Caveat, cursive'
  c.fillText(game.game_name || snap.group.group_name, left + 70, 44)
  c.fillText(fmtDate(game.game_date), left + 70, 80)
  c.fillStyle = C.ink2; c.font = '500 13px Inter, system-ui, sans-serif'
  c.fillText(`${snap.group.group_name} · ${ruleLabel[game.scoring_rule]} · ${game.status === 'completed' ? 'Final' : 'In progress'}`, left, 108)

  const y0 = headH
  const xName = left, xR = left + nameW, xT = xR + rounds.length * colW
  // column header
  c.fillStyle = C.paper; c.fillRect(0, y0, W, theadH)
  c.font = '600 22px Caveat, cursive'; c.fillStyle = C.ink2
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
    if (game.scoring_rule !== 'none') { c.fillStyle = C.ink2; c.font = '700 12px Inter, sans-serif'; c.fillText(String(rankOf.get(p.id) ?? ''), xName, mid) }
    c.fillStyle = C.ink; c.font = '650 17px Inter, system-ui, sans-serif'
    c.fillText(p.player_name, xName + 22, mid)
    c.textAlign = 'center'; c.font = '550 17px Inter, system-ui, sans-serif'
    rounds.forEach((r, j) => {
      const s = map.get(cellKey(r.id, p.id))
      if (s && s.score !== null) { c.fillStyle = s.score < 0 ? C.neg : C.ink; c.fillText(String(s.score), xR + j * colW + colW / 2, mid) }
    })
    c.textAlign = 'right'; c.font = '800 19px Inter, system-ui, sans-serif'; c.fillStyle = win.has(p.id) ? C.win : C.ink
    c.fillText(String(tot.get(p.id) ?? 0), xT + totW - 12, mid)
    c.textAlign = 'left'
  })
  // vertical lines
  const yb = y0 + theadH + players.length * rowH
  c.strokeStyle = C.margin; c.lineWidth = 2
  c.beginPath(); c.moveTo(xR - 8, y0); c.lineTo(xR - 8, yb); c.stroke()
  c.strokeStyle = C.ink; c.lineWidth = 1.5
  c.beginPath(); c.moveTo(xT + 0.5, y0); c.lineTo(xT + 0.5, yb); c.stroke()

  c.fillStyle = C.ink2; c.font = '500 12px Inter, sans-serif'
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
