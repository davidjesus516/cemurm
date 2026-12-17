# CEMURM — Hoja de ruta de la expansión (H7 en adelante)

**Estado:** planificación. Reemplaza la secuencia F0–F8, archivada en `docs/archive/`. No autoriza
implementación por sí mismo: cada hito se abre con su propio registro en `odd/tasks/`.
**Fecha:** 2026-12-02. **Decisión de origen:** ADR-013.

---

## 0. La regla que ordena todo

El núcleo musical es el producto. La gestión académica es un módulo complementario, opcional y
activado por organización. Ningún flujo musical puede exigir un registro académico, y ningún hito de
esta hoja puede reestructurar H1–H6 para acomodarse.

Cuatro invariantes, verificables, no aspiracionales:

1. Una organización sin módulo académico usa todo el núcleo musical sin degradación.
2. Desactivar el módulo bloquea operaciones nuevas; no borra historia.
3. Los permisos efectivos son los del contexto activo, no la unión de todos los contextos.
4. Toda integración entre dominios es explícita, opcional y documentada.

---

## 1. Qué reemplaza este documento y qué no

**Reemplaza** la secuencia de fases F0–F8 y su vocabulario. Ese plan está en
`docs/archive/roadmap-ampliacion-F0-F8.md` y su modelo de datos en
`docs/archive/database-schema-ampliacion-F0-F8.md`.

**No reemplaza** ADR-012. La decisión de construir lo académico de forma nativa dentro de CEMURM
—misma base, misma identidad, misma cola offline— sigue en pie. Lo que cambia es cómo se secuencia y
qué se agrega.

**No reemplaza** las decisiones técnicas T3, T4, T5, B1, B6, T8 y D7. Siguen vigentes y están
resumidas en `docs/archive/README.md`; se citan acá donde aplican.

**F1 no es una fase pendiente.** Es código entregado y en `main`. Cualquier hito que lo ignore va a
reconstruir lo que ya existe.

---

## 2. Estado real verificado (2026-12-02)

Verificado contra el árbol, no contra la documentación anterior.

| Elemento | Evidencia | Estado |
|---|---|---|
| Migraciones | `supabase/migrations/` — 48 archivos, `0001`–`0051` con huecos | Aplicadas localmente |
| Políticas RLS | 190 `create policy` en el árbol | En vigor |
| Organizaciones y sedes | `0001_init.sql` → `organizations`, `branches` | Existen |
| Membresía | `0001_init.sql` → `org_memberships(user_id, org_id, branch_id, role, status)` | Existe |
| Roles | `0001_init.sql` → `org_memberships.role` es `text NOT NULL` (línea 32; el enum `role` de la línea 60 es otro tipo, el de eventos) y `user_roles(role text)` para roles de sistema | Existe |
| Escritores de membresía | `0021_identity_account_lifecycle.sql` → `add_org_member`, `change_member_role`, `remove_org_member`, `admin_audit_log` | **Entregado** |
| UI de membresía | `src/features/orgs/pages/OrganizationMembers.jsx`, `src/data/repositories/orgMembers.js` | **Entregado** |
| Catálogo de permisos | No existe tabla; la autorización son arrays hardcodeados en las policies (`session_role_in`: 13 usos; `session_org_ids`: 19 usos) | **Ausente** |
| Activación de módulos | No existe `organization_modules` ni equivalente | **Ausente** |
| Código académico | No existe `src/domain/education`; cero referencias a `education` en `src/`; ninguna migración académica | **Ausente** |
| BDD académico | 4 features `education-*`, 67 escenarios | Especificado, sin implementar |
| Eventos | `0001_init.sql` → `events`, `event_participants`, `event_setlists` | Existen |
| Gates de CI | `pnpm test && typecheck && lint && build`, `deno check`, `test:gherkin`, visual contract, integridad de tests | En vigor |

Dos consecuencias directas de esa tabla:

- **El módulo académico tiene cero código.** Su diseño se puede corregir ahora sin migrar datos, sin
  rollback y sin tocar producción. Es la ventana más barata que va a existir.
