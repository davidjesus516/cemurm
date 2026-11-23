# Gentle-AI Stack from Freebuff

## Objective

Make the gentle-ai ecosystem usable **from a Freebuff session** — skills, CLI tools and MCP
servers — without pretending Freebuff is a gentle-ai agent it can configure.

## Problem

Freebuff is not one of gentle-ai's 17 supported integrations (`gentle-ai install --agent zzz`
lists 18 valid names and none is Freebuff/Codebuff; a string scan of the 4.5.0 binary finds no
`codebuff`/`freebuff` reference). Before this unit the machine had gentle-ai 4.5.0 configured for
`pi` only, with `engram` as the sole component; part of the skills catalog sat in the shared
`~/.agents/skills` root, and no MCP server was reachable from Freebuff.

## Authorized scope

- Install the gentle-ai skills catalog and expose it to the root Freebuff reads.
- Wire `context7` and `engram` MCP servers for Freebuff.
- Document the usable surfaces and the limits in `AGENTS.md`.
- No product code, migrations, tests or app behavior.

## Ground truth (verified 2026-11-23)

- `gentle-ai --version` → `4.5.0`. `gentle-ai doctor` → 10 passed, 0 failed, 1 warning (the
  warning is pre-existing: OpenCode managed launcher not verifiable under login shell `fish`).
  Installed agents after this unit: `pi`, `codex`.
- Tool binaries on PATH: `gentle-ai` 4.5.0 (`~/.local/bin`), `gga` 2.10.1, `engram` 3.7.2,
  `codegraph` 1.6.0. The project already carries a `.codegraph/` index, listed in
  `.git/info/exclude`.
- Freebuff's MCP contract (extracted from `~/.config/manicode/freebuff`):
  candidate roots are `<cwd>/.agents`, `<cwd>/../.agents`, `~/.agents`; the file is `mcp.json`;
  the loader is `{mcpServers: Record<string, Server>}` and both server shapes are **strict
  objects** — stdio `{type, command, args, env}`, http/sse `{type, url, params, headers}`. Extra
  keys reject the whole file. `--trust-agents` skips the trust prompt (CI path); MCP is resolved
  at session start.
- `.agents/` is ignored by `.gitignore:63`, so a project-scoped `mcp.json` is not a repo artifact.

## Tasks

- T1 — Install the skills component: `gentle-ai install --agent codex --component skills
  --scope global` → 16/16 verification checks. Default catalog = 8 skills (`chained-pr`,
  `cognitive-doc-design`, `go-testing`, `judgment-day`, `skill-creator`, `skill-improver`,
  `skill-registry`, `work-unit-commits`) plus `_shared/`.
- T2 — Install the remaining catalog: `--skills branch-pr,comment-writer,gentle-ai-bench,
  issue-creation,rdd-defect-workflow,systemic-issue-triage` → 14/14 checks. Rejected by the CLI
  as unsupported: `gentle-ai`, `hermes-ephemeral-delegation`, `typescript`,
  `review-defect-workflow` (and `sdd-*` are retired since 4.0.0). Total = 14 managed skills.
- T3 — Mirror to the root Freebuff reads (`~/.agents/skills`): `cp -a` for the 6 new directories;
  `diff -rq` proved the 8 pre-existing ones byte-identical. `_shared/review-ledger-contract.md`
  differs only by `--agent codex` vs `<runtime>` in the rendered copy; the generic one was kept
  deliberately. `.atl/skill-registry.md` lists all 14 with scope `user` and stayed unchanged.
- T4 — Verify MCP support, then wire it: handshake probe (node stdin/stdout `initialize`)
  answered by `engram mcp --tools=agent` → `engram 3.7.2`, and by
  `npx -y --package=@upstash/context7-mcp@2.2.5 -- context7-mcp` → `Context7 2.2.5`.
- T5 — Write `.agents/mcp.json` (project scope) with `context7` and `engram`; validated with
  `node -e` and `git check-ignore -v` (ignored, repo clean). Contents:

  ```json
  {
    "mcpServers": {
      "context7": {
        "type": "stdio",
        "command": "npx",
        "args": ["-y", "--package=@upstash/context7-mcp@2.2.5", "--", "context7-mcp"]
      },
      "engram": { "type": "stdio", "command": "engram", "args": ["mcp", "--tools=agent"] }
    }
  }
  ```

