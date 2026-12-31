import { expect, test } from '@playwright/test'
import { buildApp, openApp } from '../fixtures/academic-periods/app.js'

const linkName = 'Períodos académicos'
const dashboardPath = '/education'
const periodPath = '/education/periods'
const musicPaths = ['/', '/songs', '/library', '/setlists', '/gigs', '/rehearsals', '/bandmates',
  '/organizations', '/services', '/moderation', '/feedback-triage', '/notifications', '/settings', '/settings/storage']
const membership = (id, name, role, status = 'active') => ({
  id, org_id: id, role, status, organizations: { id, name },
})
let assets
test.beforeAll(async () => {
  test.setTimeout(90_000) // Cold in-memory build; leave each browser test at the fixture timeout.
  assets = await buildApp()
})

test('Academia has its own responsive navigation and calendar dashboard outside Música', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  const { membershipReads, reads, writes } = await openApp(page, assets, {
    memberships: [
      membership('former', 'Escuela anterior', 'org_owner', 'former'),
      membership('branch', 'Sede musical', 'branch_admin'),
      membership('a', 'Escuela A', 'org_admin'),
      membership('b', 'Escuela B', 'org_member'),
    ],
    periods: [
      { id: '1', org_id: 'a', name: 'Semestre vigente', starts_on: '2027-01-01', ends_on: '2027-06-01', status: 'active' },
      { id: '2', org_id: 'a', name: 'En preparación', starts_on: '2027-07-01', ends_on: '2027-12-01', status: 'draft' },
      { id: '3', org_id: 'b', name: 'Período ajeno', starts_on: '2027-01-01', ends_on: '2027-06-01', status: 'active' },
    ],
  })
  const menu = page.getByRole('button', { name: 'Open menu' })
  const music = page.locator('.card-nav')
  const academic = page.getByRole('navigation', { name: 'Navegación académica' })
  const dashboard = academic.getByRole('link', { name: 'Dashboard', exact: true })
  const periods = academic.getByRole('link', { name: 'Períodos', exact: true })
  await menu.click()
  for (const path of musicPaths) await expect(music.locator(`.nav-card-link[href="${path}"]`)).toBeVisible()
  await expect(music.locator(`a[href="${periodPath}"]`)).toHaveCount(0)
  const academia = page.getByRole('link', { name: 'Academia', exact: true })
  const orgName = music.getByText('Sede musical', { exact: true })
  await expect(academia).toBeVisible()
  await expect(orgName).toBeVisible()
  await expect(music.getByText('Escuela anterior', { exact: true })).toHaveCount(0)
  expect(membershipReads, 'first music mount').toEqual(['eq.fixture-user'])
  expect(reads).toEqual([])
  await academia.click()
  await expect(page).toHaveURL(new RegExp(dashboardPath + '$'))
  await expect(page.getByRole('heading', { name: 'Dashboard académico' })).toBeVisible()
  await expect(dashboard).toHaveAttribute('aria-current', 'page')
  await expect(academic.getByRole('link')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Menú de Academia' })).toBeHidden()
  await expect(page.getByRole('main').getByText('Escuela A', { exact: true })).toBeVisible()
  await expect(page.getByText('Semestre vigente', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Calendario académico' }).getByRole('listitem'))
    .toHaveText([/Semestre vigente/, /En preparación/])
  await expect(page.getByText('Período ajeno', { exact: true })).toHaveCount(0)
  await expect(music).toHaveCount(0)
  expect(reads).toEqual(['eq.a'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)

  await page.getByRole('link', { name: 'Ver períodos' }).click()
  await expect(page).toHaveURL(new RegExp(periodPath + '$'))
  await expect(page.getByRole('heading', { name: linkName })).toBeVisible()
  await expect(periods).toHaveAttribute('aria-current', 'page')
  await expect(dashboard).not.toHaveAttribute('aria-current', 'page')
  await expect(music).toHaveCount(0)
  await expect(page.getByRole('rowheader')).toHaveText(['En preparación', 'Semestre vigente'])
  await page.setViewportSize({ width: 1200, height: 800 })
  await expect(page.getByRole('complementary').getByRole('navigation', { name: 'Navegación académica' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Menú de Academia' })).toBeVisible()
  await dashboard.click()
  await expect(dashboard).toHaveAttribute('aria-current', 'page')
  await expect(page.getByText('Semestre vigente', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Volver a Música' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(academic).toHaveCount(0)
  await expect(menu).toBeVisible()
  await menu.click()
  await expect(academia).toBeVisible()
  await expect(orgName).toBeVisible()
  expect(membershipReads, 'music → academic shell → music').toEqual(Array(3).fill('eq.fixture-user'))
  await music.locator('.nav-user-strip').getByRole('button', { name: 'Log Out' }).click()
  // The account-scoped module provider remounts the shell with the menu closed.
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await expect(music.locator('.card-nav-cta-slot').getByRole('link', { name: 'Sign In' })).toBeVisible()
  await expect(orgName).toHaveCount(0)
  await expect(academia).toHaveCount(0)
  await menu.click()
  await expect(music.getByText('Signed out', { exact: true })).toBeVisible()
  await expect(orgName).toHaveCount(0)
  await expect(academia).toHaveCount(0)
  expect(membershipReads, 'no read on sign-out').toEqual(Array(3).fill('eq.fixture-user'))
  expect(reads).toEqual(['eq.a', 'eq.a', 'eq.a'])
  expect(writes).toEqual([])
})

test('a failed music membership lookup hides organization and Academia without breaking the menu', async ({ page }) => {
  const response = page.waitForResponse((result) => new URL(result.url()).pathname === '/rest/v1/org_memberships')
  const { membershipReads, reads, writes } = await openApp(page, assets, { memberships: [], rejectMemberships: true })
  await page.getByRole('button', { name: 'Open menu' }).click()
  expect((await response).status()).toBe(500)
  const music = page.locator('.card-nav')
  await expect(music.getByRole('link', { name: 'Go to Repertoire' })).toBeVisible()
  await expect(music.getByRole('link', { name: 'Academia', exact: true })).toHaveCount(0)
  await expect(music.locator('.nav-user-name[title]')).toHaveCount(0)
  expect(membershipReads).toEqual(['eq.fixture-user'])
  expect(reads).toEqual([])
  expect(writes).toEqual([])
})

test('admin filters, switches organization and retries a rejected creation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  const { reads, writes } = await openApp(page, assets, {
    memberships: [membership('a', 'Escuela A', 'org_admin'), membership('b', 'Escuela B', 'org_owner')],
    periods: [
      { id: '1', org_id: 'a', name: 'Música', starts_on: '2027-04-01', ends_on: '2027-05-01', status: 'active' },
      { id: '2', org_id: 'a', name: 'Verano', starts_on: '2027-01-01', ends_on: '2027-03-01', status: 'draft' },
    ],
    rejectInsert: true,
  })
  const button = (name) => page.getByRole('button', { name })
  const choose = async (label, option) => {
    await page.getByRole('combobox', { name: label, exact: true }).click()
    await page.getByRole('option', { name: option, exact: true }).click()
  }
  await page.goto(new URL(periodPath, page.url()).href)
  await expect(page).toHaveURL(new RegExp(periodPath + '$'))
  await expect(page.getByRole('heading', { name: linkName })).toBeVisible()
  await expect(page.getByText('Las sedes que heredan el calendario de esta organización usan el mismo período.')).toBeVisible()
  const names = page.getByRole('rowheader')
  await expect(names).toHaveText(['Música', 'Verano'])
  await button(/^Inicio/).click()
  await expect(names).toHaveText(['Verano', 'Música'])
  const search = page.getByRole('searchbox', { name: 'Buscar por nombre' })
  await search.fill('musica')
  await expect(names).toHaveText(['Música'])
  const filter = page.getByRole('combobox', { name: 'Estado', exact: true })
  const fit = () => expect(page.evaluate(() => document.documentElement.scrollWidth)).resolves.toBe(320)
  const target = (locator) => expect.poll(async () => {
    const { width, height } = await locator.boundingBox()
    return Math.min(width, height)
  }).toBeGreaterThanOrEqual(44)
  await fit()
  for (const control of [search, filter, page.getByRole('combobox', { name: 'Organización' }),
    button('Nuevo período'), button(/^Inicio/), button('Limpiar filtros')]) await target(control)
  await filter.press('ArrowDown')
  await expect(page.getByRole('listbox')).toBeVisible()
  await fit()
  for (const option of await page.getByRole('option').all()) await target(option)
  await page.keyboard.press('Escape')
  await expect(filter.locator('[data-slot="select-value"]')).toHaveText('Todos')
  await expect(names).toHaveText(['Música'])
  await choose('Estado', 'Borrador')
  await expect(page.getByText('No hay períodos que coincidan')).toBeVisible()
  await expect(page.getByText('0 de 2 períodos')).toBeVisible()
  await button('Limpiar filtros').click()
  await expect(names).toHaveText(['Verano', 'Música'])

  await button('Nuevo período').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Organización: Escuela A')).toBeVisible()
  const name = dialog.getByRole('textbox', { name: 'Nombre del período' })
  const start = dialog.getByLabel('Fecha de inicio')
  const end = dialog.getByLabel('Fecha de fin')
  await expect(name).toBeFocused()
  const initialStatus = dialog.getByRole('combobox', { name: 'Estado' })
  await expect(initialStatus.locator('[data-slot="select-value"]')).toHaveText('Borrador')
  await fit()
  for (const control of [name, start, end, initialStatus]) await target(control)
  await name.fill('  Otoño  ')
  await start.fill('2027-10-01')
  await end.fill('2027-09-01')
  await button('Crear período').click()
  await expect(dialog.getByRole('alert')).toHaveText('La fecha de fin no puede ser anterior a la fecha de inicio.')
  expect(writes).toEqual([])
  await end.fill('2027-10-01')
  await button('Crear período').click()
  await expect(dialog.getByRole('alert')).toHaveText('No se guardó el período. Tus datos siguen en el formulario.')
  await expect(name).toHaveValue('  Otoño  ')
  await expect(start).toHaveValue('2027-10-01')
  await expect(end).toHaveValue('2027-10-01')
  await button('Crear período').click()
  await expect(dialog).toBeHidden()
  await expect(names).toHaveText(['Verano', 'Música', 'Otoño'])
  expect(writes).toEqual(Array(2).fill({
    org_id: 'a', name: 'Otoño', starts_on: '2027-10-01', ends_on: '2027-10-01', status: 'draft',
  }))

  await search.fill('otoño')
  await choose('Organización', 'Escuela B')
  await expect(page.getByText('Aún no hay períodos')).toBeVisible()
  await expect(page.getByText('0 períodos', { exact: true })).toBeVisible()
  await expect(search).toHaveValue('')
  expect(reads).toEqual(['eq.a', 'eq.a', 'eq.b'])
})

test('ineligible memberships do not expose the new route or disturb existing navigation', async ({ page }) => {
  const { reads, writes } = await openApp(page, assets, {
    memberships: [membership('a', 'Escuela A', 'org_admin', 'pending'), membership('b', 'Escuela B', 'org_member')],
  })
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('link', { name: 'Go to Organizations' }).click()
  await expect(page).toHaveURL(/\/organizations$/)
  for (const path of [periodPath, dashboardPath]) {
    await page.goto(new URL(path, page.url()).href)
    await expect(page).toHaveURL(/\/organizations$/)
    await expect(page.getByRole('navigation', { name: 'Navegación académica' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Menú de Academia' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /Dashboard académico|Períodos académicos/ })).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'Open menu' }).click()
  await expect(page.getByRole('link', { name: linkName })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Academia', exact: true })).toHaveCount(0)
  expect(reads).toEqual([])
  expect(writes).toEqual([])
})

test('long organization names fit the closed selector and open menu at 320px', async ({ page }) => {
  const name = 'Conservatorio Intermunicipal de Música y Artes Escénicas del Valle'
  await page.setViewportSize({ width: 320, height: 800 })
  await openApp(page, assets, { memberships: [membership('a', name, 'org_owner'), membership('b', 'Escuela B', 'org_admin')] })
  await page.goto(new URL(periodPath, page.url()).href)
  await expect(page.getByRole('heading', { name: 'Períodos académicos' })).toBeVisible({ timeout: 15_000 })
  const selector = page.getByRole('combobox', { name: 'Organización' })
  await expect(selector.locator('[data-slot="select-value"]')).toHaveText(name)
  const width = () => page.evaluate(() => document.documentElement.scrollWidth)
  await expect.poll(width).toBe(320)
  await selector.click()
  const menu = page.getByRole('listbox')
  await expect(menu.getByRole('option', { name, exact: true })).toBeVisible()
  await expect.poll(width).toBe(320)
  await expect.poll(async () => {
    const box = await menu.boundingBox()
    return Boolean(box && box.x >= 0 && box.x + box.width <= 320)
  }).toBe(true)
})
