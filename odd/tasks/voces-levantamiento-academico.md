# Voces Que Se Unen — Levantamiento académico (cierre de información)

**Scope:** H8 roles + H9–H13 / F3–F8 expansion. Source: community messages on academic
process, events, and equipment loans, pasted verbatim by the maintainer in session, then
closed topic-by-topic (14 topics) with the harness question tool.
**Out of scope (S0):** finance/ERP — no fees, no scholarships, no payment status, no ticket
sales, no sponsor/commercial management. ADR-012 is not reopened.

## Specs

**S0 — Finance out.** "nosotros no vamos a manejar finanzas, no estamos haciendo un erp asi
que nada de eso entra como tal, queda fuera del alcance". Everything money-shaped from the
source messages (payment agreements per chair, scholarship lists, payment-status lists,
ticket sales for gala overflow, sponsor proposals, financial dashboard) is excluded.

**S1 — Representative role.** "representante seria un rol que hay que estudiar pero el sistema
ya debe poder tener la capacidad de crearlo como rol de solo lectura y seguimiento".
Decision: new `representative` membership role, read-only over linked students only;
many-to-many link via a detail table (representative_student links: one row per person↔
student relation, with org/branch and creator). RLS grants access only where a link row
exists. The only write is an append-only acknowledgement of the learning agreement (S3).
Representatives cannot attach medical reports or mark absences justified (S11). They see
only whether an absence is justified or unjustified, never the report itself.

**S2 — Admission formalization.** Stages: orientation/selection → registration in the
institutional database → in-person formalization at the branch. Decided: paper contracts
signed at the branch; administration uploads the scanned evidence attached to the
institutional enrollment with state registered/pending. No in-system digital signature. This institutional
registration is a product concept distinct from enrollment in an individual course
offering; a dedicated institutional-enrollment table is not claimed to exist in H9.

**S3 — Learning agreement.** "Tenemos diseñado un acuerdo de aprendizaje que aún no hemos
logrado implementar formalmente… fechas, temáticas, actividades y ponderaciones". Decided:
teacher publishes the agreement template per offering; the representative accepts from their
own account. Each acceptance adds an acknowledgement of that version with who accepted and
when; it cannot be edited or change the agreement or academic record. A new version (changed
dates/weightings) requires a new acceptance rather than replacing the previous one (see S1).

**S4 — Pensum pairing (suggested, not blocking).** Specialty chair I–IV plus a general chair
(Lenguaje Musical I–II, then Ensamble Musical I–II), 4 semester levels over 2 years.
Enrolling in a specialty suggests its general chair for the level and warns if missing, but
does not block. Multiple simultaneous specialties are allowed; the general chair for a level
is taken only once. No per-chair payment (S0).

**S5 — Age bands (hard rule).** "el grupo infantil (de 5 a 10 u 11 años) se mantiene
separado, mientras que de los 12 años en adelante los alumnos pueden integrarse en grupos
compartidos con jóvenes y adultos, sin segmentaciones intermedias". Enrollment that violates
the band is refused.

**S6 — Placement and optional sections.** Applicants with prior experience get a placement
process ("evaluación o proceso de nivelación"). Decided: the placement result is recorded
(assigned level/group, evaluator, date) and the enrollment is created already placed.
Sections are **unlimited by default**. When a section reaches its configured limit, the
system proposes opening a new section instead of rejecting the enrolment; enrolment can be
completed once the new section is opened. Both cases are in `education-enrollment.feature`.
One teacher may teach several groups/chairs (`education-teaching-assignments.feature`).

**S7 — Periods: configurable, shared by default.** "Trabajamos por semestres, son 24
semestres… terminamos el semestre hacemos una pausa de 1 mes y medio" — today all chairs and
branches share the same dates, but tomorrow that may change or be shortened/extended.
Decided: an academic period is an entity (name, start, end, draft/active/closed) with **no
duration hardcoded**; all offerings inherit its dates by default; a branch/offering may
override its own dates. Changing an active period is audited; a closed period freezes its
history. The inter-semester pause is derived from the next period's start, not modeled.

**S8 — Teacher availability: guide, not a cage.** Schedules are built beforehand from each
teacher's declared weekly availability. Decided: the teacher declares availability blocks;
the coordinator/scheduler has the final word. Scheduling outside declared availability warns
and records who decided; it never blocks.

