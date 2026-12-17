/**
 * Pure shapes behind the dashboard widgets. Kept out of `Home.jsx` so the
 * ranking and the date filter can be tested without a DOM: `pnpm test` runs in
 * the node tier and the project has no jsdom.
 */

/**
 * Songs ranked by how many of the user's setlists include them.
 *
 * There is no play counter in the schema, so this is the honest "used" signal:
 * appearances. Ties break by title so the order is stable between renders.
 *
 * @param {Array<{ songs?: Array<{ id: string, title: string }> }>} setlists
 * @param {number} [limit]
 * @returns {Array<{ id: string, title: string, count: number }>}
 */
export function rankMostUsedSongs(setlists, limit = 5) {
  /** @type {Map<string, { id: string, title: string, count: number }>} */
  const counts = new Map()
  for (const setlist of setlists || []) {
    for (const song of setlist?.songs || []) {
      const entry = counts.get(song.id) || { id: song.id, title: song.title, count: 0 }
      entry.count += 1
      counts.set(song.id, entry)
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
    .slice(0, limit)
}

/**
 * Gigs that have not happened yet, soonest first, with the display fields the
 * widget needs. `now` is injected so the test does not depend on the clock.
 *
 * @param {Array<{ id: string, name: string, scheduledAt: string, status: string, venueId: string | null }>} gigs
 * @param {Array<{ id: string, name: string }>} venues
 * @param {{ now?: number, limit?: number, locale?: string }} [options]
 * @returns {Array<{ id: string, date: string, title: string, venue: string }>}
 */
export function upcomingGigs(gigs, venues, { now = Date.now(), limit = 3, locale } = {}) {
  /** @type {Map<string, string>} */
  const venueNames = new Map((venues || []).map((venue) => [venue.id, venue.name]))
  return (gigs || [])
    .filter((gig) => gig.status !== 'cancelled' && Date.parse(gig.scheduledAt) >= now)
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
    .slice(0, limit)
    .map((gig) => ({
      id: gig.id,
      date: new Date(gig.scheduledAt).toLocaleDateString(locale, {
        month: 'short',
        day: 'numeric',
      }),
      title: gig.name,
      venue: venueNames.get(gig.venueId) || '',
    }))
}
