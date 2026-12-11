# Chord layout — measured on Chromium fixtures, and no fix is warranted there

- **Change:** none to `src/`. This record exists so the measurement is not repeated (and not
  re-litigated from intuition) by the next agent who opens `ChordProRenderer.jsx`.
- **Branch:** `docs/chord-renderer-overlap-record`, from `main` = `2317780`.
- **TDD:** not applicable. The candidate change was reverted before any test could describe it; the
  evidence is browser geometry, not an assertion.
- **Verdict, scoped:** across the four fixtures measured below, in **Chromium** with the system font,
  the "chord overlap" is real only in the unmerged #561 variant. In those fixtures `main` has no
  overlap and no letter displacement, and the candidate fix measured **no better** — marginally
  worse on the one fixture where the layout has to give. This is **not** a universal guarantee that
  the renderer never overlaps: no fixture outside that set was measured, and no browser other than
  Chromium was.
- **Provenance of the numbers:** they are **historical evidence**, not something this PR can
  re-run. The throwaway probe page and script were deleted with the branch (see "Reproducing this
  without the harness"). Treat every figure below as a measurement taken once, on
  `main` = `2317780`, rather than as a reproducible harness output.

## Problem, as it was reported

PR #561 (closed) positioned the chord absolutely (`absolute -top-4`) so it stopped widening its
column, and its review measured the result as 14 px of chord-on-chord overlap. The reading that
followed — recorded in the #561 closing comment and in #615's record — was that the *renderer*
misplaced chords and needed a measured layout in JS.

That reading is half right. #561's variant did overlap. `main` does something else.

## What `main` actually does

`LyricLine` renders each chord-plus-lyric pair as an `inline-flex flex-col` column, so the column is
as wide as `max(chord, segment text)` and the chord sits above the first character of its segment
(`src/ui/patterns/ChordProRenderer.jsx:25-49`). When a chord is **wider than the text it covers**,
the column widens and every later letter moves right. That is a letter-spacing change, not an
overlap, and it only fires where the chord physically does not fit over its syllable.

## Candidate that was built and measured

- Chord moved into an absolutely positioned layer inside a `relative` column, so the column is
  exactly as wide as its lyric (`whitespace-nowrap` on the chord lets it overhang).
- Vertical room reserved by CSS instead of the column: `pt-6` for a chord row, `pt-10` when a degree
  row stacks above the chord (`text-xs/leading-4` + `text-sm/leading-5` + 4 px gap). This is also
  what removes #561's `degreeView` symptom, where a 38 px block under `-top-4` covered the lyric.
- One `useLayoutEffect` pass measuring each chord block, then nudging the minimum number of columns
  right (`style.marginLeft`) so chords never touch: `target = max(naturalLeft, prevRight + 2)`, with
  the push subtracted back out when measuring so the result cannot only ever grow, and a new cursor
  whenever the block's `top` changes (chords on different flex rows cannot collide). Re-measured on
  `ResizeObserver` and on `document.fonts.ready`, because an absolutely positioned layer changes
  width without changing the line's box.

## Measurements

Chromium via Playwright, one page rendering `main`'s renderer and the candidate side by side with
identical CSS (640 px card, viewport 1100×1200). Metrics, all from `getBoundingClientRect`:

- **chord overlap** — largest `prevRight - nextLeft` between bold spans sharing a row.
- **letter inflation** — for consecutive lyric spans on a row, `nextLeft - prevLeft - prevWidth`.
  This is the quantity "the letter moved" means; it is 0 when the lyric keeps natural spacing.
- **chord on letter** — chords intersecting a lyric span vertically and horizontally (`degreeView`).

| fixture | overlap | max inflation | summed inflation | text span |
|---|---|---|---|---|
| `Amazing grace how sweet the sound` | 0 / 0 | **0 / 0** | 0 / 0 | 275.7 / 275.7 |
| mixed, incl. a one-letter word | 0 / 0 | **0 / 0** | 0 / 0 | 253.4 / 253.4 |
| line that wraps (8 chords, 60 chars) | **— / 0** (baseline not captured) | **— / 0** | **— / 0** | **— / 450.3** |
| `degreeView` on the first fixture | 0 / 0 | **0 / 0** | 0 / 0 | 275.7 / 275.7 |
| dense: one chord per letter (10 chords) | 0 / 0 | 20.1 / **22.0** | 54.2 / **65.0** | 170.5 / **181.4** |
| `degreeView` on the dense fixture | 0 / 0 | 20.1 / **22.0** | 54.2 / **65.0** | 170.5 / **181.4** |

`old / new` throughout. "Chord on letter" was 0 in every row, both sides: `main` does not paint
chords over lyrics in degree mode either, because its column reserves the room by stacking.

The wrapped-line row is the exception: only the candidate side was measured. The baseline number was
not captured before the probe was deleted, so that row carries `—` rather than an implied 0. It is
there as evidence that the candidate did not break a wrapped line; it is not a baseline comparison,
and it should not be read as one.

## Why it was reverted

1. **There is nothing to fix in the fixtures that behave normally.** `main` displaced the lyric by
   0 px on the four realistic fixtures measured above, including `degreeView`. The 14 px figure
   reproduced earlier came from a fixture of one-letter syllables, which is the dense row below.
   That is the whole sample: a shape outside these fixtures was not measured, so the finding is
   "no fix for these", not "no fix exists".
2. **In the dense case the candidate loses.** A chord name is physically wider than a one-letter
   syllable; something must move. `main` widens the column, so the chord stays over its syllable
   and the price is letter spacing (chords end up touching: `AmG7Dm7C`). The candidate keeps the
   letters closer but adds a 2 px gap per push, so the line is 11 px wider — and the lyric is *still*
   irregular. Paying extra width to get the same irregularity is not a fix.
3. **The alternative resolutions are worse.** Letting the chord overhang without the push (exactly
   #561) overlaps. Pushing only the chord and not its column keeps the letters clean but moves the
   chord off the syllable, which is the cue the musician reads from.
4. **The complexity is permanent.** A layout effect, a resize observer, a font-load re-measure and an
   imperative margin per segment, in a component rendered inside three pages, to buy 0 px on real
   lines. YAGNI applies; the entry rule in `docs/engineering-review-backlog.md:5` does too.

Screenshots of the dense fixture — also deleted with the probe, and likewise not re-derivable from
this PR — showed `main` rendering `AmG7Dm7C` as a touching run over `a b c   def g hi j`, and the
candidate rendering `Am G7 Dm7 C` over slightly wider letters. Neither reads well, because ten
chords over ten letters is not a lyric line.

## If the dense look still bothers someone

That is a visual decision, not a bug, and it belongs in `skills/cemurm-visual-system/SKILL.md`
territory: a smaller chord type (`text-xs`) so progressions fit over short syllables, or the
candidate above limited to dense lines only. Either is a design change with a stated trade-off, and
should be argued as such — not as a correctness fix.

## Reproducing this without the harness

The probe page and script were deleted with the branch (they were a throwaway Vite entry plus a
Playwright `evaluate`). To rebuild: a Vite page rendering `ChordProRenderer` twice with the fixtures
above; the previous renderer is `git show 2317780:src/ui/patterns/ChordProRenderer.jsx`, which must
sit in the same directory for its `../../domain/...` import to resolve. Then measure the three
metrics as defined. Start Vite with `--host 127.0.0.1` — without it, Playwright gets
`ERR_CONNECTION_REFUSED`.

## Risks

- The measurements are one browser (Chromium) and the system font. Chord widths differ slightly in
  Firefox/WebKit, but the comparison is *relative* and the mechanism (column width = max of the two)
  is font independent: a wider font moves both sides the same way.
- The fixture set covers one-letter syllables, word-start chords, a wrapped line and degree mode. A
  layout that fails only on a shape outside those would not be caught here — but `main`'s mechanism
  has no per-shape branch to fail.
