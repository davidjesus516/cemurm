import { isValidElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { matchRoutes, Navigate, Outlet } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import '../../../app/router.jsx'
import { ModuleRouter, gateModuleRoutes } from '../../../app/moduleRouting.jsx'
import { RequireAuth, RequireGuardianConsent } from '../../../app/providers/AuthGuards.jsx'
import { RequireOrgOwner } from '../../../app/providers/RequireOrgOwner.jsx'
import { getMyOrganizations } from '../../../data/repositories/orgRepertoire.js'
import { getOrgModules, toggleOrgModule } from '../../../data/repositories/orgModules.js'
import OrganizationModuleSettings from './OrganizationModuleSettings.jsx'

const router = vi.hoisted(() => ({}))
vi.mock('react-router-dom', async (original) => ({
  ...await original(), createBrowserRouter: (routes) => { router.routes = routes },
}))
vi.mock('../../../app/moduleRouting.jsx', async original => ({ ...await original(), useModuleSelection: () => null }))
vi.mock('../../../app/AppLayout.jsx', () => ({ default: () => null }))
vi.mock('../../../routes/Router', () => ({ Router: [] }))
vi.mock('../../../data/supabase.js', () => ({
  supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: {} } }) } },
}))
vi.mock('../../../app/providers/useAuth.jsx', () => ({ useAuth: () => ({ user: { id: 'account' } }) }))
vi.mock('../../../data/repositories/orgRepertoire.js', () => ({ getMyOrganizations: vi.fn() }))
vi.mock('../../../data/repositories/orgModules.js', () => ({ getOrgModules: vi.fn(), toggleOrgModule: vi.fn() }))

// Node-only driver: run the component's real handlers/effects without a DOM or renderer dependency.
let hooks
vi.mock('react', async (original) => ({
  ...await original(),
  useState: (initial) => hooks.state(initial),
  useRef: (initial) => hooks.ref(initial),
  useEffect: (effect, deps) => hooks.effect(effect, deps),
}))

function driver(Component) {
  const slots = []
  return {
    render() {
      let index = 0
      const effects = []
      hooks = {
        state(initial) {
          const i = index++
          slots[i] ??= { value: initial }
          return [slots[i].value, (value) => { slots[i].value = value }]
        },
        ref(initial) { return slots[index++] ??= { current: initial } },
        effect(effect, deps) {
          const i = index++
          if (deps.some((value, j) => value !== slots[i]?.deps[j]) || !slots[i]) {
            effects.push(() => {
              slots[i]?.cleanup?.()
              slots[i] = { deps, cleanup: effect() }
            })
          }
        },
      }
      const tree = Component()
      effects.forEach((run) => run())
      return tree
    },
  }
}

const membership = (role, status = 'active') => ({ orgId: role, org: { name: role }, role, status })
const owner = membership('org_owner')
const initial = { education: true, sessions: true, materials: true, observations: false, inventory: true }
const flush = async () => { await Promise.resolve(); await Promise.resolve() }

function nodes(tree, type) {
  if (Array.isArray(tree)) return tree.flatMap((child) => nodes(child, type))
  if (!isValidElement(tree)) return []
  return tree.type === type ? [tree.props] : nodes(tree.props.children, type)
}

function ownerGuard(path) {
  const shell = matchRoutes(router.routes, path).at(-1).route.element
  expect(shell.type).toBe(ModuleRouter)
  const visible = gateModuleRoutes(shell.props.table, null)
  const branch = matchRoutes(visible, path).map(({ route }) => route)
  expect(branch.at(-1).path).toBe(path === '/dashboard' ? 'dashboard' : path)
  expect(branch.slice(-4, -1).map(({ element }) => element.props.children?.type ?? element.type))
    .toEqual([RequireAuth, RequireGuardianConsent, RequireOrgOwner])
  return branch.at(-2).element.type
}

