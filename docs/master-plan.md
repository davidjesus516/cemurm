# Master Plan — CEMURM

> Authoritative sequencing for everything not yet on `main`. Written 2026-09-27 against
> verified git state at `main` = `8b66394`. Supersedes the Hito 5 / Hito 6 status claims in
> `docs/mvp-scope.md`, which were stale (see §0).
>
> Convention: ~400 changed lines per PR, chained `-prN-` slices. Larger work ships split, or
> with a written `size:exception` (precedent: `odd/tasks/hito5-substitutions-and-coverage.md:4`).

## Status of this document (2026-09-30, re-verified 2026-10-02)

**Re-scoped, not archived — and the reasoning is worth stating, because the choice was not free.**

This document is *still* the sequencing authority: it is the only artifact that orders the
remaining work, and retiring it would leave nothing authoritative for Hito 6, the ten spec
findings, or the audits. So it was re-scoped to the real remaining work rather than demoted to a
historical record. But it is no longer trustworthy as a whole, because **its central premise —
four unmerged Hito 5 branches — is gone.** Every section is now labelled:

- **Strategic pivot (2026-10-19) — current, decision-level.** Recorded *above* §0 because it
  reframes every section rather than sitting beside them: the project pivots to a native
  live-monitoring / live-sync app while the PWA continues against the same backend. It carries no
  git state, and it opens one spec conflict that blocks native work — `pwa-updates-and-storage.feature`
  still denies a native app (see that section's SC-1).
- **§0, §5, §6 — current.** Re-derived from `main` = `762a040` on 2026-09-30; re-verified
  2026-10-02 against `main` = `e849738` — no drift found in any row; re-verified 2026-10-12 against
  `main` = `c14e977` — drift found and corrected (2026-10-12 notes in §0, §2, §3, §6).
- **§1, §2, §5b — LANDED, kept for their reasoning.** The work is on `main`. The prose is preserved
  deliberately: the migration-numbering race, the `0019:184` chain-breaker and the hand-rolled
  reset bug are each a lesson that outlives the branch they were about, and this repo's own rule
  is that a superseded document is annotated, not rewritten.
- **§3, §4 — still open, and the reason to keep reading.**

The three defects this file was *written* to prevent are the reason for the labelling: it asserted
Hito 5 was unmerged long after it merged, and a planner sequencing from it would have re-planned
shipped work. Each later section below now carries the date and evidence that closed it.

## Strategic pivot (2026-10-19) — two surfaces, one backend

**Decision-level, not sequencing.** This section records a product decision that reframes everything
below it. It carries no verified git state, and no row in §0–§6 depends on it.

**What was decided (2026-10-19, by the maintainer):**

CEMURM pivots to a **native app specialized in live monitoring and live synchronization**. The PWA is
**not retired** — the two surfaces coexist against a single backend:

| Surface | Covers | Status |
|---|---|---|
| **PWA** — the current `src/` | repertoires, setlists, collaboration, offline queue: everything Hitos 1–6 and the institutional scope of #363 cover | **unchanged and continuing** |
| **Native app** — new | live monitoring and live synchronization between devices on stage | **decided, not started** |

One backend for both. Supabase stays the source of truth: the native surface reads and writes the same
schema and the same RLS policies the PWA does.

**Why this is recorded here.** PR #335 (`spike/suite-modular`, milestone #7) assumes this pivot and is
unintelligible without it — its three tracks only make sense for a live-performance instrument:

- **S1 Audio Core** (`oboe`/`cpal`, p99 ≤ 5 ms, call and screen-lock interruption recovery): a browser
  cannot reach that latency. Real-time monitoring needs a native audio path.
- **S2 P2P Sync** (mDNS, UDP heartbeat, failover < 1 s, AP roaming, no underruns under 10% loss): stage
  sync must survive the venue's network, so it cannot depend on the cloud alone.
- **S3 MusicXML Layout** (Verovio WASM, transpose < 200 ms, 50-page stress): score on screen during
  performance.

Before this decision existed, all three were correctly rejected: no hito and no BDD feature asked for
native audio or P2P, so AGENTS.md's entry rule ("implemented only when its hito or BDD feature
requires it") turned them away. **The pivot is that missing requirement** — recorded here first, so
the entry rule has something to point at.

**⚠️ Naming collision: "Fase 1" means two unrelated things.**

`docs/technical-spec.md` §10.7 (*Recommended Path*) defines a scaling ladder for the PWA:

`Phase 0 (MVP)` → `Phase 1 (Scale, >5k MAU, same stack, Upstash Redis)` → `Phase 2 (Performance, Rust
WASM)` → `Phase 3 (Independence, self-hosted PostgreSQL)` → `Phase 4 (Millions)`.

Milestone #7 and PR #335 use **"Fase 1"** to mean *this pivot*. They are unrelated. That ladder still
governs the PWA and is **not** superseded; the pivot is a parallel track, not the next rung. Until
#335's text is corrected, read "Fase 1" inside the spike as "the native pivot", never as
`Phase 1 (Scale)`.

**Spec conflicts this decision opens — declared, not resolved here.**

| # | Conflict | Consequence |
|---|---|---|
| **SC-1** | `features/pwa-updates-and-storage.feature` asserts verbatim in its NON-GOALS: "no native app-store or manual download update channel exists — updates flow only through the service worker" | The BDD files are the product source of truth and currently **deny a native app**. That feature must be reopened before any native work ships. |
| **SC-2** | The "Fase 1" / `Phase 1 (Scale)` name collision above | Disambiguate in #335 and milestone #7 before either is read as sequencing. |
| **SC-3** | The closest existing audio requirement is `features/practice-mode.feature` (metronome), which a PWA serves through the Web Audio API | Practice mode does not require native audio, so it is not evidence for S1. |

**Open decisions.** This section settles direction, not implementation:

| # | Decision | What it blocks |
|---|---|---|
| **OD-1** | Native implementation: from scratch (Swift/Kotlin, matching the spike's `oboe` + CMake) or wrapping the existing React app (Capacitor) | Whether any shipped `src/` runs in the native surface — and therefore whether S1 is a plugin or a rewrite |
| **OD-2** | Where native code lives: this repository or a separate one | CI already needs self-hosted device runners; monorepo vs. split decides how they are wired |
| **OD-3** | What exactly "live monitoring" monitors: audio (what S1 measures) or setlist/state across devices | S1 and S2 are measured against very different PASS thresholds |

**Effect on §6.** The order there sequences the **PWA** track (N0–N5) and is unchanged by this decision:
both surfaces share one backend, so the PWA work already on `main` keeps its value either way. The
native track has no entry in that order yet; it gets one once OD-1–OD-3 are settled.

## 0. State of play — verified, not read from prose

Prose in this repo has drifted. These are the facts, checked against git and code on
**2026-12-04 at `main` = `2317780`** (originally 2026-09-30 at `762a040`, re-verified 2026-10-02 at
`e849738`, re-verified 2026-10-12 at `c14e977`, re-verified 2026-11-01 at `86ab810`, re-verified
2026-11-04 after #430 merged `0046`, and re-verified 2026-12-04 after #587):

| Fact | Value |
|---|---|
| `main` | `2317780`, in sync with `origin/main` (was `d324021` at the 2026-11-04 pass, `2e5f497` when the feedback-triage chain merged, `86ab810` at the 2026-11-01 pass, `c14e977` at the 2026-10-12 pass) |
| **Test files on `main`** | **50 Vitest files** — 45 unit/characterization + 5 BDD-tier in `src/test/gherkin/` — plus **1 Playwright spec** under `tests/e2e/specs/` (was 32 at the 2026-11-04 pass, 23 at the 2026-10-12 pass) |
| **`test` script on `main`** | **present** — `package.json` has `build`, `check:visual`, `dev`, `lint`, `preview`, `test`, `test:gherkin`, `test:watch`, `typecheck`, plus the `test:e2e*` family (`test:e2e`, `:ci`, `:chromium`, `:firefox`, `:webkit`, `:debug`, `:headed`) |
| **CI on `main`** | **16 steps**: `install --frozen-lockfile → lint → deno check 'supabase/functions/**/*.ts' → typecheck → check-test-integrity.sh → pre-tool-guard.selftest.mjs → check-stack-diff.selftest.mjs → check-supabase-config.selftest.mjs → test → test:gherkin → build → check-migrations-unique.sh → check-migrations-destructive.mjs → check-doc-counts.sh → check-supabase-config.mjs → check-visual-contract.sh` (the gates run after `test`/`build` on purpose: a gate that precedes them exits 1 under `set -euo pipefail` and marks them SKIPPED) |
| **E2E on `main`** | **present** — `.github/workflows/e2e.yml`, 3 chained jobs (`e2e-chromium` → `e2e-firefox` → `e2e-webkit`, each gating the next through `needs`). The single spec today is `tests/e2e/specs/hito1/fixtures-smoke.spec.js`, which asserts fixture shapes in Node and never navigates; the real-browser spec is in open PR #458 |
| `src/` layout on `main` | post-relocation: `app/`, `components/` (Base UI primitives + vendored template trees), `data/`, `domain/`, `features/` (21 dirs), `hooks/`, `integrations/`, `lib/` (`storage.js` only), `offline/`, `test/`, `ui/patterns/`, plus `context/`, `layouts/`, `routes/`, `types/`, `views/`, `api/`, `assets/`, `content/`, `demo/`. No `store/` and no `src/pages/` — there is no Zustand |
| Feature files | **50**, 806 scenarios — was 49 / 789 before `module-activation` landed, 47 / 747 before the internal operations console, 46 / 734 before the feedback-triage feature, 42 / 656 at `8b66394` |
| Migrations on `main` | **48 files, numbered `0001`–`0051`, with `0022` a deliberate free gap and `0047`/`0048` absent because open PRs claim them** — `main` carries `0021_identity_account_lifecycle.sql` (#523), `0049_audience_view.sql` (#459), `0050_onboarding_invite_redemption.sql` and `0051_onboarding_org_creation.sql` (#549). Was 44 through `0046` at the 2026-11-11 pass, 43 through `0045` at the 2026-11-01 pass, 38 through `0040` at the 2026-10-12 pass, and 27 with a gap at `0021` before that |
| Next free migration number | **`0047`** in this tree, but claimed, not available: open PR #451 (`fix/acl-table-privileges`) carries `0047_public_table_privileges.sql` (#452 and #453 only carry it because they are stacked on #451), and open PR #460 (`feat/acl-setlist-collaborator-read`) carries `0048_setlist_collaborator_read.sql` — both still open on 2026-12-04, which is why the audience view took `0049`. `0021` is taken (#523), `0022` remains deliberately free; everything from `0036` to `0049` is taken except `0047`/`0048` (`0036_guardian_approve_public_sharing.sql`, `0037_offline_tie_break.sql`, `0038_offboarding_cascade.sql`, `0039_leave_handoff_guard.sql`, `0040_fix_migration_chain_rls.sql`, `0041_gig_shared_read.sql`, `0042_account_export.sql`, `0043_account_erasure.sql`, `0044_account_import.sql`, `0045_respond_member_guard.sql`, `0046_feedback_triage_and_github_link.sql`, `0049_audience_view.sql`) |
| Smoke scripts on `main` | **26**, `scripts/smoke/` from `0021-identity-account-lifecycle.sql` / `0021-plan-freeze.sql` to `0051-onboarding-org-creation.sql`. Not in CI and not wired to any pnpm script — manual, and a smoke filename is not a migration number |
| Hito 5 | **complete and merged.** Migrations up to `0035` all on `main`; plan-freeze and projection landed as `0034_plan_freeze.sql` / `0035_projection.sql` (renumbered in `07522a0`); #360 added `0036_guardian_approve_public_sharing.sql` |
| Hito 6 | **mostly shipped; one feature unstarted** — privacy slice: `offboarding-cascade` (`0038`/`0039`, `odd/tasks/offboarding-cascade.md`) and `account-data-export-and-erasure` (`0042`–`0044`, `odd/tasks/account-data-export-and-erasure.md`). Product slice: `export-and-sharing` (#457 sharing, #459 export history, #462 audience view), `user-onboarding` (#545–#549) and `analytics-and-insights` (#547). `cross-organization-event-collaboration` has **no implementation** — the feature file exists and no `cross-org` code does |
| Hito 7 / F1 | **membership administration shipped, account lifecycle open** — `0021_identity_account_lifecycle.sql` carries the three membership RPCs and `admin_audit_log`; `/organization/members` and `features/organization-members.feature` (13 scenarios) are live, with identity smoke at 21 PASS / 0 FAIL. `profiles.account_status`, the `org_memberships.role` CHECK, broader `FORCE RLS` and administrator suspension/reactivation are **not implemented** |
| `// @ts-check` opt-ins | **61** files (`git grep -l '@ts-check' -- 'src/**/*.js'` at `2317780`); `tsc --listFiles` reached **62** `src/` files at `c14e977` and has not been re-measured since |
| `docs/design-system.md` | superseded in part by `skills/cemurm-visual-system/` (PR #235, commit `5547150`); banner added in #238 |

**`docs/mvp-scope.md` was wrong on Hito 5, twice.** It first stated "Nothing from Hito 5 is merged
to main yet" and "Migrations 0021+ exist only on those branches", repeated in its Milestone Summary
and Progress Log (corrected on `fix/stale-docs`, 2026-09-29). It then *still* described the
plan-freeze chain as unmerged at PR 3/10, which was also wrong by then. Plan-freeze merged via
#192/#193, alongside congregation projection and in-app feedback. Corrected again 2026-09-30.

> **✅ RESOLVED 2026-10-12 — the gate is green on `main`.** `bash scripts/check-visual-contract.sh`
> exits **0** (12 rules checked, 0 failing) against `c14e977`: rule `01b` was retired by the
> ratchet step 1 (default-palette utilities down to 5 occurrences across 4 files), rule `02`
> (dead accents) sits exactly at its ceiling (`234`/`234`), and the `06` defect at
> `DateOfBirthRequired.jsx:101` was fixed. N0 in §6 is done. The text below is the failure state.

**🔴 One gate is red on `main` right now.** `bash scripts/check-visual-contract.sh` exits **1**
with 3 failing rules: `01b` default-palette utilities 92 vs ceiling 82; `02` dead accents 274 vs
ceiling 252; `06` one `text-cem-secondary` on a raised fill at
`src/features/auth/pages/DateOfBirthRequired.jsx:101`. Two are ceiling overflows — Hito 5 code
pushed usage past the recorded ceilings — and one is a real single-line defect. Because CI runs
this gate, **CI on `main` is red.** Verified 2026-09-30 by stashing every local edit and re-running
on a pristine checkout: the failure is pre-existing, not caused by this change. Re-verified
2026-10-02: `gh run list --branch main` shows the CI job failing on the #274, #275 and #276 merge
pushes (CodeQL green on the same pushes). It needs its own PR; nothing here may paper over it.

## 1. 🔴 The blocker: `main` has no regression net

> **RESOLVED.** This section described the state at `8b66394`. The net now exists: `main` carries
> **12 characterization test files (307+ passing tests as of `e849738`)**, CI runs them, and a
> separate BDD tier (`pnpm test:gherkin`, 5 files over `src/test/gherkin/`) was added in #287. The reasoning below is kept because it
> explains why the plan was ordered this way, and because the atomicity failure it identifies is
> the same rule the project now enforces on every PR.
>
> Original framing, at the time: "There is no test runner and no test file on `main`. CI runs lint
> and build, so a behaviour regression passes green and merges."

This inverts the priority of everything else. Until a net exists:

- the 12 unmerged Hito 5 commits ship blind;
- the ten spec findings can be "fixed" with no way to prove the fix changed only what it should;
- the refactor work on `feat/cemurm-brand-landing-pr1b-boundary-refactors` has no proof of
  faithfulness on `main` at all.

**Consequence:** PR 1a must land before PR 1b-0 — the characterization tests import from
`src/domain/**` and `src/integrations/**`, paths that only exist after the relocation. There
is no way to take the tests without the moves.

### P0 — the net (2 PRs, from the existing branch) — **LANDED**

| Slice | Content | Diff | Risk | Outcome |
|---|---|---|---|---|
| **M0a** | PR 1a: relocate 111 modules into the ADR 0002 boundaries. Import paths only. | 111 files, renames | **None** — bundle verified byte-identical | Landed |
| **M0b** | PR 1b-0: Vitest 3.2.7 + characterization tests + `test` script + CI test step | 7 test files at the time | **None** — no production code | Landed — **235 tests**, grown to **307** across 9 files at `e849738`; 12 root files today plus the `src/test/gherkin/` BDD tier |

Both are on `main` today. The bundle is `ae14521` (M0a) and `e267b97` + `e9d41c3` (M0b).

The original plan projected **293** characterization tests; the suite that landed had **235** across
7 files. **As of `e849738` the count was 307 across 9 files** (`pnpm test` re-run 2026-10-02,
exit 0) — treat 307 as the floor; `pnpm test` now runs 12 root files and CI adds the
`pnpm test:gherkin` tier.

**Note:** the intermediate PR that carried these commits, #168, was **closed without merging** on
2026-09-27; the work reached `main` by a different route. Any reference to "#168 open" below is
historical.

> Vitest and Vite moved as a pair in #236: `main` now carries `vite` `^6.4.3` together with
> `vitest` `^5.0.2`, and the suite passed unchanged. What survives is the pairing, not the
> versions: Vitest declares Vite as a peer, so one major never moves without the other in the
> same change — and verify the bump against a worktree with its own `node_modules`, not a symlink
> to this checkout's (see `AGENTS.md`).

## 2. P1 — finish Hito 5 (12 commits, 4 branches, ~3266 lines)

> **✅ LANDED — this whole section is historical.** All four branches' work is on `main` as of
> `762a040`. The branch *refs* `origin/feat/hito5-{plan-freeze,external-display,in-app-feedback,
> congregation-projection}` still exist and are still unmerged as refs, but the work reached `main`
> by a different route; do not read their existence as pending work. What actually landed:
> plan-freeze (#192/#193), congregation projection (#181/#182/#186/#188/#189), in-app feedback
> (#190/#191/#228), and the earlier `0023`–`0028` run (#147/#148/#155/#156/#159/#165).
>
> The subsections below are kept because **the failure modes they describe are the reusable part**:
> the migration-numbering race, the `0019:184` chain-breaker, and the hand-rolled reset that
> silently empties `profiles`. Each one happened for real. Read them as post-mortems.

All four branches exist, are pushed, and are unmerged. Verified after `git fetch --prune`:

| Branch | Commits | Diff | Migration |
|---|---|---|---|
| `feat/hito5-in-app-feedback` | 4 | 7 files, +447 | **`0020`** |
| `feat/hito5-external-display` | 2 | 6 files, +570 | — |
| `feat/hito5-plan-freeze` | 3 | 5 files, +844 | **`0021`** |
| `feat/hito5-congregation-projection` | 3 | 9 files, +1405 | **`0022`** |

### ⚠️ Migration numbering: one real collision, and the rest is fine

> **RESOLVED — and the outcome is the opposite of what this section predicted.** Read this as the
> post-mortem it now is. `main` is **44 files numbered `0001`–`0046`, with `0021`/`0022` left as a
> deliberate free gap**; the lowest free slot is **`0047`**. (The block said 38 /
> `0040` / next `0041` until 2026-11-01, then 43 / `0045` / next `0046` until `0046` merged in #430;
> those were true at the `main` of their day and are kept only as
> the measurement this post-mortem was written against.) The tie-break migration took **`0037`** in
> #365 — the very slot this section was written to claim, so the collision it predicted did happen
> and the number was allocated rather than left open.
>
> - The pair merged **renumbered**, not under the numbers this section defended. Commit `07522a0`
>   renamed `plan_freeze` `0021 → 0034` and `projection` `0022 → 0035`, so `0021`/`0022` never
>   occupied `main` — the gap this section called "a numbering race" is now a deliberate free
>   slot, and the section's call to **not** renumber them was **not** followed.
> - The `0020` collision resolved by giving `0020` to the security fix, as recommended:
>   `0020_review_batch1.sql` is on `main` and the feedback migration moved to `0033_feedback.sql`
>   (#228), passing through `0029` on the way.
> - **Prediction corrected:** this section warned that `0029` was free. It was not — the guardian
>   branch family claimed `0029`/`0030`/`0031` (#203). That is the whole lesson, restated below.

**The 0020–0022 gap is not deliberate.** No ADR or decision record reserves those numbers.
It is a numbering race between parallel branches, each of which picked the next number from
whatever `main` looked like when it forked: `0020_feedback` (in-app-feedback),
`0034_plan_freeze`, `0035_projection`. An earlier version of this plan called the gap
"deliberate — do not renumber"; that was an inference from the missing files, and it was
wrong.

> **Updated 2026-11-20 — `0022` is now reserved, by decision.** The paragraph above is
> still right about the past: the gap was a numbering race, and "deliberate" was an
> inference the plan retracted. What changed is a *new* maintainer decision, not the old
> inference coming back. `0021` was claimed by #523 (the F1 migration — self-contained, so
> its position does not matter), which left `0022` as the last early slot. It is now kept
> reserved on purpose, for a migration that must sort **before** an existing one — the case
> that cannot simply take `0047`. `scripts/check-doc-counts.sh` therefore keeps skipping
> `0021` and `0022`, and `0047` remains the next free number for general use. The decision
> is recorded in `AGENTS.md` (the migration-numbering section) and in
> `odd/tasks/f1-0021-smoke.md`.

**Verified: only `0020` actually collides.** Two different files claim it —
`0020_review_batch1.sql` on `fix/hito4-review-batch1` and `0020_feedback.sql` on
`feat/hito5-in-app-feedback`.

`0021` and `0022` are **correctly positioned and can merge unchanged**:

| Migration | Touches | Depends on 0023–0028? |
|---|---|---|
| `0020_feedback` | nothing from that range | no |
| `0034_plan_freeze` | `setlist_items`, `service_change_log` (both ≤0019) | no |
| `0035_projection` | `chart_files`, `song_versions` (0001), `service_change_log` (0019) | no |

Renumbering them to `0029+` would be **wrong**: it would run them *after* `0023`–`0028`,
which is the opposite of the order they were authored for. In filename order they land at
`0019 → 0021 → 0022 → 0023`, exactly where they were written.

**Resolution for `0020`:** one of the two renumbers. Give `0020` to
`0020_review_batch1.sql` — it carries the security fixes and should land first — and rename
the feedback migration, which is safe because it references nothing from
`0023`–`0028`. This depends on the `fix/hito4-review-batch1` decision (§5): if that branch is
never merged, `0020` is free and no renumber is needed at all.

**Superseded 2026-09-28: the feedback migration is `0033_feedback.sql`, not `0029_feedback.sql`.**
`0029` turned out to be claimed by a *second* unrelated change — the guardian branch family carries
a contiguous `0029_fail_closed_minors.sql` / `0030_date_of_birth_step.sql` /
`0031_guardian_consent_email.sql` run. `supabase db reset` executes migrations in **filename
order**, so two files sharing a version prefix have an arbitrary relative order, and the migration
ledger is keyed on that version. It moved again to `0033` because the feedback migration is
standalone, whereas renumbering inside a three-file run is the more invasive move; `0032` is taken by
`0032_overlay_access_token.sql`. Recorded as item 8 in `docs/engineering-review-backlog.md`.

### 🔴 `0019:184` IS a chain-breaker — an earlier revision of this plan was wrong

> **✅ FIXED on `main`.** The fix this section called a hard prerequisite — `#172` / `d31888b`,
> `fix(migrations): make 0019 display_name_for creation idempotent` — **is on `main`**, and
> `main` has carried 13 further migrations since. Re-verified 2026-09-30 against `762a040`:
> `0018_service_planning.sql:344` is still a plain `create function`, but
> **`0019_rehearsal_workflow.sql:189` now reads `create or replace function`**, so the chain no
> longer aborts. (The line moved 184 → 189 as the file grew.) The claim "#172 is a hard
> prerequisite" is now **historical**: it was true, it is satisfied, and the eleven migrations
> after `0022` prove the chain applies past `0019`.
>
> The lesson below is why the section stays. It is the clearest instance in this repo of a
> **negative finding that was only as good as the range searched** — and the range was
> re-searched and the earlier, wrong "no problem" conclusion retracted. That is the part to
> inherit.

**Correction, 2026-09-27.** This section previously said the fix was unnecessary and withdrew
it. **That conclusion was wrong, and the reason it was wrong is worth recording.**

The check that produced it grepped only `0023`–`0028` and the feature branches. It never looked
at `0002`–`0018`. Two migrations create the same function with a plain `create function`:

```
0018_service_planning.sql:344   create function private.display_name_for(...)
0019_rehearsal_workflow.sql:184 create function private.display_name_for(...)
```

A fresh chain applies `0018`, creates the function, reaches `0019` and aborts:

```
ERROR:  function "display_name_for" already exists with same argument types
```

Verified both ways on a clean database:

| Chain | Result |
|---|---|
| `main` migrations only | ❌ aborts at `0019` |
| with #172's `d31888b` (`create or replace`) | ✅ `0001`–`0028`, 0 errors |

**`#172` was therefore a hard prerequisite for any slice that adds a migration**, and for any
fresh `db reset` on `main` as it stood. It has since landed — see the banner at the top of this
section. `0034_plan_freeze` (#179) was stacked on it for that reason (it landed renumbered, via
`07522a0`). The `1ee9615` patch on
`feat/hito5-in-app-feedback` guarded the same line and was a no-op once #172 landed.

**The lesson:** a negative finding ("there is no duplicate") is only as good as the range that
was searched. Grepping the recently-added files and concluding the older ones were clean is how
a real chain-breaker survives review.

### 🔴 A hand-rolled reset that drops only `public` leaves `profiles` empty

Discovered while verifying #179. It breaks login-dependent behaviour with **no error anywhere**.

`public.profiles` rows are created by the `0006` trigger `on_auth_user_created`, which fires on
`INSERT` into `auth.users`. The seed inserts users with `on conflict do nothing` and then
`UPDATE`s their profiles. So:

1. `drop schema public cascade` — profiles gone, `auth.users` untouched
2. re-apply the chain — the trigger exists again
3. `seed.sql` — `insert … on conflict do nothing` is a **no-op** because the users are still
   there, so **the trigger never fires**
4. the seed's `update profiles set display_name = …` matches zero rows, silently

Result: `public.profiles` has **0 rows** while `auth.users` has 5. Every name resolves through
`private.display_name_for` to the `'Unknown'` fallback. In #179 this surfaced as smoke `T7`
failing with `published_by_name = 'Unknown'` instead of `'Demo User'` — a failure that looked
like a migration defect and was not one.

**Correct order** if you must reset without the Supabase CLI:

```sql
-- 1. drop and recreate
drop schema if exists private cascade;
drop schema public cascade;
create schema public;
grant all on schema public to postgres, anon, authenticated, service_role;
delete from supabase_migrations.schema_migrations;
-- 2. THEN clear the users — in this order, or the delete fails on FKs from songs
delete from auth.users;
-- 3. re-apply every migration in filename order
-- 4. seed.sql
```

`supabase db reset` does all of this correctly, which is why the bug only appears when the reset
is hand-rolled. `docs/local-dev.md` should say so explicitly.

### Slicing

| Slice | Branch | Content | ~Lines |
|---|---|---|---|
| M1a | in-app-feedback | feedback data layer + offline replay (no table) | ~200 |
| M1b | in-app-feedback | renumbered migration + form modal + header entry | ~250 |
| M1c | external-display | display channel, shared clean view, popup page + route | ~300 |
| M1d | external-display | stage-mode menu, preview, reconnect + restart recovery | ~270 |
| M2a | plan-freeze | freeze RPC wrappers (no table) | ~250 |
| M2b | plan-freeze | renumbered migration + freeze into versions | ~300 |
| M2c | plan-freeze | publish UI, changed flags, snapshot member view, version history | ~300 |
| M3a | projection | operator console + congregation display + slide deck | ~450 ⚠ |
| M3b | projection | start projection from service detail | ~150 |
| M3c | projection | renumbered migration + license gate, typo-fix, block audit | ~800 ⚠ split again |

⚠ M3a and M3c exceed the convention. M3c's migration plus audit logic should be two commits.
Options: split further, or record a written `size:exception` as the repo has done before.

### ⚠️ The dependency claim in `docs/mvp-scope.md` does not hold

> **SETTLED 2026-09-30: the surfaces are independent. The `mvp-scope.md` claim was wrong, and
> `mvp-scope.md` has been corrected.** The check below is now done, not outstanding — verified
> against the post-relocation tree at `762a040` rather than the `src/pages/` layout this section
> was written against:
>
> - `features/external-display.feature:44` — *"External display vs congregation projection are
>   separate targets"*, asserting the display does not override the projection target.
> - **No import edge in either direction.** `src/features/stage/pages/ExternalDisplay.jsx` imports
>   only `data/repositories/externalDisplay.js`; `src/features/projection/pages/Projection.jsx`
>   imports only `data/repositories/projection.js`.
> - Separate repositories, separate components, separate feature directories, separate routes
>   (`/external-display` vs `/services/:id/projection` + `/projection/display`).
>
> The reasoning below guessed correctly on the Gherkin but got its *tree* evidence wrong —
> `src/pages/` no longer exists, which is why it could not find the surface. The conclusion held.

The doc says `congregation-projection` "rides on the external-display surface". Not verified,
and the evidence points the other way: `features/external-display.feature:44` contains a
scenario titled *"External display vs congregation projection are separate targets"*, and the
external-display surface is absent from the tree (no `Display.jsx` / `Projector.jsx` under
`src/pages/`). The only cross-reference in code is a prose comment in `OverlayView.jsx:8`.

**Treat the four branches as independent until proven otherwise**, and confirm by reading the
projection branch's imports before sequencing M3 after M1c/M1d. If they really are separate
targets, the doc is wrong and should say so.

### Also unmerged, and not in this plan

> **✅ RESOLVED — this landed, and the security fix with it.** `fix/hito4-review-batch1` carried 9
> commits including a **songs-metadata RLS leak fix**, and `0020_review_batch1.sql` is on `main`.
> The leak was real: `0016:125` read `using (… and org_id is null)`, which treated **every**
> org-null song as a system-catalog row, while the client's `addSong` inserts only
> `{created_by, title}` → `org_id` NULL → the title/artist/genre of every user's personal
> repertoire was readable by every authenticated user. `0020` fixes it by **provenance**, not by
> tightening the predicate: `org_promote_song` now stamps `source_org_id`, so system rows are
> distinguishable and provenance-less org-null rows **fail closed** to owner-only. See
> `e70385e fix(songs): distinguish system songs by provenance and bound their writes`.
>
> The `0020` number went to this branch, exactly as §2's numbering section recommended, which is
> why the feedback migration had to move twice. The lesson below about `0020` resolving *by
> security-first* is the one that was kept.

`fix/hito4-review-batch1` — 9 commits including a **songs-metadata RLS leak fix**
(`main:0016_org_repertoire_model.sql:125` uses `org_id is null` unguarded, so every
authenticated user can read every other user's personal repertoire metadata). It needs its
own decision, separate from this plan. See §5.

## 3. P2 — the ten spec findings

> **✅ ALL TEN FINDINGS NOW HAVE A FIX, AND ALL TEN ARE ON `main`. This section was badly stale.**
> It previously said "All ten still hold on `main`" and that "one change proposal exists … B through
> J have none". Verified 2026-09-30 against `762a040`: nine findings have their fix commit on `main`,
> and `openspec/changes/` holds **eleven** live proposals, not one. **Finding D** closed the set —
> its migration merged in #365 and its client, spec and docs halves merged with this change.

| Finding | Subject | Status on `main` | Fix |
|---|---|---|---|
| **A** | `sectionKeyContexts` always empty; the sectional-key branch was dead | ✅ **fixed** | `20e79d0` via #218 |
| **B** | enharmonic spelling from a hardcoded six-key set | ✅ **fixed** | `92e64f6` via #219 |
| **C** | OnSong export cannot reach `agreed_key` | ✅ **fixed** | `63d1ed3` via #220 |
| **D** | **no tie-break in offline conflict resolution, and nothing stores the applied rule** | ✅ **fixed** | `0037_offline_tie_break.sql` + `apply_setlist_item_op` + the client mirror; PR #365 (WU1: migration + smoke) and #366 (WU2/WU3: client + spec + docs) — both on `main` |
| **E** | `qualityForDegree` inert — 0 of 49 correct | ✅ **fixed** | `0cf6907` via #218 |
| **F**+**G** | readiness lifecycle and per-version tracking | ✅ **fixed** | `791d1de` via #222 |
| **H** | reconcile silent drop — unidentifiable op reported as *superseded* | ✅ **fixed** | `e34e7c6` via #216 |
| **I**+**J** | Spotify key labels and the mode comparison | ✅ **fixed** | `23de152` via #221 |
| — | offline write-queue stalling on unsyncable ops | ✅ **fixed** | `057120a` via #253 |
| — | three unspecified crashes that killed the caller | ✅ **fixed** | `5cc50f6` via #223 |

**Finding D is now fixed, and it was the hardest of the ten**, which is why it was the
one that survived longest: `features/offline-edit-conflict-policy.feature:47-51` requires
both that the app "applies the recorded tie-break rule" and that "the applied rule is stored with
the resolution so every device reaches the same result". Before the fix, `reconcileSetlistOp` used a
strict `>` comparison, no rule ran on an exact tie, and there was nowhere to store one. The suite
said so in its own words — `src/domain/setlist/collab.test.js:125-126` carried the Gherkin quote and
the note "The code has no tie-break". **No migration mentioned a tie-break** (verified across
`supabase/migrations/`), so the storage half was absent too. Both halves are on `main`:
`0037_offline_tie_break.sql` (append-only `public.setlist_conflict_resolutions` + the
`apply_setlist_item_op` RPC) and the client mirror in `reconcileSetlistOp`.

It is also the **only finding of the ten that needs a migration**, and the numbering question that
blocked it is settled: `0034` was taken by plan-freeze (`0034_plan_freeze.sql`), so the
tie-break migration takes **`0037`**, **not `0036`** — `0036` was taken by
`0036_guardian_approve_public_sharing.sql`, so the next free slot after `0035` was `0037`, and #365
consumed it. `0021`/`0022` are free but sort too early for it. The proposal deliberately
left the number open; it is now resolved.

**The three product decisions below were real, and all three have since been made** — B (in #219)
and E (in #218) merged, and D decided. D's decision was a **product** decision, not an engineering
one: what is the tie-break rule, and is it a per-conflict stored value or a global constant? It is
now **decided and on `main`**: the per-operation `opKey` uuid, greater
lowercased key wins. The Gherkin demands determinism across devices, which is the claim the product
is sold on; the recorded rule satisfies it.

The other seven (A, C, F, G, H, I, J) were mechanical against a written scenario — and all of them
are done.

> **The characterization suite no longer pins finding A.** This section previously said the suite
> "pins the buggy behaviour deliberately — `parser.test.js:86` reads `it('sectionKeyContexts is
> ALWAYS empty, even for a chart that modulates')`". **That assertion no longer exists.** After
> #218, `parser.test.js:94-99` reads
> `it('records a mid-chart {key} as a sectional override')` and asserts the *correct* value
> (`[{ sectionIndex: 2, key: 'G' }]`), with a comment recording what the replaced assertion had
> claimed. The predicted deliverable — invert the pinned assertion — is done, and done the right
> way: the behaviour changed **and** the assertion changed with it. The flat-key assertion
> `transpose.test.js:44` is also gone, replaced by `92e64f6` (#219), which derives spelling from
> the key's own name.
>
> `// FINDING` markers still exist elsewhere in the suite (3 in `parser.test.js`, 11 in
> `transpose.test.js`) — those are the *sharp edges* record, i.e. behaviour no feature file
> specifies, not unfixed discrepancies. The rule that an assertion is never edited to go green
> while the behaviour stays wrong still holds; it is simply no longer what finding A is.

Each finding was one behaviour change against one Gherkin scenario — already atomic, and each
took its own PR. Three of them hid a **product decision** that no amount of reading resolved:

- **B** — when does a flat win? Key's own spelling, circle-of-fifths canonical, or
  caller-supplied preference. Changes what `transposeKey` means at every call site.
  ✅ **Decided and shipped in #219** — spelling derives from the key's own name.
- **D** — what is the tie-break rule, and where is it stored? The Gherkin requires the applied
  rule be persisted "so every device reaches the same result", so this implies a **schema
  change** *and* an undefined rule. This is the determinism claim the product is sold on.
  ✅ **Decided and on `main`** — the per-operation `opKey` uuid, greater
  lowercased key wins (stored in `public.setlist_conflict_resolutions`, `0037_offline_tie_break.sql`).
- **E** — what is the correct degree-quality algorithm? The code read consecutive scale steps
  as a triad's root/third/fifth; stacking real thirds is a different computation.
  ✅ **Decided and shipped in #218** (`0cf6907`).

> **Superseded 2026-09-30** — the text this block replaced claimed the suite "pins the buggy
> behaviour deliberately" and that `parser.test.js:86` asserted `sectionKeyContexts` was ALWAYS
> empty. Both halves are now false, and the correction is in the banner at the top of §3: the
> assertion was inverted by #218 along with the behaviour it described, and `transpose.test.js`'s
> flat-key assertion went with #219. **The rule it encoded survives**: editing an assertion to
> make a gate pass *without* changing behaviour is still forbidden (AGENTS.md, delivery workflow
> clause 3).

## 4. P3 — Hito 6: what shipped, what remains

> **Status corrected 2026-12-04.** The heading used to read "99 scenarios, 0 shipped" and the
> table marked five of six features as having no implementation. That was true on 2026-10-03 and
> is false now: the privacy slice, `export-and-sharing`, `user-onboarding` and
> `analytics-and-insights` are on `main`. The per-feature rows below are re-derived from the tree
> at `2317780`; only `cross-organization-event-collaboration` remains unimplemented.

| Feature | Scenarios | Status on `main` |
|---|---|---|
| `analytics-and-insights` | 23 | **shipped** — `src/features/analytics/`, `src/data/repositories/analytics.js`, `src/domain/analytics/` (#547) |
| `export-and-sharing` | 23 | **shipped** — four exporters under `src/domain/setlist/exporters/`, share targets (#457), export history (#459) and the audience view (#462) |
| `cross-organization-event-collaboration` | 16 | **not started** — largest design lift: depends on org model + service planning + shared-setlist collab + repertoire ownership; the feature file exists, no code does |
| `user-onboarding` | 16 | **shipped** — `src/features/onboarding/`, `src/domain/onboarding/`, migrations `0050`/`0051` (#545–#549) |
| `account-data-export-and-erasure` | 11 | **shipped** — `0042`–`0044`, `src/data/repositories/account{Export,Erasure,Import}.js` |
| `offboarding-cascade` | 10 | **shipped** — `0038`/`0039`; see `odd/tasks/offboarding-cascade.md` |

**`offboarding-cascade` correction (2026-10-13).** The `none` this row carried was wrong about the
code. The reconnaissance for N2 found the feature **mostly built**, with only its cascade absent:
`private.org_leave` (`0016:437-453`) flipped the membership to `former` and stopped there, so an
unavailable member could leave with her open substitution request left dangling — never closed, and
the leader never told; and `private.assign_musician` (`0018:462-524`) accepted any user id as an
assignee, former members included. `0038_offboarding_cascade.sql` closes both, verified by
`scripts/smoke/0038-offboarding-cascade.sql` (33 PASS / 0 FAIL) — see `odd/tasks/offboarding-cascade.md`
for the execution record. This is the one feature of Hito 6's six with any implementation, so the
blanket "no implementation exists for any of its six features" above holds for the other five only.
The row's count of 10 scenarios was right; the **size of the work was not**,
and that is what made this row worth repairing rather than the code worth rewriting. Still open: the
setlist handoff (`:53`), which needs a two-phase leave rather than a data-model change, and
assertions for the scenarios that hold by construction — **except** `:37`, whose org read access has
no implementation at all (`shared_to_branch` is read by no policy or RPC).

Plus the non-BDD deliverables in `mvp-scope.md:254-261`: Lighthouse > 90, WCAG 2.1 AA, UI
polish, bug-fix sprint, beta docs, error boundaries, analytics.

Sequence by dependency, not by scenario count: `offboarding-cascade` and
`account-data-export-and-erasure` are privacy obligations and are the natural first slice
regardless of size. `export-and-sharing` extends work Hito 5 already landed. `cross-org` goes
last — it depends on four other surfaces being stable.

## 5. Doc rot — status as of 2026-09-30

Most of this table is **repaired**, by this change or by an earlier one. It is kept in the
document rather than deleted, because "doc rot is a live category here" is the lesson, and a
repaired list with dates tells the next reader which claims were once wrong.

| File | Defect | Status |
|---|---|---|
| `docs/mvp-scope.md:217,301,309-310` | claims nothing from Hito 5 is merged | ✅ **repaired 2026-09-30** — Hito 5 complete; migrations run to `0035`, plan-freeze/projection at `0034`/`0035` (renumbered `07522a0`), `0021`/`0022` a deliberate free gap |
| `docs/mvp-scope.md:82,84` | projection-rides-on-external-display dependency | ✅ **repaired 2026-09-30** — settled as **false**; the two surfaces are independent, and the doc now says so with evidence |
| `docs/mvp-scope.md:18` | "42 BDD features" | ✅ **repaired 2026-09-30** — 45 files / 713 scenarios |
| `AGENTS.md` methodology table | said 42 files / 656 scenarios (and this table said it "says 45" — the table was wrong) | ✅ **repaired 2026-09-30** — 45 / 713 |
| `AGENTS.md` type-checking section | "only four files are actually checked"; `listFiles` 48 | ✅ **repaired 2026-09-30** — 47 opt in, `listFiles` 60; the four canonical files kept as the named baseline |
| `AGENTS.md` test paragraph | claimed the `node` environment came "via the existing `vite.config.js`" | ✅ **already fixed before this change** — `AGENTS.md` already says `vite.config.js` has no `test` block; verified, it has none |
| `AGENTS.md` smoke-test section | "6 files, `0023`–`0028`" | ✅ **repaired 2026-09-30** — 13 files, `0021`–`0033` (smoke names still use the pre-renumber numbers; the migrations they exercise end at `0034`/`0035`) |
| `openspec/config.yaml` | "NO test framework, NO typecheck, NO CI"; empty `test_command`/`test_framework`; six `testing:` flags false; `rules.design` on the pre-relocation layout; no-`store/`-or-Zustand claim | ✅ **repaired 2026-09-30** — real commands filled, `strict_tdd: false` re-justified, layout corrected |
| `CONTRIBUTING.md` | `npm install`, `npm run lint`, `your-org` remote, `src/store/` Zustand | ✅ **repaired 2026-09-30** — pnpm, real remote, post-relocation layout, no store claim |
| `README.md` | hosted project URL, "no CI/deploy", partial script list, design-system-as-authority, no master-plan link | ✅ **repaired 2026-09-30** |
| `docs/technical-spec.md:241` | hosted Supabase, migrations `0001`–`0019`, "no CI" | ✅ **repaired 2026-09-30** — local stack, `0001`–`0033`, CI present |
| `docs/local-dev.md:29` | "two confirmed users"; password hidden behind "whatever `crypt()` says" | ✅ **repaired 2026-09-30** — three users, password `password1234` stated outright |
| `docs/design-system.md` | presented as the design system | ✅ **already fixed** — supersession banner added in #238 (PR `5547150` = #235 verified). Cross-reference count corrected 11 → 14 on 2026-09-30 |
| `docs/master-plan.md` §0, §2, §6 | this document's own drift | ✅ **repaired 2026-09-30** — see the status block at the top |
| `odd/tasks/hito4-remaining.md` | 42 unchecked boxes | 🔶 **still open, and the old row was wrong**: it claimed the per-feature headers all say COMPLETE. Only Feature 1 does ("✅ COMPLETE (PR pending)"). The file is a superseded umbrella — every Hito 4 feature did land — but it reads as 42 open tasks. Cheap to annotate; needs its own edit |
| `odd/tasks/cemurm-brand-landing.md` §14.2 | reuses the letter **E** for a different finding than §14.1's E | 🔶 **cannot be fixed from `main` — the file is not here.** It exists only on `origin/feat/cemurm-brand-landing-pr1b-boundary-refactors`. `master-plan.md` §3, `AGENTS.md` (2 places) and `odd/tasks/music-theory-discrepancies.md` all cite it. The live record on `main` is `odd/tasks/music-theory-discrepancies.md`, which is self-contained and already declines to use the branch-only file as its reference |
| `feat/hito5-*` branches | no ODD record for plan-freeze, external-display, in-app-feedback, congregation-projection | 🟡 **mostly closed** — `odd/tasks/hito5-*.md` now covers 9 of the 10 Hito 5 features (#247). **One gap remains: `external-display` has no ODD record** |
| `docs/master-plan.md` §3 "Full detail in `odd/tasks/cemurm-brand-landing.md` §14" | dangling reference to a branch-only file | ✅ **repaired 2026-09-30** — repointed at `music-theory-discrepancies.md` |
| `AGENTS.md` §"Where the real context lives" | points at this file as the sequencing authority | ✅ **repaired 2026-09-30** — reworded to match the re-scope |

## 5b. PR 1b: known defects to fix before it is re-cut

PR 1b (`59c1c1f`) is **not** in the sequence above, because it carries problems beyond the
acceptance-gate deviation documented in PR #168. All three were found during review, not by
the suite. **Re-verified 2026-09-30 — one is fixed, one was misdescribed, one is still live:**

1. **The clock injection degrades silently.** 🔶 **Live, but not as described.** Refactors 5 and
   6 were supposed to remove the implicit default from `relativeTime(iso, now)` and
   `isLockStale(lock, now)`. The current code has it the other way round:
   `isLockStale(lock, now = Date.now())` (`collab.js:185`) **has** a default again, and
   `relativeTime(iso)` (`relativeTime.js:16`) never took a `now` parameter at all — it reads
   `Date.now()` internally at `:19`. So there is no longer "a required parameter that silently
   yields a plausible answer"; there is an **implicit read**, which is the determinism problem the
   refactor was meant to remove, arriving by a different route. The concern stands; the
   description did not survive.
2. **ADR 0002 rule 2 is false.** ✅ **Fixed — the ADR is now true.** This claimed
   `src/features/stage/pages/Overlay.jsx:11` and `src/features/stage/hooks/useFootPedal.js:2`
   "import `supabase` from outside `data/`". Both now import from
   `'../../../data/supabase.js'` — which resolves to `src/data/supabase.js`, **inside** the
   boundary. The violation no longer exists, and the line numbers have moved (:11 → :12). Keep
   the principle, not this item: an ADR that claims more than is true is the same failure as the
   orphaned `design-system.md`, and that is why the check is worth repeating.
3. **The refactor list skipped `applyLock`** at `collab.js:91`, which reads `Date.now()`
   internally. 🔴 **Still live at `collab.js:203`.** `applyLock(locks, payload)` takes no clock
   and calls `const now = Date.now()` directly, inconsistent with `isLockStale`'s injectable
   `now`. Left as-is it is a flake source in the one module whose determinism the product claims
   — and note it is no longer the *only* one: `relativeTime` does the same thing. **If this is
   picked up, fix both, or the inconsistency just moves.**
    **Update 2026-10-12:** a third implicit read appeared — `collab.js:313` (`const t0 = Date.now()`).
    The fix is now three call sites, still in the same two modules.

## 6. Order, and why

**As written on 2026-09-27, against the state at that time:**

```
M0a  relocation (renames, bundle identical)      ← unblocks everything
M0b  characterization suite + CI test step        ← the net; gates all of §2–§4
M1   renumber migrations 0020/0021/0022 → 0029+  ← blocker, do before any Hito 5 merge
M2   finish Hito 5, 10 slices                    ← already built, cheapest real product value
M3   findings A–J, 10 PRs                        ← now provable against the suite
M4   Hito 6, sliced by feature                   ← 99 scenarios from zero, the long pole
M5   doc repairs, alongside each slice above
```

**Where that landed (verified 2026-09-30 at `762a040`):**

| Step | Outcome |
|---|---|
| **M0a** | ✅ landed — `ae14521` |
| **M0b** | ✅ landed — `e267b97` + `e9d41c3`; **307 tests / 9 files as of `e849738`**; 12 root files today plus the `src/test/gherkin/` BDD tier |
| **M1** | ⛔ **moot, and the outcome inverted the prediction.** The renumbering DID happen — `07522a0` renamed plan_freeze `0021 → 0034` and projection `0022 → 0035`, so `0021`/`0022` stayed free on `main`. The `0020` collision resolved the other way — `0020` to the security fix, feedback renumbered all the way to `0033`. The "next free number is `0029+`" premise was wrong from the start: `0029` was claimed by the guardian family |
| **M2** | ✅ landed — Hito 5 complete; migrations through `0035`, plan-freeze/projection at `0034`/`0035` |
| **M3** | ✅ **done** — all ten findings A–J have their fix on `main` (see §3; D landed via #365/#366) |
| **M4** | 🟡 **mostly done** — Hito 6 privacy slice, export/sharing, onboarding and analytics shipped; only `cross-organization-event-collaboration` remains |
| **M5** | 🟡 **partly done** — this document, `mvp-scope.md`, `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `openspec/config.yaml`, `technical-spec.md`, `local-dev.md` repaired 2026-09-30 and re-synced 2026-12-04. Still open: `odd/tasks/hito4-remaining.md`, and the branch-only `cemurm-brand-landing.md` |

**The order that actually remains, 2026-10-12:**

```
N0  ✅ DONE — the visual gate passes on `main` (12 rules, 0 failing; ratchet step 1 landed)
N1  ✅ DONE — finding D: the offline tie-break rule. 2 chained PRs, both merged:
    WU1 migration `0037` + smoke (#365); WU2/WU3 client + spec + docs (#366).
N2  ✅ DONE — Hito 6 privacy slice: offboarding-cascade, then
    account-data-export-and-erasure
N3  ✅ DONE — Hito 6 product slice: export-and-sharing, user-onboarding,
    analytics-and-insights
N4  cross-organization-event-collaboration                      ← last; needs four surfaces stable
    (the only Hito 6 feature still unimplemented)
N5  remaining doc rot, alongside whatever slice is open
```

**N0 was first because it was the only item blocking something other than itself** — CI on `main`
was red, every PR went red with it, and a red suite is a suite people learn to ignore. It is
done as of 2026-10-12: the gate passes, and N1 has shrunk from the ten findings to the one — D.

**The native track is deliberately absent from N0–N5.** The 2026-10-19 pivot (see *Strategic pivot*
above) adds a second surface — a native app for live monitoring and sync — running against the same
backend. It is not sequenced here for two concrete reasons: OD-1–OD-3 in that section (implementation
model, code location, what "monitoring" monitors) are still open, and SC-1 means
`features/pwa-updates-and-storage.feature` still denies a native app. Sequencing it before both are
settled would order work whose defining decision has not finished being made. The PWA track above is
unaffected either way — the two surfaces share one backend, so this work keeps its value regardless.

Two things deliberately do **not** go in this plan:

- **The landing / brand cycle** (`feat/cemurm-brand-landing-pr1b-boundary-refactors`, PR #168).
  It is marketing surface, and it is currently one 9-commit PR. The refactor slices inside it
  (M0a, M0b, plus PR 1b) are worth keeping and land as their own PRs; the brand and landing
  work is deferred and should be re-planned against this state.
  **Update 2026-09-30:** M0a and M0b did land as their own PRs. The rest — including the PR 1b
  branch itself and `odd/tasks/cemurm-brand-landing.md` — is **still branch-only**, which is why
  that file is a dangling reference from `main` (§5). PR 1b was never re-cut; §5b's remaining
  defect 3 stands.
- **`fix/hito4-review-batch1`.** Nine unmerged commits, several of them security fixes, one of
  them a real metadata leak. That is its own decision with its own urgency, and merging it is
  not a formality.
  **Update 2026-09-30: it merged, and the leak is fixed.** `0020_review_batch1.sql` is on
  `main` and closes the songs-metadata leak by provenance — see §2's "Also unmerged" block. The
  security-first call on the `0020` number is what forced the feedback migration's two
  renumberings, and that chain is now fully settled at `0033`.
