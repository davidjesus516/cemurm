// The home's "next gig" card needs two facts and nothing else: which gig is
// next, and how far away it is. Both are pure so the card can stay a view and
// the clock can tick without touching the repository.

const UPCOMING = new Set(['planned', 'confirmed'])

/**
 * The earliest planned or confirmed gig that has not started yet.
 * @param {Array<{ status?: string, scheduledAt?: string }>} gigs
 * @param {Date | number | string} [now]
 * @returns {{ status?: string, scheduledAt?: string } | null}
 */
export function nextGig(gigs, now = new Date()) {
  const current = new Date(now).getTime()
  if (!Number.isFinite(current) || !Array.isArray(gigs)) return null

  let best = null
  let bestAt = Infinity
  for (const gig of gigs) {
    if (!gig || !UPCOMING.has(gig.status)) continue
    const at = Date.parse(gig.scheduledAt ?? '')
    if (!Number.isFinite(at) || at < current) continue
    if (at < bestAt) {
      best = gig
      bestAt = at
    }
  }
  return best
}

/**
 * A short countdown label. The absolute date is shown separately, so this
 * answers "how soon", not "when" — that keeps it readable at a glance on a
 * phone and testable without a locale.
 * @param {string | number | Date} scheduledAt
 * @param {Date | number | string} [now]
 * @returns {string | null} null for an invalid or past date
 */
export function gigCountdown(scheduledAt, now = new Date()) {
  const target = new Date(scheduledAt).getTime()
  const current = new Date(now).getTime()
  if (!Number.isFinite(target) || !Number.isFinite(current)) return null

  const minutes = Math.floor((target - current) / 60000)
  if (minutes < 0) return null
  if (minutes < 1) return 'Starting now'
  if (minutes < 60) return `In ${minutes} min`

  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)
  if (days === 0) return `In ${hours} ${hours === 1 ? 'hour' : 'hours'}`
  if (days === 1) return 'Tomorrow'
  if (days < 14) return `In ${days} days`
  const weeks = Math.floor(days / 7)
  return `In ${weeks} ${weeks === 1 ? 'week' : 'weeks'}`
}

/**
 * "Sat, Nov 30 · 20:00" in the device's locale. Kept out of `gigCountdown`
 * because Intl output is not stable across environments.
 * @param {string | number | Date} scheduledAt
 * @returns {string}
 */
export function gigScheduleLabel(scheduledAt) {
  const date = new Date(scheduledAt)
  if (Number.isNaN(date.getTime())) return ''
  const day = date.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return `${day} · ${time}`
}
