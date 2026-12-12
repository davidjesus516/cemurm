# CEMURM — Agent Guide

PWA for musicians: repertoires, setlists, live performance, offline-first. React 19 + Vite 8 + Tailwind 4 against a **local** Supabase stack (PostgreSQL + GoTrue + RLS). Milestone status lives in `README.md` / `docs/mvp-scope.md` — don't duplicate it here.

## Commands

`pnpm` only. Lockfile is `pnpm-lock.yaml`; never add `package-lock.json` or run `npm install`/`npm run *`.

```bash
pnpm dev         # Vite dev server → localhost:5173
pnpm build       # production build to dist/
pnpm preview     # serve dist/
pnpm lint        # ESLint — --max-warnings 0, --report-unused-disable-directives
pnpm test        # Vitest run — characterization tests, node environment
pnpm test:watch  # Vitest watch mode
pnpm test:gherkin  # Vitest run over src/test/gherkin/ — BDD scenarios, separate tier
pnpm typecheck   # tsc --noEmit  (see "Type checking" below)
```

`pnpm-workspace.yaml` holds `allowBuilds: { esbuild: true }`; postinstall scripts are blocked by default.

Tests run on Vitest in the `node` environment — no jsdom and no testing-library, so nothing
mounts JSX. `vite.config.js` carries no `test` block; **`vitest.config.js` is the only test
config** and pins `environment: 'node'`, `include: ['src/**/*.test.{js,jsx}']` and the
`tests/e2e/**` exclusion. The `.jsx` half exists because the design suites are `.test.jsx` (they
render through `renderToStaticMarkup`); before that pattern the runner collected none of them.
Playwright (`@playwright/test`) is a separate E2E tier over `tests/e2e/specs/`, driven
by `playwright.config.js` and never by `pnpm test`. Unit tests are colocated as
`<module>.test.{js,jsx}` beside the module under test, and **characterization tests now guard the
domain layer**
(`src/domain/**`, `src/integrations/spotify.js`): they assert what the code does *today*, so a
failure is a finding to report, never a reason to edit the source or weaken the assertion.
"Verification" for JS work = `pnpm test && pnpm typecheck && pnpm lint && pnpm build`.

**Vite and Vitest move as a pair, never one alone.** Vitest declares Vite as a peer, so a Vitest
major fails hard against the Vite major it was not built for — Vitest 5 wants `vite ^6.4||^7||^8`
and dies against Vite 5. That is why this was pinned at Vitest 3.2.7 / Vite 5.4.21 for so long:
moving one without the other was guaranteed to break. #236 moved both together (Vite 6.4.3 /
Vitest 5.0.2) and the suite passed unchanged; they have since moved again, and the installed pair
is **Vite 8.3.5 / Vitest 5.0.5**. **The rule is the pairing, not the specific versions** — when one
major moves, move the other in the same change and install for real.

Verifying a dependency bump here takes one step that is easy to skip and that silently invalidates
the result: a worktree symlinked to the repo's `node_modules` runs the *old* versions, so every gate
passes against a dependency set nobody will ship. Install the new lockfile into a worktree with its
**own** `node_modules` (`pnpm install --frozen-lockfile`, never `npm install`) and run the gates
against that. Compare the built bundle before and after as well: a major bump can change output
size with no gate noticing. For #236 the JS bundle moved +3.2 kB (+0.35%), and the >500 kB chunk
warning was already there on Vite 5.

## What CI actually runs

`.github/workflows/ci.yml` (push to `main` + every PR) runs pnpm 11 / Node 22, in this order:

```
pnpm install --frozen-lockfile
→ pnpm lint
→ deno check 'supabase/functions/**/*.ts'
→ pnpm typecheck
→ bash scripts/check-test-integrity.sh
→ bash scripts/check-table-privileges.test.sh
→ node scripts/hooks/pre-tool-guard.selftest.mjs
→ node scripts/check-stack-diff.selftest.mjs
→ node scripts/check-supabase-config.selftest.mjs
→ pnpm test
→ pnpm test:gherkin
→ pnpm build
→ bash scripts/check-migrations-unique.sh
→ node scripts/check-migrations-destructive.mjs
→ bash scripts/check-doc-counts.sh
→ node scripts/check-supabase-config.mjs
→ bash scripts/check-visual-contract.sh
```

**Step order is load-bearing, not cosmetic — and the visual gate now runs LAST.** Under
`set -euo pipefail` a failing step marks everything after it **SKIPPED**, and a reviewer cannot
tell a real downstream failure from a check that never ran. So the fix was never "put new steps
before the visual gate" (which is what this file said until #337); it was to move the gate to the
end, after `test` and `build`, so its FAIL lines sit next to a known-green run. #337 did that,
alongside `check-test-integrity.sh` and a fix to rule `07`.

