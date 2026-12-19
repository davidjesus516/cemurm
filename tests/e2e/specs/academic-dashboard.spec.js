import { expect, test } from '@playwright/test'
import { buildApp, openApp } from '../fixtures/academic-periods/app.js'

let assets
test.beforeAll(async () => { assets = await buildApp() })

const memberships = ['a', 'b'].map((id) => ({
  id, org_id: id, role: 'org_admin', status: 'active', organizations: { id, name: `Escuela ${id.toUpperCase()}` },
}))
const period = (id, org_id, status, starts_on) => ({ id, org_id, status, name: id, starts_on, ends_on: starts_on })
const periods = [
  period('Vigente A', 'a', 'active', '2027-01-01'),
  period('Futuro A', 'a', 'draft', '2028-01-01'),
  period('Histórico A', 'a', 'closed', '2026-01-01'),
  period('Plan B', 'b', 'draft', '2027-01-01'),
  period('Otro B', 'b', 'draft', '2028-01-01'),
]

test('dashboard counts and previews only the selected organization, at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  const { reads } = await openApp(page, assets, { memberships, periods })
  await page.goto(new URL('/education', page.url()).href)
  const metrics = page.getByRole('list', { name: 'Indicadores del calendario' })
  const calendar = page.getByRole('region', { name: 'Calendario académico' })
  await expect(metrics.getByRole('listitem')).toHaveText(['Total3', 'Activos1', 'Borradores1', 'Cerrados1'])
  await expect(calendar.getByRole('listitem')).toHaveText([/Vigente A/, /Futuro A/, /Histórico A/])
  const scope = page.getByRole('combobox', { name: 'Organización' })
  await scope.click()
  await page.getByRole('option', { name: 'Escuela B' }).click()
  await expect(metrics.getByRole('listitem')).toHaveText(['Total2', 'Activos0', 'Borradores2', 'Cerrados0'])
  await expect(calendar.getByRole('listitem')).toHaveText([/Otro B/, /Plan B/])
  await expect(calendar.getByText('Vigente A')).toHaveCount(0)
  expect(reads).toEqual(['eq.a', 'eq.b'])
  expect(await page.locator('html').evaluate((html) => html.scrollWidth)).toBe(320)
  await page.getByRole('link', { name: 'Ver períodos' }).click()
  await expect(page.getByRole('heading', { name: 'Períodos académicos' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Organización' })).toMatchAriaSnapshot('- combobox "Organización": Escuela B')
  await expect(page.getByRole('row', { name: /Plan B/ })).toBeVisible()
  expect(reads).toEqual(['eq.a', 'eq.b', 'eq.b'])
})

test('visual distribution renders once and keeps distinct counts if the chart fails to load', async ({ page }) => {
  const chartPeriods = [...periods, period('Otro borrador A', 'a', 'draft', '2029-01-01'),
    period('Cerrado A 2025', 'a', 'closed', '2025-01-01'), period('Cerrado A 2024', 'a', 'closed', '2024-01-01')]
  await openApp(page, assets, { memberships, periods: chartPeriods })
  const dashboard = new URL('/education', page.url()).href
  await page.goto(dashboard)
  const distribution = page.getByRole('region', { name: 'Distribución de períodos' })
  const plot = distribution.locator('[data-slot="chart"] .recharts-surface')
  await expect(plot).toHaveCount(1)
  await expect(plot).toBeVisible()
  await page.getByRole('link', { name: 'Ver períodos' }).click()
  await expect(plot).toHaveCount(0)
  await page.goBack()
  await expect(plot).toHaveCount(1)
  const chartAsset = [...assets.keys()].find((path) => /\/AcademicPeriodPlot-[\w-]+\.js$/.test(path))
  expect(chartAsset, 'lazy academic period plot chunk').toBeDefined()
  let blocked = false
  await page.route(`**${chartAsset}`, (route) => { blocked = true; return route.abort() })
  await page.reload()
  await expect(distribution.getByText('Gráfico no disponible.')).toBeVisible()
  expect(blocked).toBe(true)
  await expect(distribution.getByRole('listitem')).toHaveText(['Activos1', 'Borradores2', 'Cerrados3'])
  await expect(plot).toHaveCount(0)
})
