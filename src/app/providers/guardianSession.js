/**
 * The guardian verification this SESSION has already established, per user.
 *
 * WHY THIS EXISTS. `RequireGuardianConsent` guards two separate route branches
 * (the app shell and stage mode), so moving between them remounts the guard and
 * re-runs `my_age_status`. On a performance surface that is the wrong moment to
 * need the network: a musician admitted to a setlist who opens stage mode with
 * connectivity gone would be shown the date-of-birth screen instead of the
 * transport controls.
 *
 * WHAT IT IS NOT. It is not a bypass and not durable state:
 *
 *   - Only a POSITIVE answer is recorded — an adult, or a minor with active
 *     consent. A failed read or an unknown date of birth is never stored, so
 *     the fail-closed first check still runs on the next mount.
 *   - It lives in module memory, so a reload forgets it and the first check
 *     runs again, exactly as before.
 *   - It is keyed by user id and cleared on sign-out, so one account can never
 *     inherit another's verification.
 *   - It cannot be reached by the account holder: nothing writes it from
 *     `user_metadata` (the bypass `AuthGuards.jsx` exists to close).
 */

let verifiedUserId = null

/** Record that `userId` was verified in this session. */
export function rememberVerifiedGuardian(userId) {
  verifiedUserId = userId ?? null
}

/** True when this session already verified `userId`. */
export function hasVerifiedGuardian(userId) {
  return Boolean(userId) && verifiedUserId === userId
}

/** Forget the record — sign-out, or a different account signing in. */
export function forgetVerifiedGuardian() {
  verifiedUserId = null
}
