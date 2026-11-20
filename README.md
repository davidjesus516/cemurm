# CEMURM — Community-Centered Musical Repertories Manager

**A Progressive Web App for musicians to manage repertoires, build setlists, and collaborate with their community.**

CEMURM lets individual musicians and bands organize their song libraries, create setlists for gigs, and share arrangements with bandmates — all from a responsive web app that works offline on any device.

**Current status (2026-12-02, counts verified against `main` = `2317780`): Hito 1–5 merged; Hito 6 in progress.** Auth (GoTrue), ChordPro parsing/rendering, song/setlist CRUD + search, the practice view, Stage Mode, offline-first (service worker + IndexedDB), band collaboration, the public library, org repertoire, and services/rehearsals shipped with Hito 1–4. Hito 5 — integrations (MIDI, external display, OBS overlay, plan freeze, congregation projection, substitutions, PDF chart storage, import pipeline) — is **merged**, through migrations `0034`/`0035`. Hito 6 is partly shipped: the privacy slice (`offboarding-cascade` `0038`/`0039`, `account-data-export-and-erasure` `0042`–`0044`), feedback triage (`0046`) and the start of the N3 product slice (setlist export serializers, audience view `0049`) are in the tree; `user-onboarding`, `analytics-and-insights` and `cross-organization-event-collaboration` are not, and `export-and-sharing` is partial. That is **48 migrations numbered `0001`–`0051`** (`0022` a deliberate free gap, `0021` taken by #523, `0047`/`0048` reserved by open PRs), 49 feature files and 789 scenarios. See [`docs/mvp-scope.md`](docs/mvp-scope.md) for the per-hito breakdown and [`docs/master-plan.md`](docs/master-plan.md) for the sequencing of what remains.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 / Vite 8 / Tailwind 4 |
| Backend | Supabase — **local stack** (`supabase start`; PostgreSQL 17 + GoTrue auth + RLS), API at `http://127.0.0.1:54321`. **Not linked to a hosted project** — see [`docs/local-dev.md`](docs/local-dev.md) |
| File Storage | Supabase Storage (`charts` bucket, private, owner-folder RLS) — shipped (Hito 5, migration `0027`); Cloudflare R2 remains an option in the deployment plan |
| Music Notation | ChordPro (custom JS parser — live); MusicXML (OSMD), ABC (abcjs) planned |
| Offline | Service worker (`public/sw.js`) + IndexedDB read cache, offline write queue, background-sync drain — shipped (Hito 2) |
| APIs | LRCLIB, MusicBrainz, Spotify — enrichment clients shipped (Hito 5, migration `0026`), default to a deterministic **mock** until live flags are set |
| Deployment | Frontend is local dev only (Vite) — **CI exists** (`.github/workflows/ci.yml`, push to `main` + every PR: install → lint → `deno check 'supabase/functions/**/*.ts'` → typecheck → test-integrity → agent-rule selftest → stack-diff selftest → supabase-config selftest → test → test:gherkin → build → migrations-unique → migrations-destructive → doc-counts → supabase-config → visual gate). The visual gate runs LAST so its failures sit next to a known-green run. No deploy pipeline yet; Vercel/R2 hosting planned |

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
| `pnpm test:gherkin` | Vitest over `src/test/gherkin/` — the BDD tier, not part of `pnpm test` |
| `pnpm typecheck` | `tsc --noEmit` — per-file opt-in, see `AGENTS.md` |
| `pnpm check:visual` | the visual contract gate (`scripts/check-visual-contract.sh`), also wired into CI |
| `pnpm test:e2e` / `pnpm test:e2e:ci` | Playwright with `--ui` locally / `--workers=1` for CI; `.github/workflows/e2e.yml` runs chromium → firefox → webkit against a real local Supabase stack |

**Full verification for a change** = `pnpm test && pnpm typecheck && pnpm lint && pnpm build`.
CI runs the full chain listed in the Deployment row above, ending with `check-visual-contract.sh` (visual gate LAST);
`typecheck` runs inside CI as well as locally — run it before claiming a change is done.

## Documentation

- [Master Plan](docs/master-plan.md) — **authoritative sequencing** for what is not yet on `main`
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