- **El modelo de autorización es el cuello de botella.** Hay 190 policies y ninguna consulta un
  catálogo de permisos. Cualquier requisito de permisos granulares es un cambio transversal, no
  aditivo.

---

## 3. Los dos deltas que el plan archivado no cubría

Estos dos no son fases: son **requisitos previos**. Si no se resuelven antes del hito que los
necesita, ese hito se construye dos veces.

### 3.1 Permisos granulares, roles personalizados y contexto activo (RF-07, RF-08, RF-10)

**El problema.** Hoy "rol → capacidad" está cableado en las policies. Ejemplo real del árbol:
`private.session_role_in(auth.uid(), org_id, array['org_owner','org_admin'])`. Eso hace imposible
crear un rol personalizado por organización, o un permiso por operación, sin editar SQL.

**El riesgo.** RF-14 pide no romper H1–H6. Reescribir 190 policies de golpe para introducir permisos
es exactamente cómo se rompe H1–H6.

**La estrategia.** Capa aditiva con equivalencia probada, en este orden:

1. Catálogo de permisos (identificador estable por operación) y tabla de mapeo rol → permiso.
2. Sembrar el mapeo de los roles base para que **reproduzca exactamente** los arrays que hoy están
   en las policies. En este punto el comportamiento no cambió: es una traducción, no una reforma.
3. Reescribir los helpers de autorización para preguntar por permiso en lugar de por rol, policy por
   policy, con la suite existente como prueba de equivalencia.
4. Recién entonces abrir roles personalizados y administración delegada, que son consecuencia del
   catálogo, no su prerequisito.

**Decisión pendiente que bloquea el diseño.** ¿Los permisos del contexto activo se resuelven por
claim en la sesión (rápido, pero la revocación tarda hasta el siguiente refresh) o por consulta en
cada operación (revocación inmediata, un lookup más por policy)? El paquete pide revocación inmediata
como pregunta abierta; el árbol hoy no tiene mecanismo de claims de contexto. No se puede elegir por
conveniencia: define el contrato de RF-06 y de la pregunta 5.

### 3.2 Evaluaciones configurables (RF-11)

**El problema.** El DDL archivado fija la forma más rígida posible:

```sql
education_evaluations.kind in ('exam','assignment')
education_grades.score numeric not null
```

No hay ponderación, no hay escala cualitativa, no hay regla de agregación, no hay criterio de
aprobación. Una institución con cuatro evaluaciones de 25 puntos y otra con cinco de 20 no caben; una
rúbrica cualitativa no cabe en absoluto.

**La oportunidad.** Ese DDL nunca se aplicó. Corregirlo hoy cuesta un documento; corregirlo después
de H9 cuesta una migración con datos.

**Lo que debe entrar en el diseño:** modelo de evaluación versionado con fecha de vigencia; tipo
(numérica, cualitativa, mixta); escala y etiquetas; puntaje máximo; ponderación; reglas de
agregación; criterio de aprobación; no presentado; recuperación; redondeo; cierre y reapertura;
snapshot de la configuración usada por cada calificación cerrada.

**Decisión pendiente que bloquea el diseño.** Nivel de configuración y herencia: organización,
programa, asignatura, período, o combinación con excepciones. No se puede escribir el DDL sin esto
porque define la clave foránea y la resolución de precedencia.

---

## 4. Hitos H7–H13

