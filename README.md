# CEMURM — Community-Centered Musical Repertories Manager

**A Progressive Web App for musicians to manage repertoires, build setlists, and collaborate with their community.**

CEMURM lets individual musicians and bands organize their song libraries, create setlists for gigs, and share arrangements with bandmates — all from a responsive web app that works offline on any device.

**Live preview: <https://cemurm.vercel.app>** — the frontend, deployed on Vercel against the hosted Supabase project. The hosted schema is **three migrations behind** `main` and the `authenticated` role is missing table privileges on `org_memberships` and `organizations`, so signed-in flows stop when the app reads membership ([#583](https://github.com/davidjesus516/cemurm/issues/583) tracks both). The landing page and authentication work; the date-of-birth step works too, since `my_age_status` and `set_date_of_birth` respond on the hosted project. Verified against the live deployment on 2026-12-08: deep links resolve through the SPA rewrite, the app boots with no console errors, and both `/_vercel/insights/script.js` and `/_vercel/speed-insights/script.js` are served and injected, so page views and Core Web Vitals are being recorded.

**Current status (2026-10-02, verified against `main` = `e849738`): Hito 1–5 implemented; Hito 6 not started.** Auth (GoTrue), ChordPro parsing/rendering, song/setlist CRUD + search, the practice view, Stage Mode, offline-first (service worker + IndexedDB), band collaboration, the public library, org repertoire, and services/rehearsals shipped with Hito 1–4. Hito 5 — integrations (MIDI, external display, OBS overlay, plan freeze, congregation projection, substitutions, PDF chart storage, import pipeline) — is **merged**: migrations `0021`–`0033` are all on `main`. Hito 6 (beta polish) has no implementation. See [`docs/mvp-scope.md`](docs/mvp-scope.md) for the per-hito breakdown and [`docs/master-plan.md`](docs/master-plan.md) for the sequencing of what remains.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 / Vite 8 / Tailwind 4 |
| Backend | Supabase. Local stack for development (`supabase start`; PostgreSQL 17 + GoTrue auth + RLS) at `http://127.0.0.1:54321` — see [`docs/local-dev.md`](docs/local-dev.md). The deployed preview runs against a hosted project that is **three migrations behind `main`** and short of table privileges ([#583](https://github.com/davidjesus516/cemurm/issues/583)) |
| File Storage | Supabase Storage (`charts` bucket, private, owner-folder RLS) — shipped (Hito 5, migration `0027`); Cloudflare R2 remains an option in the deployment plan |
| Music Notation | ChordPro (custom JS parser — live); MusicXML (OSMD), ABC (abcjs) planned |
| Offline | Service worker (`public/sw.js`) + IndexedDB read cache, offline write queue, background-sync drain — shipped (Hito 2) |
| APIs | LRCLIB, MusicBrainz, Spotify — enrichment clients shipped (Hito 5, migration `0026`), default to a deterministic **mock** until live flags are set |
| Deployment | Frontend is deployed on Vercel at <https://cemurm.vercel.app>. SPA deep links rely on the rewrite in `vercel.json`, and `public/sw.js` is served `no-cache` so a cached service worker cannot pin users to an old shell. **CI exists** (`.github/workflows/ci.yml`, push to `main` + every PR: install → lint → typecheck → test → test:gherkin → build → visual gate). The visual gate runs LAST so its failures sit next to a known-green run. Production deploys come from `.github/workflows/deploy.yml`, which runs on the `CI` workflow's completion and only when it passed — it checks out the exact `head_sha` CI verified and skips if `main` has moved since. Vercel's own Git integration stays disconnected on purpose: it promotes on push, which would bypass the gate. The two `VITE_SUPABASE_*` variables are inlined at build time, so both must exist in the Vercel project for **Production and Preview**; an *empty* value is worse than a missing one, because the build still succeeds and the app then throws on boot — a blank page, not a red build |
| Analytics | Vercel Web Analytics + Speed Insights (`@vercel/analytics`, `@vercel/speed-insights`), mounted once at the app root (`src/app/main.jsx`) so they cover the landing page, auth screens and the guarded app alike — page views and Core Web Vitals land in the Vercel project's dashboards, and neither sends anything outside Vercel |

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
