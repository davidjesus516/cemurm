import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
// Run this spec alone without the app's Supabase setup.
export default defineConfig({
  testDir: '../../specs',
  testMatch: 'admin-primitives.spec.js',
  outputDir: `${tmpdir()}/admin-primitives-${randomUUID()}`,
})
