import { test, expect } from '@playwright/test';

test('owner selection and confirmed saves control the next navigation only in this account', async ({ page }) => {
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
      if (window.deferSave && id === 'a') await new Promise(resolve => { window.commit = resolve });
      flags[id] = value;
    };
  `);
  await page.goto('/auth');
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
