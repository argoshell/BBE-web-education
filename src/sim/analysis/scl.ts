// The artificial chemistry of Varela, Maturana & Uribe (1974), "Autopoiesis: the organization of living systems, its
// characterization and a model" (BioSystems 5:187-196), following the algorithm in the paper's appendix as reprinted with
// Beer's (2024) introduction, plus the chain-based bond inhibition that McMullin and Varela found in a listing of a version
// of the original FORTRAN IV program and that the published description omits (McMullin 2004; Beer 2024).
//
// A rectangular grid (not a torus) holds holes, substrate S, catalysts K and links L. Each time step runs the appendix's
// five phases in order: holes pull in their neighbours (S can pass through one thickness of bonded links), free links
// move, catalysts move, each catalyst composes one link from two adjacent S, and every link decays with probability Pd.
// Moved and new links bond when they can; when a link decays, the links around it re-bond.
//
// Choices the paper leaves open (listed on the explorable page):
// - Neighbours are numbered as in its Figure 3; motion uses the four sides (1-4), production and bonding all eight.
// - Step 1 moves only substrate into holes, as the appendix's prose says (S moves only into holes); its step 1.3 reads as
//   if any occupant could, which lets holes drag catalysts about.
// - Ours: a catalyst tries to move on only 5% of steps (the paper calls it the most massive component, and its Figure 1
//   shows it staying put), and links next to a catalyst do not bond: with the published rules each new link, which is
//   made beside the catalyst, bonds at once and the catalyst walls itself in with no room to make more.
// - Bond angle (Figure 4): the angle at a link between its two bonds must be at least 90 degrees. Ours: two diagonal bonds
//   may not cross.
// - Disintegration turns a link back into S where it stood; the second S goes into a random adjacent hole if there is one
//   and is lost otherwise (the paper does not say where it goes).
// - Bond inhibition, after Beer's (2024) wording (McMullin 2004 says free links near the membrane or any chain may not
//   bond to each other): a free link with a doubly bonded link among its eight neighbours may bond only to the end of a
//   chain, and no free link may bond to it.
// - Lists are visited in a random order each step; random choices use RandomState.

import { RandomState } from '../core/random';

export const HOLE = 0, S = 1, K = 2, L = 3;
export type Species = typeof HOLE | typeof S | typeof K | typeof L;

/** Figure 3's neighbour numbers 1-8 as (row, column) offsets; index 0 is unused. 1 W, 2 N, 3 E, 4 S, 5 SW, 6 NW, 7 NE, 8 SE. */
export const NEIGHBOR: readonly (readonly [number, number])[] = [
  [0, 0], [0, -1], [-1, 0], [0, 1], [1, 0], [1, -1], [-1, -1], [-1, 1], [1, 1],
];
/** The eight neighbours in order round the cell (each next to the one before and after it): 1 6 2 7 3 8 4 5. */
export const RING = [1, 6, 2, 7, 3, 8, 4, 5] as const;

export interface SclParams {
  /** Probability per step that a link, bonded or free, disintegrates. */
  pd: number;
  /** Chain-based bond inhibition (McMullin): a free link next to a doubly bonded link bonds only to chain ends. */
  inhibition: boolean;
  /** Probability per step that a catalyst tries to move (the paper's "most massive" component; 1 = every step). */
  kMobility: number;
  /** Links next to a catalyst do not bond (ours: otherwise the catalyst walls itself in with its own links). */
  catalystInhibition: boolean;
}

/** The settings this site uses (see the choices above): the paper's limit on Pd is "less than about .01". */
export const SCL_DEFAULTS: SclParams = { pd: 0.005, inhibition: true, kMobility: 0.05, catalystInhibition: true };

