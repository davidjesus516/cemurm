# H9 — Enrollment and guardian consent

Issue #483; schema follow-up to #482. Based on #637 at `0ed5d7a`.

## Specs

- S1: Migración nueva: `education_enrollments` (offering, user, role por oferta `student`/`instructor`, status `active`/`withdrawn`, `withdrawn_at`, `created_by`, timestamps; unique por oferta+usuario activo).
- S2: RPC `SECURITY DEFINER` con search_path bloqueado: `enroll_student(offering, user, role)` y `withdraw_student(enrollment)`. Autorizan `org_owner`/`org_admin`, y `branch_admin` solo en su sede; instructor y alumno no. Solo se matricula a miembros activos de la org; oferta y curso deben ser de la misma org. Retirar conserva la fila y su fecha; no hay hard delete.
- S3: Menor de edad: exige `guardian_consents` activo con `educational_data_access = true` y no vencido (`expires_at`); si no, rechaza.
- S4: RLS: SELECT según membresía/rol; **sin policies de INSERT/UPDATE/DELETE** para `authenticated`; toda escritura pasa por RPC.
- S5: Smoke tras `supabase db reset`: cubre alta autorizada, instructor rechazado, branch_admin fuera de sede rechazado, alumno auto-matriculándose rechazado, no-miembro rechazado, duplicado rechazado, retiro conserva fila/fecha, menor sin consentimiento rechazado y menor con consentimiento vigente aceptado. Reportá el conteo PASS/FAIL.
- S6: PR ≤400 líneas; si no entra, partí en cadena (`chain`): tabla+RLS, después RPC+consentimiento, después smoke, sin `size:exception`.

## Tasks

- T1 — S1–S5: smoke-first; enrollment schema, RPC and consent gate; local verification; commit pending.
- T2 — S6: independent verification, native review and stacked delivery; commit pending.

## Log

### L1

## Objetivo
Slice de matrícula de H9: `education_enrollments` + RPC `enroll_student`/`withdraw_student` + consentimiento de menores D1, con escritura solo por RPC.

## Base
- Base: punta del stack H9 (#637, migración `0058`). Recontá el próximo número libre antes de elegir (`0059` es candidato, no certeza).
- Specs: `features/education-enrollment.feature` en la rama de #622; acta D1 en `odd/tasks/education-institutional-decisions.md`; patrón de minors en `supabase/migrations/0017_minors_guardian_consent.sql`.

## Alcance
- Migración nueva: `education_enrollments` (offering, user, role por oferta `student`/`instructor`, status `active`/`withdrawn`, `withdrawn_at`, `created_by`, timestamps; unique por oferta+usuario activo).
- RPC `SECURITY DEFINER` con search_path bloqueado: `enroll_student(offering, user, role)` y `withdraw_student(enrollment)`.
  - Autorizan `org_owner`/`org_admin`, y `branch_admin` solo en su sede; instructor y alumno no.
  - Solo se matricula a miembros activos de la org; oferta y curso deben ser de la misma org.
  - Retirar conserva la fila y su fecha; no hay hard delete.
  - Menor de edad: exige `guardian_consents` activo con `educational_data_access = true` y no vencido (`expires_at`); si no, rechaza.
- RLS: SELECT según membresía/rol; **sin policies de INSERT/UPDATE/DELETE** para `authenticated`; toda escritura pasa por RPC.
- Smoke nuevo con el shape de `0043`/`0055`: `ON_ERROR_STOP`, `tmp_smoke_asserts` y cierre que falla si no corrieron todas.
- NO tocar: tablas de #635–#637, H8/catálogo de permisos, UI, ni policies existentes.

## Contrato de done
- Smoke tras `supabase db reset`: cubre alta autorizada, instructor rechazado, branch_admin fuera de sede rechazado, alumno auto-matriculándose rechazado, no-miembro rechazado, duplicado rechazado, retiro conserva fila/fecha, menor sin consentimiento rechazado y menor con consentimiento vigente aceptado. Reportá el conteo PASS/FAIL.
- ACL: `anon` sin privilegios; `authenticated` sin TRUNCATE/REFERENCES/TRIGGER ni DELETE sobre la tabla; sin crecimiento del ratchet. `bash scripts/check-table-privileges.sh` si hay stack.
- `check-migrations-unique.sh`, `check-migrations-destructive.mjs` y `check-doc-counts.sh` en verde; contadores y próximo número actualizados.
- `pnpm test && pnpm typecheck && pnpm lint && pnpm build` en verde.
- PR ≤400 líneas; si no entra, partí en cadena (`chain`): tabla+RLS, después RPC+consentimiento, después smoke, sin `size:exception`.

## Entrega
- Commit Conventional Commits, título `feat(h9): ...`, body con template (`Refs`, `Chain Context` con #635 → #636 → #637, `Review budget`, `Verification`), labels `F3`, `schema`, `backend`, `migration`, `test`, `chain`; reviewer `davidjesus516`. Sin merge.

## Salida
- Máx. 10 líneas: migración, archivos/líneas, smoke PASS/FAIL, ACL y gates, PR/base.

### L2

#637 is open at `0ed5d7a`; migrations through 0058. `0059` has no claim on local or remote branches or open PR heads. Use only the isolated `cemurm_h9_verify` database for the smoke, never the shared development stack.

### L3

The current request takes precedence over older reactivation/idempotency examples: reject an active
duplicate, preserve the withdrawn episode, and create a new episode on re-entry. D1 adds explicit
educational consent and expiry to the existing ledger. Account consent does not opt a guardian in;
recording educational grants through a guardian-facing UI is not part of this slice.

### L4

Baseline: smoke exit 3, missing `enroll_student`. Fresh isolated reset: 27 PASS / 0 FAIL;
ACL 3/3 across 68 tables, DELETE 23/23. Migration and doc gates passed (55 migrations, 32 smokes).
JS gates passed with 702 tests. No consent issuance endpoint was added.

### L5

Delayed-insert regression: RED 28 PASS / 1 FAIL (exit 3), then 29 PASS / 0 FAIL after reset.
The combined candidate `ff27585` closed native review, but has 413 changed lines.
Delivery is split over #637: 0059 table/RLS, 0060 RPC/D1, then the 0060 smoke.
