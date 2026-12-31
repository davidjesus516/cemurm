import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useRoutes } from 'react-router-dom'
import { isModuleEnabled } from '../domain/modules/moduleState.js'
import { NAV_CARDS, filterModuleNav } from './moduleNavigation.js'

const unscoped = { modules: null, nav: filterModuleNav(NAV_CARDS, null) }
export const ModuleStateContext = createContext(unscoped.modules)
export const ModuleNavContext = createContext(unscoped.nav)

const SelectionContext = createContext(null)
export const useModuleSelection = () => useContext(SelectionContext)

const fetchModules = async id => (await import('../data/repositories/orgModules.js')).getOrgModules(id)

// eslint-disable-next-line react/prop-types
export function ModuleStateProvider({ orgId, userId, ...props }) {
  const id = userId && orgId
  return <Scope key={JSON.stringify([userId, id])} userId={userId} orgId={id} {...props} />
}

// eslint-disable-next-line react/prop-types
function Scope({ userId, orgId, children, load = fetchModules }) {
  const [state, setState] = useState(unscoped)

  const [selected, setSelected] = useState('')
  const latest = useRef(null)
  const pending = useRef(new Map())

  // A pinned shell never adopts another organization's settings. Otherwise
  // the explicit picker selection lasts for this account and this tab only.
  const begin = useCallback(id => {
    if (!userId || (orgId && id !== orgId)) return () => {}
    const ticket = {}
    latest.current = ticket
    setSelected(id)
    setState(unscoped)
    return modules => {
      if (latest.current === ticket && modules) {
        setState({ modules, nav: filterModuleNav(NAV_CARDS, modules) })
      }
    }
  }, [userId, orgId])

  useEffect(() => {
    if (!orgId) return
    const publish = begin(orgId)
    let current = true
    let timer
    async function read(attempt = 0) {
      let modules
      try {
        modules = await load(orgId)
      } catch (error) {
        if (current && attempt < 3 && !['not authorized', 'org not found'].includes(error?.message)) {
          timer = setTimeout(() => read(attempt + 1), 1000 * 2 ** attempt)
        }
        return
      }
      if (current) publish(modules)
    }
    read()
    return () => { current = false; clearTimeout(timer) }
  }, [orgId, load, begin])

  return (
    <SelectionContext.Provider value={{ selected, begin, pending }}>
      <ModuleStateContext.Provider value={state.modules}>
        <ModuleNavContext.Provider value={state.nav}>{children}</ModuleNavContext.Provider>
      </ModuleStateContext.Provider>
    </SelectionContext.Provider>
  )
}

// Exclude the entire branch before matching, including its loaders and actions.
export function gateModuleRoutes(routes, state) {
  return routes.flatMap((route) => {
    if (route.moduleKey !== undefined && (!state || !isModuleEnabled(state, route.moduleKey))) return []
    return route.children ? { ...route, children: gateModuleRoutes(route.children, state) } : route
  })
}

// Keep the router mounted while flags resolve so core pages retain drafts.
export function ModuleRouter({ table }) {
  return useRoutes(gateModuleRoutes(table, useContext(ModuleStateContext)))
}
