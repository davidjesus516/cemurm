// Authentication fixtures for Playwright E2E tests

import { demoUser, isolationUser, outsiderUser } from './users.js';
import { supabaseApiUrl, supabasePublishableKey, supabaseStorageKey } from '../utils/supabase-url.js';

/**
 * Login via the Supabase Auth API (programmatic login)
 * Returns the session object with access_token and refresh_token
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {import('./users.js').TestUser} user
 * @returns {Promise<{accessToken: string, refreshToken: string, expiresIn: number, user: any}>}
 */
export async function loginViaApi(request, user) {
  const response = await request.post(`${supabaseApiUrl()}/auth/v1/token?grant_type=password`, {
    headers: {
      'Content-Type': 'application/json',
      apikey: supabasePublishableKey(),
    },
    data: {
      email: user.email,
      password: user.password,
    },
  });

  if (!response.ok()) {
    const error = await response.json();
    throw new Error(`Login failed for ${user.email}: ${error.msg || error.message || response.statusText}`);
  }

  const session = await response.json();
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresIn: session.expires_in,
    user: session.user,
  };
}

/**
 * Inject a session into the browser context via localStorage
 * This simulates an authenticated user without going through the login UI
 * @param {import('@playwright/test').Page} page
 * @param {import('./users.js').TestUser} user
 * @param {{accessToken: string, refreshToken: string, expiresIn: number}} [session]
 * @returns {Promise<void>}
 */
export async function injectSession(page, user, session) {
  // If no session provided, login via API first
  if (!session) {
    session = await loginViaApi(page.request, user);
  }

  // Navigate to the app first to set up localStorage context
  await page.goto('/');

  // GoTrue returns `expires_in` (seconds from now) but auth-js persists
  // `expires_at` (absolute unix seconds) and discards a stored session that
  // lacks it: GoTrueClient._isValidSession requires access_token,
  // refresh_token and expires_at, and removes the session if any is missing.
  const expiresIn = session.expiresIn || 3600;
  const expiresAt = Math.floor(Date.now() / 1000) + expiresIn;
  const storageKey = supabaseStorageKey();

  // Inject the session into localStorage (Supabase client stores session here)
  await page.evaluate(
    ([key, accessToken, refreshToken, ttl, expiresAtSeconds, userData]) => {
      const sessionData = {
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: ttl,
        expires_at: expiresAtSeconds,
        token_type: 'bearer',
        user: userData,
      };
      localStorage.setItem(key, JSON.stringify(sessionData));
    },
    [storageKey, session.accessToken, session.refreshToken, expiresIn, expiresAt, session.user]
  );

  // Reload to apply the session
  await page.reload();
  await page.waitForLoadState('networkidle');
}

/**
 * Login through the real sign-in form.
 *
 * The selectors are the accessible names the page actually exposes: the
 * `Email` and `Password` labels in `src/features/auth/pages/Auth.jsx` and the
 * submit button's text. Earlier versions targeted `data-testid` attributes that
 * exist nowhere outside this harness, so the helper could not have worked even
 * with a server running.
 *
 * `exact: true` on the password is required: the reveal control is labelled
 * "Show password", which a substring match would also select.
 *
 * Authenticated is defined as "the bar offers Log Out", not as a URL. `/auth`
 * is wrapped in `RedirectIfAuthed`, and the destination after sign-in is
 * `location.state.from` or `/`, so a URL assertion would encode one path while
 * the app supports several.
 *
 * No `waitForLoadState('networkidle')`: Playwright documents it as a bad
 * readiness signal, and with a service worker plus realtime channels it is the
 * most likely source of a flake in the suite.
 *
 * @param {import('@playwright/test').Page} page
 * @param {import('./users.js').TestUser} user
 * @returns {Promise<void>}
 */
export async function loginViaUi(page, user) {
  await page.goto('/auth');

  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Sign In' }).click();

  await page.waitForURL((url) => !url.pathname.startsWith('/auth'), { timeout: 15000 });
  await page
    .getByRole('button', { name: 'Log Out' })
    .filter({ visible: true })
    .waitFor({ state: 'visible', timeout: 15000 });
}

/**
 * Sign out through the bar.
 *
 * `AppLayout` renders the same `SessionControl` twice — once in the bar's CTA
 * slot and once inside the expanded panel — so a plain `getByRole` would hit two
 * elements and fail strict mode. Only one is visible at a time, which is what
 * the visibility filter expresses.
 *
 * Signing out navigates to `/` (it does not go to `/auth`): the shell stays,
 * `SessionControl` swaps to a Sign In link. Asserting that link is the state
 * check; a URL check would pass even if the session survived.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
export async function logoutViaUi(page) {
  await page.getByRole('button', { name: 'Log Out' }).filter({ visible: true }).click();

  await page
    .getByRole('link', { name: 'Sign In' })
    .filter({ visible: true })
    .waitFor({ state: 'visible', timeout: 10000 });
}

/**
 * Clear all auth state (cookies, localStorage, sessionStorage)
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
export async function clearAuthState(page) {
  await page.context().clearCookies();
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
}

/**
 * Get the current session from localStorage
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<any|null>}
 */
export async function getCurrentSession(page) {
  const storageKey = supabaseStorageKey();
  return page.evaluate((key) => {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : null;
  }, storageKey);
}

/**
 * Check if user is currently authenticated
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<boolean>}
 */
export async function isAuthenticated(page) {
  const session = await getCurrentSession(page);
  return !!session?.access_token;
}

/**
 * Predefined login functions for each seeded user
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
export const loginAsDemo = (page) => injectSession(page, demoUser);
export const loginAsIsolation = (page) => injectSession(page, isolationUser);
export const loginAsOutsider = (page) => injectSession(page, outsiderUser);

export const loginAsDemoViaApi = (request) => loginViaApi(request, demoUser);
export const loginAsIsolationViaApi = (request) => loginViaApi(request, isolationUser);
export const loginAsOutsiderViaApi = (request) => loginViaApi(request, outsiderUser);