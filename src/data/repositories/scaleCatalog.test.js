import { beforeEach, expect, it, vi } from 'vitest'
import { fetchScales, findScaleByName, resetScaleCache } from './scaleCatalog.js'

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
