import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ChevronRight, Play } from 'lucide-react'
import { gigCountdown, gigScheduleLabel } from '../../../domain/gigs/countdown.js'
import { useNextGig } from '../hooks/useNextGig.js'

// Tier 2 surface: a compact, fully tappable strip above the dashboard grid.
// No cover image on purpose — on a phone this is the one thing that should be
// readable and actionable on the first screen, not another photograph to wait
// for. The primary action is Stage, because that is what a musician opens from
// the sofa the night before.
function NextGigCard() {
  const { loading, gig, venueName } = useNextGig()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(timer)
  }, [])

  if (loading) return null
  if (!gig) {
    return (
      <section
        aria-label="Next gig"
        className="flex items-center justify-between gap-3 rounded-cem-lg border border-dashed border-cem-elevated px-4 py-3"
      >
        <span>
          <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-cem-secondary">
            Next gig
          </span>
          <span className="mt-0.5 block text-[14px] text-cem-text">Nothing on the calendar</span>
        </span>
        <Link
          to="/gigs?new=1"
          className="inline-flex h-11 shrink-0 items-center rounded-cem-md border border-cem-elevated px-3 text-[13px] font-medium text-cem-text outline-none transition-colors duration-150 hover:border-cem-hover hover:bg-cem-elevated focus-visible:ring-2 focus-visible:ring-cem-amber/60"
        >
          Plan one
        </Link>
      </section>
    )
  }
  const countdown = gigCountdown(gig.scheduledAt, now)
  // A gig whose start time passed while the card was open stops being "next".
  if (!countdown) return null

  const setlistId = gig.setlistId
  return (
    <section
      aria-labelledby="next-gig-title"
      className="overflow-hidden rounded-cem-lg border border-cem-elevated bg-cem-surface sm:flex sm:items-center sm:gap-2 sm:py-2 sm:pr-2"
    >
      <Link
        to={`/gigs/${gig.id}`}
        className="group flex items-start justify-between gap-3 rounded-t-cem-lg px-4 pb-2 pt-3 outline-none transition-colors duration-150 hover:bg-cem-elevated/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cem-amber sm:flex-1 sm:rounded-cem-lg sm:py-1"
      >
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-cem-amber">
            <CalendarDays size={12} aria-hidden="true" />
            {countdown}
          </span>
          <h2
            id="next-gig-title"
            className="mt-1 truncate text-[17px] font-semibold leading-tight text-cem-text"
          >
            {gig.name}
          </h2>
          <span className="mt-0.5 block truncate text-[13px] text-cem-secondary">
            {gigScheduleLabel(gig.scheduledAt)}
            {venueName ? ` · ${venueName}` : ''}
          </span>
        </span>
        <ChevronRight
          size={18}
          aria-hidden="true"
          className="mt-1 shrink-0 text-cem-secondary transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none sm:hidden"
        />
      </Link>

      {/* 44 px actions, two equal columns: thumb-sized even at 320 px. If the
          gig has no setlist yet there is only one honest action. */}
      <div className="p-2 pt-1 sm:w-[19rem] sm:shrink-0 sm:p-0">
        {setlistId ? (
          <div className="grid grid-cols-2 gap-2">
            <Link
              to={`/setlists/${setlistId}`}
              className="flex h-11 items-center justify-center rounded-cem-sm border border-cem-elevated text-[13px] font-medium text-cem-text outline-none transition-colors duration-150 hover:border-cem-hover hover:bg-cem-elevated focus-visible:ring-2 focus-visible:ring-cem-amber/60 active:bg-cem-elevated"
            >
              Setlist
            </Link>
            <Link
              to={`/setlists/${setlistId}/stage`}
              className="flex h-11 items-center justify-center gap-1.5 rounded-cem-sm bg-cem-amber text-[13px] font-semibold text-cem-base outline-none transition-[transform,background-color] duration-150 hover:bg-cem-amber/90 focus-visible:ring-2 focus-visible:ring-cem-amber/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cem-surface active:scale-[0.98]"
            >
              <Play size={15} aria-hidden="true" />
              Stage
            </Link>
          </div>
        ) : (
          <Link
            to={`/gigs/${gig.id}`}
            className="flex h-11 items-center justify-center rounded-cem-sm bg-cem-amber text-[13px] font-semibold text-cem-base outline-none transition-[transform,background-color] duration-150 hover:bg-cem-amber/90 focus-visible:ring-2 focus-visible:ring-cem-amber/60 active:scale-[0.98]"
          >
            Open gig
          </Link>
        )}
      </div>
    </section>
  )
}

export default NextGigCard
