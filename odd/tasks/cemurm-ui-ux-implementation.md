# CEMURM UI/UX implementation — visual system & base components

Feature record for the UI/UX audit implementation (audit report delivered before this record).

## Objective

Implement the prioritized interface plan from the CEMURM UI/UX audit, phase by phase, without introducing new colours/tokens/visual systems and respecting the existing `cem.*` contract (`skills/cemurm-visual-system/SKILL.md`). Phase 1 (PR 1) extracts base components and makes the visual gate green.

## Specs

S1 — "Extraer componentes base (Button, Card, StatusBadge, Input/Field, Modal/ConfirmDialog, Toast, EmptyState, Skeleton)" — deduplicate inline markup repeated across Songs, Setlists, Organizations, Bandmates, Moderation, FeedbackTriage, Auth, Settings.

S2 — "Corregir contraste de cem.secondary sobre cem.elevated/cem.hover (aplicar cem.secondary-elevated)" — `cem.secondary` (#94a3b8) is 4.04:1 on `cem.elevated` and 2.96:1 on `cem.hover`, below the 4.5:1 floor (`skills/cemurm-visual-system/references/apple-macos-visual-language.md` §2.5).

S3 — "Reemplazar window.confirm por Modal de confirmación en acciones destructivas" — delete song/setlist/member today use `window.confirm`; ux-spec §3 requires a ≤480px Modal with Esc, backdrop click, Cancel, no auto-dismiss on destructive actions.

S4 — "Estados de carga: esqueletos en listas; spinner sólo en transiciones de pantalla completa" — ux-spec §3; today loading is plain text ("Loading repertoire…", "Loading setlists…").

S5 — "Estados vacíos: EmptyState con CTA (heading, body, CTA, mascota Kutu)" — ux-spec §2; today empty states are plain text lines without CTA.

S6 — "Gate visual: `bash scripts/check-visual-contract.sh` pasa" — the gate runs last in CI; rule 01 (no raw colour literals outside `@theme`), rule 02 (one accent, ever), rule 03 (tier classification), rule 04 (closed 17-leaf palette).

## Tasks

| ID | Spec | Route | Commit |
|----|------|-------|--------|
| T1 | S1, S2 | Extract `Button` (default/outline/ghost/destructive), `Card`, `StatusBadge` (dedup Songs.jsx + SongDetail.jsx + Organizations.jsx) | PR 1 |
| T2 | S1 | Extract `Input`/`Field` with inline error (`inputClass` repeated in Auth, Songs, Setlists, Bandmates, OrganizationMembers) | PR 1 |
| T3 | S2 | Apply `cem.secondary-elevated` / review raised-fill surfaces so contrast clears 4.5:1 | PR 1 |
| T4 | S6 | `check-visual-contract.sh` green; report rule lines | PR 1 |
| T5 | S3 | Extract `Modal`/`ConfirmDialog`; replace `window.confirm` in destructive actions | PR 2 |
| T6 | S4, S5 | Extract `Skeleton`, `EmptyState`, `Toast`; apply to Songs, Setlists, Notifications, Bandmates, Analytics | PR 2 |
| T7 | S1, S4, S5 | Dashboard widgets (wireframes §3.1) — do NOT overlap open `feat/home-editor-*` chain (PRs 574–588) | PR 3 |
| T8 | — | Pending screens from wireframes only: `/settings/accounts`, `/events`, `/inventory`, `/education*` | PR 4+ |

## Log

L1 — User request (verbatim): "empieza la implementacion, pero vamos por fases" — implement the CEMURM UI/UX audit plan phase by phase, starting with Phase 1 (base components + gate visual). No branches/PR were created during the audit; creation of branches and PRs is now authorized per standing delivery agreement (maintainer set 2026-09-27) and this explicit request.

## Size exception (§PR budget)

`scripts/check-pr-size.mjs --base origin/main` measures **444 authored lines** (412 added / 32
deleted) against the 400 budget. The label `size:exception` is applied deliberately, and this
paragraph is the justification the gate asks for — it is not a claim that the PR fits.

The overflow is 44 lines and comes from the slice doing three things at once: `StatusBadge`
extraction + `Songs.jsx` dedupe, the `ConfirmDialog`/`EmptyState`/`Skeleton`/`Toaster` set, and
the modal-layer fix for the confirmation. Splitting it now would mean rewriting the base of the
`#602 → #604 → #605` chain and rebasing three dependent PRs, which costs more review surface than
the 44 lines it saves.

**The label makes the gate skip the measurement** (`check-pr-size.mjs` exits 0 without measuring
when the exception is present), so the number above was measured by hand with the same script and
no label. Treat it as the fact, and the green check as "exception recorded", not "under budget".
