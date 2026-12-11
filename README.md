# CEMURM — Community-Centered Musical Repertories Manager

**A Progressive Web App for musicians to manage repertoires, build setlists, and collaborate with their community.**

CEMURM lets individual musicians and bands organize their song libraries, create setlists for gigs, and share arrangements with bandmates — all from a responsive web app that works offline on any device.

**Current status (2026-12-04, verified against `main` = `2317780`): Hitos 1–5 complete and merged; Hito 6 mostly shipped; Hito 7 (F1) membership administration shipped, account lifecycle still open; Hito 8 not started.** Auth (GoTrue), ChordPro parsing/rendering, song/setlist CRUD + search, the practice view, Stage Mode, offline-first (service worker + IndexedDB), band collaboration, the public library, org repertoire, and services/rehearsals shipped with Hitos 1–4. Hito 5 — integrations (MIDI, external display, OBS overlay, plan freeze, congregation projection, substitutions, PDF chart storage, import pipeline) — is merged. Hito 6: the privacy slice (`0038`/`0039`, `0042`–`0044`), export and sharing (#457, #459, #462), onboarding (#545–#549) and analytics (#547) landed; `cross-organization-event-collaboration` has no implementation. Hito 7 / F1: `0021_identity_account_lifecycle.sql` plus the three membership RPCs, `admin_audit_log` and `/organization/members` shipped; account creation/status, the `role` constraint, broader `FORCE RLS` and administrator suspension/reactivation are still open. Tree today: **48 migrations** (`0001`–`0051`, `0022` a deliberate gap, `0047`/`0048` claimed by open PRs), **49 feature files / 789 scenarios**, **26 SQL smoke scripts**. See [`docs/mvp-scope.md`](docs/mvp-scope.md) for the per-hito breakdown and [`docs/master-plan.md`](docs/master-plan.md) for the sequencing of what remains.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 / Vite 8 / Tailwind 4 |
| Backend | Supabase — **local stack** (`supabase start`; PostgreSQL 17 + GoTrue auth + RLS), API at `http://127.0.0.1:54321`. **Not linked to a hosted project** — see [`docs/local-dev.md`](docs/local-dev.md) |
| File Storage | Supabase Storage (`charts` bucket, private, owner-folder RLS) — shipped (Hito 5, migration `0027`); Cloudflare R2 remains an option in the deployment plan |
| Music Notation | ChordPro (custom JS parser — live); MusicXML (OSMD), ABC (abcjs) planned |
| Offline | Service worker (`public/sw.js`) + IndexedDB read cache, offline write queue, background-sync drain — shipped (Hito 2) |
| APIs | LRCLIB, MusicBrainz, Spotify — enrichment clients shipped (Hito 5, migration `0026`), default to a deterministic **mock** until live flags are set |
| Deployment | Production runs on Vercel (`cemurm.vercel.app`) with hosted Supabase; local development uses the local stack (Vite + `supabase start`). The deployment record and the open production items are in PR #595, #583 and #584. CI is a 16-step chain (`.github/workflows/ci.yml`, push to `main` + every PR); E2E is a separate three-browser workflow (`.github/workflows/e2e.yml`) |

## Quick Start

```bash
# Clone the repository
git clone https://github.com/davidjesus516/cemurm.git
cd cemurm

# Install dependencies (pnpm only — never npm install)
pnpm install --frozen-lockfile

# Start the local Supabase stack (Postgres + auth; required for sign in)
supabase start

# .env.local (gitignored) must contain the local API URL + publishable key:
#   VITE_SUPABASE_URL=http://127.0.0.1:54321
#   VITE_SUPABASE_PUBLISHABLE_KEY=<Publishable, under Authentication Keys, from supabase start>

# Start development server
pnpm dev
```

The app will be available at `http://localhost:5173`.

## Scripts

| Script | What it does |
|---|---|
| `pnpm dev` | Vite dev server → `localhost:5173` |
| `pnpm build` | production build to `dist/` |
| `pnpm preview` | serve `dist/` |
| `pnpm lint` | ESLint, zero warnings enforced (`--max-warnings 0`) |
| `pnpm test` | Vitest run — characterization tests (`node` environment) |
| `pnpm test:watch` | Vitest watch mode |
| `pnpm test:gherkin` | separate Vitest tier over `src/test/gherkin/` (BDD scenarios) |
| `pnpm typecheck` | `tsc --noEmit` — per-file opt-in, see `AGENTS.md` |
| `pnpm test:e2e:ci` | Playwright E2E (`tests/e2e/specs/`, `--workers=1`); needs Docker + `supabase start` |
| `pnpm check:visual` | the visual contract gate (`scripts/check-visual-contract.sh`), also wired into CI |

**Full verification for a change** = `pnpm test && pnpm typecheck && pnpm lint && pnpm build`.
`pnpm test` does **not** include the Gherkin tier: `pnpm test:gherkin` is separate.

CI (`.github/workflows/ci.yml`) runs 16 steps in order: `install --frozen-lockfile → lint → deno check 'supabase/functions/**/*.ts' → typecheck → check-test-integrity.sh → pre-tool-guard.selftest.mjs → check-stack-diff.selftest.mjs → check-supabase-config.selftest.mjs → test → test:gherkin → build → check-migrations-unique.sh → check-migrations-destructive.mjs → check-doc-counts.sh → check-supabase-config.mjs → check-visual-contract.sh`.
The gates run after `test` and `build` on purpose: under `set -euo pipefail` a failing step marks everything after it **SKIPPED**, so a gate placed earlier hides a real downstream failure. `typecheck` runs inside CI as well as locally — run it before claiming a change is done.

## Documentation

- [Master Plan](docs/master-plan.md) — **authoritative sequencing** for what is not yet on `main`
- [Expansion Roadmap H7–H13](docs/roadmap-expansion.md) — institutional/academic expansion; one hito per GitHub milestone
- [Archived plans](docs/archive/README.md) — superseded plans and the technical decisions they still record
- [Local Development](docs/local-dev.md) — local Supabase stack, reset procedure, seed identities
- [Technical Specification](docs/technical-spec.md) *(deployment section superseded — see its status note)*
- [Database Schema v2](docs/database-schema-v2.md)
- [MVP Scope & Milestones](docs/mvp-scope.md)
- [Engineering Review Backlog](docs/engineering-review-backlog.md)
- [Visual System — `skills/cemurm-visual-system/SKILL.md`](skills/cemurm-visual-system/SKILL.md) — **the single source of visual truth**
- [Design System](docs/design-system.md) — ⚠️ **partially superseded** by the visual-system skill; retained for brand voice, mascot, notification behaviour, onboarding and empty states
- [Copyright Policy](docs/copyright-policy.md)
- [Product Brief for Beta Users](docs/product-brief.md)
- [Features Overview](docs/features-overview.md)
- [Music Theory Model](docs/music-theory-model.md)
- [UX Spec](docs/ux-spec.md)
- [Wireframes](docs/wireframes.md)

## License

MIT — see [LICENSE](LICENSE) for details.
