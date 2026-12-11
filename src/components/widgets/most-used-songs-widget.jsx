/* eslint-disable react/prop-types */
import { Link } from "react-router-dom"

import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { WidgetCard } from "./widget-card"

/**
 * Songs ranked by how many of the user's setlists include them.
 *
 * The schema has no play counter, so the count is honest about what it
 * measures: setlist appearances, not plays. The previous version sliced the
 * five most recently created songs and printed `0×` next to each one, which
 * looked like usage data and was not.
 *
 * @param {{ songs?: Array<{ id: string, title: string, count: number }>, loading?: boolean }} props
 */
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
          title="No songs in a setlist yet"
          description="Add songs to a setlist and they will appear here ranked by use."
          action={
            <Link
              to="/songs"
              className="text-sm font-medium text-cem-amber hover:underline"
            >
              View all songs
            </Link>
          }
        />
      </WidgetCard>
    )
  }

  return (
    <WidgetCard title="Most used songs">
      <ul className="divide-y divide-cem-elevated">
        {top.map((song) => (
          <li key={song.id} className="flex items-center justify-between px-3 py-2">
            <Link
              to={`/songs/${song.id}`}
              className="flex-1 text-sm text-cem-text hover:text-cem-amber"
            >
              {song.title}
            </Link>
            <span className="text-xs font-medium text-cem-secondary">
              {song.count} {song.count === 1 ? "setlist" : "setlists"}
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
