# E2E setlist seam

**Branch:** `feat/e2e-setlist-seam`
**PR:** #458
**Status:** open — awaiting CI after the anon-key fix (2026-11-28)

## What was wrong

`tests/e2e` had never rendered the app, for two independent reasons:

1. `playwright.config.js` had no `webServer`, so `page.goto` hit `ERR_CONNECTION_REFUSED`. The one
   spec on `main` passed because it never navigated.
2. `VITE_SUPABASE_ANON_KEY` reached the Chromium / Firefox / WebKit steps **empty**, so
   `src/lib/supabase.js` threw at import and the page stayed blank. Every spec that does navigate
   failed with `element(s) not found`.

## The fix (2026-11-28)

The anon key is a constant — the local stack signs with a fixed JWT secret — so it now lives in
workflow-level `env` in `.github/workflows/e2e.yml`. The `setup` job that emitted it as a job output
is gone, along with the three `needs.setup.outputs.anon-key` references.

Evidence that the output path was the defect: on run `44844497351` (head `a80c4a5`) the emitting
step succeeded, the key string appears **zero** times in the whole run log, and the runner printed
`VITE_SUPABASE_ANON_KEY:` with an empty value. An unresolvable job output is an empty string, not an
error, which is why the `setup` check could be green while every consumer got nothing.

## Merge with main

Resolved 2026-11-28 against `main` = `a489ab5`:

- `AGENTS.md` — takes `main`'s version.
- `src/test/visual-contract-theme.test.js` — keeps `beforeAll` (used at line 33) and drops the
  `/* eslint-env node */` comment, which the flat config rejects.
- `src/features/setlists/pages/SetlistDetail.jsx` — keeps `main`'s export-history path
  (`buildSetlistFile` / `saveFile` / `recordExport`) and re-applies this branch's fix on top: the
  notice counts the songs the file actually contains (`orderedSongs(...).length`), not
  `itemIds.length`, and refuses to write an empty file.

## Verification

```
pnpm test                                      → 48 files, 617 tests passed
pnpm exec eslint <both touched source files>   → clean, --max-warnings 0
python3 -c "import yaml; yaml.safe_load(...)"  → the workflow parses
```

**Not verified locally:** the E2E run itself. It needs Docker plus `supabase start` / `db reset`, so
the next CI run is the first real check — and the five specs in
`tests/e2e/specs/setlists/setlist-detail.spec.js` are what tells us whether the page mounts.