export interface Scl {
  rows: number;
  cols: number;
  /** Species per cell, row-major. */
  cell: Uint8Array;
  /** Bond partners of a link (cell indices), -1 for none. */
  b1: Int32Array;
  b2: Int32Array;
  /** Step count when the link in a cell was composed (the step that made it ends at t = born; 0 for a ready-made
   * membrane), -1 elsewhere. */
  born: Int32Array;
  t: number;
  params: SclParams;
  rng: RandomState;
  /** Counts since the start. */
  produced: number;
  decayed: number;
}

export function createScl(rows: number, cols: number, catalysts: readonly [number, number][], params: SclParams, seed = 1): Scl {
  const n = rows * cols;
  const s: Scl = {
    rows, cols, cell: new Uint8Array(n).fill(S), b1: new Int32Array(n).fill(-1), b2: new Int32Array(n).fill(-1),
    born: new Int32Array(n).fill(-1), t: 0, params: { ...params }, rng: new RandomState(seed), produced: 0, decayed: 0,
  };
  for (const [r, c] of catalysts) s.cell[r * cols + c] = K;
  return s;
}

/** A grid with a ready-made cell: a square ring of bonded links, `side` cells across, round a catalyst at its centre. */
export function createCell(rows: number, cols: number, side: number, params: SclParams, seed = 1): Scl {
  const r0 = Math.floor((rows - side) / 2), c0 = Math.floor((cols - side) / 2);
  const s = createScl(rows, cols, [[r0 + (side >> 1), c0 + (side >> 1)]], params, seed);
  const ring: number[] = [];
  for (let c = 0; c < side - 1; c++) ring.push(r0 * cols + c0 + c);
  for (let r = 0; r < side - 1; r++) ring.push((r0 + r) * cols + c0 + side - 1);
  for (let c = side - 1; c > 0; c--) ring.push((r0 + side - 1) * cols + c0 + c);
  for (let r = side - 1; r > 0; r--) ring.push((r0 + r) * cols + c0);
  for (const i of ring) { s.cell[i] = L; s.born[i] = 0; }
  for (let k = 0; k < ring.length; k++) bond(s, ring[k], ring[(k + 1) % ring.length]);
  return s;
}

export function cloneScl(s: Scl): Scl {
  const rng = Object.assign(new RandomState(1), s.rng, { iv: s.rng.iv.slice() });
  return { ...s, cell: s.cell.slice(), b1: s.b1.slice(), b2: s.b2.slice(), born: s.born.slice(), params: { ...s.params }, rng };
}

const rand = (s: Scl) => s.rng.uniformRandom(0, 1);
const pick = <T>(s: Scl, xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(rand(s) * xs.length))];
function shuffle<T>(s: Scl, xs: T[]): T[] {
  for (let i = xs.length - 1; i > 0; i--) { const j = Math.min(i, Math.floor(rand(s) * (i + 1))); [xs[i], xs[j]] = [xs[j], xs[i]]; }
  return xs;
}

/** The cell index of neighbour k (1-8) of cell i, `dist` steps out, or -1 off the grid. */
export function nb(s: Scl, i: number, k: number, dist = 1): number {
  const r = Math.floor(i / s.cols) + NEIGHBOR[k][0] * dist, c = (i % s.cols) + NEIGHBOR[k][1] * dist;
  return r < 0 || c < 0 || r >= s.rows || c >= s.cols ? -1 : r * s.cols + c;
}

export const bondCount = (s: Scl, i: number) => (s.b1[i] >= 0 ? 1 : 0) + (s.b2[i] >= 0 ? 1 : 0);
export const isBonded = (s: Scl, i: number) => s.cell[i] === L && (s.b1[i] >= 0 || s.b2[i] >= 0);
const isFreeL = (s: Scl, i: number) => s.cell[i] === L && s.b1[i] < 0 && s.b2[i] < 0;
const isSingly = (s: Scl, i: number) => s.cell[i] === L && bondCount(s, i) === 1;

const vec = (s: Scl, from: number, to: number) => [Math.floor(to / s.cols) - Math.floor(from / s.cols), (to % s.cols) - (from % s.cols)];
const adjacent = (s: Scl, a: number, b: number) => { const [dr, dc] = vec(s, a, b); return Math.max(Math.abs(dr), Math.abs(dc)) === 1; };

