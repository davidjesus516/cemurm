# H7 closure evidence

Isolated test branch from H7 settings `db13883`, with no H9 imports or publication. Preserve the active FigCraft worktree and shared databases.

## Specs

- S1: «Confirmar en una base descartable que los cinco estados quedaron apagados y recorrer **repertorio, setlists, escenario y colaboración** por las rutas reales. Usar una segunda organización con otra configuración para verificar que habilitar un módulo no dé acceso a datos ajenos.»
- S2: «Apagar un módulo, comprobar que una **operación institucional real** se rechaza y verificar que **el mismo registro histórico** se conserva al apagar y reactivar.»
- S3: «dale, arma una planificacion completa que cubra todos esos puntos y implementa, solo escribeme cuando termines»
- S4: «listo, avance algo de la landing, pero retomemos el trabajo de la expancion»; elección «H7 — cerrar la entrega técnica».

## Tasks

- T1 · S1 · worker + parent verification · passed (Chromium 2/2) · real routes, five persisted off flags, owner repertoire/setlists/stage and accepted view-only collaborator; scoped reads across two organizations. Commit `af65e70c0d5faf3dd9cc027d343215804dac11f5` (242 diff lines, including execution record).
- T2 · S1–S2 · worker + parent verification · passed for rollback fixture (SQL 15/15; negative control rejected) · isolation, owner-only changes and historical preservation at a TEST-ONLY institutional write boundary using the production guard. Real institutional operation proof remains open; no production RPC or schema added. Commit `223036c7d2ceb103065e220200b2156f225c6bfd` (183 diff lines).
- T3 · S1–S4 · parent · verified functional evidence and documented limitations; work-unit commits `223036c`, `af65e70` and record-only commits prepared. No CI workflow change or merge. SQL and browser evidence are published for review as #653 and #654, respectively.

## Review handoff

**Status: ready for human review of the evidence, not closed.** Target: `davidjesus516/cemurm`. The evidence was exercised on `db13883`, not on integrated `main` (`dc6ea9b` at this check).

