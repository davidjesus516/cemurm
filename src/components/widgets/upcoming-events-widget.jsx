import PropTypes from "prop-types"

import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { Button } from "@/components/ui/button"
import { CalendarIcon } from "lucide-react"
import { WidgetCard } from "./widget-card"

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
          icon={<CalendarIcon className="size-5" />}
          action={<Button asChild to="/setlists">View setlists</Button>}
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
            <span className="flex-1 text-sm text-cem-text">{event.title}</span>
            {event.venue && (
              <span className="text-xs text-cem-secondary-elevated">
                {event.venue}
              </span>
            )}
          </li>
        ))}
      </ul>
    </WidgetCard>
  )
}

UpcomingEventsWidget.propTypes = {
  events: PropTypes.arrayOf(PropTypes.object),
  loading: PropTypes.bool,
}
