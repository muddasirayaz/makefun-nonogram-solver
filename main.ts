// Nonogram solver for make.fun bounty nonogram-solver-01-run-20261202.
// Reads /input/<id>/puzzle.txt, writes /output/<id>/solution.txt.
// Method: exact line solving by DP (all placements consistent with known cells),
// propagation to a fixed point, probing (tentative cell + propagation), and DFS
// branching on the most constrained line's placements. Fully deterministic:
// budgets are work counters, never wall-clock, so two runs write identical bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const UNKNOWN = -1, EMPTY = 0, FILLED = 1;

// ---------- puzzle parsing ----------
function readPuzzle(text) {
  const lines = text.trim().split('\n');
  const [width, height] = lines[0].split(' ').map(Number);
  const clue = (l) => (l.trim() === '0' ? [] : l.trim().split(' ').map(Number));
  return {
    width, height,
    rows: lines.slice(1, 1 + height).map(clue),
    cols: lines.slice(1 + height, 1 + height + width).map(clue),
  };
}

// ---------- exact line solver ----------
// cells: Int8Array of length n with UNKNOWN/EMPTY/FILLED. clue: block lengths.
// Returns null on contradiction, else {canFill, canEmpty} Uint8Arrays.
// DP state (j, i): first j blocks placed in cells [0, i), cell i-1 is a gap (or i=0),
// so block j may start at any position >= i.
const _scratch = {
  F: new Uint8Array(8192), B: new Uint8Array(8192),
  canFill: new Uint8Array(256), canEmpty: new Uint8Array(256), prefE: new Int32Array(257),
};
function linePossibilities(cells, clue) {
  const n = cells.length, k = clue.length;
  const W = n + 2;
  const need = (k + 1) * W;
  if (_scratch.F.length < need) { _scratch.F = new Uint8Array(need * 2); _scratch.B = new Uint8Array(need * 2); }
  if (_scratch.canFill.length < n) { _scratch.canFill = new Uint8Array(n * 2); _scratch.canEmpty = new Uint8Array(n * 2); _scratch.prefE = new Int32Array(n * 2 + 1); }
  const F = _scratch.F, B = _scratch.B, canFill = _scratch.canFill, canEmpty = _scratch.canEmpty, prefE = _scratch.prefE;
  F.fill(0, 0, need); B.fill(0, 0, need); canFill.fill(0, 0, n); canEmpty.fill(0, 0, n);
  prefE[0] = 0;
  for (let i = 0; i < n; i++) prefE[i + 1] = prefE[i] + (cells[i] === EMPTY ? 1 : 0);
  const fits = (s, b) => prefE[s + b] - prefE[s] === 0;
  F[0] = 1;
  for (let j = 0; j <= k; j++) {
    for (let i = 0; i <= n; i++) {
      if (!F[j * W + i]) continue;
      if (i < n && cells[i] !== FILLED) F[j * W + i + 1] = 1; // skip cell i (gap)
      if (j < k) {
        const b = clue[j];
        if (i + b <= n && fits(i, b) && (i + b === n || cells[i + b] !== FILLED)) F[(j + 1) * W + Math.min(i + b + 1, n)] = 1;
      }
    }
  }
  if (!F[k * W + n]) return null;
  B[k * W + n] = 1;
  for (let j = k; j >= 0; j--) {
    for (let i = n; i >= 0; i--) {
      if (j === k && i === n) continue;
      let ok = false;
      if (i < n && cells[i] !== FILLED && B[j * W + i + 1]) ok = true;
      if (!ok && j < k) {
        const b = clue[j];
        if (i + b <= n && fits(i, b) && (i + b === n || cells[i + b] !== FILLED) && B[(j + 1) * W + Math.min(i + b + 1, n)]) ok = true;
      }
      if (ok) B[j * W + i] = 1;
    }
  }
  for (let i = 0; i < n; i++) {
    if (cells[i] !== FILLED) {
      // (a) cell i is a skipped gap: state (j,i) -> (j,i+1)
      for (let j = 0; j <= k; j++) if (F[j * W + i] && B[j * W + i + 1]) { canEmpty[i] = 1; break; }
      // (b) cell i is the mandatory gap right after block j (block ends at i-1)
      if (!canEmpty[i]) {
        for (let j = 0; j < k; j++) {
          const b = clue[j], s = i - b;
          if (s < 0 || !F[j * W + s] || !B[(j + 1) * W + Math.min(i + 1, n)]) continue;
          if (fits(s, b)) { canEmpty[i] = 1; break; }
        }
      }
    }
    if (cells[i] !== EMPTY) {
      outer:
      for (let j = 0; j < k; j++) {
        const b = clue[j];
        for (let s = Math.max(0, i - b + 1); s <= i && s + b <= n; s++) {
          if (!F[j * W + s] || !B[(j + 1) * W + Math.min(s + b + 1, n)]) continue;
          if (fits(s, b) && (s + b === n || cells[s + b] !== FILLED)) { canFill[i] = 1; break outer; }
        }
      }
    }
  }
  return { canFill: canFill.subarray(0, n), canEmpty: canEmpty.subarray(0, n) };
}

