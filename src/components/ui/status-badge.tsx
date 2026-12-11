import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const statusBadgeVariants = cva(
  "cn-status-badge inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize whitespace-nowrap",
  {
    variants: {
      status: {
        ready: "bg-cem-emerald/10 text-cem-emerald",
        draft: "bg-cem-amber/10 text-cem-amber",
        retired: "bg-cem-elevated text-cem-secondary-elevated",
      },
    },
    defaultVariants: {
      status: "draft",
    },
  }
)

interface StatusBadgeProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof statusBadgeVariants> {}

function StatusBadge({ className, status, ...props }: StatusBadgeProps) {
  return (
    <span
      data-slot="status-badge"
      className={cn(statusBadgeVariants({ status }), className)}
      {...props}
    >
      {status}
    </span>
  )
}

export { StatusBadge, statusBadgeVariants }
