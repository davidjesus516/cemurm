// The dashboard arrangement, kept on this device.
//
// Deliberately localStorage and not a preferences column: this is a view state
// ("where I put my cards"), the same class as the onboarding flags in
// localFlags.js, and it has to paint on the first render without an async read.
// If it ever needs to follow the account, saveHomeLayout's payload is already
// the shape `user_preferences.preferences.home` would store.
//
// Keyed by user id so two accounts on one browser do not inherit each other's
// dashboard. Every read returns a normalized layout, so a hand-edited or
// outdated value can never render an unknown element.

import { normalizeHomeLayout } from './homeWidgets.js'

/** @param {string | undefined} userId */
export const HOME_LAYOUT_KEY = (userId) => `cem.home.layout.v1:${userId || 'anon'}`

/**
 * @param {string | undefined} userId
 * @returns {ReturnType<typeof normalizeHomeLayout>}
 */
export function loadHomeLayout(userId) {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(HOME_LAYOUT_KEY(userId)) : null
    return normalizeHomeLayout(raw ? JSON.parse(raw) : null)
  } catch {
    // Storage disabled, or the value is not JSON: the default dashboard stands.
    return normalizeHomeLayout(null)
  }
}

/**
 * @param {string | undefined} userId
 * @param {ReturnType<typeof normalizeHomeLayout>} layout
 * @returns {void}
 */
export function saveHomeLayout(userId, layout) {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(HOME_LAYOUT_KEY(userId), JSON.stringify(normalizeHomeLayout(layout)))
  } catch {
    // Private mode / quota: the arrangement still applies for this session.
  }
}
