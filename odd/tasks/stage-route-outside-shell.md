# Stage route outside the app shell

**Source:** extracted from #561 (`fix/roman-numerals`, davidjesus516), which bundled
this route move with a degree-map fix and a `ChordProRenderer` layout change. The
degree-map half is superseded by #599; the renderer half is rejected on evidence
(below). This record covers only the route move.

## What

`/setlists/:id/stage` moves out of `AppLayout` into its own top-level router branch:

```
RequireAuth → RequireGuardianConsent → /setlists/:id/stage
```

`PerformanceTooltip` stays wrapped around `StageMode`. The guards are unchanged.

## Why

`.app-nav` in `cardNav.css` is `position: absolute`, so the bar floats over the
page. On the stage surface — a tablet the musician holds while playing — the bar
covers the transport controls. What is dropped is the shell only: the bar, the
footer, and `<main>`'s `pt-10 max-w-7xl px-4` container. **`AppLayout` mounts no
provider**, so no state is lost; it renders `CardNav`, the spacer, `<main>` and the
footer, plus the Feedback dialog it owns.

The guard chain has to be repeated verbatim because a top-level branch does not
inherit the `RequireAuth` subtree. `RequireGuardianConsent` covers both Hito-4 gates
(unknown date of birth, then guardian consent), so a minor without an active consent
still gets the lock screen instead of a route around it.

`PerformanceTooltip` is not chrome: it is the "what's new in Live Performance Mode"
banner (`features/onboarding/components/PerformanceTooltip.jsx`), a shipped
onboarding surface. #561's first draft dropped it with the shell; that is the one
thing the move had to preserve.

## Verification of record

Local Supabase stack + `vite --host 127.0.0.1`, Playwright Chromium, signed in as
`demo@cemurm.app` (has `date_of_birth` 2002-10-10, adult):

| | inside the shell (main) | outside the shell (this branch) |
|---|---|---|
| `.app-nav` present | yes (14 nav links) | **no** |
| footer present | yes | **no** |
| `PerformanceTooltip` (`role="status"`) | yes | **yes** |
| stage controls rendered | yes | yes |
| signed-out visit | → `/auth` | → `/auth` |

Four sequences on the branch all render the stage: after login, a direct full load,
a reload, and a return from `/`. Signed-out navigation still redirects to `/auth`.

**Observed flake, not caused by this change and not fixed here:** the very first run
navigated to the stage ~immediately after login and the guard rendered
`DateOfBirthRequired`. `RequireGuardianConsent` reads `my_age_status` once per
`userId` and latches `readFailed` on error, so a read that loses the session race
fail-closes until the next reload. The same sequence passed on the following runs
and the guard code is untouched by this branch; recorded so nobody re-discovers it
as a regression here.

## Review response — guardian state across the route boundary

The move duplicated the guard chain, so it also remounted `RequireGuardianConsent`:
going from an admitted setlist into stage mode re-ran `my_age_status`, and an
unreadable answer fail-closes to `DateOfBirthRequired` (`AuthGuards.jsx`) — the
date-of-birth screen in the middle of a performance.

`src/app/providers/guardianSession.js` keeps the **positive** outcome of that check
for the rest of the session, per user id:

- Only an adult, or a minor whose consent reads back `active`, is recorded. A failed
  read or an unknown date of birth is never stored, so the fail-closed first check
  still runs on the next mount, and a reload still starts from nothing.
- The record is module memory keyed by user id; `RequireAuth` forgets it on sign-out,
  so one account cannot inherit another's verification.
- Nothing writes it from `user_metadata`, which is the bypass the guard exists to
  close.

In `RequireGuardianConsent` the admitted case returns `<Outlet />` *before* the
pending and fail-closed branches, so a remount neither flashes "Checking age
requirements…" nor needs a read it cannot get.

Verified: `src/app/providers/guardianSession.test.js` (5 cases — no admission before
a check, survives a remount, does not cross accounts, never treats a missing id as
verified, cleared on sign-out) plus `pnpm lint / typecheck / test / build`.

**Not verified:** the warm setlist → stage transition with the RPC actually down in a
browser. The behaviour is asserted at the cache, not end-to-end: the E2E harness has
no dev server (`playwright.config.js` has no `webServer`, #458), and the earlier
browser evidence in this record predates this change.

## Not verified

The stage's own look at tablet size beyond the assertions above (this branch changes
the route, not the surface). `scripts/check-visual-contract.sh` is green.

## Why the renderer half is not extracted

Measured on the real component (Vite + Playwright, `getBoundingClientRect`), chords
`Am`/`G7`/`Dm7` over single-letter syllables:

| | lyric x after a wide chord | chord overlap |
|---|---|---|
| `main` (flex column per segment) | pushed 14 px (49 → 72.3) | 0 px |
| #561 (chord absolutely positioned) | natural (49 → 58) | **14 px** |

So the change does not remove a defect, it swaps one 14 px defect for another, and
`-top-4` also let the 38 px degree+chord block cover the lyric in `degreeView`
(22 px measured). A correct fix has to measure chord widths and distribute spacing —
not a CSS-only change, and not a one-line move. Left for its own unit.
