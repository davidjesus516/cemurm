# H7: Organization module settings (#479)

Base: `feat/h7-module-router-gate` (#633), `e198966`; parent stack #625 → #626 → #633.

## Specs

- S1: “`org_owner` ve los 5 módulos con su estado real de `getOrgModules` y puede alternarlos con `toggleOrgModule`; el cambio persiste al recargar.”
- S2: “`org_admin`, `branch_admin` y ajenos no ven el panel / reciben el rechazo del guard existente; probado con tests colocados.”
- S3: “La UI refleja el resultado del guard de servidor, no confía solo en el rol del cliente.”
- S4: “`pnpm test && pnpm typecheck && pnpm lint && pnpm build` en verde; `bash scripts/check-visual-contract.sh` si tocás UI (tier 1).”
- S5: “El estado de módulo es gate de producto, no autorización; la autorización sigue en RLS/RPC. No dupliques guards de seguridad.”

## Tasks

- T1 (S1–S3, S5): Settings panel, route and colocated tests; worker; this record's introducing commit. Risk: item 2 (owner-only mutation surface, server auth unchanged).
- T2 (S4): Full gates and independent isolated verification passed; inline + verifier; same work-unit commit.

## Log

L1 — Original request:

```text
## Objetivo
Implementar #479: panel de ajustes de organización donde `org_owner` habilita/deshabilita los cinco módulos.

## Estado de partida
- #625 → #626 → #633 ya están publicados; si aún no están mergeados en `main`, ramificá de la punta de #633 (`feat/h7-module-router-gate`) y dejá la base documentada.
- Datos ya disponibles: `src/data/repositories/orgModules.js` (`getOrgModules`, `toggleOrgModule`) y `src/domain/modules/moduleState.js` (`MODULE_KEYS`).
- Patrón de selección de org y guard de rol: `src/features/orgs/pages/OrganizationMembers.jsx`.
- Contrato de producto: `features/module-activation.feature` (escenarios de toggles, admin rechazado, ajeno rechazado, persistencia).

## Alcance
- Tocar: página nueva de ajustes de organización en `src/features/orgs/pages/` o `src/features/settings/pages/`, su registro de ruta en `src/app/router.jsx`, repo/llamadas si hace falta, tests y ODD record en `odd/tasks/`.
- NO tocar: migraciones, RLS/RPC, `src/domain/modules/*`, ni #478/#633.

## Contrato de done
- `org_owner` ve los 5 módulos con su estado real de `getOrgModules` y puede alternarlos con `toggleOrgModule`; el cambio persiste al recargar.
- `org_admin`, `branch_admin` y ajenos no ven el panel / reciben el rechazo del guard existente; probado con tests colocados.
- La UI refleja el resultado del guard de servidor, no confía solo en el rol del cliente.
- `pnpm test && pnpm typecheck && pnpm lint && pnpm build` en verde; `bash scripts/check-visual-contract.sh` si tocás UI (tier 1).

## Restricciones no obvias
- El estado de módulo es gate de producto, no autorización; la autorización sigue en RLS/RPC. No dupliques guards de seguridad.
- PR ≤400 líneas; Conventional Commits; sin `Co-Authored-By`.
- Si el repo exige un ODD record, incluirlo con verificación y alcance.

## Salida
- Máx. 10 líneas: archivos, líneas del diff, tests y estado de gates; lo no verificado en una línea
```

L2 — Use `/settings/organization` (one of the issue's two paths) within the authenticated/guardian subtree and existing `RequireOrgOwner`; the picker offers active owner memberships, as the existing organization picker pattern suggests. No app-wide active organization or change to global nav.

L3 — Focused RED: 8 failed, 1 passed before implementation (dashboard guard still matched). GREEN: all 10 passed with mocked repositories, covering roles, persistence on remount, rejection, readback retry, and stale reads. The first worker setup stopped before edits or tests; the resumed worker used the canonical skill paths.

L4 — Parent: `pnpm test && pnpm typecheck && pnpm lint && pnpm build && bash scripts/check-visual-contract.sh` exited 0; 735 tests, 12 visual rules, zero failures. Build chunk-size and visual advisory warnings remain. Live Supabase and real-browser behavior not tested.

L5 — Independent structural review found no code blocker. Its focused suite exited 0 (10/10), but pnpm automatically relinked 526 cached packages (zero downloaded) and touched shared pnpm store metadata. That first run did not satisfy independent isolation. On the separately authorized recheck, `node ./node_modules/vitest/vitest.mjs run src/features/orgs/pages/OrganizationModuleSettings.test.jsx` passed 10/10 and `node ./node_modules/vitest/vitest.mjs run` passed 735/735. Dependencies were copied physically and the temporary environment was isolated; no pnpm invocation and both shared cache metadata digests matched before and after.
