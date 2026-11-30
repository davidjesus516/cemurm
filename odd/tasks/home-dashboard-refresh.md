# Home dashboard refresh

## Goal

Give the home window the same iOS language as the rest of the refreshed shell,
and make it the user's own surface: a personal greeting, a catalog of dashboard
elements they can show, hide, pin and reorder, and two ways to read it — a cover
grid and a photographic list.

## Slices

This unit ships as five dependent PRs on the `docs/visual-window-workflow`
branch (PR #566):

1. **Grid and editor** — `homeWidgets.js` (catalog + pure layout operations),
   `homePreferences.js` (per-user `localStorage` store), `HomeEditor.jsx` (sheet
   with drag and arrow-key reordering, pin and visibility switches), the cover
   grid with its notched corner, the welcome header, the six Pexels covers, and
   the dashboard-tour retarget from the dead "Performance mode" step to the
   Library card.
2. **List view** — the cinematic row: full width, cover as background in colour,
   a modest height expansion on pointer hover and on the row crossing the
   viewport centre on touch, with the secondary line revealed only when the row
   is expanded on touch.
3. **Next gig** — a mobile-first strip: countdown, gig name, local date/time
   and venue, with 44 px Setlist and Stage actions. No cover image: the first
   screen should be readable and actionable without waiting for a photograph.
   It is a catalog element (`nextgig`), first in the first-run layout, renders
   full-width wherever it is ordered, and falls back to "Nothing on the
   calendar / Plan one" so hiding is a choice rather than an empty slot.
4. **Catalog + live updates** — the strip becomes the `nextgig` widget with
   hide/pin/reorder, an empty state, realtime publication and visibility-based
   refresh fallbacks.
5. **Quick actions** — four labelled, thumb-sized shortcuts (Setlist, Song,
   Gig, Invite); the first three open their create form through `?new=1`.

The split is by deliverable, not by file: each PR leaves a working, reviewable
dashboard and can be rolled back on its own.

## Size exception

The first slice is roughly 1 190 authored changed lines (binary covers excluded
from the count), over the 400-line budget. It is labelled `size:exception`
because the alternatives are worse: the editor cannot be usefully separated
from the store it writes or the grid it changes, and a second split would put
half an editor in each PR. The second slice stays well under budget.

## Verification

Slice 1:

- `pnpm lint`, `pnpm typecheck` — clean.
- `pnpm test` — 50 files / 654 tests.
- `pnpm build` — production build succeeds.
- `bash scripts/check-visual-contract.sh` — 12 rules, 0 failing.
- Chromium at 320, 390, 768 and 1440: no horizontal overflow; grid, editor and
  drag reorder exercised; focus trapped in the sheet, Escape closes and returns
  focus to "Edit home"; drag during Escape cancels without closing.

Slice 2:

- `pnpm lint`, `pnpm typecheck` — clean; `pnpm test` — 50 files / 654 tests;
  `pnpm build` and the visual contract — green.
- Desktop Chromium at 1440: the row rests at 104 px with both lines visible and
  expands to 136 px on hover; the arrow turns amber.
- iPhone 13 emulation (`hover: none`, touch): at rest only the label shows
  (`opacity: 0` on the hint); the row crossing the centre band expands to 136 px
  and reveals the hint. Verified at two scroll positions and with
  `prefers-reduced-motion: reduce`, where the height never changes.
- 320 px viewport: no horizontal overflow in either view.

Slice 3:

- Unit tests cover the pure selection and countdown (`51 files / 660 tests`).
  The seeded "Friday Gig" (+2 days, planned, with a setlist and venue) renders
  at 390 with the card bottom at y≈572, i.e. above the fold; the Stage action
  opens `/setlists/:id/stage` and Setlist opens `/setlists/:id`.
- At 320 the venue truncates but nothing overflows; at 1440 the card turns
  horizontal (89 px tall) with a 19 rem action group instead of two
  half-card-wide buttons.
- No upcoming gig, a gig without a setlist and a failed read all degrade: the
  empty card offers "Plan one", a setlist-less gig offers only "Open gig", and
  a failed read leaves the empty state.

Slice 4 (catalog + live updates):

- The editor lists **Next gig** with handle, pin and switch; hiding it removes
  the strip, and the switch reads on by default. Verified at iPhone 13 size.
- `0053_gig_realtime.sql` adds `public.gigs` to `supabase_realtime`; the hook
  subscribes filtered by `owner_id` and also refreshes on visibility, on
  `online` and once a minute. **Limitation:** local `postgres_changes`
  subscriptions fail with `42P10` (the same error hits the existing
  notifications channel), so the realtime path could not be verified here;
  the visibility/interval path was (a DB update followed by a
  `visibilitychange` event updates the card without a reload).

Slice 5:

- iPhone 13: each of Setlist, Song and Gig opens its form and clears `?new=1`;
  Invite lands on Bandmates. The row is 69 px tall and fits at 320 px with no
  horizontal overflow.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (51 files / 660 tests), `pnpm build`
  and the visual contract are green.

## Known limits

- The arrangement is device-local (`localStorage`, keyed by user id), not synced
  to `user_preferences`.
- The account has no avatar column or upload surface, so the header uses
  initials.
- iOS Safari, VoiceOver and real touch hardware were not available; touch
  behaviour is simulated in Chromium (`hover: none`, `prefers-reduced-motion`).
