// The sign-in and sign-out paths, exercised through the real UI.
//
// `fixtures-smoke.spec.js` asserts that the helpers exist; this spec asserts
// that they work. Before it, `loginViaUi` and `logoutViaUi` targeted
// `data-testid` attributes that existed only in the harness, and no test called
// them, so the gap was invisible: a helper that cannot work and a helper that is
// never used look the same in a green run.
//
// Scope is deliberately narrow: the seeded credentials and the sign-out control.
// Sign-up, email confirmation, guardian consent and password reset are separate
// behaviour with their own guards and are not covered here.

import { test, expect } from '@playwright/test';
import { demoUser } from '../../fixtures/users.js';
import { loginViaUi, logoutViaUi } from '../../fixtures/auth.js';

test.describe('@smoke auth through the real form', () => {
  test('signs a seeded user in and lands authenticated', async ({ page }) => {
    await loginViaUi(page, demoUser);

    // The member dashboard, not the visitor card. This is the assertion the
    // fixture smoke test could not make: it proves the form submitted, GoTrue
    // accepted the credentials, AuthProvider stored the session, the guard
    // opened, and the lazy home route rendered.
    await expect(page.getByRole('heading', { name: 'Your dashboard' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Log Out' }).filter({ visible: true })).toBeVisible();
  });

  test('rejects a wrong password and stays on the sign-in card', async ({ page }) => {
    await page.goto('/auth');

    await page.getByLabel('Email', { exact: true }).fill(demoUser.email);
    await page.getByLabel('Password', { exact: true }).fill('not-the-password');
    await page.getByRole('button', { name: 'Sign In' }).click();

    // The form renders the repository error in a `role="alert"` paragraph. A
    // wrong password that silently did nothing would leave the heading visible
    // too, so the alert is the assertion that carries the meaning.
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/auth$/);
    await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible();
  });

  test('signs out and drops the stored session', async ({ page }) => {
    await loginViaUi(page, demoUser);
    await logoutViaUi(page);

    // The bar offers Sign In again, which is the visible state change.
    await expect(page.getByRole('link', { name: 'Sign In' }).filter({ visible: true })).toBeVisible();

    // And the session is actually gone, not merely hidden: supabase-js removes
    // its `sb-…-auth-token` entry from localStorage on signOut. Without this,
    // a reload could restore the old session and the test would still pass.
    const sessionKeys = await page.evaluate(() =>
      Object.keys(localStorage).filter((key) => key.startsWith('sb-'))
    );
    expect(sessionKeys).toEqual([]);
  });
});
