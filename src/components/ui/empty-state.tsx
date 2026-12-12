import { cn } from "@/lib/utils"

interface EmptyStateProps {
  title: string
  description?: string
  action?: React.ReactNode
  icon?: React.ReactNode
  className?: string
}

function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "mt-8 flex flex-col items-center gap-3 text-center",
        className
      )}
    >
      {icon && (
        <div
          data-slot="empty-state-icon"
          className="flex size-16 items-center justify-center rounded-full bg-cem-surface p-2 text-cem-secondary-elevated"
        >
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-cem-text">{title}</h3>
      {description && (
        <p className="text-sm text-cem-secondary-elevated leading-snug">
          {description}
        </p>
      )}
      {action && (
        <div data-slot="empty-state-action" className="mt-2">
          {action}
        </div>
      )}
    </div>
  )
}

export { EmptyState }
