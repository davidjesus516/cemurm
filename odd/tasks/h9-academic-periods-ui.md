# H9 — Academic periods admin UI

Base: #641 (`715502f`) → #642 (`cfc3f09`) → bounded H9 activation slices. #622 remains open upstream; no merge in this delivery.

## Specs

- S1: «iterá la pantalla de períodos (tabla + diálogo) ahí antes de escribir JSX. La capa compartida sale de lo que esa pantalla necesita, no al revés.»
- S2: «`AdminTable`, `FormDialog`, `PageHeader`, `useResource`»; «los cuatro estados de `AdminTable` renderizan distinto y sin warnings de React; `FormDialog` no cierra con error; `useResource` no actualiza tras unmount.»
- S3: «`listPeriods(orgId)` y `createPeriod({ orgId, name, startsOn, endsOn, status })`, errores conocidos re-lanzados tal cual.»
- S4: «la página se auto-limita a `org_owner`/`org_admin` de la org activa, igual que `OrganizationMembers`.» «`org_admin` ve y crea períodos de su org; usuario sin rol admin no ve pantalla ni enlace (verificado en test); fecha inválida bloquea el submit; error de servidor conserva el formulario.»
- S5: «`pnpm test && pnpm typecheck && pnpm lint && pnpm build` y `bash scripts/check-visual-contract.sh` en verde.» «Cada PR ≤400 líneas.»

- S6: «Props `open`, `onOpenChange`, `title`, `description?`, `submitLabel`, `pending`, `error?`, `onSubmit`, `children`. Mantiene lo escrito si el submit falla; foco inicial en el primer campo; cierra solo con éxito.»
- S7: «props `columns` (`{ key, header, render?, className? }`), `rows`, `rowKey`, `loading`, `error`, `emptyLabel`, `onRetry`. Usa `ui/table`, `ui/skeleton` (3 filas), `ui/empty-state`, `ui/button` para reintentar. Error y vacío nunca simultáneos.» «título, `description?`, breadcrumb opcional, slot `actions`.» «`useResource(fetcher, deps)` → `{ data, loading, error, reload }`, con cancelación al desmontar y sin `setState` tras unmount.»
- S8: «selector de org para quien tenga varias, `PageHeader` con acción "Nuevo período", `AdminTable` con nombre / inicio / fin / estado (`StatusBadge`) / acciones, `FormDialog` de alta con nombre, fecha inicio, fecha fin y estado inicial `draft`.» «nombre no vacío y `startsOn <= endsOn`, con mensaje en español neutro».
- S9: «Ruta lazy en `src/app/router.jsx` bajo `RequireAuth` + `RequireGuardianConsent`. NO uses `RequireOrgOwner` (excluye `org_admin`)»; «si el `moduleKey: 'education'` de #633 no está en tu base, dejá la entrada sin gating de módulo y anotá el follow-up.»

- S10: «las tablas deben de ser mas funcionales y esteticas, como estas que te paso https://21st.dev/@shehryarali8709/components/filter-table https://21st.dev/@felipemenezes098/components/table-12 https://21st.dev/@ephraimduncan/components/table-05 obviamente vamos a tomar lo que nos sirve para este modulo, con sus acciones, si crees que en elfuturo van a ser muchas, dejar la columna de acciones con con su boton de menu ... , y con las opciones de la multiseleccion que pueden aplicar con sus validaciones»

- S11: «actualmente todas las sedes que heredan de la organizacion, manejan el mismo periodo academico, al menos hoy es asi y eso se hablo.» «tambien quiero que tomes la misma estetica de esta tabla adaptado a lo que tenemos https://21st.dev/@ephraimduncan/components/table-05»

- S12: «hay errores con los margenes de los iconos, y las opciones del select del filtro no tiene la estetica de la referencia».

- S13: «todo lo de lo academico debe ir en una vista aparte con su dashboard, su propio sidebar y entorno separado de la musical».
- S14: «Solo al activar (recomendado): los borradores pueden solaparse; activos y cerrados no.» «No dentro de la misma organización (recomendado). Ejemplo: «Semestre I 2027».»

- S15: «tampoco vi la opcion de editar un registro en la tabla».

- S16: «en las acciones no lo coloques solo un editar, coloca un menu de 3 punts. , me gusta lo que creaste, pero no hay interacion con el modal de nuevo perior y no logro saber si este ya tiene el foco en el campo.»
- S17: «quiero que me muestres una demo para escoger»; «aplica la pantalla de inicio de este para el dashboard, con ese tipo de componentes, y para la libreria de graficas vamos a usar apexcharts»; «primero salgamos de lo del periodo, y luego el sidebar, para movil vamos a usar otro sidebar dedicado».

- S18: «Implement the design artboard design/h9-academic-sidebar-options/01-riel-contextual.html».