| Hito | Alcance | Resultado verificable | Depende de |
|---|---|---|---|
| **H7** — Límites de dominio y activación de módulos | Mapa de dependencias real, `organization_modules`, guard de módulo, gate de independencia | Una organización sin módulo académico opera todo el núcleo musical; suite que lo prueba | — |
| **H8** — Acceso, roles y permisos | Catálogo de permisos, mapeo rol→permiso, contexto activo, selector y cambio, roles personalizados, delegación | Matriz de acceso aprobada: contexto único, múltiple, revocación, delegado sin escalada | H7 |
| **H9** — Estructura académica | Períodos, cursos, ofertas, asignaturas (condicional), matrícula | Matrícula a oferta operativa, escrita solo por RPC, auditada | H7, H8 |
| **H10** — Operación académica | Espacios, sesiones, recurrencia, horarios, materiales, extensión de `events` | Clase agendada con salón e instructor; conflicto de horario detectado | H9 |
| **H11** — Evaluación y seguimiento | Modelo de evaluación configurable, calificaciones, progreso, observaciones | Los siete criterios de aceptación de RF-11 pasan sin cambiar código | H9, H10 |
| **H12** — Vínculo musical opcional y recursos | Relación opcional evento↔académico, inventario y préstamos (condicional) | Evento musical funciona sin extensión; actividad académica reutiliza el evento | H10 |
| **H13** — Reportes, auditoría y entrega | Agregación institucional, auditoría completa, regresión H1–H6, documentación operativa | Aceptación funcional y técnica; guía operativa; plan de mantenimiento | H7–H12 |

### Corrección de orden respecto del plan archivado

El plan F0–F8 dejaba la extensión de `events` en F4 y el vínculo académico al final. Eso es
inconsistente: una sesión académica necesita salón y ocurre en el calendario, así que **la extensión
de `events` pertenece a H10**, no a H12. H12 conserva solo lo que es genuinamente opcional: el
vínculo entre una actividad académica y un evento musical existente, y el inventario.

Si H10 no extiende `events`, va a inventar un segundo calendario. Ese es el error que B6 prohíbe.

---

## 5. Detalle por hito

### H7 — Límites de dominio y activación de módulos

**Objetivo.** Que "módulo académico opcional" sea un hecho verificable y no una intención.

**Entregables.**
- Mapa de dependencias reales: qué tablas y RPC musicales leen algo institucional hoy (esperado: nada;
  hay que probarlo, no asumirlo).
- `organization_modules(org_id, module_key, enabled, disabled_at, disabled_by)`, con los valores de
  módulo acordados y `enabled = true` por defecto.
- Guard de módulo en los RPC institucionales y condicionamiento de navegación y rutas.
- Gate de independencia: prueba que ejecuta el núcleo musical con todos los módulos apagados.

**Exclusiones.** Permisos granulares (H8). Cualquier tabla académica (H9).

**Criterios de aceptación.**
1. Organización sin módulo: repertorio, setlists, modo escenario y colaboración funcionan.
2. Dos organizaciones con módulos distintos no se ven entre sí.
3. Apagar un módulo bloquea la operación nueva y conserva la historia.
4. El guard es de producto, no de seguridad: la autorización sigue en RLS (T5).

### H8 — Acceso, roles y permisos

**Objetivo.** Que un usuario pueda tener varios roles, elegir contexto, y que un delegado no pueda
superar su propio ámbito.

**Punto de partida entregado.** `org_memberships` (con `role text NOT NULL`, **sin** CHECK), `user_roles`,
`admin_audit_log` y los tres RPC de membresía ya existen. El enum `role` de `0001_init.sql` es el de
los roles de evento, no el de membresía. H8 **extiende** eso; no lo reconstruye.

**Entregables.**
- Catálogo de permisos y mapeo rol → permiso, con los roles base sembrados para equivalencia exacta.
- Resolución del contexto activo: único → directo; múltiple → selector; cambio en sesión con
  renovación de autorización del lado servidor y registro en auditoría.
- Roles personalizados aislados por organización.
- Administración delegada con límite de escalada: un delegado no concede lo que no posee ni opera
  fuera de su ámbito.
- Deuda D7 (`UNIQUE` defeated por `branch_id NULL`) resuelta en su propia migración, porque el
  selector de contexto depende de que las asignaciones sean distinguibles.

**Exclusiones.** Cambiar el comportamiento observable de H1–H6. La equivalencia se prueba, no se
asume.

**Criterios de aceptación.** Los nueve casos del paquete, más uno que el paquete no enumera y el
árbol sí exige: **una asignación organizacional y una de sede para el mismo usuario en la misma
organización no deben producir permisos acumulados fuera del contexto elegido.**

