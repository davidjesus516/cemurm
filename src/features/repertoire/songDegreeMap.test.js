import { describe, expect, it, vi } from 'vitest'

// Node-environment test: no Supabase. Stub the scale catalog with a plain
// Major scale so real degree resolution runs against a known tertian context.
vi.mock('../../data/repositories/scaleCatalog.js', () => ({
  findScaleByName: vi.fn(async () => ({
    id: 'major',
    name: 'Major',
    aliases: [],
    intervals: [0, 2, 4, 5, 7, 9, 11],
    parent_scale_id: null,
    rotation: 0,
    cardinality: 7,
  })),
}))

import { transposeParsed } from '../../domain/music/transpose.js'
import { buildSongDegreeMap, selectSongDegreeMap } from './songDegreeMap.js'

const gChart = {
  key: 'G',
  sections: [
    { lines: [{ chords: [{ chord: 'G' }, { chord: 'D' }] }] },
    { lines: [{ chords: [{ chord: 'Em' }, { chord: 'C' }] }] },
  ],
}

// The map is keyed by the chords that are RENDERED. Building it from the parsed
// model is the second half of the bug this module fixes: with a capo or a
// transpose, a map keyed by the parsed chords matched nothing on screen.
// The other half — the effect keeping a stale `null` after `degreeView` is
// toggled — lives in SongDetail's effect and needs a DOM environment to
// reproduce; this suite runs in node, so it is not covered here.
describe('buildSongDegreeMap', () => {
  it('resolves a G chart transposed +2 against the transposed render model', async () => {
    const transposed = transposeParsed(gChart, 2)

    const map = await buildSongDegreeMap(transposed)

    expect(map).toEqual({ A: 'I', E: 'V', 'F#m': 'vi', D: 'IV' })
  })

  it('resolves every rendered chord', async () => {
    const transposed = transposeParsed(gChart, 2)
    const rendered = transposed.sections.flatMap((s) =>
      s.lines.flatMap((l) => l.chords.map((c) => c.chord)),
    )

    const map = await buildSongDegreeMap(transposed)

    expect(rendered.length).toBeGreaterThan(0)
    for (const chord of rendered) {
      expect(map[chord]).toBeTruthy()
    }
  })

  it('returns an empty map for a song without a key', async () => {
    const map = await buildSongDegreeMap({ key: '', sections: gChart.sections })
    expect(map).toEqual({})
  })

  it('returns an empty map for a missing song', async () => {
    expect(await buildSongDegreeMap(null)).toEqual({})
  })
})

describe('selectSongDegreeMap', () => {
  it('hides the previous key context until the current model has resolved', async () => {
    const cChart = { ...gChart, key: 'C' }
    const oldResolution = { model: cChart, map: await buildSongDegreeMap(cChart) }
    const currentResolution = { model: gChart, map: await buildSongDegreeMap(gChart) }

    expect(oldResolution.map.G).toBe('V')
    expect(selectSongDegreeMap(oldResolution, cChart)).toBe(oldResolution.map)
    expect(selectSongDegreeMap(oldResolution, gChart)).toBeNull()
    expect(selectSongDegreeMap(currentResolution, gChart).G).toBe('I')
    expect(selectSongDegreeMap(null, gChart)).toBeNull()
  })
})