async function openPanel(orgIds = [owner.orgId]) {
  const account = OrganizationModuleSettings()
  expect(account.key).toBe('account')
  const panel = driver(account.type)
  const reads = getOrgModules.mock.calls.length
  panel.render()
  await flush()
  const picker = nodes(panel.render(), 'select')[0]
  expect(picker.value).toBe('')
  expect(nodes(picker.children, 'option').map(({ value }) => value)).toEqual(['', ...orgIds])
  expect(getOrgModules).toHaveBeenCalledTimes(reads)
  picker.onChange({ target: { value: owner.orgId } })
  panel.render()
  await flush()
  return panel
}

beforeEach(() => {
  getMyOrganizations.mockReset().mockResolvedValue([owner, membership('org_admin'), membership('branch_admin')])
  getOrgModules.mockReset().mockResolvedValue(initial)
  toggleOrgModule.mockReset()
})

it.each([owner, membership('org_admin'), membership('branch_admin'), membership('org_owner', 'former'), null])(
  'uses the existing owner gate at the settings URL for %j', async (row) => {
    const Guard = ownerGuard('/settings/organization')
    getMyOrganizations.mockResolvedValue(row ? [row] : [])
    const gate = driver(Guard)
    expect(gate.render()).toBeNull()
    await flush()
    const result = gate.render()
    expect(result.type).toBe(row === owner ? Outlet : Navigate)
    if (row !== owner) expect(result.props).toEqual({ to: '/', replace: true })
    expect(getOrgModules).not.toHaveBeenCalled()
    expect(toggleOrgModule).not.toHaveBeenCalled()
  },
)

it('preserves the dashboard owner route', () => expect(ownerGuard('/dashboard')).toBe(RequireOrgOwner))

it.each([{ rows: [owner] }, { rows: [] }])('retries only membership reads after failure and recovers with %j', async ({ rows }) => {
  const retryRead = Promise.withResolvers()
  getMyOrganizations.mockRejectedValueOnce(new Error('Membership read failed'))
    .mockReturnValueOnce(retryRead.promise)
    .mockResolvedValueOnce(rows)
  const panel = driver(OrganizationModuleSettings().type)
  expect(renderToStaticMarkup(panel.render())).toBe('<p role="status">Loading organizations…</p>')
  await flush()
  expect(nodes(panel.render(), 'p').find(({ role }) => role === 'alert').children).toBe('Membership read failed')
  const retry = nodes(panel.render(), 'button')[0]
  expect(retry).toMatchObject({ type: 'button', children: 'Retry loading organizations' })
  expect(retry.className).toContain('focus-visible:outline-2')
  expect(retry.className).toContain('min-h-12')
  retry.onClick()
  expect(renderToStaticMarkup(panel.render())).toBe('<p role="status">Loading organizations…</p>')
  expect(getMyOrganizations).toHaveBeenCalledTimes(2)
  retryRead.reject(new Error('Still unavailable'))
  await flush()
  expect(nodes(panel.render(), 'p').find(({ role }) => role === 'alert').children).toBe('Still unavailable')
  nodes(panel.render(), 'button')[0].onClick()
  expect(renderToStaticMarkup(panel.render())).toBe('<p role="status">Loading organizations…</p>')
  await flush()
  const recovered = panel.render()
  expect(nodes(recovered, 'p').filter(({ role }) => role === 'alert')).toEqual([])
  expect(nodes(recovered, 'button')).toEqual([])
  if (rows.length) {
    const picker = nodes(recovered, 'select')[0]
    expect(picker.value).toBe('')
    expect(nodes(picker.children, 'option').map(({ value }) => value)).toEqual(['', owner.orgId])
  } else {
    expect(renderToStaticMarkup(recovered)).toBe('<p>No active organization ownership found.</p>')
  }
  expect(getMyOrganizations.mock.calls).toEqual([[], [], []])
  expect(getOrgModules).not.toHaveBeenCalled()
  expect(toggleOrgModule).not.toHaveBeenCalled()
})