/** Whether a link at `at` may hold bonds to both `x` and `y`: the angle between them is at least 90 degrees. */
function angleOk(s: Scl, at: number, x: number, y: number): boolean {
  const [a, b] = vec(s, at, x), [c, d] = vec(s, at, y);
  return a * c + b * d <= 0;
}

/** Whether a bond a-b may form: the cells are neighbours, the angle at each end is at least 90 degrees with the bond it
 * already has, and a diagonal bond does not cross another. */
const nextToK = (s: Scl, i: number) => {
  for (let k = 1; k <= 8; k++) { const j = nb(s, i, k); if (j >= 0 && s.cell[j] === K) return true; }
  return false;
};

function canBond(s: Scl, a: number, b: number): boolean {
  if (a === b || !adjacent(s, a, b) || s.cell[a] !== L || s.cell[b] !== L) return false;
  if (s.params.catalystInhibition && (nextToK(s, a) || nextToK(s, b))) return false;
  if (bondCount(s, a) >= 2 || bondCount(s, b) >= 2 || s.b1[a] === b || s.b2[a] === b) return false;
  const pa = s.b1[a] >= 0 ? s.b1[a] : s.b2[a], pb = s.b1[b] >= 0 ? s.b1[b] : s.b2[b];
  if (pa >= 0 && !angleOk(s, a, pa, b)) return false;
  if (pb >= 0 && !angleOk(s, b, pb, a)) return false;
  const [dr, dc] = vec(s, a, b);
  if (dr !== 0 && dc !== 0) {
    // The other diagonal of the same 2x2 square
    const ra = Math.floor(a / s.cols), ca = a % s.cols;
    const x = ra * s.cols + (ca + dc), y = (ra + dr) * s.cols + ca;
    if (s.cell[x] === L && (s.b1[x] === y || s.b2[x] === y)) return false;
  }
  return true;
}

function bond(s: Scl, a: number, b: number) {
  if (s.b1[a] < 0) s.b1[a] = b; else s.b2[a] = b;
  if (s.b1[b] < 0) s.b1[b] = a; else s.b2[b] = a;
}

function unbond(s: Scl, a: number) {
  for (const p of [s.b1[a], s.b2[a]]) {
    if (p < 0) continue;
    if (s.b1[p] === a) s.b1[p] = -1; else if (s.b2[p] === a) s.b2[p] = -1;
  }
  s.b1[a] = -1; s.b2[a] = -1;
}

function inhibited(s: Scl, i: number): boolean {
  if (!s.params.inhibition) return false;
  for (let k = 1; k <= 8; k++) { const j = nb(s, i, k); if (j >= 0 && s.cell[j] === L && bondCount(s, j) === 2) return true; }
  return false;
}

/** Rule 6: bond the free link at i to chain ends and free links around it, if it can. */
export function tryBond(s: Scl, i: number) {
  if (!isFreeL(s, i)) return;
  const around: number[] = [];
  for (let k = 1; k <= 8; k++) { const j = nb(s, i, k); if (j >= 0) around.push(j); }
  // Inhibition stops two free links bonding with each other if either of them is inhibited
  const ni = inhibited(s, i) ? [] : shuffle(s, around.filter((j) => isFreeL(s, j) && !inhibited(s, j)));
  const mi = shuffle(s, around.filter((j) => isSingly(s, j) && canBond(s, i, j)));
  // 6.3: two chain ends: join them through this link
  for (let x = 0; x < mi.length; x++) for (let y = x + 1; y < mi.length; y++) {
    if (angleOk(s, i, mi[x], mi[y])) { bond(s, i, mi[x]); if (canBond(s, i, mi[y])) bond(s, i, mi[y]); return; }
  }
  if (mi.length > 0) {
    // 6.4: one chain end, then perhaps one free link at an angle of 90 degrees or more
    bond(s, i, mi[0]);
    const more = ni.filter((j) => canBond(s, i, j));
    if (more.length) bond(s, i, more[0]);
    return;
  }
  // 6.5-6.6: free links only
  if (!ni.length) return;
  const first = ni.find((j) => canBond(s, i, j));
  if (first === undefined) return;
  bond(s, i, first);
  const second = ni.find((j) => j !== first && canBond(s, i, j));
  if (second !== undefined) bond(s, i, second);
}

