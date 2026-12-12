import { afterAll, describe, expect, it } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = process.cwd()
const workflow = readFileSync(join(root, '.github/workflows/pr-size.yml'), 'utf8')
const scratch = mkdtempSync(join(tmpdir(), 'cemurm-pr-size-'))
// The fixture must not inherit the machine's git identity settings: a global
// `commit.gpgsign`, a `core.hooksPath` or a signing program would change what
// these commits are, and the assertions are about the diff, not about this box.
const isolatedGitConfig = join(scratch, 'empty-gitconfig')
writeFileSync(isolatedGitConfig, '')
const env = {
  ...process.env,
  HOME: scratch,
  XDG_CONFIG_HOME: scratch,
  GIT_CONFIG_GLOBAL: isolatedGitConfig,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
}
const git = (...args) => execFileSync(
  'git',
  ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args],
  { cwd: scratch, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
).trim()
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

/**
 * Run the checked-in gate the way the workflow runs it, WITHOUT a shell.
 *
 * The workflow step must stay a single `node scripts/<gate>.mjs --flag "value"`
 * call. It is parsed into argv rather than handed to `bash -c`, because the
 * values come from the repository and shell quoting is not a security boundary
 * (CodeQL alert #34 was exactly that construction). If the step ever grows a
 * pipeline or a compound command, the parse below throws instead of guessing.
 */
function workflowArgv(script, prHead) {
  const line = workflow.split('\n').find((entry) => entry.includes(`run: node scripts/${script}`))
  if (!line) throw new Error(`no workflow step runs scripts/${script}`)
  const command = line.trim().replace(/^- run: /, '')

  const head = command.match(/^node scripts\/([\w.-]+)((?:\s+--[\w-]+\s+"[^"]*")*)$/)
  if (!head) throw new Error(`workflow step is not a single node invocation: ${command}`)

  const [, file, flagText] = head
  const args = [...flagText.matchAll(/--([\w-]+)\s+"([^"]*)"/g)].flatMap(([, flag, value]) => [
    `--${flag}`,
    value
      .replaceAll('${{ github.event.pull_request.base.sha }}', base)
      .replaceAll('${{ github.event.pull_request.head.sha }}', prHead),
  ])

  return [join(root, 'scripts', file), ...args]
}

function runGate(script, prHead = head, extraEnv = {}) {
  const [file, ...args] = workflowArgv(script, prHead)
  return spawnSync(process.execPath, [file, ...args], {
    cwd: scratch,
    encoding: 'utf8',
    shell: false,
    env: { ...env, PR_LABELS: '', PR_BODY: '', PR_HEAD_REF: 'fix/example', ...extraEnv },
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
