# Public arrangement lineage

Hito 4 / GitHub #50, scenario 7. Base: `0c3787e`.

## Specs

S1 — `features/public-library-community.feature:50–54`:

> Scenario: Contribution keeps lineage to the source arrangement
> Given I contributed a fork of a community arrangement
> When the new song is published
> Then the public entry records its lineage back to the source
> And other users can see it is a derivative

## Tasks

- T1 — S1 — Preserve provenance on copy and publish; show derivative in catalog — in progress — commit pending.

## Log

- L1 — User: `ok start there`
- L2 — The accepted slice carries source provenance through copy and publish and shows it on the public entry; linked-copy updates (scenario 16) are separate.
- L3 — Clean feature worktree at `0c3787e`; dependency installation passed. Existing publish RPC accepts optional lineage; implementation must preserve the current publish guards.
- L4 — SQL smoke RED: missing copy lineage (exit 3); GREEN: 10 assertions passed in a rolled-back transaction (exit 0). Rendering test RED: 2 missing-label assertions; GREEN: all 3 passed. Project test, typecheck, lint, build, Gherkin, migration, doc-count, and visual gates passed. Independent verification and native review remain pending.
