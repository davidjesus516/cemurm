# Engineering Review — Backlog Findings

> Fecha: 2026-09-15 · Estado: evaluados, pendientes de planificación
> Fuente: revisión de ingeniería del estado post-Hito 2 (monorepo SPA Vite/React + Supabase hosted, `pnpm`, sin CI).
> Regla de entrada: cada ítem se implementa solo cuando su hito/feature BDD lo requiere — YAGNI activo.

> **Status review 2026-09-30 (against `main` = `762a040`).** Every item below was re-verified
> against the tree before being touched. **Closed with evidence: #1, #3, #7, #8. Open, decision
> intact: #2, #4, #6. Premise now false, decision stands: #5. Not verifiable from the repo: #9.**
> Closed items keep their original text and gain a dated note — the reasoning is the record.
> Nothing was deleted, and no item was closed on a claim I could not check.

> **Status review 2026-12-04 (against `main` = `2317780`).** One premise below is false again and
> is corrected here rather than in the item text. **Item 8's numbering block is stale**: `main`
> carries **48 migration files numbered `0001`–`0051`** (`0022` a deliberate free gap; `0047` and
> `0048` absent because open PRs claim them), `0021_identity_account_lifecycle.sql` exists, and the
> next free number is **`0047`** — claimed by open PR #451, so free-on-`main` is not free for a new
> branch. Items #1–#7, #9–#13 stand as last reviewed; nothing was closed on a claim that could not be
> checked from the tree.

> **Status review 2026-10-12 (against `main` = `bcd7550`).** Re-verified after the PR-queue drain
> changed three of the premises below. **Item 11 is resolved** — the workflow no longer aborts
> before `test`/`build`, and `pnpm typecheck`, `check-test-integrity.sh` and `pnpm test:gherkin` are
> in CI. **Item 13 is resolved** — the visual gate reports `OK`, 12 rules, 0 failing. **Item 8's
> numbering was superseded by #344** (2026-10-10): plan-freeze and projection were renumbered
> `0021`→`0034` and `0022`→`0035`, so `main` carries 33 files numbered `0001`–`0035` with `0021`/`0022`
> free and **`0036`** as the next free number. **Item 5's CI-order quote is superseded** by the
> current workflow. Item 9's "no rule file documents this ruleset" is superseded — `58c45a6`
> (2026-10-11) recorded the split rulesets in this file. Item 14's 2026-10-02 note still holds
> (`node_modules` is at vite 6.4.3 / vitest 5.0.2, matching the lockfile). Original text kept;
> corrections are dated notes.

## 1. TypeScript migration (classes/interfaces at minimum)

> ✅ **PARTIALLY CLOSED 2026-09-30 — the prescribed first step shipped; the migration was correctly
> not attempted.** The decision was "NO ahora. Re-evaluar al cierre de Hito 3… Si se hace: JSDoc +
> `checkJs` primero (cero coste de build), luego tipos en `lib/` de dominio solamente." Hito 3 closed
> 2026-09-19, which fired the trigger, and that is exactly what shipped:
> `odd/tasks/ts-checkjs-baseline.md` (2026-09-23) established the JSDoc + per-file `// @ts-check`
> baseline, and `jsdoc-libs-baseline.md` + `jsdoc-libs-s09-s11-v2.md` grew it to **47 opted-in
> files**. `typescript@^7.0.2` and a `typecheck` script are in `package.json`.
>
> **The second half of the decision still stands and should not be quietly retired:** full TS is
> still rejected, and "no convertir pages/components/hooks a TS" is unchanged. Note that the
> original candidate list (`src/lib/{transpose,annotations,songs,setlists}.js`) no longer exists
> at those paths — the relocation moved all four. See `AGENTS.md` §"Type checking is per-file
> opt-in" for the live baseline and for why global `checkJs` stays off.

- **Evaluación**: el codebase es JS/JSX plano (131 módulos). Migrar a TS completo es un cambio de todo el árbol sin valor de usuario directo; el coste es alto justo antes de Hito 3 (colaboración). El mínimo viable pedido (classes/interfaces) solo tiene sentido en librerías de dominio: `src/lib/{transpose,annotations,songs,setlists}.js` son los candidatos naturales ya que concentran lógica pura con invariantes (tonalidades, anclas, versiones).
- **Decisión**: NO ahora. Re-evaluar al cierre de Hito 3 o si `docs/technical-spec.md` lo exige. Si se hace: JSDoc + `checkJs` primero (cero coste de build), luego tipos en `lib/` de dominio solamente.
- **No hacer**: convertir pages/components/hooks a TS sin necesidad; el contrato de repo es JSX.

## 2. Microservices split for 50+ concurrent users

- **Evaluación**: 50 usuarios concurrentes sobre Supabase hosted (Postgres + GoTrue + Realtime) no justifica microservicios — la PWA es client-heavy, casi todo el estado vive en el navegador e IndexedDB; la API es CRUD fino sobre RLS. Un split añadiría orquestación, operación y latencia sin concurrencia que lo demande.
- **Decisión**: NO. Mantener SPA + Supabase. Revisar solo si la medición muestra >~500 concurrentes reales o un hot path específico (p. ej. Realtime por setlist compartido en Hito 3 con cientos de suscriptores). En ese caso: subir recursos de Supabase / particionar Realtime, no microservicios.

## 3. Cloudflare R2 buckets implementation

