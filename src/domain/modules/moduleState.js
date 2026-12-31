// @ts-check
// H7 · Module activation — the decision half of the product gate.
//
// Contract: features/module-activation.feature (PR #591) + odd/tasks/h7-module-activation-bdd.md
//
// This module is pure on purpose. The server owns the state (public.get_org_modules /
// public.toggle_org_module, migration 0055); the client owns the DECISION "is this surface
// offered?". Keeping the decision here — free of React and of Supabase — is what lets the
// contract be pinned in the node-environment test tier (no jsdom, no network).
//
// The three rules it encodes:
//   S1  A module nobody mentioned is enabled. Absence of information is not a denial.
//   S4  A disabled module hides product surface. It never changes who may act: authorization
//       stays where it was (RLS + RPC guard), the module state only decides what is OFFERED.
//   S6  The musical core belongs to no module. Entries without a moduleKey are never filtered.
//   S7  An unknown module key is a contract violation, not a silently disabled feature.
//
// Public surface: MODULE_KEYS, ModuleKey, ModuleState, ModuleGateError, isModuleKey,
// normalizeModuleState, isModuleEnabled, assertModuleEnabled, filterByModule.

/**
 * The five module keys, in the canonical order the contract fixes.
 * @type {readonly ModuleKey[]}
 */
export const MODULE_KEYS = Object.freeze([
  'education',
  'sessions',
  'materials',
  'observations',
  'inventory',
])

/**
 * @typedef {'education' | 'sessions' | 'materials' | 'observations' | 'inventory'} ModuleKey
 */

/**
 * A complete module state: every canonical key, every one of them decided.
 * @typedef {Record<ModuleKey, boolean>} ModuleState
 */

/**
 * The error the gate raises. `message` is exactly the contract string ('unknown module',
 * 'module disabled') so the UI can render it and the tests can assert on it; `code` carries the
 * same token for callers that prefer a stable field.
 */
export class ModuleGateError extends Error {
  /**
   * @param {'unknown module' | 'module disabled'} code
   */
  constructor(code) {
    super(code)
    this.name = 'ModuleGateError'
    this.code = code
  }
}

/**
 * @param {unknown} key
 * @returns {key is ModuleKey}
 */
export function isModuleKey(key) {
  return (
    typeof key === 'string' &&
    /** @type {readonly string[]} */ (MODULE_KEYS).includes(key)
  )
}

/**
 * Turn whatever the server sent into a complete state.
 *
 * Accepts both shapes the API can produce: the array `public.get_org_modules` returns
 * ([{module_key, enabled, disabled_at}]) and a plain record. Missing keys default to enabled
 * (S1). Unknown keys are ignored rather than fatal: the server may ship a new module before the
 * client knows about it, and a newer server must not crash an older client.
 *
 * @param {unknown} raw
 * @returns {ModuleState}
 */
export function normalizeModuleState(raw) {
  /** @type {ModuleState} */
  const state = /** @type {ModuleState} */ (
    /** @type {unknown} */ ({
      education: true,
      sessions: true,
      materials: true,
      observations: true,
      inventory: true,
    })
  )

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue
      const record = /** @type {Record<string, unknown>} */ (item)
      const key = record.module_key ?? record.moduleKey
      if (!isModuleKey(key)) continue
      state[key] = record.enabled !== false
    }
    return state
  }

  if (raw && typeof raw === 'object') {
    const record = /** @type {Record<string, unknown>} */ (raw)
    for (const key of MODULE_KEYS) {
      if (key in record) state[key] = record[key] !== false
    }
  }

  return state
}

/**
 * Is this module enabled? An unknown key is rejected (S7).
 *
 * @param {ModuleState} state
 * @param {string} key
 * @returns {boolean}
 */
export function isModuleEnabled(state, key) {
  if (!isModuleKey(key)) throw new ModuleGateError('unknown module')
  return state[key] !== false
}

/**
 * The gate's decision function. Throws when the module is off, so a caller cannot accidentally
 * continue past a disabled surface.
 *
 * @param {ModuleState} state
 * @param {string} key
 * @returns {true}
 */
export function assertModuleEnabled(state, key) {
  if (!isModuleEnabled(state, key)) throw new ModuleGateError('module disabled')
  return true
}

/**
 * Filter product surface (navigation entries, routes) by module state.
 *
 * An entry WITHOUT a `moduleKey` is never filtered: that is the musical core (songs, setlists,
 * repertoire), which has to work with every module disabled (S6). An entry whose `moduleKey` is
 * unknown is a developer error and throws (S7) rather than disappearing silently.
 *
 * @template {{ moduleKey?: ModuleKey }} T
 * @param {readonly T[]} entries
 * @param {ModuleState} state
 * @returns {T[]}
 */
export function filterByModule(entries, state) {
  return entries.filter((entry) => {
    if (entry.moduleKey === undefined) return true
    return isModuleEnabled(state, entry.moduleKey)
  })
}
