# PR 544 — assignment authorization review follow-up

Applies to `feat/assignable-tasks`; preserves the previous review fixes recorded in `odd/tasks/assignable-tasks.md`.

## Specs

- S1: “Please enforce invitee activation and open-on-insert, then add negative SQL smoke cases with two identities and rerun on a fresh updated branch.”
- S2: “Pedir una nueva aceptación (recomendado)” / “Conservar el vínculo y las tareas existentes; requerir aceptación verificable del invitado antes de permitir nuevas asignaciones.”
- S3: “Coordinate the added DELETE grant with #451’s table-privilege ratchet.”

## Tasks

- T1 — S1–S3 — implementation `14dfe03` and acceptance-date follow-up; local gates passed; bounded worker (context backstop); Risk: item 2.
- T2 — S1–S3 — independent verification, native review and PR follow-up pending.

## Log

- L1: “atendamos la solicitud de cambios en el PR 544”
- L2: Remote head `2d64fcf` already contains the fixture correction, targeted constraint match, smoke evidence and written size exception. The remaining review comment requests S1 and S3; maintainer chose S2 explicitly.
- L3: A fresh disposable Supabase reset applied all 50 migrations. Smoke: 30 PASS / 0 FAIL. DELETE ratchet: baseline 24 > 23; fixed 23 of 23, with no gate changes. The original local stack was not reset.
- L4: Lockfile-installed checks: 722 unit tests and 44 Gherkin tests passed, including 8 focused repository tests. Typecheck, lint, build, migration integrity, counts, Supabase config, test integrity and visual gates passed. The existing large-chunk and report-only visual warnings remain. A scratch differential test preserved pending-only and stale queued invitation behavior; task reconfirmation is a separate operation.
- L5: The independent readback found that reconfirmation changed the historical acceptance timestamp. A rollback-only check on disposable Postgres reproduced the timestamp regression (psql exit 3); it passed after the correction. Fresh reset plus smoke (including the fixed acceptance-date assertion): 30 PASS / 0 FAIL; DELETE 23 of 23. The review slice starts after `2d64fcf` and keeps the PR's existing size exception.
