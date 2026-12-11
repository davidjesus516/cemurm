# PR-size gates measure the event's head, not the merge commit

- **Branch:** `ci/pr-size-event-head`, cut from `origin/main` = `2317780`.
- **Unit:** `fix(ci)` — two lines in `.github/workflows/pr-size.yml`, plus the test that proves them.
- **Risk:** none to the product. Both workflows are gate-only; a broken `if`/`--head` fails a check,
  it cannot ship code.

## Problem

`pr-size.yml` passed `--head HEAD` to `scripts/check-pr-size.mjs` and
`scripts/check-stack-diff.mjs`. On `pull_request`, `actions/checkout` checks out a **synthetic
merge commit** of the PR head onto the base, so `HEAD` is not the PR's tip. The measured diff then
includes base-branch changes that landed after the event's base snapshot, which inflates the
authored-line count for a PR nobody changed — and, inversely, can hide what the author actually
wrote once the base moves.

This was found on the degree-map fix (#599). At commit `8440e8f` the job failed on 2026-12-05 with:

```
Blocked: this PR is 474 authored changed lines against 2317780…, over the 400 budget.
      146  features/module-activation.feature
       79  src/features/repertoire/songDegreeMap.test.js
       64  src/data/repositories/scaleCatalog.test.js
       58  odd/tasks/h7-module-activation-bdd.md
       49  src/features/repertoire/songDegreeMap.js
       …
```

`features/module-activation.feature` and `odd/tasks/h7-module-activation-bdd.md` are not on that
branch at all — they landed on `main` after the event's base snapshot. The PR's own diff at that
commit is 266 lines, so the gate blocked a 266-line PR at 474. The same commit carries a **success**
for the same check on 2026-12-08 (run `47952016711`) — same tree, different measurement; the object
being measured moved, not the code.

## Change

```diff
-      - run: node scripts/check-pr-size.mjs --base "${{ github.event.pull_request.base.sha }}" --head HEAD
+      - run: node scripts/check-pr-size.mjs --base "${{ github.event.pull_request.base.sha }}" --head "${{ github.event.pull_request.head.sha }}"
```

…and the same substitution for `check-stack-diff.mjs`, with a comment saying why.

## The test

`src/test/pr-size-workflow.test.js` does not assert on workflow text for its own sake. It builds a
throwaway repository where the base branch **advances after** the PR is cut (450 unrelated lines),
creates the synthetic merge that `actions/checkout` would produce, then runs the exact command line
the workflow contains, with the script's own dependencies stubbed:

| Case | Asserts |
|---|---|
| `HEAD` (the old value) | the gate sees the 450 inherited lines and blocks |
| `github.event.pull_request.head.sha` | the gate sees only the PR's own change and passes |
| the workflow file itself | both steps use the event head, so the test fails if the workflow drifts back |

The last row is the point: the test reads `.github/workflows/pr-size.yml` and extracts the `run:`
line, so reverting the workflow makes it red instead of silently passing.

## Verification

```bash
npx vitest run src/test/pr-size-workflow.test.js   # exit 0 — 1 file, 3 tests
pnpm test                                          # exit 0 — 57 files, 682 tests
pnpm lint                                          # exit 0
bash scripts/check-test-integrity.sh               # exit 0 — no .only/.skip/.todo
```

## Review response — no shell in the test

The first version built a `bash -c` command string with `JSON.stringify` around the script path.
CodeQL alert #34 was right: quoting a path for a shell is not a boundary, and the fixture carried a
shell dependency it did not need.

- `workflowArgv()` parses the `run:` line into **argv** (`--flag`, `value`) and the test invokes the
  checked script with `spawnSync(process.execPath, argv)` and `shell: false`. There is no command
  string and no `JSON.stringify`.
- The parse is strict on purpose: a line that is not a single `node scripts/<gate>.mjs --flag "value"`
  invocation throws, so a workflow that grows a pipeline makes the test red instead of silently
  matching nothing.
- The fixture git runs with `GIT_CONFIG_GLOBAL` pointing at an empty file, `GIT_CONFIG_NOSYSTEM=1`,
  `HOME`/`XDG_CONFIG_HOME` inside the scratch directory, and `-c commit.gpgsign=false -c tag.gpgsign=false
  -c core.hooksPath=/dev/null`, so a developer's signing key or hooks cannot change a test result.

The workflow itself is unchanged from the original commit: both steps still pass the event head SHA,
which is the shape #617 also asked for. #617's checkout-the-PR-tip alternative is not used, because
it would run stale gate code from the branch under review.

## Origin

Split out of #599 at the reviewer's request on 2026-12-07: the degree-map fix and this CI change are
two work units, and mixing them made both harder to review. The commit itself was `7d1efd8` on that
branch; this branch carries the same two files, re-cut from `main`.
