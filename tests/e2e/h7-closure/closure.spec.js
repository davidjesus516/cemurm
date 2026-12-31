/* global process */
import { test, expect } from '@playwright/test';
import { loginViaUi, loginViaApi } from '../fixtures/auth.js';
import {
  demoUser, isolationUser, demoOrgId, isolationOrgId, demoSetlistId,
  demoSongIds,
} from '../fixtures/users.js';

const keys = ['education', 'sessions', 'materials', 'observations', 'inventory'];
const api = (process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321').replace(/\/+$/, '');
const apikey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Authenticated PostgREST requests use the *same public role* as the app, not
// service_role or a database connection. Never log tokens or response headers.
async function asUser(request, user) {
  const { accessToken } = await loginViaApi(request, user);
  return { apikey, Authorization: `Bearer ${accessToken}` };
}

async function modules(request, headers, orgId) {
  const response = await request.post(`${api}/rest/v1/rpc/get_org_modules`, {
    headers, data: { p_org_id: orgId },
  });
  expect(response.status()).toBe(200);
  return response.json();
}

function assertStates(rows, expected) {
  expect(rows).toHaveLength(5);
  expect(rows.map((row) => row.module_key).sort()).toEqual([...keys].sort());
  expect(Object.fromEntries(rows.map((row) => [row.module_key, row.enabled]))).toEqual(expected);
}

// Every test starts from the parent's already migrated + seeded disposable DB.
// No reset, privileged bootstrap, fake app responses, or fixture repair here.
test('S1: owner sees five persisted off flags while core music operations still work', async ({ page, request }) => {
  const ownerHeaders = await asUser(request, demoUser);
  assertStates(await modules(request, ownerHeaders, demoOrgId),
    Object.fromEntries(keys.map((key) => [key, false])));

  await loginViaUi(page, demoUser);
  await page.goto('/settings/organization');
  await expect(page.getByRole('heading', { name: 'Organization modules' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Organization', exact: true }).selectOption(demoOrgId);
  for (const key of keys) {
    const checkbox = page.getByRole('checkbox', { name: new RegExp(`^${key}$`, 'i') });
    await expect(checkbox).toBeVisible();
    await expect(checkbox).not.toBeChecked();
  }

  await page.goto('/songs');
  await expect(page.getByRole('heading', { name: 'Repertoire' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Way Maker', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Isolation Anthem' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Way Maker', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/songs/${demoSongIds.wayMaker}$`));
  await page.goto('/songs');
  const title = `H7 closure song ${Date.now()}`;
  await page.getByRole('button', { name: 'Add Song' }).first().click();
  await page.getByLabel('Title *').fill(title);
  await page.getByRole('button', { name: 'Add Song' }).last().click();
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();

  await page.goto('/setlists');
  await expect(page.getByRole('heading', { name: 'Setlists' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Demo Setlist', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'New Setlist' }).first().click();
  const newName = `H7 closure setlist ${Date.now()}`;
  await page.getByPlaceholder('Setlist name (e.g. Friday Gig)').fill(newName);
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('link', { name: newName, exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Demo Setlist', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/setlists/${demoSetlistId}$`));
  await expect(page.getByRole('heading', { name: 'Demo Setlist' })).toBeVisible();
  await expect(page.locator(`[data-song-id="${demoSongIds.wayMaker}"]`)).toBeVisible();
  await page.getByRole('link', { name: /Stage Mode/ }).click();
  await expect(page).toHaveURL(new RegExp(`/setlists/${demoSetlistId}/stage$`));
  await expect(page.getByText('Way Maker', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Next →' }).click();
  await expect(page.getByText('Oceans (Where Feet May Fail)', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: '← Prev' }).click();
  await expect(page.getByText('Way Maker', { exact: true }).first()).toBeVisible();
  // Exercise the stage keyboard shortcut as part of the performance workflow.
  // Pointer coverage for the Exit button is separate (the app nav overlaps it).
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Demo Setlist' })).toBeVisible();
  // The core operations must not implicitly re-enable any institutional module.
  assertStates(await modules(request, ownerHeaders, demoOrgId),
    Object.fromEntries(keys.map((key) => [key, false])));
});

test('S1: isolation org enabled state does not expose other org config or repertoire; accepted collaborator retains view-only access', async ({ page, request }) => {
  const memberHeaders = await asUser(request, isolationUser);
  const own = await modules(request, memberHeaders, isolationOrgId);
  expect(own).toHaveLength(5);
  expect(own.find((row) => row.module_key === 'education')?.enabled).toBe(true);

  const foreign = await request.post(`${api}/rest/v1/rpc/get_org_modules`, {
    headers: memberHeaders, data: { p_org_id: demoOrgId },
  });
  expect(foreign.ok()).toBe(false);
  expect((await foreign.json()).message).toBe('not authorized');
  const visible = await request.get(`${api}/rest/v1/organization_modules?select=org_id,module_key,enabled`, {
    headers: memberHeaders,
  });
  expect(visible.status()).toBe(200);
  const rows = await visible.json();
  expect(rows).toHaveLength(5);
  expect(rows.every((row) => row.org_id === isolationOrgId)).toBe(true);
  expect(rows.find((row) => row.module_key === 'education')?.enabled).toBe(true);

  await loginViaUi(page, isolationUser);
  await page.goto('/songs');
  await expect(page.getByRole('heading', { name: 'Repertoire' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Isolation Anthem', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Way Maker', exact: true })).toHaveCount(0);
  await page.goto('/settings/organization');
  // The owner guard renders nothing while membership is pending. Wait for its decision.
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'Organization modules' })).toHaveCount(0);
  await page.goto('/setlists');
  await expect(page.getByRole('link', { name: 'Demo Setlist', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Demo Setlist', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Demo Setlist' })).toBeVisible();
  await expect(page.getByText('View only', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add Song' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Rename' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Collaboration' })).toHaveCount(0);
});
