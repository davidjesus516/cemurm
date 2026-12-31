import { test, expect } from '@playwright/test';
import { loginViaUi } from '../../fixtures/auth.js';
import { demoUser, demoOrgId } from '../../fixtures/users.js';

test('the seeded owner reaches module settings through the production router', async ({ page }) => {
  await loginViaUi(page, demoUser);
  await page.goto('/organizations');
  await page.getByRole('link', { name: 'Organization modules', exact: true }).click();
  await expect(page).toHaveURL('/settings/organization');
  await expect(page.getByRole('heading', { name: 'Organization modules' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Organization', exact: true }).selectOption(demoOrgId);
  await expect(page.getByRole('checkbox', { name: /^education$/i })).toBeVisible();
});

async function openOrganizations(page, role, status) {
  await page.route('**/auth', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('/src/app/main.jsx', '/tests/e2e/fixtures/org-settings-entry.js');
    await route.fulfill({ response, body });
  });
  const stub = (path, body) => page.route(`**/${path}*`, route => route.fulfill({ contentType: 'text/javascript', body }));
  await stub('providers/useAuth.jsx', `const user = { id: 'me' }; export const useAuth = () => ({ user })`);
  await stub('repositories/songs.js', 'export const listSongs = async () => []');
  await stub('repositories/orgModules.js', 'export const getOrgModules = async () => ({}); export const toggleOrgModule = () => {}');
  await stub('repositories/orgRepertoire.js', `
    let reads = 0;
    export async function getMyOrganizations() {
      // Overview and owner gate succeed; the panel's first read fails.
      if (++reads === 3) throw Error('Membership unavailable');
      return [{id: '1', orgId: 'org', org: {name: 'Studio'}, role: '${role}', status: '${status}'}];
    }`);
  await page.goto('/auth');
  await expect(page.getByRole('heading', { name: 'My organizations' })).toBeVisible();
  return page.getByRole('link', { name: 'Organization modules' });
}

async function checkTarget(page, control) {
  for (const width of [320, 390, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const box = await control.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
}

test('an active owner can open module settings and recover a failed membership read', async ({ page }) => {
  const link = await openOrganizations(page, 'org_owner', 'active');
  await expect(link).toHaveAttribute('href', '/settings/organization');
  await checkTarget(page, link);
  await link.click();
  await expect(page.getByRole('alert')).toHaveText('Membership unavailable');
  const retry = page.getByRole('button', { name: 'Retry loading organizations' });
  await checkTarget(page, retry);
  await retry.click();
  await expect(page.getByRole('combobox')).toHaveValue('');
  await expect(page.getByRole('option', { name: 'Studio' })).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const [role, status] of [['org_admin', 'active'], ['org_owner', 'former']]) {
  test(`${status} ${role} has no module settings link`, async ({ page }) => {
    await expect(await openOrganizations(page, role, status)).toHaveCount(0);
  });
}
