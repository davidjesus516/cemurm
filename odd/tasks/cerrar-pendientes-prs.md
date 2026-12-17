# Cerrar pendientes de PRs — ajustes de spec de #622 (#625/#626/#628 solo esperan review)

Unidad de cierre: atender los tres ajustes pedidos por `davidjesus516` en el review de
#622 (Voces Que Se Unen), resolver sus conflictos contra `main` y dejar la pila H7
(#625/#626) y el mapa de hitos (#628) listos para review humano. Sin mergear: el merge
es decisión humana.

## Specs

- **S1** — «Aclaren qué acciones se permiten en cada fase, quién puede justificar la
  ausencia y quién puede consultar el informe. Poder ver la asistencia no debería
  implicar acceso al adjunto.» (review P1 de #622: permisos del representante)
- **S2** — «Definan si la excepción se registra antes del cierre o como una decisión
  auditada separada después del cierre. En ambos casos, el puntaje calculado queda
  intacto.» (review P1 de #622: momento de la excepción docente)
- **S3** — «Agreguen escenarios que comprueben que no hay límite por defecto y que, al
  alcanzar un límite configurado, el sistema propone otra sección sin bloquear la
  inscripción.» (review P2 de #622: capacidad opcional de las secciones)
- **S4** — «No hace falta implementar nada en este PR. Con estos ajustes, los escenarios
  pueden guiar la implementación sin ambigüedad.» (review de #622)

## Tasks

- T1 (S1) — Aclarar permisos del representante en `features/education-sessions.feature`, `features/education-followup.feature` y S3 del ODD de voces; commit: —
- T2 (S2) — Definir el momento de la excepción docente en `features/education-teaching-assignments.feature`; commit: —
- T3 (S3) — Agregar escenarios de capacidad opcional de sección en `features/education-enrollment.feature`; commit: —
- T4 (S1–S3) — Merge de `origin/main`, resolver conflictos, re-derivar conteos y pasar gates; commit: —
- T5 (S1–S4) — Push a `docs/voces-levantamiento`, assess RDD, re-pedir review en #622 con comentario al revisor; commit: —

## Log

- L1 — «ok, entonces vayamos cerrando esos penientes porfa, recuerda usar odd y de ser necesario rdd para revision» (pedido del usuario, 2026-12-13)
- L2 — Evidencia de partida: #622 OPEN CONFLICTING con CHANGES_REQUESTED de davidjesus516 (3 ajustes S1–S3); #624 ya mergeado; #625 base=`main` y #626 base=#625, ambos MERGEABLE con CI verde y revisor pedido — sin cambios que pushear, solo esperan review humano; #628 OPEN MERGEABLE, CI verde (E2E Firefox en curso, encadenado tras Chromium).
- L3 — Merge de `origin/main` en la rama: conflicto solo en `docs/master-plan.md` (conteos), resuelto a la verdad del árbol mergeado (53 features; migraciones/smokes de `main`). Ajustes S1–S3 aplicados: representante solo-lectura + acknowledgement de aceptación, sin adjuntar evidencia ni justificar (lo hace el docente de la sesión; el adjunto queda cerrado al representante); excepción docente antes del cierre y, tras el cierre, decisión auditada separada de dirección sin reescribir el resultado; capacidad de sección opcional con escenarios en `education-enrollment.feature`. Escenarios nuevos: followup 6→7, teaching-assignments 18→19, enrollment 30→32 (total 844). Gates: `check-doc-counts.sh` OK, `pnpm test:gherkin` 5 files / 44 tests passed.
- L4 — RDD: el assess del rango completo `b9c96a4..HEAD` dio `reviewDue: true`, pero el run nativo se detuvo con `lens_context_budget_exceeded` (categoría `provider-stop`, sin autoridad creada): el rango incluía ~40 paths de `main` ya mergeado vía las integraciones de rama. Re-assess acotado al commit de specs (`09ad599..4c0db39`, 8 paths, +82/−13): `reviewDue: false` (`under_budget`), riesgo medio — sin review nativo, con la verificación del autor (gates) y el review humano de #622 como puerta.