### H9 — Estructura académica

**Objetivo.** La estructura mínima sobre la que se apoya todo lo demás, sin dependencia musical.

**Entregables.** Períodos académicos, cursos, ofertas (curso + período + grupo + sede + instructor
opcional), asignaturas (condicional: solo si el catálogo se comparte entre cursos), matrícula a
oferta escrita **solo** por RPC (T4), con auditoría y consentimiento de menores donde aplique.

**Exclusiones.** Sesiones y horarios (H10). Evaluaciones (H11).

**Criterios de aceptación.** Una persona cursa dos ofertas distintas con roles distintos; retirar una
matrícula conserva la fila y su fecha; ninguna policy de escritura existe sobre matrícula.

### H10 — Operación académica

**Objetivo.** Que una clase exista en el calendario con salón e instructor, sin inventar un segundo
calendario.

**Entregables.** Espacios, sesiones, patrones de recurrencia, detección de conflictos de horario,
materiales del curso/oferta/sesión (con bucket propio, org-scoped), y extensión de `events` (B6) con
los atributos académicos que correspondan.

**Exclusiones.** Vínculo con eventos musicales existentes (H12).

**Criterios de aceptación.** Una sesión no se agenda dos veces en el mismo espacio; una sesión
académica y un ensayo musical conviven en `events` sin romper la consulta musical.

### H11 — Evaluación y seguimiento

**Objetivo.** Que la configuración de evaluación sea dato, no código. Es el hito que absorbe RF-11.

**Entregables.** Modelo de evaluación versionado, escalas numéricas y cualitativas, ponderaciones,
reglas de agregación, criterio de aprobación, no presentado, recuperación, redondeo, cierre y
reapertura, snapshot de la configuración usada, observaciones con visibilidad por registro.

**Exclusiones.** Motor de preguntas y evaluaciones automáticas.

**Criterios de aceptación.** Los siete del paquete (§03-dominio-academico/evaluaciones-configurables),
más la prueba de que modificar una configuración futura no altera resultados históricos cerrados.

### H12 — Vínculo musical opcional y recursos

**Objetivo.** Que compartir el sistema de eventos sea una capacidad, no una dependencia.

**Entregables.** Relación opcional entre actividad académica y evento musical, con propiedad de dato
y cardinalidad documentadas. Inventario y préstamos **solo si** el requisito se confirma; su DDL
existe en el documento archivado y puede recuperarse.

**Criterios de aceptación.** Un concierto se crea, edita y cancela con el módulo académico apagado;
ninguna consulta de eventos musicales requiere un join académico.

### H13 — Reportes, auditoría y entrega

**Objetivo.** Cerrar con evidencia, no con una demo.

**Entregables.** Agregación institucional por módulo (vistas y RPC, sin tablas nuevas), auditoría de
toda operación sensible, regresión completa de H1–H6, documentación de operación y plan de
mantenimiento.

---

## 6. Criterios transversales de cierre

Un hito no cierra porque compile o muestre una pantalla. Cierra cuando:

- Cada requisito del hito tiene una prueba que lo nombra.
- `pnpm test && pnpm typecheck && pnpm lint && pnpm build` pasa, más `pnpm test:gherkin` si el hito
  toca BDD.
- `bash scripts/check-visual-contract.sh` pasa si el hito toca interfaz.
- Cada tabla nueva trae RLS, grants dirigidos y un smoke en `scripts/smoke/` (manual, con
  `supabase db reset` previo). Ningún gate de CI llega a SQL: el smoke es la única evidencia.
- La autorización se verifica en servidor y en RLS, no en el botón.
- Hay prueba de aislamiento entre organizaciones y entre sedes.
- Hay prueba de regresión sobre H1–H6, ejecutada, no declarada.
- Hay prueba del núcleo musical con el módulo académico deshabilitado.
- La migración es reproducible y su número se recontó contra todas las ramas.

---

## 7. Trazabilidad

