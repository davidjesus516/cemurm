import { Link } from "react-router-dom"
import PropTypes from "prop-types"

import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { Button } from "@/components/ui/button"
import { WidgetCard } from "./widget-card"

export function MostUsedSongsWidget({ songs = [], loading = false }) {
  const top = songs.slice(0, 5)

  if (loading) {
    return (
      <WidgetCard title="Most used songs">
        <ul className="divide-y divide-cem-elevated space-y-2">
          {[1, 2, 3].map((i) => (
            <li key={i} className="flex items-center gap-2 py-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-4 w-16" />
            </li>
          ))}
        </ul>
      </WidgetCard>
    )
  }

  if (top.length === 0) {
    return (
      <WidgetCard title="Most used songs">
        <EmptyState
          title="No songs yet"
          description="Add your first song and it will appear here ranked by plays."
          action={<Button asChild to="/songs">View all</Button>}
        />
      </WidgetCard>
    )
  }

  return (
    <WidgetCard title="Most used songs">
      <ul className="divide-y divide-cem-elevated">
        {top.map((song) => (
          <li
            key={song.id}
            className="flex items-center justify-between px-3 py-2 cursor-pointer hover:text-cem-amber transition-colors"
          >
            <Link to={`/songs/${song.id}`} className="flex-1 text-sm text-cem-text">
              {song.title}
            </Link>
            <span className="text-xs font-medium text-cem-secondary">
              {song.playCount ?? 0}×
            </span>
          </li>
        ))}
      </ul>
      <Link
        to="/songs"
        className="mt-3 block text-sm font-medium text-cem-amber hover:underline"
      >
        View all
      </Link>
    </WidgetCard>
  )
}

MostUsedSongsWidget.propTypes = {
  songs: PropTypes.arrayOf(PropTypes.object),
  loading: PropTypes.bool,
}