// Count placements of a line consistent with cells, capped at cap+1.
function countPlacements(cells, clue, cap) {
  const n = cells.length, k = clue.length, W = n + 2;
  const F = new Float64Array((k + 1) * W);
  F[0] = 1;
  for (let j = 0; j <= k; j++) {
    for (let i = 0; i <= n; i++) {
      const v = F[j * W + i];
      if (!v) continue;
      if (i < n && cells[i] !== FILLED) F[j * W + i + 1] = Math.min(cap + 1, F[j * W + i + 1] + v);
      if (j < k) {
        const b = clue[j];
        if (i + b <= n) {
          let ok = true;
          for (let t = i; t < i + b; t++) if (cells[t] === EMPTY) { ok = false; break; }
          if (ok && (i + b === n || cells[i + b] !== FILLED)) {
            const ni = Math.min(i + b + 1, n);
            F[(j + 1) * W + ni] = Math.min(cap + 1, F[(j + 1) * W + ni] + v);
          }
        }
      }
    }
  }
  return F[k * W + n];
}

// Per-cell P(filled) over all placements of a line consistent with cells (float counting DP).
// Returns null if no placement exists. Used only to order guesses (never for forced cells).
function lineMarginals(cells, clue) {
  const n = cells.length, k = clue.length, W = n + 2;
  const F = new Float64Array((k + 1) * W), B = new Float64Array((k + 1) * W);
  F[0] = 1;
  for (let j = 0; j <= k; j++) {
    for (let i = 0; i <= n; i++) {
      const v = F[j * W + i];
      if (!v) continue;
      if (i < n && cells[i] !== FILLED) F[j * W + i + 1] += v;
      if (j < k) {
        const b = clue[j];
        if (i + b <= n) {
          let ok = true;
          for (let t = i; t < i + b; t++) if (cells[t] === EMPTY) { ok = false; break; }
          if (ok && (i + b === n || cells[i + b] !== FILLED)) F[(j + 1) * W + Math.min(i + b + 1, n)] += v;
        }
      }
    }
  }
  const total = F[k * W + n];
  if (!total) return null;
  B[k * W + n] = 1;
  for (let j = k; j >= 0; j--) {
    for (let i = n; i >= 0; i--) {
      if (j === k && i === n) continue;
      let v = 0;
      if (i < n && cells[i] !== FILLED) v += B[j * W + i + 1];
      if (j < k) {
        const b = clue[j];
        if (i + b <= n) {
          let fits = true;
          for (let t = i; t < i + b; t++) if (cells[t] === EMPTY) { fits = false; break; }
          if (fits && (i + b === n || cells[i + b] !== FILLED)) v += B[(j + 1) * W + Math.min(i + b + 1, n)];
        }
      }
      B[j * W + i] = v;
    }
  }
  const P = new Float64Array(n);
  for (let j = 0; j < k; j++) {
    const b = clue[j];
    for (let s = 0; s + b <= n; s++) {
      const ways = F[j * W + s] * B[(j + 1) * W + Math.min(s + b + 1, n)];
      if (!ways) continue;
      let fits = true;
      for (let t = s; t < s + b; t++) if (cells[t] === EMPTY) { fits = false; break; }
      if (!fits || (s + b < n && cells[s + b] === FILLED)) continue;
      for (let t = s; t < s + b; t++) P[t] += ways;
    }
  }
  for (let i = 0; i < n; i++) P[i] /= total;
  return P;
}

