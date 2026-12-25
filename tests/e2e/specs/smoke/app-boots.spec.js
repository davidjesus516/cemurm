// The assertion this suite did not have: the app actually renders.
//
// Before this spec, every E2E test could pass with nothing serving the app at
// all. `fixtures-smoke.spec.js` only inspects fixture shapes and posts to
// GoTrue directly, and `playwright.config.js` had no `webServer`, so `baseURL`
// pointed at a port nobody was listening on. This test is the gate that gives
// the rest of the suite meaning: it fails when Vite is not serving, when React
// does not mount, when the router lands somewhere other than the sign-in card,
// or when the page throws during any of it.

import { test, expect } from '@playwright/test';

test.describe('@smoke app boot', () => {
  test('serves the app and renders the sign-in form', async ({ page }) => {
    // Uncaught errors are the failure mode a screenshot hides: a mounted
    // document with an empty root looks the same as a working page in a
    // trace, and only the console tells them apart.
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto('/auth');

    // `Sign In` is the h1 of the sign-in half of the card
    // (src/features/auth/pages/Auth.jsx). The heading plus the two labelled
    // fields prove four things at once: Vite served index.html, the router
    // resolved /auth, the lazy route chunk loaded, and AuthProvider finished
    // restoring the (absent) session instead of leaving the guard on `null`.
    //
    // `exact: true` on the fields matters: the password field's reveal button
    // is `aria-label="Show password"`, which a substring match would also hit
    // and then fail strict mode.
    await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible();
    await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
