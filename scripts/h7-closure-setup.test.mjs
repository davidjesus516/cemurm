import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const keys = ['education', 'sessions', 'materials', 'observations', 'inventory'];
const demo = '10000000-0000-0000-0000-0000000000a1';
const isolation = '10000000-0000-0000-0000-0000000000a2';

async function runFixture({ missing = false, badAuth = false, badIsolation = false, badReadback = false } = {}) {
  const rows = Object.fromEntries([demo, isolation].map((org) => [org, Object.fromEntries(keys.map((k) => [k, true]))]));
  if (badIsolation) rows[isolation].education = false;
  const calls = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const data = JSON.parse(body);
    calls.push({ path: req.url, data });
    res.setHeader('content-type', 'application/json');
    if (req.url === '/auth/v1/token?grant_type=password') {
      res.statusCode = badAuth ? 401 : 200;
      const access = data.email === 'demo@cemurm.app' ? 'fake-demo-token' :
        data.email === 'isolation@cemurm.app' ? 'fake-isolation-token' : null;
      res.end(JSON.stringify(badAuth ? { message: 'secret error body' } : { access_token: access }));
    } else if (req.url === '/rest/v1/rpc/get_org_modules') {
      const org = data.p_org_id;
      const expected = org === demo ? 'Bearer fake-demo-token' : 'Bearer fake-isolation-token';
      if (req.headers.authorization !== expected) {
        res.statusCode = 403;
        res.end(JSON.stringify({ message: 'not authorized' }));
      } else {
        res.end(JSON.stringify(keys.map((k) => ({ module_key: k, enabled: rows[org][k] || (badReadback && org === demo && k === 'education') }))));
      }
    } else if (req.url === '/rest/v1/rpc/toggle_org_module') {
      if (req.headers.authorization !== 'Bearer fake-demo-token' || data.p_org_id !== demo) {
        res.statusCode = 403;
        res.end(JSON.stringify({ message: 'not authorized' }));
      } else {
        rows[data.p_org_id][data.p_module_key] = data.p_enable;
        res.end(JSON.stringify({ org_id: data.p_org_id, module_key: data.p_module_key, enabled: data.p_enable }));
      }
    } else {
      res.statusCode = 404;
      res.end('{}');
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const child = spawn(process.execPath, ['scripts/h7-closure-setup.mjs'], {
    env: {
      PATH: process.env.PATH,
      VITE_SUPABASE_URL: `http://127.0.0.1:${server.address().port}`,
      ...(!missing && { VITE_SUPABASE_PUBLISHABLE_KEY: 'private-publishable-key' }),
    },
  });
  let stdout = ''; let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  try {
    const [code] = await once(child, 'exit');
    return { code, stdout, stderr, calls, rows };
  } finally {
    server.close();
  }
}

test('prepares five off through owner auth and public RPC; other org remains fully enabled', async () => {
  const result = await runFixture();
  assert.equal(result.code, 0);
  assert.equal(result.stdout, 'H7 fixture ready: five demo modules off; isolation enabled\n');
  assert.equal(result.stderr, '');
  assert.deepEqual(result.calls.map(({ path }) => path), [
    '/auth/v1/token?grant_type=password', '/auth/v1/token?grant_type=password',
    '/rest/v1/rpc/get_org_modules', '/rest/v1/rpc/get_org_modules',
    ...keys.map(() => '/rest/v1/rpc/toggle_org_module'),
    '/rest/v1/rpc/get_org_modules', '/rest/v1/rpc/get_org_modules',
  ]);
  assert.deepEqual(result.calls.filter(({ path }) => path.endsWith('/toggle_org_module')).map(({ data }) => data),
    keys.map((key) => ({ p_org_id: demo, p_module_key: key, p_enable: false })));
  assert.ok(keys.every((k) => result.rows[demo][k] === false && result.rows[isolation][k] === true));
  assert.deepEqual(result.calls.filter(({ path }) => path.includes('/token')).map(({ data }) => data.email),
    ['demo@cemurm.app', 'isolation@cemurm.app']);
  assert.ok(!JSON.stringify([result.stdout, result.stderr]).includes('fake-'));
});

test('missing key and failed auth fail closed without writes or leaking credentials', async () => {
  for (const opts of [{ missing: true }, { badAuth: true }]) {
    const result = await runFixture(opts);
    assert.equal(result.code, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /H7 fixture: (missing publishable key|authentication failed)/);
    assert.ok(!result.stderr.includes('secret error body'));
    assert.equal(result.calls.filter(({ path }) => path.endsWith('/toggle_org_module')).length, 0);
    assert.ok(keys.every((k) => result.rows[demo][k]));
  }
});

test('invalid isolation precondition fails before toggling; invalid readback fails rather than claiming success', async () => {
  const invalid = await runFixture({ badIsolation: true });
  assert.equal(invalid.code, 1);
  assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /isolation state invalid/);
  assert.equal(invalid.calls.filter(({ path }) => path.endsWith('/toggle_org_module')).length, 0);
  assert.ok(keys.every((k) => invalid.rows[demo][k]));
  const readback = await runFixture({ badReadback: true });
  assert.equal(readback.code, 1);
  assert.equal(readback.stdout, '');
  assert.match(readback.stderr, /demo state invalid/);
  assert.equal(readback.calls.filter(({ path }) => path.endsWith('/toggle_org_module')).length, 5);
});
