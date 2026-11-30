/* eslint-disable react/prop-types */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CircleHelp, LayoutGrid, Rows3, SlidersHorizontal } from 'lucide-react'
import { useAuth } from '../../../app/providers/useAuth.jsx'
import { DASHBOARD_TOUR_STEPS } from '../../../domain/onboarding/content.js'
import DashboardTour from '../../onboarding/components/DashboardTour.jsx'
import { CompletionScreen, IncompleteBanner } from '../../onboarding/components/OnboardingStatus.jsx'
import WelcomeWalkthrough from '../../onboarding/components/WelcomeWalkthrough.jsx'
import { walkthroughDone } from '../../onboarding/localFlags.js'
import { useOnboarding } from '../../onboarding/useOnboarding.js'
import NextGigCard from '../../gigs/components/NextGigCard.jsx'
import HomeEditor from '../components/HomeEditor.jsx'
import QuickActions from '../components/QuickActions.jsx'
import { loadHomeLayout, saveHomeLayout } from '../homePreferences.js'
import { setHomeView, visibleWidgets } from '../homeWidgets.js'

// The photograph is the card. On a pointer that can hover it rests in
// monochrome, a touch dimmed, under a gradient rising from the page colour;
// hover or keyboard focus brings the colour back. Gated on `(hover: hover)` on
// purpose — touch never fires hover, so a phone keeps the colour instead of
// sitting permanently grey.
const COVER_TONE =
  'transition duration-500 ease-out motion-reduce:transition-none ' +
  '[@media(hover:hover)]:grayscale [@media(hover:hover)]:brightness-[0.9] ' +
  '[@media(hover:hover)]:group-hover:grayscale-0 [@media(hover:hover)]:group-hover:brightness-100 ' +
  '[@media(hover:hover)]:group-focus-visible:grayscale-0 [@media(hover:hover)]:group-focus-visible:brightness-100'

const COVER_SCRIM =
  'pointer-events-none absolute inset-0 bg-gradient-to-t from-cem-base/60 via-cem-base/10 to-transparent ' +
  'opacity-0 transition-opacity duration-500 motion-reduce:transition-none ' +
  '[@media(hover:hover)]:opacity-100 [@media(hover:hover)]:group-hover:opacity-0 ' +
  '[@media(hover:hover)]:group-focus-visible:opacity-0'

// The list view is photographic, not a thumbnail table: the cover is the row,
// kept in colour and only a little darker so the label stays legible on it.
const LIST_TONE =
  'absolute inset-0 size-full object-cover brightness-[0.82] ' +
  'transition-[filter,transform] duration-500 ease-out motion-reduce:transition-none ' +
  '[@media(hover:hover)]:group-hover:brightness-100 motion-safe:group-hover:scale-[1.03]'

// Touch has no hover, so the list expands the row crossing the middle of the
// viewport instead: the same cinematic reveal, driven by scrolling.
function useTouchDevice() {
  const [touch, setTouch] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(hover: none)')
    const update = () => setTouch(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return touch
}

function useCenteredRow(enabled, view, widgets) {
  const [key, setKey] = useState(null)
  const keys = widgets.map((widget) => widget.key).join(',')
  useEffect(() => {
    if (!enabled || view !== 'list') {
      setKey(null)
      return
    }
    // One row should win. The observer reports only changed entries, so keep
    // the latest ratio per key and pick the largest inside the centre band.
    const ratios = new Map()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratios.set(entry.target.dataset.tourKey, entry.isIntersecting ? entry.intersectionRatio : 0)
        }
        let best = null
        let bestRatio = 0
        for (const [entryKey, ratio] of ratios) {
          if (ratio > bestRatio) {
            best = entryKey
            bestRatio = ratio
          }
        }
        setKey(best)
      },
      { rootMargin: '-38% 0px -38% 0px', threshold: [0, 0.25, 0.5, 1] },
    )
    const rows = document.querySelectorAll('[data-home-list] [data-tour-key]')
    rows.forEach((row) => observer.observe(row))
    return () => observer.disconnect()
  }, [enabled, view, keys])
  return key
}

