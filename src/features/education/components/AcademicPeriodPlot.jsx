/* eslint-disable react/prop-types */
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer } from '@/components/ui/chart'

const config = { value: { label: 'Períodos' } }

export default function AcademicPeriodPlot({ points }) {
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-54 w-full" initialDimension={{ width: 0, height: 0 }}>
      <BarChart data={points} accessibilityLayer={false} margin={{ top: 12, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="4 4" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
        <Bar dataKey="value" fill="var(--color-cem-amber)" radius={[4, 4, 0, 0]} maxBarSize={64} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  )
}
