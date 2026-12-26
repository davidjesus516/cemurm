import { test, expect } from '@playwright/test';
test('module provider retries and ignores stale organization/account loads', async ({ page }) => {
  await page.goto('/auth');
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  await page.evaluate(async () => {
    const { mount } = await import('/tests/e2e/fixtures/module-provider.js');
    window.h = mount();
    window.h.render('a', 'u1');
  });
  const state = page.locator('output');
  const requests = ids => expect.poll(() => page.evaluate(() => window.h.calls.map(c => c.orgId))).toEqual(ids);
  const settle = (index, value) => page.evaluate(([i, v]) => window.h.calls[i].resolve(v), [index, value]);
  await requests(['a']);
  await page.evaluate(() => window.h.calls[0].reject(new Error('transient')));
  await expect(state).toHaveText('null');
  await page.clock.runFor(999); await requests(['a']);
  await page.clock.runFor(1); await requests(['a', 'a']);
  const draft = page.getByLabel('Draft', { exact: true });
  await draft.fill('Unsaved setlist draft');
  await settle(1, { inventory: true }); await expect(state).toHaveText('{"inventory":true}');
  await expect(draft).toHaveValue('Unsaved setlist draft');
  expect(await page.evaluate(() => window.h.render('b', 'u1'))).toBe('null');
  await requests(['a', 'a', 'b']);
  expect(await page.evaluate(() => window.h.render('c', 'u1'))).toBe('null');
  await requests(['a', 'a', 'b', 'c']);
  await settle(3, { education: true }); await settle(2, { inventory: false });
  await expect(state).toHaveText('{"education":true}');
  expect(await page.evaluate(() => window.h.render('c', 'u2'))).toBe('null');
  await requests(['a', 'a', 'b', 'c', 'c']);
  expect(await page.evaluate(() => window.h.render('c', 'u3'))).toBe('null');
  await requests(['a', 'a', 'b', 'c', 'c', 'c']);
  await settle(5, { sessions: true }); await settle(4, { education: false });
  await expect(state).toHaveText('{"sessions":true}');
});

test('a rejected untagged lazy import renders the router error boundary', async ({ page }) => {
  await page.route('**/src/features/auth/pages/Auth.jsx*', route => route.abort());
  await page.goto('/auth');
  await expect(page.getByRole('heading', { name: 'Unexpected Application Error!' })).toBeVisible();
});