function userInitials(user) {
  const named = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim()
  const source = named || user?.displayName || user?.email || ''
  const parts = source.split(/\s+/).filter(Boolean).slice(0, 2)
  return parts.map((part) => part[0]).join('').toUpperCase() || '?'
}

const VIEWS = [
  { value: 'grid', label: 'Grid', Icon: LayoutGrid },
  { value: 'list', label: 'List', Icon: Rows3 },
]

// The cover's bottom-right corner is cut out, not rounded. The cut is a square
// painted in the page colour, with a curved inner corner and two gradient
// fillets that round where it meets the card edges. Everything derives from
// `--notch` (set per card), so the cut, its radius, the fillets and the arrow
// cannot drift apart — and the whole shape shrinks with the card on desktop,
// where a fixed 72px cut would take 40% of a short cover.
//
// The arrow lives inside the cut with 8px of air on every side: `p-2` on the
// square is what insets it, so the button is sized by the same variable. It
// keeps that size on hover — the air around it is fixed, and a scaled button
// would spill over the corner it sits in.
function CoverNotch() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 flex size-[var(--notch)] items-end justify-end rounded-tl-[calc(var(--notch)*0.4)] bg-cem-base p-2"
      >
        <span className="flex size-full items-center justify-center rounded-full bg-cem-surface text-cem-text ring-1 ring-cem-elevated transition-colors duration-300 group-hover:bg-cem-amber group-hover:text-cem-base group-hover:ring-cem-amber group-focus-visible:bg-cem-amber group-focus-visible:text-cem-base group-focus-visible:ring-cem-amber">
          <ArrowUpRight
            size={20}
            strokeWidth={1.75}
            className="transition-transform duration-300 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5 motion-safe:group-focus-visible:-translate-y-0.5 motion-safe:group-focus-visible:translate-x-0.5"
          />
        </span>
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[var(--notch)] right-0 size-[calc(var(--notch)/3)] bg-[radial-gradient(circle_at_top_left,transparent_calc(var(--notch)/3_-_0.5px),var(--color-cem-base)_calc(var(--notch)/3))]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-[var(--notch)] size-[calc(var(--notch)/3)] bg-[radial-gradient(circle_at_top_left,transparent_calc(var(--notch)/3_-_0.5px),var(--color-cem-base)_calc(var(--notch)/3))]"
      />
    </>
  )
}

