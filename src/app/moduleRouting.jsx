import { createContext, useContext, useEffect, useState } from 'react'
import { isModuleEnabled } from '../domain/modules/moduleState.js'

import { NAV_CARDS, filterModuleNav } from './moduleNavigation.js'

const unscoped = { modules: null, nav: filterModuleNav(NAV_CARDS, null) }
export const ModuleStateContext = createContext(unscoped.modules)
export const ModuleNavContext = createContext(unscoped.nav)

// The caller keys this provider by organization and user, so a change starts
// with no module state rather than briefly rendering the previous org's pages.
// eslint-disable-next-line react/prop-types
export function ModuleStateProvider({ orgId, children }) {
  const [state, setState] = useState(unscoped)

  useEffect(() => {
    if (!orgId) return
    let current = true
    import('../data/repositories/orgModules.js')
      .then(({ getOrgModules }) => current ? getOrgModules(orgId) : null)
      .then((modules) => {
        if (current) setState({ modules, nav: filterModuleNav(NAV_CARDS, modules) })
      })
      .catch(() => { if (current) setState(unscoped) })
    return () => { current = false }
  }, [orgId])

  return (
    <ModuleStateContext.Provider value={state.modules}>
      <ModuleNavContext.Provider value={state.nav}>{children}</ModuleNavContext.Provider>
    </ModuleStateContext.Provider>
  )
}

function ModuleRoute({ moduleKey, fallback, children }) {
  const state = useContext(ModuleStateContext)
  return state && isModuleEnabled(state, moduleKey) ? children : fallback
}

// Wrap only tagged elements. Matching stays static, but a blocked element
// never mounts (and React.lazy never requests its page chunk).
export function gateModuleRoutes(routes, fallback) {
  return routes.map((route) => {
    const branch = route.children ? { ...route, children: gateModuleRoutes(route.children, fallback) } : route
    if (route.moduleKey === undefined) return branch
    return {
      ...branch,
      element: <ModuleRoute moduleKey={route.moduleKey} fallback={fallback}>{route.element}</ModuleRoute>,
    }
  })
}