`pnpm typecheck` was absent from CI until #277 (merged 2026-10-07). `pnpm test:gherkin` was added
by #287 — a separate Vitest tier over `src/test/gherkin/`, not part of `pnpm test`.

**`check-test-integrity.sh` fails on `.only`, `.skip` and `.todo`** in any test file. Those are
not a failing run, they are a green run that tested less, so nothing inside the suite could see
them. Bash + grep only, same as the visual gate.

**Gates guard the guards.** `pre-tool-guard.selftest.mjs` asserts the agent rules themselves
(destructive SQL blocked, `supabase db reset` still allowed, exit 2 on a block, `size:exception`
clearing only the size verdict), `check-migrations-destructive.mjs` applies the destructive-SQL
rule to the migration files rather than to the tool call that wrote them — the same rule from the
same module (`scripts/hooks/rules.mjs`), which is what keeps the Claude Code hook, the OpenCode
plugin and CI from drifting into three policies — and `check-table-privileges.test.sh` exercises
the ACL gate's verdict logic with `docker` stubbed. That last one exists because the ACL gate needs
a live catalog and lives in `e2e.yml`, so nothing in `ci.yml` could see it: a gate that silently
always passed looked identical to a gate that worked, which is the same hole `.only` was. It is
DB-free by construction (the stub answers from variables), so it runs in `ci.yml` in milliseconds
and needs no Supabase stack. The escape hatch for the destructive-SQL rule is a comment in the
migration itself, `-- destructive-ok: <why this data is safe to drop>`, so the exception is
reviewable where the data loss would be. Comments are stripped before the scan, because `0046`
explains that a revoked grant included `TRUNCATE` and a raw regex read that sentence as a truncate
statement.

**The counts are now a gate too.** `check-doc-counts.sh` reads the migration count, the smoke
count, the feature and scenario counts and the next free migration number from `AGENTS.md` and
`docs/master-plan.md`, and compares each against the tree. It exists because the numbers in this
file have been wrong every time anybody re-counted them — five times, most recently on 2026-11-01 —
and each drift was found by hand. Fixing a number is a PR's work; this stops the next drift. If it
fails, fix the document: the tree is the fact and the prose is a copy.

**`supabase/config.toml` has its own gate, and it takes two layers.** `supabase config validate`
(CLI 3.5.0, the devDependency) exits 1 on syntax errors, unknown keys and removed keys — but a
*deprecation* is only a warning with exit 0, so the gate treats any warning as a failure. It is
also blind to a removed key holding an empty value: `[experimental] orioledb_version = ""`
reported `✓ … is valid · 0 warnings` on 2026-11-25, which is exactly how that key survived
the audit before it. So the gate also diffs the key set against the template `supabase init`
generates with the same binary. The gate converts the generated JSONC to TOML in its scratch directory.
`[functions.<name>]` is exempt because function names are per project. It is local only: no
Docker, no stack, no network. `check-supabase-config.selftest.mjs` asserts all of it, including
the empty-value case that layer 1 calls valid.

**`supabase/functions/**` is now inside a gate.** It was outside every one of them until #314:
no `tsc` (its `include` has no `supabase` path) and no ESLint (`eslint.config.js` ignores `supabase/`,
whose functions target Deno rather than Node) still hold, but CI added `deno check 'supabase/functions/**/*.ts'`.
The glob is **quoted** on purpose — unquoted, bash expands `**` as `*` (globstar is off in Actions)
and silently omits nested files. Still nothing in the JS gates reaches that path.

## E2E is a separate workflow

`.github/workflows/e2e.yml` runs on every PR to `main` and on push to `main`, as **three chained
jobs**: `chromium` → `firefox` → `webkit`, each `needs:` the previous. `pnpm test:e2e:ci` is
`playwright test --workers=1`.

It is **not** a mocked harness: `tests/e2e/global-setup.js` runs `supabase start`, polls the
`/auth/v1/health` and `/rest/v1/` HTTP endpoints (Docker health status is unreliable in CI),
then `supabase db reset`. The Supabase CLI is a devDependency. So the specs run against real RLS.

Playwright project selection is `matches(grep)` **AND NOT** `matches(grepInvert)`. Setting both to
the same regex selects zero tests while still exiting green — `chromium` therefore carries no
`grep`, and `@chromium-only` is expressed by excluding it from the other two.

`vitest.config.js` keeps `tests/e2e/**` out of the unit tier and pins the `node` environment and
the `src/**/*.test.{js,jsx}` include pattern that `vite.config.js` does not declare. The orphaned
`spike/**` exclusion is not on `main`; add it there only if a `spike/` directory actually exists.

