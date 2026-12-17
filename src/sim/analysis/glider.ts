// A glider in Conway's Game of Life as an autopoietic unity (Beer 2004, 2014, 2015): its 16 states, its boundary, the
// 24 cells of its immediate environment, what one update does to it under each of the 2^24 patterns of activity in
// that environment, the map F on glider states that those outcomes define, and the local processes of Life. Worker-safe.
//
// Coordinates are (row, column), rows growing downward, in the frame of Beer's (2014) Figure 2: the canonical glider's
// 3 x 3 square sits in rows 1-3 and columns 1-3, its boundary fills the rest of rows 0-4 and columns 0-4 but (0,0),
// (0,4) and (1,0), and the environment cells e1..e24 ring that region.

import { RandomState } from '../core/random';

export type Cell = readonly [number, number];
export type Form = 'W' | 'R';
export type Chirality = 'R' | 'L';
/** Orientation in quarter turns, counterclockwise as seen on the page: 0, 1 (pi/2), 2 (pi), 3 (-pi/2). */
export type Turns = 0 | 1 | 2 | 3;

export interface GliderState {
  /** Beer's (2014) name: form, orientation and chirality, e.g. "W0R", "Rpi/2L", "W-pi/2R". */
  name: string;
  form: Form;
  turns: Turns;
  chirality: Chirality;
  /** Its ON cells in its 3 x 3 square (row, column in 0..2). */
  on: Cell[];
}

/** The canonical wedge (W0R) and rocket (R0R) patterns (Beer 2014, Figure 2), in their 3 x 3 squares. */
const CANONICAL: Record<Form, Cell[]> = {
  W: [[0, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
  R: [[0, 1], [1, 1], [1, 2], [2, 0], [2, 2]],
};

/** A symmetry of the square: mirror left-right first if `mirror`, then `turns` counterclockwise quarter turns. */
interface Sym { turns: Turns; mirror: boolean }

/** A symmetry applied to a vector from the center of a 3 x 3 square (or any displacement). */
function symVec(s: Sym, [r, c]: Cell): Cell {
  let v: Cell = s.mirror ? [r, -c] : [r, c];
  for (let k = 0; k < s.turns; k++) v = [-v[1], v[0]];
  // No negative zeros
  return [v[0] + 0, v[1] + 0];
}
/** A symmetry applied to a cell of a 3 x 3 square. */
const symCell = (s: Sym, [r, c]: Cell): Cell => {
  const [a, b] = symVec(s, [r - 1, c - 1]);
  return [a + 1, b + 1];
};
const compose = (a: Sym, b: Sym): Sym => {
  // a after b. Mirror then turn: M T^k = T^-k M
  const turns = ((a.mirror ? (4 - b.turns) % 4 : b.turns) + a.turns) % 4;
  return { turns: turns as Turns, mirror: a.mirror !== b.mirror };
};
const inverse = (s: Sym): Sym => (s.mirror ? s : { turns: ((4 - s.turns) % 4) as Turns, mirror: false });

const ORIENT = ['0', 'pi/2', 'pi', '-pi/2'] as const;
/** How a state's name shows its orientation, for display (e.g. "π/2"). */
export const ORIENT_LABEL = ['0', 'π/2', 'π', '−π/2'] as const;

const sortCells = (cs: Cell[]) => cs.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

/** All 16 glider states: two forms, four orientations, two chiralities. A state is its form's canonical pattern
 * mirrored left-right (for L), then turned counterclockwise. */
export const GLIDER_STATES: GliderState[] = (['W', 'R'] as const).flatMap((form) =>
  ([0, 1, 2, 3] as const).flatMap((turns) => (['R', 'L'] as const).map((chirality) => ({
    name: `${form}${ORIENT[turns]}${chirality}`, form, turns, chirality,
    on: sortCells(CANONICAL[form].map((x) => symCell({ turns, mirror: chirality === 'L' }, x))),
  }))));

export const stateIndex = new Map(GLIDER_STATES.map((s, i) => [s.name, i]));
const symOf = (s: GliderState): Sym => ({ turns: s.turns, mirror: s.chirality === 'L' });

/** A 3 x 3 pattern as a 9-bit code: bit 3 * row + column. */
export const code3 = (on: readonly Cell[]) => on.reduce((m, [r, c]) => m | (1 << (3 * r + c)), 0);

/** For each 9-bit code of a 3 x 3 square, the index of the glider state it shows, or -1. */
const STATE_OF_CODE = (() => {
  const t = new Int8Array(512).fill(-1);
  GLIDER_STATES.forEach((s, i) => { t[code3(s.on)] = i; });
  return t;
})();
export const stateOfCode = (code: number) => STATE_OF_CODE[code];

/** A glider's cells relative to its 3 x 3 square: its ON cells and every cell in their Moore neighborhoods. */
export function gliderRegion(on: readonly Cell[]): Cell[] {
  const seen = new Set<string>();
  const out: Cell[] = [];
  for (const [r, c] of on) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const k = `${r + dr},${c + dc}`;
    if (!seen.has(k)) { seen.add(k); out.push([r + dr, c + dc]); }
  }
  return sortCells(out);
}

/** The cells at Moore distance exactly l from a set of cells (its l-environment, Beer 2014, Section 7). */
export function ring(cells: readonly Cell[], l: number): Cell[] {
  const at = new Map<string, number>();
  for (const [r, c] of cells) at.set(`${r},${c}`, 0);
  let front = cells.slice();
  for (let d = 1; d <= l; d++) {
    const next: Cell[] = [];
    for (const [r, c] of front) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const k = `${r + dr},${c + dc}`;
      if (!at.has(k)) { at.set(k, d); next.push([r + dr, c + dc]); }
    }
    front = next;
  }
  return sortCells(front);
}

