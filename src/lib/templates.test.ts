import { describe, expect, it } from 'vitest'
import { TEMPLATES } from './templates'

describe('game templates', () => {
  it('have unique ids and names, a valid rule and a sensible end', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length)
    expect(new Set(TEMPLATES.map((t) => t.name)).size).toBe(TEMPLATES.length)
    for (const t of TEMPLATES) {
      expect(['lowest', 'highest', 'none']).toContain(t.rule)
      if (t.end) expect(t.end.value).toBeGreaterThan(0)
      expect(t.note.length).toBeGreaterThan(5)
    }
  })
  it('starts with the 5 Cards default', () => {
    expect(TEMPLATES[0]).toMatchObject({ id: 'five-cards', rule: 'lowest', end: null })
  })
})
