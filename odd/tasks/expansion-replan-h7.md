# Expansion replan — F0–F8 archived, H7–H13 adopted

- **Branch:** `docs/expansion-h7-h13`
- **Unit:** ADR-013 — replace the F0–F8 phase sequence with H7–H13
- **Risk:** Low for code (no source touched), high for planning (it changes the vocabulary every
  future hito is measured against)

---

## Objective

Give the institutional expansion one plan that matches the tree. Before this unit the repository
carried four vocabularies — Hito 1–6, F0–F8, `M0`–`M8` on the GitHub board, and H7–H13 in the
external planning package — and the board said "Membership Admin: 0%" while F1 had been in `main`
since 2026-11-17.

## Evidence that drove the decision

| Claim | Evidence |
|---|---|
| The academic surface has zero code | No `src/domain/education`; zero occurrences of `education` under `src/`; no academic migration in `supabase/migrations/` |
| The academic surface is specified | 4 `features/education-*.feature`, 67 scenarios |
| F1 is delivered, not pending | `0021_identity_account_lifecycle.sql`, `src/data/repositories/orgMembers.js`, `src/features/orgs/pages/OrganizationMembers.jsx`, `features/organization-members.feature` |
| Granular permissions are a cross-cutting change | 190 `create policy` statements; `session_role_in` 13 uses, `session_org_ids` 19 uses; no permission catalog table |
| The archived evaluation DDL cannot meet RF-11 | `education_evaluations.kind in ('exam','assignment')`, `education_grades.score numeric not null` — no weight, scale or aggregation |

## Specs

**S1** — `docs/roadmap-expansion.md` is the plan of record: H7–H13, verified current state, the two
deltas as prerequisites, per-hito acceptance criteria, RF→hito→test traceability, open decisions and
the board map.

**S2** — The F0–F8 roadmap and schema move to `docs/archive/` with their rationale intact, and
`docs/archive/README.md` indexes the technical decisions that survive (T3, T4, T5, B1, B6, T8, D7).
Archived, not deleted: `git mv`, so `--follow` still resolves history.

**S3** — ADR-013 records the replan. ADR-012 moves to "partially implemented" and keeps the
native-build decision untouched; only its sequencing is superseded.

**S4** — Live pointers updated: `README.md` (index), `docs/mvp-scope.md` (Hito 7 delivered, Hito 8
replanned), `docs/wireframes.md`, `openspec/changes/education-institutional-modules/proposal.md`.
`odd/tasks/*.md` are execution records of past work and are deliberately **not** rewritten.

**S5** — GitHub board aligned: `M0`–`M8` renamed to `H0`–`H13`; `M0` closed with its five delivered
issues (#466–#470); `M5: Materials` dissolved into H10 (#498–#501 moved). Board state is outside the
PR and reversible.

## Deviations from the archived plan, recorded rather than applied silently

1. **`events` extension moves to H10.** B6 says institutional activities extend `events`; the
   archived plan put that in F4 but sequenced the academic link last. A session needs a room and a
   calendar, so leaving the extension at the end builds a second calendar.
2. **Separate per-domain person records are rejected.** The tree has one identity —
   `auth.users`/`profiles` — and `education_enrollments.user_id` references it. The package left this
   as an open question; it is an architecture change, not a decision to defer.

## Verification

- `bash scripts/check-doc-counts.sh` → `OK (48 migrations, 26 smokes, 50 features, 806 scenarios, 0047 free)`.
  (The first run of this check, when the unit was written, printed 49/789 — `module-activation`
  landed between then and the review round, so the numbers below are the re-measured ones.)
- Docs-only: no JS gate can move. `pnpm test`, `typecheck`, `lint`, `build` are not run because no
  source file changed.
- No migration added, so `check-migrations-unique.sh` and `check-migrations-destructive.mjs` are
  unaffected.

## Size exception

This PR is ~611 authored lines against a ~400 budget (516 at review round 1; the review-round
corrections and this table added the rest). It is **one decision, not four documents**:
ADR-013 cites the plan, the plan cites the archive, and the archive README indexes the decisions that
survive. Slicing it leaves `main` with pointers to files that do not exist yet — the archive would
ship before the plan that names it, or the ADR before both. The 394-line roadmap is also the content
a reviewer must actually read, not boilerplate. Precedent for a docs unit above budget:
`odd/tasks/f1-membership-admin.md` T3 (437 lines, `size:exception`).

If the maintainer prefers the stack instead, the honest split is PR1 = archive + archive README
(37 lines) and PR2 = ADR + roadmap + pointer updates, stacked; that order keeps every merged state
self-consistent, at the cost of two reviews of the same decision.

## Review round — 2026-12-07

Two facts in ADR-013 were wrong, and both are the kind a plan of record cannot carry:

| Claim | Was | Verified |
|---|---|---|
| Elapsed time between ADR-012 and ADR-013 | "Fourteen months" | ADR-012 is dated 2026-11-14, ADR-013 2026-12-02 → **18 days**. Corrected in `docs/decisions.md`; the sentence now reads "Eighteen days of that plan produced exactly one code unit". |
| `create policy` statements in the tree | 189 | `grep -hoiE '^[[:space:]]*create policy' supabase/migrations/*.sql \| wc -l` = **190**. Corrected in `docs/decisions.md` (×2), `docs/roadmap-expansion.md` (×3) and this record (×1). |

The 191st unanchored match is `0041_gig_shared_read.sql:50`, a comment that mentions
`drop policy if exists` + `create policy` in prose — anchored at line start, the count is exactly
190, so the prose number is the statement count and not the string count.

Also cleaned for `git diff --check`: the record's header used two-space Markdown hard breaks
(converted to a bullet list, same rendering, no trailing whitespace) and `docs/decisions.md` carried
an extra blank line at EOF.
