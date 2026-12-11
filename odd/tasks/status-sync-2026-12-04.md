# Status sync, 2026-12-04 — the status-bearing docs against `main` = `2317780`

- **Change:** docs reconciliation, delivered as two slices on one branch family.
- **Branches:** `docs/status-sync-2026-12-04` (#596) and
  `docs/status-sync-2026-12-04-technical` (#598), both cut from `origin/main` = `2317780`.
- **TDD:** off (`openspec/config.yaml`, `strict_tdd: false`). Documentation only; the gates below
  are the verification.

## Problem

`README.md`, `CONTRIBUTING.md`, `docs/master-plan.md`, `docs/mvp-scope.md`,
`docs/bdd-coverage-map.md`, `docs/technical-spec.md`, `docs/security.md` and `docs/local-dev.md`
carried state that `main` contradicted. Three of the eight counted things wrong in the same
direction — downward, so a reader believed the repo was smaller than it is.

## Scope

| Slice | PR | Files |
|---|---|---|
| 1 — entry-point and status docs | #596 | `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `docs/bdd-coverage-map.md`, `docs/master-plan.md`, `docs/mvp-scope.md` |
| 2 — technical docs | #598 | `docs/technical-spec.md`, `docs/security.md`, `docs/local-dev.md` |

**Out of scope:** no source change, no migration, no GitHub mutation beyond the PRs themselves.

## Facts, re-derived at write time (not copied from prose)

```
features/*.feature                          → 50 files
grep -hE '^\s*(Scenario|Scenario Outline):' → 806 scenarios
```

`scripts/check-doc-counts.sh` re-measures both of these independently and passes on this branch:

```
ok    AGENTS.md feature files      50
ok    AGENTS.md scenarios          806
ok    master-plan feature files    50
ok    master-plan scenarios        806
doc counts: OK (48 migrations, 26 smokes, 50 features, 806 scenarios, 0047 free)
```

## What slice 2 corrects

`docs/technical-spec.md` published two counts from before `module-activation` landed, in the two
places a reader is most likely to trust them:

- §4: `49 .feature files (789 scenarios)` → **50 / 806**.
- §5 tree: `49 Gherkin .feature files (789 scenarios)` → **50 / 806**.

The other two files in slice 2:

- `docs/local-dev.md` — the intro now separates the local stack from the production deployment
  (Vercel + hosted Supabase, recorded in #595) instead of denying hosting outright; the module
  paths it published were moved to where the tree actually keeps them (`src/integrations/*`,
  `src/data/repositories/*`); and `db reset` re-applying the whole chain is documented with the
  reason it must not be hand-rolled.
- `docs/security.md` — the anon-key sentence now names the publishable key; the seed-identity note
  points at `local-dev.md` as repaired; and its stale-claim table drops the two rows 2026-12-04
  fixed, replacing one with a dated repair marker.

## Verification

Doc-only change; every gate that reads documentation was run, and none moved:

```bash
bash scripts/check-doc-counts.sh      # exit 0 — 10 checks, all ok
grep -n '789\|49 Gherkin\|49 `.feature`' docs/technical-spec.md   # no matches
```

`pnpm test` / `typecheck` / `lint` / `build` are unaffected by these files and CI ran them green
on the slice heads.

## Notes for the reader

- `AGENTS.md`'s own paragraph on this drift is the reason the record exists: the counts have been
  wrong every time anyone re-counted them by hand. The gate now reads the tree; this document is
  not a source of truth for any number in it.
- Slice 1 and slice 2 are independent trees. Either can land first; neither retargets the other.
