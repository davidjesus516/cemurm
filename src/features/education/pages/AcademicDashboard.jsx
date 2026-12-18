/* eslint-disable react/prop-types */
import { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarCheck, CalendarDays, CalendarX, FileText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page-header'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useResource } from '@/components/ui/use-resource'
import { listPeriods } from '../../../data/repositories/educationPeriods.js'
import { AcademicPeriodAccess, academicPeriodsPath } from '../academicPeriodAccess.js'
import { PeriodDistribution } from '../components/PeriodDistribution.jsx'

const statuses = {
  active: { label: 'Activo', plural: 'Activos', icon: CalendarCheck },
  draft: { label: 'Borrador', plural: 'Borradores', icon: FileText },
  closed: { label: 'Cerrado', plural: 'Cerrados', icon: CalendarX },
}
const dateFormat = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const date = (value) => <time dateTime={value}>{dateFormat.format(new Date(value + 'T00:00:00Z'))}</time>

function Metric({ label, value, icon: Icon }) {
  return (
    <li className="min-w-0">
      <Card className="h-full gap-0 border border-cem-hover py-0 ring-0">
        <CardContent className="space-y-1 p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2 text-sm text-cem-secondary">
            {label}<Icon aria-hidden="true" className="size-4 shrink-0" />
          </div>
          <p className="text-2xl font-semibold tabular-nums sm:text-3xl">{value}</p>
        </CardContent>
      </Card>
    </li>
  )
}

function CalendarPreview({ periods }) {
  const recent = [...periods].sort((a, b) =>
    Number(b.status === 'active') - Number(a.status === 'active') || b.startsOn.localeCompare(a.startsOn),
  ).slice(0, 4)
  return (
    <Card role="region" aria-labelledby="academic-calendar-title" className="min-w-0 gap-0 border border-cem-hover py-0 ring-0">
      <CardHeader className="gap-1 px-4 py-3">
        <h2 id="academic-calendar-title" className="font-semibold">Calendario académico</h2>
        <p className="text-sm text-cem-secondary">Activos primero, luego los demás por fecha de inicio.</p>
      </CardHeader>
      <CardContent className="border-t border-cem-hover bg-cem-base px-4">
        {recent.length === 0 ? <p className="py-4 text-sm text-cem-secondary">No hay períodos en esta organización.</p> : (
          <ul className="divide-y divide-cem-hover">
            {recent.map(({ id, name, status, startsOn, endsOn }) => (
              <li key={id} className="flex items-start justify-between gap-2 py-3">
                <div className="min-w-0 space-y-1">
                  <h3 className="wrap-anywhere text-sm font-semibold">{name}</h3>
                  <p className="text-xs text-cem-secondary">{date(startsOn)} – {date(endsOn)}</p>
                </div>
                <Badge variant={status === 'active' ? 'secondary' : 'outline'}>{statuses[status].label}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function DashboardData({ orgId }) {
  const { data, loading, error, reload } = useResource(() => listPeriods(orgId), [orgId])
  if (loading) return <p role="status">Cargando períodos…</p>
  if (error) return <div className="space-y-2">
    <p role="alert">No se pudieron cargar los períodos.</p>
    <Button onClick={reload} variant="outline" className="min-h-11">Reintentar</Button>
  </div>
  if (!data) return null
  const counts = { active: 0, draft: 0, closed: 0 }
  for (const { status } of data) counts[status] += 1
  const distribution = Object.entries(statuses).map(([status, { plural, icon }]) => ({ label: plural, value: counts[status], icon }))
  return (
    <div className="grid min-w-0 gap-4">
      <ul aria-label="Indicadores del calendario" className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <Metric label="Total" value={data.length} icon={CalendarDays} />
        {distribution.map(({ label, value, icon }) => <Metric key={label} label={label} value={value} icon={icon} />)}
      </ul>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <PeriodDistribution distribution={distribution} />
        <CalendarPreview periods={data} />
      </div>
      <p className="text-xs text-cem-secondary">Las sedes que heredan el calendario de esta organización usan el mismo período.</p>
    </div>
  )
}

export default function AcademicDashboard() {
  const { data: organizations } = useContext(AcademicPeriodAccess)
  const [selected, setSelected] = useState(null)
  const { orgId, org } = organizations.find((item) => item.orgId === selected) ?? organizations[0]
  const names = organizations.map((item) => ({ value: item.orgId, label: item.org?.name ?? item.orgId }))

  return (
    <>
      <PageHeader title="Dashboard académico" description="Consulta el calendario de tu organización."
        breadcrumb={<p className="wrap-anywhere text-xs text-cem-secondary">{org?.name ?? orgId}</p>}
        actions={<Link to={academicPeriodsPath} state={{ orgId }} className={buttonVariants({ className: 'min-h-11 gap-2' })}>
          Ver períodos <ArrowRight aria-hidden="true" />
        </Link>} />
      {names.length > 1 && <div className="mb-4 grid max-w-xs gap-1">
        <span className="text-xs text-cem-secondary">Organización</span>
        <Select items={names} value={orgId} onValueChange={setSelected}>
          <SelectTrigger aria-label="Organización" className="min-h-11 w-full min-w-0 max-w-full px-3">
            <SelectValue className="min-w-0 overflow-hidden" />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} className="max-w-[calc(100dvw-2rem)]">
            {names.map(({ value, label }) => <SelectItem key={value} value={value} className="min-h-11 [&>span:first-child]:min-w-0 [&>span:first-child]:whitespace-normal [&>span:first-child]:wrap-anywhere">{label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>}
      <DashboardData key={orgId} orgId={orgId} />
    </>
  )
}
