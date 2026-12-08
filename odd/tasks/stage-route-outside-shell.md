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
