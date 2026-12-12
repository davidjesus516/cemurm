# H7 — Module Activation, unit 1: the BDD contract

**Branch:** `feat/h7-module-activation`  
**Hito:** H7 — Límites de dominio y activación de módulos  
**Issue:** #476  
**Risk:** Low (no code); the file is the acceptance contract the migration and the UI will be
measured against

---

## Objective

Pin, in Gherkin, what "the academic module is optional per organization" means before any table
exists. The contract has to answer four questions that a migration alone cannot: what the default
state is, who may change it, what disabling actually blocks, and what it must never break.

## Specs

**S1** — Every organization starts with all five module keys enabled (B7, D5): `education`,
`sessions`, `materials`, `observations`, `inventory`.

**S2** — Only `org_owner` toggles modules. `org_admin`, `branch_admin` and outsiders are rejected
with `not authorized`, and the state does not change.

**S3** — Toggling is per organization and per key: disabling one module leaves the other four
untouched, and one organization's state never leaks into another's.

**S4** — Enforcement is a product gate in UI/routes plus an RPC guard, deliberately **not** in RLS
(T5). The feature states it twice, from both sides: a disabled module rejects the operation with
`module disabled`, and an enabled module grants nothing on its own — an outsider is still rejected
with `not authorized`.

**S5** — Disabling blocks new operations and never deletes history: an inventory asset survives the
toggle, and re-enabling restores access without recreating data.

**S6** — The musical core is independent of every module: with all five disabled, songs, setlists
and the repertoire still work, and no musical operation requires a module to load.

**S7** — An unknown module key is rejected with `unknown module`, so the vocabulary stays closed.

## Scenarios

17, grouped as default state (2), toggle (5), who may toggle (3), enforcement (4), musical core
independence (2), plus the unknown-key rejection inside the toggle group.

## Verification

- `bash scripts/check-doc-counts.sh` → `OK (48 migrations, 26 smokes, 50 features, 806 scenarios, 0047 free)`.
- `AGENTS.md` and `docs/master-plan.md` updated from 49 / 789 to 50 / 806, because the count gate
  reads those two files and the tree is the fact.
- No test is added: per `docs/bdd-coverage-map.md` §1, nothing links a test to a scenario in this
  repo, so the file is the contract and the later units cite it by name.

## Notes

- `docs/bdd-coverage-map.md` is a dated audit, not a registry; it is not edited for a new feature.
- Module keys come from D5 (`odd/tasks/education-institutional-decisions.md`). They are recorded
  here rather than invented, and the feature asserts the closed vocabulary.