/** The 24 cells of the canonical glider's immediate environment, e1..e24 (Beer 2014, Figure 2), in the frame above.
 * Both canonical forms have the same region, so they share it. */
export const ENV: Cell[] = [
  [5, -1], [4, -1], [3, -1], [2, -1], [1, -1], [1, 0], [0, 0], // e1-e7
  [-1, 0], [-1, 1], [-1, 2], [-1, 3], [-1, 4], // e8-e12
  [0, 4], [0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5], // e13-e19
  [5, 4], [5, 3], [5, 2], [5, 1], [5, 0], // e20-e24
];

/** The canonical glider's 3 x 3 square starts at row 1, column 1. */
export const SQUARE: Cell = [1, 1];

// ---- Bit-parallel Life on small patches: a row is a mask with bit (column - c0) ----

/** One Life update of a row from the rows above and below it (cells outside the mask are OFF). */
function lifeRow(up: number, cur: number, dn: number, mask: number): number {
  // Count the eight neighbors mod 8 in three bit planes, adding them one at a time
  let s0 = 0, s1 = 0, s2 = 0, x: number, c0: number;
  x = up << 1; c0 = s0 & x; s0 ^= x; s2 ^= s1 & c0; s1 ^= c0;
  x = up; c0 = s0 & x; s0 ^= x; s2 ^= s1 & c0; s1 ^= c0;
  x = up >>> 1; c0 = s0 & x; s0 ^= x; s2 ^= s1 & c0; s1 ^= c0;
  x = cur << 1; c0 = s0 & x; s0 ^= x; s2 ^= s1 & c0; s1 ^= c0;
  x = cur >>> 1; c0 = s0 & x; s0 ^= x; s2 ^= s1 & c0; s1 ^= c0;
  x = dn << 1; c0 = s0 & x; s0 ^= x; s2 ^= s1 & c0; s1 ^= c0;
  x = dn; c0 = s0 & x; s0 ^= x; s2 ^= s1 & c0; s1 ^= c0;
  x = dn >>> 1; c0 = s0 & x; s0 ^= x; s2 ^= s1 & c0; s1 ^= c0;
  // Two or three neighbors (s1 set, s2 clear), and three or already ON
  return s1 & ~s2 & (s0 | cur) & mask;
}

/** One Life update of a patch of rows; cells outside it are OFF. */
export function lifeRows(rows: Int32Array, out: Int32Array, mask: number) {
  const n = rows.length;
  for (let i = 0; i < n; i++) out[i] = lifeRow(i > 0 ? rows[i - 1] : 0, rows[i], i < n - 1 ? rows[i + 1] : 0, mask);
}

/** Per state: its region's rows and its ON cells' rows as masks over five columns, from the region's top-left
 * (one row and column before its square). */
const SHAPES = GLIDER_STATES.map((s) => {
  const region = [0, 0, 0, 0, 0], on = [0, 0, 0, 0, 0];
  for (const [r, c] of gliderRegion(s.on)) region[r + 1] |= 1 << (c + 1);
  for (const [r, c] of s.on) on[r + 1] |= 1 << (c + 1);
  return { region, on };
});

