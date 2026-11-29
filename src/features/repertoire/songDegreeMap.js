// Degree map builder — derives roman-numeral strings for every unique chord
// in a parsed ChordPro song, resolved against the song's key context.
// The concrete chart is ALWAYS canonical; degrees are a derived view only
// (see src/domain/music/degreeResolver.js).

import { resolveDegree } from '../../domain/music/degreeResolver.js'

/**
 * @param {string} chord
 * @returns {boolean}
 */
function isChord(chord) {
  return typeof chord === 'string' && chord.length > 0
}

/**
 * Build a map of concrete chord string → roman numeral string for every
 * unique chord across all sections, resolved against the song's key.
 * Chords that cannot be resolved (unknown key, non-scale roots, etc.)
 * are omitted; a song without a key yields an empty map.
 *
 * @param {object | null | undefined} parsed - parsed ChordPro ({ key, sections })
 * @returns {Promise<Record<string, string>>}
 */
export async function buildSongDegreeMap(parsed) {
  if (!parsed?.key) return {}

  // Collect all unique chords from all sections.
  const allChords = new Set()
  for (const section of parsed.sections ?? []) {
    for (const line of section.lines ?? []) {
      for (const c of line.chords ?? []) {
        if (isChord(c?.chord)) allChords.add(c.chord)
      }
    }
  }

  const map = {}
  for (const chord of allChords) {
    const numeral = await resolveDegree(parsed.key, chord)
    if (numeral) map[chord] = numeral
  }
  return map
}
