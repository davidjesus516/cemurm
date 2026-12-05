import PropTypes from "prop-types"

import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { Button } from "@/components/ui/button"
import { ClockIcon } from "lucide-react"
import { WidgetCard } from "./widget-card"

export function PracticeHoursWidget({ hours = 0, loading = false }) {
  if (loading) {
    return (
      <WidgetCard title="Practice hours this month">
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-4 w-24" />
        </div>
      </WidgetCard>
    )
  }

  if (hours <= 0) {
    return (
      <WidgetCard title="Practice hours this month" subtitle="0h this month">
        <EmptyState
          title="No practice data yet"
          description="Start your first session to track practice time."
          icon={<ClockIcon className="size-5" />}
          action={<Button asChild to="/practice">Start first session</Button>}
        />
      </WidgetCard>
    )
  }

  return (
    <WidgetCard title="Practice hours this month" subtitle={`${hours}h this month`}>
      <div className="flex items-center justify-between mt-2">
        <span className="text-sm font-medium text-cem-text">Trend this month</span>
        <span className="text-xs text-cem-text">▲ steady</span>
      </div>
      <Button
        asChild
        className="mt-3 w-full"
        to="/practice"
      >
        Start first session
      </Button>
    </WidgetCard>
  )
}

PracticeHoursWidget.propTypes = {
  hours: PropTypes.number,
  loading: PropTypes.bool,
}
