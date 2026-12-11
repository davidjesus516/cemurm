# E2E that signs in — helpers rebuilt on accessible names, not invented test ids

Feature: none (test harness; no product code changes).
Delivery: single commit on `test/e2e-login`, stacked on `test/e2e-web-server` (#619).

## Objective

Make the login and logout helpers work, and give them a spec so a broken helper fails a test.

## Problem

`loginViaUi` and `logoutViaUi` targeted `[data-testid="login-email"]`, `login-password`,
`login-submit`, `user-menu` and `logout-button`. None of those attributes exist in `src/`; the
only `data-testid` in the app is a canvas in the design gallery. `tests/e2e/utils/selectors.js`
was a 184-line catalogue of the same fiction, imported by nothing. And no spec called either
helper, so the harness checked `typeof loginAsDemo === 'function'` and called the login path
covered.

Two details were wrong beyond the selectors: the old logout expected `**/auth`, while
`AppLayout.handleSignOut` signs out and navigates to `/`; and both helpers waited on
`networkidle`, which Playwright documents as an unreliable readiness signal and which competes
with the service worker and realtime channels.

## Decision: accessible names, not new test ids

The app already exposes a stable contract: `Email` and `Password` labels (`htmlFor` in
`Auth.jsx`), the `Sign In` heading and submit button, `Log Out`, and the hamburger's
`Open menu` / `Close menu`. Adding `data-testid` would put test-only attributes into production
for no extra stability, and the repo has no such convention to follow. If the user-facing copy
changes, the test fails loudly — which is the desired behaviour for a contract the user reads.

`selectors.js` is deleted: it documented test ids that never existed and nothing imported it.

## What changed

- `tests/e2e/fixtures/auth.js`
  - `loginViaUi` fills by label (`exact: true` on the password, because `Show password` would
    otherwise match), clicks the `Sign In` button, waits for the URL to leave `/auth`, and waits
    for a visible `Log Out`. Authenticated is defined as "the bar offers Log Out", not as a URL:
    the destination is `location.state.from` or `/`.
  - `logoutViaUi` clicks the **visible** `Log Out`. `AppLayout` renders `SessionControl` twice
    (CTA slot and expanded panel), so an unfiltered role locator hits two nodes and fails strict
    mode. It then waits for the `Sign In` link rather than a URL.
  - No `networkidle` in either path.
- `tests/e2e/specs/auth/login.spec.js`: three tests — sign in and land on `Your dashboard`;
  a wrong password shows the `role="alert"` and stays on `/auth`; sign out returns the visitor
  state **and** removes the `sb-…-auth-token` entry from localStorage (so a reload cannot
  restore the session behind a passing test).
- `tests/e2e/utils/selectors.js`: deleted.

## Verification

Local: Docker + local Supabase, Chromium 1255.

```
pnpm test:e2e:ci --project=chromium auth   → 3 passed (35.9s)
pnpm test:e2e:ci --project=chromium        → 22 passed (35.2s)   [18 fixtures + app boot + 3 new]
pnpm lint && pnpm typecheck && pnpm test && pnpm build → all green (57 files / 686 tests)
```

Mutation, to prove the spec bites: replacing the valid password in `loginViaUi` with a literal
wrong one makes the positive test and the logout test fail at
`page.waitForURL … Timeout 15000ms exceeded`, while the wrong-password test still passes — which
is correct, that test does not depend on successful authentication. Reverted.

## Not closed

- Sign-up, email confirmation, guardian consent and password reset are separate guards and are
  not covered here.
- `tests/e2e/fixtures/isolation.js` remains unused. It is not needed by these tests: Playwright
  creates a new browser context per test, so localStorage and the service worker start clean.
  Its value is only for specs that reuse a context deliberately; that unit stays open.
- Firefox and WebKit are only exercised in CI (the browsers are not installed on this machine).