function CoverCard({ widget, pulsing, eager }) {
  return (
    <Link
      to={widget.to}
      data-tour-key={widget.key}
      className="group block rounded-cem-lg outline-none transition-opacity duration-150 active:opacity-80"
    >
      {/* Two layers on purpose. The inner wrapper owns the clipping, so the
          hover zoom has an edge to grow into; the notch and the arrow sit on
          the outer one, which never clips, so neither of them is cut when the
          card scales. */}
      <div
        className={`relative aspect-[4/3] rounded-cem-lg [--notch:72px] group-focus-visible:ring-2 group-focus-visible:ring-cem-amber group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-cem-base lg:[--notch:60px] ${
          pulsing ? 'animate-pulse ring-2 ring-cem-amber' : ''
        }`}
      >
        <div className="absolute inset-0 overflow-hidden rounded-cem-lg bg-cem-surface ring-1 ring-inset ring-cem-elevated/60">
          <img
            src={widget.image}
            alt=""
            width={1200}
            height={900}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            className={`size-full object-cover motion-safe:group-hover:scale-[1.04] motion-safe:group-focus-visible:scale-[1.04] ${COVER_TONE}`}
          />
          {/* The label lives inside the cover, top-left: a small top scrim
              keeps it legible on a bright photograph, and it never moves with
              the hover zoom because only the <img> scales. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-cem-base/70 via-cem-base/20 to-transparent"
          />
          <span aria-hidden="true" className={COVER_SCRIM} />
          <h2 className="absolute left-3 top-2.5 z-10 text-[13px] font-semibold leading-none tracking-[-0.01em] text-cem-text">
            {widget.label}
          </h2>
        </div>
        <CoverNotch />
      </div>
    </Link>
  )
}

function ListRow({ widget, pulsing, active }) {
  return (
    <li>
      <Link
        to={widget.to}
        data-tour-key={widget.key}
        data-active={active ? 'true' : undefined}
        className={`group relative flex h-[104px] flex-col justify-end overflow-hidden rounded-cem-lg bg-cem-surface outline-none transition-[height] duration-300 ease-out motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cem-amber data-[active=true]:h-[136px] [@media(hover:hover)]:motion-safe:hover:h-[136px] ${
          pulsing ? 'animate-pulse ring-2 ring-inset ring-cem-amber' : ''
        }`}
      >
        <img
          src={widget.image}
          alt=""
          width={1200}
          height={900}
          loading="lazy"
          decoding="async"
          className={LIST_TONE}
        />
        {/* The same rising scrim as the grid, without the grayscale: the photo
            is legible at rest, and the gradient is what carries the label. */}
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-cem-base/85 via-cem-base/35 to-cem-base/10"
        />
        <span className="relative flex items-end justify-between gap-3 px-4 pb-4">
          <span className="min-w-0">
            <span className="block truncate text-[17px] font-semibold leading-tight text-cem-text">
              {widget.label}
            </span>
            {/* Touch has no hover: the secondary line stays hidden until the
                row crosses the middle of the viewport and the row expands. */}
            <span className="mt-0.5 block truncate text-[12px] font-medium text-cem-secondary-elevated transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none [@media(hover:none)]:translate-y-1 [@media(hover:none)]:opacity-0 group-data-[active=true]:translate-y-0 group-data-[active=true]:opacity-100">
              {widget.hint}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-cem-base/60 text-cem-text ring-1 ring-cem-text/20 transition-colors duration-300 group-hover:bg-cem-amber group-hover:text-cem-base group-hover:ring-cem-amber"
          >
            <ArrowUpRight size={18} strokeWidth={1.75} />
          </span>
        </span>
      </Link>
    </li>
  )
}

function VisitorHome() {
  if (!walkthroughDone()) return <WelcomeWalkthrough />
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-cem-elevated bg-cem-surface p-8 shadow-lg">
      <h1 className="text-2xl font-semibold text-cem-text">Welcome to CEMURM</h1>
      <p className="mt-2 text-sm text-cem-secondary-elevated">
        Organize your repertoire, build setlists and perform with your band.
      </p>
      <Link
        to="/auth"
        className="mt-6 inline-block rounded-md bg-cem-amber px-4 py-2 text-sm font-medium text-cem-base hover:bg-cem-amber/90"
      >
        Get Started
      </Link>
    </div>
  )
}

