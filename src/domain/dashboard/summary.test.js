import { describe, expect, it } from 'vitest'
import { rankMostUsedSongs, upcomingGigs } from './summary.js'

describe('rankMostUsedSongs', () => {
  it('counts appearances across setlists, not songs listed once', () => {
    const setlists = [
      { songs: [{ id: 'a', title: 'Amazing Grace' }, { id: 'b', title: 'Be Thou My Vision' }] },
      { songs: [{ id: 'a', title: 'Amazing Grace' }] },
      { songs: [{ id: 'c', title: 'Come Thou Fount' }, { id: 'a', title: 'Amazing Grace' }] },
    ]

    expect(rankMostUsedSongs(setlists)).toEqual([
      { id: 'a', title: 'Amazing Grace', count: 3 },
      { id: 'b', title: 'Be Thou My Vision', count: 1 },
      { id: 'c', title: 'Come Thou Fount', count: 1 },
    ])
  })

  it('breaks ties by title and respects the limit', () => {
    const setlists = [
      { songs: [{ id: 'z', title: 'Zion' }, { id: 'y', title: 'Abba' }] },
    ]

    expect(rankMostUsedSongs(setlists, 1)).toEqual([{ id: 'y', title: 'Abba', count: 1 }])
  })

  it('returns nothing for no setlists, and tolerates setlists without songs', () => {
    expect(rankMostUsedSongs([])).toEqual([])
    expect(rankMostUsedSongs([{}, { songs: [] }])).toEqual([])
    expect(rankMostUsedSongs(undefined)).toEqual([])
  })
})

describe('upcomingGigs', () => {
  const now = Date.parse('2026-12-11T12:00:00Z')
  const venues = [{ id: 'v1', name: 'Main Hall' }]

  it('drops cancelled and past gigs, sorts soonest first, and resolves venues', () => {
    const gigs = [
      { id: 'past', name: 'Last week', scheduledAt: '2026-12-04T19:00:00Z', status: 'planned', venueId: 'v1' },
      { id: 'cancelled', name: 'Called off', scheduledAt: '2026-12-20T19:00:00Z', status: 'cancelled', venueId: 'v1' },
      { id: 'later', name: 'Christmas Eve', scheduledAt: '2026-12-24T19:00:00Z', status: 'confirmed', venueId: 'v1' },
      { id: 'sooner', name: 'Sunday Service', scheduledAt: '2026-12-13T09:00:00Z', status: 'planned', venueId: null },
    ]

    const result = upcomingGigs(gigs, venues, { now, locale: 'en-US' })

    expect(result.map((gig) => gig.id)).toEqual(['sooner', 'later'])
    expect(result[0]).toEqual({ id: 'sooner', date: 'Dec 13', title: 'Sunday Service', venue: '' })
    expect(result[1].venue).toBe('Main Hall')
  })

  it('respects the limit', () => {
    const gigs = [
      { id: '1', name: 'One', scheduledAt: '2026-12-12T09:00:00Z', status: 'planned', venueId: null },
      { id: '2', name: 'Two', scheduledAt: '2026-12-13T09:00:00Z', status: 'planned', venueId: null },
    ]

    expect(upcomingGigs(gigs, [], { now, limit: 1 })).toHaveLength(1)
  })
})