// Enumerate placements (as Int8Array lines) consistent with cells, up to cap, lexicographic order.
function enumeratePlacements(cells, clue, cap) {
  const n = cells.length, k = clue.length;
  const out = [];
  const line = new Int8Array(n).fill(EMPTY);
  function rec(j, pos) {
    if (out.length >= cap) return;
    if (j === k) {
      for (let i = pos; i < n; i++) if (cells[i] === FILLED) return;
      out.push(line.slice());
      return;
    }
    const b = clue[j];
    // remaining minimum length for blocks j..k-1
    let rest = 0;
    for (let t = j; t < k; t++) rest += clue[t] + 1;
    rest -= 1;
    for (let s = pos; s + rest <= n; s++) {
      let fits = true;
      for (let t = s; t < s + b; t++) if (cells[t] === EMPTY) { fits = false; break; }
      if (fits && (s + b === n || cells[s + b] !== FILLED)) {
        for (let t = s; t < s + b; t++) line[t] = FILLED;
        rec(j + 1, Math.min(s + b + 1, n));
        for (let t = s; t < s + b; t++) line[t] = EMPTY;
      }
      if (cells[s] === FILLED) break; // cell s cannot be a gap for any later start
    }
  }
  rec(0, 0);
  return out;
}

// ---------- solver ----------
class Solver {
  constructor(puzzle, budget) {
    this.W = puzzle.width; this.H = puzzle.height;
    this.rows = puzzle.rows; this.cols = puzzle.cols;
    this.budget = budget; // {lineSolves, probes, nodes} caps
    this.used = { lineSolves: 0, probes: 0, nodes: 0 };
    this.lineBuf = new Int8Array(Math.max(this.W, this.H));
  }

  getLine(grid, isRow, idx) {
    const n = isRow ? this.W : this.H;
    const buf = this.lineBuf.subarray(0, n);
    if (isRow) { for (let x = 0; x < n; x++) buf[x] = grid[idx * this.W + x]; }
    else { for (let y = 0; y < n; y++) buf[y] = grid[y * this.W + idx]; }
    return buf;
  }

  // Solve one line in grid; returns -1 contradiction, else number of changed cells.
  // Changed perpendicular lines are pushed to queue (encoded: row r => r, col c => H + c).
  solveLineInto(grid, isRow, idx, queue, inQueue) {
    this.used.lineSolves++;
    const clue = isRow ? this.rows[idx] : this.cols[idx];
    const cells = this.getLine(grid, isRow, idx);
    const n = cells.length;
    // Fast path: fully known line -> just verify its runs match the clue.
    let hasUnknown = false;
    for (let i = 0; i < n; i++) if (cells[i] === UNKNOWN) { hasUnknown = true; break; }
    if (!hasUnknown) {
      let bi = 0, run = 0;
      for (let i = 0; i <= n; i++) {
        if (i < n && cells[i] === FILLED) run++;
        else if (run > 0) { if (clue[bi++] !== run) return -1; run = 0; }
      }
      return bi === clue.length ? 0 : -1;
    }
    const poss = linePossibilities(cells, clue);
    if (!poss) return -1;
    let changed = 0;
    for (let i = 0; i < n; i++) {
      if (cells[i] !== UNKNOWN) continue;
      let v = UNKNOWN;
      if (poss.canFill[i] && !poss.canEmpty[i]) v = FILLED;
      else if (poss.canEmpty[i] && !poss.canFill[i]) v = EMPTY;
      else if (!poss.canFill[i] && !poss.canEmpty[i]) return -1;
      if (v !== UNKNOWN) {
        const pos = isRow ? idx * this.W + i : i * this.W + idx;
        grid[pos] = v;
        changed++;
        const perp = isRow ? this.H + i : i;
        if (!inQueue[perp]) { inQueue[perp] = 1; queue.push(perp); }
      }
    }
    return changed;
  }

