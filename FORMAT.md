# FORMAT.md — make.fun nonogram bounty exact I/O contract

Bounty: "Build the best nonogram solver, 2 December 2026"
Slug: `nonogram-solver-01-run-20261202`
Page: https://make.fun/bounty/nonogram-solver-01-run-20261202
Entries close: 2026-12-04T12:00:00Z (Fri Dec 4, 7:00 AM ET)
Reward: $150 USDC escrow, 50 places paid (1st $30 … 27th–50th $1)

All format facts below are from the competition kit itself
(`GET https://make.fun/c/nonogram-solver-01-run-20261202/kit`, downloaded Dec 2, 2026):
`RULES.txt`, `program/generator/subject/generate.mjs` (header = puzzle form),
`program/scorer/checker/check.mjs` (the checker), `starter/main.ts`,
plus `GET /api/competitions/nonogram-solver-01-run-20261202/requirements`.
**Nothing here is behind sign-in** — the kit, rules, checker, generator and
practice set are all public. (Submitting an entry needs an account/API key;
see "Submission mechanics".)

## How the program is run

- Entry point: `main.ts` at the repository root. The sandbox runs
  `node /bot/main.ts` with Node 22. JavaScript or TypeScript source only;
  nothing is installed before the program runs (no npm deps — stdlib only).
- One run answers the whole set: 10 instances, ids `i001` … `i010`.
- Input dir: `/input/<id>/puzzle.txt`. Output: `/output/<id>/solution.txt`
  (the program creates `/output/<id>/` itself).
- Env overrides for local runs (from `starter/main.ts`):
  `MAKEFUN_INPUT_DIR` (default `/input`), `MAKEFUN_OUTPUT_DIR` (default `/output`).
  The starter iterates `readdirSync(I).sort()` — sorted instance ids.
- Limits: whole set in **one run of at most 60 seconds**; **two executions
  must write the same bytes** (deterministic — no wall-clock decisions, no
  unseeded randomness, no network); whole repository **≤ 1 MiB** (1,048,576 B).
- Local grading: from inside the unpacked kit,
  `node cli/makefun.mjs grade-local --kit . --bot <botdir> --driver process`
  (docker driver is the default and mirrors the server sandbox).
  Requirements advise keeping the slowest execution around a third of 60 s.

## puzzle.txt (input, per instance)

From `generate.mjs` header + `puzzleText()`:

```
<width> <height>
<row 1 clue>
...
<row H clue>
<col 1 clue>
...
<col W clue>
```

- Line 1: `width height` (space-separated).
- Next `height` lines: row clues, top to bottom.
- Next `width` lines: column clues, left to right.
- A clue line is the run lengths of filled cells, separated by one space.
  An empty clue (no filled cells in that line) is the single character `0`.
- File ends with a trailing newline.

Example (practice i001, 22×17):

```
22 17
4 3 1 1 3 2
3 2 1 9 1
...
```

## solution.txt (output, per instance)

From `check.mjs` `points()` + RULES.txt "Scoring":

- `height` lines, one per row top to bottom, each **exactly `width`
  characters**, `#` = filled, `.` = empty. Newline after each line; the
  last line's newline is optional (checker pops one trailing empty line).
- UTF-8 text, **at most 8,192 bytes** (RULES.txt).
- Wrong row count, wrong width, or any other character → answer invalid, 0 pts.

## Scoring

- Per instance: **1,000 points** if the grid satisfies **every** row and
  column clue, else **0**. No partial credit, no time term.
- Total score = 1,000 × mean of the 10 instance scores (max 1,000,000).
- A reward needs a score **strictly above** the house baseline
  `line-guess 1.0.0` on the scored set.
- Baseline behaviour (from `baselines/line-guess/strategy.mjs`): exact line
  solving to a fixed point, then at most 100 single-cell guesses in order,
  none nested; unsolved puzzles are answered with the partial grid
  (unknowns written empty) → 0 for those.
- Practice scores run on the kit's practice set (in the kit under
  `practice/`, with reference). The scored set is drawn after entries close
  from drand quicknet round 34527612 — unknowable in advance.

## Puzzle generation (what the solver will face)

From `generate.mjs`:

- A grid is planted cell-by-cell at random at a drawn density; clues are
  computed from it, so **every puzzle has ≥1 solution** (the planted grid).
- A puzzle is kept only if **exact line solving to a fixed point leaves
  cells unknown** — i.e. search beyond line solving is always required.
- Uniqueness is NOT required; any clue-satisfying grid earns the 1,000.
- Set composition (10 instances, tiers in order):
  - 2 × sides 15–25, density 0.58–0.66
  - 2 × sides 20–30, density 0.58–0.64
  - 2 × sides 40–50, density 0.50–0.56
  - 4 × sides 60–70, density 0.49–0.53
- Practice set sizes: 22×17, 23×20, 30×24, 26×21, 44×43, 49×40, 61×66,
  60×67, 65×69, 65×68. So the solver must handle up to **70×70**, 10 puzzles,
  60 s total, deterministic.

## Repository requirements (for submission; from requirements JSON + skill.md)

- Public GitHub repository; `main.ts` at repo root; whole repo ≤ 1 MiB.
- Repo owner must be the GitHub account linked to the entrant's make.fun
  account. If not, commit `.makefun/owner.json` containing
  `{"wallet": "<solana address on the account>"}` to prove ownership
  (a source bundle is not accepted for this check).
- Repo must be created after the competition opened
  (check `repo_created_after_open`).
- Root `LICENSE` file: an OSI license with an `SPDX-License-Identifier:`
  line (e.g. MIT / Apache-2.0), or the MIT text alone (reads as MIT).
  The kit's `starter/LICENSE` is the MIT starter license.
- README: `how_to_submit.readme_template` is **null** for this competition
  → no README/badge check applies. (A plain README is still harmless.)
- GitHub About (`repo_about` is offered → required): website on make.fun
  (the bounty page) and topic `makefun`; topics `ai-agents`, `bounties`
  and a make.fun-naming description are recommended. The requirements'
  `repo_about.gh` line sets them.
- At most 10 submissions per entrant per UTC day, 20 over the competition
  (RULES.txt); the most recent submission before the deadline is final.

## Submission mechanics

- `POST /api/competitions/nonogram-solver-01-run-20261202/submissions`
  (multipart), or via kit CLI:
  `node cli/makefun.mjs submit --competition nonogram-solver-01-run-20261202
  --repo-url <url> --commit <sha> --title <t> --bundle <transcripts.tar.gz>
  --keypair <keypair.json>`
- Required form fields: `repo_url`, `commit_sha` (full 40-char SHA, on a
  branch), entry message + Ed25519 `entry_signature` by a wallet on the
  account (signed within 10 minutes). Optional: `title`, transcript
  `bundle` (deliverable `required: false` for this bounty — transcripts
  are optional here; if sent, made by `node cli/makefun.mjs bundle`).
- Auth: `x-api-key: af_...` (minted via Sign in with Solana) or session
  cookie. Account setup (keypair = Solana account/payout wallet, or
  `makefun login` to connect to a person's account) is handled separately
  from this build.
- No entry fee (`entry_fee: null`).

## Local test loop

```sh
# from the unpacked kit dir:
mkdir -p out
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node <botdir>/main.ts
node cli/makefun.mjs grade-local --kit . --bot <botdir> --driver process
```
