import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/auth', async route => {
    const response = await route.fetch();
    const html = (await response.text()).replace('/src/app/main.jsx', '/tests/e2e/fixtures/module-settings.js');
    await route.fulfill({ response, body: html });
  });
  const stub = (path, body) => page.route(`**/${path}*`, route => route.fulfill({ contentType: 'text/javascript', body }));
  await stub('providers/useAuth.jsx', `export const useAuth = () => ({ user: { id: 'owner' } })`);
  await stub('repositories/orgRepertoire.js', `export const getMyOrganizations = async () =>
    ['a', 'b'].map(orgId => ({ orgId, status: 'active', role: 'org_owner' }))`);
  await stub('repositories/orgModules.js', `
    const flags = { a: true, b: false };
    export const getOrgModules = async id => ({ education: true, sessions: true, observations: true, materials: true, inventory: flags[id] });
    export const toggleOrgModule = async (id, key, value) => {
      window.writes = (window.writes || 0) + 1;
      if (window.deferSave && id === (window.deferOrg || 'a')) await new Promise((resolve, reject) => { window.commit = resolve; window.reject = () => reject(new Error('not authorized')) });
      flags[id] = value;
    };
  `);
  await page.goto('/auth');
  await expect(page.getByRole('combobox')).toBeVisible();
});

test('owner selection and confirmed saves control the next navigation only in this account', async ({ page }) => {
  const picker = page.getByRole('combobox');
  const stock = page.getByRole('link', { name: 'Stock' });
  await expect(picker).toHaveValue('');
  await expect(stock).toHaveCount(0);
  await picker.selectOption('a');
  await expect(stock).toBeVisible({ timeout: 3000 });
  await picker.selectOption('b');
  await expect(stock).toHaveCount(0);
  const toggle = page.getByRole('checkbox', { name: 'inventory' });
  await toggle.check();
  await expect(stock).toBeVisible();
  await stock.click();
  await expect(page.getByText('Inventory page')).toBeVisible();
  await page.getByText('Panel').click();
  await expect(picker).toHaveValue('b');
  await toggle.uncheck();
  await expect(toggle).toBeEnabled();
  await expect(stock).toHaveCount(0);
  await page.getByText('Direct URL').click();
  await expect(page.getByText('Hidden')).toBeVisible();
  await page.getByText('Panel').click();
  await picker.selectOption('a');
  await expect(stock).toBeVisible();
  await page.evaluate(() => { window.deferSave = true });
  await toggle.click();
  await expect(toggle).toBeDisabled();
  await expect(toggle).toBeChecked();
  await expect(stock).toHaveCount(0);
  await page.getByText('Direct URL').click();
  await expect(page.getByText('Hidden')).toBeVisible();
  await page.getByText('Panel').click();
  await expect(picker).toHaveValue('a');
  await expect(toggle).toHaveCount(0);
  await picker.selectOption('b');
  await toggle.check();
  await expect(stock).toBeVisible();
  await page.evaluate(() => window.commit());
  await stock.click();
  await expect(page.getByText('Inventory page')).toBeVisible();
  await page.evaluate(() => window.account('second'));
  await expect(picker).toHaveValue('');
  await expect(stock).toHaveCount(0);
});

test('returning during an enable keeps shell confirmation alive after leaving again', async ({ page }) => {
  await page.getByRole('combobox').selectOption('b');
  const toggle = page.getByRole('checkbox', { name: 'inventory' });
  await expect(toggle).toBeEnabled();
  await page.evaluate(() => { window.deferSave = true; window.deferOrg = 'b' });
  await toggle.click();
  await expect(toggle).toBeDisabled();
  await page.getByText('Direct URL').click();
  await expect(page.getByText('Hidden')).toBeVisible();
  await page.getByText('Panel', { exact: true }).click();
  await expect(page.getByRole('combobox')).toHaveValue('b');
  await expect(page.getByText('Loading modules…', { exact: true })).toBeVisible();
  await page.getByText('Direct URL').click();
  await expect(page.getByText('Hidden')).toBeVisible();
  await page.evaluate(() => window.commit());
  await expect(page.getByRole('link', { name: 'Stock', exact: true })).toBeVisible();
  await expect(page.getByText('Inventory page')).toBeVisible();
  expect(await page.evaluate(() => window.writes)).toBe(1);
});

test('a rejected save reconciles unrelated modules in the pinned shell after leaving', async ({ page }) => {
  await page.evaluate(() => window.account('first', 'a'));
  await expect(page.getByRole('link', { name: 'Stock', exact: true })).toBeVisible();
  await page.getByRole('combobox').selectOption('a');
  const toggle = page.getByRole('checkbox', { name: 'education' });
  await expect(toggle).toBeChecked();
  await expect(page.getByRole('link', { name: 'Stock', exact: true })).toBeVisible();
  await page.evaluate(() => { window.deferSave = true });
  await toggle.click();
  await expect(toggle).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Stock', exact: true })).toHaveCount(0);
  await page.getByText('Direct URL').click();
  await expect(page.getByText('Hidden')).toBeVisible();
  await page.evaluate(() => window.reject());
  await expect(page.getByRole('link', { name: 'Stock', exact: true })).toBeVisible();
  await expect(page.getByText('Inventory page')).toBeVisible();
  expect(await page.evaluate(() => window.writes)).toBe(1);
  await page.getByText('Panel', { exact: true }).click();
  await expect(toggle).toBeChecked();
});
