import { expect, test } from '@playwright/test'
import { buildApp, openApp } from '../fixtures/academic-periods/app.js'

let assets
const initialName = 'Semestre de preparación'
const startDate = '2027-01-01'
const endDate = '2027-05-01'
test.beforeAll(async () => {
  test.setTimeout(180_000) // Cold in-memory build; browser assertions keep their normal timeout.
  assets = await buildApp()
})

function periodActions(page, name = initialName) {
  return page.getByRole('button', { name: `Más acciones: ${name}`, exact: true })
}

function editAction(page) {
  return page.getByRole('menu').getByRole('menuitem', { name: 'Editar', exact: true })
}

async function openPeriods(page, { status = 'draft', updateErrors, periodName = initialName, siblingName = 'Otro período' } = {}) {
  const period = { id: '1', org_id: 'a', name: periodName, starts_on: startDate, ends_on: endDate, status }
  const calls = await openApp(page, assets, {
    memberships: ['a', 'b'].map((id) => ({
      id, org_id: id, role: 'org_admin', status: 'active', organizations: { id, name: `Escuela ${id}` },
    })),
    periods: [period, { ...period, id: '2', name: siblingName }, { ...period, org_id: 'b', name: 'Otra organización' }],
    updateErrors,
  })
  await page.goto(new URL('/education/periods', page.url()).href)
  const dialog = page.getByRole('dialog')
  return { ...calls, dialog,
    name: dialog.getByRole('textbox', { name: 'Nombre del período' }),
    start: dialog.getByLabel('Fecha de inicio'), end: dialog.getByLabel('Fecha de fin'),
    state: dialog.getByRole('combobox', { name: 'Estado' }), save: dialog.getByRole('button', { name: 'Guardar cambios' }),
  }
}

async function choose(page, combobox, option) {
  await combobox.click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

test('new period is ready to type on pointer and keyboard open, and dismisses back to its trigger', async ({ page }) => {
  const { dialog, name, writes, updates } = await openPeriods(page)
  const create = page.getByRole('button', { name: 'Nuevo período', exact: true })
  await create.click()
  await expect(dialog).toHaveAccessibleName('Nuevo período')
  await expect(name).toBeFocused()
  await page.keyboard.type('Nuevo borrador')
  await expect(name).toHaveValue('Nuevo borrador')
  await expect.soft(name).toHaveCSS('outline-style', 'solid', { timeout: 1_000 })
  await expect.soft(name).toHaveCSS('outline-width', '2px', { timeout: 1_000 })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(create).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(name).toBeFocused()
  await expect(name).toHaveValue('')
  await page.keyboard.type('Por teclado')
  await expect(name).toHaveValue('Por teclado')
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(dialog).toBeHidden()
  await expect(create).toBeFocused()
  expect(writes).toEqual([])
  expect(updates).toEqual([])
})

test('actions restore focus on Escape and hand keyboard editing off to the name field', async ({ page }) => {
  const { dialog, name, writes, updates } = await openPeriods(page)
  const actions = periodActions(page)
  await expect(actions).toBeEnabled({ timeout: 2_000 })
  const menu = page.getByRole('menu')
  const item = editAction(page)
  await actions.click()
  await expect(menu.getByRole('menuitem')).toHaveCount(1)
  await expect(item).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(actions).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(item).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(menu).toBeHidden()
  await expect(dialog).toHaveAccessibleName('Editar período')
  await expect(name).toBeFocused()
  await page.keyboard.press('End')
  await page.keyboard.type(' por teclado')
  await expect(name).toHaveValue(`${initialName} por teclado`)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(actions).toBeFocused()
  expect(writes).toEqual([])
  expect(updates).toEqual([])
})

test('edits one draft in its organization at 320px, without polluting creation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  const { dialog, name, start, end, state, save, reads, writes, updates } = await openPeriods(page)
  const actions = periodActions(page)
  await expect(actions).toBeVisible()
  await expect(periodActions(page, 'Otro período')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Editar/ })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const table = page.getByRole('table').locator('..')
  expect(await table.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
  await actions.scrollIntoViewIfNeeded()
  await expect(actions).toBeInViewport({ ratio: 1 })
  const box = await actions.boundingBox()
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  await actions.click()
  await expect(editAction(page)).toHaveText('Editar')
  await editAction(page).click()
  await expect(dialog).toHaveAccessibleName('Editar período')
  await expect(name).toBeFocused()
  await expect(name).toHaveValue(initialName)
  await expect(start).toHaveValue(startDate)
  await expect(end).toHaveValue(endDate)
  await expect(state.locator('[data-slot="select-value"]')).toHaveText('Borrador')
  await name.fill('Semestre actualizado')
  await end.fill('2027-06-30')
  await choose(page, state, 'Activo')
  await save.click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('row', { name: /Semestre actualizado/ })).toContainText('Activo')
  await expect(page.getByRole('rowheader')).toHaveCount(2)
  expect(reads).toEqual(['eq.a', 'eq.a'])
  expect(updates).toEqual([{ org: 'eq.a', id: 'eq.1', input: {
    name: 'Semestre actualizado', starts_on: startDate, ends_on: '2027-06-30', status: 'active',
  } }])
  expect(writes).toEqual([])
  await page.getByRole('button', { name: 'Nuevo período' }).click()
  await expect(dialog).toHaveAccessibleName('Nuevo período')
  for (const field of [name, start, end]) await expect(field).toHaveValue('')
  await expect(state.locator('[data-slot="select-value"]')).toHaveText('Borrador')
  await expect(dialog.getByRole('button', { name: 'Crear período' })).toBeVisible()
})