**The Chromium job also runs the ACL gate**, `bash scripts/check-table-privileges.sh`, as its
**last** step. It needs a live catalog, so `ci.yml` cannot host it — that workflow never starts
Supabase. Here the stack is already up and reset, so the gate costs seconds. Last, not after the
tests and before the uploads, for the same `set -euo pipefail` reason as the visual gate: a step
that fails early marks everything after it SKIPPED.

What runs in `ci.yml` is its regression test, `bash scripts/check-table-privileges.test.sh`: the
same gate with `docker` stubbed, so every verdict path (each rule, the ratchet at 22/23/24, the
findings cap, empty catalog, unreachable database, missing `docker`, missing `config.toml`) is
asserted in milliseconds with no stack. The stub is strict on purpose — SQL it does not model comes
back as a non-number and the gate fails setup, so a new query announces itself instead of falling
through to a default that makes the gate look green.

It enforces three rules and warns about a fourth, all against `public`:

| Rule | What it forbids | Today |
|---|---|---|
| 01 | `authenticated` holding TRUNCATE, REFERENCES or TRIGGER on any table | 0 of 61 |
| 02 | `anon` holding any table privilege | 0 of 61 |
| 03 | the count of tables where `authenticated` holds DELETE may not **grow** (ratchet) | 23 |
| 04 | warn only: tables where `authenticated` holds UPDATE at table level, not columnar | 27 |

Rules 01 and 02 are zero-exception on purpose: no policy can refuse TRUNCATE (it evaluates no row
predicate), REFERENCES or TRIGGER, so the ACL is the only control that exists. Rule 03 is a ratchet
because 23 tables legitimately DELETE their own rows and RLS narrows each one — an allowlist of 23
entries would rot, a number that may only fall does not. The line went 23 → 22 with `0047` and back
to 23 on 2026-11-19 with explicit maintainer approval: #459 merged `0049_audience_view.sql` after
this branch was cut, and its `audience_views` DELETE is owner-scoped by `audience_views_delete_owner`
(RLS). That is the one documented raise; **from here change `DELETE_RATCHET` downward only, in the
commit that narrows the grant**, so the evidence travels with the number.

Why the gate exists at all: Supabase's default privileges grant `arwdDxtm` to `anon`,
`authenticated` and `service_role` on every **new** table in `public`. A migration writing
`revoke all ... from public, anon` removes nothing from `authenticated` — the role was never
named — so migration 0048 is born identical to these unless its author remembers. That is a
machine's job, not a reviewer's. `0047_public_table_privileges.sql` fixed the two tables that had
shipped with it (`account_erasure_requests`, `overlay_sessions`).

## Type checking

`tsconfig.json` has `allowJs` with **global `checkJs` deliberately OFF**. The vendored admin
template's `.ts/.tsx` tree **is** covered: `include` admits thirteen directories, and its eight
template ones (`src/api`, `src/components`, `src/context`, `src/hooks`, `src/layouts`, `src/routes`,
`src/types`, `src/views`) alone hold 166 files, all under `strict: true`. The `@/*` and `src/*`
path aliases map onto `src/`, so the template's import style resolves.

The JS baseline stays per-file opt-in via the canonical pragma:

- `src/domain/music/transpose.js`, `src/domain/music/annotations.js`
- `src/data/repositories/songs.js`, `src/data/repositories/setlists.js`

**Do not flip `checkJs` on globally.** Doing so type-checks everything the include can reach:
~760 errors, ~530 in files that were never in scope (rationale is recorded in `tsconfig.json`).
To bring a new module under the baseline, add `// @ts-check` to that one file — not a global
flag. Baseline history: `odd/tasks/ts-checkjs-baseline.md`.

**After any file move, verify the baseline is still alive.** This gate fails *silently*: a
wrong `include` leaves `tsc` checking one untyped file and still exiting 0.

```bash
npx tsc --noEmit --listFiles | grep -c 'cemurm/src/'   # must be > 1; 269 on 2026-11-13
```

The template's dead demo mocks (`chance` + MSW) were replaced by `src/demo/content.ts`, so neither
is a dependency. The only type package the admitted tree still needs is
`@types/react-syntax-highlighter`, used by the icon gallery.

TypeScript is **6.0.3** (downgraded from 7.0.2 for typescript-eslint compatibility, odd/tasks/tw4-stack-foundation.md L3). Both quirks re-verified on 6.0.3:
- `catch` variables infer `unknown`, so `e.message` needs a `/** @type {Error} */ (e)` cast.
- In JSDoc, an em-dash after an optional param (`@param {boolean} [name] —`) is a parse error (TS1127).

## SQL smoke tests (manual only)

