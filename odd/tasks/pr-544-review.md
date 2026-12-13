# PR 544 — assignment authorization review follow-up

Applies to `feat/assignable-tasks`; preserves the previous review fixes recorded in `odd/tasks/assignable-tasks.md`.

## Specs

- S1: “Please enforce invitee activation and open-on-insert, then add negative SQL smoke cases with two identities and rerun on a fresh updated branch.”
- S2: “Pedir una nueva aceptación (recomendado)” / “Conservar el vínculo y las tareas existentes; requerir aceptación verificable del invitado antes de permitir nuevas asignaciones.”
- S3: “Coordinate the added DELETE grant with #451’s table-privilege ratchet.”
- S4: “Put the schema delta in a subsequent migration and test an upgrade from applied 0052 with an existing task; a fresh reset does not exercise that path.”
- S5: “Preserve both old timestamps for updates that neither decline the link nor record invitee consent. Test inviter rejection on a separate unconfirmed fixture rather than clearing a confirmed one.”
- S6: “Distinguish an explicit status update from a timestamp-only update.”

## Tasks

- T1 — S1–S3 — implementation `14dfe03` and acceptance-date follow-up; local gates passed; bounded worker (context backstop); Risk: item 2.
- T2 — S1–S3 — independent verification passed; native review requires a correction.
- T3 — S4–S5 — native bounded correction `f52f4f1` and both database paths passed; Risk: item 2.
- T4 — S6 — bounded successor correction passed local verification; Risk: item 2.

## Log

- L1: “atendamos la solicitud de cambios en el PR 544”
- L2: Remote head `2d64fcf` already contains the fixture correction, targeted constraint match, smoke evidence and written size exception. The remaining review comment requests S1 and S3; maintainer chose S2 explicitly.
- L3: A fresh disposable Supabase reset applied all 50 migrations. Smoke: 30 PASS / 0 FAIL. DELETE ratchet: baseline 24 > 23; fixed 23 of 23, with no gate changes. The original local stack was not reset.
- L4: Lockfile-installed checks: 722 unit tests and 44 Gherkin tests passed, including 8 focused repository tests. Typecheck, lint, build, migration integrity, counts, Supabase config, test integrity and visual gates passed. The existing large-chunk and report-only visual warnings remain. A scratch differential test preserved pending-only and stale queued invitation behavior; task reconfirmation is a separate operation.
- L5: The independent readback found that reconfirmation changed the historical acceptance timestamp. A rollback-only check on disposable Postgres reproduced the timestamp regression (psql exit 3); it passed after the correction. Fresh reset plus smoke (including the fixed acceptance-date assertion): 30 PASS / 0 FAIL; DELETE 23 of 23. The review slice starts after `2d64fcf` and keeps the PR's existing size exception.
- L6: Maintainer selected “Sí, cubrir la actualización desde 0052”. Native review `review-835f2d4a1fa5e223` accepted a single 180-diff-line plan for R3-001 and R3-002 only.
- L7: Restored `0052` byte-for-byte. On an isolated database, reset through original `0052`, persist an open task, then run `supabase migration up` (only `0055`). With both versions recorded, the same row was unchanged; its assignee completed it and its creator withdrew it via the RPC (3/3). A separate fresh reset applied all 51 migrations; smoke 32/32 (including maintenance and retry timestamp checks), DELETE 23/23. Unit 722/722, Gherkin 44/44, typecheck, lint, build and static gates passed.
- L8: Successor lineage `review-35ce550d867c7d46` accepted a 50-diff-line plan for S6 only. The renewed isolated upgrade passed 3/3, fresh smoke 34/34, unchanged ACL 23/23, 722 unit and 44 Gherkin tests, typecheck, lint, build and visual gate.
