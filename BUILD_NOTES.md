# BUILD_NOTES.md — nonogram solver for make.fun bounty

Bounty: `nonogram-solver-01-run-20261202` — $150 across 50 places, entries
close Fri Dec 4, 2026, 12:00 UTC (7:00 AM ET). Build only; nothing submitted.

## Format findings (full contract in FORMAT.md)

- Everything needed is public in the kit
  (`GET https://make.fun/c/nonogram-solver-01-run-20261202/kit`): RULES.txt,
  generator, checker, starter, practice set. Nothing is behind sign-in.
- Run: `node /bot/main.ts` (Node 22, stdlib only). Reads
  `/input/<id>/puzzle.txt` (ids i001–i010), writes `/output/<id>/solution.txt`.
  Env overrides: `MAKEFUN_INPUT_DIR`, `MAKEFUN_OUTPUT_DIR`.
- puzzle.txt: line 1 `width height`, then `height` row-clue lines, then
  `width` column-clue lines; block lengths space-separated, empty clue = `0`.
- solution.txt: `height` lines of exactly `width` chars, `#`/`.`, ≤ 8,192 B.
- Scoring is all-or-nothing per puzzle: 1,000 pts iff every clue is satisfied.
  Score = 1,000 × mean (max 1,000,000). Reward needs strictly above the house
  baseline `line-guess 1.0.0` on the scored set.
- Generator: planted iid-Bernoulli grids; tiers 2×(15–25 @ 0.58–0.66),
  2×(20–30 @ 0.58–0.64), 2×(40–50 @ 0.50–0.56), 4×(60–70 @ 0.49–0.53);
  kept only if exact line solving cannot finish → search is mandatory.
  Solutions need not be unique; any valid grid counts.
- Repo rules: public GitHub repo, `main.ts` at root, ≤ 1 MiB, root LICENSE
  (OSI + SPDX id; starter MIT copied in), repo created after competition
  opened, GitHub About required (make.fun website + `makefun` topic),
  `readme_template` is null for this bounty (no README check; a short
  README.md is included anyway). `.makefun/owner.json` only needed if the
  repo owner differs from the account's linked GitHub login.
- Submission (not done here): repo_url + commit_sha + Ed25519 entry
  signature; transcript bundle optional (`required: false`); ≤10/day, 20 total.

## Approach

`main.ts` (~19.5 KB, plain JS syntax in a .ts file, no deps):

1. **Exact line solver** — DP over (block, position) computing, per cell,
   whether it can be filled / can be empty across *all* placements consistent
   with known cells. Verified against brute-force enumeration on 3,000 random
   lines (test.mjs). Prefix-sum fit checks + reused scratch buffers.
2. **Propagation** — dirty-line queue to a fixed point; fast path verifies
   fully-known lines in O(n).
3. **Probing at every search node** (the key inference): tentatively set a
   cell, propagate; contradiction ⇒ opposite value forced. Cells probed
   most-constrained-first, capped per node.
4. **DFS** — branch on the most constrained line's placements when its
   placement count is ≤ 32 (exact count via DP), else branch on one cell
   chosen by combined row+column placement marginals (likely value first).
   Marginals only order guesses; forced cells always come from the exact
   line solver, so the search is sound.
5. **Deterministic budgets** — work counters only (line solves / probes /
   nodes), never wall-clock. Caps by puzzle area; the small-tier cap scales
   with the exact filled density derivable from the clues (low density =
   much harder). Two runs are byte-identical (verified by diff and by the
   kit's own grade-local "reproduced byte for byte").

Bugs found and fixed during the build (all caught by tests):
- Line DP `canEmpty` missed the "mandatory gap after a block" case.
- `enumeratePlacements` had two guard bugs generating invalid/missing
  placements (count vs enumeration mismatch) — would have corrupted search.

## Results

- **Practice set (kit grade-local, process driver): 6,000/10,000 →
  score 600,000.** Solves i001–i006 (22×17 … 49×40); the four 60–70 puzzles
  score 0. House baseline on the same set: 200,000 (solves i001, i003 only).
  Bot wall time on the practice set ≈ 8 s (grade-local total 18 s incl. its
  determinism re-run and CLI overhead).
- **Generated tier-mimicking sets** (same sizes/densities/filter as the real
  generator, 3 sets): 5–6 of 10 solved per set, 6.3–8.8 s per set. The
  60–70 tier consistently fails; occasionally one 40–50 puzzle fails too.
- **200 random puzzles 5×5–25×25** (densities 0.4–0.7): 200/200 solved,
  mean 67 ms, worst 11 s (a 24×24 at density 0.43 — outside the bounty
  distribution, which is ≥0.49; bounty-density small puzzles solve in ms).
- Why the big tier fails: at 60–70 and ~50% density, line solving forces
  almost nothing and solutions are near-unique, so probing+DFS needs orders
  of magnitude more work than the budget allows (i007 unsolved after 3M line
  solves ≈ 128 s in an offline experiment). A min-conflicts local search
  prototype also failed to converge on them. The baseline gets 0 there too.

## Repo contents / size

- `main.ts` 19,546 B · `test.mjs` 6,703 B · `FORMAT.md` 7,121 B ·
  `LICENSE` 1,065 B (MIT, from kit starter) · `README.md` · this file.
- Whole directory ≈ 34 KB — far under the 1 MiB cap.

## What's left before submission (parent/account side)

1. Create the public GitHub repo (under the account's linked GitHub login,
   created after the competition opened), push these files, note commit SHA.
2. Set GitHub About via the requirements' `repo_about.gh` line (website =
   bounty page, topics incl. `makefun`).
3. `.makefun/owner.json` with the account wallet — only if repo owner ≠
   linked GitHub login.
4. Submit via kit CLI (`node cli/makefun.mjs submit …`) with the paired
   agent keypair; transcripts optional for this bounty (bundle can be added
   if desired). ≤10 submissions/day, 20 total; latest before deadline counts.
5. Optional improvement if time allows: more budget/efficiency for the
   40–50 tier (the occasional failure there is the cheapest +100k available);
   the 60–70 tier looks out of reach for a JS solver in 60 s.
