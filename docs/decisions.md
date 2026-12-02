# Architecture Decision Records

Records for decisions **already made and in force** in this repository — the rationale that
`odd/tasks/*.md` deliberately does not carry (it records *what* was done and how it was verified,
not *why* the shape was chosen). When a decision changes, edit its status; do not delete it.

**Numbering:** `ADR-001` … `ADR-013`, assigned by theme, not chronology. Note that
`tsconfig.json`, `docs/master-plan.md` and `odd/tasks/cemurm-education-audit.md` all refer to an
"ADR 0002" for the layer boundaries — that document **never existed in the tree**
(`docs/master-plan.md` §5b: "ADR 0002 absent from the repo"). `ADR-010` below is its first
in-tree record; the older references are the same decision.

**Status vocabulary:** *Accepted* = in force today and verified against the code. *Superseded* =
replaced by a later ADR, kept for the rationale it records. Every ADR here was checked against the
current tree before being written; where a claim could not be verified it says so in Consequences.

---

### ADR-001 — JSX and plain JavaScript instead of TypeScript

- **Status:** Accepted
- **Date:** 2026-09 (project inception; `docs/technical-spec.md` §2 already said "JS/JSX")
- **Context:** `docs/technical-spec.md:29` names TypeScript as the planned future migration
  (§10.8 D1), so every session can re-litigate whether new files should be `.tsx`.
- **Decision:** All application code is plain JS/JSX. Follow what exists: 63 `.jsx` files, 0 `.tsx`.
- **Alternatives:** (a) Full TypeScript migration now; (b) start new files as TSX while old ones
  stay JS (a split codebase); (c) JSDoc types without a compiler.
- **Reason:** The spec itself defers TS to "a future migration"; a half-migrated tree costs more
  than either endpoint, and `AGENTS.md` makes "JSX, not TSX" an explicit convention.
- **Consequences:** Positive — no build-step change, no type churn on every refactor. Tradeoff —
  no compiler-enforced types; the mitigation is ADR-002's opt-in checking plus JSDoc `@typedef`s
  (see `src/integrations/spotify.js`), which some modules already rely on.

---

### ADR-002 — Per-file `@ts-check` opt-in instead of global `checkJs`

- **Status:** Accepted
- **Date:** 2026-09 (baseline work; rationale recorded inside `tsconfig.json`)
- **Context:** Type-checking JSDoc is useful, but `checkJs: true` over the current `include`
  reports ~760 errors, ~530 of them in files that were never in scope.
- **Decision:** `allowJs: true`, global `checkJs` **off**. Modules opt in individually with the
  canonical `// @ts-check` pragma (baseline: `src/domain/music/{transpose,annotations}.js`,
  `src/data/repositories/{songs,setlists}.js`, plus the jsdoc-libs pass surface).
- **Alternatives:** (a) Global `checkJs` with a `@ts-nocheck` blanket; (b) `exclude`-lists to carve
  the noise out; (c) migrate to `.ts` first (blocked by ADR-001).
- **Reason:** Identical checking semantics for opted-in files, an exact and auditable checked
  surface, zero baseline debt. The rationale is written where the next agent will see it — in
  `tsconfig.json` itself.
- **Consequences:** Positive — the type gate stays green and meaningful. Tradeoff — the gate fails
  *silently* if a file moves out of `include`: verify with
  `npx tsc --noEmit --listFiles | grep -c 'cemurm/src/'` (must be > 1). Also note `pnpm typecheck`
  is **not** in CI (`.github/workflows/ci.yml` runs lint → visual contract → test → build).

---

### ADR-003 — React context and hooks for state; no Zustand, no `src/store/`

- **Status:** Accepted
- **Date:** 2026-08/09 (inception; re-confirmed by the tree relocation)
- **Context:** A global store is the default reflex for a SPA, and `CONTRIBUTING.md` still
  documents one — but the dependency was never installed.
