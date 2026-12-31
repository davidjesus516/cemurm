// @ts-check
// H7 · Module activation — data layer.
// Thin RPC wrappers over public.get_org_modules / public.toggle_org_module (migration 0055).
//
// The server owns the rules: only org_owner can toggle a module, a module key the server does
// not know is rejected, and a module that is off rejects the operations that require it. This
// layer adds no authorization of its own — it surfaces the server's contract strings verbatim
// so the UI can render them (orgMembers.js convention).
//
// Public surface: getOrgModules, toggleOrgModule.

import { supabase } from '../supabase.js'
import { normalizeModuleState } from '../../domain/modules/moduleState.js'

/**
 * @typedef {import('../../domain/modules/moduleState.js').ModuleKey} ModuleKey
 * @typedef {import('../../domain/modules/moduleState.js').ModuleState} ModuleState
 */

/**
 * Exact user-facing strings raised by the 0055 RPCs. Surfaced verbatim so the UI can render
 * e.g. 'not authorized' or 'unknown module'.
 */
const USER_ERRORS = new Set([
  'not authorized',
  'org not found',
  'unknown module',
  'module disabled',
])

/**
 * @param {Error} error
 * @returns {never}
 */
function handleError(error) {
  if (USER_ERRORS.has(error?.message)) throw error
  throw new Error('Something went wrong. Please try again.')
}

/**
 * @template T
 * @param {() => Promise<T>} fn
 * @returns {Promise<T>}
 */
async function withErrorMapping(fn) {
  try { return await fn() } catch (e) { handleError(/** @type {Error} */ (e)) }
}

/**
 * The module state of one organization: every canonical key, every one of them decided.
 *
 * A caller that is not a member of the organization gets 'not authorized' from the server; the
 * state of an organization is never leaked across organizations (S3).
 *
 * @param {string} orgId
 * @returns {Promise<ModuleState>}
 */
export async function getOrgModules(orgId) {
  return withErrorMapping(async () => {
    const { data, error } = await supabase.rpc('get_org_modules', { p_org_id: orgId })
    if (error) throw error
    return normalizeModuleState(data)
  })
}

/**
 * Enable or disable one module for one organization.
 *
 * Only org_owner can do this; org_admin, branch_admin and outsiders get 'not authorized'. The
 * module is not deleted, only disabled, so re-enabling restores access without recreating
 * anything (S5).
 *
 * @param {string} orgId
 * @param {ModuleKey} moduleKey
 * @param {boolean} enable
 * @returns {Promise<void>}
 */
export async function toggleOrgModule(orgId, moduleKey, enable) {
  return withErrorMapping(async () => {
    const { error } = await supabase.rpc('toggle_org_module', {
      p_org_id: orgId,
      p_module_key: moduleKey,
      p_enable: enable,
    })
    if (error) throw error
  })
}
