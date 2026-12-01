import { describe, expect, it } from 'vitest'
import { projectMomentum, releaseVelocity, slotForPosition } from './dragGesture.js'

describe('releaseVelocity', () => {
  it('reports the speed of the last 100ms, not of the whole drag', () => {
    // 200ms of slow drag, then a 100px flick in the final 100ms.
    const samples = [
      { y: 0, t: 0 },
      { y: 10, t: 100 },
      { y: 20, t: 200 },
      { y: 120, t: 300 },
    ]
    // Window from t=200: 100px in 100ms = 1000px/s.
    expect(releaseVelocity(samples)).toBeCloseTo(1000)
  })

  it('reports a drag that paused before release as (near) zero motion', () => {
    const samples = [
      { y: 0, t: 0 },
      { y: 200, t: 100 },
      { y: 200, t: 200 },
      { y: 200, t: 300 },
    ]
    expect(releaseVelocity(samples)).toBe(0)
  })

  it('is zero when there is nothing to measure', () => {
    expect(releaseVelocity([])).toBe(0)
    expect(releaseVelocity([{ y: 10, t: 10 }])).toBe(0)
    expect(releaseVelocity(undefined)).toBe(0)
  })

  it('uses the last sample as the end, so samples must be in time order', () => {
    const samples = [
      { y: 100, t: 0 },
      { y: 50, t: 50 },
    ]
    expect(releaseVelocity(samples)).toBeCloseTo(-1000)
  })
})

describe('projectMomentum', () => {
  it('projects 1000px/s to 99px at the short-list rate', () => {
    expect(projectMomentum(1000)).toBeCloseTo(99)
  })

  it('projects the scroll default (0.998) to roughly 500px per 1000px/s', () => {
    expect(projectMomentum(1000, 0.998)).toBeCloseTo(499)
  })

  it('keeps a downward and an upward flick symmetric', () => {
    expect(projectMomentum(-800)).toBeCloseTo(-projectMomentum(800))
  })

  it('is zero for a release with no velocity or for bad input', () => {
    expect(projectMomentum(0)).toBe(0)
    expect(projectMomentum(Number.NaN)).toBe(0)
  })
})

describe('slotForPosition', () => {
  const centers = [100, 200, 300]

  it('returns the gap above the first row, between rows, and below the last', () => {
    expect(slotForPosition(centers, 50)).toBe(0)
    expect(slotForPosition(centers, 150)).toBe(1)
    expect(slotForPosition(centers, 250)).toBe(2)
    expect(slotForPosition(centers, 350)).toBe(3)
  })

  it('treats a position exactly on a centre as below it', () => {
    expect(slotForPosition(centers, 100)).toBe(1)
  })

  it('returns 0 for an empty block so the caller can treat it as no-op', () => {
    expect(slotForPosition([], 500)).toBe(0)
  })
})