/** Rule 7: after a link at i decays, join the chain ends around it in pairs, then chain ends to free links. */
function rebond(s: Scl, i: number) {
  for (let pass = 0; pass < 2; pass++) {
    const around: number[] = [];
    for (let k = 1; k <= 8; k++) {
      const j = nb(s, i, k);
      if (j >= 0 && (isSingly(s, j) || (pass === 1 && isFreeL(s, j)))) around.push(j);
    }
    shuffle(s, around);
    for (let x = 0; x < around.length; x++) for (let y = x + 1; y < around.length; y++) {
      const a = around[x], b = around[y];
      if (isFreeL(s, a) && isFreeL(s, b)) continue;
      if ((isFreeL(s, a) && inhibited(s, a)) || (isFreeL(s, b) && inhibited(s, b))) continue;
      if (canBond(s, a, b)) bond(s, a, b);
    }
  }
}

/** Move what is at `from` into `to` (a hole or a cell whose content was moved away). */
function move(s: Scl, from: number, to: number) {
  s.cell[to] = s.cell[from]; s.born[to] = s.born[from];
  s.cell[from] = HOLE; s.born[from] = -1;
}

/** Rule 2.32: push the S at j out of the way of a mover coming from `from`. True if j is now empty. */
function displaceS(s: Scl, j: number): boolean {
  const holes: number[] = [];
  for (let k = 1; k <= 4; k++) { const h = nb(s, j, k); if (h >= 0 && s.cell[h] === HOLE) holes.push(h); }
  if (holes.length) { move(s, j, pick(s, holes)); return true; }
  const through: number[] = [];
  for (let k = 1; k <= 4; k++) {
    const b = nb(s, j, k), h = nb(s, j, k, 2);
    if (b >= 0 && h >= 0 && isBonded(s, b) && s.cell[h] === HOLE) through.push(h);
  }
  if (through.length) { move(s, j, pick(s, through)); return true; }
  return false;
}

function swap(s: Scl, a: number, b: number) {
  [s.cell[a], s.cell[b]] = [s.cell[b], s.cell[a]];
  [s.born[a], s.born[b]] = [s.born[b], s.born[a]];
}

/** Rule 2.3: try to move the free link at i one step in direction k. Returns its new cell, or -1 if it did not move. */
function moveLink(s: Scl, i: number, k: number, exchange: boolean): number {
  const j = nb(s, i, k);
  if (j < 0) return -1;
  if (s.cell[j] === HOLE) { move(s, i, j); return j; }
  if (s.cell[j] === S) {
    if (displaceS(s, j)) { move(s, i, j); return j; }
    if (exchange) { swap(s, i, j); return j; }
  }
  return -1;
}

