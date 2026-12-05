import { cn } from "@/lib/utils"
import PropTypes from "prop-types"

export function WidgetCard({ title, subtitle, children, className }) {
  return (
    <section
      data-slot="widget-card"
      className={cn(
        "rounded-lg border border-cem-elevated bg-cem-surface shadow-sm py-4 px-3 mb-4",
        className
      )}
    >
      <div className="flex items-baseline gap-2 mb-3">
        <h3 className="text-sm font-medium text-cem-text">{title}</h3>
        {subtitle && <p className="text-xs text-cem-secondary-elevated">{subtitle}</p>}
      </div>
      {children}
    </section>
  )
}

WidgetCard.propTypes = {
  title: PropTypes.string.isRequired,
  subtitle: PropTypes.string,
  children: PropTypes.node,
  className: PropTypes.string,
}
