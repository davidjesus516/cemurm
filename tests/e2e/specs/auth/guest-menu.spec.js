import { test, expect } from '@playwright/test';

for (const { link, heading, toggle, otherHeading } of [
  { link: 'Create an account', heading: 'Create Account', toggle: 'Sign in', otherHeading: 'Sign In' },
  { link: 'Sign in', heading: 'Sign In', toggle: 'Create an account', otherHeading: 'Create Account' },
]) {
  test(`guest menu: choosing ${link} again overrides the in-form switch`, async ({ page }) => {
    await page.goto('/auth');
    const openMenu = page.getByRole('button', { name: 'Open menu' });
    const title = page.getByRole('heading', { level: 1 });

    async function chooseFromMenu() {
      await openMenu.click();
      await page.getByRole('link', { name: link, exact: true }).click();
      await expect(openMenu).toHaveAttribute('aria-expanded', 'false');
      await expect(title).toHaveText(heading);
    }

    await chooseFromMenu();
    await page.getByRole('main').getByRole('button', { name: toggle, exact: true }).click();
    await expect(title).toHaveText(otherHeading);
    await chooseFromMenu();
  });
}
