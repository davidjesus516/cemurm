import { useEffect, useRef, useState } from 'react'
import { useModuleSelection } from '../../../app/moduleRouting.jsx'
import { useAuth } from '../../../app/providers/useAuth.jsx'
import { isOrgOwner } from '../../../app/providers/orgOwner.js'
import { getMyOrganizations } from '../../../data/repositories/orgRepertoire.js'
import { getOrgModules, toggleOrgModule } from '../../../data/repositories/orgModules.js'
import { MODULE_KEYS } from '../../../domain/modules/moduleState.js'

const control = 'min-h-12 rounded-md bg-cem-surface px-3 text-base text-cem-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cem-text'

export default function OrganizationModuleSettings() {
  const { user } = useAuth()
  // An account change discards the selection, confirmed state, and pending feedback.
  return user?.id ? <AccountModuleSettings key={user.id} /> : null
}

function AccountModuleSettings() {
  const { selected, begin, pending: outstanding } = useModuleSelection() ?? {}
  const initialOrg = useRef(selected)
  const [owners, setOwners] = useState(null)
  const [membershipError, setMembershipError] = useState('')
  const [membershipAttempt, setMembershipAttempt] = useState(0)
  const [orgId, setOrgId] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [modules, setModules] = useState(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const scope = useRef(null)
  const writing = useRef(false)

  useEffect(() => {
    let active = true
    getMyOrganizations().then((rows) => {
      if (!active) return
      const owned = rows.filter((row) => isOrgOwner([row]))
      setOwners(owned)
      if (owned.some(row => row.orgId === initialOrg.current)) setOrgId(initialOrg.current)
      else if (initialOrg.current) begin?.('')
    }).catch((err) => {
      if (active) setMembershipError(err.message)
    })
    return () => { active = false }
  }, [begin, membershipAttempt])

  useEffect(() => {
    if (!orgId) return
    const request = {}
    scope.current = request
    const publish = begin?.(orgId)
    async function read() {
      // Returning to settings during a save must not read its pre-write value.
      if (outstanding?.current.has(orgId)) await outstanding.current.get(orgId)
      // Shell publication outlives the panel; its ticket rejects stale results.
      const state = await getOrgModules(orgId)
      publish?.(state)
      if (scope.current === request) setModules(state)
    }
    read().catch((err) => {
      if (scope.current === request) setError(err.message)
    })
    return () => { scope.current = null }
  }, [orgId, attempt, begin, outstanding])

  function selectOrganization(event) {
    const id = event.target.value
    if (writing.current || id === orgId) return
    scope.current = null
    setModules(null)
    setError('')
    begin?.(id)
    setOrgId(id)
  }

  async function changeModule(key, enabled) {
    const request = scope.current
    if (!request || !modules || writing.current || modules[key] === enabled) return
    writing.current = true
    setPending(true)
    setError('')
    const publish = begin?.(orgId)
    let wrote = false
    try {
      const write = toggleOrgModule(orgId, key, enabled)
      const writes = outstanding?.current
      writes?.set(orgId, write.then(() => writes.delete(orgId), () => writes.delete(orgId)))
      await write
      wrote = true
      const state = await getOrgModules(orgId)
      publish?.(state)
      if (scope.current === request) setModules(state)
    } catch (err) {
      if (scope.current === request) {
        // A transport failure can hide a committed write. Retry only the read.
        const rejected = ['not authorized', 'org not found', 'unknown module', 'module disabled'].includes(err.message)
        if (wrote || !rejected) setModules(null)
        setError(err.message)
      }
      if (!wrote && publish) {
        try {
          publish(await getOrgModules(orgId))
        } catch {
          // Keep the shell fail-closed if reconciliation also fails.
        }
      }
    } finally {
      writing.current = false
      if (scope.current === request) setPending(false)
    }
  }

  if (membershipError) return (
    <div className="space-y-4">
      <p role="alert">{membershipError}</p>
      <button type="button" className={control} onClick={() => {
        setMembershipError('')
        setOwners(null)
        setMembershipAttempt(membershipAttempt + 1)
      }}>
        Retry loading organizations
      </button>
    </div>
  )
  if (!owners) return <p role="status">Loading organizations…</p>
  if (!owners.length) return <p>No active organization ownership found.</p>

  return (
    <section aria-labelledby="org-modules-heading" className="mx-auto max-w-xl space-y-4 text-cem-text">
      <h1 id="org-modules-heading" className="text-2xl font-semibold">Organization modules</h1>
      <p className="text-cem-secondary">Choose which modules are available in your organization. Disabling a module keeps its data.</p>
      <label className="grid gap-2">
        Organization
        <select className={`${control} w-full`} value={orgId} onChange={selectOrganization} disabled={pending}>
          <option value="">Choose an organization</option>
          {owners.map(({ orgId: id, org }) => <option key={id} value={id}>{org?.name ?? id}</option>)}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {orgId && !modules && (error ? (
        <button type="button" className={control} onClick={() => { setError(''); setAttempt(attempt + 1) }}>
          Retry loading modules
        </button>
      ) : <p role="status">Loading modules…</p>)}
      {pending && <p role="status">Saving module settings…</p>}
      {modules && (
        <ul className="space-y-3">
          {MODULE_KEYS.map((key) => (
            <li key={key}>
              <label className="flex min-h-12 flex-wrap items-center justify-between gap-3 rounded-md bg-cem-surface px-4">
                <span className="capitalize">{key}</span>
                <input type="checkbox" name={key} checked={modules[key]} disabled={pending}
                  onChange={(e) => changeModule(key, e.target.checked)}
                  className="size-5 accent-cem-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cem-text"
                />
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