- **Decision:** State lives in React context and hooks (`src/app/providers/`). There is no
  `src/store/` directory and no `zustand` in `package.json` or `pnpm-lock.yaml`.
- **Alternatives:** (a) Zustand; (b) Redux Toolkit; (c) a lightweight external store (Jotai/Valtio).
- **Reason:** The server state is already owned by Supabase + RLS, and the offline layer
  (`src/offline/`, service worker) owns queued writes — a third copy of state in a client store
  would be another thing to keep in sync.
- **Consequences:** Positive — zero store/middleware boilerplate, state colocated with the
  components that read it. Tradeoff — no devtools time-travel and prop/context threading must be
  watched for re-render cost. **`CONTRIBUTING.md` is stale on this point** (it lists
  `store/ # Zustand state stores`); `AGENTS.md` documents the discrepancy.

---

### ADR-004 — RLS as the client-side gate instead of API routes

- **Status:** Accepted
- **Date:** 2026-09-11 (recorded in `openspec/changes/archive/2026-09-11-rls-and-offline-first/`)
- **Context:** Authorization could live in a backend layer of routes, or in the database. The app
  is a client-only PWA with no API server of its own.
- **Decision:** Every read and write goes from the browser to PostgREST/Storage/RPC with the anon
  key plus the user's JWT, and **Row Level Security is the authorization layer**. Deny-by-default
  revokes before any policy (`supabase/migrations/0002_rls_core.sql`, design decisions D5/D6).
- **Alternatives:** (a) A REST/GraphQL API tier (Fastify/Node) enforcing permissions in code;
  (b) Supabase Edge Functions as the only data path; (c) RLS *and* a redundant API layer.
- **Reason:** The policy is enforced on the same connection that serves the data, so no future
  code path — a new hook, a service worker replay, a direct PostgREST call — can bypass it.
- **Consequences:** Positive — one enforcement point, offline queue and admin tools inherit it.
  Tradeoff — policy complexity lives in SQL migrations (renumbering is a real hazard, see
  `AGENTS.md`), and policy logic is harder to unit-test than a route handler; the repo answers
  this with `scripts/smoke/*.sql`. The single documented exception is an Edge Function acting as
  a courier (`supabase/functions/send-guardian-consent`), which holds no data rules of its own.

---

### ADR-005 — Local Supabase, not a hosted project

- **Status:** Accepted
- **Date:** 2026-09 (`docs/local-dev.md` is declared authoritative)
- **Context:** Shared environments make verification non-reproducible and put real data behind
  every experiment; the README and technical spec still name a hosted project URL.
- **Decision:** The stack runs locally (`supabase start` → `http://127.0.0.1:54321`) and
  `supabase db reset` + `supabase/migrations/` + `supabase/seed.sql` are the whole environment.
  This project is **not** linked to a hosted project.
- **Alternatives:** (a) A hosted Supabase project for dev and prod; (b) local dev + hosted staging;
  (c) Docker Compose hand-rolled instead of the Supabase CLI.
- **Reason:** Every migration, RLS matrix and smoke test (`scripts/smoke/*.sql`) must be runnable
  from scratch with no credentials and no shared state to corrupt.
- **Consequences:** Positive — reproducible resets, fixtures are code, no cloud cost or drift.
  Tradeoff — no shared preview environment, so multi-user flows are proven through seed fixtures
  (`demo@cemurm.app`, `isolation@cemurm.app`, `outsider@cemurm.app`). **Stale sources exist**:
  `README.md:14` and `docs/technical-spec.md` still cite a hosted URL; `docs/local-dev.md` wins.

---

### ADR-006 — Characterization tests record current behaviour and are never edited to go green

- **Status:** Accepted
- **Date:** 2026-09-26 (test strategy committed with the first slice; enforced by `AGENTS.md`
  delivery workflow clause 3)
- **Context:** The suite landed after the code existed (235 tests across 7 files, per
  `docs/master-plan.md` §1; the tree now carries 9 colocated `*.test.js` files), so its
  assertions describe today's behaviour — including known bugs.