**S9 — Evaluations.** Teacher autonomy over the evaluation schedule (cuts every 4–6 weeks);
standard pattern "cuatro evaluaciones (cada cuatro semanas) con un valor de 25 puntos cada
una… un total de 100 puntos"; minimum pass 65, below that the student repeats the chair.
Decided: the academy defines a default template (e.g. 4×25) that each chair/offering may
adjust; pass/fail is computed automatically (≥65 approved, <65 repeats, history kept) but
the teacher may override the consequence with a written justification — the computed score
is never edited. The teacher records the override before closure; the consequence,
non-clinical reason, author and date freeze with the computed score in the result and its
snapshot. Medical evidence, if any, remains a separate restricted attachment, never in the
academic result or snapshot. After closure, teacher edits are refused. Only direction may
record a separate audited exception with a non-clinical reason, author and date, leaving
the frozen result and snapshot intact.

**S10 — Qualitative assessment.** Mixed quantitative+qualitative; direct observation,
estimation scales, checklists; criteria such as performance, punctuality, home-study habit,
instrumental execution, cleanliness of playing, technical precision. Decided: each
evaluation carries rubric criteria with a valuation plus free teacher observation, stored in
the student's history.

**S11 — Attendance.** "cada profesor cuenta con su propia planilla de asistencia"; late
arrivals are recorded with no sanctions; justifications are mostly informal today and
strengthening them is a stated improvement goal. Decided: per-session present/late/absent
by the teacher; absences are unjustified by default. Only the session's teacher or the
academic administrator responsible for the session (direction) can mark an absence justified
and attach or open its supporting report, held separately as restricted evidence. The academic
record and its snapshots retain only the status and a non-clinical administrative reason, not
the report or a diagnosis. Representatives see only the justified/unjustified state (S1).
The system surfaces patterns and imposes no automatic penalty.

**S12 — Student follow-up record.** To record: difficulties, developed skills, points to
improve, practice recommendations, general observations. Today this lives in daily practice,
not in a standardized record. Decided: structured follow-up cards (strength, difficulty,
improvement point, practice recommendation, general observation) on **one shared
chronological history per student** across periods and teachers, filterable by
chair/teacher; representatives read their linked students' history.

**S13 — Cancelled sessions and schedule changes.** A teacher who suspends a session must
make it up: online if families agree, or in-person on another day/room arranged with
direction. Schedule changes are proposed to the group and subject to consensus. Decided:
consensus happens outside the system (WhatsApp/branch, per S1 read-only); the system records
the agreed outcome. A make-up session is a new session linked to the cancelled one, with
modality (online/in-person) and place when applicable.

**S14 — Trajectory changes.** Chair changes (small share), group/teacher changes (most often
for schedule reasons), temporary pauses and definitive withdrawals (≈60–100 withdrawn, ≈10
returned); keeping withdrawn students' history matters. Transfers close the origin course
offering enrollment with a coded reason (schedule, style, specialty change…) and create the
destination course enrollment; never edit the old course enrollment. A course-offering pause
is distinct from definitive withdrawal with a reason, and prior grades remain in history.
Institutional enrollment and course-offering enrollment are distinct product entities (S2).
Re-entry within the same
academic period reactivates the institutional enrollment; re-entry in a later period creates
a new institutional enrollment and preserves earlier history. This decision does not claim
that H9 already implements an institutional-enrollment table or change the existing H9 RPC
and smoke for course-offering enrollments; their same-offering re-entry contract needs its
own H9 reconciliation.

**S15 — Coordination reports (no finance).** Totals and filterable lists by branch, level,
specialty, instrument and group. Special-condition students: decided as a minimal restricted
marker ("requires adaptation" + short operational note, visible only to assigned teachers and
direction) — no medical diagnoses in the marker, coordination reports, academic results or
snapshots; separate restricted supporting reports are governed by S11. Tied to educational consent (F6).

**S16 — Events and closing gala.** Planning starts with individual teacher meetings defining
each student's repertoire; guidelines cap pieces and prioritize group pieces over long solo
performances; today's format is the traditional academic showing, mid-term vision is
show-type productions; semester closes with a gala of all students; passes per student
control capacity (ticket **sales** excluded per S0). Sedes: Agua Blanca (main hall), El
Palito (Iglesia Nueva Jerusalén), Durigua (concha acústica, Esc. Ramón Colmenares).
Decided: each event declares format and guidelines; exceeding them warns, never blocks;
gala passes are a per-student quota against the venue capacity.

