# CEMURM · design-system sync

Source: `src/app/index.css` (:root and @theme). Real source snapshot, not a starter. Tier 2 editors: opaque base/surface, no material or decorative shadow. Other palette leaves are inventoried, not permission to add accents.

## Colors

| Token | Value | Source / use |
|---|---|---|
| `--color-cem-base` | `#0f172a` | `src/app/index.css` / colors |
| `--color-cem-surface` | `#1e293b` | `src/app/index.css` / colors |
| `--color-cem-elevated` | `#334155` | `src/app/index.css` / colors |
| `--color-cem-hover` | `#475569` | `src/app/index.css` / colors |
| `--color-cem-text` | `#f8fafc` | `src/app/index.css` / colors |
| `--color-cem-secondary` | `#94a3b8` | `src/app/index.css` / colors |
| `--color-cem-secondary-elevated` | `#cbd5e1` | `src/app/index.css` / colors |
| `--color-cem-amber` | `#f59e0b` | `src/app/index.css` / colors |
| `--color-cem-coral` | `#f97316` | `src/app/index.css` / colors |
| `--color-cem-emerald` | `#10b981` | `src/app/index.css` / colors |
| `--color-cem-rose` | `#f43f5e` | `src/app/index.css` / colors |
| `--color-cem-sky` | `#0ea5e9` | `src/app/index.css` / colors |
| `--color-cem-stage-bg` | `#000000` | `src/app/index.css` / stage only |
| `--color-cem-stage-chord` | `#f59e0b` | `src/app/index.css` / stage only |
| `--color-cem-stage-lyric` | `#f8fafc` | `src/app/index.css` / stage only |
| `--color-cem-stage-section` | `#94a3b8` | `src/app/index.css` / stage only |
| `--color-cem-stage-dim` | `#1e293b` | `src/app/index.css` / stage only |
| `--color-destructive` | `var(--color-cem-rose)` | `src/app/index.css` / colors |
| `--color-chart-1` | `var(--color-cem-amber)` | `src/app/index.css` / chart alias |
| `--color-chart-2` | `var(--color-cem-sky)` | `src/app/index.css` / chart alias |
| `--color-chart-3` | `var(--color-cem-emerald)` | `src/app/index.css` / chart alias |
| `--color-chart-4` | `var(--color-cem-rose)` | `src/app/index.css` / chart alias |
| `--color-chart-5` | `var(--color-cem-coral)` | `src/app/index.css` / chart alias |
| `--color-success` | `var(--color-cem-emerald)` | `src/app/index.css` / colors |
| `--color-warning` | `var(--color-cem-amber)` | `src/app/index.css` / colors |
| `--color-error` | `var(--color-cem-rose)` | `src/app/index.css` / colors |

## Light inputs

| Token | Value | Source / use |
|---|---|---|
| `--cem-light-base` | `#f8fafc` | `src/app/index.css` / light inputs |
| `--cem-light-surface` | `#ffffff` | `src/app/index.css` / light inputs |
| `--cem-light-elevated` | `#f1f5f9` | `src/app/index.css` / light inputs |
| `--cem-light-hover` | `#e2e8f0` | `src/app/index.css` / light inputs |
| `--cem-light-text` | `#0f172a` | `src/app/index.css` / light inputs |
| `--cem-light-secondary` | `#475569` | `src/app/index.css` / light inputs |
| `--cem-light-secondary-elevated` | `#334155` | `src/app/index.css` / light inputs |
| `--cem-light-amber` | `#92400e` | `src/app/index.css` / light inputs |
| `--cem-light-coral` | `#9a3412` | `src/app/index.css` / light inputs |
| `--cem-light-emerald` | `#065f46` | `src/app/index.css` / light inputs |
| `--cem-light-rose` | `#9f1239` | `src/app/index.css` / light inputs |
| `--cem-light-sky` | `#075985` | `src/app/index.css` / light inputs |

## Radius

| Token | Value | Source / use |
|---|---|---|
| `--cem-radius-xs` | `4px` | `src/app/index.css` / radius |
| `--cem-radius-sm` | `8px` | `src/app/index.css` / radius |
| `--cem-radius-md` | `12px` | `src/app/index.css` / radius |
| `--cem-radius-lg` | `16px` | `src/app/index.css` / radius |
| `--cem-radius-xl` | `22px` | `src/app/index.css` / radius |

## Typography

| Token | Value | Source / use |
|---|---|---|
| `--font-sans` | `Inter, ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji",
    "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"` | `src/app/index.css` / typography |

## Component rules

Source: `src/app/index.css` `.cn-button-variant-default`, `.cn-button-variant-outline`, `.cn-textarea`, `.cn-card`. Primary: amber/base. Secondary: base/text; hover uses hover/text. Textarea: visible label and neutral focus. Cards: opaque, no decorative shadow for this tier.

## Typography and spacing application

Source: `skills/cemurm-visual-system/references/apple-macos-visual-language.md` §§3.5, 4.4, 7.4. Roles: title 24px/1.25, heading 20px/1.3, body 18px/1.4, callout 16px/1.4, caption 14px/1.4; weights 400–600. Spacing: 4, 8, 12, 16, 24, 32, 40, 48, 64px. These are documented rules, not custom properties in production. Targets minimum 48px; neutral offset focus ring. System-font-only prototypes use the source's system-ui/sans-serif fallback, without loading Inter.

## Shadows and provenance

No shadow token synchronized: tier 2 uses none. `skills/cemurm-visual-system/assets/tokens.css` is rationale only and explicitly non-authoritative; its warm ramp, spacing and radius values are NOT imported. Authoritative radius values are 4/8/12/16/22px in `src/app/index.css`.

## Prototype scope

Structured in-memory sections, lines and character-offset chord anchors compile to existing ChordPro body. No schema change. Proposed readiness: title and nonblank lyrics; chords optional. Editing stays available even on an empty body. Draft and ready saves are simulations in memory, never persistence claims. Reload discards work. Replacing lyrics explicitly clears anchors. Section names and metadata exclude ChordPro syntax characters.

## Self-check

44 custom properties: 26 colors (including radius-independent aliases), 12 light inputs, 5 radii, 1 font. Editor palette: base, surface, hover, text, secondary-elevated, amber. Focus: text, distinct from selection. Only primary uses saturated amber. All editor text uses text/secondary-elevated on base/surface, or base on amber. No external fonts/assets; no motion. Browser rendering and assistive-technology testing remain required before implementation.
