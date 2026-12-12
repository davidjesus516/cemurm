---
name: cemurm-visual-system
description: "Trigger: UI, styling, color, spacing, radius, motion, tokens, dark mode, per-window visual refresh. Routes a CEMURM interface change to the right visual tier, enforces the contract and encodes the window-by-window workflow."
license: Apache-2.0
metadata:
  author: "davidjesus516"
  version: "1.0"
---

# CEMURM Visual System

## Activation Contract

Load when creating or modifying any CEMURM interface — a page, component, token, colour,
spacing, radius, elevation, motion or dark-mode decision — and before reviewing one.

## Hard Rules

1. **No raw colour literals in `src/` outside the token block.** Colours live
   in the `cem.*` scale declared in the `@theme` block of `src/app/index.css`
   and nowhere else. That block is the single token source;
   `bash scripts/check-visual-contract.sh` reads every colour rule from it
   (excluding the block itself from the literal scan by line range) and from
   no other file.
2. **One accent, ever.** `cem.amber` at full saturation on the logo mark, the primary CTA, and
   the active or selected state. Nowhere else. A new colour token is a deliberate review, never
   a side effect.
3. **Classify the surface before styling it.** See Decision Gates. Styling tier 3 as tier 1 is
   the defect this skill exists to prevent.
4. **The projector surface is chrome-free.** No radius, no shadow, no translucency, no
   gradient, no personal annotation. `cem.stage.*` is the only palette it may use.
5. **No animation library in the authenticated bundle.** CSS-native motion comes first.
6. **Tokens only in `@theme`.** Tailwind is v4 (since the TW4 stack-foundation
   port): the token declaration block is CSS in `src/app/index.css`, not a JS
   config — never reintroduce a `tailwind.config.js` against this rule.
   `checkJs` stays off globally.
7. **Run `bash scripts/check-visual-contract.sh` and report its output.** A visual change is
   not done until the gate passes.
8. **Chrome sizes to the real viewport.** No new `100vh`: full-page surfaces use
   `dvh`, and `viewport-fit=cover` is never enabled without paying the insets back
   through `--cem-safe-*`. A bar at a bare `2rem` is how it slides under the notch.
9. **Touch targets and input zoom are part of the contract.** Every control in a
   touched window is at least 44×44, and every text input computes at least 16 px
   on phones — below that, iOS Safari zooms on focus and the zoom is sticky.

## Declared Token Source

```
token-source: src/app/index.css
```

That line is the machine-readable form of Hard Rule 1, and
`scripts/check-visual-contract.sh` fails as **rule 08** if it ever names a file
other than the one the gate itself parses. Declare the token source here; do not
restate it in prose somewhere the gate cannot read it.

## Decision Gates

| The surface is | Tier | macOS language | Radius and depth |
|---|---|---|---|
| Nav, settings, dialogs, forms, auth, empty states | 1 | Full | Full scale, materials allowed |
| Song and setlist lists, tables, editors | 2 | Partial | Tighter; no material, no decorative shadow |
| Stage Mode — the musician's own tablet | 3a | Full | Depth and radius are correct here |
| Overlay / OBS — the projector | 3b | **None** | None. Chrome-free |

If it is read at distance in a dark room, it is tier 3. If it is touched, it is tier 1 or 3a.

The **app shell** (the floating bar, its open panel, the page frame and the
footer) is tier 1. It is the frame every other window inherits, so a shell defect
is never "just chrome".

## Window Workflow

The refresh ships one window at a time — one surface family, approved on sight
before the next starts. Every window repeats this loop; the loop is the contract.

1. **Frame the window.** Name the surface, its tier and the files it owns. Say
   what is out of scope before touching anything.
2. **Audit the live surface first.** Read measured values (viewport height, scroll
   width, control boxes, focus order, open/closed clipping) before styling. An
   audit finding decides the change; a screenshot alone does not.
3. **Style with tokens and CSS-native motion.** No literal when a token exists;
   `motion-safe` for anything that moves.
4. **Verify like a device.** Chromium at 320, 390, 430, 768 and 1440 wide; assert
   no horizontal overflow, controls ≥44 px, inputs ≥16 px on phones, and that the
   open and closed states leave nothing clipped. Simulate notched insets by
   overriding `--cem-safe-*` and say that is what you did.
5. **Report measurements, not impressions.** Give the numbers (bar top, spacer,
   panel bottom, right edges, control sizes) and name what is simulated or
   unverified — real hardware, iOS Safari, VoiceOver.
6. **Stop for visual approval before the commit.** The maintainer approves the
   window, not the diff.
7. **Commit the window as one work unit, then ship it as its own slice**
   (≤400 authored lines, chain context in the PR body). Grep for `console.`,
   `debugger` and `TODO` before the commit; no gate looks for them.

### Shell invariants

These are the frame every window inherits; breaking one is a shell defect, not a
style choice.

- `min-h-dvh`, never `min-h-screen` for new full-page chrome. iOS's `100vh` is the
  large viewport and puts the footer under the browser chrome.
- `viewport-fit=cover` is on, so the chrome pays the insets back:
  `--cem-safe-top` offsets the floating bar, the spacer reserves it,
  `--cem-safe-bottom` pads the footer and caps the open panel, and the inline
  gutter is `max(1rem, --cem-safe-left/right)` in landscape.
- The bar's JS height clamp reads the same `--cem-safe-bottom` token as the CSS;
  it never keeps a second copy of the number.
- Controls are ≥44×44 and text inputs compute ≥16 px on phones.
- A full-screen overlay is `inert` while it is up. Content behind a scrim stays
  legible but not usable, and the scrim does not use `backdrop-blur` to fake it.

## Execution Steps

1. Name the tier. State it in the report.
2. Read only the reference for that tier.
3. Consume tokens from the `@theme` block of `src/app/index.css`. Never inline a value the token layer
   already expresses.
4. Run the gate. Fix violations in the source, never by loosening the check.

## Output Contract

Return the tier, the tokens consumed, the gate's PASS/FAIL/WARN lines, the measurements
that verify the window, and any rule you suspect is wrong, with evidence. Never present a
green gate as covering a rule it skipped, and never present a simulated inset as a hardware
result.

## References

- `references/apple-macos-visual-language.md` — tiers 1 and 2, with HIG provenance
- `references/tier-3-performance-surfaces.md` — tiers 3a and 3b
- `references/toolchain-options.md` — libraries, motion, external skills
- `assets/tokens.css` — **NON-AUTHORITATIVE.** Design rationale for the ramp:
  where the warm dark steps and the amber come from, and what was rejected. Not
  the token source (that is the `@theme` block in `src/app/index.css`), not imported by the app, and
  read by no gate. Read it for the *why*; do not copy a value out of it.
