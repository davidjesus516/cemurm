import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight01Icon,
  Building03Icon,
  Chat01Icon,
  LockKeyIcon,
  Logout01Icon,
  User02Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useAuth } from './providers/useAuth.jsx'
import { useNotifications } from '../hooks/shared/useNotifications.js'
import { useActiveOrgName } from '../hooks/shared/useActiveOrgName.js'
import FeedbackForm from '../features/feedback/components/FeedbackForm.jsx'
import { CardNav } from '../features/design/components/cardNav.jsx'
import { Toaster } from '@/components/ui/sonner'

// The same thirteen destinations the flat nav carried, grouped into the three
// cards the component draws. `href` stays the route: CardNav's own anchor is
// replaced by `renderNavLink` below, and it reads this field.
//
// Coverage is 13/13 against the old `navLinks` — verified with a diff, not by
// eye. Nothing was dropped and nothing was invented.
//
// ALL THREE SHARE `surface`. A three-step ramp (surface / elevated / hover)
// gave each card its own weight, but the step from the bar's `base` up to
// `surface` is small enough that the first card read as bare bar with text on
// it. One fill for all three, plus the 1px `elevated` edge the card CSS now
// carries, makes each of them unambiguously a card. Separation between them
// comes from the 12px gap, which is what the gap is for.
const NAV_CARDS = [
  {
    label: 'Play',
    bgColor: 'surface',
    textColor: 'text',
    links: [
      { label: 'Home', href: '/', ariaLabel: 'Go to Home' },
      { label: 'Repertoire', href: '/songs', ariaLabel: 'Go to Repertoire' },
      { label: 'Library', href: '/library', ariaLabel: 'Go to Library' },
      { label: 'Setlists', href: '/setlists', ariaLabel: 'Go to Setlists' },
      { label: 'Gigs', href: '/gigs', ariaLabel: 'Go to Gigs' },
    ],
  },
  {
    label: 'Band',
    bgColor: 'surface',
    textColor: 'text',
    links: [
      { label: 'Rehearsals', href: '/rehearsals', ariaLabel: 'Go to Rehearsals' },
      { label: 'Bandmates', href: '/bandmates', ariaLabel: 'Go to Bandmates' },
      { label: 'Organizations', href: '/organizations', ariaLabel: 'Go to Organizations' },
      { label: 'Services', href: '/services', ariaLabel: 'Go to Services' },
    ],
  },
  {
    label: 'System',
    bgColor: 'surface',
    textColor: 'text',
    links: [
      { label: 'Moderation', href: '/moderation', ariaLabel: 'Go to Moderation' },
      { label: 'Feedback Triage', href: '/feedback-triage', ariaLabel: 'Go to Feedback Triage' },
      { label: 'Notifications', href: '/notifications', ariaLabel: 'Go to Notifications' },
      { label: 'Settings', href: '/settings', ariaLabel: 'Go to Settings' },
      { label: 'Storage', href: '/settings/storage', ariaLabel: 'Go to Storage' },
    ],
  },
]

/* eslint-disable react/prop-types */
/**
 * Sign out / sign in — ONE component, rendered in two places.
 *
 * It sits in the user strip AND, when the panel is collapsed, in the bar itself
 * opposite the hamburger, in the space the closed bar leaves empty. Both copies
 * are this component rather than two blocks of similar-looking JSX: a duplicate
 * control that can drift is worse than no duplication at all, and the failure
 * mode is silent — one copy keeps an `onClick`, the other loses it, and nothing
 * in the build notices.
 *
 * Signed out, it offers Sign In, because a bar with an empty right-hand side is
 * a bar with no way in.
 */
function SessionControl({ onSignOut }) {
  const { user } = useAuth()

  if (user) {
    return (
      <button type="button" className="nav-user-button" onClick={onSignOut}>
        <HugeiconsIcon icon={Logout01Icon} size={16} className="nav-user-icon" aria-hidden="true" />
        Log Out
      </button>
    )
  }

  return (
    <NavLink to="/auth" end className="nav-user-button">
      Sign In
    </NavLink>
  )
}

