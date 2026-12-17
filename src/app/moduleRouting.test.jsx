import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, useRoutes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { MODULE_KEYS, normalizeModuleState } from '../domain/modules/moduleState.js'
import { ModuleStateContext, gateModuleRoutes } from './moduleRouting.jsx'
import { NAV_CARDS, filterModuleNav } from './moduleNavigation.js'

const links = MODULE_KEYS.map((moduleKey) => ({ href: `/test/${moduleKey}`, moduleKey }))
const fixtureCards = [{ label: 'Modules', links }]
const routes = [{
  path: '/',
  children: [
    { path: 'songs', element: <p>Repertoire page</p> },
    { path: 'setlists/:id/stage', element: <p>Stage page</p> },
    ...links.map(({ href, moduleKey }) => ({ path: href, moduleKey, element: <p>{moduleKey} page</p> })),
  ],
}]

function Match() {
  return useRoutes(gateModuleRoutes(routes, <p>Route unavailable</p>))
}

function renderRoute(state, path) {
  return renderToStaticMarkup(
    <ModuleStateContext.Provider value={state}>
      <MemoryRouter initialEntries={[path]}><Match /></MemoryRouter>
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