`scripts/smoke/*.sql` — **26 files**, from `0021-identity-account-lifecycle.sql` and `0021-plan-freeze.sql` through `0051-onboarding-org-creation.sql`
(earlier versions of this line said "6 files, `0023`–`0028`", then "16 files … through `0039`";
re-count rather than trusting it).
**The smoke filenames do not track the migration numbers.** `0021-plan-freeze.sql` covers
`0034_plan_freeze.sql` and `0022-projection.sql` covers `0035_projection.sql` — both were
renumbered after their smokes were written, and the smokes were not renamed with them. So a smoke
name is not a migration number, and `scripts/smoke/` sitting at `0021`/`0022` is **not** evidence
that those migration slots are taken.

What has a smoke: `0021` (both `0021-identity-account-lifecycle.sql` and `0021-plan-freeze.sql`), `0023`–`0033`, `0034`/`0035` (through the `0021`/`0022` files above),
`0037`–`0039`, `0041`–`0046`, `0049`, `0050` and `0051`. What does not: `0001`–`0020`,
`0036_guardian_approve_public_sharing.sql` and `0040_fix_migration_chain_rls.sql`. They are **not**
in CI and **not** wired to any pnpm script. The invocation
exists in exactly one place in the repo, `odd/tasks/hito5-substitutions-and-coverage.md`:

```bash
supabase db reset   # REQUIRED first — see below
docker exec -i supabase_db_cemurm psql -U postgres -d postgres -X -f - < scripts/smoke/0028-import-integrations.sql
```

