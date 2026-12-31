import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { DesignPageSkeleton } from '../features/design/components/skeleton.jsx'
import AppLayout from './AppLayout.jsx'
import {
  RedirectIfAuthed,
  RequireAuth,
  RequireGuardianConsent,
} from './providers/AuthGuards.jsx'
import { AuthProvider, useAuth } from './providers/useAuth.jsx'
import { ModuleRouter, ModuleStateProvider } from './moduleRouting.jsx'
import { RequireSystemAdmin } from './guards/RequireSystemAdmin.jsx'
// L5 — every route element below is React.lazy. Section 7.1 makes this a
// PREREQUISITE for the landing, not an optimisation: before it, the whole app was
// one 295 kB gzip chunk, so `motion` (measured at 43 kB gzip) rode along to every
// signed-in session that will never scroll it — a violation of plan 7.3's
// "landing chunk only" and of visual-system hard rule 5.
//
// The landing's own reason to be here is the same file's import of `motion`:
// only the landing chunk pulls it, so an authenticated session at /songs does not
// fetch it at all. That is the whole point of the split, and it is measurable in
// section 10 of odd/tasks/landing-page.md.
//
// WHAT IS DELIBERATELY STILL EAGER, and why:
//   AppLayout, AuthGuards, AuthProvider — auth must resolve before any route
//   renders, and AuthGuards imports the minors repository, so the Supabase
//   client is reachable from the entry chunk regardless of what is lazy. That is
//   the honest reason the landing cannot reach 120 kB yet: making the client lazy
//   is B3 in the plan's team split, a behaviour contract change owned by
//   davidjesus516, because it moves WHEN a missing-env throw fires.
//
// ROUTE ORDER IS UNCHANGED. Every entry below sits exactly where it sat before,
// with its own comment intact. Nothing was reordered, merged or removed — the
// top-level /external-display and /overlay/:token entries, /guardian/confirm
// outside the auth guards, and the '*' catch-all all keep their positions and
// their reasons.
//
// The Suspense fallback is `null`, matching the guards' own existing behaviour:
// RequireAuth returns literal null while the session loads, so a blank frame
// during a chunk fetch is not a new visual state on this app. It adds no markup
// and no class, which is what "invisible in the browser" requires.
const defer = (element) => <Suspense fallback={null}>{element}</Suspense>

