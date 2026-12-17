import { describe, it, expect, beforeEach } from 'vitest'
import {
  forgetVerifiedGuardian,
  hasVerifiedGuardian,
  rememberVerifiedGuardian,
} from './guardianSession.js'

const ADULT = '10000000-0000-0000-0000-000000000001'
const OTHER = '10000000-0000-0000-0000-000000000002'

describe('guardianSession', () => {
  beforeEach(() => {
    forgetVerifiedGuardian()
  })

  it('admits nobody before a verification has happened', () => {
    expect(hasVerifiedGuardian(ADULT)).toBe(false)
  })

  it('remembers a verified user across a guard remount', () => {
    rememberVerifiedGuardian(ADULT)
    expect(hasVerifiedGuardian(ADULT)).toBe(true)
  })

  it('does not let one account inherit another account verification', () => {
    rememberVerifiedGuardian(ADULT)
    expect(hasVerifiedGuardian(OTHER)).toBe(false)
  })

  it('never treats a missing user id as verified', () => {
    rememberVerifiedGuardian(null)
    expect(hasVerifiedGuardian(null)).toBe(false)
    expect(hasVerifiedGuardian(undefined)).toBe(false)
  })

  it('forgets on sign-out', () => {
    rememberVerifiedGuardian(ADULT)
    forgetVerifiedGuardian()
    expect(hasVerifiedGuardian(ADULT)).toBe(false)
  })
})