function MemberDashboard() {
  const { user } = useAuth()
  const { steps, loading, progress, resumeStep, update } = useOnboarding()
  const [layout, setLayout] = useState(() => loadHomeLayout(user?.id))
  const [editorOpen, setEditorOpen] = useState(false)
  const [tourStep, setTourStep] = useState(null)
  const [showCompletion, setShowCompletion] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const autoStarted = useRef(false)
  // `displayName` falls back to the email in the auth mapper, so strip an
  // address before taking the first word: "demo@cemurm.app" is not a name.
  const rawName = (user?.firstName || user?.displayName || user?.email || '').trim()
  const firstName = rawName.split('@')[0].split(/\s+/)[0] || 'there'

  useEffect(() => {
    setLayout(loadHomeLayout(user?.id))
  }, [user?.id])

  const widgets = useMemo(() => visibleWidgets(layout), [layout])
  const touch = useTouchDevice()
  const centeredKey = useCenteredRow(touch, layout.view, widgets)

  function applyLayout(next) {
    setLayout(next)
    saveHomeLayout(user?.id, next)
  }

  // Stable identity on purpose: the sheet captures this in its effect, and a
  // new function every render made that effect re-run — and refocus the dialog —
  // after each toggle, dropping keyboard focus out of the control just used.
  const closeEditor = useCallback(() => setEditorOpen(false), [])

  useEffect(() => {
    if (autoStarted.current || loading) return
    if (steps.joinedOrg && !steps.tourCompleted) {
      autoStarted.current = true
      setTourStep(0)
    }
  }, [loading, steps.joinedOrg, steps.tourCompleted])

  async function finishTour() {
    setTourStep(null)
    await update({ tourCompleted: true })
    setShowCompletion(true)
  }

  function reopenTour() {
    setHelpOpen(false)
    setTourStep(0)
  }

  // The tour copy is product truth and still names four elements, but the
  // dashboard is now rearrangeable, so the ring follows the element whose route
  // the step points at instead of a stored index. A step whose target the user
  // has hidden simply has nothing to pulse.
  const tourTarget = tourStep === null ? null : DASHBOARD_TOUR_STEPS[tourStep]?.target
  const tourKey = tourTarget ? (widgets.find((widget) => widget.to === tourTarget)?.key ?? null) : null

  return (
    <div className="mx-auto w-full max-w-5xl">
      {!progress.complete && <IncompleteBanner resumeStep={resumeStep} />}

      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {/* Initials, not a photo: the account has no avatar column, and a
              circle with the person's own letters is the honest fallback. */}
          <span
            aria-hidden="true"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-cem-elevated text-[14px] font-semibold tracking-[0.01em] text-cem-text ring-1 ring-inset ring-cem-hover/70"
          >
            {userInitials(user)}
          </span>
          <div className="min-w-0">
            {/* iOS large title: the shell's other headings are 15-17px, so this
                is the one place the page announces itself — now with the name
                that makes the dashboard personal. */}
            <h1 className="truncate text-[24px] font-semibold leading-[1.12] tracking-[-0.02em] text-cem-text min-[360px]:text-[26px]">
              Hi, {firstName}
            </h1>
            <p className="mt-1 text-[14px] leading-snug text-cem-secondary">
              Pick up where you left off.
            </p>
          </div>
        </div>
        <div className="relative shrink-0">
          <button
            type="button"
            aria-label="Help"
            aria-expanded={helpOpen}
            aria-controls="dashboard-help-menu"
            onClick={() => setHelpOpen((v) => !v)}
            className="flex size-11 items-center justify-center rounded-full border border-cem-elevated text-cem-text outline-none transition-colors duration-150 hover:border-cem-hover hover:text-cem-secondary-elevated focus-visible:ring-2 focus-visible:ring-cem-amber/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cem-base"
          >
            <CircleHelp size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
          {helpOpen && (
            <div
              id="dashboard-help-menu"
              className="absolute right-0 z-40 mt-2 w-48 rounded-cem-md border border-cem-elevated bg-cem-surface p-1 shadow-lg"
            >
              <button
                type="button"
                onClick={reopenTour}
                className="flex h-11 w-full items-center rounded-cem-sm px-3 text-left text-[15px] text-cem-text outline-none transition-colors duration-150 hover:bg-cem-elevated focus-visible:ring-2 focus-visible:ring-cem-amber/60"
              >
                Take a Tour
              </button>
            </div>
          )}
        </div>
      </div>

      {progress.completed > 0 && (
        <div className="mt-5 flex items-center gap-3">
          {/* The track is decoration; the text is the announcement, so the
              percentage is repeated there instead of being colour-only. */}
          <div aria-hidden="true" className="h-1 w-24 overflow-hidden rounded-full bg-cem-elevated">
            <div className="h-full rounded-full bg-cem-amber" style={{ width: `${progress.percent}%` }} />
          </div>
          <p className="text-[13px] font-medium text-cem-secondary">
            <span className="text-cem-amber">{progress.percent}%</span> complete
          </p>
        </div>
      )}

      <div className="mt-6 flex items-center justify-between gap-3">
        <button
          type="button"
          aria-label="Edit home"
          title="Edit home"
          onClick={() => setEditorOpen(true)}
          className="flex size-11 shrink-0 items-center justify-center rounded-cem-md border border-cem-elevated text-cem-secondary-elevated outline-none transition-[transform,border-color,color] duration-150 hover:border-cem-hover hover:text-cem-text focus-visible:ring-2 focus-visible:ring-cem-amber/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cem-base active:scale-[0.98]"
        >
          <SlidersHorizontal size={18} aria-hidden="true" />
        </button>
        {/* iOS segmented control: the selected segment is a sliding thumb, not
            a repainted button, and the segments are icons only so the control
            stays the same width as the edit button beside it. */}
        <div
          role="group"
          aria-label="Dashboard view"
          className="relative flex items-center rounded-cem-md bg-cem-surface ring-1 ring-inset ring-cem-elevated"
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-0.5 left-0.5 top-0.5 w-10 rounded-cem-sm bg-cem-elevated transition-transform duration-200 ease-out motion-reduce:transition-none ${
              layout.view === 'list' ? 'translate-x-11' : 'translate-x-0'
            }`}
          />
          {VIEWS.map(({ value, label, Icon }) => {
            const active = layout.view === value
            return (
              <button
                key={value}
                type="button"
                aria-label={label}
                aria-pressed={active}
                onClick={() => applyLayout(setHomeView(layout, value))}
                className={`relative z-10 flex size-11 items-center justify-center rounded-cem-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-cem-amber/60 ${
                  active
                    ? 'text-cem-text'
                    : 'text-cem-secondary hover:text-cem-text'
                }`}
              >
                <Icon size={18} aria-hidden="true" />
              </button>
            )
          })}
        </div>
      </div>

      <QuickActions />

      {widgets.length === 0 && (
        <div className="mt-4 max-w-2xl rounded-cem-lg border border-dashed border-cem-elevated p-8 text-center">
          <p className="text-[15px] font-semibold text-cem-text">Nothing on your dashboard</p>
          <p className="mt-1 text-[13px] text-cem-secondary">
            Pick the elements you want to see here.
          </p>
          <button
            type="button"
            onClick={() => setEditorOpen(true)}
            className="mt-4 inline-flex h-11 items-center rounded-cem-md bg-cem-amber px-4 text-[13px] font-semibold text-cem-base outline-none transition-[transform,background-color] duration-150 hover:bg-cem-amber/90 focus-visible:ring-2 focus-visible:ring-cem-amber/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cem-base active:scale-[0.98]"
          >
            Add elements
          </button>
        </div>
      )}

      {widgets.length > 0 && layout.view === 'list' && (
        <ul data-home-list className="mt-4 space-y-2">
          {widgets.map((widget) =>
            widget.key === 'nextgig' ? (
              <li key={widget.key}>
                <NextGigCard />
              </li>
            ) : (
              <ListRow
                key={widget.key}
                widget={widget}
                active={centeredKey === widget.key}
                pulsing={tourKey === widget.key}
              />
            ),
          )}
        </ul>
      )}

      {widgets.length > 0 && layout.view !== 'list' && (
        <div className="mt-4 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {widgets.map((widget, index) =>
            widget.key === 'nextgig' ? (
              // The strip is contextual, not a cover: it takes a full grid row
              // wherever the user has placed it.
              <div key={widget.key} className="sm:col-span-2 lg:col-span-4">
                <NextGigCard />
              </div>
            ) : (
              <CoverCard
                key={widget.key}
                widget={widget}
                eager={index === 0}
                pulsing={tourKey === widget.key}
              />
            ),
          )}
        </div>
      )}

      {editorOpen && (
        <HomeEditor layout={layout} onChange={applyLayout} onClose={closeEditor} />
      )}

      {tourStep !== null && (
        <DashboardTour
          index={tourStep}
          onSkip={finishTour}
          onNext={() => {
            if (tourStep === DASHBOARD_TOUR_STEPS.length - 1) finishTour()
            else setTourStep((i) => i + 1)
          }}
        />
      )}
      {showCompletion && (
        <CompletionScreen steps={steps} onDismiss={() => setShowCompletion(false)} />
      )}
    </div>
  )
}

function Home() {
  const { user } = useAuth()
  return user ? <MemberDashboard /> : <VisitorHome />
}

export default Home
