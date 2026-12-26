# H7: Module routing and navigation (#478)

Base: `main` after #626 (`6d3f515`); the merge retains its corrected evidence.

## Specs

- S1: “El route table declara metadato de módulo por ruta; una ruta cuyo módulo está apagado no se registra/se renderiza (con `isModuleEnabled`).”
- S2: “La navegación filtra sus entradas con `filterByModule`; con todos los módulos en `true` la nav queda idéntica a hoy (13 destinos).”
- S3: “Un test unitario prueba: módulo `false` → entrada de nav oculta y ruta bloqueada; módulo `true` → visible y accesible. Con los 5 módulos apagados, las rutas musicales siguen funcionando.”
- S4: “`pnpm test && pnpm typecheck && pnpm lint && pnpm build` en verde.”
- S5: “#478 entrega el gating genérico para las cinco claves con orgId explícito y tests con rutas de prueba; los 13 destinos actuales quedan intactos y no se inventa organización activa.”

## Tasks

- T1 (S1–S3, S5): Behavioral tests, RED observed; inline; feature work-unit commit (this file's introducing commit).
- T2 (S1–S3, S5): Route and navigation gate, focused GREEN; inline; same work-unit commit.
- T3 (S4): Full gates and independent navigation recheck passed; inline and independent verifier; same work-unit commit. Risk: item 3 (shared route tree and navigation).

### Integration contract

- Set `moduleKey` on a route object to one of `education`, `sessions`, `materials`, `observations`, `inventory`. Use the same key on its nav link. Untagged entries and routes are unchanged. Disabled or unresolved branches are excluded before matching, including loaders and actions. This is not authorization; RLS remains authoritative.
- The first module screen supplies `orgId` and tags its route and link. The provider clears state on organization/account changes and retries failed reads after 1, 2 and 4 seconds, except for denied access or a missing organization. No active-org selector is added.

## Log

L1: Original request (before scope confirmation).

```text
## Objetivo
Implementar el gating por módulo en router y navegación (issue #478, H7), de forma genérica para las 5 claves de `MODULE_KEYS`.

## Estado de partida
- #625 aporta `src/domain/modules/moduleState.js` (`isModuleEnabled`, `filterByModule`, `assertModuleEnabled`, `MODULE_KEYS`) y #626 aporta `src/data/repositories/orgModules.js` (`getOrgModules`). Si aún no están mergeados en `main`, ramificá de la rama de #626 e indicá la base en el PR.
- Hoy NO existen rutas ni páginas `/education/*` (educación tiene cero código). No las inventes.

## Alcance
- Tocar: `src/app/router.jsx`, `src/app/AppLayout.jsx`, un helper/guard nuevo si hace falta, sus tests colocados, y un ODD record en `odd/tasks/`.
- NO tocar: `src/domain/modules/*`, `src/data/repositories/orgModules.js`, migraciones, policies RLS.

## Contrato de done
- El route table declara metadato de módulo por ruta; una ruta cuyo módulo está apagado no se registra/se renderiza (con `isModuleEnabled`).
- La navegación filtra sus entradas con `filterByModule`; con todos los módulos en `true` la nav queda idéntica a hoy (13 destinos).
- Un test unitario prueba: módulo `false` → entrada de nav oculta y ruta bloqueada; módulo `true` → visible y accesible. Con los 5 módulos apagados, las rutas musicales siguen funcionando.
- `pnpm test && pnpm typecheck && pnpm lint && pnpm build` en verde.

## Restricciones no obvias
- El guard es de producto, no de seguridad: la autorización sigue en RLS; no tocar policies.
- PR ≤400 líneas cambiadas.
- Sin `Co-Authored-By` ni atribución de IA; Conventional Commits.

## Salida
- Máx. 12 líneas de prosa; citar ruta:línea; no repetir código; lo no verificado en una línea.
```

Ese es el de #478. El de #479 (panel de toggles en ajustes de org) va aparte, como unidad siguiente — te lo paso cuando cierres este.

- L2: “Confirmo el alcance. #478 entrega el gating genérico para las cinco claves con orgId explícito y tests con rutas de prueba; los 13 destinos actuales quedan intactos y no se inventa organización activa. Dejá documentado en el ODD record el contrato de metadato (ruta → module key) y que conectar la primera ruta real (y el origen del orgId) queda para la unidad que cree esa pantalla. Cerrá con el contrato de done original y la salida de máx. 12 líneas.”
- L3: The base actually lists 14 destinations: the historical 13 plus `/feedback-triage`. Kept all 14 in the same order; removing one would change the baseline.
- L4: Focused suite RED: 6 failed / 1 passed with the passthrough. GREEN: 7 passed after wiring.
- L5: Initial lint failed on four prop-validation findings; build and visual gate did not run in that attempt. Used scoped directives consistent with the app's JS JSX conventions. Rerun: `pnpm test && pnpm typecheck && pnpm lint && pnpm build` exited 0; visual contract checked 12 rules with zero failures.
- L6: Independent baseline comparison found that a query-only rerender reset the open CardNav timeline (height/opacity 420/1 before, 60/0 on the first candidate). The new regression assertion failed 1/7 with a structurally equal but new items array. The provider now projects navigation only on scope/module-state updates, and the filter preserves the input reference on no-op changes. Focused rerun: 7/7.
- L7: After the CardNav correction, `pnpm test && pnpm typecheck && pnpm lint && pnpm build && bash scripts/check-visual-contract.sh` exited 0. The build still reports its chunk-size advisory; the visual gate reports zero failures.
- L8: Independent S2 recheck passed. Baseline and candidate kept CardNav open at 420/1 with zero timeline resets on `/songs` → `/songs?q=jazz`, unscoped and with all modules on or off. All 14 original links and card metadata match; a tagged inventory fixture disappears and returns with its flag.

- L9: #633 follow-up: “ok hagamozlo”. RED: blocked child still matched; no second request after 1s. GREEN: 8 routing tests and the provider browser test (recovery and stale responses across organizations/accounts). A verifier reproduced draft loss on route replacement; a stable BrowserRouter with useRoutes preserves the draft (Chromium RED → GREEN). The application currently uses declarative routes, not data loaders/actions.
