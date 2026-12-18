import { readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { deserialize } from 'node:v8'
import { build } from 'vite'

const origin = 'http://academic-periods.test'
const user = { id: 'fixture-user', email: 'fixture@example.test', user_metadata: {} }
const mime = { js: 'text/javascript', css: 'text/css', html: 'text/html' }

export async function buildApp() {
  // Standalone runs can compile once outside the per-test hook timeout.
  const prebuilt = env.ACADEMIC_PERIODS_FIXTURE_ASSETS
  if (prebuilt) return deserialize(await readFile(prebuilt))
  const result = await build({
    envFile: false,
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(origin),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('fixture-key'),
    },
    build: { write: false, copyPublicDir: false, reportCompressedSize: false, minify: false },
  })
  return new Map(result.output.map((item) => [
    '/' + item.fileName,
    { body: item.code ?? item.source, contentType: mime[item.fileName.split('.').at(-1)] },
  ]))
}

export async function openApp(page, assets, { memberships, periods = [], rejectInsert = false, updateErrors = [], rejectMemberships = false }) {
  const membershipReads = []
  const reads = []
  const writes = []
  const updates = []
  await page.addInitScript((fixtureUser) => {
    localStorage.setItem('sb-academic-periods-auth-token', JSON.stringify({
      user: fixtureUser, access_token: 'fixture', refresh_token: 'fixture', expires_at: 4_000_000_000,
    }))
  }, user)
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    const path = url.pathname
    if (path === '/auth/v1/user') return route.fulfill({ json: user })
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204 })
    if (path === '/rest/v1/rpc/my_age_status') return route.fulfill({ json: [{ dob_known: true, is_minor: false }] })
    if (path === '/rest/v1/org_memberships') {
      membershipReads.push(url.searchParams.get('user_id'))
      if (rejectMemberships) return route.fulfill({ status: 500, json: { message: 'Fixture membership read failed' } })
      return route.fulfill({ json: memberships })
    }
    if (path === '/rest/v1/academic_periods') {
      if (route.request().method() === 'POST') {
        const input = route.request().postDataJSON()
        writes.push(input)
        if (rejectInsert && writes.length === 1) return route.fulfill({ status: 400, json: { message: 'Fixture rejection' } })
        const row = { id: 'new-period', ...input }
        periods.push(row)
        return route.fulfill({ status: 201, json: row })
      }
      const filter = url.searchParams.get('org_id')
      if (route.request().method() === 'PATCH') {
        const id = url.searchParams.get('id')
        const input = route.request().postDataJSON()
        const rejection = updateErrors[updates.length]
        updates.push({ org: filter, id, input })
        const row = periods.find(({ id: periodId, org_id }) => filter === `eq.${org_id}` && id === `eq.${periodId}`)
        if (!row) return route.fulfill({ status: 406, json: {
          code: 'PGRST116', message: 'Cannot coerce the result to a single JSON object', details: 'The result contains 0 rows', hint: null,
        } })
        if (rejection) return route.fulfill(rejection)
        return route.fulfill({ json: Object.assign(row, input) })
      }
      reads.push(filter)
      return route.fulfill({ json: periods.filter(({ org_id }) => filter === `eq.${org_id}`) })
    }
    if (path.startsWith('/rest/v1/')) return route.fulfill({ json: [] })
    const asset = assets.get(path) ?? (route.request().isNavigationRequest() && assets.get('/index.html'))
    return asset ? route.fulfill(asset) : route.fulfill({ status: 404 })
  })
  await page.goto(origin + '/settings')
  return { membershipReads, reads, writes, updates }
}
