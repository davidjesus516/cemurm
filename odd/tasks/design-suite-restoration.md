# Design suite restoration — execution record

- Feature: `design-suite-restoration`
- Date: 2026-12-07
- Status: **restored and green** (unit tier 55 files / 676 tests / 0 failed)
- Base: `origin/main` @ `0129127`

> Execution record, not a capability spec. What was done and how it was verified goes
> here; what a capability *is* goes in `openspec/specs/`.

## Problem / why

Three regressions stacked, each hiding the next.

1. **The design suites never ran.** PR #310 added five `*.test.jsx` files under
   `src/features/design/`, but `vitest.config.js` collected only `src/**/*.test.js`.
   No commit in the repository's history ever touched that include until now, so the
   five files had a runner that never matched them. Counting test files with
   `check-test-integrity.sh` counted `.test.jsx`; it never proved they executed.
2. **The CSS they assert against was dropped.** `3854807` ("feat(design): add ListBox
   CSS…") and `3015281` ("feat(design): micro base — skeleton…") put the `.list-box`
   and `.skeleton--*` blocks in `src/app/index.css`. The merge `3857f8f` ("merge:
   resolve conflicts for landing PR #348") took its **first** parent's file (`0` rules)
   over its **second** parent's (`8` `.skeleton--shimmer` occurrences, `1` `.list-box`
   rule). The blocks survived only on the losing side of that merge.
3. **The `/design` route was lost too.** `1ef4265` added it to `src/app/router.jsx`;
   no current route references `design`.

The failure is structural, not accidental: a conflict resolution that keeps one side
whole silently discards the other side's content, and nothing in the gates looks at
"what was merged is still in `main`".

## What changed

- `vitest.config.js` — `include: ['src/**/*.test.{js,jsx}']`.
- `src/app/index.css` — restored both blocks from `3857f8f^2`, byte-for-byte for the
  `.skeleton--*` layer and the `.list-box` rules, under one section header that records
  the merge and the SHAs. **Placement is load-bearing**: the ListBox test slices from
  `.list-box {` to the first `@media (prefers-reduced-motion`, so the block must stay
  above it or the slice comes back empty and its guard fails.
- `src/app/router.jsx` — `/design` restored as a sibling of `/projection/display`
  inside `AppLayout`, outside the auth guards, lazy with `DesignPageSkeleton` as the
  `Suspense` fallback so the loading state has the page's shape.
- `AGENTS.md` — the live contract now names the `{js,jsx}` include and explains why the
  `.jsx` half exists (the design suites render through `renderToStaticMarkup`).

## Verification

Run in a worktree with its own `node_modules` (a symlinked one runs the old
dependency set and silently invalidates the result).

| Check | Command | Result |
|---|---|---|
| RED before the fix | `pnpm vitest run src/features/design/components/{listBox,skeleton}.test.jsx` | 4 failed / 18 passed — missing `.list-box` rules, empty slice, no `.skeleton--shimmer` containing block |
| Focused GREEN | same | 22 passed / 22 |
| Unit tier | `pnpm vitest run` | **55 files, 676 tests, 0 failed** |
| Types | `pnpm typecheck` | OK |
| Lint | `pnpm lint` | OK |
| Build | `pnpm build` | OK; `DesignSystem` emitted as its own 390 kB chunk, so the lazy route works and Motion stays out of the entry chunk |
| Visual contract | `bash scripts/check-visual-contract.sh` | OK, 12 rules, 0 failing |
| Test integrity | `bash scripts/check-test-integrity.sh` | OK, 55 files scanned |
| Doc counts | `bash scripts/check-doc-counts.sh` | OK |
| Migrations | unique + destructive | OK, 48 files |
| Supabase config | `node scripts/check-supabase-config.mjs` | OK, 110 keys |
| Built CSS carries the rules | `grep` in `dist/assets/index-*.css` | `.list-box{…background-color:var(--color-cem-base)…}` and `.skeleton--shimmer{position:relative;overflow:hidden}` present inside `@layer components` |

## Follow-up worth doing (not in this unit)

- A sweep: for every PR that shipped through a conflict-resolving merge, check that
  what merged is still present in `main`. Two independent losses (`3857f8f`) are enough
  to suggest the pattern is not unique to the design layer.
- `check-test-integrity.sh` could compare the count of `*.test.*` files against the
  number of files Vitest actually collects. Counting files is not verification that
  they run — that is exactly the gap that hid this for months.