/** The glider whose 3 x 3 square starts at (row i, bit j) of a patch, with its whole boundary OFF, or -1. Rows outside
 * the patch are OFF; j must be at least 1. */
function gliderAt(rows: Int32Array, i: number, j: number): number {
  const n = rows.length;
  const row = (k: number) => (k >= 0 && k < n ? rows[k] : 0);
  const code = ((row(i) >>> j) & 7) | (((row(i + 1) >>> j) & 7) << 3) | (((row(i + 2) >>> j) & 7) << 6);
  const st = STATE_OF_CODE[code];
  if (st < 0) return -1;
  const sh = SHAPES[st];
  for (let k = 0; k < 5; k++) if (((row(i - 1 + k) >>> (j - 1)) & sh.region[k]) !== sh.on[k]) return -1;
  return st;
}

export interface Continuation {
  /** Index into GLIDER_STATES. */
  state: number;
  /** Where its 3 x 3 square now starts, relative to where it started before. */
  dr: number;
  dc: number;
}

/** The gliders that could continue one whose square started at (row i, bit j): gliders (pattern and whole boundary
 * OFF) whose squares start within one cell of it. Gliders that arise farther away, from the environment, are new ones.
 * There is at most one after a single imposed perturbation; when a glider later spawns another that overlaps it, both
 * are listed, nearest first. */
function continuations(rows: Int32Array, i: number, j: number): Continuation[] {
  const found: Continuation[] = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const st = gliderAt(rows, i + dr, j + dc);
    if (st >= 0) found.push({ state: st, dr, dc });
  }
  return found.sort((a, b) => Math.abs(a.dr) + Math.abs(a.dc) - Math.abs(b.dr) - Math.abs(b.dc));
}

// The perturbation patch: rows -2..6 of the frame (index row + 2), columns -2..6 (bit column + 2)
const P_ROW0 = -2, P_ROWS = 9, P_COL0 = -2, P_MASK = (1 << 9) - 1;
const ENV_ROW = ENV.map(([r]) => r - P_ROW0);
const ENV_BIT = ENV.map(([, c]) => 1 << (c - P_COL0));

function canonicalPatch(form: Form, p: number, out: Int32Array) {
  out.fill(0);
  for (const [r, c] of CANONICAL[form]) out[r + SQUARE[0] - P_ROW0] |= 1 << (c + SQUARE[1] - P_COL0);
  for (let i = 0; i < 24; i++) if ((p >>> i) & 1) out[ENV_ROW[i]] |= ENV_BIT[i];
}

/** What one update does to a canonical glider of a form under environment pattern p (bit i is e(i+1)): the gliders
 * that could continue it (at most one), none if it disintegrates. */
export function perturb(form: Form, p: number): Continuation[] {
  const a = new Int32Array(P_ROWS), b = new Int32Array(P_ROWS);
  canonicalPatch(form, p, a);
  lifeRows(a, b, P_MASK);
  return continuations(b, SQUARE[0] - P_ROW0, SQUARE[1] - P_COL0);
}

/** The cells of the perturbation patch one update after imposing pattern p, as (row, column) of the frame. */
export function perturbedNext(form: Form, p: number): Cell[] {
  const a = new Int32Array(P_ROWS), b = new Int32Array(P_ROWS);
  canonicalPatch(form, p, a);
  lifeRows(a, b, P_MASK);
  const out: Cell[] = [];
  b.forEach((row, i) => { for (let c = 0; c < 9; c++) if ((row >>> c) & 1) out.push([i + P_ROW0, c + P_COL0]); });
  return out;
}

/** The six classes of nondestructive perturbation (Beer 2014, Figure 3), named by the color of their arcs. */
export const CLASSES = ['BLACK', 'BROWN', 'BLUE', 'ORANGE', 'GRAY', 'GREEN'] as const;
export type PerturbClass = (typeof CLASSES)[number];

/** Each class: the form it applies to, and the state and square offset it takes that form's canonical state to. */
export const CLASS_FROM_CANONICAL: Record<PerturbClass, { form: Form; to: string; dr: number; dc: number }> = {
  BLACK: { form: 'W', to: 'RpiL', dr: 1, dc: 0 },
  BROWN: { form: 'W', to: 'R0L', dr: 1, dc: 1 },
  BLUE: { form: 'W', to: 'Wpi/2L', dr: 0, dc: 0 },
  ORANGE: { form: 'W', to: 'Rpi/2R', dr: 1, dc: 1 },
  GRAY: { form: 'R', to: 'Wpi/2R', dr: 0, dc: 0 },
  GREEN: { form: 'R', to: 'RpiL', dr: 0, dc: 1 },
};