| Requisito | Hito | Prueba |
|---|---|---|
| RF-01 Núcleo musical independiente | H7 | Gate de independencia con módulos apagados |
| RF-02 Activación por organización | H7 | Dos organizaciones con módulos distintos |
| RF-03 Aislamiento de procesos | H7, H12 | Consulta musical sin join académico |
| RF-04 Múltiples roles | H8 | Usuario con asignaciones en dos sedes y dos organizaciones |
| RF-05 Contexto de acceso | H8 | Un contexto → directo; varios → selector |
| RF-06 Cambio de perfil | H8 | Cambio renueva autorización sin nueva autenticación |
| RF-07 Permisos granulares | H8 | Operación denegada sin el permiso concreto |
| RF-08 Permisos del perfil activo | H8 | Sin acumulación entre contextos |
| RF-09 Administración delegada | H8 | Delegado no opera fuera de ámbito ni concede de más |
| RF-10 Roles base y personalizados | H8 | Rol personalizado invisible para otra organización |
| RF-11 Evaluaciones configurables | H11 | Los siete criterios de aceptación de RF-11 |
| RF-12 Eventos compartidos opcionales | H12 | Evento musical con módulo apagado |
| RF-13 Auditoría | H8–H13 | Actor, contexto, organización, sede, acción, resultado |
| RF-14 Compatibilidad H1–H6 | Todos | Suite de regresión por hito |

---

## 8. Decisiones abiertas que bloquean diseño

Solo las que bloquean algo concreto. El resto vive en el registro de decisiones.

