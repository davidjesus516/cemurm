// The arithmetic behind a committed drag: how fast the finger was moving at
// release, where that would carry it, and which slot that projected point
// lands in. Kept out of HomeEditor.jsx because it is pure, it is the part most
// worth pinning with tests, and the DOM only provides the inputs.
//
// The model is Apple's, from "Designing Fluid Interfaces" (WWDC 2018): a flick
// is a small input that should produce a big output, so the slot is chosen from
// the projected resting point, not from where the finger happened to stop.

/**
 * A pointer history is a list of `{ y, t }` samples in px and ms. Only the last
 * window matters: a slow drag finished with a flick must report the flick, and
 * a drag that paused before release must report (near) zero.
 * @param {Array<{ y: number, t: number }>} samples
 * @param {number} [windowMs]
 * @returns {number} px per second, positive downward
 */
export function releaseVelocity(samples, windowMs = 100) {
  if (!Array.isArray(samples) || samples.length < 2) return 0
  const last = samples[samples.length - 1]
  let first = samples[0]
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    if (last.t - samples[i].t > windowMs) break
    first = samples[i]
  }
  const dt = last.t - first.t
  if (dt <= 0) return 0
  return ((last.y - first.y) / dt) * 1000
}

/**
 * Apple's exponential-decay projection, not the `v² / 2a` textbook form.
 * `0.99` rather than the scroll default `0.998`: the dashboard is six rows
 * tall, and the gentler rate keeps a flick from crossing the whole list.
 * @param {number} velocity px per second
 * @param {number} [decelerationRate]
 * @returns {number} px the gesture would still travel while decelerating
 */
export function projectMomentum(velocity, decelerationRate = 0.99) {
  if (!Number.isFinite(velocity)) return 0
  return (velocity / 1000) * (decelerationRate / (1 - decelerationRate))
}

/**
 * iOS rubber-banding: the surface follows the finger 1:1 at first and then gives
 * less and less, approaching `limit` without ever reaching it. A hard stop at
 * the edge reads as a broken control; the resistance is what tells the hand the
 * gesture has run out of room rather than the app out of ideas.
 * @param {number} distance px the finger has travelled, positive downward
 * @param {number} limit px of travel the surface will approach but never pass
 * @returns {number} px the surface should actually be displaced
 */
export function rubberBand(distance, limit) {
  if (!Number.isFinite(distance) || distance <= 0) return 0
  if (!Number.isFinite(limit) || limit <= 0) return 0
  return limit * (1 - 1 / (1 + distance / limit))
}

/**
 * Whether a released sheet closes or springs back. The distance is the finger's
 * own travel, not the resisted offset, because that is what the hand meant; a
 * fast flick counts even when it is short, and it is projected with the same
 * exponential decay the card drag uses, so both gestures answer a flick alike.
 * @param {number} distance px the finger travelled down
 * @param {number} velocity px per second, positive downward
 * @param {number} height px, the panel's own height
 * @returns {boolean}
 */
export function shouldDismissSheet(distance, velocity, height) {
  if (!(distance > 0) || !(height > 0)) return false
  return distance + projectMomentum(velocity) > height * 0.35
}

/**
 * The insertion point a position belongs to, measured against the centres of
 * the rows that can move together. `0` is above the first row, `centers.length`
 * is below the last one: a position between rows, which is what a drop needs.
 * @param {number[]} centers
 * @param {number} y
 * @returns {number}
 */
export function slotForPosition(centers, y) {
  const index = centers.findIndex((center) => y < center)
  return index === -1 ? centers.length : index
}