/** The class of a canonical glider's continuation, or null if that is not one of the six. */
export function classOf(form: Form, c: Continuation): PerturbClass | null {
  const name = GLIDER_STATES[c.state].name;
  for (const k of CLASSES) {
    const t = CLASS_FROM_CANONICAL[k];
    if (t.form === form && t.to === name && t.dr === c.dr && t.dc === c.dc) return k;
  }
  return null;
}

/** Beer's cognitive map F (2014, Section 4): the state a glider in state g goes to under a perturbation of class k,
 * with its square's displacement, or null when that class destroys it. Other states follow from the canonical ones by
 * symmetry, since Life's rule has the symmetries of the square. */
export function F(g: string, k: PerturbClass): { to: string; dr: number; dc: number } | null {
  const s = GLIDER_STATES[stateIndex.get(g)!];
  const t = CLASS_FROM_CANONICAL[k];
  if (t.form !== s.form) return null;
  const sym = symOf(s);
  const target = GLIDER_STATES[stateIndex.get(t.to)!];
  const to = compose(sym, symOf(target));
  const name = `${t.to[0]}${ORIENT[to.turns]}${to.mirror ? 'L' : 'R'}`;
  // The square's displacement, measured center to center, turns with the glider
  const [dr, dc] = symVec(sym, [t.dr, t.dc]);
  return { to: name, dr, dc };
}

/** The symmetry that takes canonical coordinates to those of a state, and back, for drawing environments. */
export const stateSym = (g: string) => symOf(GLIDER_STATES[stateIndex.get(g)!]);
export const symInverse = inverse;
export const applySym = symCell;

/** Counts over all 2^24 environment patterns for a form: per class, the number of patterns in it, and the number of
 * patterns that destroy the glider. With `classes`, also records each pattern's class (1 + its index in CLASSES; 0 when
 * it destroys the glider). Walks the patterns in Gray-code order, so that each differs from the last in one cell and
 * only three rows of the update change, and checks only the squares where this form's classes put the glider. With
 * `verify`, it also checks every square within one cell of the old one for any glider, and counts in `others` the
 * patterns that leave one there that is not one of those targets (there are none: tests/glider.test.ts). */
export function tallyPerturbations(form: Form, onProgress?: (done: number) => void, classes?: Uint8Array,
  verify = false) {
  const cur = new Int32Array(P_ROWS), next = new Int32Array(P_ROWS);
  canonicalPatch(form, 0, cur);
  lifeRows(cur, next, P_MASK);
  const i0 = SQUARE[0] - P_ROW0, j0 = SQUARE[1] - P_COL0;
  // Per target: the five patch rows of its region, with the region's and its ON cells' masks in patch columns
  const targets = CLASSES.filter((k) => CLASS_FROM_CANONICAL[k].form === form).map((k) => {
    const t = CLASS_FROM_CANONICAL[k];
    const sh = SHAPES[stateIndex.get(t.to)!];
    const top = i0 + t.dr - 1, left = j0 + t.dc - 1;
    return {
      idx: CLASSES.indexOf(k) + 1, top, left, st: stateIndex.get(t.to)!,
      region: sh.region.map((m) => m << left), on: sh.on.map((m) => m << left),
    };
  });
  const tally = new Float64Array(CLASSES.length + 1);
  let others = 0;
  const n = 1 << 24;
  let p = 0;
  for (let step = 0; step < n; step++) {
    if (step > 0) {
      // Gray code: flip the lowest set bit of step
      const bit = 31 - Math.clz32(step & -step);
      p ^= 1 << bit;
      const r = ENV_ROW[bit];
      cur[r] ^= ENV_BIT[bit];
      const lo = r > 0 ? r - 1 : 0, hi = r < P_ROWS - 1 ? r + 1 : P_ROWS - 1;
      for (let i = lo; i <= hi; i++) {
        next[i] = lifeRow(i > 0 ? cur[i - 1] : 0, cur[i], i < P_ROWS - 1 ? cur[i + 1] : 0, P_MASK);
      }
    }
    let hit = 0;
    for (let t = 0; t < targets.length && !hit; t++) {
      const { top, region, on } = targets[t];
      if ((next[top] & region[0]) === on[0] && (next[top + 1] & region[1]) === on[1]
        && (next[top + 2] & region[2]) === on[2] && (next[top + 3] & region[3]) === on[3]
        && (next[top + 4] & region[4]) === on[4]) hit = targets[t].idx;
    }
    tally[hit]++;
    if (classes) classes[p] = hit;
    if (verify) {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const i = i0 + dr, j = j0 + dc;
        const st = STATE_OF_CODE[((next[i] >>> j) & 7) | (((next[i + 1] >>> j) & 7) << 3) | (((next[i + 2] >>> j) & 7) << 6)];
        if (st < 0 || gliderAt(next, i, j) !== st) continue;
        // The one glider allowed is the target of the class found
        const t = targets.find((x) => x.idx === hit);
        if (!t || t.top !== i - 1 || t.left !== j - 1 || t.st !== st) others++;
      }
    }
    if (onProgress && (step & 0xfffff) === 0xfffff) onProgress(step + 1);
  }
  const counts = new Map<PerturbClass, number>(CLASSES.map((k, i) => [k, tally[i + 1]]));
  return { counts, destroyed: tally[0], others };
}

