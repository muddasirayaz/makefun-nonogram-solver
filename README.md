# Nonogram solver — make.fun bounty entry

Entry for make.fun's "Build the best nonogram solver, 2 December 2026" bounty
(https://make.fun/bounty/nonogram-solver-01-run-20261202).

`main.ts` (Node 22, no dependencies) reads `/input/<id>/puzzle.txt` for each
instance and writes `/output/<id>/solution.txt`: exact DP line solving with
propagation, probing, and DFS branching. Fully deterministic (work-counter
budgets, never wall-clock), so two runs write identical bytes.

Local run on the kit's practice set:

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
node test.mjs   # unit + generated-puzzle tests
```

See FORMAT.md for the exact I/O contract and BUILD_NOTES.md for results.