const Home = lazy(() => import('../features/shell/pages/Home.jsx'))
const Songs = lazy(() => import('../features/repertoire/pages/Songs.jsx'))
const SongDetail = lazy(() => import('../features/repertoire/pages/SongDetail.jsx'))
const Setlists = lazy(() => import('../features/setlists/pages/Setlists.jsx'))
const SetlistDetail = lazy(() => import('../features/setlists/pages/SetlistDetail.jsx'))
const AudienceView = lazy(() => import('../features/setlists/pages/AudienceView.jsx'))
const ExportHistory = lazy(() => import('../features/setlists/pages/ExportHistory.jsx'))
const Gigs = lazy(() => import('../features/gigs/pages/Gigs.jsx'))
const GigDetail = lazy(() => import('../features/gigs/pages/GigDetail.jsx'))
const Bandmates = lazy(() => import('../features/bandmates/pages/Bandmates.jsx'))
const Organizations = lazy(() => import('../features/orgs/pages/Organizations.jsx'))
const OrganizationMembers = lazy(() => import('../features/orgs/pages/OrganizationMembers.jsx'))
const OrganizationModuleSettings = lazy(() => import('../features/orgs/pages/OrganizationModuleSettings.jsx'))
const Services = lazy(() => import('../features/services/pages/Services.jsx'))
const ServiceDetail = lazy(() => import('../features/services/pages/ServiceDetail.jsx'))
const SubstitutionAssignment = lazy(() => import('../features/services/pages/SubstitutionAssignment.jsx'))
const Rehearsals = lazy(() => import('../features/rehearsals/pages/Rehearsals.jsx'))
const RehearsalDetail = lazy(() => import('../features/rehearsals/pages/RehearsalDetail.jsx'))
const Notifications = lazy(() => import('../features/notifications/pages/Notifications.jsx'))
const StageMode = lazy(() => import('../features/stage/pages/StageMode.jsx'))
const Overlay = lazy(() => import('../features/stage/pages/Overlay.jsx'))
const ExternalDisplay = lazy(() => import('../features/stage/pages/ExternalDisplay.jsx'))
const Projection = lazy(() => import('../features/projection/pages/Projection.jsx'))
const ProjectionDisplay = lazy(() => import('../features/projection/pages/ProjectionDisplay.jsx'))
const Auth = lazy(() => import('../features/auth/pages/Auth.jsx'))
const GuardianConfirm = lazy(() => import('../features/auth/pages/GuardianConfirm.jsx'))
const Practice = lazy(() => import('../features/repertoire/pages/Practice.jsx'))
const PublicLibrary = lazy(() => import('../features/library/pages/PublicLibrary.jsx'))
const Profile = lazy(() => import('../features/library/pages/Profile.jsx'))
const Moderation = lazy(() => import('../features/moderation/pages/Moderation.jsx'))
const Storage = lazy(() => import('../features/settings/pages/Storage.jsx'))
const Settings = lazy(() => import('../features/settings/pages/Settings.jsx'))
// S3 analytics (T6–T8): four lazy surfaces behind the same auth/consent guards
// as the rest of the app. Kept in one contiguous block so the parallel-writer
// merge of this file stays a single, reviewable hunk.
const Analytics = lazy(() => import('../features/analytics/pages/Analytics.jsx'))
const OrgAnalytics = lazy(() => import('../features/analytics/pages/OrgAnalytics.jsx'))
const RepertoireInsights = lazy(() => import('../features/analytics/pages/RepertoireInsights.jsx'))
const Engagement = lazy(() => import('../features/analytics/pages/Engagement.jsx'))
const AccountSettings = lazy(() => import('../features/settings/pages/AccountSettings.jsx'))
const FeedbackTriagePage = lazy(() => import('../features/feedback-triage/pages/FeedbackTriagePage.jsx'))
const NotFound = lazy(() => import('../features/shell/pages/NotFound.jsx'))
const Landing = lazy(() => import('../features/landing/pages/Landing.jsx'))
// S2 onboarding: setup wizard is lazy like every other route element; the two
// transient tooltip wrappers are small and apply to existing pages we must not
// edit, so they are mounted as route-level decorators around those elements.
const Setup = lazy(() => import('../features/onboarding/pages/Setup.jsx'))

// Design-system demo (/design). LAZY on purpose: it pulls in Motion (the spring
// engine behind the 35 interaction components), and no product route should pay
// for it. A static import here would put the motion library in the chunk every
// route loads, which is exactly what the ADR in docs/decisions.md warned about.
const DesignSystem = lazy(() => import('../features/design/pages/DesignSystem.jsx'))
import SetlistTooltip from '../features/onboarding/components/SetlistTooltip.jsx'
import PerformanceTooltip from '../features/onboarding/components/PerformanceTooltip.jsx'
// Dashboard template subtree (U3/S3, odd/tasks/gerencial-template-import.md).
// Mounted at "dashboard" as a sibling of the app's own route subtrees: it
// carries its own layout chrome (FullLayout), so it must NOT nest inside
// AppLayout. It is gated by RequireAuth + RequireGuardianConsent +
// RequireOrgOwner (active org_owner only), so it is no longer a public
// template surface. The theme boundary is part of the subtree.
// LAZY: every dashboard page element inside the table is already deferred by
// the template's own Loadable(lazy()) factory (src/routes/Router.tsx), so the
// route table below imports only the table and the chunk factories, never
// the dashboard views themselves.
import { Router as AdminRoutes } from '../routes/Router'
import { RequireOrgOwner } from './providers/RequireOrgOwner.jsx'
import AdminThemeBoundary from './providers/AdminThemeBoundary.jsx'