**S17 — Equipment loans, including third-party assets.** Own equipment plus collaborative
loans from community/allies, usually free; transport between branches is arranged by the
academy, which "asume la responsabilidad directa de la logística, el traslado seguro, el uso
adecuado y la devolución oportuna"; damage during use (sound plant, JBL active speaker) has
been repaired at the academy's expense. Decided: external assets carry lender (person or
allied institution), destination branch and transport responsible; handover/return condition
checklist; damage recorded as an incident with its resolution in text — no amounts (S0).

**S18 — Communications and representative meetings.** Representatives can consult attendance,
grades, progress, observations, schedules, activities and announcements; today everything
runs through WhatsApp groups; periodic representative meetings are a stated gap. Decided:
in-system announcements/notifications to linked representatives segmented by branch/group/
student (WhatsApp stays an external informal channel, no integration this stage);
representative meetings are events with invited representatives, attendance and a summary
recorded by administration.

## Tasks

| ID | Spec | Route | Commit |
|----|------|-------|--------|
| T1 | S0–S18 | This ODD record | `a2e73eb` (prior) |
| T2 | S2, S4, S5, S6, S14 | `features/education-enrollment.feature` | `a2e73eb`, `b947532` (prior) |
| T3 | S9, S10 | `features/education-teaching-assignments.feature` | `a2e73eb`, `b947532` (prior) |
| T4 | S5, S11, S13, S7, S8 | `features/education-sessions.feature` | `a2e73eb`, `b947532` (prior) |
| T5 | S1, S12 | `features/education-followup.feature`; representative role reserved to H8 catalog task | `a2e73eb`, `b947532` (prior) |
| T6 | S17 | `features/inventory-loans.feature` | `a2e73eb` (prior) |
| T7 | S15, S16, S18 | Events/gala/report rules recorded here for the events phase (no new feature file yet) | `a2e73eb` (prior) |
| T8 | all | Verify scenario counts and spec consistency | `b947532` (prior) |
| T9 | S2, S9, S11, S14, S15 | Clarify institutional re-entry and restricted medical evidence in affected BDD scenarios; keep course pause/withdrawal | `8ac121f` |
| T10 | S2, S9, S11, S14, S15 | Check BDD consistency, counts (including documentation), and H9 mismatch without changing H9 code | `8ac121f` |

## Log

**L1** (user): "vamos a revisar el trabajo del hito 7, dime de que va y que le falta" — then,
after the F1-vs-roadmap-H7 review, the community messages on academic process/pensum,
schedules, evaluations, events/galas, venues, sponsorships, and equipment loans were pasted
verbatim in session as the information-gathering source for closing the expansion phases.