- S19: «Usá `src/components/ui` (Base UI) + tokens `cem.*`; sin dependencias nuevas.» «dependencia existente con chunk diferido (~187 kB gzip); riesgo real = peso del chunk, con conteos visibles si falla la carga.»
- S20: «Revisión nativa de cada slice antes de abrir su PR; informá hallazgos y qué quedó sin cubrir.» «Conventional Commits: `feat(h9): ...` por unidad; PRs encadenados `-prN-` con base en el anterior o #641.»
- S21: «Evidencia visual: corré `node scripts/capture-ui.mjs --out /tmp/before.png` en la base y `--click`/`--then` iguales en el cambio (viewport 390×844, motion reducido)».

## Tasks

- T1 — S1/S10–S12: done; `design/h9-academic-periods/01-tabla-directa.html` A4 passed option/menu and 26 regression checks at 320 and 1200 px; use Base UI Select for status (not native popup).
- T2 — S2/S5–S7: done; #642 on #641, commit `cfc3f09`; 393 lines; native and independent verification passed (706 tests, Chromium 3/3, stale rejection probe, typecheck/lint/build/visual).
- T3 — S3–S5/S8–S12: local and uncommitted; planned PR2a carries the repo, fixture, and this record; PR2b carries the screen, route, navigation, and browser spec. Chromium 3/3, 711 tests, typecheck/lint/build/visual green. Independent checks found 503 px overflow at 320 px; permanent regression RED 503 vs 320, then GREEN after constraining the selector and wrapping option labels. The user tests and approves before any delivery.

- T4 — S13: local, uncommitted; separate academic dashboard/sidebar and a dedicated entry from Música. Chromium workspace suite 5/5 after removing the extra music membership lookup; baseline and candidate matched all 14 legacy links in the independent browser probe. Final integrated gates follow T7.
- T5 — S14: verified locally, uncommitted; `0061_academic_period_integrity.sql` and 24/24 rollback smoke on the disposable H9 database. Independent checks also rejected an existing duplicate or overlap without rewriting records and confirmed the database snapshot was unchanged. No real data checked or migrated.
- T6 — S15: local, uncommitted; scoped row edit with name-only PATCH for closed periods and preserved draft on conflicts. Chromium edit suite 3/3, repository 9/9, full local suite 716/716, typecheck/lint/build/visual passed; independent verification pending.

- T7 — S16: Chromium 5/5 after adding a 44 × 44 px actions menu and a visible name-field outline. RED: absent menu and computed outline `none`; the field already received focus. Click/keyboard typing, Escape/Cancel return and scoped edit regressions passed. Final repository gates pending.
- T8 — S17: desktop alternatives shown in `design/h9-academic-sidebar-options/`: contextual rail and labelled sidebar, both with the same app-1-inspired home. Chromium passed 13 and 11 interaction checks respectively at desktop widths. User selected `01-riel-contextual.html`; implementation handoff in progress. ApexCharts and dedicated mobile navigation remain separate.

- T9 — S17/S18: chosen desktop rail implemented locally; isolated Chromium 7/7 and integrated navigation at 1440 px. Current mobile navigation preserved. No commit authorized.
- T10 — S17/S18: organization-scoped period counts and calendar. The provisional 187.48 kB gzip ApexCharts demo is historical; the accepted delivery replaces it in T11. No enrollment or branch metrics without a supported query.