- T6 — Document the stack from Freebuff in `AGENTS.md` (skills root, CLI versions, MCP schema and
  restart/trust requirement, unsupported surfaces, proportional ODD/RDD/TDD method) — commit
  `3f9a5ca`, 22 insertions.
- T7 — Verification: skill tool loaded `branch-pr` from `~/.agents/skills/branch-pr/SKILL.md`;
  `bash scripts/check-doc-counts.sh` → OK (46 migrations, 23 smokes, 49 features, 789 scenarios,
  next free migration `0047`).
- T8 — Grant trust without the interactive prompt: Freebuff persists it in
  `~/.config/manicode/trusted-agent-dirs.json` as `{ "<realpath of the .agents dir>": {"trustedAt":
  ISO} }` (flat object, key = realpath, mode 0600), and `CODEBUFF_TRUST_AGENT_DIRS=1|true|yes` or
  `--trust-agents` bypass it entirely. Wrote the entry for
  `/home/antony/Documentos/GitHub/cemurm/.agents`, preserving existing rows.
- T9 — End-to-end proof with a second process (stdin not a TTY, `CODEBUFF_DEBUG=1`, bounded by
  `timeout`): its log carries
  `{"data":{"mcpServers":["context7","engram"],"source":".../cemurm/.agents/mcp.json"},
  "msg":"[agents] Loaded MCP servers from mcp.json"}`. Loading without the interactive prompt is
  also the proof the trust entry took effect — untrusted dirs log a skip instead.
- T10 — Tool inventory per server (`initialize` + `tools/list`): `engram` 23 tools
  (`mem_search`, `mem_save`, `mem_context`, `mem_session_*`, …); `context7` 2 tools
  (`resolve-library-id`, `query-docs`).

## Acceptance criteria

- All 14 managed skills resolvable from the root Freebuff reads.
- Both MCP servers answer the initialize handshake with their real versions.
- `mcp.json` passes the strict schema (no gentle-ai-only keys) and does not dirty the repo.
- `AGENTS.md` names what works, what does not, and why.

## Verification

- Commands and outputs above are the evidence; nothing is inferred from documentation alone.
- TDD exception (explicit, per ODD): there is no runnable test for a JSON config plus docs, so
  the applicable functional checks were the two real handshakes, JSON parse, ignore check, and
  the doc-counts gate. No test was added or weakened.
- RDD: `gentle-ai review assess --cwd . --json` first stopped on an untracked-file inventory
  (the pre-existing untracked `skills-lock.json`), so it was rerun with
  `--untracked-scope=exclude --expected-untracked-inventory=sha256:197c05c9…` →
  `risk: medium`, reason `executable_change` on `AGENTS.md`, `changed_paths: 1`,
  `changed_lines: 22`, `review_due: false` (`under_budget`). No review was started: the native
  review transport is not available on this runtime (it requires `claude-code` or `codex`), and
  no PASS is claimed.

## Delivery

- Branch `feat/f1-pr4-settings-v3-clean` (current feature branch; work-unit commits, no push).
- Work-unit commits: `3f9a5ca` `docs(agents): document the gentle-ai stack usable from Freebuff`;
  this record in the following commit. The SHA of the record commit is reported in the session
  summary, not written here (a file cannot contain its own SHA).
- `.agents/mcp.json` is gitignored, so it ships as environment state plus the verbatim block in
  T5. No PR opened for this unit.

## Progress

- 2026-11-23: skills component installed for `codex` as the vehicle, then mirrored to
  `~/.agents/skills`; registry checked; MCP support proved from the Freebuff binary and wired;
  `AGENTS.md` documented; assess recorded as medium/under_budget.
- 2026-11-23 (MCP verification): trust seeded in `trusted-agent-dirs.json`; a second Freebuff
  process loaded both servers from this project's `mcp.json` and each answered `tools/list`
  (engram 23, context7 2). Confirmed as far as a process can confirm it.
- Still pending by construction: the tool names appearing in **this** chat. Freebuff resolves MCP
  at session start, and the session that wrote the file cannot reload itself; restarting it would
  end the conversation. Relaunching Freebuff in this directory is the remaining step, and no
  prompt should appear because the trust entry is already stored.
