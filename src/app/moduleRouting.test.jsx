import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { MODULE_KEYS, normalizeModuleState } from '../domain/modules/moduleState.js'
import { ModuleRouter, ModuleStateContext, gateModuleRoutes } from './moduleRouting.jsx'
import { NAV_CARDS, filterModuleNav } from './moduleNavigation.js'

const links = MODULE_KEYS.map((moduleKey) => ({ href: `/test/${moduleKey}`, moduleKey }))
const fixtureCards = [{ label: 'Modules', links }]
const routes = [{
  path: '/',
  children: [
    { path: '*', element: <p>Route unavailable</p> },
    { path: 'songs', element: <p>Repertoire page</p> },
    { path: 'setlists/:id/stage', element: <p>Stage page</p> },
    ...links.map(({ href, moduleKey }) => ({ path: href, moduleKey, element: <p>{moduleKey} page</p> })),
  ],
}]

function renderRoute(state, path) {
  return renderToStaticMarkup(
    <ModuleStateContext.Provider value={state}>
      <MemoryRouter initialEntries={[path]}><ModuleRouter table={routes} /></MemoryRouter>
    </ModuleStateContext.Provider>,
  )
}

function visibleLinks(cards, state) {
  return filterModuleNav(cards, state).flatMap(({ links }) => links.map(({ href }) => href))
}

const allOff = Object.fromEntries(MODULE_KEYS.map((key) => [key, false]))

describe('module gate at the route and navigation boundaries', () => {
  it.each(MODULE_KEYS)('gates %s for both settings', (key) => {
    const path = `/test/${key}`
    for (const enabled of [false, true]) {
      const state = normalizeModuleState({ [key]: enabled })
      expect(visibleLinks(fixtureCards, state).includes(path)).toBe(enabled)
      expect(renderRoute(state, path)).toBe(enabled ? `<p>${key} page</p>` : '<p>Route unavailable</p>')
    }
  })

  it('preserves all existing destinations in order, and core routes with every module off', () => {
    const expected = [
      '/', '/songs', '/library', '/setlists', '/gigs', '/rehearsals', '/bandmates',
      '/organizations', '/services', '/moderation', '/feedback-triage', '/notifications', '/settings', '/settings/storage',
    ]
    for (const state of [null, normalizeModuleState({}), allOff]) {
      // CardNav rebuilds its animation when the items reference changes.
      expect(filterModuleNav(NAV_CARDS, state)).toBe(NAV_CARDS)
    }
    expect(visibleLinks(NAV_CARDS, normalizeModuleState({}))).toEqual(expected)
    expect(visibleLinks(NAV_CARDS, allOff)).toEqual(expected)
    expect(renderRoute(allOff, '/songs')).toBe('<p>Repertoire page</p>')
    expect(renderRoute(allOff, '/setlists/123/stage')).toBe('<p>Stage page</p>')
  })

  it('keeps core usable without org state while withholding tagged routes and links', () => {
    const path = links[0].href
    expect(filterModuleNav(fixtureCards, null)).toEqual([])
    expect(renderRoute(null, path)).toBe('<p>Route unavailable</p>')
    expect(renderRoute(null, '/songs')).toBe('<p>Repertoire page</p>')
  })
})

it('removes disabled branches before loaders and actions run', async () => {
  const loader = vi.fn(() => null)
  const action = vi.fn(() => null)
  const branch = { path: '/school', moduleKey: 'education', children: [{ path: 'classes', loader, action }] }
  for (const state of [null, allOff, normalizeModuleState({})]) {
    const router = createMemoryRouter(gateModuleRoutes([branch, { path: '*' }], state), {
      initialEntries: ['/school/classes'],
    })
    expect(router.state.matches.at(-1).route.path).toBe(state?.education ? 'classes' : '*')
    expect(loader).toHaveBeenCalledTimes(state?.education ? 1 : 0)
    await router.navigate('/school/classes', { formMethod: 'post', formData: new FormData() })
    expect(action).toHaveBeenCalledTimes(state?.education ? 1 : 0)
    router.dispose()
  }
})
