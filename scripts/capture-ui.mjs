#!/usr/bin/env node
/**
 * Capture a UI state as a PNG, for the before/after evidence a UI PR needs.
 *
 * The app is a local-only stack (docs/local-dev.md), so this logs in with the
 * seed owner and then screenshots one viewport-sized state. Run it once on the
 * base branch and once on the change, then attach both to the PR:
 *
 *   node scripts/capture-ui.mjs --out /tmp/before.png
 *   node scripts/capture-ui.mjs --out /tmp/after.png --click '[aria-label="Edit home"]'
 *   node scripts/capture-ui.mjs --out /tmp/after-undo.png --click '[aria-label="Edit home"]' \
 *     --then '[role="switch"][aria-checked="true"]'
 *   # `gh pr comment --attach` needs `gh` >= 2.90 and the `<file>#<alt text>` form:
 *   gh pr comment 123 --body-file body.md \
 *     --attach /tmp/before.png#Before \
 *     --attach /tmp/after.png#After
 *
 * With an older `gh`, drag both PNGs into the comment box on github.com instead:
 * GitHub uploads them and inserts the markdown image links into the body.
 *
 * Usage:
 *   node scripts/capture-ui.mjs --out <file.png> [--click <selector>] [--then <selector>]
 *                               [--path /] [--url http://localhost:5173] [--wait 400]
 *
 * Environment:
 *   CEMURM_EMAIL / CEMURM_PASSWORD   defaults to the demo owner in the seed
 *   PLAYWRIGHT_CHROMIUM_PATH         only needed if the browser is not in the
 *                                    default Playwright cache
 */

import { chromium } from 'playwright';

const args = parseArgs(process.argv.slice(2));
const out = args.out;
if (!out) {
  console.error('capture-ui: --out <file.png> is required');
  process.exit(2);
}

const baseUrl = args.url ?? 'http://localhost:5173';
const route = args.path ?? '/';
const email = process.env.CEMURM_EMAIL ?? 'demo@cemurm.app';
const password = process.env.CEMURM_PASSWORD ?? 'password1234';

const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
    : undefined,
);
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  reducedMotion: 'reduce',
});
const page = await context.newPage();

try {
  await page.goto(`${baseUrl}/auth`, { waitUntil: 'domcontentloaded' });
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith('/auth'), { timeout: 15000 });
  await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });

  for (const selector of [args.click, args.then].filter(Boolean)) {
    await page.click(selector);
    // The sheet animates in; a fixed pause is more honest than waiting for an
    // animation that reduced motion has already collapsed.
    await page.waitForTimeout(Number(args.wait ?? 400));
  }

  await page.screenshot({ path: out });
  console.log(`capture-ui: wrote ${out}`);
} finally {
  await browser.close();
}

/** @param {string[]} argv @returns {Record<string, string>} */
function parseArgs(argv) {
  /** @type {Record<string, string>} */
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    if (!argv[index].startsWith('--')) continue;
    parsed[argv[index].slice(2)] = argv[index + 1];
    index += 1;
  }
  return parsed;
}
