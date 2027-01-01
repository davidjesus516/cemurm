# H9 — Academic core schema

Issue #482. First slice; based on the Voces specifications in PR #622.

## Specs

- S1: Tablas: `academic_periods` (org, nombre, fechas, estado), `education_courses` (org, branch opcional, nombre/estado), `education_course_offerings` (curso + período + branch + instructor opcional; hereda fechas del período salvo override de sede si aplica). Todo con `org_id` y FKs coherentes.
- S2: RLS: lectura según membresía de la org; escritura solo `org_owner`/`org_admin` usando los helpers/roles existentes. No crear catálogo de permisos ni tocar H8.
- S3: Grants/ACL según convención del repo: `revoke all` a `anon`/`public`, sin TRUNCATE/REFERENCES/TRIGGER a `authenticated`; revisá `scripts/check-table-privileges.sh` si hay stack local.
- S4: Smoke con `ON_ERROR_STOP`, `tmp_smoke_asserts` y cierre que falle si no corrieron todas: verifica aislamiento entre dos orgs y que un rol no autorizado no escribe. Corrélo tras `supabase db reset`; si no hay stack, decilo como no verificado.
- S5: PR ≤400 líneas. Si las 3 tablas no entran, partí en PRs encadenados con `chain`: primero `academic_periods`, después cursos, después ofertas; sin `size:exception`.

## Tasks

- T1 — S1–S4: smoke first, migration, counters and verification; bounded SQL writer and parent; commit pending.
- T2 — S5: native review, independent verification and dependent PR; parent; commit pending.

## Log

### L1

## Objetivo
Primer slice de H9: migración con `academic_periods`, `education_courses` y `education_course_offerings`, con RLS org-scoped, ACL y smoke.

## Base y estado
- Specs en `features/education-sessions.feature` (S7) y `features/education-enrollment.feature` de la rama de #622 (`docs/voces-levantamiento`). Si #622 ya está mergeado, base `main`; si no, ramificá de esa rama y marcá el PR como `chain` dependiente de #622.
- Recontá el número libre de migración contra todas las ramas/PRs antes de elegir (el doc estático suele estar desactualizado). No asumas `0056` sin verificar.

## Alcance
- Tocar: una migración nueva en `supabase/migrations/`, su smoke en `scripts/smoke/`, ODD record en `odd/tasks/`, y `AGENTS.md` / `docs/master-plan.md` solo para contadores/numeración.
- Tablas: `academic_periods` (org, nombre, fechas, estado), `education_courses` (org, branch opcional, nombre/estado), `education_course_offerings` (curso + período + branch + instructor opcional; hereda fechas del período salvo override de sede si aplica). Todo con `org_id` y FKs coherentes.
- RLS: lectura según membresía de la org; escritura solo `org_owner`/`org_admin` usando los helpers/roles existentes. No crear catálogo de permisos ni tocar H8.
- NO tocar: `organization_modules`, policies existentes, RPC de matrícula, UI, ni el worktree de arquitectura.

## Contrato de done
- `bash scripts/check-migrations-unique.sh` y `node scripts/check-migrations-destructive.mjs` en verde.
- Grants/ACL según convención del repo: `revoke all` a `anon`/`public`, sin TRUNCATE/REFERENCES/TRIGGER a `authenticated`; revisá `scripts/check-table-privileges.sh` si hay stack local.
- Smoke con `ON_ERROR_STOP`, `tmp_smoke_asserts` y cierre que falle si no corrieron todas: verifica aislamiento entre dos orgs y que un rol no autorizado no escribe. Corrélo tras `supabase db reset`; si no hay stack, decilo como no verificado.
- `bash scripts/check-doc-counts.sh` en verde tras actualizar contadores y próximo número libre.
- `pnpm test && pnpm typecheck && pnpm lint && pnpm build` en verde (aunque no toques JS, confirmá que no rompiste nada).
- PR ≤400 líneas. Si las 3 tablas no entran, partí en PRs encadenados con `chain`: primero `academic_periods`, después cursos, después ofertas; sin `size:exception`.

## Entrega
- Commit Conventional Commits, título `feat(h9): ...`, body con el template (`Refs #...`, `Chain Context` si aplica, `Verification`), labels `F3`, `schema`, `backend`, `migration`, `test`, y `chain` si integra pila. Reviewer `davidjesus516`. Sin merge.

## Salida
- Máx. 10 líneas: número de migración elegido, archivos/líneas, smoke y gates, PR/base o bloqueo.

### L2

PR #622 is open (`b947532`); use its head as base. `0056` is the first unclaimed append slot: current local/remote branch and open PR heads have no migration at `0056` or later; earlier gaps carry reservations. This work must not reset the existing `cemurm` development stack.

### L3

Isolated baseline smoke: exit 3 (missing `academic_periods`). After `supabase db reset`,
smoke: 27 PASS / 0 FAIL; ACL: 3 PASS, existing 27-table UPDATE warning unchanged, DELETE 23/23.
Migration uniqueness and destructive scan: 52 files, no findings. Counts: 52 migrations,
29 smokes, 53 features, 845 scenarios. JS: 702 tests, typecheck, lint and build passed.

### L4

Independent S7 verification rejected `ca075bb`: a branch declaration did not affect both offerings.
The follow-up adds one branch/period declaration with same-org keys and checks both offerings,
another branch, date inheritance and offering precedence. The PR starts at #622, not `main`.
Reset smoke: 31 PASS / 0 FAIL; ACL 3/3 across 67 tables.

### L5

The isolated reset smoke passed 39/39 after the date-order correction; ACL passed 3/3.
Native review of the combined implementation closed on `6357abd`. Its 448-line diff stays local;
delivery units are 0056 periods, 0057 courses, and 0058 offerings with branch date validation.
