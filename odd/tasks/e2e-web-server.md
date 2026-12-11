# E2E that proves the app boots — a server Playwright owns, and a spec that renders

Feature: none (test harness; no product capability changes).
Delivery: single commit on `test/e2e-web-server`.

## Objective

Make the E2E suite capable of failing when the application does not start.

## Problem

Three facts together produced a green suite that rendered nothing:

1. `playwright.config.js` set `baseURL: 'http://localhost:5173'` but had no `webServer`,
   so nothing started Vite. The port was a name, not a service.
2. The only spec, `tests/e2e/specs/hito1/fixtures-smoke.spec.js`, never navigated: it
   asserts fixture shapes and posts to GoTrue through `request`, which needs no page.
3. The harness does contain `page.goto('/')` — inside `injectSession` — but no test called
   it; the auth tests assert `typeof loginAsDemo === 'function'`. So the only navigation
   code in the repository was dead.

The consequence: all three chained jobs (`chromium` → `firefox` → `webkit`) could pass
while `supabase start` and GoTrue were the only working parts. A suite that cannot fail
for the reason it exists is not a gate; it is a duration.

## What changed

- `playwright.config.js`: a `webServer` block running `pnpm dev --port 5173 --strictPort`,
  waiting on `http://localhost:5173` for up to 120 s. `--strictPort` is deliberate: without
  it Vite silently moves to 5174 when 5173 is busy and `baseURL` keeps pointing at a
  process this config does not own. `reuseExistingServer` is `!process.env.CI` — local
  convenience only, because a server left over from an earlier session measures code that
  may no longer be in the tree. `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` are
  forwarded only when present: an empty string would override the value Vite reads from
  `.env.local`, since `process.env` wins over `.env*`.
- `tests/e2e/specs/smoke/app-boots.spec.js`: navigates to `/auth` and asserts the `Sign In`
  heading plus the `Email` and `Password` fields by accessible name. That single test
  exercises Vite serving `index.html`, the router resolving `/auth`, the lazy route chunk
  loading, `AuthProvider` settling its absent session, and the sign-in form mounting. It
  also collects `pageerror` and asserts the list is empty, because a blank root looks the
  same in a trace as a working page.

No `data-testid` was added to the application. The assertions use roles and labels the page
already exposes.

## Verification

Environment: local Docker 29.10.1, local Supabase stack up, Chromium 1255 installed.

```
pnpm test:e2e:ci --project=chromium app-boots
  1 passed (29.2s)

pnpm test:e2e:ci --project=chromium
  19 passed (27.9s)        # 18 pre-existing + the new one

pnpm lint && pnpm typecheck && pnpm test && pnpm build
  eslint clean, tsc clean, 57 files / 686 tests passed, build ok
```

The gate was checked with a mutation, not only by watching it pass. Running the same spec
against a copy of the config with the `webServer` block removed — i.e. the pre-change
state — fails:

```
page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/auth
1 failed
```

So the test fails closed when the server is absent; it does not skip.

## What this does not close

- **Login by UI is still broken.** `loginViaUi` targets `[data-testid="login-email"]`,
  `login-password`, `login-submit`, `user-menu`, `logout-button`, and none of those exist
  in `src/`; they exist only in the harness (`tests/e2e/utils/selectors.js`,
  `fixtures/auth.js`). Any spec that calls it will fail on a real server. Either add the
  attributes to the auth page or drop the helper and log in through `injectSession`.
- **The isolation fixture never runs.** `tests/e2e/fixtures/isolation.js` exports an
  extended `test` with storage/SW cleanup in setup and teardown, but no spec imports it;
  only the plain `isolateTest` function is imported, to assert it is a function. A spec
  that writes data or relies on a clean service-worker state must use that fixture.
- **Data isolation for write specs is undecided.** `--workers=1` serializes; it does not
  isolate. Read-only specs against the seed are safe, and each browser job re-runs
  `supabase db reset` in global setup, so cross-browser leakage is already impossible.
  Within a job, the first writing spec needs a cleanup strategy (factory with fixed UUIDs
  plus deletes, or a reset per test).
- **Only Chromium was run here.** Firefox and WebKit browsers are not installed on this
  machine; CI runs all three through the chained jobs.
