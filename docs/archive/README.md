# Planes archivados

Documentos que se conservan por el razonamiento que registran, no porque estén en vigor. La misma
regla que un ADR superado: **no se borran, no se editan para parecer actuales, no se tratan como
plan.**

| Documento | Archivado | Reemplazado por | Motivo |
|---|---|---|---|
| `roadmap-ampliacion-F0-F8.md` | 2026-12-02 | `docs/roadmap-expansion.md` | La secuencia de fases F0–F8 fue reemplazada por el plan H7–H13 (ADR-013). |
| `database-schema-ampliacion-F0-F8.md` | 2026-12-02 | `docs/database-schema-expansion.md` (pendiente) | Su DDL nunca se aplicó y su modelo de evaluación no puede expresar las evaluaciones configurables que ahora se exigen. Las decisiones técnicas que siguen vigentes se conservan por referencia. |

## Qué seguía vigente al archivar

Archivar no es un veredicto sobre el documento entero. Estas decisiones se tomaron contra el árbol
real, se verificaron en su momento y sobreviven al plan nuevo:

- **T3** — `org_memberships` tenía solo `grant select`, así que necesitaba escritores antes de
  cualquier matrícula. Entregado por `0021_identity_account_lifecycle.sql`.
- **T4** — la matrícula se escribe **solo** por RPC, nunca por una policy, porque una policy no
  tiene dónde escribir la fila de auditoría.
- **T5** — la activación de módulo se aplica en UI/rutas más un guard de RPC, deliberadamente
  **no** en RLS, para no duplicar la autorización de organización con la de módulo.
- **B1** — la matrícula apunta a una **oferta** (curso + período + grupo + sede + instructor
  opcional), no a un curso directamente.
- **B6** — las actividades institucionales **extienden** `events`; no duplican el calendario.
- **T8** — `client_uuid` en los ledgers append-only, para idempotencia del outbox offline.
- **D7** — `UNIQUE(user_id, org_id, branch_id)` en `0001:36` está defeated por `branch_id NULL`
  (Postgres trata los NULL como distintos). Defecto preexistente; se arregla en su propia migración.

Leé los documentos archivados para el razonamiento detrás de esas decisiones, y para el inventario
fase por fase de BDD, migración, RPC y smoke que se derivó de ellas.