- **Decision:** A red characterization test is fixed **in the source, never in the assertion**.
  Editing a test to pass, loosening a threshold, or skipping a case to clear a gate is forbidden.
- **Alternatives:** (a) TDD (its red step means "module missing", not "behaviour measured");
  (b) snapshot-heavy tests that re-bless automatically; (c) deleting the offending assertion.
- **Reason:** The suite's entire value is being an unmovable net: the refactor's proof is that it
  passes **unmodified** (`odd/tasks` strategy record; `docs/master-plan.md` §1).
- **Consequences:** Positive — refactors are provably faithful, and known spec findings are pinned
  deliberately: `src/domain/chart/parser.test.js` and `src/domain/music/transpose.test.js` carry
  `// FINDING:` comments next to assertions that record buggy behaviour on purpose (e.g. "the
  table is sharp-only, so a Db/Bb major label is unreachable"). Nuance: a *deliberate* behaviour
  change updates the assertion **as the deliverable**, documented in the PR — what stays forbidden
  is editing an assertion to make a gate pass without changing behaviour. Tradeoff — the suite will
  look "wrong" to anyone who does not know this rule; that is intentional.

---

### ADR-007 — Vite and Vitest move as a pair, never one alone

- **Status:** Accepted
- **Date:** 2026-09 (rule stated in `AGENTS.md`; exercised by PR #236)
- **Context:** Vitest declares Vite as a peer dependency, so a Vitest major fails hard against a
  Vite major it was not built for — Vitest 5 requires `vite ^6.4||^7||^8` and dies on Vite 5.
- **Decision:** When one major moves, move the other in the same change, install for real, and run
  the full gate. Tree currently resolves Vite 6.4.3 / Vitest 5.0.2 (`pnpm-lock.yaml`).
- **Alternatives:** (a) Upgrade Vitest alone; (b) upgrade Vite alone; (c) pin both forever and let
  the ecosystem drift away.
- **Reason:** Moving one without the other is a guaranteed break, and the pairing rule — not any
  specific version — is the invariant. The earlier pin at Vitest 3.2.7 / Vite 5.4.21 existed only
  because the pair had not moved yet.
- **Consequences:** Positive — the suite passed unchanged when both moved together. Tradeoff —
  verification has a trap: a worktree **symlinked to the repo's `node_modules` runs the old
  versions** and every gate passes against a dependency set nobody ships. Install the lockfile
  into the worktree with its own `node_modules` (`pnpm install --frozen-lockfile`) and compare the
  built bundle size before/after as well.

---

### ADR-008 — No animation library in the authenticated bundle; CSS-native motion first

- **Status:** Accepted
- **Date:** 2026-09 (`skills/cemurm-visual-system/SKILL.md`, `odd/tasks/visual-system-macos.md`)
- **Context:** Motion is required by the visual system, and adding GSAP/framer-motion is the
  default way to get it — in an app whose critical surface is a musician's tablet in a dark room.
- **Decision:** **0 bytes of animation library** in the authenticated bundle. `package.json`
  carries none (dependencies: `@fontsource/inter`, `@supabase/supabase-js`, `react`, `react-dom`,
  `react-router-dom`). Motion is CSS-native first: transitions, View Transitions,
  `animation-timeline: view()`, `@starting-style`, `opacity`/`transform` only.
- **Alternatives:** (a) GSAP + ScrollTrigger; (b) framer-motion; (c) a per-route lazy-loaded
  library for one surface.
- **Reason:** The skill calls it "project rule, not preference": stage performance and offline
  start-up cost are product properties, and a scroll/motion library taxes every route to animate
  one.
- **Consequences:** Positive — nothing competes with content on the performance surface. Tradeoff —
  no timeline API, so complex sequences are hand-authored CSS and harder to orchestrate; gated by
  `bash scripts/check-visual-contract.sh`, which runs in CI.

---

### ADR-009 — Tailwind pinned on the 3.4 line

- **Status:** Superseded by #383 (2026-10-20) — Tailwind 4 adopted; see `odd/tasks/tw4-stack-foundation.md`
- **Date:** 2026-09-27 (toolchain review in `skills/cemurm-visual-system/references/toolchain-options.md`)
- **Context:** Tailwind 4 changes `shadow-*`, `ring` and `rounded-*` semantics and moves to a
  Vite plugin + `@import "tailwindcss"` model — those renames touch 40+ files, and the visual
  system's measured tokens were derived against 3.4's own defaults.
- **Decision:** Stay on Tailwind 3.4 (`package.json`: `"tailwindcss": "^3.4.4"`, lockfile resolves
  **3.4.19**), with the classic `tailwind.config.js` + `postcss.config.js`. Tailwind 4 is a
  deliberate future cycle, not a routine bump.
- **Alternatives:** (a) Migrate to Tailwind 4 now; (b) adopt v4-only tooling (shadcn/ui copy-in
  model) — explicitly deferred; (c) upgrade silently inside the caret range and fix fallout.
- **Reason:** Tailwind 3.4 compatibility is a hard gate of the visual system: every radius,
  shadow and font-size token in `assets/tokens.css` was validated against 3.4 defaults, and a
  major bump would change rendered output without failing any test.
- **Consequences:** Positive — the visual contract gate keeps meaning what it means. Tradeoff —
  no v4 features (native container queries, `@starting-style` helpers arrive via plain CSS
  anyway), and the version must be watched: the package range is `^3.4.4`, so the *pin* is really
  the lockfile — verify with `grep 'tailwindcss@' pnpm-lock.yaml`.

---

### ADR-010 — Layered architecture: pure domain, impure repositories, feature folders

- **Status:** Accepted (with known, logged violations — see Consequences)
- **Date:** 2026-09 (boundaries defined pre-relocation; executed by `docs/master-plan.md` M0a,
  "relocate 111 modules into the ADR 0002 boundaries", bundle byte-identical)
- **Context:** The pre-relocation tree mixed I/O into business logic, which made the
  characterization suite (ADR-006) impossible to write — a pure function cannot be asserted if it
  also fetches.
- **Decision:** `src/domain/**` = pure logic, no I/O. `src/data/repositories/` = the impure halves
  that talk to Supabase. `src/features/<feature>/` = pages and components. Leaf modules:
  `src/integrations/`, `src/offline/`, `src/ui/patterns/`. App shell: `src/app/` (entrypoint,
  router, providers). `src/lib/storage.js` is the one deliberate exception left in `src/lib/`.
- **Alternatives:** (a) Feature-first with each folder owning its own data access; (b) the classic
  `components/` + `pages/` + `store/` split the old docs describe; (c) no layering, colocate by
  convenience.
- **Reason:** The dependency direction is what the tests rely on: domain tests import no Supabase,
  so they run in the `node` environment with no mocking of HTTP.
- **Consequences:** Positive — the relocation was import-path-only and proved the bundle unchanged;
  domain/integration tests are cheap. Tradeoff — the boundary is a rule, not a compiler check, and
  violations exist: `docs/master-plan.md` §5b records `Overlay.jsx` and `useFootPedal.js` importing
  `supabase` directly (now from `src/data/supabase.js`), and `odd/tasks/cemurm-education-audit.md`
  adds `src/domain/music/degreeResolver.js` importing a repository. They are logged with a
  destination rather than hidden — an ADR that claims more than the code holds would be worse than
  no ADR at all.

---

### ADR-011 — Moodle owns academic management; CEMURM integrates it

- **Status:** Superseded by ADR-012 (2026-11-14). Kept for its rationale; the decision is no longer
  in force.
- **Date:** 2026-10-20
- **Context:** The academy's eleven requirements include academic management: courses, exercises,
  online quizzes and assessments, grades, pedagogical feedback, student progress and activity
  reports. Four Gherkin files already specify part of it — 67 scenarios across
  `education-courses-and-exercises` (13), `education-enrollment` (21),
  `education-student-progress` (20) and `education-teaching-assignments` (13) — with no
  implementation behind them. CEMURM's core promise is offline-first, and its domain is musical:
  songs, sections, setlists, events. The academy runs no LMS today; whatever is chosen gets
  installed and operated.
- **Decision:** Moodle is the system of record for courses, enrollment and grades. CEMURM keeps the
  person's identity, the musical exercise that anchors to a song section, the offline core, and an
  administrative panel that reads from Moodle. The academic area is a bounded context, deliberately
  separate from the musical one. Sequencing lives in `docs/archive/roadmap-ampliacion-F0-F8.md` §5.
- **Alternatives:** (a) Build a thin Supabase-native module — the option a twelve-candidate
  evaluation ranked highest (4.35/5 against Moodle's 1.95), because completion is a single
  transaction that has to join the offline outbox, and because no external system can own a section
  selector over `song_versions.section_context`; (b) Canvas LMS — best incumbent API (`graded_since`,
  Grade Change Log, LTI Advantage) but heavier to self-host; (c) Frappe LMS — the leanest
  self-host surface of the twelve; (d) no LMS, defer the academic area.
- **Reason:** The decision weighs time-to-value and maintenance load over integration purity. Moodle
  supplies question banks, gradebook, reporting and authoring tools that would otherwise be backlog,
  and adopting a mature platform leaves the musical domain untouched. **This is a deliberate
  reversal of the evaluation's ranking**, and it is recorded as such rather than rationalized: the
  evaluation optimized for the cost and fragility of the seam; the product decision optimized for
  how much surface the team would otherwise own.
- **Consequences:** Positive — no LMS-shaped surface to build or maintain; the musical and offline
  path is unchanged; the community moderation machinery (`0015`) is not duplicated for courses.
  Tradeoffs, all accepted: the person now exists twice, with Moodle holding a shadow provisioned at
  launch; **offline becomes asymmetric** — academic work inside CEMURM requires network, and
  Moodle's own offline lives only in its mobile app, not in its API; **67 scenarios stop being the
  product truth** for that area until Hito 8-1 rewrites them; Moodle's runtime (PHP, its database, a
  major upgrade twice a year) becomes an operational dependency; and minors' educational data moves
  to a second processor, which adds a data-processing agreement and a legal review — D1 is moved,
  not closed. One claim remains unverified and is gated by 8-0: that `enrol_lti` publishes a course
  as an **LTI 1.3** tool. If it does not, the embedded path collapses to SSO plus a separate tab;
  the ownership model in this ADR does not change.

---

### ADR-012 — Native institutional and educational modules inside CEMURM

- **Status:** Accepted (2026-11-14). Supersedes ADR-011. **Partially implemented** — F1 (membership
  RPCs) shipped in `0021_identity_account_lifecycle.sql`; nothing else exists. **Its sequencing is
  superseded by ADR-013 (2026-12-02):** the F0–F8 phase plan and the schema document it indexes were
  archived. The native-build decision itself stands unchanged.
- **Date:** 2026-11-14
- **Context:** The academy's eleven requirements (twenty-one detailed) cover courses, offerings,
  enrollment, sessions, materials, exercises, progress, observations, evaluations, grades,
  institutional activities, inventory, loans and institutional reports. Four Gherkin files already
  specify part of the education surface — 67 scenarios across `education-courses-and-exercises`
  (13), `education-enrollment` (21), `education-student-progress` (20) and
  `education-teaching-assignments` (13) — with no implementation behind them. The original schema
  (`0001_init.sql`) was written with 44 entities and `organizations.org_type` accepting `'Academy'`,
  `'Church'` and `'Orchestra'`: the institutional scope was designed in from the start and only
  partially built in Hitos 1–5. A twelve-candidate evaluation ranked a native Supabase build
  highest (4.35/5) against Moodle (1.95/5), because completion is a single transaction that has to
  join the offline outbox and because no external system can own a section selector over
  `song_versions.section_context`. ADR-011 chose Moodle anyway, optimizing for maintenance load
  over integration purity. That choice leaves the person duplicated in two systems, makes offline
  academic work asymmetric, and turns the 67 existing scenarios from product truth into something
  Hito 8-1 would have to rewrite against a foreign owner.
- **Decision:** Build the institutional and educational surface **natively**, in the same
  repository, the same local Supabase project, the same database and the same deployment, as four
  modular, optional, organization-scoped capability areas: education, institutional activities,
  inventory, and institutional administration/reporting. The musical core (repertoire, setlists,
  stage mode, collaboration, offline) is unchanged and keeps working with every institutional module
  disabled. The academic core is **13 tables plus 3 conditional ones**, introduced in phases F1–F7
  and indexed in `docs/archive/database-schema-ampliacion-F0-F8.md` §9; F0 is the documentation/ADR record and F8
  is reporting over the completed modules. Enrollment targets an **offering** (course + academic
  period + group + branch + optional instructor), not a course directly (decision B1).
  `org_memberships` gains its missing writers through `SECURITY DEFINER` RPCs first (decision T3):
  it currently has `grant select` only (`0016:552`) and the sole writer is the self-only
  `private.org_leave` (`0016:437`). Gamification (XP ledger, streak, daily goal) is conserved (B2);
  formal evaluations and grades are included now (B3); minors keep the guardian-consent flow,
  extended with an `educational_data_access` permission (B4); module activation defaults on per
  organization (B7); and the decisions D1–D5 recorded in
  `odd/tasks/education-institutional-decisions.md` are resolved as written there.
- **Alternatives:** (a) Keep ADR-011 — Moodle as the system of record for courses, enrollment and
  grades, with CEMURM integrating it; (b) Canvas LMS — the best incumbent API (`graded_since`, Grade
  Change Log, LTI Advantage) but heavier to self-host; (c) Frappe LMS — the leanest self-host
  surface of the twelve; (d) a hybrid — native musical exercise, external LMS for the gradebook;
  (e) no LMS, defer the academic area.
- **Reason:** The native build was the evaluation's top-ranked option for the same two reasons it
  still holds: academic completion has to be one transaction that can join the offline outbox, and
  an external LMS cannot own the section selector over `song_versions.section_context` that anchors
  an exercise to a song. Splitting the seam duplicates identity, adds a PHP runtime, a second
  database, a twice-yearly upgrade cycle and a data-processing agreement for minors' data. The 67
  `education-*` scenarios are product truth, and ADR-011 explicitly turned them into 8-1's rewrite
  target; ADR-012 keeps them and extends them. ADR-011 weighed time-to-value against integration
  cost, and that weighing is exactly what this ADR reverses, with the reversal recorded rather than
  rationalized.
- **Consequences:** Positive — one identity, one database, one offline queue; the academic surface
  inherits RLS and the existing BDD instead of rewriting it; no external processor for minors'
  educational data; each phase is independently reversible without touching the musical catalog.
  Tradeoffs, accepted: CEMURM now owns the LMS-shaped surface (question banks and gradebook are no
  longer someone else's product); `org_memberships` needs writers before any enrollment can exist,
  which makes F1 a hard blocker; the migration numbering is contested (the next free number is
  `0047` at the time of writing, but PR #451 claims it — re-count at implementation, T6); and every
  new table must ship RLS, directed grants and a smoke test, because no CI gate reaches SQL. F2
  (module activation) is enforced in UI/routes plus an RPC guard, deliberately **not** in RLS (T5),
  so it is a product gate and not a security boundary. Hito 6 is untouched and runs in parallel;
  the institutional phases start after it. ADR-011 remains in this file as history, not as a live
  decision.

### ADR-013 — Expansion replanned as H7–H13; the F0–F8 sequence is archived

- **Status:** Accepted (2026-12-02). Supersedes the *sequencing* of ADR-012, not its decision. The
  plan lives in `docs/roadmap-expansion.md`.
- **Date:** 2026-12-02
- **Context:** ADR-012 chose to build the institutional surface natively and indexed the design in
  `docs/database-schema-ampliacion.md` (now `docs/archive/database-schema-ampliacion-F0-F8.md`),
  sequenced as F0–F8. Fourteen months of that plan produced
  exactly one code unit: F1 (`0021_identity_account_lifecycle.sql`, `orgMembers.js`,
  `OrganizationMembers.jsx`, `organization-members.feature`), merged 2026-11-17. The academic
  surface itself has **zero** code — no `src/domain/education`, no reference to `education` in
  `src/`, no academic migration — while four Gherkin files (67 scenarios) already specify it. A
  separate planning package (`cemurm-expansion`, 18 documents) arrived with two requirements the
  archived plan does not cover: granular per-operation permissions with base and organization-owned
  custom roles, scoped to the active context (RF-07/08/10), and fully configurable assessment models
  including non-numeric scales (RF-11). The archived DDL cannot express either: authorization is 189
  policies calling `private.session_role_in` with hardcoded role arrays, and `education_evaluations`
  fixes `kind in ('exam','assignment')` with `education_grades.score numeric not null`.
- **Decision:** Replan the expansion as **H7–H13** in `docs/roadmap-expansion.md`, and archive the
  F0–F8 roadmap and schema documents under `docs/archive/` rather than rewriting them in place.
  Four commitments carry the change: (1) **F1 is delivered, not a phase** — H8 extends the
  membership base instead of rebuilding it; (2) granular permissions land as an **additive,
  equivalence-proven layer** — catalog, role→permission seed reproducing today's arrays, then policy
  by policy with the existing suite as proof — because rewriting 189 policies in one step is how
  H1–H6 break; (3) the **assessment model is designed before any academic DDL exists**, which is
  the cheapest moment it will ever be; (4) **one identity stays one identity** — `auth.users` and
  `profiles`, referenced by enrollment; separate per-domain person records are rejected as an
  architecture change, not left pending. Technical decisions T3, T4, T5, B1, B6, T8 and D7 survive
  by reference and are indexed in `docs/archive/README.md`. The GitHub milestones were renamed to
  match on 2026-12-02 (`M0`–`M8` → `H0`–`H13`; `M5: Materials` dissolved into H10), so the board and
  the document use one vocabulary instead of four.
- **Alternatives:** (a) keep F0–F8 and bolt the two deltas onto F3 — rejected because the delta
  changes the model F3 is built on, so F3 would ship twice; (b) rewrite the two documents in place —
  rejected because 17 files link to their paths and a rewrite leaves no record of what was
  superseded; (c) replace wholesale without carrying the surviving technical decisions — rejected
  because T4, T5, B1, B6 and T8 were each derived from a real defect and would be rediscovered at
  implementation cost.
- **Reason:** The plan that exists was never validated against code, because there was no code to
  validate it against. Archiving it preserves the reasoning while removing the false signal that a
  design is settled. The two deltas are not features to add later: one rewrites the authorization
  layer every module depends on, the other rewrites the table at the center of the academic module.
  Sequencing them as H8 and H11, with H7 first, puts both before the point where changing them costs
  a migration.
- **Consequences:** Positive — one plan, one vocabulary, and a verified statement of what exists;
  the two expensive model changes happen while the tables are empty; the archived documents keep
  their rationale and their phase inventory. Tradeoffs, accepted: H8 now touches musical
  authorization, so RF-14 compatibility depends on a regression suite that must be *executed*, not
  asserted; the archived schema document remains the only place where the surviving DDL lives, so
  the new schema document must be written before H9 or that DDL gets reconstructed by memory; and
  H7–H13 is a hypothesis about capacity, not an approved commitment — each hito still opens with its
  own `odd/tasks/` record.

