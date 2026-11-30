import { describe, expect, it } from 'vitest'
import {
  projectMomentum,
  releaseVelocity,
  rubberBand,
  shouldDismissSheet,
  slotForPosition,
} from './dragGesture.js'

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

describe('rubberBand', () => {
  it('starts 1:1, so the surface follows the finger from the first pixel', () => {
    // The derivative at 0 is 1: a 1px move is a 1px move, not a damped one.
    expect(rubberBand(1, 300)).toBeCloseTo(0.997, 2)
  })

  it('resists more the further it is pulled, without ever reaching the limit', () => {
    const limit = 300
    const short = rubberBand(100, limit)
    const long = rubberBand(400, limit)
    expect(short).toBeGreaterThan(70)
    expect(short).toBeLessThan(100)
    expect(long).toBeLessThan(limit)
    expect(long).toBeGreaterThan(short)
  })

  it('never moves the surface upward or further than the limit', () => {
    expect(rubberBand(-120, 300)).toBe(0)
    expect(rubberBand(100000, 300)).toBeLessThan(300)
  })

  it('is zero for a release with no travel or for bad input', () => {
    expect(rubberBand(0, 300)).toBe(0)
    expect(rubberBand(50, 0)).toBe(0)
    expect(rubberBand(Number.NaN, 300)).toBe(0)
    expect(rubberBand(50, Number.POSITIVE_INFINITY)).toBe(0)
  })
})

describe('shouldDismissSheet', () => {
  const height = 600

  it('springs back from a short, slow pull', () => {
    expect(shouldDismissSheet(80, 0, height)).toBe(false)
  })

  it('closes once the pull passes a third of the panel', () => {
    expect(shouldDismissSheet(220, 0, height)).toBe(true)
    expect(shouldDismissSheet(211, 0, height)).toBe(true)
  })

  it('closes on a short flick, because the projection is what counts', () => {
    // 120px of travel, no speed: 120 < 210. With 1200px/s the projection adds
    // ~119px, so the gesture is read as going where the hand threw it.
    expect(shouldDismissSheet(120, 0, height)).toBe(false)
    expect(shouldDismissSheet(120, 1200, height)).toBe(true)
  })

  it('does not close on an upward flick, however fast', () => {
    expect(shouldDismissSheet(0, -4000, height)).toBe(false)
    expect(shouldDismissSheet(-40, -4000, height)).toBe(false)
  })

  it('does not close anything it cannot measure', () => {
    expect(shouldDismissSheet(200, 0, 0)).toBe(false)
    expect(shouldDismissSheet(200, 0, Number.NaN)).toBe(false)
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
