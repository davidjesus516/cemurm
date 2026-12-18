import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { CalendarDays, GraduationCap, LayoutDashboard, Music2, PanelLeft, Pin, X } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { academicDashboardPath, academicPeriodsPath } from '../academicPeriodAccess.js'

const destinations = [
  { to: academicDashboardPath, label: 'Dashboard', Icon: LayoutDashboard },
  { to: academicPeriodsPath, label: 'Períodos', Icon: CalendarDays },
]
const iconClass = 'size-11 transition-colors focus-visible:ring-cem-amber'
const linkClass = buttonVariants({
  variant: 'ghost',
  className: 'min-h-11 justify-start gap-2 border-l-2 px-3 text-cem-secondary-elevated transition-colors focus-visible:ring-cem-amber aria-[current=page]:border-l-cem-amber aria-[current=page]:bg-cem-elevated aria-[current=page]:font-semibold aria-[current=page]:text-cem-text aria-[current=page]:[&_svg]:text-cem-amber',
})

// eslint-disable-next-line react/prop-types
export function AcademicDesktopRail({ focusContent }) {
  const { key, pathname } = useLocation()
  const [mode, setMode] = useState('pinned')
  const [routeKey, setRouteKey] = useState(key)
  const rail = useRef(null)
  const trigger = useRef(null)
  const panel = useRef(null)
  const activeLink = useRef(null)
  const hoverTimer = useRef(null)
  const focusOnOpen = useRef(false)
  const panelId = useId()

  // Keep a pinned panel across routes, but never carry a peek through history.
  if (routeKey !== key) {
    setRouteKey(key)
    if (mode !== 'pinned') setMode('closed')
  }

  const open = mode !== 'closed'
  const pinned = mode === 'pinned'
  const temporary = open && !pinned

  useLayoutEffect(() => {
    if (open && focusOnOpen.current) {
      focusOnOpen.current = false
      activeLink.current?.focus()
    }
  }, [open, mode])

  useEffect(() => () => clearTimeout(hoverTimer.current), [])

  useEffect(() => {
    if (!temporary) return

    function dismiss(event) {
      const sidebar = rail.current
      if (!sidebar?.getClientRects().length) return
      if (event.type === 'keydown') {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        event.preventDefault()
      } else if (sidebar.contains(event.target)) return

      if (sidebar.contains(document.activeElement)) trigger.current?.focus()
      setMode('closed')
    }

    document.addEventListener('keydown', dismiss)
    document.addEventListener('pointerdown', dismiss)
    return () => {
      document.removeEventListener('keydown', dismiss)
      document.removeEventListener('pointerdown', dismiss)
    }
  }, [temporary])

  function close() {
    clearTimeout(hoverTimer.current)
    trigger.current?.focus()
    setMode('closed')
  }

  function toggle(event) {
    clearTimeout(hoverTimer.current)
    if (mode === 'closed' || mode === 'hover') {
      focusOnOpen.current = event.detail === 0
      setMode('peek')
    } else close()
  }

  function schedulePeek(event) {
    if (mode !== 'closed' || event.pointerType !== 'mouse' ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    hoverTimer.current = setTimeout(() => setMode('hover'), 150)
  }

  return (
    <aside ref={rail} aria-label="Navegación lateral"
      className="sticky top-0 z-10 hidden h-dvh shrink-0 self-start lg:flex"
      onPointerLeave={() => {
        clearTimeout(hoverTimer.current)
        if (mode === 'hover' && !panel.current?.contains(document.activeElement)) setMode('closed')
      }}
      onBlur={(event) => {
        if (temporary && !event.currentTarget.contains(event.relatedTarget)) setMode('closed')
      }}>
      <div className="flex w-16 flex-col items-center gap-4 border-r border-cem-elevated bg-cem-base py-3">
        <span className="grid size-10 place-items-center rounded-cem-md border border-cem-hover bg-cem-elevated text-cem-amber">
          <GraduationCap aria-hidden="true" className="size-5" />
        </span>
        <Button ref={trigger} variant="secondary" size="icon" aria-label="Menú de Academia"
          aria-controls={panelId} aria-expanded={open} title={open ? undefined : 'Menú de Academia'}
          className={cn(iconClass, 'text-cem-amber')}
          onClick={toggle} onPointerEnter={schedulePeek}
          onPointerLeave={() => clearTimeout(hoverTimer.current)}>
          <PanelLeft aria-hidden="true" />
        </Button>
        <Tooltip>
          <TooltipTrigger render={<NavLink to="/" aria-label="Volver a Música"
            className={buttonVariants({ variant: 'ghost', size: 'icon', className: cn(iconClass, 'mt-auto text-cem-secondary-elevated') })} />}>
            <Music2 aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent side="right">Volver a Música</TooltipContent>
        </Tooltip>
      </div>
      <div id={panelId} ref={panel} hidden={!open}
        className={cn('w-58 flex-col gap-6 overflow-y-auto border-r bg-cem-surface p-3', open && 'flex',
          temporary ? 'absolute inset-y-0 left-full border-cem-hover' : 'border-cem-elevated')}>
        <div className="flex items-center justify-between gap-1 pl-2">
          <div>
            <p className="text-xs text-cem-secondary">CEMURM</p>
            <p className="font-semibold">Academia</p>
          </div>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" aria-label="Fijar panel" aria-pressed={pinned}
              title={pinned ? 'Desfijar panel' : 'Fijar panel'}
              className={cn(iconClass, pinned && 'bg-cem-elevated text-cem-amber')}
              onClick={() => setMode(pinned ? 'peek' : 'pinned')}>
              <Pin aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Cerrar panel" title="Cerrar panel"
              className={iconClass} onClick={close}>
              <X aria-hidden="true" />
            </Button>
          </div>
        </div>
        <nav aria-label="Navegación académica" className="grid gap-1">
          {destinations.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} end className={linkClass}
              ref={pathname.replace(/\/$/, '') === to ? activeLink : null}
              onClick={(event) => {
                if (event.button === 0 && !event.defaultPrevented &&
                  !(event.metaKey || event.altKey || event.ctrlKey || event.shiftKey)) focusContent()
              }}>
              <Icon aria-hidden="true" /> {label}
            </NavLink>
          ))}
        </nav>
        <p className="mt-auto border-t border-cem-hover px-2 pt-3 text-xs text-cem-secondary">
          {pinned ? 'Panel fijado' : 'Panel temporal. Fíjalo para mantenerlo visible.'}
        </p>
      </div>
    </aside>
  )
}
