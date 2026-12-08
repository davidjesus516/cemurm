# Degree map — bound to the model that is actually rendered

- **Branch:** `fix/roman-numerals-degree-map`, cut from `origin/main` = `2317780`.
- **Unit:** `fix(repertoire)` — the roman-numeral view must describe the chart on screen, and a
  cold scale catalog must be read once per render, not once per chord.
- **Tests:** `songDegreeMap.test.js` (5 cases) and `scaleCatalog.test.js` (7 cases) cover the two
  behaviours this unit exists for. Both were added in the same commits as the fix, not before it.

## Problem

`SongDetail` computed the degree map from `parsed.key` and the parsed chords, then kept it in
state. Two consequences, both visible in the UI:

1. **A stale map on a new context.** With `degreeView` on, switching Do → Sol kept the old map
   until the new one resolved. A chord present in both charts — a `G` in Do is `V`, in Sol is
   `I` — rendered the previous context's numeral while the chart already showed the new key. A
   wrong numeral is worse than no numeral: the chart is canonical and the view contradicted it.
2. **One catalog read per chord.** `Promise.all` over `resolveDegree` fired a resolution for every
   chord before the first catalog query completed, so a cold cache paid N queries for one scale.

## Change

- `src/features/repertoire/songDegreeMap.js` — `buildSongDegreeMap(model)` reads the catalog
  once for the key and resolves every unique chord against that result;
  `selectSongDegreeMap(resolution, model)` returns the map **only** when
  `resolution.model === model`, so a resolution built for another context is never rendered.
- `src/features/repertoire/pages/SongDetail.jsx` — state holds `{ model, map }` instead of a bare
  map, and the effect keys on `transposed` (what is rendered), not `parsed`.
- `src/data/repositories/scaleCatalog.js` — concurrent cold lookups share one in-flight request.
- Tests: `songDegreeMap.test.js` (map churn across a key change, chords that collide between the
  two contexts) and `scaleCatalog.test.js` (one catalog request under concurrency).

## Verification

Run on `8440e8f`, working tree clean:

```bash
pnpm test        # exit 0 — 51 files, 641 tests passed
pnpm typecheck   # exit 0
pnpm lint        # exit 0
pnpm build       # exit 0 — built in 1.87s
bash scripts/check-visual-contract.sh   # exit 0 — 12 rules checked, 0 failing
```

The focused suites were also run on their own:

```bash
npx vitest run src/features/repertoire/songDegreeMap.test.js src/data/repositories/scaleCatalog.test.js
# exit 0 — 2 files, 12 tests passed (5 + 7)
```

## Review history

| Round | Finding | Outcome |
|---|---|---|
| 1 (2026-12-05) | Map not bound to the rendered model; cold catalog fires one query per chord | Both fixed in `8440e8f` |
| 2 (2026-12-07) | Original blockers verified resolved at `7d1efd8`; scope blocker: the branch also carried the unrelated PR-size workflow fix (`.github/workflows/pr-size.yml`, `src/test/pr-size-workflow.test.js`) | Both files removed. `7d1efd8` was dropped with `git reset --hard 8440e8f` and force-pushed, so the branch is the degree-map unit only. The CI fix continues as its own work unit (`ci/pr-size-event-head`). |

## Files

| Path | State |
|---|---|
| `src/features/repertoire/songDegreeMap.js` | new — map builder + model-bound selector |
| `src/features/repertoire/songDegreeMap.test.js` | new — 5 cases incl. colliding chords across a key change |
| `src/features/repertoire/pages/SongDetail.jsx` | degree state is `{ model, map }`; effect keyed on `transposed` |
| `src/data/repositories/scaleCatalog.js` | in-flight request shared between concurrent cold lookups |
| `src/data/repositories/scaleCatalog.test.js` | new — one request under concurrency |

## Not in this unit

`src/test/pr-size-workflow.test.js` and the two-line `pr-size.yml` change were this branch's
unrelated history. They now ship as `ci/pr-size-event-head`.