// Optional module routes declare `moduleKey`; today's routes are all untagged.
const routes = [
  // Dashboard template (shadcn-dashboard). Deliberately FIRST so its subtree
  // is unambiguous, and OUTSIDE AppLayout so the template's own
  // sidebar/header are the only chrome on a dashboard route. The guards are
  // top-level siblings of AppLayout too, so the dashboard does not inherit
  // the member nav; RequireAuth sends a signed-out visitor to /auth,
  // RequireGuardianConsent keeps the Hito 4 minor gate, and RequireOrgOwner
  // admits only an active org_owner.
  {
    element: defer(<RequireAuth />),
    children: [
      {
        element: defer(<RequireGuardianConsent />),
        children: [
          {
            element: <RequireOrgOwner />,
            children: [
              {
                path: 'dashboard',
                element: <AdminThemeBoundary />,
                children: AdminRoutes,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: defer(<Home />) },
      {
        element: defer(<RequireAuth />),
        children: [
// Hito 4: minors without an ACTIVE guardian consent never reach the
          // app routes — RequireGuardianConsent swaps them for the lock screen.
          {
            element: defer(<RequireGuardianConsent />),
            children: [
              { path: '/songs', element: defer(<Songs />) },
              { path: '/songs/:id', element: defer(<SongDetail />) },
              { path: '/songs/:id/practice', element: defer(<Practice />) },
              { path: '/library', element: defer(<PublicLibrary />) },
              { path: '/moderation', element: defer(<Moderation />) },
              { path: '/profile/:userId', element: defer(<Profile />) },
              { path: '/setlists', element: defer(<SetlistTooltip><Setlists /></SetlistTooltip>) },
              { path: '/setlists/:id', element: defer(<SetlistDetail />) },
              { path: '/exports', element: defer(<ExportHistory />) },
              { path: '/gigs', element: defer(<Gigs />) },
              { path: '/gigs/:id', element: defer(<GigDetail />) },
              { path: '/bandmates', element: defer(<Bandmates />) },
              { path: '/organizations', element: defer(<Organizations />) },
              { path: '/onboarding/setup', element: defer(<Setup />) },
              { path: '/organization/members', element: defer(<OrganizationMembers />) },
              { path: '/services', element: defer(<Services />) },
              { path: '/services/:id', element: defer(<ServiceDetail />) },
              { path: '/services/:id/projection', element: defer(<Projection />) },
              { path: '/assignment/:serviceId', element: defer(<SubstitutionAssignment />) },
              { path: '/rehearsals', element: defer(<Rehearsals />) },
              { path: '/rehearsals/:id', element: defer(<RehearsalDetail />) },
              { path: '/notifications', element: defer(<Notifications />) },
              { path: '/settings', element: defer(<Settings />) },
              { path: '/settings/accounts', element: defer(<AccountSettings />) },
              { path: '/settings/storage', element: defer(<Storage />) },
              {
                element: <RequireOrgOwner />,
                children: [{ path: '/settings/organization', element: defer(<OrganizationModuleSettings />) }],
              },
              { path: '/analytics', element: defer(<Analytics />) },
              { path: '/analytics/organization', element: defer(<OrgAnalytics />) },
              { path: '/analytics/repertoire', element: defer(<RepertoireInsights />) },
              { path: '/analytics/engagement', element: defer(<Engagement />) },
              {
                element: <RequireSystemAdmin />,
                children: [{ path: '/feedback-triage', element: defer(<FeedbackTriagePage />) }],
              },
            ],
          },
        ],
      },
      {
        element: defer(<RedirectIfAuthed />),
        children: [{ path: '/auth', element: defer(<Auth />) }],
      },
      // Second-window projection display. A sibling of the RequireAuth subtree
      // but still INSIDE AppLayout, so it keeps the nav chrome: it is a route a
      // signed-in operator opens, not a public embed like the overlay below. It
      // carries no JWT of its own — the projector window is driven by the
      // BroadcastChannel from the operator's device. Verified by loading the URL:
      // it renders "Projection ready — waiting for the operator" without
      // redirecting to /auth.
      // Design-system demo (/design): the living style guide — tokens, type,
      // controls, icons, plus the 35 spring-driven interaction components.
      // OUTSIDE the auth guards deliberately: it is a static review surface with
      // no data access and no repository calls, so it must open mid-audit without
      // a session. Not in the product nav on purpose — the nav is product
      // wayfinding, this is a design tool; reach it by URL. The fallback is the
      // page skeleton, not `null`, so the loading state has the same shape as the
      // page it replaces and the layout does not jump when the chunk lands.
      {
        path: '/design',
        element: (
          <Suspense fallback={<DesignPageSkeleton />}>
            <DesignSystem />
          </Suspense>
        ),
      },
      { path: '/projection/display', element: defer(<ProjectionDisplay />) },
      // The guardian's confirm link (Hito 4, 0031). Deliberately OUTSIDE
      // RequireAuth and outside RequireGuardianConsent: a guardian has no
      // account and no session, so either guard would bounce them to /auth and
      // dead-end the emailed link exactly as it was dead before this page
      // existed. Inside AppLayout, beside /auth, because it is an ordinary
      // signed-out page that happens to carry a one-shot capability.
      { path: '/guardian/confirm', element: defer(<GuardianConfirm />) },
      { path: '*', element: defer(<NotFound />) },
    ],
  },
  // Stage mode — the musician's tablet during a performance. OUTSIDE AppLayout
  // because `.app-nav` is `position: absolute` (cardNav.css) and floats over the
  // page: on this screen the bar covers the transport controls. What is dropped
  // is the shell only — the bar, the footer, and `<main>`'s `pt-10`/`max-w-7xl`
  // container. AppLayout mounts no provider, so nothing else is lost.
  //
  // The guards are UNCHANGED and still wrap it: RequireAuth, then
  // RequireGuardianConsent (Hito 4 — a minor without an active consent still
  // gets the lock screen here, not a direct route past it).
  //
  // PerformanceTooltip STAYS. It is the "what's new in Live Performance Mode"
  // banner (features/onboarding/components/PerformanceTooltip.jsx), a shipped
  // onboarding surface, not chrome — an earlier draft of this move dropped it
  // with the shell.
  {
    element: defer(<RequireAuth />),
    children: [
      {
        element: defer(<RequireGuardianConsent />),
        children: [
          { path: '/setlists/:id/stage', element: defer(<PerformanceTooltip><StageMode /></PerformanceTooltip>) },
        ],
      },
    ],
  },
  // Login-less clean view for a second screen or projector (Hito 5 #65).
  // OUTSIDE AppLayout and the auth guards for the same reason as the overlay
  // below: the second display gets no nav chrome and no session.
  {
    path: '/external-display',
    element: defer(<ExternalDisplay />),
  },
  // Public overlay URL for the OBS Browser Source (Hito 5 #66). Deliberately
  // OUTSIDE AppLayout and the auth guards: the CEF source gets no nav chrome
  // and no JWT — access is gated by a dedicated `overlay_sessions.access_token`
  // capability column (0032) plus the active/inactive status, via the
  // anon-visible overlay_state RPC. The param is that token, NOT the row's
  // primary key: the id is an ordinary identifier and is not accepted by the RPC.
  {
    path: '/overlay/:token',
    element: defer(<Overlay />),
  },
  // Public audience view (Hito 6 N3, T3). OUTSIDE AppLayout and the auth guards
  // for the same reason as the overlay above: the audience member scanned a QR
  // and has no account, so the app's 13-link nav and its sign-in state would be
  // furniture on a page whose only job is to be read. The param is the capability
  // token, NOT the setlist id — `get_audience_setlist` accepts nothing else, and
  // an unknown, expired or revoked token renders the same dead-link state.
  {
    path: '/audience/:token',
    element: defer(<AudienceView />),
  },
  // Marketing landing. OUTSIDE AppLayout and outside both auth guards for the
  // same reason as the two entries above: a public marketing surface gets no
  // signed-in nav chrome and no session. Inside AppLayout it would inherit the
  // 13-link nav, the sign-in state and the app's own footer — the app's
  // furniture on a page whose job is to be read before anyone signs in.
  //
  // THE PATH IS DELIBERATELY NEUTRAL, not a decision. Plan section 6 leaves it
  // open whether this page replaces `/` or lives at its own path, and option A
  // changes signed-in navigation, so the final wiring is the owner's call. At
  // `/landing` the page is reviewable now and that decision stays a one-line
  // change to this object either way.
  {
    path: '/landing',
    element: defer(<Landing />),
  },
]
const router = createBrowserRouter([{ path: '*', element: <ModuleRouter table={routes} /> }])

// eslint-disable-next-line react/prop-types
function ModuleAwareRouter({ orgId }) {
  const { user } = useAuth()
  return (
    <ModuleStateProvider userId={user?.id} orgId={orgId}>
      <RouterProvider router={router} />
    </ModuleStateProvider>
  )
}

function App(props) {
  return <AuthProvider><ModuleAwareRouter {...props} /></AuthProvider>
}

export default App