| Review unit | Immediate base | Scope and action |
|---|---|---|
| Existing #625 → #626 → #633 | `main` → #625 head → #626 head | #625 and #626 require approval. #633 is `CLEAN` against #626, which is not approval. Review requested from `davidjesus516`. |
| Existing #630 | `main` | Keep separately: its direct-write denial case against `organization_modules` is not the rollback fixture's owner/RPC and history proof. |
| #479 panel (branch only) | `feat/h7-module-router-gate` | Use the [existing manual compare](https://github.com/davidjesus516/cemurm/compare/feat/h7-module-router-gate...feat/h7-org-module-settings?expand=1), title `feat(h7): add organization module settings panel`, reference `Refs #479` and request `davidjesus516`. No automatic creation retry. |
| [#653 SQL evidence](https://github.com/davidjesus516/cemurm/pull/653) `test/h7-closure-sql` (`223036c`) | `feat/h7-org-module-settings` (`db13883`) | 183 diff lines: rollback SQL and matching smoke counts in `AGENTS.md` and `docs/master-plan.md`. Ends with a repeatable 15-assertion fixture, not a production institutional write. |
| [#654 browser evidence](https://github.com/davidjesus516/cemurm/pull/654) `test/h7-closure-evidence` | `test/h7-closure-sql` (`223036c`) | 246 diff lines: `tests/e2e/h7-closure/` and this execution record. Ends with a real-app Chromium suite without automatic database reset. |

**Review proof:** Chromium 2/2; rollback SQL 15/15 and negative control; Vitest 735/735; types, lint, build, test integrity, visual contract and doc counts green on the local evidence tree. No UI change or screenshot requirement for the evidence slices. Native review closure and product-level institutional acceptance are not claimed. Hosted CI must be reported only from each PR's actual run.

**Closure gate:** after human approval/integration, rerun the suites against the integrated head. Leave institutional acceptance open until a real institutional operation rejects the write while disabled and keeps the same persisted record through re-enable. Pointer exit in Stage Mode is also not covered; the tested exit is Escape.

## Log

- L1: «dale, arma una planificacion completa que cubra todos esos puntos y implementa, solo escribeme cuando termines»
- L2: `main` has #624; #625 → #626 → #633 and #630 are open, and #479 is a pushed branch without a PR. Prior 33/33 targeted tests were unit/SSR shape and guard checks, not the all-off product flow. H7-only `db13883` contains the production private guard but no institutional RPC calling it. Any fixture-only proof must stay distinct from real product evidence.
- L3: Test environment: exact H7 lockfile, disposable `cemurm_h7_closure` Supabase seeded after migrations, real `db13883` app served from outside `.git` (Vite rejects serving that protected path). Demo Academy's five flags were disabled via the owner RPC and read back via the public RPC; the second seed organization kept all five enabled.
- L4: The SQL suite passed 15/15 and rolled back. A temporary copy without the actual module guard call failed at the named disabled-write assertion (psql exit 3); the tracked SQL was not changed for this negative control. The SQL initially expected an enabled baseline in the same stack after browser fixture setup; it now sets that baseline within its own rollback transaction.
- L5: Full verification passed: 735 Vitest tests, typecheck, lint, build, test integrity, visual contract (12 rules), documentation counts, and whitespace checks. The real router has no institutional route tagged in this H7 baseline (`src/app/router.jsx:113`); its module route and SQL write fixtures are not evidence of a deployed institution-specific route or operation.
- L6: Chromium 2/2 on the disposable stack. The owner could read/create songs and setlists, move between setlist songs in Stage Mode and return using Escape. An accepted view-only collaborator could open the shared setlist without edit controls and could not read the other organization's repertoire or module state. The app navigation intercepted pointer clicks on the Stage Exit control in the earlier run. Pointer exit is a separate unresolved finding, not a passing check or a reason to alter the protected `AppLayout.jsx`.
- L7: Closure order: review and integrate the H7 stack (#625 → #626 → #633), handle #479 as a separate manual PR and compare the standalone #630 smoke, run the acceptance suite against the eventual integrated head, then add a product-level guard/history case when the first institutional operation and tagged route are actually available. The checks added here are standalone/manual; the product-level institutional case and CI wiring are not claimed.
- L8: «listo, avance algo de la landing, pero retomemos el trabajo de la expancion». User selected «H7 — cerrar la entrega técnica» from H7/H8/H9, with human review and merge remaining separate. The landing worktree has user changes; protect it. Live PR state: #625/#626/#630 open REVIEW_REQUIRED, #633 open CLEAN against #626 without approval, and #479 branch exists with no PR. No integration into main is implied.
- L9: SQL evidence slice committed as `223036c7d2ceb103065e220200b2156f225c6bfd`, based on unpublished #479 branch tip `db13883`. Browser evidence slice committed as `af65e70c0d5faf3dd9cc027d343215804dac11f5` above it. Their immediate-parent diffs are 183 and 242 lines. The cumulative diff from `main` includes previously published H7 work and is not either slice's review budget. Neither cut is on `main`; do not call H7 complete.
- L10: Created branch `test/h7-closure-sql` at `223036c`, with `test/h7-closure-evidence` carrying the browser and record commits. RDD assessed both committed ranges as medium and `reviewDue: false` (under budget). Both branch documentation counts, whitespace and JS syntax pass. The evidence ran earlier on `db13883` with a disposable DB; no DB was reset in the delivery step.
- L11: User said «vamos con tu recomendacion». Published evidence in native [stack #655](https://github.com/davidjesus516/cemurm/stack/655): #653 against the already published #479 settings branch (`db13883`) and #654 against #653. Reviewer `davidjesus516` was requested for both. The #479 PR itself was not created or retried; its manual creation and the approvals/integration of #625 → #626 → #633 remain pending. The test-only institutional history proof is not full H7 acceptance.
