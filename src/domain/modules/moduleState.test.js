// Tests for the H7 module-activation product gate.
// Specified by: features/module-activation.feature (PR #591) + odd/tasks/h7-module-activation-bdd.md
//
// These pin the CLIENT half of the contract: what the product offers, what it hides, and what it
// rejects. The SERVER half (who may toggle, per-org isolation, the ACL) is pinned by
// scripts/smoke/0055-organization-modules.sql against a real Postgres.

import { describe, it, expect } from 'vitest'

import {
  MODULE_KEYS,
  ModuleGateError,
  isModuleKey,
  normalizeModuleState,
  isModuleEnabled,
  assertModuleEnabled,
  filterByModule,
} from './moduleState.js'

/**
 * A state where every module is enabled, except the ones listed.
 * @param {string[]} off
 */
function stateWith(off = []) {
  const raw = MODULE_KEYS.map((key) => ({ module_key: key, enabled: !off.includes(key) }))
  return normalizeModuleState(raw)
}

describe('module activation · default state (S1)', () => {
  it('lists the five canonical module keys', () => {
    expect([...MODULE_KEYS]).toEqual([
      'education',
      'sessions',
      'materials',
      'observations',
      'inventory',
    ])
  })

  it('treats an absent payload as "everything enabled"', () => {
    const state = normalizeModuleState(undefined)
    for (const key of MODULE_KEYS) {
      expect(isModuleEnabled(state, key)).toBe(true)
    }
  })

  it('treats a missing key in the payload as enabled', () => {
    const state = normalizeModuleState([
      { module_key: 'education', enabled: false },
      { module_key: 'sessions', enabled: true },
    ])
    expect(isModuleEnabled(state, 'education')).toBe(false)
    expect(isModuleEnabled(state, 'sessions')).toBe(true)
    expect(isModuleEnabled(state, 'inventory')).toBe(true)
  })

  it('ignores a module key the client does not know yet instead of crashing', () => {
    const state = normalizeModuleState([
      { module_key: 'education', enabled: true },
      { module_key: 'gradebook', enabled: false },
    ])
    expect(isModuleEnabled(state, 'education')).toBe(true)
  })
})

describe('module activation · the gate (S4)', () => {
  it('reports a disabled module as disabled', () => {
    expect(isModuleEnabled(stateWith(['inventory']), 'inventory')).toBe(false)
  })

  it('reports an enabled module as enabled', () => {
    expect(isModuleEnabled(stateWith(['inventory']), 'education')).toBe(true)
  })

  it('throws "module disabled" when a disabled module is asserted', () => {
    expect(() => assertModuleEnabled(stateWith(['inventory']), 'inventory')).toThrow(
      'module disabled'
    )
    expect(() => assertModuleEnabled(stateWith(['inventory']), 'inventory')).toThrow(
      ModuleGateError
    )
  })

  it('passes when an enabled module is asserted', () => {
    expect(assertModuleEnabled(stateWith(['inventory']), 'education')).toBe(true)
  })

  it('carries the contract string on the error code', () => {
    try {
      assertModuleEnabled(stateWith(['inventory']), 'inventory')
      expect.unreachable('assertModuleEnabled should have thrown')
    } catch (error) {
      expect(error).toBeInstanceOf(ModuleGateError)
      expect(error.code).toBe('module disabled')
      expect(error.message).toBe('module disabled')
    }
  })
})

describe('module activation · unknown key (S7)', () => {
  it('rejects an unknown key with "unknown module"', () => {
    expect(() => isModuleEnabled(stateWith(), 'grades')).toThrow('unknown module')
    expect(() => assertModuleEnabled(stateWith(), 'grades')).toThrow('unknown module')
  })

  it('recognises exactly the five canonical keys', () => {
    for (const key of MODULE_KEYS) {
      expect(isModuleKey(key)).toBe(true)
    }
    expect(isModuleKey('grades')).toBe(false)
    expect(isModuleKey(null)).toBe(false)
    expect(isModuleKey(42)).toBe(false)
  })
})

describe('module activation · product surface (S4, S6, S7)', () => {
  const nav = [
    { id: 'songs', label: 'Songs' },
    { id: 'setlists', label: 'Setlists' },
    { id: 'education', label: 'Education', moduleKey: 'education' },
    { id: 'inventory', label: 'Inventory', moduleKey: 'inventory' },
  ]

  it('offers everything when every module is enabled', () => {
    expect(filterByModule(nav, stateWith()).map((e) => e.id)).toEqual([
      'songs',
      'setlists',
      'education',
      'inventory',
    ])
  })

  it('hides the navigation entry of a disabled module', () => {
    const visible = filterByModule(nav, stateWith(['inventory']))
    expect(visible.map((e) => e.id)).toEqual(['songs', 'setlists', 'education'])
  })

  it('keeps the musical core visible with every module disabled', () => {
    const visible = filterByModule(nav, stateWith([...MODULE_KEYS]))
    expect(visible.map((e) => e.id)).toEqual(['songs', 'setlists'])
  })

  it('hides only the disabled module, not its siblings', () => {
    const visible = filterByModule(nav, stateWith(['education']))
    expect(visible.map((e) => e.id)).toEqual(['songs', 'setlists', 'inventory'])
  })

  it('throws rather than silently hiding an entry with an unknown module key', () => {
    const broken = [{ id: 'grades', label: 'Grades', moduleKey: 'grades' }]
    expect(() => filterByModule(broken, stateWith())).toThrow('unknown module')
  })
})
