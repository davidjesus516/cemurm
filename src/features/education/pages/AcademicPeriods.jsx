/* eslint-disable react/prop-types */
import { useContext, useRef, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { ArrowDownIcon, ArrowUpIcon, EllipsisIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react'
import { AdminTable } from '@/components/ui/admin-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { FormDialog } from '@/components/ui/form-dialog'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useResource } from '@/components/ui/use-resource'
import { createPeriod, listPeriods, updatePeriod } from '../../../data/repositories/educationPeriods.js'
import { AcademicPeriodAccess } from '../academicPeriodAccess.js'

const statuses = { draft: 'Borrador', active: 'Activo', closed: 'Cerrado' }
const dateFormat = new Intl.DateTimeFormat('es', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const searchKey = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim()
const isoDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number(value.slice(0, 4)) > 0 &&
  new Date(value + 'T00:00:00Z').toJSON()?.slice(0, 10) === value
const dateCell = (value) => <time dateTime={value}>{dateFormat.format(new Date(value + 'T00:00:00Z'))}</time>
const saveReasons = {
  '23505:academic_periods_unique_org_name': 'Ya existe un período con ese nombre en esta organización.',
  '23P01:academic_periods_no_confirmed_overlap': 'Las fechas coinciden con las de otro período activo o cerrado de esta organización.',
  '23514:academic_periods_nonblank_name': 'Escribe el nombre del período.',
  '23514:academic_periods_finite_dates': 'Ingresa fechas de inicio y fin válidas.',
}

function saveError(cause) {
  const message = typeof cause?.message === 'string' ? cause.message : ''
  const constraint = message.match(/constraint "([a-z_]+)"$/)?.[1]
  const reason = saveReasons[`${cause?.code}:${constraint}`]
  return new Error(reason ?? 'No se guardó el período. Tus datos siguen en el formulario.')
}

function PeriodSelect({ label, items, ...props }) {
  return (
    <Select items={items} {...props}>
      <SelectTrigger aria-label={label} className="min-h-11 min-w-36 max-w-full gap-2 px-3">
        <SelectValue className="min-w-0 overflow-hidden" />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} className="max-w-[calc(100dvw-2rem)] p-1">
        {Object.entries(items).map(([value, text]) => (
          <SelectItem key={value} value={value} className="min-h-11 pl-3 pr-9 [&>span:first-child]:min-w-0 [&>span:first-child]:whitespace-normal [&>span:first-child]:wrap-anywhere">{text}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function PeriodDates({ period }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Fecha de inicio <Input name="startsOn" type="date" defaultValue={period?.startsOn ?? ''} aria-required="true" className="min-h-11" />
        </label>
        <label className="grid gap-1 text-sm">
          Fecha de fin <Input name="endsOn" type="date" defaultValue={period?.endsOn ?? ''} aria-required="true" className="min-h-11" />
        </label>
      </div>
      <p className="text-sm text-cem-secondary">El período puede empezar y terminar el mismo día.</p>
      <div className="grid justify-items-start gap-1 text-sm">
        <span>Estado</span>
        <PeriodSelect name="status" label="Estado" items={statuses} defaultValue={period?.status ?? 'draft'} />
      </div>
    </>
  )
}

function StatusBadge({ status }) {
  return <Badge variant={status === 'active' ? 'secondary' : 'outline'}>{statuses[status]}</Badge>
}

function PeriodActions({ name, onEdit }) {
  const trigger = useRef(null)
  const editRequested = useRef(false)

  return (
    <DropdownMenu onOpenChangeComplete={(open) => {
      if (open || !editRequested.current) return
      editRequested.current = false
      // Close the menu first and let the dialog remember the row trigger for focus return.
      trigger.current?.focus()
      onEdit()
    }}>
      <DropdownMenuTrigger ref={trigger} render={<Button type="button" variant="ghost" size="icon" className="size-11" />}
        aria-label={`Más acciones: ${name}`}>
        <EllipsisIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem className="min-h-11 px-3" onClick={() => { editRequested.current = true }}>Editar</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default function AcademicPeriods() {
  const { data, loading, error, reload } = useContext(AcademicPeriodAccess)
  const { state } = useLocation()
  const [selected, setSelected] = useState(state?.orgId ?? null)
  if (loading) return <p role="status">Consultando organizaciones…</p>
  if (error) return (
    <div>
      <p role="alert">No se pudieron consultar tus organizaciones.</p>
      <Button onClick={reload} variant="outline" className="min-h-11">Reintentar</Button>
    </div>
  )
  const org = data.find(({ orgId }) => orgId === selected) ?? data[0]
  if (!org) return <Navigate to="/organizations" replace />
  return <PeriodList key={org.orgId} org={org} organizations={data} onSelectOrg={setSelected} />
}

function PeriodList({ org, organizations, onSelectOrg }) {
  const { orgId } = org
  const orgName = org.org?.name ?? orgId
  const { data, loading, error, reload } = useResource(() => listPeriods(orgId), [orgId])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [ascending, setAscending] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const renameOnly = editing?.status === 'closed'
  function openForm(period = null) {
    setNotice('')
    setEditing(period)
    setOpen(true)
  }
  const normalizedQuery = searchKey(query)
  const filtered = Boolean(normalizedQuery) || status !== 'all'
  const rows = (data ?? [])
    .filter((row) => searchKey(row.name).includes(normalizedQuery) && (status === 'all' || row.status === status))
    .sort((a, b) => (ascending ? 1 : -1) * a.startsOn.localeCompare(b.startsOn) || a.name.localeCompare(b.name, 'es'))
  const sortOrder = ascending ? 'ascending' : 'descending'
  const SortIcon = ascending ? ArrowUpIcon : ArrowDownIcon
  const columns = [
    { key: 'name', header: 'Período', className: 'font-medium max-sm:px-1', render: ({ name }) => (
      <span className="max-sm:whitespace-normal max-sm:wrap-anywhere"
        ref={(element) => { element?.closest('td')?.setAttribute('role', 'rowheader') }}>{name}</span>
    ) },
    { key: 'startsOn', className: 'tabular-nums max-sm:px-1 max-sm:text-xs', render: (row) => (
      <>
        {dateCell(row.startsOn)}
        <span className="block text-cem-secondary sm:hidden"><span aria-hidden="true">– </span><span className="sr-only">Fin: </span>{dateCell(row.endsOn)}</span>
      </>
    ), header: (
      <Button type="button" variant="ghost" className="min-h-11 gap-1 px-2 -ml-2"
        ref={(element) => { element?.closest('th')?.setAttribute('aria-sort', sortOrder) }}
        aria-label={ascending ? 'Inicio: ordenar de más reciente a más antiguo' : 'Inicio: ordenar de más antiguo a más reciente'}
        onClick={() => setAscending(!ascending)}>
        Inicio <SortIcon aria-hidden="true" className="size-3.5!" />
      </Button>
    ) },
    { key: 'endsOn', header: 'Fin', className: 'tabular-nums max-sm:hidden', render: (row) => dateCell(row.endsOn) },
    { key: 'status', header: 'Estado', className: 'max-sm:px-1', render: (row) => <StatusBadge status={row.status} /> },
    { key: 'actions', header: 'Acciones', className: 'text-right max-sm:px-1', render: (row) => (
      <PeriodActions name={row.name} onEdit={() => openForm(row)} />
    ) },
  ]

  async function submit(form) {
    const name = String(form.get('name') ?? '').trim()
    if (!name) throw new Error('Escribe el nombre del período.')
    const values = { orgId, name }
    if (!renameOnly) {
      const startsOn = String(form.get('startsOn') ?? '')
      const endsOn = String(form.get('endsOn') ?? '')
      const nextStatus = String(form.get('status') ?? '')
      if (!isoDate(startsOn) || !isoDate(endsOn)) throw new Error('Ingresa fechas de inicio y fin válidas.')
      if (startsOn > endsOn) throw new Error('La fecha de fin no puede ser anterior a la fecha de inicio.')
      if (!Object.hasOwn(statuses, nextStatus)) throw new Error('Selecciona un estado válido.')
      Object.assign(values, { startsOn, endsOn, status: nextStatus })
    }
    setPending(true)
    try {
      if (editing) await updatePeriod({ ...values, periodId: editing.id })
      else await createPeriod(values)
    } catch (cause) {
      throw saveError(cause)
    } finally {
      setPending(false)
    }
    setNotice(`Período ${editing ? 'actualizado' : 'creado'}: ${name}.`)
    reload()
  }

  return (
    <div className="grid min-w-0 gap-5">
      <PageHeader title="Períodos académicos" description="Consulta, crea y edita períodos de la organización activa."
        actions={<Button className="min-h-11 gap-2" onClick={() => openForm()}>
          <PlusIcon aria-hidden="true" /> Nuevo período
        </Button>} />
      <div className="grid grid-cols-1 justify-items-start gap-2">
        <span className="text-sm font-medium">Organización</span>
        {organizations.length > 1 ? (
          <PeriodSelect label="Organización" value={orgId} onValueChange={onSelectOrg}
            items={Object.fromEntries(organizations.map((m) => [m.orgId, m.org?.name ?? m.orgId]))} />
        ) : <p className="min-w-0 wrap-anywhere">{orgName}</p>}
        <p className="text-sm text-cem-secondary">Las sedes que heredan el calendario de esta organización usan el mismo período.</p>
      </div>
      <section aria-labelledby="period-list" className="min-w-0 rounded-xl border border-cem-hover bg-cem-surface">
        <div className="grid gap-3 p-3">
          <h2 id="period-list" className="font-semibold">Períodos registrados</h2>
          <div role="search" aria-label="Filtrar períodos" className="flex flex-wrap items-end gap-3">
            <label className="grid min-w-0 flex-1 basis-48 gap-1 text-sm">
              Buscar por nombre
              <span className="relative">
                <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-cem-secondary" />
                <Input type="search" className="min-h-11 pl-9" value={query} onChange={(event) => setQuery(event.target.value)} />
              </span>
            </label>
            <div className="grid gap-1 text-sm">
              <span>Estado</span>
              <PeriodSelect label="Estado" items={{ all: 'Todos', ...statuses }} value={status} onValueChange={setStatus} />
            </div>
            <Button variant="outline" className="min-h-11 gap-2" disabled={!query && status === 'all'}
              onClick={() => { setQuery(''); setStatus('all') }}>
              <XIcon aria-hidden="true" /> Limpiar filtros
            </Button>
          </div>
        </div>
        {loading && <p role="status" className="sr-only">Cargando períodos…</p>}
        <div className="border-y border-cem-hover [&_thead]:bg-cem-elevated [&:has([role=alert])]:p-3">
          <AdminTable columns={columns} rows={rows} rowKey={(row) => row.id} loading={loading}
            error={error && 'No se pudieron cargar los períodos.'} onRetry={reload}
            emptyLabel={data?.length ? 'No hay períodos que coincidan' : 'Aún no hay períodos'} />
          {data?.length === 0 && <div className="flex justify-center pb-3">
            <Button variant="outline" className="min-h-11" onClick={() => openForm()}>
              Crear primer período
            </Button>
          </div>}
        </div>
        {data && <p role="status" className="p-3 text-sm text-cem-secondary">
          {filtered && data.length > 0 ? `${rows.length} de ` : ''}{data.length} {data.length === 1 ? 'período' : 'períodos'}
        </p>}
      </section>
      {notice && <p role="status">{notice}</p>}
      <FormDialog open={open} onOpenChange={setOpen} title={editing ? 'Editar período' : 'Nuevo período'}
        description={`Organización: ${orgName}`} pending={pending}
        submitLabel={pending ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear período'} onSubmit={submit}>
        <label className="grid gap-1 text-sm" key={editing?.id ?? 'create'}>
          Nombre del período <Input name="name" defaultValue={editing?.name ?? ''} aria-required="true"
            className="min-h-11 focus:outline-solid focus:outline-2 focus:outline-offset-2 focus:outline-cem-amber" />
        </label>
        {renameOnly ? <p className="text-sm text-cem-secondary">No se pueden cambiar las fechas ni el estado de un período cerrado.</p> : (
          <PeriodDates key={editing?.id ?? 'create'} period={editing} />
        )}
      </FormDialog>
    </div>
  )
}
