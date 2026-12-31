# H7 · #479 integration
Stack on main: panel → scoped navigation → SQL on feat/h7-org-module-settings → existing #654. pnpm + Chromium.

## Specs
S1 “Actualizar la rama con `main`.” “Adaptar las pruebas al nuevo router sin debilitar sus comprobaciones.”
S2 “Sincronizar los cambios del panel con la navegación de la organización correspondiente.”
S3 “Separar la entrega del panel y la evidencia SQL en PR encadenados.” “Ejecutar las verificaciones completas y publicar.”

## Tasks
T1 S1 inline · done · ad3c499 + c4d28ed (#658)
T2 S2 inline · partial · 5f2763a + f22edda (#660 draft); blocked on independent verification quota
T3 S3 inline · done · 40f9954 (#661) · branch CI passed

## Log
L1 ok va hazlo
L2 Temporary merge reproduced six failed owner-route assertions (received `*`), 12 passed. Base e6ed324. Preserve the panel and SQL histories; no RLS or migration changes.
L3 19 focused / 765 unit / 44 Gherkin and full JS gates passed. Independent 22 probes; uncertain writes now recover by read only. High risk (security), native high_risk approved review-816dfc1570b1d6b0.
L4 #658 passed CI on three browsers. Slice #660: 222 changed lines against c4d28ed. Both lost navigation regressions reproduced and fixed. Chromium 5/5, 765 unit, 44 Gherkin, JS and visual gates passed. High risk (shared provider), high_risk approved review-ea7612a09c62bbf8. Independent run touched cache metadata and ended without a verdict due to quota; do not count it.
L5 #660 passed branch CI (no remote E2E). #661 integrates #653 above f22edda. Git confirmed the smoke, seed and migrations match 3a69348; prior isolated 16/16 evidence, not a fresh SQL execution. 765 unit, 44 Gherkin, typecheck, lint, build, integrity, counts and visual checks passed. Native medium / under_budget, not due. CI, size and GitGuardian passed on 40f9954; Preview skipped. Local merge-tree with #654 (9a46f54) is conflict-free, not a browser run.
