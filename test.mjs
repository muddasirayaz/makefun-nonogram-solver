// Tests for the nonogram solver. Run: node test.mjs
// 1) linePossibilities vs brute-force enumeration on random small lines.
// 2) countPlacements vs enumeratePlacements consistency.
// 3) 200 generated puzzles (5x5..25x25, densities 0.4-0.7): solve + verify
//    the output grid satisfies every clue (independent recomputation).
// 4) Determinism: same puzzle solved twice -> identical bytes.
// 5) Tier-mimicking sets (same sizes/densities/filter as the bounty generator):
//    solve rate + wall time per 10-puzzle set.
import { readPuzzle, solvePuzzle, Solver, linePossibilities, countPlacements, enumeratePlacements, UNKNOWN, EMPTY, FILLED } from './main.ts';

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function clueOfLine(cells) {
  const out = []; let run = 0;
  for (const c of cells) { if (c === FILLED) run++; else if (run) { out.push(run); run = 0; } }
  if (run) out.push(run);
  return out;
}

function puzzleFromGrid(grid, W, H) {
  const rows = [], cols = [];
  for (let y = 0; y < H; y++) rows.push(clueOfLine(grid.slice(y * W, (y + 1) * W)));
  for (let x = 0; x < W; x++) { const col = []; for (let y = 0; y < H; y++) col.push(grid[y * W + x]); cols.push(clueOfLine(col)); }
  return { width: W, height: H, rows, cols };
}

function verifySolution(puzzle, text) {
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  if (lines.length !== puzzle.height) return false;
  const grid = [];
  for (const line of lines) {
    if (!new RegExp(`^[#.]{${puzzle.width}}$`).test(line)) return false;
    grid.push([...line].map((c) => (c === '#' ? FILLED : EMPTY)));
  }
  const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  for (let y = 0; y < puzzle.height; y++) if (!eq(clueOfLine(grid[y]), puzzle.rows[y])) return false;
  for (let x = 0; x < puzzle.width; x++) if (!eq(clueOfLine(grid.map((r) => r[x])), puzzle.cols[x])) return false;
  return true;
}

let failures = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`); if (!ok) failures++; };

// ---------- 1) linePossibilities vs brute force ----------
{
  const rnd = mulberry32(12345);
  let bad = 0;
  for (let trial = 0; trial < 3000 && !bad; trial++) {
    const n = 3 + Math.floor(rnd() * 10);
    const planted = Array.from({ length: n }, () => (rnd() < 0.5 ? FILLED : EMPTY));
    const clue = clueOfLine(planted);
    const cells = new Int8Array(n);
    for (let i = 0; i < n; i++) cells[i] = rnd() < 0.4 ? planted[i] : UNKNOWN;
    // brute force via enumeratePlacements with high cap (independent recursion)
    const placements = enumeratePlacements(cells, clue, 100000);
    const dp = linePossibilities(cells, clue);
    if ((placements.length === 0) !== (dp === null)) { bad++; break; }
    if (dp) {
      const cf = new Uint8Array(n), ce = new Uint8Array(n);
      for (const p of placements) for (let i = 0; i < n; i++) (p[i] === FILLED ? cf : ce)[i] = 1;
      for (let i = 0; i < n; i++) if (cf[i] !== dp.canFill[i] || ce[i] !== dp.canEmpty[i]) { bad++; break; }
      // countPlacements must agree when under cap
      const cnt = countPlacements(cells, clue, 100000);
      if (cnt !== placements.length) { bad++; break; }
    }
  }
  check('linePossibilities + countPlacements vs brute force (3000 lines)', bad === 0);
}

// ---------- 2) 200 generated puzzles 5x5..25x25 ----------
{
  const rnd = mulberry32(987654);
  let solved = 0, worst = 0, totalMs = 0;
  const N = 200;
  for (let t = 0; t < N; t++) {
    const W = 5 + Math.floor(rnd() * 21), H = 5 + Math.floor(rnd() * 21);
    const density = 0.4 + rnd() * 0.3;
    const grid = new Int8Array(W * H);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd() < density ? FILLED : EMPTY;
    const puzzle = puzzleFromGrid(grid, W, H);
    const t0 = Date.now();
    const out = solvePuzzle(puzzle);
    const ms = Date.now() - t0;
    totalMs += ms; if (ms > worst) worst = ms;
    if (verifySolution(puzzle, out)) solved++;
    else console.log(`  unsolved: ${W}x${H} density=${density.toFixed(2)} (${ms} ms)`);
  }
  check(`generated puzzles 5x5..25x25: ${solved}/${N} solved`, solved === N, `(worst ${worst} ms, mean ${(totalMs / N).toFixed(1)} ms)`);
}

// ---------- 3) determinism ----------
{
  const rnd = mulberry32(4242);
  const W = 25, H = 25;
  const grid = new Int8Array(W * H);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd() < 0.55 ? FILLED : EMPTY;
  const puzzle = puzzleFromGrid(grid, W, H);
  const a = solvePuzzle(puzzle), b = solvePuzzle(puzzle);
  check('determinism: two runs byte-identical', a === b);
}

// ---------- 4) tier-mimicking sets ----------
{
  const TIERS = [
    ...Array(2).fill({ side: [15, 25], density: [0.58, 0.66] }),
    ...Array(2).fill({ side: [20, 30], density: [0.58, 0.64] }),
    ...Array(2).fill({ side: [40, 50], density: [0.5, 0.56] }),
    ...Array(4).fill({ side: [60, 70], density: [0.49, 0.53] }),
  ];
  const SETS = 3;
  for (let s = 0; s < SETS; s++) {
    const rnd = mulberry32(1000 + s * 777);
    const puzzles = [];
    for (const tier of TIERS) {
      let puzzle = null;
      for (let attempt = 0; attempt < 400 && !puzzle; attempt++) {
        const W = tier.side[0] + Math.floor(rnd() * (tier.side[1] - tier.side[0] + 1));
        const H = tier.side[0] + Math.floor(rnd() * (tier.side[1] - tier.side[0] + 1));
        const density = tier.density[0] + (tier.density[1] - tier.density[0]) * rnd();
        const grid = new Int8Array(W * H);
        for (let i = 0; i < grid.length; i++) grid[i] = rnd() < density ? FILLED : EMPTY;
        const cand = puzzleFromGrid(grid, W, H);
        // generator keeps only puzzles line solving alone cannot finish
        const probe = new Solver(cand, { lineSolves: 1e9, probes: 0, nodes: 0, probesPerNode: 0 });
        const g = new Int8Array(W * H).fill(UNKNOWN);
        if (probe.propagate(g) === 'stuck') puzzle = cand;
      }
      puzzles.push(puzzle);
    }
    let solved = 0;
    const t0 = Date.now();
    const per = [];
    for (const puzzle of puzzles) {
      const p0 = Date.now();
      const out = solvePuzzle(puzzle);
      per.push(Date.now() - p0);
      if (verifySolution(puzzle, out)) solved++;
    }
    const ms = Date.now() - t0;
    console.log(`  tier set ${s + 1}: ${solved}/10 solved, ${ms} ms total (per-puzzle ms: ${per.join(', ')})`);
    check(`tier set ${s + 1} inside 60 s`, ms < 60000);
  }
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL TESTS PASSED');
process.exit(failures ? 1 : 0);