test('a closed period only permits renaming', async ({ page }) => {
  const { dialog, name, start, end, state, save, updates, writes } = await openPeriods(page, { status: 'closed' })
  await periodActions(page).click()
  await editAction(page).click()
  await expect(name).toHaveValue(initialName)
  for (const field of [start, end, state]) await expect(field).toHaveCount(0)
  await name.fill('  Histórico  ')
  await save.click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('row', { name: /Histórico/ })).toContainText('Cerrado')
  expect(updates).toEqual([{ org: 'eq.a', id: 'eq.1', input: { name: 'Histórico' } }])
  expect(writes).toEqual([])
})

const conflicts = [
  [409, '23505', 'duplicate key value violates unique', 'academic_periods_unique_org_name', 'Ya existe un período con ese nombre en esta organización.'],
  [409, '23P01', 'conflicting key value violates exclusion', 'academic_periods_no_confirmed_overlap', 'Las fechas coinciden con las de otro período activo o cerrado de esta organización.'],
  [400, '23514', 'new row for relation "academic_periods" violates check', 'academic_periods_nonblank_name', 'Escribe el nombre del período.'],
  [400, '23514', 'new row for relation "academic_periods" violates check', 'academic_periods_finite_dates', 'Ingresa fechas de inicio y fin válidas.'],
  [409, '23505', 'duplicate key value violates unique', 'academic_periods_pkey', 'No se guardó el período. Tus datos siguen en el formulario.'],
  [400, '23514', 'new row for relation "academic_periods" violates check', 'academic_periods_unique_org_name', 'No se guardó el período. Tus datos siguen en el formulario.'],
]

test('known conflicts show their reason and other errors stay generic; all preserve the active edit', async ({ page }) => {
  const updateErrors = conflicts.map(([status, code, prefix, constraint]) => ({
    status, json: { code, message: `${prefix} constraint "${constraint}"`, details: 'Fixture details', hint: null },
  }))
  const { dialog, name, start, end, state, save, reads, writes, updates } = await openPeriods(page, {
    status: 'active', updateErrors, periodName: 'Primavera 2027', siblingName: 'Otoño 2027',
  })
  await periodActions(page, 'Primavera 2027').click()
  await editAction(page).click()
  await name.fill('  Otoño 2027  ')
  await start.fill('2027-02-01')
  await end.fill('2027-06-15')
  await choose(page, state, 'Cerrado')
  for (const [, , , , reason] of conflicts) {
    await save.click()
    await expect(dialog.getByRole('alert')).toHaveText(reason)
    await expect(name).toHaveValue('  Otoño 2027  ')
    await expect(start).toHaveValue('2027-02-01')
    await expect(end).toHaveValue('2027-06-15')
    await expect(state.locator('[data-slot="select-value"]')).toHaveText('Cerrado')
  }
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('row', { name: /Primavera 2027/ })).toContainText('Activo')
  await expect(page.getByRole('rowheader', { name: 'Otoño 2027' })).toBeVisible()
  await expect(page.getByRole('rowheader')).toHaveCount(2)
  expect(reads).toEqual(['eq.a'])
  expect(writes).toEqual([])
  expect(updates).toEqual(Array(conflicts.length).fill({ org: 'eq.a', id: 'eq.1', input: {
    name: 'Otoño 2027', starts_on: '2027-02-01', ends_on: '2027-06-15', status: 'closed',
  } }))
})