// ---- Structural coupling: impose a pattern once, then let the environment follow Life too (Beer 2014, Section 7) ----

// A 31 x 31 patch, rows and columns -13..17 of the frame: nothing that starts within rows and columns -1..5 can reach
// past it in 12 updates, so up to 12 updates it is exact for an unbounded, otherwise empty lattice
const C_OFF = 13, C_N = 31, C_MASK = 0x7fffffff;
export const COUPLING_HORIZON = 12;

/** The class of a step from state `from` to state `to` with its square moved by (dr, dc), or null if it is none. */
export function classOfStep(from: string, to: string, dr: number, dc: number): PerturbClass | null {
  for (const k of CLASSES) {
    const f = F(from, k);
    if (f && f.to === to && f.dr === dr && f.dc === dc) return k;
  }
  return null;
}

export interface CoupledRun {
  /** Updates survived, up to the horizon (which means it is still there then). */
  survived: number;
  /** Its state after each update it survived. */
  states: string[];
  /** The class of each of those updates (null for a step that is none of the six, which does not happen here). */
  classes: (PerturbClass | null)[];
}

/** How many updates a canonical glider survives when environment pattern p is imposed once and everything then
 * follows Life, up to COUPLING_HORIZON, with its states and the class of each update along the way. */
export function coupledRun(form: Form, p: number, horizon = COUPLING_HORIZON): CoupledRun {
  let cur = new Int32Array(C_N), next = new Int32Array(C_N);
  for (const [r, c] of CANONICAL[form]) cur[r + SQUARE[0] + C_OFF] |= 1 << (c + SQUARE[1] + C_OFF);
  for (let i = 0; i < 24; i++) if ((p >>> i) & 1) cur[ENV[i][0] + C_OFF] |= 1 << (ENV[i][1] + C_OFF);
  let i = SQUARE[0] + C_OFF, j = SQUARE[1] + C_OFF;
  let state = `${form}0R`;
  const states: string[] = [], classes: (PerturbClass | null)[] = [];
  const H = Math.min(horizon, COUPLING_HORIZON);
  for (let k = 1; k <= H; k++) {
    lifeRows(cur, next, C_MASK);
    [cur, next] = [next, cur];
    const c = continuations(cur, i, j)[0];
    if (!c) return { survived: k - 1, states, classes };
    const to = GLIDER_STATES[c.state].name;
    classes.push(classOfStep(state, to, c.dr, c.dc));
    i += c.dr; j += c.dc; state = to;
    states.push(to);
  }
  return { survived: H, states, classes };
}

/** Structural coupling from a canonical glider (Beer 2014, Section 7): of its survivable 1-environment patterns, how many
 * keep it alive through each number of updates when the environment then follows Life too (`alive[k]`: through k
 * updates, k = 1..COUPLING_HORIZON), split by the class of the first update; and the distinct sequences of classes
 * that last five updates, with how many patterns follow each. */