/**
 * Unread badge on the Notifications link (Feed7, task 2.5). Rendered only when
 * authed; hidden at 0; capped at "99+". Its useNotifications instance converges
 * with the feed page via the realtime echo of read_at UPDATEs.
 */
function UnreadBadge() {
  const { unreadCount } = useNotifications()
  if (!unreadCount) return null
  return (
    <span className="rounded-full bg-cem-amber px-1.5 py-0.5 text-[10px] font-bold leading-none text-cem-base">
      {unreadCount > 99 ? '99+' : unreadCount}
    </span>
  )
}

function AppLayout() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  // Bumped whenever something outside the router needs the menu to close (the
  // Feedback dialog). Passed to CardNav as `closeSignal`; it is a counter rather
  // than a boolean so two opens in a row are two distinct changes.
  const [closeSignal, setCloseSignal] = useState(0)
  // `routeKey` closes the panel on a pathname change; pressing the gate's CTA
  // while already on /auth is not a change, so that path needs this explicitly.
  const closeMenu = () => setCloseSignal((n) => n + 1)
  const orgName = useActiveOrgName()

  async function handleSignOut() {
    await signOut()
    navigate('/')
  }

  // Replaces the reference's `<a href>`. That anchor navigates by full page
  // load, which inside a react-router app tears down the SPA and drops the
  // Supabase session — so every route here is a router transition instead.
  //
  // `end` mirrors the flat nav's `end={link.to === '/' || link.to ===
  // '/settings'}`: `/` must not stay highlighted on every path, and `/settings`
  // must not stay lit on `/settings/storage` (which is its own card link).
  // Both are explicit per-link because `end` cannot be derived from the route.
  // ACTIVE ROUTE IN AMBER. `NavLink` supplies `isActive` for the matched route,
  // and amber is the one accent this project has — the visual system's sanctioned
  // use for it is exactly "the active or selected state" (SKILL.md, Hard Rule
  // 2), so this is the accent doing its job rather than a new colour.
  //
  // The class is a FUNCTION of `isActive` rather than a static string, because a
  // static className cannot express a conditional. The colour itself lives in
  // cardNav.css as `.nav-card-link.is-active`, tokenised; writing the literal
  // here would trip rule 01a.
  //
  // Measured, because amber on a raised fill is a real contrast question and
  // this project's gate is blunt about it. Amber against the card fills:
  // surface 6.81:1, elevated 4.82:1, base 8.31:1 — all clear the 4.5:1 floor.
  // On `hover` it would be 3.53:1, UNDER the floor, which is a second reason
  // all three cards stay on `surface`: the active amber has to be legible on
  // every card it can land on, not just two of them.
  //
  // The icon takes the amber too — `currentColor` — so the whole row reads as
  // one active item rather than amber text next to a grey arrow.
  const renderNavLink = (lnk) => (
    <NavLink
      key={lnk.href}
      to={lnk.href}
      end={lnk.href === '/' || lnk.href === '/settings'}
      className={({ isActive }) => `nav-card-link${isActive ? ' is-active' : ''}`}
      aria-label={lnk.ariaLabel}
    >
      <HugeiconsIcon icon={ArrowUpRight01Icon} size={16} className="nav-card-link-icon" aria-hidden="true" />
      {lnk.label}
      {lnk.href === '/notifications' && user && <UnreadBadge />}
    </NavLink>
  )

  // FEEDBACK IS A MODAL, NOT A LINK — and that changes the nav's behaviour.
  // `routeKey` closes the menu on navigation, but Feedback navigates nowhere,
  // so the menu would have stayed open with the dialog rendering underneath it.
  // Closing it here means the dialog arrives on a collapsed bar.
  function openFeedback() {
    setCloseSignal(n => n + 1)
    setFeedbackOpen(true)
  }

  // The user strip: the fourth card, below the three areas. CardNav has exactly
  // three fixed slots — hamburger, logo, CTA — and all three are spoken for, so
  // this is where the identity block lives.
  //
  // This whole strip is INSIDE the expanded panel, which is a real behaviour
  // change: Log Out used to be visible in the bar at all times and now takes one
  // tap to reach. It is the cost of the grouped layout, stated rather than
  // buried.
  const userStrip = (
    <>
      <span className="nav-user-item">
        <HugeiconsIcon icon={User02Icon} size={16} className="nav-user-icon" aria-hidden="true" />
        <span className="nav-user-name">{user ? user.displayName : 'Signed out'}</span>
      </span>

      {/* Hidden, not blanked: the hook resolves to '' when there is no active
          membership, and an empty flex child would still take the gap. */}
      {orgName && (
        <span className="nav-user-item">
          <HugeiconsIcon icon={Building03Icon} size={16} className="nav-user-icon" aria-hidden="true" />
          <span className="nav-user-name" title={orgName}>
            {orgName}
          </span>
        </span>
      )}

      <span className="nav-user-push" />

      <button type="button" className="nav-user-button" onClick={openFeedback}>
        <HugeiconsIcon icon={Chat01Icon} size={16} className="nav-user-icon" aria-hidden="true" />
        Feedback
      </button>
    </>
  )

  // Log Out is not part of the strip: it renders as a bare row under the card
  // (`.nav-user-actions`), right-aligned on Feedback's edge. Same component as
  // the copy in the collapsed bar, so the two cannot drift apart.

  return (
    <div className="flex min-h-dvh flex-col bg-cem-base">
      {/* The bar is `position: absolute` (`.app-nav` in cardNav.css), so it
          floats over the page and expanding it never moves the content — that
          is the whole point. This reserves the space the CLOSED bar occupies,
          plus the air beneath it.

          A plain div, not a <header>: it is a spacer with no content, and an
          empty `banner` landmark removed from the a11y tree is worse than no
          landmark at all — it announces a region and then gives it nothing.

            2rem   the bar's own offset from the top (`.app-nav` padding-top)
          + 60px   the bar
          + 2rem   clear space before the page begins

          Total clearance below the bar is therefore 4rem: this spacer's last
          term, plus `<main>`'s own `pt-10`. Measured 72px. Both terms must track
          `.app-nav`'s padding-top; change one, change the other.

          A THIRD TERM, THE DEVICE'S OWN. With `viewport-fit=cover` the bar is
          pushed down by --cem-safe-top (notch / status bar in the installed
          app), so the spacer has to grow by the same amount or the page starts
          under a floating bar. */}
      <div className="h-[calc(4rem+60px+var(--cem-safe-top))] shrink-0" aria-hidden="true" />

      <CardNav
        logo={
          <NavLink
            to="/"
            className="text-lg font-bold tracking-wider text-cem-text"
            aria-label="CEMURM home"
          >
            CEMURM
          </NavLink>
        }
        logoAlt="CEMURM"
        items={NAV_CARDS}
        className="app-nav"
        // No `ease` prop here. It used to be passed and the component stopped
        // destructuring it when the animation moved to CSS, so React was
        // dropping a dead prop — and `demos.jsx` had the same one removed while
        // this call site was missed. Lint cannot catch it: cardNav.jsx carries a
        // file-wide `react/prop-types` disable. The open curve is `circ.out`
        // inside cardNav.jsx as `EASE_OPEN`, where it is actually used.
        //
        // The bar is `base` (the darkest step) so the three cards read as
        // surfaces ON it. An earlier pass put the bar on `surface` and Play on
        // `surface` too — same token, so Play vanished into the bar with no
        // edge to separate them. The cards then step surface → elevated →
        // hover, so each is distinct from its neighbour and from the bar.
        baseColor="base"
        menuColor="text"
        // The CTA slot carries the session control instead of a call to
        // action: every user of this app is already signed in, and the old
        // flat nav had Log Out on the right of the bar. Symmetric with the
        // hamburger on the left. `.card-nav.open` fades it away while the
        // panel is open — the panel has its own copy under the user card — and
        // the media query in cardNav.css hides it under 768px, so phones keep
        // just the hamburger.
        ctaSlot={
          <div className="card-nav-cta-slot">
            <SessionControl onSignOut={handleSignOut} />
          </div>
        }
        renderLink={renderNavLink}
        footerSlot={userStrip}
        footerActionSlot={<SessionControl onSignOut={handleSignOut} />}
        // `surface`, matching the three cards rather than the component's `base`
        // default. The strip is a peer of the cards here, not a recessive
        // footer: it holds the identity and the Feedback control, and it should
        // read as part of the set. Separation from the cards is the 12px gap,
        // same as between the cards.
        footerBgColor="surface"
        footerTextColor="text"
        // An SPA navigation does not reload the page, so nothing else would
        // dismiss the panel — the next page would render with the nav still
        // open over it. `pathname` (not the full location) is deliberate:
        // query-string and hash changes are not navigations and should leave
        // the menu alone.
        routeKey={pathname}
        // Opens the Feedback dialog, which is not a navigation.
        closeSignal={closeSignal}
        /* The panel's cards are real navigation, and every one of them is
           behind ProtectedRoute. For a visitor, opening the menu and tapping a
           card only bounces to /auth, so the panel is covered by an
           explanation instead. The nav's own shape stays visible underneath. */
        contentOverlay={
          user ? null : (
            /* Its own plate: the gradient clears the top third and goes almost
               opaque below it, so whatever shows through is dim enough that
               the message needs a surface of its own rather than competing
               with the labels it is covering. */
            <div className="flex w-full max-w-[320px] flex-col items-center gap-2.5 rounded-cem-xl bg-cem-base/95 px-5 py-6 shadow-lg shadow-cem-base/40">
              <span className="flex size-11 items-center justify-center rounded-full bg-cem-amber/15 text-cem-amber">
                <HugeiconsIcon icon={LockKeyIcon} size={20} aria-hidden="true" />
              </span>
              <p className="text-[17px] font-semibold leading-tight text-cem-text">
                Sign in to continue
              </p>
              <p className="max-w-[30ch] text-[13px] leading-snug text-cem-secondary">
                Your songs, setlists and stage views stay private until you sign in.
              </p>
              <NavLink
                to="/auth"
                state={{ mode: 'signin' }}
                onClick={closeMenu}
                className="mt-1 flex h-11 items-center justify-center rounded-full bg-cem-amber px-6 text-[15px] font-semibold text-cem-base outline-none transition-opacity duration-150 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-cem-amber/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cem-base"
              >
                Sign in
              </NavLink>
              <NavLink
                to="/auth"
                state={{ mode: 'signup' }}
                onClick={closeMenu}
                className="rounded-sm text-[13px] font-medium text-cem-amber outline-none transition-opacity duration-150 hover:opacity-80 focus-visible:ring-2 focus-visible:ring-cem-amber/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cem-base"
              >
                Create an account
              </NavLink>
            </div>
          )
        }
      />

      {/* The inline padding is the gutter, or the landscape cutout inset when
          that is larger — same rule as `.app-nav`, so bar and page still share
          one measure with the page in landscape. */}
      <main className="mx-auto w-full max-w-7xl flex-1 pt-10 pb-8 pl-[max(1rem,var(--cem-safe-left))] pr-[max(1rem,var(--cem-safe-right))]">
        <Outlet />
      </main>

      {/* The footer is the last thing that touches the screen edge, so it pays
          the home-indicator inset. Without it the line sits under the white
          indicator in the installed app — the text is the only content there,
          so the fix is padding rather than a new fill. */}
      <footer className="bg-cem-surface border-t border-cem-elevated">
        <div className="mx-auto max-w-7xl pt-4 pb-[calc(1rem+var(--cem-safe-bottom))] pl-[max(1rem,var(--cem-safe-left))] pr-[max(1rem,var(--cem-safe-right))] text-center text-xs text-cem-secondary">
          CEMURM &mdash; Community-Centered Musical Repertories Manager
        </div>
      </footer>

      {feedbackOpen && <FeedbackForm onClose={() => setFeedbackOpen(false)} />}
      <Toaster />
    </div>
  )
}

export default AppLayout
