import { useEffect, useState } from 'react'
import { useAuth } from '../../../app/providers/useAuth.jsx'
import * as gigsRepo from '../../../data/repositories/gigs.js'
import { nextGig } from '../../../domain/gigs/countdown.js'

// The card is an addition to the home, never a reason for it to fail: a read
// that cannot be served (offline with no cache, RLS surprise) hides the card
// instead of surfacing an error on the dashboard.
export function useNextGig() {
  const { user } = useAuth()
  const [state, setState] = useState({ loading: true, gig: null, venueName: null })

  useEffect(() => {
    let active = true
    if (!user) {
      setState({ loading: false, gig: null, venueName: null })
      return () => {
        active = false
      }
    }

    async function load() {
      try {
        const list = await gigsRepo.listGigs(user.id)
        const gig = nextGig(list)
        let venueName = null
        if (gig?.venueId) {
          try {
            const venues = await gigsRepo.listVenues(user.id)
            venueName = venues.find((venue) => venue.id === gig.venueId)?.name ?? null
          } catch {
            venueName = null
          }
        }
        if (active) setState({ loading: false, gig, venueName })
      } catch {
        if (active) setState({ loading: false, gig: null, venueName: null })
      }
    }

    let unsubscribe = null
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    load()
    // Realtime: the table is in the `supabase_realtime` publication
    // (0053_gig_realtime.sql), so a gig created or changed on another device
    // re-reads this card without a manual refresh.
    gigsRepo
      .subscribeGigs(user.id, () => {
        if (active) load()
      })
      .then((stop) => {
        if (active) unsubscribe = stop
        else stop()
      })
      .catch(() => {})

    // Realtime is the fast path; these are the ones that survive a locked
    // phone, a reconnect, or a project where realtime is unavailable. A minute
    // is enough for a countdown card and costs one small read.
    const timer = setInterval(refreshIfVisible, 60000)
    document.addEventListener('visibilitychange', refreshIfVisible)
    window.addEventListener('online', refreshIfVisible)

    return () => {
      active = false
      unsubscribe?.()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshIfVisible)
      window.removeEventListener('online', refreshIfVisible)
    }
  }, [user])

  return state
}