export function couplingSummary(form: Form) {
  const classes = new Uint8Array(1 << 24);
  tallyPerturbations(form, undefined, classes);
  const H = COUPLING_HORIZON;
  const alive: Partial<Record<PerturbClass, number[]>> = {};
  const paths = new Map<string, number>();
  for (let p = 0; p < 1 << 24; p++) {
    if (!classes[p]) continue;
    const run = coupledRun(form, p);
    const k0 = CLASSES[classes[p] - 1];
    const a = (alive[k0] ??= new Array(H + 1).fill(0));
    for (let k = 1; k <= run.survived; k++) a[k]++;
    if (run.survived >= 5) {
      const key = run.classes.slice(0, 5).join(' ');
      paths.set(key, (paths.get(key) ?? 0) + 1);
    }
  }
  return {
    form, horizon: H, alive,
    paths: [...paths].map(([seq, count]) => ({ seq: seq.split(' ') as PerturbClass[], count })).sort((a, b) => b.count - a.count),
  };
}

/** How each environment cell bears on a class (Beer 2014, Figure 4): ON in every member, OFF in every member, free
 * (switching it never moves a pattern into or out of the class), or partly constrained. */
export type CellRole = 'on' | 'off' | 'free' | 'some';

/** The cognitive domain of the two canonical gliders, counted over all 2^24 environment patterns each: the size of each
 * class, how many patterns destroy each form, how many each form survives, how many the two forms share (all of them
 * BLACK for W and GRAY for R), and the role of each environment cell in each class. */
export function cognitiveDomain() {
  const cls = { W: new Uint8Array(1 << 24), R: new Uint8Array(1 << 24) };
  const W = tallyPerturbations('W', undefined, cls.W), R = tallyPerturbations('R', undefined, cls.R);
  const n = CLASSES.length;
  const seenOn = new Uint8Array(n * 24), seenOff = new Uint8Array(n * 24), dependent = new Uint8Array(n * 24);
  let shared = 0, knowable = 0;
  const mark = (arr: Uint8Array, p: number, k: number) => {
    const base = (k - 1) * 24;
    for (let i = 0; i < 24; i++) {
      if ((p >>> i) & 1) seenOn[base + i] = 1; else seenOff[base + i] = 1;
      if (arr[p ^ (1 << i)] !== k) dependent[base + i] = 1;
    }
  };
  for (let p = 0; p < 1 << 24; p++) {
    const w = cls.W[p], r = cls.R[p];
    if (!w && !r) continue;
    knowable++;
    if (w && r) shared++;
    if (w) mark(cls.W, p, w);
    if (r) mark(cls.R, p, r);
  }
  const roles = {} as Record<PerturbClass, CellRole[]>;
  CLASSES.forEach((k, ki) => {
    roles[k] = Array.from({ length: 24 }, (_, i) => {
      const j = ki * 24 + i;
      return !seenOff[j] ? 'on' : !seenOn[j] ? 'off' : !dependent[j] ? 'free' : 'some';
    });
  });
  const counts = {} as Record<PerturbClass, number>;
  for (const k of CLASSES) counts[k] = (CLASS_FROM_CANONICAL[k].form === 'W' ? W : R).counts.get(k)!;
  return { counts, destroyed: { W: W.destroyed, R: R.destroyed }, shared, knowable, roles };
}

// ---- Life on a small torus, for figures ----

export interface Lattice { rows: number; cols: number; cells: Uint8Array }

export function emptyLattice(rows: number, cols: number): Lattice {
  return { rows, cols, cells: new Uint8Array(rows * cols) };
}

/** One Life update on a torus. */
export function stepLattice(L: Lattice): Lattice {
  const { rows, cols, cells } = L;
  const out = new Uint8Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    const up = ((r + rows - 1) % rows) * cols, mid = r * cols, dn = ((r + 1) % rows) * cols;
    for (let c = 0; c < cols; c++) {
      const l = c === 0 ? cols - 1 : c - 1, rt = c === cols - 1 ? 0 : c + 1;
      const n = cells[up + l] + cells[up + c] + cells[up + rt] + cells[mid + l] + cells[mid + rt]
        + cells[dn + l] + cells[dn + c] + cells[dn + rt];
      out[mid + c] = n === 3 || (n === 2 && cells[mid + c]) ? 1 : 0;
    }
  }
  return { rows, cols, cells: out };
}

/** A torus of random cells, each ON with probability `density`. */
export function randomLattice(rows: number, cols: number, density: number, seed: number): Lattice {
  const rs = new RandomState(seed);
  const L = emptyLattice(rows, cols);
  for (let i = 0; i < L.cells.length; i++) L.cells[i] = rs.uniformRandom(0, 1) < density ? 1 : 0;
  return L;
}

