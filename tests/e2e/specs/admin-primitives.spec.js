import { expect, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
const path = (relative) => fileURLToPath(new URL(relative, import.meta.url))
// Give the unstyled fixture the dialog's portal stacking, without loading the app.
const html = '<style>[data-slot=dialog-content]{position:fixed;inset:25%;z-index:50}</style><div id="root"></div><script type="module" src="/fixture.js"></script>'
let script
test.beforeAll(async () => {
  const result = await build({
    configFile: false, envFile: false, logLevel: 'error',
    define: { 'process.env.NODE_ENV': '"development"' },
    resolve: { alias: { '@': path('../../../src') } },
    build: { write: false, copyPublicDir: false, minify: false,
      lib: { entry: path('../fixtures/admin-primitives/fixture.jsx'), formats: ['es'], fileName: 'fixture' },
    },
  })
  script = result[0].output[0].code
})
test.beforeEach(async ({ page }) => {
  await page.route('http://admin-primitives.test/**', (route) =>
    route.request().url().endsWith('/fixture.js')
      ? route.fulfill({ contentType: 'text/javascript', body: script })
      : route.fulfill({ contentType: 'text/html', body: html }))
  await page.goto('http://admin-primitives.test/')
})
test('focuses the first field, keeps entries on failure, and closes on success or cancel', async ({ page }) => {
  const button = (name) => page.getByRole('button', { name })
  await button('Abrir').click()
  const name = page.getByRole('textbox', { name: 'Nombre' })
  const dialog = page.getByRole('dialog', { name: 'Período' })
  await expect(name).toBeFocused()
  await button('Guardar').click()
  expect(await page.evaluate(() => window.fixture.submissions.length)).toBe(0)
  await name.fill('Semestre')
  await button('Guardar').click()
  await expect(button('Guardar')).toBeDisabled()
  await expect(button('Cancelar')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await page.evaluate(() => window.fixture.submissions[0].reject(new Error('No se guardó')))
  await expect(page.getByRole('alert')).toHaveText('No se guardó')
  await expect(name).toHaveValue('Semestre')
  await button('Guardar').click()
  expect(await page.evaluate(() => window.fixture.submissions.map(({ value }) => value))).toEqual(['Semestre', 'Semestre'])
  await page.evaluate(() => window.fixture.submissions[1].resolve())
  await expect(dialog).toBeHidden()
  await button('Abrir').click()
  await button('Cancelar').click()
  await expect(dialog).toBeHidden()
})
test('ignores a save from a previous controlled opening', async ({ page }) => {
  const dialog = page.getByRole('dialog', { name: 'Período' })
  const name = dialog.getByRole('textbox', { name: 'Nombre' })
  await page.getByRole('button', { name: 'Abrir' }).click()
  await name.fill('Anterior')
  await name.press('Enter')
  await page.evaluate(() => window.fixture.setOpen(false))
  await expect(dialog).toBeHidden()
  await page.evaluate(() => window.fixture.setOpen(true))
  await name.fill('Nuevo')
  await name.press('Enter')
  await page.evaluate(() => window.fixture.submissions[0].resolve())
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await expect(dialog).toBeVisible()
  await expect(name).toHaveValue('Nuevo')
  await expect(dialog.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  await page.evaluate(() => window.fixture.submissions[1].resolve())
  await expect(dialog).toBeHidden()
})
test('scopes results to the current org, replaces retries and aborts on unmount', async ({ page }) => {
  const output = page.getByRole('status')
  const waitForRequest = (total) => expect.poll(() => page.evaluate(() => window.fixture.requests.length)).toBe(total)
  const resolve = (index, value) => page.evaluate(([i, text]) => window.fixture.requests[i].resolve(text), [index, value])
  const aborted = (index) => page.evaluate((i) => window.fixture.requests[i].signal.aborted, index)
  const reload = () => page.getByRole('button', { name: 'Recargar' }).click()
  await waitForRequest(2)
  expect(await aborted(0)).toBe(true)
  await resolve(1, 'Privado A')
  await expect(output).toHaveText('Privado A')
  await page.getByRole('button', { name: 'Cambiar organización' }).click()
  await waitForRequest(3)
  await expect(output).toHaveText('Cargando')
  expect(await page.evaluate(() => window.fixture.paints.filter(({ org, data }) => org === 'B' && data === 'Privado A'))).toEqual([])
  await page.evaluate(() => window.fixture.requests[2].reject(new Error('Sin conexión')))
  await expect(output).toHaveText('Sin conexión')
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await waitForRequest(4)
  await reload()
  await waitForRequest(5)
  expect(await aborted(3)).toBe(true)
  await resolve(4, 'Público B')
  await resolve(3, 'Obsoleto')
  await expect(output).toHaveText('Público B')
  await reload()
  await waitForRequest(6)
  await page.getByRole('button', { name: 'Desmontar' }).click()
  expect(await aborted(5)).toBe(true)
  await resolve(5, 'Tarde')
  await expect(output).toHaveCount(0)
})
