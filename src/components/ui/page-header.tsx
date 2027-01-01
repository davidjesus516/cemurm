import type { ReactNode } from "react"
interface PageHeaderProps {
  title: string
  description?: string
  breadcrumb?: ReactNode
  actions?: ReactNode
}
export function PageHeader({ title, description, breadcrumb, actions }: PageHeaderProps) {
  return (
    <header className="mb-6 space-y-2">
      {breadcrumb}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cem-text">{title}</h1>
          {description && <p className="mt-1 text-sm text-cem-secondary-elevated">{description}</p>}
        </div>
        {actions}
      </div>
    </header>
  )
}
