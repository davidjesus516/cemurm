/* global process */
import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load the developer's local env for test runs. `dotenv.config` does not
// override variables that are already set, so the CI workflow's environment
// (which carries VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY) wins.
dotenv.config({ path: '.env.local' });

function resolvePath(relativePath) {
  return join(__dirname, relativePath);
}

// The dev server is part of the harness, not something the developer is
// expected to have running. Before this block existed `baseURL` below named a
// port nobody served, and every test still passed: the fixture smoke spec only
// inspects object shapes and posts to GoTrue directly, and `injectSession`'s
// `page.goto('/')` was never called. A suite that cannot fail when the app does
// not boot is not an E2E suite, so Playwright now owns the server's lifecycle.
//
// `--strictPort` is load-bearing. Without it Vite silently moves to 5174 when
// 5173 is busy and `baseURL` keeps pointing at whatever was already there — a
// green run against a process this config does not control.
//
// `reuseExistingServer` is a local convenience only: reusing a dev server left
// running from an earlier session measures code that may no longer be in the
// tree. CI=1 forbids both behaviours and forces a fresh server.
const serverEnv = {};
for (const key of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']) {
  // Forward only values that exist. An empty string would win over the value
  // Vite loads from `.env.local`, because process.env takes precedence over
  // `.env*` files — so a filtered object is not the same as no object.
  if (process.env[key]) serverEnv[key] = process.env[key];
}

const baseConfig = {
  baseURL: 'http://localhost:5173',
  trace: 'on-first-retry',
  retries: 2,
  timeout: 30_000,
  actionTimeout: 10_000,
  navigationTimeout: 30_000,
};

/** @type {import('@playwright/test').PlaywrightTestConfig} */
export default defineConfig({
  testDir: 'tests/e2e/specs',
  outputDir: 'test-results',
  globalSetup: resolvePath('./tests/e2e/global-setup'),
  globalTeardown: resolvePath('./tests/e2e/global-teardown'),
  webServer: {
    command: 'pnpm dev --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: serverEnv,
  },
  reporter: [
    ['html', { open: 'never' }],
    ['github'],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],
  use: {
    ...baseConfig,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...baseConfig,
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-features=WebHID,WebMIDI'],
        },
      },
      // No `grep` and no `grepInvert` here: a test must match `grep` AND not
      // match `grepInvert`, so setting both to the same regex made chromium
      // select nothing. `@chromium-only` means "chromium only", which is
      // expressed by excluding it from firefox and webkit below and leaving
      // chromium unfiltered so untagged tests still run.
    },
    {
      name: 'firefox',
      use: { ...baseConfig, ...devices['Desktop Firefox'] },
      grepInvert: /@chromium-only/,
    },
    {
      name: 'webkit',
      use: { ...baseConfig, ...devices['Desktop Safari'] },
      grepInvert: /@chromium-only/,
    },
  ],
  // Stage Mode tests get 60s timeout via test.use({ timeout: 60_000 }) in spec files
});