import { afterAll, describe, expect, it } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = process.cwd()
const workflow = readFileSync(join(root, '.github/workflows/pr-size.yml'), 'utf8')
const scratch = mkdtempSync(join(tmpdir(), 'cemurm-pr-size-'))
const env = { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid' }
const git = (...args) => execFileSync('git', args, { cwd: scratch, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const commit = (file, content) => {
  writeFileSync(join(scratch, file), content)
  git('add', '--', file)
  git('commit', '-m', 'test fixture')
  return git('rev-parse', 'HEAD')
}
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

git('init', '-b', 'base')
const base = commit('base.txt', 'base\n')
git('checkout', '-b', 'pr')
const head = commit('own.txt', 'own change\n')
git('checkout', '-b', 'advanced-base', base)
commit('unrelated.txt', 'base-only change\n'.repeat(450))
git('merge', '--no-ff', 'pr', '-m', 'synthetic merge')

function runGate(script, prHead = head, extraEnv = {}) {
  const line = workflow.split('\n').find((entry) => entry.includes(`run: node scripts/${script}`))
  const command = line.trim().replace(/^- run: /, '')
    .replace(`node scripts/${script}`, `node ${JSON.stringify(join(root, 'scripts', script))}`)
    .replaceAll('${{ github.event.pull_request.base.sha }}', base)
    .replaceAll('${{ github.event.pull_request.head.sha }}', prHead)
  return spawnSync('bash', ['-c', command], {
    cwd: scratch, encoding: 'utf8', env: { ...env, PR_LABELS: '', PR_BODY: '', PR_HEAD_REF: 'fix/example', ...extraEnv },
  })
}

describe('PR size workflow event snapshots', () => {
  it('ignores changes added to the base after the PR event', () => {
    const result = runGate('check-pr-size.mjs')
    expect(result.error).toBeUndefined()
    expect(result.status, result.stderr).toBe(0)
  })

  it('still rejects an oversized PR', () => {
    git('checkout', '-b', 'oversized', base)
    const large = commit('large.txt', 'own change\n'.repeat(401))
    const result = runGate('check-pr-size.mjs', large)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('401 authored changed lines')
  })

  it('checks stack inheritance against the PR head, not the synthetic merge', () => {
    git('checkout', 'advanced-base')
    const result = runGate('check-stack-diff.mjs', head, {
      PR_BODY: '| Chain | example |\n| Starts at | base |', PR_HEAD_REF: 'fix/example-pr1',
    })
    expect(result.error).toBeUndefined()
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('clean slice (1 file(s) over base)')
  })
})