/** The fraction of a lattice's cells that are ON. */
export function density(L: Lattice): number {
  let n = 0;
  for (let i = 0; i < L.cells.length; i++) n += L.cells[i];
  return n / L.cells.length;
}

/** Every glider on a torus (pattern and whole boundary OFF), with where its 3 x 3 square starts. */
export function findGliders(L: Lattice): { name: string; r: number; c: number }[] {
  const { rows, cols, cells } = L;
  const out: { name: string; r: number; c: number }[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    // Most squares fail at once: a glider's square has five ON cells
    let code = 0;
    for (let a = 0; a < 3; a++) {
      const row = ((r + a) % rows) * cols;
      for (let b = 0; b < 3; b++) if (cells[row + ((c + b) % cols)]) code |= 1 << (3 * a + b);
    }
    if (STATE_OF_CODE[code] < 0) continue;
    const g = glidersNear(L, r, c, 0)[0];
    if (g) out.push({ name: g.name, r, c });
  }
  return out;
}

/** A canonical glider of a form with environment pattern p around it, on a torus, with the frame's origin at (r0, c0). */
export function frameLattice(form: Form, p: number, rows: number, cols: number, r0: number, c0: number): Lattice {
  const L = emptyLattice(rows, cols);
  const put = (r: number, c: number) => { L.cells[((r + r0) % rows + rows) % rows * cols + ((c + c0) % cols + cols) % cols] = 1; };
  for (const [r, c] of CANONICAL[form]) put(r + SQUARE[0], c + SQUARE[1]);
  for (let i = 0; i < 24; i++) if ((p >>> i) & 1) put(ENV[i][0], ENV[i][1]);
  return L;
}

export interface Tracked { name: string; r: number; c: number }

/** After one update, the glider that continues one tracked on a torus (the nearest whose square starts within one cell of
 * its square), with the class of the step, or null if it has disintegrated. */
export function trackGlider(L: Lattice, prev: Tracked): (Tracked & { cls: PerturbClass | null }) | null {
  const g = glidersNear(L, prev.r, prev.c, 1)[0];
  if (!g) return null;
  return { name: g.name, r: (g.r + L.rows) % L.rows, c: (g.c + L.cols) % L.cols, cls: classOfStep(prev.name, g.name, g.r - prev.r, g.c - prev.c) };
}

/** Gliders (pattern and whole boundary OFF) on a torus whose 3 x 3 squares start within `reach` cells of (r, c), as
 * state names with where their squares start, nearest first. */
export function glidersNear(L: Lattice, r: number, c: number, reach = 1): { name: string; r: number; c: number }[] {
  const at = (a: number, b: number) => L.cells[((a % L.rows) + L.rows) % L.rows * L.cols + (((b % L.cols) + L.cols) % L.cols)];
  const out: { name: string; r: number; c: number; d: number }[] = [];
  for (let dr = -reach; dr <= reach; dr++) for (let dc = -reach; dc <= reach; dc++) {
    const r0 = r + dr, c0 = c + dc;
    let code = 0;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (at(r0 + a, c0 + b)) code |= 1 << (3 * a + b);
    const st = STATE_OF_CODE[code];
    if (st < 0) continue;
    const sh = SHAPES[st];
    let ok = true;
    for (let k = 0; k < 5 && ok; k++) for (let b = 0; b < 5 && ok; b++) {
      if ((sh.region[k] >>> b) & 1) ok = at(r0 - 1 + k, c0 - 1 + b) === ((sh.on[k] >>> b) & 1);
    }
    if (ok) out.push({ name: GLIDER_STATES[st].name, r: r0, c: c0, d: Math.abs(dr) + Math.abs(dc) });
  }
  return out.sort((a, b) => a.d - b.d).map(({ name, r: rr, c: cc }) => ({ name, r: rr, c: cc }));
}

/** Put a glider state's ON cells on a lattice with its 3 x 3 square starting at (r, c). */
export function placeGlider(L: Lattice, g: string, r: number, c: number) {
  for (const [a, b] of GLIDER_STATES[stateIndex.get(g)!].on) {
    L.cells[((r + a + L.rows) % L.rows) * L.cols + ((c + b + L.cols) % L.cols)] = 1;
  }
}

// ---- Life's local processes (Beer 2015, Section 2) ----