it('reads five real states, serializes toggles, and reloads the saved state', async () => {
  let stored = initial
  getOrgModules.mockImplementation(async () => stored)
  const panel = await openPanel()
  const inputs = () => nodes(panel.render(), 'input')
  expect(renderToStaticMarkup(panel.render())).toContain('Organization modules')
  expect(inputs().map(({ name, checked }) => [name, checked])).toEqual(Object.entries(initial))
  const toggle = () => inputs().find(({ name }) => name === 'inventory')
  for (const checked of [false, true, false]) {
    const write = Promise.withResolvers()
    toggleOrgModule.mockImplementationOnce(async (_orgId, key, enabled) => {
      await write.promise
      stored = { ...stored, [key]: enabled }
    })
    const calls = toggleOrgModule.mock.calls.length
    const action = toggle().onChange({ target: { checked } })
    expect(toggle()).toMatchObject({ disabled: true, checked: !checked })
    await toggle().onChange({ target: { checked } })
    expect(toggleOrgModule).toHaveBeenCalledTimes(calls + 1)
    expect(toggleOrgModule).toHaveBeenLastCalledWith(owner.orgId, 'inventory', checked)
    write.resolve()
    await action
    expect(inputs().map(({ checked }) => checked)).toEqual([true, true, true, false, checked])
    expect(getOrgModules).toHaveBeenCalledTimes(calls + 2)
  }
  expect(nodes((await openPanel()).render(), 'input').at(-1).checked).toBe(false)
})

it('ignores a late read after the owner selects another organization', async () => {
  const second = { ...owner, orgId: 'second', org: { name: 'Second org' } }
  getMyOrganizations.mockResolvedValueOnce([owner, second])
  const late = Promise.withResolvers()
  getOrgModules.mockReturnValueOnce(late.promise).mockResolvedValueOnce({ ...initial, education: false })
  const panel = await openPanel([owner.orgId, second.orgId])
  expect(nodes(panel.render(), 'input')).toEqual([])
  nodes(panel.render(), 'select')[0].onChange({ target: { value: second.orgId } })
  panel.render()
  await flush()
  late.resolve(initial)
  await flush()
  expect(nodes(panel.render(), 'input')[0].checked).toBe(false)
  expect(getOrgModules.mock.calls).toEqual([[owner.orgId], [second.orgId]])
})

it('shows stale-owner rejection verbatim, without replacing the confirmed state', async () => {
  const panel = await openPanel()
  toggleOrgModule.mockRejectedValue({ message: 'not authorized' })
  await nodes(panel.render(), 'input')[0].onChange({ target: { checked: false } })
  expect(renderToStaticMarkup(panel.render())).toContain('role="alert">not authorized</p>')
  expect(nodes(panel.render(), 'input').map(({ checked }) => checked)).toEqual(Object.values(initial))
  expect(getOrgModules).toHaveBeenCalledTimes(1)
})

it.each(['Read failed', 'Response lost'])('withholds the snapshot until read-only retry: %s', async failure => {
  const panel = await openPanel()
  let stored = initial
  getOrgModules.mockImplementation(async () => stored)
  toggleOrgModule.mockImplementation(async (_, key, enabled) => {
    stored = { ...stored, [key]: enabled }
    if (failure === 'Response lost') throw new Error(failure)
  })
  if (failure === 'Read failed') getOrgModules.mockRejectedValueOnce(new Error(failure))
  await nodes(panel.render(), 'input')[0].onChange({ target: { checked: false } })
  expect(nodes(panel.render(), 'input')).toEqual([])
  expect(renderToStaticMarkup(panel.render())).toContain(failure)
  nodes(panel.render(), 'button')[0].onClick()
  panel.render()
  await flush()
  expect(nodes(panel.render(), 'input')[0].checked).toBe(false)
  expect(toggleOrgModule).toHaveBeenCalledTimes(1)
})
