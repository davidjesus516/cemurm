import { useEffect, useRef } from 'react'
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { ArrowLeft, CalendarDays, GraduationCap, LayoutGrid } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { useAuth } from '../../app/providers/useAuth.jsx'
import { AcademicDesktopRail } from './components/AcademicDesktopRail.jsx'
import { AcademicPeriodAccess, academicDashboardPath, academicPeriodsPath, useAcademicPeriodAccess } from './academicPeriodAccess.js'

const navClass = buttonVariants({
  variant: 'ghost',
  className: 'min-h-11 justify-start gap-2 border-b-2 aria-[current=page]:border-b-cem-amber aria-[current=page]:bg-cem-elevated aria-[current=page]:font-semibold aria-[current=page]:[&_svg]:text-cem-amber lg:border-b-0 lg:border-l-2 lg:aria-[current=page]:border-l-cem-amber',
})

export default function AcademicLayout() {
  const { user } = useAuth()
  const access = useAcademicPeriodAccess(user?.id)
  const { pathname } = useLocation()
  const main = useRef(null)
  useEffect(() => {
    main.current?.focus({ preventScroll: true })
  }, [pathname, access.loading])

  if (access.loading) return <p role="status" className="p-4">Consultando organizaciones…</p>
  if (access.error) return (
    <main className="space-y-3 p-4">
      <p role="alert">No se pudieron consultar tus organizaciones.</p>
      <Button onClick={access.reload} variant="outline" className="min-h-11">Reintentar</Button>
    </main>
  )
  if (!access.data.length) return <Navigate to="/organizations" replace />

  return (
    <div className="min-h-dvh bg-cem-base text-cem-text lg:flex">
      <a href="#workspace-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-cem-elevated focus:p-3">
        Saltar al contenido
      </a>
      <aside className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 border-b border-cem-hover bg-cem-surface px-4 py-3 lg:hidden">
        <div className="flex min-w-0 items-center gap-2 lg:gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-cem-hover bg-cem-elevated lg:size-10">
            <GraduationCap aria-hidden="true" className="size-4" />
          </span>
          <div>
            <p className="text-xs font-semibold tracking-wide text-cem-secondary-elevated">CEMURM</p>
            <p className="text-sm font-semibold lg:text-base">Espacio académico</p>
          </div>
        </div>
        <nav aria-label="Navegación académica" className="col-span-2 row-start-2 grid grid-cols-2 gap-1 lg:grid-cols-1">
          <NavLink to={academicDashboardPath} end className={navClass}><LayoutGrid aria-hidden="true" /> Dashboard</NavLink>
          <NavLink to={academicPeriodsPath} end className={navClass}><CalendarDays aria-hidden="true" /> Períodos</NavLink>
        </nav>
        <div className="col-start-2 row-start-1 lg:mt-auto lg:border-t lg:border-cem-hover lg:pt-3">
          <NavLink to="/" className={buttonVariants({ variant: 'ghost', className: 'min-h-11 gap-2 px-1 text-cem-secondary-elevated lg:px-3' })}>
            <ArrowLeft aria-hidden="true" /> Volver a Música
          </NavLink>
        </div>
      </aside>
      <AcademicDesktopRail focusContent={() => main.current?.focus({ preventScroll: true })} />
      <div className="min-w-0 flex-1">
        <header className="hidden min-h-16 items-center gap-2 border-b border-cem-elevated px-6 text-sm lg:flex">
          <span className="text-cem-secondary">Academia</span>
          <span aria-hidden="true" className="text-cem-secondary">/</span>
          <span className="font-semibold">{pathname.replace(/\/$/, '') === academicPeriodsPath ? 'Períodos' : 'Dashboard'}</span>
        </header>
        <main id="workspace-main" ref={main} tabIndex={-1} className="mx-auto w-full min-w-0 max-w-7xl px-4 py-5 focus:outline-none sm:p-8">
          <AcademicPeriodAccess value={access}><Outlet /></AcademicPeriodAccess>
        </main>
      </div>
      <Toaster />
    </div>
  )
}
