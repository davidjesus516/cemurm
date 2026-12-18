import { expect, test } from '@playwright/test'
import { buildApp, openApp } from '../fixtures/academic-periods/app.js'

test.use({ viewport: { width: 1200, height: 800 } })

let assets
test.beforeAll(async () => {
  test.setTimeout(90_000)
  assets = await buildApp()
})

test.beforeEach(async ({ page }) => {
  await openApp(page, assets, {
    memberships: [{ id: 'a', org_id: 'a', role: 'org_admin', status: 'active', organizations: { id: 'a', name: 'Escuela A' } }],
  })
  await page.goto(new URL('/education', page.url()).href)
  await expect(page.getByRole('heading', { name: 'Dashboard académico' })).toBeVisible()
})

test('desktop panel releases its width when unpinned and restores it when pinned again', async ({ page }) => {
  const button = (name) => page.getByRole('button', { name, exact: true })
  const toggle = button('Menú de Academia')
  const pin = button('Fijar panel')
  const close = button('Cerrar panel')
  const main = page.getByRole('main')
  const mainWidth = async () => (await main.boundingBox()).width
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(pin).toHaveAttribute('aria-pressed', 'true')
  const pinnedWidth = await mainWidth()

  await pin.click()
  await expect(pin).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(mainWidth).toBeGreaterThan(pinnedWidth)
  await close.press('Escape')
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(pin).toBeHidden()
  const releasedWidth = await mainWidth()

  await toggle.press('Enter')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('link', { name: 'Dashboard', exact: true })).toBeFocused()
  await expect.poll(mainWidth).toBe(releasedWidth)
  await pin.click()
  await expect(pin).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(mainWidth).toBe(pinnedWidth)
  await close.click()
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect.poll(mainWidth).toBe(releasedWidth)
})

test('hover is transient, click keeps a peek open, and navigation keeps the active path', async ({ page }) => {
  const toggle = page.getByRole('button', { name: 'Menú de Academia' })
  const panel = page.getByRole('navigation', { name: 'Navegación académica' })
  const dashboard = panel.getByRole('link', { name: 'Dashboard', exact: true })
  const periods = panel.getByRole('link', { name: 'Períodos', exact: true })
  const main = page.getByRole('main')
  await expect(dashboard).toHaveAttribute('aria-current', 'page')
  await page.getByRole('button', { name: 'Cerrar panel' }).click()

  await toggle.hover()
  await expect(periods).toBeVisible()
  await expect(toggle).toBeFocused()
  await periods.hover()
  await expect(periods).toBeVisible()
  await main.hover()
  await expect(panel).toBeHidden()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')

  await toggle.hover()
  await expect(periods).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(toggle).toBeFocused()

  await main.hover()
  await toggle.hover()
  await expect(panel).toBeVisible()
  await toggle.click()
  await main.hover()
  await expect(panel).toBeVisible()
  await periods.click()
  await expect(page).toHaveURL(/\/education\/periods$/)
  await expect(page.getByRole('heading', { name: 'Períodos académicos' })).toBeVisible()
  await expect(main).toBeFocused()
  await expect(panel).toBeHidden()

  await toggle.press('Space')
  await expect(periods).toBeFocused()
  await expect(periods).toHaveAttribute('aria-current', 'page')
  await expect(dashboard).not.toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: 'Volver a Música' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(toggle).toHaveCount(0)
})
