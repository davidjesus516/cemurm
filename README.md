# CEMURM — Community-Centered Musical Repertories Manager

**A Progressive Web App for musicians to manage repertoires, build setlists, and collaborate with their community.**

CEMURM lets individual musicians and bands organize their song libraries, create setlists for gigs, and share arrangements with bandmates — all from a responsive web app that works offline on any device.

**Current status (2026-10-02, verified against `main` = `e849738`): Hito 1–5 implemented; Hito 6 not started.** Auth (GoTrue), ChordPro parsing/rendering, song/setlist CRUD + search, the practice view, Stage Mode, offline-first (service worker + IndexedDB), band collaboration, the public library, org repertoire, and services/rehearsals shipped with Hito 1–4. Hito 5 — integrations (MIDI, external display, OBS overlay, plan freeze, congregation projection, substitutions, PDF chart storage, import pipeline) — is **merged**: migrations `0021`–`0033` are all on `main`. Hito 6 (beta polish) has no implementation. See [`docs/mvp-scope.md`](docs/mvp-scope.md) for the per-hito breakdown and [`docs/master-plan.md`](docs/master-plan.md) for the sequencing of what remains.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 / Vite 8 / Tailwind 4 |
| Backend | Supabase — **local stack** (`supabase start`; PostgreSQL 17 + GoTrue auth + RLS), API at `http://127.0.0.1:54321`. **Not linked to a hosted project** — see [`docs/local-dev.md`](docs/local-dev.md) |
| File Storage | Supabase Storage (`charts` bucket, private, owner-folder RLS) — shipped (Hito 5, migration `0027`); Cloudflare R2 remains an option in the deployment plan |
| Music Notation | ChordPro (custom JS parser — live); MusicXML (OSMD), ABC (abcjs) planned |
| Offline | Service worker (`public/sw.js`) + IndexedDB read cache, offline write queue, background-sync drain — shipped (Hito 2) |
| APIs | LRCLIB, MusicBrainz, Spotify — enrichment clients shipped (Hito 5, migration `0026`), default to a deterministic **mock** until live flags are set |
| Deployment | Frontend is local dev only (Vite) — **CI exists** (`.github/workflows/ci.yml`, push to `main` + every PR: install → lint → typecheck → test → test:gherkin → build → visual gate). The visual gate runs LAST so its failures sit next to a known-green run. No deploy pipeline yet; Vercel/R2 hosting planned |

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
| `pnpm typecheck` | `tsc --noEmit` — per-file opt-in, see `AGENTS.md` |
| `pnpm check:visual` | the visual contract gate (`scripts/check-visual-contract.sh`), also wired into CI |

**Full verification for a change** = `pnpm test && pnpm typecheck && pnpm lint && pnpm build`.
CI runs `install → lint → typecheck → test → test:gherkin → build → check-visual-contract.sh` (visual gate LAST);
`typecheck` runs inside CI as well as locally — run it before claiming a change is done.

## Documentation

- [Master Plan](docs/master-plan.md) — **authoritative sequencing** for what is not yet on `main`
- [Expansion Roadmap H7–H13](docs/roadmap-expansion.md) — institutional/academic expansion; one hito per GitHub milestone — **single source of truth for H7–H13**
- [Hito map H1–H13](docs/diagrams/hito-roadmap-h1-h13.explorer.html) — interactive explorer: one line of status per hito, expand for scope, real state and evidence ([diagram version](docs/diagrams/hito-roadmap-h1-h13.html))
- [Archived plans](docs/archive/README.md) — superseded plans and the technical decisions they still record
- [Local Development](docs/local-dev.md) — local Supabase stack, reset procedure, seed identities
- [Technical Specification](docs/technical-spec.md) *(deployment section superseded — see its status note)*
- [Database Schema v2](docs/database-schema-v2.md)
- [MVP Scope & Milestones](docs/mvp-scope.md) — H1–H6 delivery record and the H7–H13 index (numbering fixed by ADR-013)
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