> ✅ **CLOSED 2026-09-30 — the trigger fired in Hito 5 and the design shipped, via the Supabase
> Storage option this item already named.** The decision deferred R2 "al hito que introduzca
> binarios (Hito 4/5)" and specified "bucket privado + presigned URLs…, políticas RLS como
> delimitador de autorización, sin claves en el cliente (o Supabase Storage, más integrado)".
> PDF scan charts are those binaries (Hito 5 #76), and `0027_pdf_chart_storage.sql` implements
> precisely that shape: one **private** `charts` bucket, **owner-folder RLS** on `storage.objects`
> (first path segment must be `auth.uid()`), and reads only through
> `storage-object createSignedUrl` — the file states `public` may never be flipped. No keys in the
> client.
>
> **So the "Cloudflare R2" in this item's title is now historical.** Object storage exists and is
> Supabase's, not R2's. The R2 row that remains in `docs/technical-spec.md` §7 is part of that
> document's *deployment plan*, not a statement of state.

- **Evaluación**: R2 (u Object Storage equivalente) aplica cuando existan archivos de usuario grandes: PDF scans (`pdf-scan-charts`, Hito 5), exports (`export-and-sharing`, Hito 6), imports URL (Hito 4). Hoy no hay assets binarios fuera del bundle. La tabla `outbox` y la capa offline no tocan almacenamiento de objetos.
- **Decisión**: DIFERIR al hito que introduzca binarios (Hito 4/5). Diseño a preparar entonces: bucket privado + presigned URLs vía edge function (o Supabase Storage, más integrado), políticas RLS como delimitador de autorización, sin claves en el cliente.

## 4. API rate limiting

> 🔶 **STILL OPEN, and its trigger has now fired — 2026-09-30.** The decision deferred this to
> "Hito 4 (primera superficie no autenticada/consultable)". Hito 4 shipped (public library,
> profiles, contributions). **Nothing was built:** there is no application-level rate limiting
> anywhere in `src/` or `supabase/`, and the only limit in the stack is GoTrue's own
> `[auth.rate_limit]` block in `supabase/config.toml`, which is the "gateway" case this item's own
> evaluation describes. The decision text is left intact — it is still correct — but the
> deferral has expired, so this is now a live item rather than a scheduled one.
>
> One correction to the evaluation's framing: it assumed "toda la API es Supabase PostgREST". That
> is still true for data, but the *storage* surface added in Hito 5 is a second unauthenticated
> path (`createSignedUrl`), and the enrichment clients (MusicBrainz, LRCLIB) call third-party APIs
> whose limits the app does not own. Whether those change the scope is a judgement call, recorded
> here rather than made silently.

- **Evaluación**: hoy toda la API es Supabase PostgREST — el rate limiting lo pone el plan de Supabase (gateway). La superficie expuesta que merece límites propios es la futura API pública (Hito 4: biblioteca pública, perfiles) y cualquier endpoint sin auth. No existe backend propio donde instalar límites.
- **Decisión**: DIFERIR a Hito 4 (primera superficie no autenticada/consultable). Implementación esperada: gateway/edge level (Cloudflare o Supabase platform limits) + validación en edge functions si se añaden; nunca en el cliente.

## 5. GitHub secret-keys usage

> 🔶 **PREMISE NOW FALSE, DECISION STANDS — 2026-09-30.** The evaluation opens "hoy NO hay CI ni
> despliegue (no existe `.github/workflows` con jobs de build; el único workflow es el runner de
> lint-and-build de formato PR? — verificar)". **That uncertainty is resolved and the answer is
> the opposite: `.github/workflows/ci.yml` exists and runs on push to `main` and every PR** —
> `install --frozen-lockfile → lint → typecheck → check-test-integrity.sh → test → test:gherkin →
> build → check-visual-contract.sh` (the order quoted on 2026-09-30 predates `typecheck`,
> `check-test-integrity.sh`, `test:gherkin` and the gate's move to the end; re-verified 2026-10-12).
> So the item's
> trigger ("ACCIÓN PENDIENTE solo cuando exista CI/CD") has fired.
>
> The **rule** is unaffected and remains correct: never commit `service_role` or a deploy factor;
> rotate on leak; use GitHub Secrets for any deploy token. Those secrets are still not needed,
> because there is still no deploy pipeline — CI builds and tests, it does not ship.
>
> **Not verified:** whether any GitHub Secret is currently configured, and what the ruleset
> requires. Those live in repository settings, not in the tree, and reading them is outside what
> this review can establish from `main`. Recorded as unverified rather than assumed.

- **Evaluación**: hoy NO hay CI ni despliegue (no existe `.github/workflows` con jobs de build; el único workflow es el runner de lint-and-build de formato PR? — verificar). No se necesitan secrets de GitHub mientras no haya pipeline. Los secretos reales (Supabase URL/anon key) son públicos por diseño (PWA cliente); la service_role y claves de entorno viven en `.env.local` gitignored y `supabase/config.toml`.
- **Decisión**: ACCIÓN PENDIENTE solo cuando exista CI/CD (Hito 3+): usar GitHub Secrets para cualquier token de despliegue; GitGuardian ya corre y pasa (escaneo activo en PRs). Regla: jamás committed de service_role / factor de despliegue; rotar si se filtra.

## 6. Container/image builds

- **Evaluación**: la app es una SPA estática (Vite → `dist/`). Un container no aporta nada al despliegue actual (CDN/static hosting es lo apropiado). Contenedores solo tendrían sentido para un backend propio o edge functions autocontenidas (no existen hoy — todo es Supabase).
- **Decisión**: NO construir imágenes para la app. Si en Hito 5/6 aparece servicio auxiliar (import pipeline, worker), evaluar ahí: imagen liviana + registry + CI. Para el PWA: static hosting (Cloudflare Pages / Netlify / Supabase hosting) con build en CI.

## 7. La vista de grados no renderiza ningún numeral

> ✅ **CLOSED 2026-09-30 — fixed, and both mechanisms this item identified are gone.** This was
> written as a measured defect, not a hypothesis, and the measurement was right. Verified against
> `main` = `762a040`:
>
> 1. **The map/renderer key mismatch is gone.** The item diagnosed `buildDegreeMap` keying by the
>    concrete chord (`Dm`) while the renderer looked up the transposed one (`Em`). In degree-view
>    mode both sides now use the **same untransposed string**: `ChordProRenderer.jsx:33-41` looks up
>    `degreeMap[segment.chord]`, where `segment.chord` comes straight from `toSegments(line)`
>    reading the parsed chord (`:20`) — and in degree-view mode the rendered chord is *also*
>    `segment.chord`; the `applySubstitution(...)` branch only runs when `degreeView` is false.
>    Same key on both sides at any offset, including the demo account's `transpose_offset = 2`.
> 2. **The map is actually populated now.** `resolveDegree` (`degreeResolver.js:267`) is `async`
>    and calls `findScaleByName(ctx.scaleName)`, i.e. it consults the `scale_catalog` table
>    directly. The old synchronous map that "never got filled" is gone, and the item's
>    "así que los datos no son el bloqueo" reading was correct.
> 3. **The downstream `qualityForDegree` defect is fixed** — `0cf6907` (finding E, PR #218) —
>    and `resolveDegree:281` now prefers the chord's own spelling:
>    `explicit ? explicit.triad : qualityForDegree(...)`, which is the *"Musician override wins
>    over derived quality"* scenario.
> 4. **The prediction about `fix/degree-quality-derivation` (#217) is confirmed**: the fix was
>    correct but not observable in browser until the mechanism above was fixed. It now is.
>
> The verification trap this item recorded — the demo seed ships `transpose_offset = 2, capo = 1`,
> so anyone measuring must set the offset to 0 explicitly and restore it after — still applies to
> anything that re-measures this.

> Añadido 2026-09-28. **Defecto medido, no hipótesis**: leído en la app corriendo, no deducido.

- **Evaluación**: con la vista de grados activada el renderizador pinta el **acorde concreto** atenuado y **ningún numeral**, para todos los acordes, tanto a offset +2 como a offset 0. `resolveDegree('C major', 'G')` devuelve `null`, y `G` en Do mayor es grado 5 sin ambigüedad posible. La fila del catálogo está presente y correcta (`Major` = `{0,2,4,5,7,9,11}`, `integer[]`) y `authenticated` tiene SELECT sobre `scale_catalog`, **así que los datos no son el bloqueo**. La causa raíz **no está pineada** y no se adivina aquí.
- **Dos mecanismos, medidos por separado**:
  1. `buildDegreeMap` keyea el mapa por el acorde **concreto** (`Dm`) mientras el renderizador busca el **traspuesto** (`Em`). Con cualquier offset distinto de cero el lookup no puede pegar. Esto explica el fallo a offset no-cero y **no** el de offset cero.
  2. El fallo a offset cero es independiente y sigue sin explicar.
- **Consecuencia sobre `fix-degree-quality-derivation` (#217)**: `qualityForDegree` está aguas abajo de un mapa que nunca se puebla, así que **arreglarlo no cambia nada observable en la app**. El escenario *"Degree quality derives from the scale"* no puede pasar en la app corriendo diga lo que diga el fix. #217 es correcto y útil a nivel de módulo, pero **no es demostrable en browser** hasta que esto se arregle.
- **Decisión**: planificar. Cumple la regla de entrada del backlog — `features/music-theory.feature:65,72` lo requieren, así que no es YAGNI. Orden: primero el mecanismo (1), que es el barato y el que explica la mitad del fallo; después la causa del offset cero, que es la que hay que **investigar de verdad** porque no está identificada. Los fixtures de `test/music-theory-fixtures` (#226) dejan el caso listo para verificar sin inventar datos.
- **Trampa de verificación**: la cuenta demo del seed trae `transpose_offset = 2, capo = 1` en `user_preferences`, así que cualquiera que entre como `demo@cemurm.app` está siempre en offset no-cero. Eso es lo que ocultó el mecanismo (1) de las primeras lecturas. Cualquiera que mida esto tiene que ponerlo en 0 explícitamente y **restaurarlo después**.

## 8. Numeración de migrations: 0029 está reclamado dos veces

> ✅ **CLOSED 2026-09-30 — the collision happened, was resolved, and is now settled in the tree.**
> The item predicted the exact failure and asked to "renumerar una de las dos antes de que
> aterrice, y agregar el smoke que falta". Both happened:
>
> - `0029` went to the guardian family: `0029_fail_closed_minors.sql`, landing with
>   `0030_date_of_birth_step.sql` and `0031_guardian_consent_email.sql` in **#203**.
> - The feedback migration therefore moved `0020` → `0029` → **`0033_feedback.sql`** (#228).
> - **The missing smoke test was added**: `scripts/smoke/0033-feedback.sql` exists, so the
>   "única migration desde 0022 que no lo trae" gap is closed. `scripts/smoke/` now holds 13 files,
>   `0021`–`0033` (their filenames still carry the pre-renumber migration numbers).
> - `main` carries **33 files numbered `0001`–`0035`**; `0021`/`0022` are free (plan-freeze and
>   projection vacated them in #344 on 2026-10-10, renumbered to `0034`/`0035`), and the next free
>   number is **`0036`**. The "contiguous `0001`–`0033`, next free `0034`" reading above was correct
>   when written on 2026-09-30 and is superseded. The `0020`–`0022` window this repo spent a cycle
>   worrying about is closed.
>
> **Left unverified, and it still needs a real database to settle:** the note that
> `supabase_migrations.schema_migrations` is *empty* in the local DB while the schema reflects the
> chain. That claim was not re-checked here — it needs `supabase db reset` plus a catalogue query,
> and this review made no DB changes. It is not blocking, and it is not closed either.

> Añadido 2026-09-28. Encontrado al numerar `0032_overlay_access_token.sql`.

- **Evaluación**: `0029` está tomado por dos cambios **sin relación**: `0029_feedback.sql` en los cuatro branches de `m2-feedback` (`feat/m2-feedback-data{,-v2}`, `feat/m2-feedback-ui{,-v2}`) y `0029_fail_closed_minors.sql` en los branches de guardian (`origin/fix/fail-closed-minors`, `origin/feat/guardian-consent-db`, `origin/feat/guardian-email`). `0030` y `0031` también están ocupados. El AGENTS.md advierte de esta carrera y ya se materializó.
- **Por qué importa**: `supabase db reset` ejecuta los `.sql` **por orden de nombre**, así que dos archivos con el mismo prefijo de versión tienen un **orden relativo arbitrario**, y el ledger de migraciones se keyea por ese número. Si ambos aterrizan, uno puede no aplicarse o aplicarse en el orden que no le toca.
- **Defecto secundario en la misma área**: `0029_feedback.sql` (#190) llega **sin smoke test**, siendo la única migration desde 0022 que no lo trae. La convención se sostiene sin excepción desde ahí.
- **Decisión**: planificar. Renumerar una de las dos antes de que aterrice, y agregar el smoke que falta. No es urgente mientras ninguna de las dos haya aterrizado; es urgente en cuanto la primera lo haga.
- **Relacionado**: `supabase_migrations.schema_migrations` está **vacía** en la base local aunque el schema refleja las 27 migrations de `main` (verificado objeto por objeto, 0019→0028, sin drift). El CLI no puede responder qué está aplicado porque no hay ledger. No bloquea nada del flujo actual (`db reset` + smoke), pero cualquier herramienta que pregunte "qué falta" recibe una respuesta falsa. *(Las 27 migrations
y el rango `0019→0028` de esta línea eran el estado el 2026-09-28; hoy `main` tiene 33,
`0001`–`0035` con `0021`/`0022` libres. El resto de la observación — el ledger vacío — sigue **sin verificar**: necesita
`supabase db reset` y una consulta de catálogo, y esta revisión no tocó la base de datos.)*

## 9. El ruleset bloquea los pushes al upstream — requiere una cuenta con `admin`

> Añadido 2026-09-28. **Bloquea toda la cola de landing.** Los 23 PRs abiertos entran por fork
> mientras esto siga así. No es una molestia: es un commit que no se puede subir.

> **Actualizado 2026-10-11.** El ruleset `PR` (id `24085467`) **ya no existe**: se partió en
> `checks` (id `24904685`, **sin bypass** — exige `lint-and-build`, `GitGuardian Security Checks` y
> `CodeQL`, más CodeQL/code-quality e integridad de rama) y `review` (id `24904691`, **bypass del
> mantenedor en modo `pull_request`**, solo para la aprobación). El scope hoy es `~DEFAULT_BRANCH` en
> ambos rulesets, así que el diagnóstico de abajo —que describe `include: ["~ALL"]` y
> `bypass_actors: []`— es histórico.

- **Evaluación**: el ruleset se llama `PR`, id `24085467`, `target: branch`, `conditions.ref_name`
  `include: ["~ALL"]`, `enforcement: active`, `bypass_actors: []`. Exige
  **`GitGuardian Security Checks`** con **`do_not_enforce_on_create: false`**. Un commit recién
  pusheado **no tiene check todavía**, así que no puede satisfacer el requisito y el push se
  rechaza. Medido: un push a `feat/m2-feedback-data-v2` volvió
  `push declined due to repository rule violations`, y el permiso `push` de esa cuenta es `true` —
  sólo `admin` es `false`, así que **no es un problema de permisos**.
- **El escáner sí funciona.** `GitGuardian Security Checks` aparece `completed/success` en los
  commits de los PRs #185, #182 y #181, con el nombre exacto que el ruleset exige. O sea el requisito
  es satisfacible **en un pull request**. Lo que no es satisfacible es en un push.
- **El repositorio NO está congelado, y esto primero se afirmó mal**: se afirmó que
  nadie había pusheado desde que el ruleset existe, **muestreando** seis branches. Falso. Enumerando todos los
  refs hay commits **posteriores** al ruleset: `17:41 docs/minor-compliance-debt-plan`,
  `17:40 feat/guardian-consent-db`, `17:35 feat/jsdoc-libs-v2-base`, `17:27 docs/resend-guardian-consent`,
  `17:26 feat/jsdoc-libs-s11-core-misc`, `17:23 feat/guardian-email`. El mecanismo por el que esos
  pushes pasan y el mío no **no está determinado** y no se especula aquí: `bypass_actors` está
  vacío, lo que significaría que nadie lo saltea, incluidos owner y admins, y sin embargo esos seis
  commits aterrizaron.
- **Corrección a una receta dada antes**: `do_not_enforce_on_create: true` **no** desbloquea esto.
  Sólo deja de exigir el check en la *creación* de branch. Un commit nuevo no tiene check de ninguna
  de las dos formas, así que los pushes a branches existentes siguen rechazados. Para los pushes hay
  dos salidas y **ninguna** es el ajuste de un solo booleano.
- **Decisión — requiere una cuenta con `admin`**, y es la primera recomendación de prioridad de todo
  este backlog:
  1. **Mover el requisito de `target: branch` a `target: pull_request`** (recomendado). Los pushes
     vuelven a funcionar y **cada PR sigue pasando por el escáner**, que es lo que la regla quería
     conseguir. Es la opción que preserva la intención de seguridad.
  2. Quitar `required_status_checks` del ruleset de ramas. Más laxa: deja de exigir escaneo.
  - Antes de cualquiera de las dos, conviene reconciliar por qué los seis pushes de arriba pasaron:
    si la causa es que el owner tiene un bypass efectivo que la API no reporta, el arreglo correcto es
    **declararlo explícitamente** en `bypass_actors`, que es auditable, en vez de dejarlo implícito.
- **Nota de proceso**: la primera vez que se redactó este diagnóstico se generalizó desde una muestra
  de seis branches y se afirmó que el repo estaba congelado. Era falso, y la forma de evitarlo es la
  misma que en el resto del trabajo: **enumerar, no muestrear.**

> ⚪ **NOT RE-VERIFIED 2026-09-30 — this item's state lives outside the repository, so nothing in it
> was re-measured.** Rulesets, `bypass_actors`, branch protection and GitGuardian check
> configuration live in **repository settings**, not in `main`. No file in the working tree records
> them, so this review could neither confirm the blockage is still active nor confirm it was
> resolved. The readings quoted above — ruleset `PR` / id `24085467`, the declined push, the six
> post-ruleset commits — are the **2026-09-28 measurements, carried forward unchanged**.
>
> Two things *are* verifiable from the tree. `main` has moved to `762a040`, and **no rule file in
> the repo documented this ruleset** as of this review — that gap was closed on 2026-10-11 by
> `58c45a6`, which recorded the split into `checks` (id `24904685`, **no bypass**) and `review`
> (id `24904691`, maintainer bypass in `pull_request` mode) in this file, plus the section update
> immediately above. So the "first priority recommendation of this whole backlog"
> framing below is inherited text, not a current ranking — confirm it in repository settings before
> acting on it. And resolving it needs a session with `admin`: it is not a documentation task and
> was not attempted here.

---

## 10. El `include` de `tsconfig.json` no puede alcanzar ningún `.jsx`

> Añadido 2026-10-01. Encontrado al portar la cadena de moderación (#274/#275). **La línea base de tipos cubre cero UI.**

- **Evaluación**: `"include": ["src/domain", "src/data", "src/integrations", "src/lib", "src/offline"]`. `src/features` **no está**. Los 54 ficheros `.jsx` de `src/` no entran nunca en el programa de TypeScript, así que un `// @ts-check` sobre cualquiera de ellos es **inerte** y `tsc` sale con `0` igualmente.
- **Cómo se probó, no se presupuso**: se añadió `const __probe = notDefinedAnywhere` a un `.jsx` con pragma y se corrió `npx tsc --noEmit` → `exit 0`, `0` errores. El pragma no está activo. Retirada la sonda, `0/0` otra vez. La primera afirmación de esta sesión fue la contraria ("el pragma ESTÁ ACTIVO") y la sonda la refutó; por eso el hallazgo existe.
- **Por qué importa**: `AGENTS.md` afirma que el pragma por fichero "es el mecanismo entero" para ampliar la baseline. Es cierto para `.js` bajo los cinco directorios incluidos y **falso para los 54 JSX**. Un fichero nuevo de UI puede llevar pragma, salir verde, y no estar comprobado nunca.
- **Defecto de verificación en la misma área**: `npx tsc --noEmit --listFiles | grep -c '/src/'` **no** prueba que un fichero concreto se esté comprobando. `--listFiles` lista el *programa*; añadir un pragma a un fichero ya incluido deja el conteo idéntico (siguió en 60). El conteo prueba que el programa está vivo, nada más. La única prueba real es una **sonda**: inyectar un error deliberado, confirmar que `tsc` lo reporta, retirarlo.
- **Decisión — requiere una decisión explícita, ninguna de las dos es automática**: (a) **aceptar y documentar** que la baseline es solo de dominio/datos/infra y que la UI no tiene tipos, corrigiendo el texto de `AGENTS.md` para que deje de prometer lo que no hace; o (b) **cambiar el `include` deliberadamente**, con recuento medido de errores préalable. La opción (b) no es "poner `checkJs: true`": `AGENTS.md` lo prohíbe por razones medidas, y esas razones hay que **re-argumentar con los números actuales**, no anular. Empezar por (a) cuesta una línea y elimina la mentira; (b) es trabajo de verdad.
- **No hacer**: añadir pragmas a `.jsx` creyendo que funcionan. Es el peor de los tres estados: parece cobertura y no la hay.

## 11. El CI de `main` está rojo *y* ciego desde `6ee10f0`

> Añadido 2026-10-01. Encontrado al drenar la cola. **El rojo se ve; la ceguera es lo que no se ve.**

> ✅ **RESOLVED 2026-10-12.** Both halves are fixed on `main` = `bcd7550`. `ci.yml` now runs
> `install → lint → typecheck → check-test-integrity.sh → test → test:gherkin → build →
> check-visual-contract.sh`: `pnpm typecheck` is present, and the visual gate moved to the **end**,
> so it can no longer abort before `test` and `build`. The gate itself is green
> (`visual contract: OK`, 12 rules, 0 failing). The local-gates-are-the-record caveat below no
> longer describes `main`.

- **Evaluación**: desde el merge de #199 (`6ee10f0`), el workflow aborta en `bash scripts/check-visual-contract.sh`. Al abortar, `pnpm test` y `pnpm build` quedan `skipped` y **no se ejecutan**. Los errores que CI no puede mostrar son exactamente los que el gate aborta antes de descubrir.
- **Defecto independiente y mayor**: **`pnpm typecheck` no está en CI en absoluto**. `ci.yml` corre install → lint → gate visual → test → build. Los errores de tipo viajan detrás de un check verde, y el finding #10 demuestra que además verde de `tsc` local tiene su propia trampilla.
- **Por qué importa**: mientras tanto, los gates locales son **la verificación de registro**, no una comodidad. Eso es legítimo pero hay que decirlo: un PR puede estar verde en local y ciego en CI, y con el gate visual abortando, el ciego es el estado normal, no la excepción.
- **Decisión**: (a) añadir `pnpm typecheck` al workflow — es una línea y cierra el agujero más grave; (b) decidir si el gate visual debe seguir abortando el pipeline antes de test y build, o solo reportar. Que un ratchet de deuda conocida rompa el CI entero oculta todos los demás fallos, que es el efecto observado desde hace varios merges.

## 12. La cláusula 6 de `AGENTS.md` ("pedir revisor siempre") es inalcanzable

> Añadido 2026-10-01. **Estructuralmente imposible, no un descuido de ejecución.**

> **Actualizado 2026-10-11.** La mitad bloqueante quedó resuelta: el ruleset `review` (id
> `24904691`) da al mantenedor un bypass en modo `pull_request`, así que **un PR propio ya se puede
> mergear sin aprobación** (sigue forzado a pasar por un PR). Lo que sigue siendo cierto es el no-op
> de `--add-reviewer` sobre el propio PR: la cláusula 6 de `AGENTS.md` todavía describe ese
> mecanismo, y la notificación fuera de banda (mención en el PR) sigue siendo el disparador real.

> **Re-medido 2026-11-10, del lado simétrico (#449, #450).** `gh pr edit 449 --add-reviewer
> davidjesus516` y lo mismo sobre #450: `exit 0`, imprime la URL del PR, y **`reviewRequests: []`**.
> Esta vez no es el PR propio del mantenedor sino el mío sobre PRs **suyos**: es el mismo no-op
> porque el pedido apunta al autor. Y el par de colaboradores que existe —`davidjesus516` admin,
> `Antony-Figueroa` write— deja una regla que la cláusula 6 no dice: **la aprobación solo puede venir
> del que no pusheó.** #451–#453 (autor `Antony-Figueroa`) las aprueba el mantenedor; #449/#450
> (autor `davidjesus516`) las aprueba `Antony-Figueroa`. Los dos llevaban **10/10 checks en verde**
> y cero notificaciones, que es exactamente el estado que la cláusula 6 dice evitar. **Corregido el
> 2026-11-10 (PR #454)**: es texto, no plataforma. La cláusula ya no nombra un handle fijo sino al
> **colaborador que no pusheó**, y exige verificar que el pedido aterrizó (`reviewRequests` no vacío)
> porque `gh` sale `0` igual.

- **Evaluación**: `gh pr edit <n> --add-reviewer davidjesus516` sobre un PR **autorizado por** davidjesus516 sale `0`, imprime la URL, y **no crea nada**. Medido: #273 (propio) → `reviewRequests: []`; #194 (autor `Antony-F Figueroa`) → `reviewRequests: ["davidjesus516"]`, y ese sí notifica.
- **Por qué importa**: combinado con `require_last_push_approval: true` del ruleset activo, un PR propio **no tiene ninguna vía de aprobación dentro de la plataforma** — solo `--admin`. La cláusula 6 dice "notifica, no esperes en silencio", y su mecanismo **reporta éxito sin accomplishir nada**. Es peor que no tenerla: genera la sensación de que se ha notificado.
- **Decisión — requiere al mantenedor**: (a) **corregir la cláusula** para que describa el mecanismo real (un PR propio no se auto-revisa; hay que pedir revisión fuera de banda o aceptar `--admin` con la aprobación verbal como registro), o (b) **establecer otro canal de notificación** (comment en el PR mencionando a quien debe mirar, que sí es un disparador real). Lo que no es admisible es dejarla como está: es una directiva que no se puede cumplir.

## 13. Deuda del gate visual: tres ratchets fallando en `main`

> Añadido 2026-10-01. Medido en `main` @ `84a48f2`. **No es deuda de un PR: es deuda acumulada.**

> ✅ **RESOLVED 2026-10-12.** The gate exits `0` on `main` = `bcd7550`: 12 rules, 0 failing.
> Re-measured the three rules named below — `01b` **4** occurrences (ceiling 5), `02` **240**
> (ceiling 240), `06` **0** — i.e. all within their ceilings, and the ceilings came down with the
> debt. The numbers in the 2026-10-01 measurement below are historical.

- **Evaluación**: `scripts/check-visual-contract.sh` falla en tres reglas sobre `main`: `01b` (utilities de la paleta Tailwind por defecto) 92 ocurrencias contra techo 82, **+10**; `02` (los cuatro acentos muertos: `coral`, `emerald`, `rose`, `sky`) 274 contra 252, **+22**; `06` (`text-cem-secondary` sobre relleno elevado) 1 ocurrencia.
- **Por qué importa**: son **ratchets**, no umbrales. Subir el techo los convertiría en decorativos: la función de un ratchet es la de no dejar crecer la deuda, y mover el techo es exactamente no dejarla crecer. Además, con el CI abortando aquí (finding #11), esta deuda **es** la razón del rojo permanente, así que arreglar esto y el CI son el mismo problema en dos caras.
- **Decisión — plan, no arreglo puntual**: reducir en pasos medidos y bajando los techos **a medida que baje el número**, nunca antes. El orden natural es `02` (los acentos muertos no tienen sustituto — la paleta es monocromo + un ámbar, así que un tono no puede codificar tres estados; el significado lo lleva la etiqueta), luego `01b`, luego `06`. Los tres tienen ya el remedio escrito en los comentarios del propio script.
- **No hacer**: migrar esta deuda dentro de un PR de reparación de merges. Cada PR de código solo debe **no empeorarla**, y la cadena #274/#275 se verificó exactamente con ese criterio: mismas cifras que `main`.

## 14. El `node_modules` del checkout principal está desfasado respecto al lockfile

> Añadido 2026-10-01. No es un defecto de código: es un entorno que miente.
>
> ⚠️ **Actualizado 2026-10-02 — la premisa ya no se cumple en este checkout.** Re-medido:
> `node_modules` tiene **vite 6.4.3 / vitest 5.0.2**, ya sincronizado con el lockfile. La
> sincronización ocurrió durante la verificación de la ronda 2 de
> `odd/tasks/docs-sync-current-state.md`: los enlaces de `node_modules` se actualizaron a las
> 22:00, un segundo antes de arrancar `pnpm test`, y el writer **no** ejecutó `pnpm install` —
> lo más probable es la verificación de dependencias que pnpm hace antes de correr un script, o
> un actor concurrente; no se pudo distinguir. Los gates de esa ronda corren ya contra las
> versiones nuevas, así que el "entorno que miente" queda cerrado para este checkout y la
> decisión de instalar aquí queda sin objeto. Confirmar el estado sigue siendo decisión del
> mantenedor; el resto del ítem se conserva tal como se midió el 2026-10-01.

- **Evaluación**: el `node_modules` del checkout principal tiene **vite 5.4.21 / vitest 3.2.7**, mientras el lockfile de `main` después de #236 exige vite `^6.4.3` / vitest `^5.0.2`.
- **Por qué importa**: es exactamente la trampa que `AGENTS.md` documenta tras #236, instalada en el directorio de trabajo. Cualquier gate corrido ahí da verde **probando las versiones viejas** — y un bump de major puede cambiar el bundle sin que ninguna puerta lo note.
- **Decisión**: `pnpm install --frozen-lockfile` en el checkout principal. No se hizo sin el visto bueno del mantenedor porque muta su entorno de trabajo. Mentre tanto, **cualquier verificación de dependencias va contra un worktree con su propio `node_modules`**, nunca con symlink al del repo.

## 15. Registro de dependencias — la lista de midu.dev, evaluada

> Añadido 2026-10-20 tras una auditoría contra `main` = `0b311e9`, la rama de #383 y
> `pnpm-lock.yaml`. No es un defecto: es el registro de qué se evaluó, qué se adoptó y **qué
> condición dispara** cada adopción pendiente. Existe para que la próxima sesión no repita la
> investigación ni instale una librería que ya está decidida en contra.

**Regla que gobierna este registro:** una librería entra cuando tiene un consumidor concreto en un
hito o en un `.feature`, no porque aparezca en una lista. La entry rule sigue vigente.

### Ya instaladas

| Librería | Dónde | Estado |
|---|---|---|
| `zod ^4.6.7` | #387 (abierto) | **Adoptada 2026-10-20** — valida los cinco payloads de provider que antes se casteaban. Costo medido: **+24.5 kB gzip** en el chunk compartido `spotify` (2,558 → 27,663 B), porque `isOnline` vive ahí. |
| `@tanstack/react-table ^8.21.3` | sólo en #383 | Pendiente de merge. Es la elección para el panel de administración (Hito 7). |
| `recharts ^3.10.1` | sólo en #383 | Reemplaza a Chart.js. No agregar una segunda librería de gráficos. |
| `date-fns ^4.4.0` | sólo en #383 | Ver Temporal, abajo. |
| `motion ^14.1.0` | `main`, landing + design | Code-split al chunk del landing. No entra a la app autenticada (ADR-008). |
| `@fontsource/inter ^5.3.0` | `main`, `package.json` | **Dependencia muerta**: nada la importa. El woff2 vive en `public/fonts/`. Candidata a borrar. |
| `gsap ^3.15.0` | `main`, `cardNav.jsx` | **Viola ADR-008**: `router → AppLayout → CardNav` es estático, así que GSAP está en el chunk de entrada autenticado. |

**ADR-008 está desactualizado en las dos afirmaciones que hace:** dice que el bundle autenticado
lleva "0 bytes de animation library" y que `package.json` "no lleva ninguna". Contra `main` lleva
`gsap`, `motion` y `ogl`, y GSAP entra por una cadena de imports estáticos. `motion` sí está
correctamente separada al chunk del landing; `gsap` no. Alinearlo o sacar GSAP del shell sigue
siendo una decisión abierta.

### Diferidas, con su disparador

| Librería | Disparador | Condición |
|---|---|---|
| **TanStack Table** | merge de #383 | Nada que implementar: ya está. |
| **Motion** en la app | una superficie que pida coreografía, no micro-transición | El camino es **reemplazar GSAP en `cardNav.jsx`** y reescribir ADR-008 — no sumar una segunda librería de animación. |
| **Zustand** | estado de UI que desborde el contexto (selección múltiple, filtros del panel) | Requiere reescribir ADR-003 acotándolo a **estado de UI**, excluyendo datos de servidor y la cola offline. |
| **Pragmatic drag and drop** | un `.feature` que describa el gesto, teclado incluido | El reordenamiento ya funciona: `moveSongInSetlist(from, to)` → RPC con swap de posiciones y op offline. La librería mejora el gesto, no la parte difícil. |
| **Temporal** | aritmética de zonas horarias real (eventos que crucen organizaciones) | **No puede convivir con `date-fns`**: reemplaza, no acompaña. Mismo criterio que Chart.js contra recharts. Polyfill completo: 45.2 kB gzip. |

### Rechazadas

- **Chart.js** (68.4 kB gzip) — duplica `recharts`, que ya está en #383.
- **Better Auth** — colisión con GoTrue: RLS se apoya en `auth.uid()`, las migraciones referencian
  `auth.users(id)`, la Edge Function valida claims del JWT. Sería un segundo origen de identidad.

### Tamaños medidos (bundlephobia, versión actual)

`@js-temporal/polyfill` 45.2 kB · `chart.js` 68.4 kB · `zod` 88.9 kB (tree-shakeable; el real
medido en este repo fue +24.5 kB) · `@tanstack/react-table` 31.6 kB · `motion` 55.9 kB ·
`zustand` 489 B · `@atlaskit/pragmatic-drag-and-drop` 174 B (core; los adapters suman).

Los dos últimos pesan prácticamente nada: **las objeciones contra ellos son arquitectónicas, no de
tamaño.** No confundir una con la otra al releer este registro.

## 16. Dependencias: 6 majors, 20 minors, 7 patches — y los majors no son "actualizar"

> Añadido 2026-11-10. Medido con `pnpm outdated` sobre `main` = `01e0235`. **No es deuda de un PR:
> es un inventario, y su respuesta por defecto es "no tocar".**

- **Evaluación**: 33 paquetes con versión más nueva. **7 patch** (`vite` 8.3.5→8.3.7,
  `tailwindcss` y `@tailwindcss/vite` 4.3.3→4.3.5, `@iconify/react` 6.0.2→6.0.4, `dotenv`
  18.0.7→18.0.10, `gsap` 3.15.0→3.15.1, `react-router-dom` 7.18.3→7.18.5). **20 minor**, con
  `vitest` 5.0.5→5.1.0 junto a `vite` (la regla de `AGENTS.md` mueve los dos en el mismo cambio),
  `@playwright/test` y `playwright` 1.64.0→1.65.0, `@supabase/supabase-js` 2.116.0→2.119.0, los
  **nueve** `@tiptap/*` 3.32.0→3.33.0, `motion` 14.1.0→14.11.1, `lucide-react` 1.59.0→1.70.0,
  `react-resizable-panels` 4.14.6→4.21.0, `react-dropzone` 20.1.4→20.2.0, `@hugeicons/core-free-icons`
  4.3.5→4.4.0 y `@typescript-eslint/{eslint-plugin,parser}` 8.71.2→8.72.1. **6 major**:
  `typescript` 6.0.3→7.0.2, `eslint` 8.57.1→10.14.0, `eslint-plugin-react-hooks` 4.6.2→7.1.1,
  `@tanstack/react-table` 8.21.3→9.3.1, `@vitejs/plugin-react` 5.2.0→6.3.0 y `supabase` CLI
  2.120.0→3.1.0.
- **Los dos majors que parecen rutina y no lo son.** `typescript` 7.0.2 es una **trampa
  documentada**: `AGENTS.md` §Type checking registra que se bajó a 6.0.3 *desde* 7.0.2 porque
  typescript-eslint no lo soporta, así que subirlo rompe `lint`, no `tsc`. Y `eslint` 8→10 más
  `eslint-plugin-react-hooks` 4→7 es una migración a flat config sobre un `include` que ya alcanza
  172 archivos del template — un proyecto, no un bump.
- **Por qué importa**: la regla de entrada de este archivo (*un ítem se implementa solo cuando su
  hito/feature BDD lo requiere, YAGNI activo*) aplica acá sin excepción. **Ninguna feature BDD ni
  hito pide ninguna de estas versiones.** Un PR de 27-33 paquetes sin requisito detrás es diff
  grande, riesgo de bundle y cero valor demostrable — el tipo exacto de trabajo que la regla existe
  para evitar. Los patches son otra cosa: son higiene y se defienden solos.
- **Si se hace un patch-only** (7 paquetes, la única versión defendible sin disparador): verificar
  como manda `AGENTS.md` — instalar el lockfile en un worktree con su **propio** `node_modules`
  (un worktree symlinkeado corre las versiones viejas y todas las puertas pasan mintiendo) y
  comparar el bundle construido antes/después. Los minor necesitan un disparador nombrado; los
  majors, un proyecto cada uno.

## 17. Cumplimiento: privacidad, cookies, consentimiento y términos de uso

> **Anotado 2026-11-29 — no planificado.** No es un defecto medido: es el conjunto de
> superficies legales y de privacidad que la app todavía no tiene. Se registra aquí para no
> redescubrirlo en el lanzamiento público; sigue sujeto a la regla de entrada del encabezado
> (YAGNI), salvo que el lanzamiento o una obligación legal lo conviertan en requisito.

**Issues de seguimiento:** #568 (documentos y enlaces), #569 (registro de aceptación),
#570 (exportar/borrar desde ajustes), #571 (inventario de almacenamiento y consentimiento),
#572 (retención, encargados y brechas). #569 y #571 dependen de #568 para tener texto que
aceptar y una página donde publicar el aviso.

**Estado verificado en el árbol:**

- No existen `/privacy` ni `/terms` ni ningún enlace legal en auth, shell o footer
  (`src/app/router.jsx`, `src/app/AppLayout.jsx`).
- El alta ya recoge identidad y edad, y el consentimiento de tutor para menores vive en el
  servidor (`0017`/`0031`, `public.my_age_status`); no es una casilla de cliente.
- Exportación y borrado de cuenta existen **solo en servidor** (`0042_account_export.sql`,
  `0043_account_erasure.sql`); `AccountSettings` es de solo lectura, así que el usuario no
  tiene dónde ejercer esos derechos.
- No hay cookies propias ni analítica de terceros (ningún SDK de analytics en `package.json`
  ni en `src`). El estado vive en `localStorage` — sesión de Supabase, preferencias, estado de
  conexión de integraciones (`src/data/repositories/auth.js`, `enrichments.js`) —, que la UE
  trata como almacenamiento del dispositivo cuando no es estrictamente necesario.
- Terceros que reciben datos: Supabase (auth, base, storage), el proveedor de email de
  invitaciones y consentimiento, y las APIs de metadatos (Spotify/MusicBrainz/Lrclib), que
  reciben búsquedas y no identidad.
- `docs/copyright-policy.md` §9–§10 ya pedía una política de privacidad GDPR/CCPA y revisión
  legal; sigue sin dueño ni fecha.

**Qué falta, por bloques:**

1. **Documentos y aceptación.** Política de privacidad, términos de uso, política de cookies y
   aviso de menores; versionados y fechados; enlazados en auth, footer y ajustes; aceptación de
   los términos registrada con versión y timestamp, no solo un enlace.
2. **Cookies y almacenamiento.** Inventario real de lo que se guarda (sesión, preferencias,
   caché offline), categoría necesaria/no necesaria y su gestión. Sin analítica, la conclusión
   puede ser "solo necesarias + aviso", sin banner; el banner se justifica cuando exista algo
   no necesario.
3. **Consentimiento de datos.** Base legal por tratamiento, consentimiento explícito para
   marketing/analítica y su retirada; registro del consentimiento del usuario (el del tutor ya
   existe), no una casilla que se pierde.
4. **Derechos del usuario.** Exportar y borrar desde la UI (los RPC existen), rectificación,
   portabilidad y oposición; estado y plazo visibles.
5. **Retención y encargados.** Retención por tabla (auditoría, notificaciones, feedback,
   exportaciones), lista de encargados/subencargados, transferencias y DPA.
6. **Seguridad y brechas.** RLS ya es la puerta; faltan la declaración de cifrado en reposo, la
   gestión de secretos y el procedimiento de notificación de brechas.

**Decisiones que hay que tomar antes de implementar:**

- **Mercado objetivo** (España/UE, LATAM, EE. UU.): decide GDPR/CCPA y el alcance del banner.
  Recomendación: GDPR como base, banner solo si hay tratamiento no necesario.
- **Analítica de producto**: hoy no hay. Si se añade, entra con consentimiento y con el bloque 2;
  si no, no hace falta banner.
- **Aceptación de términos**: explícita en el alta (versión + timestamp) frente a solo enlace.
  Recomendación: explícita y versionada.
- **Menores**: el consentimiento de tutor existe; falta la política específica y el flujo de
  retirada.
- **Quién redacta y revisa**: legal externo; el repo aloja, versiona y enlaza.

**Slices candidatos (cuando el lanzamiento lo exija):**

- S1: documentos + rutas + enlaces + versión (sin banner).
- S2: registro de aceptación (tabla/RPC + superficie en ajustes).
- S3: exportar/borrar cuenta desde `AccountSettings` sobre los RPC existentes.
- S4: consentimiento y gestión de cookies, solo si aparece tratamiento no necesario.
- S5: retención programada y procedimiento de brechas.

**Archivos de referencia:** `src/app/router.jsx`, `src/app/AppLayout.jsx`,
`src/features/settings/pages/AccountSettings.jsx`, `supabase/migrations/0042_account_export.sql`,
`supabase/migrations/0043_account_erasure.sql`, `docs/copyright-policy.md` §9–§10.

## Estado de entrada

Este backlog se creó a partir de hallazgos de revisión de ingeniería post-Hito 2 (2026-09-15, tras merge de PR #88–#99). Ningún ítem bloquea el desarrollo actual; todos son candidatos a planificarse en su hito correspondiente según `docs/mvp-scope.md`. Prioridad sugerida: #5 (solo si entra CI), #4 (Hito 4), #3 (Hito 4/5), #1 (post-Hito 3), #2 y #6 (no hacer — re-evaluar con datos).

**Los ítems 7 y 8 son de otra clase**: no son decisiones estratégicas sino **defectos medidos** el
2026-09-28, agregados durante la serie de hallazgos de music-theory y la verificación en browser que
los acompaña. Ambos cumplen la regla de entrada igual que los demás (el Gherkin los requiere), y su
prioridad real es más alta que la de los ítems de Hito 4: **#7 hace que un escenario BDD especificado
no pueda pasar en la app, y #8 puede romper un `supabase db reset`.** #7 tiene fixtures listos para
verificar sin inventar datos en `test/music-theory-fixtures` (#226).

> ⚠️ **This section is superseded 2026-09-30 (against `main` = `762a040`).** Kept verbatim as the
> record of what the backlog looked like when it was written; both paragraphs below now describe a
> state that no longer exists.
>
> **The suggested priority is void.** Of the six items it ranked, **four are now closed** (#1
> partially, #3, #7, #8 — each closed with dated evidence above) and **two had their triggers fire
> without being built** (#5's trigger was CI, which exists; #4's trigger was Hito 4, which shipped).
> #2 and #6 remain "no hacer — re-evaluar con datos", which is still correct and is the only part of
> the list that survives unchanged. #9 is not verifiable from the repo — see its note above.
>
> **The "items 7 and 8 are of another class" paragraph is now history, not a warning.** Both were
> measured defects and both were real; both are **fixed and merged**, which is the highest-priority
> outcome this section ever asked for. #7's stated consequence — a specified BDD scenario
> (`features/music-theory.feature:65,72`) that could not pass in the app — no longer holds. #8's
> stated consequence — that it could break a `supabase db reset` — was averted by the renumbering to
> `0033_feedback.sql`; `main` is contiguous `0001`–`0033`. Neither `#226`'s fixtures nor
> `test/music-theory-fixtures` is what resolved them; the fixes landed through other units.
>
> **What actually needs a decision now, in this backlog:** #2 and #6 remain closed-by-default
> decisions awaiting data, #4 is an expired deferral with nothing built against it, and #9 needs an
> `admin` session outside the repo. None of them is a documentation task, and none is being
> scheduled from here. The sequencing authority for what comes next is `docs/master-plan.md` §6, not
> this file.

**Los ítems 10 a 14 son también defectos medidos**, agregados el 2026-10-01 al drenar la cola de
merges, y se leen como un bloque porque comparten una misma raíz: **una puerta que dice pasar sin
comprobar lo que dice comprobar.** #10 es la más grave de todas — la línea base de tipos cubre
cero UI y el pragma que `AGENTS.md` presenta como el mecanismo no funciona en 54 ficheros, con
`exit 0`. #11 es la segunda: el CI está rojo *y* ciego, `pnpm typecheck` no está en él, y el rojo lo
causa #13. #12 es una directiva de `AGENTS.md` estructuralmente inalcanzable. #14 no es un defecto de
código sino un entorno que miente.

Orden sugerido, por lo que desbloquea y no por severidad: **#11(a)** (una línea, añade
`pnpm typecheck`), **#14** (desbloquea la verificación local honesta), **#10(a)** (corregir el texto de
`AGENTS.md` para que deje de prometer cobertura de UI — una línea, y elimina la mentira), **#13**
(el rojo permanente del CI), y después **#12** y la decisión de fondo de **#10(b)**, que son las dos
que necesitan una decisión de producto y no solo una corrección.

El registro de ejecución completo —incluidos los errores de proceso que costaron tiempo, para que no se repitan— está en `odd/tasks/merge-queue-drain-and-findings.md`.