export function stepScl(s: Scl) {
  const n = s.rows * s.cols;
  // 1. Substrate moves into holes, also through one thickness of bonded links (the appendix's prose: S moves only into
  // holes; links and catalysts move in steps 2 and 3)
  const holes: number[] = [];
  for (let i = 0; i < n; i++) if (s.cell[i] === HOLE) holes.push(i);
  for (const h of shuffle(s, holes)) {
    if (s.cell[h] !== HOLE) continue;
    const k = 1 + Math.min(3, Math.floor(rand(s) * 4));
    const j = nb(s, h, k);
    if (j < 0 || s.cell[j] === HOLE) continue;
    if (isBonded(s, j)) {
      const far = nb(s, h, k, 2);
      if (far >= 0 && s.cell[far] === S) move(s, far, h);
      continue;
    }
    if (s.cell[j] === S) move(s, j, h);
  }
  // 2. Free links move, pushing S aside or swapping with it
  const free: number[] = [];
  for (let i = 0; i < n; i++) if (isFreeL(s, i)) free.push(i);
  for (const i of shuffle(s, free)) {
    if (!isFreeL(s, i)) continue;
    const to = moveLink(s, i, 1 + Math.min(3, Math.floor(rand(s) * 4)), true);
    if (to >= 0) tryBond(s, to);
  }
  // 3. Catalysts move: into holes, through S, and pushing free links aside
  const cats: number[] = [];
  for (let i = 0; i < n; i++) if (s.cell[i] === K) cats.push(i);
  for (const c of shuffle(s, cats)) {
    if (s.cell[c] !== K || rand(s) >= s.params.kMobility) continue;
    const j = nb(s, c, 1 + Math.min(3, Math.floor(rand(s) * 4)));
    if (j < 0 || s.cell[j] === K || isBonded(s, j)) continue;
    if (s.cell[j] === HOLE) { move(s, c, j); continue; }
    if (s.cell[j] === S) { if (displaceS(s, j)) move(s, c, j); else swap(s, c, j); continue; }
    // A free link: pushed on if it can go (3.32), otherwise the two change places (3.34)
    const to = moveLink(s, j, 1 + Math.min(3, Math.floor(rand(s) * 4)), false);
    if (to >= 0) { move(s, c, j); tryBond(s, to); } else { swap(s, c, j); tryBond(s, c); }
  }
  // 4. Each catalyst composes one link from two S that are next to each other round it
  for (let i = 0; i < n; i++) {
    if (s.cell[i] !== K) continue;
    const sAt = RING.map((k) => nb(s, i, k)).map((j) => (j >= 0 && s.cell[j] === S ? j : -1));
    const ok = sAt.map((j, x) => (j >= 0 && (sAt[(x + 7) % 8] >= 0 || sAt[(x + 1) % 8] >= 0) ? x : -1)).filter((x) => x >= 0);
    if (!ok.length) continue;
    const x = pick(s, ok);
    const partner = [sAt[(x + 7) % 8], sAt[(x + 1) % 8]].filter((j) => j >= 0);
    const p = sAt[x];
    s.cell[p] = L; s.born[p] = s.t + 1; s.produced++;
    const gone = pick(s, partner);
    s.cell[gone] = HOLE;
    tryBond(s, p);
  }
  // 5. Every link, bonded or free, decays with probability Pd into two S
  const links: number[] = [];
  for (let i = 0; i < n; i++) if (s.cell[i] === L) links.push(i);
  for (const i of links) {
    if (s.cell[i] !== L || rand(s) >= s.params.pd) continue;
    unbond(s, i);
    s.cell[i] = S; s.born[i] = -1; s.decayed++;
    const hs: number[] = [];
    for (let k = 1; k <= 8; k++) { const h = nb(s, i, k); if (h >= 0 && s.cell[h] === HOLE) hs.push(h); }
    if (hs.length) s.cell[pick(s, hs)] = S;
    rebond(s, i);
  }
  s.t++;
}

/** Put a free link at i (from outside), in place of substrate or a hole, and let it bond. */
export function addLink(s: Scl, i: number) {
  if (s.cell[i] !== S && s.cell[i] !== HOLE) return;
  s.cell[i] = L; s.born[i] = s.t;
  tryBond(s, i);
}

/** Put a catalyst at i, in place of substrate or a hole. */
export function addCatalyst(s: Scl, i: number) {
  if (s.cell[i] !== S && s.cell[i] !== HOLE) return;
  s.cell[i] = K;
}

/** Take the catalyst at i away, leaving substrate. */
export function removeCatalyst(s: Scl, i: number) {
  if (s.cell[i] === K) s.cell[i] = S;
}

