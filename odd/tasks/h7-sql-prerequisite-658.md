# H7 SQL prerequisite review slice
Branch: `test/h7-sql-prerequisite-658` · Delivery: one prerequisite PR against `feat/h7-settings-panel`, before #660.
Verification: compare against #658, conflict-free merge simulation, and disposable-stack SQL smoke if available; no shared Supabase reset.

## Specs

- S1: «entonces sigamos con lo que no sea bloqueante o este hecho»; selected action: «Prepará la PR SQL intermedia».
- S2: «Primero confirmar un diff acotado. No fusionar ni reescribir ramas; después revisar #660.»
- S3: «claro sin dañar nada de lo que se lleva».

## Tasks

- T1 · S1–S3 · parent · done · compare `c4d28ed...bdc9aec` is 189 lines in 3 files; `bdc9aec` is an ancestor of #660 and merges cleanly with #658.
- T2 · S1–S3 · parent · in progress · reuse existing SQL history on a new branch; record this slice without modifying #658 or #660.
- T3 · S1–S3 · parent · pending · verify candidate scope and SQL on isolated state; report any unavailable proof.
- T4 · S1–S3 · parent · pending · assess committed candidate under RDD and follow native review only if due.
- T5 · S1–S3 · parent · pending · publish a focused PR against #658, request the eligible reviewer, and report hosted checks.
- T6 · S2–S3 · human · blocked on review/merge · integrate the prerequisite into #658 before refreshing #660; do not merge automatically.

## Log

- L1: «entonces sigamos con lo que no sea bloqueante o este hecho»
- L2: The human selected «Prepará la PR SQL intermedia» after being told the split needs an extra review and cannot clear the independent-verifier quota blocker on #660. The selected option says «Primero confirmar un diff acotado. No fusionar ni reescribir ramas; después revisar #660.»
- L3: #660 currently has 415 changed lines and a failed authored-lines check because its merged #661 history adds the 184-line SQL smoke. Reusing historical merge `bdc9aec` as the new PR tip yields a three-file, 189-line compare against #658 (`c4d28ed`). Git confirms `bdc9aec` is an ancestor of #660 (`bc6322f`), and `git merge-tree --write-tree c4d28ed bdc9aec` completed without conflicts. No existing published branch was rewritten or merged.