  // Propagate to fixed point. Returns 'solved' | 'stuck' | 'contradiction'.
  propagate(grid, seedLines) {
    const queue = [];
    const inQueue = new Uint8Array(this.H + this.W);
    const push = (code) => { if (!inQueue[code]) { inQueue[code] = 1; queue.push(code); } };
    if (seedLines) for (const c of seedLines) push(c);
    else { for (let r = 0; r < this.H; r++) push(r); for (let c = 0; c < this.W; c++) push(this.H + c); }
    let head = 0;
    while (head < queue.length) {
      const code = queue[head++];
      inQueue[code] = 0;
      const isRow = code < this.H;
      const idx = isRow ? code : code - this.H;
      if (this.solveLineInto(grid, isRow, idx, queue, inQueue) < 0) return 'contradiction';
    }
    for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) return 'stuck';
    return 'solved';
  }

  unknownsByLine(grid) {
    const ru = new Int32Array(this.H), cu = new Int32Array(this.W);
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      if (grid[y * this.W + x] === UNKNOWN) { ru[y]++; cu[x]++; }
    }
    return { ru, cu };
  }

  // One probing pass over unknown cells (most constrained first), at most perNodeCap probes.
  // Returns status.
  probe(grid, perNodeCap) {
    const { ru, cu } = this.unknownsByLine(grid);
    const cells = [];
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      if (grid[y * this.W + x] === UNKNOWN) cells.push([ru[y] + cu[x], y * this.W + x]);
    }
    cells.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let done = 0;
    for (const [, pos] of cells) {
      if (done >= perNodeCap || this.used.probes >= this.budget.probes || this.used.lineSolves >= this.budget.lineSolves) break;
      if (grid[pos] !== UNKNOWN) continue;
      done++;
      this.used.probes++;
      const x = pos % this.W, y = (pos / this.W) | 0;
      let forced = UNKNOWN;
      for (const v of [FILLED, EMPTY]) {
        const trial = grid.slice();
        trial[pos] = v;
        const st = this.propagate(trial, [y, this.H + x]);
        if (st === 'contradiction') { forced = v === FILLED ? EMPTY : FILLED; break; }
        if (st === 'solved') { grid.set(trial); return 'solved'; }
      }
      if (forced !== UNKNOWN) {
        grid[pos] = forced;
        const st = this.propagate(grid, [y, this.H + x]);
        if (st !== 'stuck') return st;
      }
    }
    for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) return 'stuck';
    return 'solved';
  }

  applyLine(grid, isRow, idx, line) {
    if (isRow) { for (let x = 0; x < this.W; x++) grid[idx * this.W + x] = line[x]; }
    else { for (let y = 0; y < this.H; y++) grid[y * this.W + idx] = line[y]; }
  }

  // Candidate branch lines: lines with unknowns, fewest unknowns first.
  branchCandidates(grid, limit) {
    const { ru, cu } = this.unknownsByLine(grid);
    const cand = [];
    for (let r = 0; r < this.H; r++) if (ru[r] > 0) cand.push([ru[r], true, r]);
    for (let c = 0; c < this.W; c++) if (cu[c] > 0) cand.push([cu[c], false, c]);
    cand.sort((a, b) => a[0] - b[0] || (a[1] === b[1] ? a[2] - b[2] : a[1] ? -1 : 1));
    return cand.slice(0, limit).map(([, isRow, idx]) => ({ isRow, idx }));
  }

  // DFS. Returns solved grid or null. seedLines: lines to propagate first (child grids).
  search(grid, depth, seedLines) {
    if (this.used.nodes >= this.budget.nodes || this.used.lineSolves >= this.budget.lineSolves) return null;
    this.used.nodes++;
    let st = this.propagate(grid, seedLines);
    if (st === 'solved') return grid;
    if (st === 'contradiction') return null;
    // Probing at every node is the workhorse inference; capped per node.
    st = this.probe(grid, this.budget.probesPerNode);
    if (st === 'solved') return grid;
    if (st === 'contradiction') return null;
    // Pick the most constrained line among the fewest-unknowns candidates.
    const CAP = 64;
    let best = null;
    for (const cand of this.branchCandidates(grid, 12)) {
      const cells = this.getLine(grid, cand.isRow, cand.idx);
      const cnt = countPlacements(cells, cand.isRow ? this.rows[cand.idx] : this.cols[cand.idx], CAP);
      if (cnt >= 2 && (!best || cnt < best.cnt)) best = { ...cand, cnt };
      if (best && best.cnt === 2) break;
    }
    if (!best) return null;
    const clue = best.isRow ? this.rows[best.idx] : this.cols[best.idx];
    const cells = this.getLine(grid, best.isRow, best.idx).slice();
    if (best.cnt <= 32) {
      // Branch over every placement of the line.
      const placements = enumeratePlacements(cells, clue, 32);
      for (const line of placements) {
        const child = grid.slice();
        this.applyLine(child, best.isRow, best.idx, line);
        const seed = [best.isRow ? best.idx : this.H + best.idx];
        for (let i = 0; i < line.length; i++) seed.push(best.isRow ? this.H + i : i);
        const solved = this.search(child, depth + 1, seed);
        if (solved) return solved;
        if (this.used.nodes >= this.budget.nodes || this.used.lineSolves >= this.budget.lineSolves) return null;
      }
      return null;
    }
    // Too many placements: branch on one cell, chosen by combined row+col marginals
    // (most certain cell first, likely value first). Marginals only order guesses.
    const candCells = new Set();
    for (const cand of this.branchCandidates(grid, 6)) {
      const len = cand.isRow ? this.W : this.H;
      for (let i = 0; i < len; i++) {
        const pos = cand.isRow ? cand.idx * this.W + i : i * this.W + cand.idx;
        if (grid[pos] === UNKNOWN) candCells.add(pos);
      }
    }
    const margCache = new Map();
    const marg = (isRow, idx) => {
      const key = isRow ? idx : this.H + idx;
      if (!margCache.has(key)) {
        const cells = this.getLine(grid, isRow, idx).slice();
        margCache.set(key, lineMarginals(cells, isRow ? this.rows[idx] : this.cols[idx]));
      }
      return margCache.get(key);
    };
    let cellPos = -1, cellP = 0.5, cellCert = -1;
    for (const pos of candCells) {
      const x = pos % this.W, y = (pos / this.W) | 0;
      const pr = marg(true, y), pc = marg(false, x);
      if (!pr || !pc) continue;
      const or_ = pr[x] / (1 - pr[x] + 1e-12), oc = pc[y] / (1 - pc[y] + 1e-12);
      const p = (or_ * oc) / (1 + or_ * oc);
      const cert = Math.abs(p - 0.5);
      if (cert > cellCert) { cellCert = cert; cellPos = pos; cellP = p; }
    }
    if (cellPos < 0) return null;
    const cx = cellPos % this.W, cy = (cellPos / this.W) | 0;
    const order = cellP >= 0.5 ? [FILLED, EMPTY] : [EMPTY, FILLED];
    for (const v of order) {
      const child = grid.slice();
      child[cellPos] = v;
      const solved = this.search(child, depth + 1, [cy, this.H + cx]);
      if (solved) return solved;
      if (this.used.nodes >= this.budget.nodes || this.used.lineSolves >= this.budget.lineSolves) return null;
    }
    return null;
  }

  solve() {
    const grid = new Int8Array(this.W * this.H).fill(UNKNOWN);
    const solved = this.search(grid, 0, null);
    return solved || grid;
  }
}

