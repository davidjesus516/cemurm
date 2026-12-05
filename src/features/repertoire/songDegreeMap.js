// Degree map builder — derives roman-numeral strings for every unique chord
// in a parsed ChordPro song, resolved against the song's key context.
// The concrete chart is ALWAYS canonical; degrees are a derived view only
// (see src/domain/music/degreeResolver.js).

import { resolveDegree } from '../../domain/music/degreeResolver.js'

// A map is valid only for the exact render model that produced it. Keeping
// an old resolution in state must not expose its numerals on a new chart.
export function selectSongDegreeMap(resolution, model) {
  return resolution && resolution.model === model ? resolution.map : null
}

/**
 * Build a map of concrete chord string → roman numeral string for every
 * unique chord across all sections, resolved against the song's key.
 * Chords that cannot be resolved (unknown key, non-scale roots, etc.)
 * are omitted; a song without a key yields an empty map.
 *
 * Callers must pass the model they RENDER, not the parsed one: with a capo
 * or a transpose the chords on screen are the transposed ones, so a map
 * keyed by the parsed chords matches nothing.
 *
 * @param {object | null | undefined} parsed - parsed ChordPro ({ key, sections })
 * @returns {Promise<Record<string, string>>}
 */
export async function buildSongDegreeMap(parsed) {
  if (!parsed?.key) return {}

  const chords = new Set()
  for (const section of parsed.sections ?? []) {
    for (const line of section.lines ?? []) {
      for (const c of line.chords ?? []) {
        if (typeof c?.chord === 'string' && c.chord.length > 0) chords.add(c.chord)
      }
    }
  }

  const resolved = await Promise.all(
    [...chords].map(async (chord) => [chord, await resolveDegree(parsed.key, chord)]),
  )

  /** @type {Record<string, string>} */
  const map = {}
  for (const [chord, numeral] of resolved) {
    if (numeral) map[chord] = numeral
  }
  return map
}
