import { beforeEach, expect, it, vi } from 'vitest'
import { fetchScales, findScaleByName, resetScaleCache } from './scaleCatalog.js'
import { buildSongDegreeMap } from '../../features/repertoire/songDegreeMap.js'

const { order } = vi.hoisted(() => ({ order: vi.fn() }))
vi.mock('../supabase.js', () => ({
  supabase: { from: () => ({ select: () => ({ order }) }) },
}))

const scales = [
  { name: 'Pentatonic Minor', aliases: [] },
  { name: 'Natural Minor', aliases: ['Aeolian'] },
]

beforeEach(() => {
  order.mockReset().mockResolvedValue({ data: scales })
  resetScaleCache()
})

it('prefers natural minor for an unqualified minor key', async () => {
  expect(await findScaleByName('minor')).toBe(scales[1])
})

it('retries failures but reuses a successful catalog', async () => {
  order.mockResolvedValueOnce({ error: new Error('Offline') })
  expect(await fetchScales()).toEqual([])
  expect(await fetchScales()).toBe(scales)
  expect(await fetchScales()).toBe(scales)
  expect(order).toHaveBeenCalledTimes(2)
})

it('shares one cold catalog request across chords and simultaneous callers', async () => {
  const major = { id: 'major', name: 'Major', aliases: [], intervals: [0, 2, 4, 5, 7, 9, 11] }
  order.mockResolvedValue({ data: [major] })
  const chart = { key: 'C', sections: [{ lines: [{ chords: ['C', 'F', 'G', 'Am'].map((chord) => ({ chord })) }] }] }

  const [map, catalog] = await Promise.all([buildSongDegreeMap(chart), fetchScales()])

  expect(map).toEqual({ C: 'I', F: 'IV', G: 'V', Am: 'vi' })
  expect(catalog).toEqual([major])
  expect(order).toHaveBeenCalledTimes(1)
})

it('does not repopulate the cache with a request invalidated by reset', async () => {
  let release
  order.mockReturnValueOnce(new Promise((resolve) => { release = resolve }))
  const previous = fetchScales()
  await vi.waitFor(() => expect(order).toHaveBeenCalledTimes(1))
  resetScaleCache()
  expect(await fetchScales()).toBe(scales)
  release({ data: [{ name: 'Old catalog', aliases: [] }] })
  await previous
  expect(await fetchScales()).toBe(scales)
  expect(order).toHaveBeenCalledTimes(2)
})

it('shares a rejected request and retries successfully', async () => {
  let reject
  order.mockReturnValueOnce(new Promise((_, fail) => { reject = fail }))
  const first = fetchScales()
  const second = findScaleByName('Natural Minor')
  await vi.waitFor(() => expect(order).toHaveBeenCalledTimes(1))
  reject(new Error('Offline'))
  expect(await first).toEqual([])
  expect(await second).toBeNull()
  expect(await fetchScales()).toBe(scales)
  expect(order).toHaveBeenCalledTimes(2)
})

for (const failed of [false, true]) {
  it(`preserves newer pending request after stale ${failed ? 'failure' : 'success'}`, async () => {
    let finishOld
    let finishNew
    order
      .mockReturnValueOnce(new Promise((resolve) => { finishOld = resolve }))
      .mockReturnValueOnce(new Promise((resolve) => { finishNew = resolve }))
    const old = fetchScales()
    await vi.waitFor(() => expect(order).toHaveBeenCalledTimes(1))
    resetScaleCache()
    const current = fetchScales()
    await vi.waitFor(() => expect(order).toHaveBeenCalledTimes(2))
    finishOld(failed
      ? { error: new Error('Offline') }
      : { data: [{ name: 'Stale', aliases: [] }] })
    await old
    const joined = fetchScales()
    finishNew({ data: scales })
    expect(await current).toBe(scales)
    expect(await joined).toBe(scales)
    expect(await fetchScales()).toBe(scales)
    expect(order).toHaveBeenCalledTimes(2)
  })
}
