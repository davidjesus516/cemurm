import { describe, expect, it } from 'vitest'
import { gigCountdown, gigScheduleLabel, nextGig } from './countdown.js'

const NOW = new Date('2026-11-30T12:00:00Z')
const gig = (id, scheduledAt, status = 'confirmed') => ({ id, name: id, scheduledAt, status })

describe('nextGig', () => {
  it('picks the earliest upcoming planned or confirmed gig', () => {
    const result = nextGig(
      [
        gig('later', '2026-12-10T20:00:00Z'),
        gig('sooner', '2026-12-02T20:00:00Z'),
        gig('draft', '2026-12-01T20:00:00Z', 'planned'),
      ],
      NOW,
    )
    expect(result?.id).toBe('draft')
  })

  it('skips past, completed, cancelled and invalid rows', () => {
    const result = nextGig(
      [
        gig('past', '2026-11-29T20:00:00Z'),
        gig('done', '2026-12-01T20:00:00Z', 'completed'),
        gig('cancelled', '2026-12-01T20:00:00Z', 'cancelled'),
        { id: 'broken', status: 'confirmed', scheduledAt: 'not-a-date' },
        gig('real', '2026-12-03T20:00:00Z'),
      ],
      NOW,
    )
    expect(result?.id).toBe('real')
  })

  it('treats a gig starting exactly now as next, and returns null with none', () => {
    expect(nextGig([gig('now', NOW.toISOString())], NOW)?.id).toBe('now')
    expect(nextGig([], NOW)).toBeNull()
    expect(nextGig(undefined, NOW)).toBeNull()
  })
})

describe('gigCountdown', () => {
  const at = (iso) => gigCountdown(iso, NOW)

  it('counts minutes, hours and days in the unit that reads at a glance', () => {
    expect(at('2026-11-30T12:00:30Z')).toBe('Starting now')
    expect(at('2026-11-30T12:25:00Z')).toBe('In 25 min')
    expect(at('2026-11-30T15:00:00Z')).toBe('In 3 hours')
    expect(at('2026-11-30T14:00:00Z')).toBe('In 2 hours')
    expect(at('2026-12-01T13:00:00Z')).toBe('Tomorrow')
    expect(at('2026-12-05T12:00:00Z')).toBe('In 5 days')
    expect(at('2026-12-21T12:00:00Z')).toBe('In 3 weeks')
  })

  it('is null for a past or unparseable date', () => {
    expect(at('2026-11-30T11:59:00Z')).toBeNull()
    expect(at('nope')).toBeNull()
  })
})

describe('gigScheduleLabel', () => {
  it('formats a real date and degrades to an empty string', () => {
    expect(gigScheduleLabel('2026-12-05T20:00:00Z')).toMatch(/\d/)
    expect(gigScheduleLabel('nope')).toBe('')
  })
})