**L2** (user decisions via harness questions, in order): finance out of scope (S0);
representative as a to-be-studied read-only tracking role (S1); many-to-many link approved
("si se escoge A de muchos a muchos se crea una tabla de detalle no? si es asi, si") with
read-only permissions; paper formalization + uploaded evidence (S2); template + recorded
acceptance (S3); pensum general suggested-with-warning, hard age rule, single general chair
for double specialty (S4–S5); placement recorded, sections optional/non-rigid ("el sistema
debe estar preparado para ese caso pero no debe ser tan rigido") (S6); fully configurable
period with shared dates by default (S7, confirmed against the recommended model);
availability as non-blocking guide with coordinator final word (S8); configurable 4×25
template, automatic 65 pass/fail with teacher override justified (S9), rubric (S10);
present/late/absent with optional recorded justification (S11); structured follow-up cards
on a shared chronological history (S12); consensus outside the system with recorded outcome,
online-or-in-person make-up (S13); transfers with reason and explicit pause/withdrawn/
re-entry states (S14); filtered reports and minimal restricted condition marker (S15);
guidelines-with-warnings and pass quotas without sales (S16); external lender assets with
condition/incident record and no amounts (S17); in-system announcements (WhatsApp external)
and representative meetings as events (S18). Recording choice: "ODD + ajustar features".

**L3** (review adjustments, 2026-12-13): davidjesus516 requested changes on #622 — (1) representative permissions clarified across sessions/followup (S1, S3, S11): read-only plus agreement acknowledgement; the teacher attaches evidence and justifies; justification documents stay closed to representatives. (2) Teacher exception timing defined (S9): override before closure by the teacher; after closure, a separate audited exception by direction, computed score intact. (3) Optional section capacity (S6) now covered by scenarios in `education-enrollment.feature`. No implementation in this PR; tracking in `odd/tasks/cerrar-pendientes-prs.md`.

**L4** (incremental #622 review adjustments, based on `b30c6a1`): S1/S3/S11 now distinguish
attendance status from report access, deny both representative attendance writes, and keep
agreement acceptance append-only. S9 now covers the frozen snapshot and refusal of a teacher
edit after closure; direction's separate audited decision is preserved. S6 clarifies the
existing two capacity scenarios without adding duplicates. The count gate measured 53 feature
files and 845 scenarios (up from 844), then passed after both documented counts were updated.
`pnpm test:gherkin` passed (44 tests in 5 files). It targets `src/test/gherkin`, not these
`.feature` files; the academic scenarios were checked as specifications, not executed.

**L5** (user request, verbatim):

```text
termina, y de paso revisa esto que me paso un agente que vigila el repo:
Antony, hay un detalle importante para cerrar #622 (https://github.com/davidjesus516/cemurm/pull/622#pullrequestreview-6508389801) sin generar retrabajo. David ya dio por resueltas las tres observaciones anteriores y pidió dos aclaraciones nuevas:
- Reingreso: reactivar la inscripción del mismo período o crear otra si es un período posterior, preservando el historial.
- Expediente: separar las evidencias médicas restringidas del resultado académico.
Revisé el smoke de H9 (https://github.com/davidjesus516/cemurm/blob/3e6eecaa/scripts/smoke/0060-education-enrollment.sql#L143-L153) y actualmente exige crear otro ID incluso para la misma oferta académica. Antes de cambiar las especificaciones, conviene confirmar si la inscripción institucional y la matrícula de un curso son entidades distintas. Si son la misma, tocará ajustar H9 por separado, no dentro del #622.

Además, David solicitó tu revisión de #658 (https://github.com/davidjesus516/cemurm/pull/658). Hice una primera lectura del código: los controles de propietario y recuperación de escrituras inciertas están cubiertos, y el CI está verde. La validación del panel contra la base de datos real sigue pendiente. No hice cambios ni publiqué ninguna revisión.
```

**L6** (user choices, verbatim): "Institucional y curso son entidades distintas";
"Informe aparte; resultado sin datos clínicos". H9's existing course-offering RPC/smoke
creates a new ID on same-offering re-entry; do not modify it in this docs-only #622 unit.
The product relationship is specified here without claiming a deployed institutional table.

**L7** (T9/T10 verification): against baseline `b9475328`, one new course-level
scenario restores the previously weakened pause/withdrawal/history rule. Independent
verification found that loss in the first draft; after correction, targeted S14 verification
passed with no new blocker, alongside S2/S9/S11/S15. `git diff --check`,
`bash scripts/check-doc-counts.sh` (53 files, 846 scenarios), and `pnpm test:gherkin`
(44/44) passed. Gherkin here does not execute the edited `.feature` specifications;
no DB or H9 RPC/smoke was changed or rerun. The prior course same-offering ID mismatch
with H9 remains an explicit separate follow-up. Risk: item 2 (privacy contract for
clinical evidence and academic snapshots), with no shipped implementation in this PR.

**L8** (native review of work-unit commit `8ac121f`): high-risk item 2 assessment,
independent verifier passed after one S14 correction; native lineage
`review-84a6f48c4577faad` approved and its acknowledgement burned authority for that
commit. Two non-blocking reliability follow-ups were reported: `R3-001`, seed a restricted
synthetic report to prove neither result, snapshot nor exception exposes its contents;
`R3-002`, assert the course-offering enrollment stays unchanged when formalization evidence
is attached only to institutional enrollment. Neither finding opens a correction in this
candidate. Human review of #622 remains pending; H9 course same-offering re-entry is still
unresolved and must not be silently treated as implemented institutional re-entry.
