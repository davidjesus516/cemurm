/* eslint-disable react/prop-types */
import { lazy, Suspense } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'

function ChartUnavailable() {
  return <p className="py-3 text-sm text-cem-secondary">Gráfico no disponible.</p>
}

const AcademicPeriodPlot = lazy(() => import('./AcademicPeriodPlot.jsx')
  .catch(() => ({ default: ChartUnavailable })))

export function PeriodDistribution({ distribution }) {
  const points = distribution.map(({ label, value }) => ({ label, value }))
  const hasPeriods = points.some(({ value }) => value > 0)
  return (
    <Card role="region" aria-labelledby="period-distribution-title" className="min-w-0 gap-0 border border-cem-hover py-0 ring-0">
      <CardHeader className="gap-1 px-4 py-3">
        <h2 id="period-distribution-title" className="font-semibold">Distribución de períodos</h2>
        <p className="text-sm text-cem-secondary">Cantidad de períodos por estado.</p>
      </CardHeader>
      <CardContent className="border-t border-cem-hover bg-cem-base px-4">
        {hasPeriods && <Suspense fallback={<div className="min-h-54" aria-hidden="true" />}>
          <AcademicPeriodPlot points={points} />
        </Suspense>}
        <ul aria-label="Resumen por estado" className="grid grid-cols-3 gap-2 py-3 text-xs text-cem-secondary">
          {distribution.map(({ label, value }) => (
            <li key={label} className="grid gap-1">
              <span>{label}</span><strong className="text-base tabular-nums text-cem-text">{value}</strong>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
