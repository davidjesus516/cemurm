# H7 — Module Activation · implementation unit

**Branch:** `feat/h7-activation` (base `origin/main`) · **Issue:** #476
**Depends on:** the BDD contract — `odd/tasks/h7-module-activation-bdd.md` and `features/module-activation.feature` (PR #591, already on `main`)

---

## Specs

The acceptance contract is `features/module-activation.feature` (17 scenarios), written before any
table existed. This unit implements the parts of it that can exist today and names, for each
scenario, where it is now pinned.

**S1** — "A newly created organization has every module enabled". The five keys are
`education`, `sessions`, `materials`, `observations`, `inventory`.

**S2** — "Org admin cannot toggle modules" / "Branch admin cannot toggle modules" / "An outsider
cannot toggle another organization's modules" → rejected with `"not authorized"`. Only `org_owner`
may toggle.

**S3** — "Module state is per organization".

**S4** — "A disabled module blocks the operation at the server boundary" → rejected with
`"module disabled"`; "A disabled module hides its navigation and routes"; "Module state does not
grant access on its own" → rejected with `"not authorized"`. Enforcement is a **product gate plus
an RPC guard, deliberately NOT in RLS**: module state never replaces authorization.

**S5** — "Re-enabling a module restores access without recreating data" / "Disabling a module never
deletes its data".

**S6** — "The musical core works with every module disabled" / "No musical operation requires a
module".

**S7** — "An unknown module key is rejected" → rejected with `"unknown module"`.

---

## Tasks

| ID | Task | Route | Evidence |
|---|---|---|---|
| T1 | Migration `0055_organization_modules.sql`: table, seed, trigger, RLS, ACL, guard | inline | `4da3227` — `supabase/migrations/0055_organization_modules.sql` |
| T2 | RPCs `get_org_modules` / `toggle_org_module` + guard `private.assert_module_enabled` | inline | `4da3227` — same migration, §5–§7 |
| T3 | Client gate: pure decision functions + unit tests | inline | `04447d2` — `src/domain/modules/moduleState.js`, `.test.js` |
| T4 | Data layer: `getOrgModules` / `toggleOrgModule` | inline | this commit — `src/data/repositories/orgModules.js` |
| T5 | Smoke SQL with real assertions (15) | inline | `0b6715e` — `scripts/smoke/0055-organization-modules.sql` |
| T6 | Doc counts | inline | `4da3227` — `AGENTS.md`, `docs/master-plan.md` |

### Explicitly NOT in this unit

The product-gate scenarios that name a concrete screen ("the navigation does not offer
'inventory'", "the route `/inventory` is not reachable"), a concrete operation ("register an
inventory loan"), a concrete data set ("inventory asset 'Violín 3/4'") and a concrete read ("the
course list") **cannot be implemented yet**, because none of those surfaces exist: there are no
education / sessions / materials / observations / inventory tables in `supabase/migrations/`, no
academic repository in `src/data/repositories/`, and no such route in `src/app/router.jsx`. The
gate's *decision function* is delivered and tested (`filterByModule`); its *wiring* lands with the
unit that ships the corresponding screens, where there is something real to hide. Same reason for
the settings screen that calls `toggleOrgModule`.

---

## Log

**L1** — "sigue" (continue with H7 — activation de módulos).

**L2** — The BDD contract was already on `main` (PR #591, `0129127`): `features/module-activation.feature`
(17 scenarios) and `odd/tasks/h7-module-activation-bdd.md`. Nothing to re-author there; `main`
measures 50 features / 806 scenarios.

**L3** — The migration slot is **0055**, not 0052. `0052` is claimed by PR #544
(`feat/assignable-tasks`), `0053` by `feat/home-nextgig-catalog` and `feat/home-quick-actions-2`,
`0054` by PR #613. Checked across `refs/heads` **and** `refs/remotes`, because a first ad-hoc scan
in a previous session got this wrong.

**L4** — The first local branch `feat/h7-module-activation` was based on an old `origin/main`
(`08de610`) and dragged an older `AGENTS.md` / `docs/master-plan.md` (Supabase CLI 3.2.0 vs 3.5.0,
the `check-table-privileges` CI step missing). The branch was recreated from the current
`origin/main`; the stale text was not carried over.

**L5** — The user's dirty tree (the Voces Que Se Unen features and the architecture docs) was
parked in `/tmp/voces-features/` and restored afterwards, untouched.

**L6** — Facts read from the tree before writing the migration, not assumed: `organizations.id`
is the uuid PK; `org_memberships` has `status` (enum `active|former|pending`), **not**
`accepted_at`; the role values are `org_owner` / `org_admin` / `branch_admin` / `instructor` /
`org_member`; the tenancy helpers are `private.session_role_in(user_id, org_id, roles[])` and
`private.is_org_member(user_id, org_id)`; `alter default privileges` covers only the `private`
schema, so a new **public** function is born with PUBLIC execute and must be revoked by hand.

**L7** — The ACL gate is the reason the migration names `authenticated` explicitly in the revoke:
Supabase grants `arwdDxtm` to `anon`/`authenticated`/`service_role` on every new table, and
`revoke ... from public, anon` alone removes nothing from `authenticated` (0047's own post-mortem).
Smoke assertion 15 pins the result: `authenticated` holds only SELECT, `anon` holds nothing.

**L8** — Smoke run 1 failed on `cannot extract elements from an object`: `toggle_org_module`
returns a jsonb **object**, and the assertion had been written for an array. Run 2 failed on
assertion 10: a `void` function does **not** return NULL in PostgreSQL, so `... is null` was the
wrong "did not raise" check — replaced by a `tmp_expect_ok` helper. Run 3: **15/15**.

---

## Verification

The table records the original run, before #630 added direct-write checks 16–18 to smoke 0055.

| Check | Result |
|---|---|
| `pnpm exec supabase db reset` | exit 0 — migration 0055 applied |
| `scripts/smoke/0055-organization-modules.sql` | **15 of 15 assertions passed** (fresh reset, single run) |
| `pnpm exec vitest run src/domain/modules/moduleState.test.js` | 1 file, **16 tests passed** |
| `bash scripts/check-doc-counts.sh` | OK — 50 migrations, 26 smokes, 50 features, 806 scenarios, 0048 free |
| `pnpm test && pnpm typecheck && pnpm lint && pnpm build` | see the commit message / PR body |

### Contract evidence and gaps

`src/data/repositories/orgModules.test.js` checks RPC arguments, state normalization and error
mapping with a simulated Supabase transport. It does not establish database permissions.

| Scenario | Pinned by |
|---|---|
| default state (all enabled) | smoke 01, 02 · unit "treats an absent payload as everything enabled" |
| org owner toggles | smoke 03, 11 · unit "reports a disabled module as disabled" |
| toggling one does not change the others | unit "hides only the disabled module" (client filtering only; smoke 12 checks a different organization) |
| module state is per organization | smoke 12, 14 |
| unknown module key rejected | smoke 07, 09 · unit "rejects an unknown key" |
| org_admin cannot toggle | smoke 04 |
| org_member cannot toggle | smoke 05 |
| branch_admin and outsider cannot toggle | Not exercised by smoke 0055. Smoke 06 checks an outsider **read**, not a toggle. |
| server boundary rejects a disabled module | smoke 08 · unit "throws module disabled" |
| navigation and routes hidden | unit "hides the navigation entry of a disabled module" (decision function; the wiring waits for the screens) |
| re-enabling restores access without recreating data | smoke 11 |
| disabling never deletes data | the module row is never deleted (migration §2–§6) · smoke 11 (row count stays 5) |
| module state grants no access on its own | smoke 06 (outsider cannot read the state) |
| musical core works with every module disabled | smoke 13 · unit "keeps the musical core visible with every module disabled" |

**Risk: item 3** — the change touches authorization (who may read/toggle module state) and adds a
new public table plus two public RPCs. Verification rule: independent review + the native review
lifecycle.

### Slice boundary and delivery shape

The unit is ~1100 authored lines, over the repo's ~400-line slice. It ships as a three-PR stack,
each PR one coherent slice and each COMMIT at or under the slice:

| PR | Branch | Base | Content | Authored lines |
|---|---|---|---|---|
| 1 | `feat/h7-module-activation-pr1-db-layer` | `main` | migration + RPCs + guard + smoke + doc counts | 597 (2 commits: 274 + 311) |
| 2 | `feat/h7-module-activation-pr2-client-gate` | PR 1 | the gate's decision functions + 16 unit tests | 307 (1 commit) |
| 3 | `feat/h7-module-activation-pr3-data-layer-record` | `main` after PR 2 | repository, repository tests and this record | <400 |

PR 1 carries the `size:exception` label: the migration and the smoke that proves it travel
together — the repo's convention is "tests and docs alongside the behavior", and splitting them
would land an unverified permission surface on `main` first. PR 2 and PR 3 are inside the budget
on their own.