- **Fresh `supabase db reset` before every run. Single run only — not idempotent.** There is no transaction wrapper, so scripts commit their writes. Re-running without a reset produces false PASS/FAIL.
- Pass `-v ON_ERROR_STOP=1` or a failure mid-file won't halt.
- `supabase db query` cannot run these (single-statement only). The container name `supabase_db_cemurm` comes from `project_id = "cemurm"` in `supabase/config.toml`.
- Each file carries an `expects N PASS / 0 FAIL` line and a mandatory preamble: `set client_min_messages to notice`, `tmp_assert`, `tmp_expect_error`.
- **That `expects` line was decorative until `0043`**: `tmp_assert` only raised a NOTICE, so a file failing half its assertions ended with status 0. `0043-account-erasure.sql` is now the reference: `\set ON_ERROR_STOP on` at the top (so it does not depend on the caller's flag), a `tmp_smoke_asserts` record written by `tmp_assert`, and a closing `DO` block that raises unless exactly the declared count ran **and** all of them passed. Three of its assertions could never pass (`x is null` on a `void` return, and a `union all` of two calls counted as one row) and nobody noticed for exactly that reason. Copy the shape; the other 21 files still exit 0 on failure.
- Conventions to follow when writing one: role switches use `select set_config('role', ..., false)` (bare calls are invalid top-level); JWT via `select set_config('request.jwt.claims', '{"sub":"..."}', false)`; contract assertions run under `role postgres` (RLS filters them otherwise); use **fixed UUID literals**, never `gen_random_uuid()` (won't cross role switches); smoke fixtures live in `30000…6xx/7xx/8xx` to avoid the seed's `30000000-…` setlist family.

## Database layer

**Local, not hosted.** `docs/local-dev.md` is authoritative: this project is NOT linked to a hosted Supabase project. `README.md` and `docs/technical-spec.md` still name a hosted project URL — that text is stale, ignore it.

Migrations: **49 files on this branch**, numbered `0001`–`0051`, with **`0022` a
deliberate free gap** and **`0048` absent because an open PR claims it**. `main` today is 48
files through `0051`; this tree adds `0047_public_table_privileges.sql` on top of main's
`0049_audience_view.sql`, `0050_onboarding_invite_redemption.sql` and
`0051_onboarding_org_creation.sql`. The `0020`–`0022` window closed when
`0034_plan_freeze`
(#192/#193) and `0035_projection` (#353) landed; `0036_guardian_approve_public_sharing.sql`
(#360) is followed by `0037_offline_tie_break.sql`, `0038_offboarding_cascade.sql`,
`0039_leave_handoff_guard.sql`, `0040_fix_migration_chain_rls.sql`, `0041_gig_shared_read.sql`,
`0042_account_export.sql`, `0043_account_erasure.sql`, `0044_account_import.sql`,
`0045_respond_member_guard.sql`, `0046_feedback_triage_and_github_link.sql` and
`0049_audience_view.sql`, `0050_onboarding_invite_redemption.sql` and
`0051_onboarding_org_creation.sql`.
**The next free number is `0048`** — free on `main`, but claimed by open PR #460
(`0048_setlist_collaborator_read.sql`). #451 and #460 are the last two slots in flight; a slot is
consumed when the PR carrying it lands, which is the "free on `main` is not free for you" rule in
the paragraph below happening live.

Re-count rather than trusting this paragraph: it has been wrong five times, most recently on
2026-11-01, when it still said 38 files through `0040` with `0041` next, while `main` carried 43
through `0045`. Every merge that renumbers invalidates the sentence above it. `git ls-tree
--name-only origin/main supabase/migrations/ | wc -l` is the fact; the prose is a copy of it.

Before adding a migration, check every branch for a collision:
`git branch -r | xargs -I{} git ls-tree --name-only {} -- supabase/migrations/`. Two cautions on
that check, both learned the hard way:

- It reports collisions on **superseded** branches. `feat/hito5-in-app-feedback` still carries
  `0020_feedback.sql`, which collides with `main`'s `0020_review_batch1.sql` — but that branch is
  closed and superseded. Check the PR's state, not just the branch. Read the renumbering trail
  before trusting a number: the same feedback migration moved `0020` → `0029` and then on to
  `0033_feedback.sql`, while `0029` was taken in the meantime by an unrelated migration. "It was
  free when I looked" was true twice and false both times.
- A number free on `main` is not free *for you*. `0021` stayed free for the whole life of the four
  Hito 5 branches, which is why `0034_plan_freeze.sql` merged without a renumber — and that merge
  is what closed it. A slot is consumed when the PR carrying it lands, not when you pick it.

Filename order is the dependency order, so placement is a constraint, not a formality: `supabase db
reset` executes *every* `.sql` in `supabase/migrations/` in filename order, so a migration that
creates what an earlier one references must sort **before** it.

- **Self-contained** (creates its own tables, references only `auth.users(id)`) → position does not
  matter, so take the first free number nobody has claimed — `0048` today: `0047` went to the ACL
  fix, and the lowest free slot `0046` landed with #430. `0033_feedback.sql` is the precedent for
  renumbering when the natural slot is gone; it is self-contained, so `0033` cost nothing.
- **Must sort before an existing migration** → you cannot simply take `0048`. Land it in a genuinely
  free earlier slot, or renumber what it depends on. **`0022` is the only reserved slot left**
  (`0021` was claimed by #523, which is self-contained and so did not need the position), and
  it is kept deliberately, so claim it only knowing why it is reserved.
  Otherwise this case needs a decision (renumber the dependency, or reorder the filenames) rather
  than a free number to drop into.

Never commit an ad-hoc query script in `supabase/migrations/` (that's why `scripts/smoke/` is a
sibling directory). Never push the seed with `supabase db push`.

`supabase/seed.sql` is idempotent (`on conflict do nothing` everywhere) and defines the fixture every smoke test depends on. Three confirmed users, **all password `password1234`**:

| UUID suffix | Email | Fixture role |
|---|---|---|
| `10000000-…-0001` | `demo@cemurm.app` | org owner; owns Demo Setlist `30000000-…-001` and songs `2000…001/002` |
| `10000000-…-0002` | `isolation@cemurm.app` | outsider; **accepted** view-only collaborator on the demo setlist |
| `10000000-…-0003` | `outsider@cemurm.app` | outsider; **pending** collaborator (`accepted_at IS NULL`) |

(`docs/local-dev.md` says "two confirmed users" — stale, there are three.) Seed gotchas: GoTrue v2 scans token/phone columns as plain strings, so they must be `''` and never `NULL` or login fails; `profiles` rows are created by the `0006` trigger, so the seed only `UPDATE`s them.

Env (`.env.local`, gitignored): `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` (the `sb_publishable_…` key, not the legacy `anon` JWT) are the only required vars — `src/data/supabase.js` throws without both. Local API is `http://127.0.0.1:54321`. Optional live-provider flags (default = mock, no silent fallback): `VITE_SPOTIFY_CLIENT_ID`, `VITE_SPOTIFY_CLIENT_SECRET`, `VITE_MUSICBRAINZ_LIVE=true`, `VITE_LRCLIB_LIVE=true`.

Schema contract: `supabase/migrations/` is authoritative; `docs/database-schema-v2.md` is the model/design origin. Its §3.1 org/branch visibility matrix is a **design target, not live** — implemented RLS is owner-scoped only.

## Architecture notes that aren't obvious from filenames

The tree is post-relocation. `src/main.jsx`, `src/App.jsx` and `src/pages/` no longer exist —
several `docs/` files and `odd/tasks/*.md` still cite them.

- Entrypoint is `index.html` → **`src/app/main.jsx`**. Router: `src/app/router.jsx`. Shell
  chrome: `src/app/AppLayout.jsx`. Providers: `src/app/providers/`.
- **Two component layers, and they are not alternatives.** `src/components/ui/` is the official
  primitive library — 55 Base UI components carrying the `cem.*` tokens, imported 188 times by the
  features. `src/features/<feature>/components/` holds that feature's own pieces. The rest of
  `src/components/` (`apps`, `dashboards`, `animated-components`, `icons`, `tables`,
  `user-profile`) is vendored template cargo, not a pattern to copy.
- `src/domain/**` is pure logic with no I/O. `src/data/repositories/` holds the impure halves
  that talk to Supabase. `src/integrations/`, `src/offline/`, `src/ui/patterns/` are leaf
  modules. **`src/ui/patterns/` holds two files** (`ChordProRenderer`, `PdfChartViewer`) and is
  not the component library. `src/lib/storage.js` is the one deliberate exception left in
  `src/lib/`.
- RLS is the client-side gate. The service worker (`public/sw.js`) + IndexedDB layer does read-cache, an offline write queue, and a drain on reconnect.
- The `charts` storage bucket is **private** with owner-folder RLS (first path segment must be `auth.uid()`); reads are 1-hour signed URLs only. The 10 MB PDF cap is **app-side only** — the DB deliberately accepts oversized rows.
- Import/enrichment provider clients **never throw**: they return `{ ok: true, … }` or `{ ok: false, error: 'offline' | 'unavailable' }`, gated by `isOnline()`.
- No `src/store/` and no Zustand — state lives in React context and hooks. (CONTRIBUTING.md still claims a Zustand store exists; it does not.)

## Methodology

Four layers run in this repo. They are not interchangeable — putting an artifact in the wrong one is the most common planning mistake here.

| Layer | Owns | Home |
|---|---|---|
| **BDD** | Product truth. 50 `.feature` files, 806 scenarios. The source of what to build | `features/*.feature` |
| **Milestones** | Temporal sequencing. Hitos 1–6, and the verified slice plan | `docs/master-plan.md`, `docs/mvp-scope.md` |
| **SDD (OpenSpec)** | **Capabilities and delta specs.** One spec per capability, archived when the change closes | `openspec/specs/`, `openspec/changes/` |
| **ODD** | **Execution records.** One file per work unit, with commit SHAs and verification evidence | `odd/tasks/*.md` |

The rule of thumb: if you are writing down *what a capability is*, it goes in OpenSpec. If you are writing down *what was done and how it was verified*, it goes in `odd/tasks/`. A change that ships writes to both — an OpenSpec spec for the capability, an `odd/tasks/` record for the unit.

**Entry rule** (`docs/engineering-review-backlog.md:5`): an item is implemented only when its hito or BDD feature requires it. YAGNI is active. This is the only rule here that does not accumulate debt — do not weaken it in the name of scalability.

## gentle-ai stack from Freebuff

Freebuff is **not** one of gentle-ai's 17 supported agents (`gentle-ai install --agent` rejects it),
so gentle-ai never configures this runtime directly. Three portable surfaces are wired and usable
from a Freebuff session:

| Surface | Where it lives | How it reaches the session |
|---|---|---|
| Skills library | `~/.agents/skills` — 14 managed (`branch-pr`, `chained-pr`, `cognitive-doc-design`, `comment-writer`, `gentle-ai-bench`, `go-testing`, `issue-creation`, `judgment-day`, `rdd-defect-workflow`, `skill-creator`, `skill-improver`, `skill-registry`, `systemic-issue-triage`, `work-unit-commits`) plus `_shared/` | the `skill` tool reads that root; `gentle-ai skill-registry refresh` keeps `.atl/skill-registry.md` aligned |
| CLI tools | `gentle-ai` 4.5.0, `gga` 2.10.1, `engram` 3.7.2, `codegraph` 1.6.0 | run them through bash; `gentle-ai doctor` is the health gate |
| MCP servers | `.agents/mcp.json` (gitignored via `/.agents`) | Freebuff loads `mcp.json` from `./.agents`, `../.agents` and `~/.agents` — `context7` and `engram` are wired there |

- **MCP is resolved at session start.** After editing `.agents/mcp.json`, restart Freebuff; the first start asks to trust the `.agents` files unless launched with `--trust-agents`.
- Server entries use a **strict** schema: stdio `{type, command, args, env}`, http/sse `{type, url, params, headers}`. gentle-ai's own keys (`directTools`, `lifecycle`) fail validation, so they are omitted.
- Skills installed for gentle-ai land in the target agent's folder first (`~/.codex/skills` was the vehicle); the copies that matter here are the ones under `~/.agents/skills`.
- **Not usable from here**: agent plugins/hooks (`opencode-review-transport.ts`, Claude `PreToolUse`), `persona`, `permissions`, `theme`, and the native RDD review transport — it requires `claude-code` or `codex`. `gentle-ai review assess` is read-only and does work.

Working method stays gentle-ai's, applied proportionally: ODD sizing (understood, contained-risk work
runs inline; a feature document only when the work cannot resume from the diff), test-first when a
runnable test and a clear expected outcome exist (`pnpm test` here), and RDD review at the depth the
risk justifies — an automatic review is only due for high-risk candidates.

## Visual system

**`skills/cemurm-visual-system/SKILL.md` is the single source of visual truth.** Read it before
touching any interface. Two older sources conflict with it and are **superseded** for visual
decisions: `docs/design-system.md` and `odd/tasks/cemurm-brand-landing.md` §5–§6 (unmerged branch).
When they disagree with the skill, the skill wins.

That supersession is **partial, and the distinction matters**. `docs/design-system.md` (514 lines,
2026-09-06) is dead for colour, typography, spacing, radius and implementation priority — its
visual rules were replaced by the skill in #235. Its brand voice, mascot, notification behaviour,
onboarding, empty states and celebration triggers are still current, `docs/ux-spec.md` and
`docs/wireframes.md` cite it by section number 14 times, and it is the only record of the mascot.
**Do not delete it and do not treat a stale-looking banner as permission to.**

### Visual evidence in UI PRs

The PR template asks for screenshots on UI changes; this is how they are produced and attached, so
the reviewer sees the same state before and after instead of a description of it.

- **Capture with `scripts/capture-ui.mjs`.** It signs in with the seed owner and screenshots a
  390×844 viewport (DPR 2, reduced motion) against the local stack, so a still is reproducible. Run
  it once on the base branch and once on the change, with the same `--click`/`--then` selectors on
  both sides:

  ```bash
  node scripts/capture-ui.mjs --out /tmp/before.png
  node scripts/capture-ui.mjs --out /tmp/after.png --click '[aria-label="Edit home"]'
  ```

  It needs the local stack from `docs/local-dev.md` (`supabase start`, `pnpm dev`) and the seed
  credentials. Pass `--url` when the dev server is not on `localhost:5173`.

- **Attach with `gh --attach`** (gh ≥ 2.99), never by committing images to the repo. A
  `![alt](./before.png)` reference in the body file is rewritten to the uploaded asset, so a
  before/after table works and the diff stays clean:

  ```bash
  gh pr comment 123 --body-file /tmp/evidence.md \
    --attach /tmp/before.png --attach /tmp/after.png
  ```

- **A still is a state, not a motion.** An exit animation, a spring or a velocity handoff looks
  identical in both captures; say so in the PR instead of implying the screenshots prove it.

## UML diagrams

**`skills/cemurm-uml-diagrams/SKILL.md` is the entry point for any UML diagram.** Read it before
creating or regenerating one under `docs/uml/`. Two facts it encodes that are easy to get wrong:
archify has **no** use-case type and draws rectangles, so UML shape comes from PlantUML via a
local Kroki and archify contributes only the viewer; and Kroki returns HTTP 400 on two or more
comment lines, so `.puml` files carry none. Generated `*.html` / `*.svg` are outputs — edit the
`.puml` or the pipeline, never the artifact.

The direction is the **macOS / Apple design language**, keeping the project's colour essence: a dark
ramp plus **one** amber accent. Classify the surface before styling it — the tiers have different
rules, and the failure mode is styling a live-performance surface like a product screen:

| The surface is | Tier | Rule |
|---|---|---|
| Nav, settings, dialogs, forms, auth, empty states | 1 | Full macOS language; materials allowed |
| Song and setlist lists, tables, editors | 2 | Partial; no material, no decorative shadow |
| `src/features/stage/pages/StageMode.jsx` — the musician's tablet | 3a | Full macOS language; radius and depth are correct here |
| `src/features/stage/**/Overlay*.jsx` — the OBS projector surface | 3b | **Chrome-free.** No radius, shadow, translucency, gradient or personal annotation |

Touched → tier 1 or 3a. Read at distance in a dark room → tier 3b.

```bash
bash scripts/check-visual-contract.sh   # the visual gate; runs LAST in CI, after test and build
```

Two things the gate cannot tell you, because they are measured, not published: **Apple publishes no
numeric corner radius, spacing scale, elevation ladder or motion duration** — every such token in
`assets/tokens.css` is a project decision tagged as such. And **`corner-shape` is unavailable on
Safari iOS and Firefox Android**, so the macOS squircle cannot ship natively; `backdrop-filter`,
which carries the same visual language, is available everywhere.

## Conventions

- **`.jsx`/`.js` in the product, `.tsx`/`.ts` in the primitive and vendored layer.** `src/features/**`,
  `src/domain/**` and `src/data/**` are plain JS/JSX (116 `.jsx`, 131 `.js`); `src/components/ui/`
  and the template trees are TS/TSX under `strict` (166 files, 153 `.tsx`). Match the file you are
  editing instead of converting it, and never flip `checkJs` globally to "fix" the split.
- Tailwind only — no CSS modules, styled-components, or inline styles.
- Components `PascalCase.jsx`; hooks `camelCase` with `use` prefix; utilities `camelCase`.
- Conventional Commits. Feature branches from `main` (`feat/my-feature`). PRs stay ≤400 changed lines; bigger work ships as chained `-prN-` slices (precedent: `feat/hito-3-notifications` + children, `feat/ts-checkjs-baseline` + children). Dependent slices use GitHub's native stacks via the `chained-pr` skill (`gh stack`). Merge is always a human decision.
- ESLint's `no-unused-vars` uses `varsIgnorePattern: '^[A-Z_]'`, so uppercase bindings (JSX components) are exempt from the unused check — don't "fix" that by renaming.
- **CONTRIBUTING.md is stale**: it says `npm install`, `npm run lint`, and lists a `src/store/` Zustand layer. Ignore those; use pnpm and the layout above.

## Delivery workflow (standing authorization)

The maintainer set this working agreement on 2026-09-27. It is standing, not per-PR:

1. Work lands as work-unit commits on the current feature branch.
2. When a unit is ready to ship, **update the branch and open the PR to `main`** yourself. Do not stop and ask for push/PR permission again — it is granted here for this cycle.
3. **Fix what breaks to make it correct.** Invasive refactors, signature changes, updating dependent call sites and docs are pre-authorized when they are required to land the unit honestly. Do not let a failing gate defer the decision.
4. **Merge stays human.** You open the PR; the maintainer approves and merges. Never merge or push to `main` directly.
5. Report honestly: if a check fails, a gate was weakened, or a spec conflict was found, say so in the PR body. Do not present a green run as covering something it does not.
6. **Notify, do not wait silently.** A PR that sits at `REVIEW_REQUIRED` with nobody notified is indistinguishable from a PR nobody opened. So:
   - **Request the reviewer who can actually approve**: `gh pr edit <n> --add-reviewer <the collaborator who did not push>`. `require_last_push_approval` makes the approver a function of authorship, not a fixed name: `davidjesus516` reviews PRs authored by `Antony-Figueroa`, and vice versa. The request is the notification — but **verify it landed**, because `gh` returns exit 0 while silently dropping a request aimed at the PR author (`reviewRequests` stays empty).
   - **When you push new commits onto a PR that already has an approval**, leave a comment mentioning the approver (`@<approver>`) explaining what changed and why. GitHub does not re-notify a reviewer for later pushes.
   - **When a check goes red**, say so in the same thread. Do not let a failing gate sit in the checks tab.

   The repo's ruleset sets `require_last_push_approval`, so the last pusher cannot approve their own
   PR. **That is deliberate and correct — approval on `main` must be a second pair of eyes.** It does
   not remove the obligation to make the request, or to say so out loud when the branch moves.

7. **Dependent slices are native GitHub stacks, not hand-built chains.** Follow the `chained-pr` skill: `gh stack init`, `gh stack submit`, `gh stack rebase` + `gh stack push`, and `gh stack merge <n>`. The bottom PR targets `main` (or the tracker branch in a feature-branch-chain), and each later PR targets the branch immediately below it; pointing every child PR at `main` prevents stack detection. `gh stack merge` is all-or-nothing and respects required checks — never use `gh pr merge --admin` or the hand-built async-merge recipe in `odd/tasks/pr-queue-merge-drain.md:401-418` for a stack member. No organization or extra GitHub setting is needed: `gh` ≥ 2.90, `git` ≥ 2.20 and `gh extension install github/gh-stack` are the only prerequisites.

The one limit on clause 3: **a failing characterization test is fixed in the source, never in the assertion.** Once the suite lands (M0b), it records current behaviour on purpose (`odd/tasks/cemurm-brand-landing.md` §12.1). Editing a test to go green, loosening a threshold, or adding a skip to clear a gate hides a regression. If a test genuinely encodes a wrong expectation, that is a finding to report, not to silently rewrite. The same rule governs any future test: a red test is information, not an obstacle.

## Where the real context lives

- `docs/local-dev.md` — local stack, reset procedure, seed identities, env vars. **Read before any DB work.**
- `docs/master-plan.md` — the verified slice plan: what is on `main`, what is not, and in what order it ships. **Read before starting any work that is not a trivial fix.** Supersedes the Hito 5/6 status claims in `docs/mvp-scope.md`, which are stale.
- `docs/engineering-review-backlog.md` — open engineering debt, triggers planned work (e.g. the checkJs baseline).
- `odd/tasks/*.md` — one feature record per shipped unit, with commit SHAs, verification evidence, and deviations. This is where commands and rationale that never made it into `docs/` actually live; check here when a procedure seems undocumented.
- `features/*.feature` — Gherkin specs; the product source of truth, ahead of the README.
- `openspec/specs/` — shipped capability specs.
