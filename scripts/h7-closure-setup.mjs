// Prepare only the runner-owned, freshly reset H7 seed via the same public RPCs as the app.
// Never print credentials, tokens, response bodies, or authorization headers.
import { demoUser, isolationUser, demoOrgId, isolationOrgId } from '../tests/e2e/fixtures/users.js';

const keys = ['education', 'sessions', 'materials', 'observations', 'inventory'];

async function main() {
  const api = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!key) throw new Error('missing publishable key');
  if (!api) throw new Error('missing API URL');
  const url = new URL(api);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('API URL must be loopback HTTP');
  }
  const endpoint = url.origin;
  async function post(path, data, token) {
    let response;
    try {
      response = await fetch(`${endpoint}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: key,
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new Error('request failed');
    }
    if (!response.ok) throw new Error(path.includes('/token') ? 'authentication failed' : 'RPC failed');
    try { return await response.json(); } catch { throw new Error('invalid API response'); }
  }
  async function authenticate(user) {
    const session = await post('/auth/v1/token?grant_type=password', {
      email: user.email, password: user.password,
    });
    if (typeof session?.access_token !== 'string' || !session.access_token) {
      throw new Error('authentication failed');
    }
    return session.access_token;
  }
  const ownerToken = await authenticate(demoUser);
  const isolationToken = await authenticate(isolationUser);
  const modules = (org, token) => post('/rest/v1/rpc/get_org_modules', { p_org_id: org }, token);
  function assertState(rows, enabled, label) {
    if (!Array.isArray(rows) || rows.length !== keys.length ||
        new Set(rows.map((row) => row.module_key)).size !== keys.length ||
        !keys.every((keyName) => rows.some((row) => row.module_key === keyName && row.enabled === enabled))) {
      throw new Error(`${label} state invalid`);
    }
  }
  // Validate both orgs before any write; only the demo owner can change demo state.
  assertState(await modules(isolationOrgId, isolationToken), true, 'isolation');
  assertState(await modules(demoOrgId, ownerToken), true, 'demo baseline');
  for (const moduleKey of keys) {
    const row = await post('/rest/v1/rpc/toggle_org_module', {
      p_org_id: demoOrgId, p_module_key: moduleKey, p_enable: false,
    }, ownerToken);
    if (row?.org_id !== demoOrgId || row.module_key !== moduleKey || row.enabled !== false) {
      throw new Error('toggle response invalid');
    }
  }
  assertState(await modules(demoOrgId, ownerToken), false, 'demo');
  assertState(await modules(isolationOrgId, isolationToken), true, 'isolation');
  console.log('H7 fixture ready: five demo modules off; isolation enabled');
}

main().catch((error) => {
  // Error messages above are controlled constants, not raw HTTP payloads or secrets.
  console.error(`H7 fixture: ${error.message}`);
  process.exitCode = 1;
});
