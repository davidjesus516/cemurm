import { defineConfig } from '@playwright/test'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'

export default defineConfig({
  testDir: '../../specs',
  testMatch: 'academic-period-edit.spec.js',
  outputDir: `${tmpdir()}/academic-period-edit-${randomUUID()}`,
  workers: 1,
  timeout: 15_000,
})
