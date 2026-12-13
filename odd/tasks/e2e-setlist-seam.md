# E2E setlist seam

**Branch:** `feat/e2e-setlist-seam`
**PR:** #458
**Status:** open — green in Chromium, Firefox and WebKit on CI (2026-12-02); awaiting re-review
after the 2026-11-29 changes

## What was wrong

`tests/e2e` had never rendered the app, and the suite passed anyway:

1. `playwright.config.js` had no `webServer`, so every `page.goto` hit
   `ERR_CONNECTION_REFUSED`. The one spec on `main` passed because it never navigated — it
   asserted fixture object shapes in Node.
2. The service key reaching the test steps was empty, so the Supabase client threw at import and
   the page stayed blank. On run `44844497351` the `setup` step that emitted it succeeded, the key
   string appeared **zero** times in the log, and the runner printed `VITE_SUPABASE_ANON_KEY:` with
   an empty value: an unresolvable job output is an empty string, not an error.

## The fix

- **`webServer`** in `playwright.config.js` — `pnpm dev` on 5173, `reuseExistingServer` outside CI,
  120 s to boot. One place, so a local run and CI both serve the app.
- **`tests/e2e/specs/setlists/setlist-detail.spec.js`** — five tests over the real browser, the real
  RLS policies, the seed and a real file download: order from `setlist_items.position`, the agreed
  keys in the exported file (the #455 pin), the accepted collaborator, the pending collaborator's
  404, and a refused export that must not claim success.
- **`SetlistDetail.jsx`** — the download notice counts the songs the file actually contains
  (`orderedSongs(...).length`), not `itemIds.length`, and refuses to write an empty file.
- **`src/test/visual-contract-theme.test.js`** — the gate runs once in `beforeAll` with a 120 s
  budget instead of twice under Vitest's 5 s default.
- **`AGENTS.md`** — the Vite/Vitest pairing paragraph names the installed pair (Vite 8.3.5 /
  Vitest 5.0.5) and `@vitejs/plugin-react` 5.2.0.

## Rebase, 2026-12-02 (onto `main` = `2317780`)

Conflicts resolved:

- `src/features/setlists/pages/SetlistDetail.jsx` — keeps `main`'s export-history path
  (`buildSetlistFile` / `saveFile` / `recordExport`) and re-applies this branch's fix on top.
- `src/test/visual-contract-theme.test.js` — keeps `beforeAll` and drops the `/* eslint-env node */`
  comment, which the flat config rejects.
- `AGENTS.md` — takes this branch's paragraph; `main` had the same sentence with less history.

**The anon-key constant is gone.** `d47704d` gave all three jobs a workflow-level
`VITE_SUPABASE_ANON_KEY`, which was the right answer to the review of 2026-11-22. #587 then replaced
the anon key with `VITE_SUPABASE_PUBLISHABLE_KEY`, minted per stack and read from
`supabase status -o env` in each job, so the constant became dead config that still read as if it
mattered. It is dropped here and `e2e.yml` is byte-identical to `main`. The empty-value failure mode
it guarded against is now loud: the step exits non-zero when `PUBLISHABLE_KEY` is missing.

## Review round of 2026-11-29

Requested change: prove the refused export emits **no** download, because the old assertions could
pass while `saveFile()` still wrote a 0-byte file and the page then showed the error.

The test now races `waitForEvent('download')` against the click and asserts the event never fired
(`expect(await downloaded).toBe(false)`).

**The assertion discriminates, measured.** With `saveFile()` moved *before* the guard — the exact
regression the reviewer described — the message assertion and the absent-success assertion both
still pass, and only the new one fails:

```
Error: Download must not emit a download event
Expected: false
Received: true
> 131 | expect(await downloaded, 'Download must not emit a download event').toBe(false);
```

## Verification (local, 2026-12-02)

```
pnpm lint                                      clean (--max-warnings 0)
pnpm typecheck                                 clean
pnpm test                                      50 files, 631 tests passed
pnpm test:gherkin                              5 files, 44 tests passed
pnpm build                                     OK
pnpm test:e2e:ci --project=chromium            23 passed (1.1m)
```

**CI, run `46907133101`, head `c40cbd3`, 2026-12-02:** all three jobs passed with **23 tests each**
— Chromium 52.7 s, Firefox 42.5 s, WebKit 33.3 s, chained and against a real Supabase stack (the
workflow starts it and runs `supabase db reset`, so the specs exercise real RLS). Every other check
on the head is green: `lint-and-build`, CodeQL (both analyses), GitGuardian. Firefox and WebKit are
still unverified locally — only Chromium is installed on this machine — so CI is their evidence.