| # | Decisión | Bloquea | Estado |
|---|---|---|---|
| 1 | Resolución de permisos del contexto: claim de sesión o consulta por operación | H8 | **Resuelta** — consulta por operación (2026-12-15). El catálogo rol→permiso se consulta contra DB en cada chequeo; revocación inmediata al cambiar membresía o rol; el rol `representative` (vínculo N:M) se resuelve por JOIN sin reemitir sesiones. El claim de JWT no se usa para decidir acceso. |
| 2 | Nivel de configuración y herencia de evaluaciones | H11 | **Abierta** — define la clave del DDL |
| 3 | Rol base: ¿editable, clonable o solo asignable? | H8 | **Resuelta** — rol base inmutable y solo asignable; roles personalizados = clon editable de un rol base, aislado por organización (2026-12-17). |
| 4 | Vínculo opcional persona musical ↔ registro académico | H9 | **Contradicha por el árbol** — ver abajo |
| 5 | Consentimiento de menores y datos académicos | H9 | **Resuelta** — D1 en `odd/tasks/education-institutional-decisions.md`: `guardian_consents` gana `educational_data_access` booleano + `expires_at`, revocable por el tutor desde la UI, sin tabla extra. |
| 6 | Inventario y préstamos: ¿entra o no? | H12 | **Resuelta** — entra; `inventory-loans.feature` y S17 del levantamiento (PR #622). |

**Sobre la #3.** Los roles base se siembran con el mapeo rol → permiso que reproduce exactamente
los arrays vigentes en las policies y no se editan: cambiar un rol base rompería la equivalencia
que H8 exige probar contra H1–H6. Para flexibilidad por organización, un rol personalizado nace
como copia de un rol base y se edita dentro de esa organización; el rol base queda como plantilla
estable y como rol asignable.

**Sobre la #5.** La decisión ya constaba como D1 en el acta de expansión
(`odd/tasks/education-institutional-decisions.md`); se sincroniza acá: consentimiento simple sobre
`guardian_consents`, con permiso educativo y vencimiento, sin tabla nueva.

**Sobre la #4.** El paquete asume registros de persona separados por dominio. El árbol tiene **una
sola identidad**: `auth.users` y `profiles`, y `education_enrollments.user_id` la referencia. Separar
personas no es una decisión pendiente: es un cambio de arquitectura que rompería la identidad única,
la cola offline y el consentimiento de menores. Si se quiere vinculación opcional, se hace **sobre**
la identidad única, no creando una segunda.

**Ya resueltas por el árbol, no preguntar de nuevo:** docente y estudiante son roles **por oferta**
(`education_enrollments.role`), no roles de plataforma. La cardinalidad entidad/usuario del paquete
no aplica: no hay tabla de entidad separada de la cuenta.

---

## 9. Mapa F → H, para quien leyó el plan anterior

| Plan archivado | Plan nuevo |
|---|---|
| F0 (documentación) | Cerrado. Este documento y ADR-013. |
| F1 (membresía administrable) | **Entregado.** No es fase. Base de H8. |
| F2 (activación de módulos) | H7 |
| F3 (núcleo académico) | H9, con evaluaciones movidas a H11 |
| F4 (sesiones y espacios) | H10, con la extensión de `events` incluida |
| F5 (materiales) | H10: el material cuelga de curso, oferta o sesión, así que viaja con la operación |
| F6 (seguimiento y observaciones) | H11 |
| F7 (inventario) | H12, condicional |
| F8 (reportes) | H13 |
| — | **H8 es nuevo**: permisos granulares y contexto activo no existían en el plan anterior |

Los milestones de GitHub se renombraron para coincidir con esta tabla (2026-12-02). Los nombres
anteriores (`M0`–`M8`) ya no existen en el tablero; `M0` quedó cerrado como **H0 — Docs & Decisions
(delivered)**, y `M5: Materials` se disolvió moviendo sus cuatro issues a H10.

---

## 10. Tablero de GitHub

Cada hito de esta hoja es un **milestone** con el mismo nombre. El tablero es la fuente del
**estado**; este documento es la fuente del **alcance**. Si los dos discrepan, el alcance se corrige
acá y el estado se corrige en el tablero — nunca al revés.

| Milestone | Issues abiertas (2026-12-02) |
|---|---|
| H0 — Docs & Decisions (delivered) | 0 — cerrado |
| H7 — Límites de dominio y activación de módulos | 4 |
| H8 — Acceso, roles y permisos | 5 |
| H9 — Estructura académica | 12 |
| H10 — Operación académica | 10 |
| H11 — Evaluación y seguimiento | 5 |
| H12 — Vínculo musical opcional y recursos | 6 |
| H13 — Reportes, auditoría y entrega | 4 |

Dos advertencias sobre el tablero, porque las dos mienten si se leen sin contexto:

1. **H8 tiene 5 issues y no alcanzan.** Son las de F1 (BDD, RPC, smoke, UI de membresía, settings de
   cuenta), y F1 ya está entregado: el código está en `main`, los issues siguen abiertos. H8 necesita
   además las issues del catálogo de permisos, el mapeo rol→permiso, el contexto activo y la
   delegación, que todavía no existen.
2. **H9 arrastra las evaluaciones.** Su issue de migración nombra `education_evaluations` y
   `education_grades`. Con RF-11 esas tablas se rediseñan en H11 y su DDL no puede escribirse antes
   de que se resuelva el nivel de configuración (§8, decisión 2). Al abrir H9, esos issues se mueven
   a H11 o se reducen al subconjunto que no depende de la configuración.

---

## 11. Reglas para dividir trabajo

No se reparte entre programadores hasta que existan interfaces y dueños de componente. En concreto:

- H7 y H8 tocan autorización compartida: un solo dueño para el catálogo de permisos y los helpers.
- H9 y H10 comparten el modelo de oferta y calendario: no se paralelizan sin contrato escrito.
- H11 depende del modelo de oferta y de la decisión de nivel de configuración: no arranca antes.
- H12 es el único paralelizable de verdad, porque su parte musical no depende de lo académico.

Cada hito declara, antes de empezar: objetivo, exclusiones, requisitos trazados, tablas y RPC
afectados, migración, contratos, permisos y RLS, pruebas, documentación, criterios de aceptación,
riesgo y rollback.

---

## 12. Lo que este documento no dice

No dice que H7–H13 estén aprobados. No dice que las tablas del documento archivado se vayan a
reutilizar tal cual. No dice que el orden sea óptimo para la capacidad actual del equipo. Y no dice
que H1–H6 estén protegidos: eso lo dice la suite de regresión, ejecutada, no esta hoja.