function budgetFor(puzzle) {
  const area = puzzle.width * puzzle.height;
  // Deterministic work caps (never wall-clock), calibrated on the practice set
  // and generator-drawn sets so the whole 10-puzzle set stays well inside 60 s.
  // See BUILD_NOTES.md for the calibration data. Lower-density puzzles are far
  // harder (shorter runs, more slack), so the small-tier cap scales with the
  // exact filled fraction derivable from the clues.
  let filled = 0;
  for (const clue of puzzle.rows) for (const b of clue) filled += b;
  const density = filled / area;
  if (area <= 900) {
    const ls = Math.min(2500000, Math.round(400000 + Math.max(0, 0.58 - density) * 12000000));
    return { lineSolves: ls, probes: 120000, nodes: 20000, probesPerNode: 1200 };
  }
  if (area <= 2500) return { lineSolves: 200000, probes: 60000, nodes: 8000, probesPerNode: 900 };
  return { lineSolves: 45000, probes: 15000, nodes: 2000, probesPerNode: 250 };
}

function solvePuzzle(puzzle) {
  const solver = new Solver(puzzle, budgetFor(puzzle));
  const grid = solver.solve();
  const lines = [];
  for (let y = 0; y < puzzle.height; y++) {
    let row = '';
    for (let x = 0; x < puzzle.width; x++) row += grid[y * puzzle.width + x] === FILLED ? '#' : '.';
    lines.push(row);
  }
  return lines.join('\n') + '\n';
}

// Exported for tests when imported; harmless when run as the entry.
export { readPuzzle, solvePuzzle, Solver, linePossibilities, countPlacements, enumeratePlacements, UNKNOWN, EMPTY, FILLED };

// ---------- entry ----------
import { pathToFileURL } from 'node:url';
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  for (const id of readdirSync(I).sort()) {
    const puzzle = readPuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), solvePuzzle(puzzle));
  }
}