- T11 — S19: `724bd87` uses existing Recharts via `ui/chart` with no manifest/lockfile change. The lazy plot is 9.33 kB gzip and shared chart code is 111.73 kB gzip in the measured build. Risk: chunk transfer, not a new dependency; text counts stay available on import failure.
- T12 — S5/S20/S21: 716 unit tests, 14 Chromium, typecheck, lint, build, visual 12/12 and `git diff --check`. 0061 rollback smoke 24/24; migration uniqueness, destructive-edit and count gates pass. The real isolated Supabase returned HTTP 409/23505 when renaming Primavera to Otoño; the edit kept typed values and the stored row stayed present. Captured identical URLs and no click selectors (new routes have no matching controls on #642) at 390×844, DPR 2 and reduced motion. Both capture servers omitted the production service worker; stills do not verify animation or spring behavior.
- T13 — S20: `f688a2f` repository, 2 files/121 lines; `9d155c1` 0061 integrity, 4/208; `b342676` calendar administration module, 6/393; `724bd87` dashboard and rail, 4/335; `21944c3` guarded workspace and integration coverage, 5/379. `e134465` originally added browser regression coverage, 3/354. Native approvals for the published prefix: `review-6a589f25f9eb04dd`, `review-8f74dfa6de479ac4`, `review-5ae0ee374db0c59b`, `review-f58c8a43b5284024`. Independent activation checks: 2/2 scoped Chromium and 14/14 actor-route combinations, with no periods request for ineligible actors. Native `consent-declined-this-candidate` for `21944c3` created no lineage; no finding or size refusal preceded it. The prior three local tips were preserved under `archive/h9-pre-reslice-pr6`–`pr8`. New boundaries above #646: PR6 `4c0fb11` (4/147, production only), PR7 `5b9ca59` (2/328, period/rail specs), PR8 `15f9481` (2/258, edit/dashboard specs), PR9 this ODD record. Tree changes other than this record are identical to the preserved tip. No merge.

## Log

### L1

«Dos unidades encadenadas: (pr1) capa compartida de administración — `AdminTable`, `FormDialog`, `PageHeader`, `useResource`; (pr2) primera pantalla real de H9, `/education/periods`, construida solo con esa capa.»

«Base pr1: punta del stack H9 (#641, `feat/h9-pr6-enrollment-smoke`). pr2 sale de pr1.»

«Two decisions»: use `src/components/ui/` for `useResource`; enforce roles in the page, not via a new `RequireOrgAdmin`. No `OrganizationMembers.jsx`, database, RLS, RPC or dependency changes. Canvas and 21st references are design-only; use only existing Base UI and `cem.*`. Preserve rejected form inputs. Route uses `RequireAuth` and `RequireGuardianConsent`. Module gating from #633 is not present in the #641 base; track as follow-up rather than importing it.

### L2

See S10 for the verbatim table feedback. Design direction: page-owned text and status filters, real row action only, distinguish empty dataset from no matches. No write actions beyond create were authorized in this slice; do not display checkboxes or bulk menus with no applicable operation. Use an overflow menu when available row operations warrant it. Validate organization, eligibility and status for any future bulk mutation, and clear selections at organization changes; no speculative bulk API in PR1.

### L3

See S11 for the verbatim follow-up. Organization is the editing and filtering scope. Explain that branches inheriting the organization calendar use this same academic period; do not add a branch picker, duplicate branch rows or imply that explicit overrides are impossible. Match table-05's visual rhythm and toolbar/table/footer composition using Base UI and `cem.*`, not its CSS or dependencies.

### L4

User rejected the music shell for academic navigation and confirmed both calendar rules in the form. Dashboard `/education` and `/education/periods` share their own academic shell, with an explicit return to the music app and the existing authentication and guardian guards. Names are unique per organization even after closing (normalized case and whitespace). Date intervals are inclusive and organization-scoped; drafts may overlap, but activation or a date edit cannot produce overlap among active or closed periods. No commit, push, PR, or final approval inferred.

### L5

S15 supersedes L2's create-only UI boundary. Show one explicit row action (`Editar`) instead of an overflow menu; reserve overflow and bulk selection for more than one applicable operation. Reuse the validated form, show server conflicts without discarding the draft, and do not add delete or bulk edits.

### L6

S16 supersedes the visible Editar button in L5: use a three-dot actions menu with Editar as the only real action, plus keyboard/focus regression for Nuevo período. S17 references https://21st.dev/@dhxwhy/components/rail-panel-sidebar and https://21st.dev/@shadcnstore/components/app-1. Build interactive desktop alternatives, both with the app-1 homepage composition but CEM tokens. Do not install ApexCharts or implement a sidebar choice before the user selects; keep periods, desktop shell, and dedicated mobile navigation in separate phases. User retains final delivery approval.

### L7

User selected `design/h9-academic-sidebar-options/01-riel-contextual.html` via the canvas handoff. Implement with the app's Base UI and CEM design tokens after the periods interaction is verified. Do not implement the alternate labelled sidebar or change dedicated mobile navigation. No commits, push, or PR authorized by handoff.

### L8

«Aprobado: pasá la demo de Academia a implementación real en el repo, revisión nativa y entrega en Git. Sin merge.» «No se commitea la demo simulada ni su servidor.» «NO stagear ni tocar: `scripts/ui-catalog/*` borrados, `scripts/ui-catalog/**` modificados, `design/`, `.vercel/`, `docs/superpowers/`, `opencode.json`, `pi-session-*.html`, `package.json` (la baja de `ui:capture`), ni `features/education-*.feature` / `features/inventory-loans.feature` (pertenecen a #622). Antes de commitear, `git status` debe mostrar solo archivos de esta unidad.» «Labels: `F3`, `frontend`, `test`, `chain`; `schema` solo si aplica. Reviewer `davidjesus516`. Sin merge, sin push a `main`.»

### L9

«No reintentes `21944c3` completo, no uses `--no-verify`, no pidas `size:exception`.» «Revisión nativa por unidad antes de pushear cada rama. Si vuelve a denegar, pará y reportá la causa.»
