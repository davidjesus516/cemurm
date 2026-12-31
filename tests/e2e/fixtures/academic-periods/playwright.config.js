import { defineConfig } from '@playwright/test'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'

export default defineConfig({
  testDir: '../../specs',
  testMatch: ['academic-periods.spec.js', 'academic-rail.spec.js', 'academic-dashboard.spec.js'],
  outputDir: `${tmpdir()}/academic-periods-${randomUUID()}`,
  workers: 1,
  timeout: 45_000,
})
