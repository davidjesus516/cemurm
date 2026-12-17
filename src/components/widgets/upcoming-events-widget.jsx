/* eslint-disable react/prop-types */
import { Link } from "react-router-dom"

import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { WidgetCard } from "./widget-card"

/**
 * The user's next gigs, already filtered and sorted by the caller.
 *
 * @param {{ events?: Array<{ id: string, date: string, title: string, venue?: string }>, loading?: boolean }} props
 */
export function UpcomingEventsWidget({ events = [], loading = false }) {
  const next = events.slice(0, 3)

  if (loading) {
    return (
      <WidgetCard title="Upcoming events">
        <ul className="space-y-2">
          {[1, 2, 3].map((i) => (
            <li key={i} className="flex items-center gap-2 py-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-20" />
            </li>
          ))}
        </ul>
      </WidgetCard>
    )
  }

  if (next.length === 0) {
    return (
      <WidgetCard title="Upcoming events">
        <EmptyState
          title="No events scheduled"
          description="Your upcoming gigs and rehearsals will appear here."
          action={
            <Link
              to="/gigs"
              className="text-sm font-medium text-cem-amber hover:underline"
            >
              Plan a gig
            </Link>
          }
        />
      </WidgetCard>
    )
  }

  return (
    <WidgetCard title="Upcoming events">
      <ul className="divide-y divide-cem-elevated">
        {next.map((event) => (
          <li key={event.id} className="flex items-center gap-2 px-3 py-2">
            <span className="text-xs text-cem-secondary">{event.date}</span>
            <Link
              to={`/gigs/${event.id}`}
              className="flex-1 text-sm text-cem-text hover:text-cem-amber"
            >
              {event.title}
            </Link>
            {event.venue && (
              <span className="text-xs text-cem-secondary-elevated">
                {event.venue}
              </span>
            )}
          </li>
        ))}
      </ul>
      <Link
        to="/gigs"
        className="mt-3 block text-sm font-medium text-cem-amber hover:underline"
      >
        View all gigs
      </Link>
    </WidgetCard>
  )
}
