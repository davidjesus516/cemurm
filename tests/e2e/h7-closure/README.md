# H7 closure acceptance (S1, H7 head `db13883`)

This Chromium suite uses the real app, seeded users and authenticated Supabase
PostgREST. It does **not** import the stock Playwright config, run global setup,
start a server, create a database, reset data, mock requests, or change module
configuration. Run only against the parent's disposable migrated and seeded
stack, with an already-running app built from the same H7 worktree.

Preconditions: Demo Academy (`…0a1`) has all five `organization_modules` flags
persisted `false`; Isolation Org (`…0a2`) has `education` persisted `true`.
The seed must include the demo owner and isolation member, demo and isolation songs, demo
setlist with two songs, and isolation user as an **accepted view-only**
collaborator. The suite fails if those conditions are not met; it never repairs
fixtures. Song/setlist creation changes disposable data and uses unique names.

Supply `H7_APP_URL` (loopback app URL), `VITE_SUPABASE_URL` (loopback API URL)
and `VITE_SUPABASE_PUBLISHABLE_KEY` from the parent-prepared stack, without
writing credentials to files. Run from repository root:

```sh
pnpm exec playwright test -c tests/e2e/h7-closure/playwright.config.js
```

Playwright artifacts go to the system temporary directory, not the worktree.
The owner route tests the five UI checkboxes, persisted RPC state, repertoire
read/create, setlist read/create and stage next/back. The second identity must finish the redirect to `/` before the test checks
that the owner panel is absent. It also tests
its distinct module state, scoped table/RPC reads (including an ordinary
cross-org denial), own repertoire and the accepted collaborator's view-only
setlist controls. This does **not** prove H7 institutional write rejection or
history preservation (S2); those require separate SQL/fixture evidence because
this H7 head has no institutional production operation invoking the guard.
