# H7 · #479 integration
Stack on main: panel → scoped navigation → SQL on feat/h7-org-module-settings → existing #654. pnpm + Chromium.

## Specs
S1 “Actualizar la rama con `main`.” “Adaptar las pruebas al nuevo router sin debilitar sus comprobaciones.”
S2 “Sincronizar los cambios del panel con la navegación de la organización correspondiente.”
S3 “Separar la entrega del panel y la evidencia SQL en PR encadenados.” “Ejecutar las verificaciones completas y publicar.”

## Tasks
T1 S1 inline · done · ad3c499 + c4d28ed (#658)
T2 S2 inline · in progress · scoped settings
T3 S3 inline · pending · integrate #653, verify and publish

## Log
L1 ok va hazlo
L2 Temporary merge reproduced six failed owner-route assertions (received `*`), 12 passed. Base e6ed324. Preserve the panel and SQL histories; no RLS or migration changes.
L3 19 focused / 765 unit / 44 Gherkin and full JS gates passed. Independent 22 probes; uncertain writes now recover by read only. High risk (security), native high_risk approved review-816dfc1570b1d6b0.
