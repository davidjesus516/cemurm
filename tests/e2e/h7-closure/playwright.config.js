/* global process */
import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Standalone H7 acceptance: the parent owns both processes and the disposable
// migrated/seeded stack. In particular, do NOT import the stock config: its
// globalSetup starts Supabase and resets the database.
const suiteDir = fileURLToPath(new URL('.', import.meta.url));
const app = new URL(process.env.H7_APP_URL || 'http://127.0.0.1:5173');
const api = new URL(process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321');
for (const url of [app, api]) {
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error('H7 acceptance requires loopback HTTP app and API URLs');
  }
}
if (!process.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  throw new Error('H7 acceptance requires VITE_SUPABASE_PUBLISHABLE_KEY');
}

export default defineConfig({
  testDir: suiteDir,
  testMatch: '*.spec.js',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  outputDir: join(tmpdir(), `cemurm-h7-closure-${process.pid}`),
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: app.origin,
    serviceWorkers: 'block',
    trace: 'off',
    screenshot: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