/** Break the link at i as if it had decayed (a perturbation from outside). */
export function breakLink(s: Scl, i: number) {
  if (s.cell[i] !== L) return;
  unbond(s, i);
  s.cell[i] = S; s.born[i] = -1;
  rebond(s, i);
}

/**
 * The cells a catalyst can reach by the moves open to it (sides only, never through a bonded link), and whether that
 * region is closed: it does not touch the grid's edge. The bonded links bordering a closed region are its membrane.
 */
export function enclosure(s: Scl, k: number): { region: number[]; closed: boolean; membrane: number[] } {
  const seen = new Uint8Array(s.rows * s.cols);
  const region = [k], membrane = new Set<number>();
  seen[k] = 1;
  let closed = true;
  for (let q = 0; q < region.length; q++) {
    const i = region[q], r = Math.floor(i / s.cols), c = i % s.cols;
    if (r === 0 || c === 0 || r === s.rows - 1 || c === s.cols - 1) closed = false;
    for (let d = 1; d <= 4; d++) {
      const j = nb(s, i, d);
      if (j < 0 || seen[j]) continue;
      if (isBonded(s, j)) { membrane.add(j); continue; }
      seen[j] = 1; region.push(j);
    }
  }
  return { region, closed, membrane: [...membrane] };
}

export const catalystsOf = (s: Scl) => { const out: number[] = []; for (let i = 0; i < s.cell.length; i++) if (s.cell[i] === K) out.push(i); return out; };

export function counts(s: Scl) {
  let sN = 0, holes = 0, free = 0, bonded = 0, k = 0;
  for (let i = 0; i < s.cell.length; i++) {
    const v = s.cell[i];
    if (v === S) sN++; else if (v === HOLE) holes++; else if (v === K) k++;
    else if (isBonded(s, i)) bonded++; else free++;
  }
  return { S: sN, holes, free, bonded, K: k };
}

// ---------------------------------------------------------------------------------------------------- measurements

/** A closed cell: the catalyst is enclosed with room for at least five other cells (a membrane, not a crust). */
export function hasCell(s: Scl): boolean {
  const k = catalystsOf(s);
  if (!k.length) return false;
  const e = enclosure(s, k[0]);
  return e.closed && e.region.length >= 6;
}

/** Steps a cell lasts: until it has stayed open for `grace` steps in a row (or `steps` if it is still there). */
export function cellLifetime(s: Scl, steps: number, grace = 200): number {
  let last = s.t;
  for (let t = 0; t < steps; t++) {
    stepScl(s);
    if (hasCell(s)) last = s.t;
    else if (s.t - last > grace) return last;
  }
  return last;
}

export interface LifetimeSweep {
  pds: number[];
  /** Lifetimes of a ready-made cell, [with McMullin's inhibition, without][pd][run], sorted. */
  lifetimes: number[][][];
  steps: number;
  runs: number;
}

/** How long a ready-made cell (a 6 x 6 ring on a 20 x 20 grid) lasts at each decay rate, with and without bond inhibition. */
export function lifetimeSweep(opts: { pds: number[]; runs: number; steps: number }): LifetimeSweep {
  const lifetimes = [true, false].map((inhibition) => opts.pds.map((pd) => Array.from({ length: opts.runs }, (_, r) =>
    cellLifetime(createCell(20, 20, 6, { ...SCL_DEFAULTS, pd, inhibition }, 400 + r), opts.steps)).sort((a, b) => a - b)));
  return { pds: opts.pds, lifetimes, steps: opts.steps, runs: opts.runs };
}

/** Step at which a lone catalyst on a grid of substrate first sits in a closed cell, or -1 within `steps`. */
export function formationTime(rows: number, cols: number, params: SclParams, steps: number, seed: number): number {
  const s = createScl(rows, cols, [[rows >> 1, cols >> 1]], params, seed);
  for (let t = 0; t < steps; t++) { stepScl(s); if (hasCell(s)) return s.t; }
  return -1;
}