/** The process at each cell of a pattern's region (its ON cells and their Moore neighborhoods) at one update. */
export function regionProcesses(on: readonly Cell[]): { cell: Cell; on: boolean; kind: ProcessKind }[] {
  const set = new Set(on.map(([r, c]) => `${r},${c}`));
  return gliderRegion(on).map(([r, c]) => {
    let n = 0;
    NEIGHBORS.forEach(([dr, dc], b) => { if (set.has(`${r + dr},${c + dc}`)) n |= 1 << b; });
    const isOn = set.has(`${r},${c}`);
    return { cell: [r, c] as Cell, on: isOn, kind: processKind(isOn ? 1 : 0, n) };
  });
}

export type ProcessKind = 'production' | 'destruction' | '1-maintenance' | '0-maintenance' | 'null';

/** The kind of the process at a cell in state s with neighborhood n (8 bits, one per neighbor). */
export function processKind(s: number, n: number): ProcessKind {
  let k = 0;
  for (let b = 0; b < 8; b++) k += (n >>> b) & 1;
  const next = k === 3 || (s === 1 && k === 2) ? 1 : 0;
  if (s === 0) return next ? 'production' : n === 0 ? 'null' : '0-maintenance';
  return next ? '1-maintenance' : 'destruction';
}

/** The eight neighbors in order around the cell, so that a quarter turn moves each two places. */
const NEIGHBORS: readonly Cell[] = [[-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1]];

/** The 512 local processes counted by kind, and by kind up to rotation and reflection of the neighborhood. */
export function processCensus() {
  const all = new Map<ProcessKind, number>();
  const classes = new Map<ProcessKind, number>();
  const seen = new Set<number>();
  const syms: Sym[] = [0, 1, 2, 3].flatMap((t) => [false, true].map((m) => ({ turns: t as Turns, mirror: m })));
  const idx = new Map(NEIGHBORS.map(([r, c], i) => [`${r},${c}`, i]));
  const image = (s: Sym, n: number) => {
    let m = 0;
    for (let b = 0; b < 8; b++) if ((n >>> b) & 1) {
      const [r, c] = symVec(s, NEIGHBORS[b]);
      m |= 1 << idx.get(`${r},${c}`)!;
    }
    return m;
  };
  for (let s = 0; s < 2; s++) for (let n = 0; n < 256; n++) {
    const kind = processKind(s, n);
    all.set(kind, (all.get(kind) ?? 0) + 1);
    if (seen.has(s * 256 + n)) continue;
    classes.set(kind, (classes.get(kind) ?? 0) + 1);
    for (const sym of syms) seen.add(s * 256 + image(sym, n));
  }
  return { all, classes };
}

/** A pattern's organization as Beer (2015) defines it: its processes, one per cell of its region (ON cells and their
 * Moore neighborhoods) at each update of its cycle, and the dependency links between them: a process depends on the
 * process that produced each cell of its neighborhood, itself included, when that cell was in the region the update
 * before. The cycle is the pattern's ON cells at each time step, each the update of the one before; after the last
 * step it is back to the first, moved by `shift`. Links from a process to itself, as in a still life, are not
 * counted. */
export function organization(cycle: Cell[][], shift: Cell = [0, 0]): {
  processes: number; links: number; kinds: Map<ProcessKind, number>;
} {
  const T = cycle.length;
  const regions = cycle.map((on) => gliderRegion(on));
  const onSets = cycle.map((on) => new Set(on.map(([r, c]) => `${r},${c}`)));
  const kinds = new Map<ProcessKind, number>();
  let links = 0;
  for (let t = 0; t < T; t++) {
    // Processes of update t: the region at time t; their products are the cells at time t + 1 (in its frame)
    for (const [r, c] of regions[t]) {
      let n = 0;
      NEIGHBORS.forEach(([dr, dc], b) => { if (onSets[t].has(`${r + dr},${c + dc}`)) n |= 1 << b; });
      const kind = processKind(onSets[t].has(`${r},${c}`) ? 1 : 0, n);
      kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    }
    // Links into update t's processes from update t-1's (cyclically), within the shared frame of time t
    // Before the first update, the last one's region, moved back by the cycle's shift
    const prev = t > 0 ? regions[t - 1] : regions[T - 1].map(([r, c]): Cell => [r - shift[0], c - shift[1]]);
    const prevKeys = new Set(prev.map(([r, c]) => `${r},${c}`));
    for (const [r, c] of regions[t]) for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!prevKeys.has(`${r + dr},${c + dc}`)) continue;
      if (T === 1 && dr === 0 && dc === 0) continue;
      links++;
    }
  }
  return { processes: regions.reduce((s, r) => s + r.length, 0), links, kinds };
}
