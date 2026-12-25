import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supabase } from '../supabase.js'
import { getOrgModules, toggleOrgModule } from './orgModules.js'

vi.mock('../supabase.js', () => ({ supabase: { rpc: vi.fn() } }))

const allEnabled = {
  education: true,
  sessions: true,
  materials: true,
  observations: true,
  inventory: true,
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('getOrgModules', () => {
  it.each([null, [], {}])('defaults an absent module state (%j) to all enabled', async (data) => {
    supabase.rpc.mockResolvedValueOnce({ data, error: null })

    await expect(getOrgModules('org-a')).resolves.toEqual(allEnabled)
    expect(supabase.rpc.mock.calls).toEqual([['get_org_modules', { p_org_id: 'org-a' }]])
  })

  it('normalizes RPC rows, preserving disabled modules and ignoring unknown keys', async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: [
        { module_key: 'education', enabled: false, disabled_at: '2026-01-01' },
        { module_key: 'sessions', enabled: true, disabled_at: null },
        { module_key: 'future_module', enabled: false },
      ],
      error: null,
    })

    await expect(getOrgModules('org-a')).resolves.toEqual({ ...allEnabled, education: false })
    expect(supabase.rpc.mock.calls).toEqual([['get_org_modules', { p_org_id: 'org-a' }]])
  })

  it('normalizes record payloads without losing false values', async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: { inventory: false, sessions: true, future_module: false },
      error: null,
    })

    await expect(getOrgModules('org-a')).resolves.toEqual({ ...allEnabled, inventory: false })
    expect(supabase.rpc.mock.calls).toEqual([['get_org_modules', { p_org_id: 'org-a' }]])
  })

  it('requests each organization separately and does not share normalized state', async () => {
    supabase.rpc
      .mockResolvedValueOnce({ data: [{ module_key: 'inventory', enabled: false }], error: null })
      .mockResolvedValueOnce({ data: [], error: null })

    const first = await getOrgModules('org-a')
    const second = await getOrgModules('org-b')

    expect(first).toEqual({ ...allEnabled, inventory: false })
    expect(second).toEqual(allEnabled)
    expect(first).not.toBe(second)
    expect(supabase.rpc.mock.calls).toEqual([
      ['get_org_modules', { p_org_id: 'org-a' }],
      ['get_org_modules', { p_org_id: 'org-b' }],
    ])
  })
})

describe('toggleOrgModule', () => {
  it.each([true, false])('forwards enable=%s verbatim and resolves without a value', async (enable) => {
    supabase.rpc.mockResolvedValueOnce({ data: { enabled: enable }, error: null })

    await expect(toggleOrgModule('org-b', 'inventory', enable)).resolves.toBeUndefined()
    expect(supabase.rpc.mock.calls).toEqual([
      ['toggle_org_module', { p_org_id: 'org-b', p_module_key: 'inventory', p_enable: enable }],
    ])
  })
})

const operations = [
  ['getOrgModules', () => getOrgModules('org-a'), ['get_org_modules', { p_org_id: 'org-a' }]],
  ['toggleOrgModule', () => toggleOrgModule('org-a', 'sessions', false), [
    'toggle_org_module', { p_org_id: 'org-a', p_module_key: 'sessions', p_enable: false },
  ]],
]

for (const [name, invoke, call] of operations) {
  describe(`${name} error mapping`, () => {
    for (const delivery of ['response', 'rejection']) {
      it.each(['not authorized', 'org not found', 'unknown module', 'module disabled'])(
        `preserves the exact contract error "%s" from a transport ${delivery}`,
        async (message) => {
          const error = new Error(message)
          if (delivery === 'response') supabase.rpc.mockResolvedValueOnce({ data: null, error })
          else supabase.rpc.mockRejectedValueOnce(error)

          await expect(invoke()).rejects.toBe(error)
          expect(supabase.rpc.mock.calls).toEqual([call])
        },
      )

      it(`sanitizes unexpected errors from a transport ${delivery}`, async () => {
        const error = new Error('permission denied for table organization_modules')
        if (delivery === 'response') supabase.rpc.mockResolvedValueOnce({ data: null, error })
        else supabase.rpc.mockRejectedValueOnce(error)

        await expect(invoke()).rejects.toEqual(new Error('Something went wrong. Please try again.'))
        expect(supabase.rpc.mock.calls).toEqual([call])
      })
    }
  })
}
