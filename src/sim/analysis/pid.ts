// The partial information decomposition of Williams & Beer (2010) on exact joint distributions, for the explorable
// "Partial information": two sources A and B and a target S, given as a table of p(a, b, s). The sample-based version the
// labs use is `pid` in information.ts; tests/pid.test.ts checks that the two agree.

/** A joint distribution over (a, b, s) with na x nb x ns outcomes, p[(a * nb + b) * ns + s]. */
export interface Joint { na: number; nb: number; ns: number; p: Float64Array }

const log2 = (x: number) => Math.log(x) / Math.LN2;

/** A joint distribution from weighted rows (a, b, s, weight), normalized. */
export function joint(na: number, nb: number, ns: number, rows: [number, number, number, number][]): Joint {
  const p = new Float64Array(na * nb * ns);
  let z = 0;
  for (const [a, b, s, w] of rows) { p[(a * nb + b) * ns + s] += w; z += w; }
  for (let i = 0; i < p.length; i++) p[i] /= z;
  return { na, nb, ns, p };
}

/** Marginal of the target and the joint of the target with a source: 'a', 'b', or 'ab' (both together). */
function withSource(J: Joint, src: 'a' | 'b' | 'ab'): { nx: number; pxs: Float64Array } {
  const nx = src === 'a' ? J.na : src === 'b' ? J.nb : J.na * J.nb;
  const pxs = new Float64Array(nx * J.ns);
  for (let a = 0; a < J.na; a++) for (let b = 0; b < J.nb; b++) for (let s = 0; s < J.ns; s++) {
    const x = src === 'a' ? a : src === 'b' ? b : a * J.nb + b;
    pxs[x * J.ns + s] += J.p[(a * J.nb + b) * J.ns + s];
  }
  return { nx, pxs };
}

export function targetMarginal(J: Joint): Float64Array {
  const ps = new Float64Array(J.ns);
  for (let i = 0; i < J.p.length; i++) ps[i % J.ns] += J.p[i];
  return ps;
}

export function entropyOf(p: ArrayLike<number>): number {
  let h = 0;
  for (let i = 0; i < p.length; i++) if (p[i] > 0) h -= p[i] * log2(p[i]);
  return h;
}

/** Specific information I(S = s; X) = sum_x p(x | s) log2(p(s | x) / p(s)) for each outcome s (Williams & Beer 2010). */
export function specific(J: Joint, src: 'a' | 'b' | 'ab'): Float64Array {
  const { nx, pxs } = withSource(J, src), ps = targetMarginal(J);
  const px = new Float64Array(nx);
  for (let x = 0; x < nx; x++) for (let s = 0; s < J.ns; s++) px[x] += pxs[x * J.ns + s];
  const out = new Float64Array(J.ns);
  for (let s = 0; s < J.ns; s++) {
    if (ps[s] === 0) continue;
    let v = 0;
    for (let x = 0; x < nx; x++) {
      const q = pxs[x * J.ns + s];
      if (q > 0) v += (q / ps[s]) * log2(q / px[x] / ps[s]);
    }
    out[s] = v;
  }
  return out;
}

/** Mutual information I(S; X): the p(s)-weighted average of the specific information. */
export function mutual(J: Joint, src: 'a' | 'b' | 'ab'): number {
  const sp = specific(J, src), ps = targetMarginal(J);
  let v = 0;
  for (let s = 0; s < J.ns; s++) v += ps[s] * sp[s];
  return v;
}

export interface Decomposition {
  /** I(S; A), I(S; B), I(S; A, B). */
  iA: number; iB: number; iAB: number;
  /** I_min redundancy, unique to each source, and synergy: they sum to I(S; A, B). */
  redundancy: number; uniqueA: number; uniqueB: number; synergy: number;
  /** Interaction information in Williams & Beer's (2010) sign, I(S; A, B) - I(S; A) - I(S; B) = synergy - redundancy
   * (their Eq. 14); co-information is its negative. */
  interaction: number;
  /** Per target outcome: p(s) and the specific information from each source. */
  ps: Float64Array; specA: Float64Array; specB: Float64Array;
}

export function decompose(J: Joint): Decomposition {
  const ps = targetMarginal(J), specA = specific(J, 'a'), specB = specific(J, 'b');
  let redundancy = 0;
  for (let s = 0; s < J.ns; s++) redundancy += ps[s] * Math.min(specA[s], specB[s]);
  const iA = mutual(J, 'a'), iB = mutual(J, 'b'), iAB = mutual(J, 'ab');
  return {
    iA, iB, iAB, redundancy, uniqueA: iA - redundancy, uniqueB: iB - redundancy, synergy: iAB - iA - iB + redundancy,
    interaction: iAB - iA - iB, ps, specA, specB,
  };
}

/**
 * When S is a copy of both sources, S = (A, B), the measures of Harder, Salge & Polani (2013, their identity axiom) and of
 * Bertschinger et al. (2014, Proposition 18) both put redundancy at I(A; B), what the sources share with each other, unique
 * information at H(A | B) and H(B | A), and synergy at 0. Valid only for such a copy.
 */
export function copyDecomposition(J: Joint): { redundancy: number; uniqueA: number; uniqueB: number; synergy: number } {
  const pa = new Float64Array(J.na), pb = new Float64Array(J.nb), pab = new Float64Array(J.na * J.nb);
  for (let a = 0; a < J.na; a++) for (let b = 0; b < J.nb; b++) for (let s = 0; s < J.ns; s++) {
    const q = J.p[(a * J.nb + b) * J.ns + s];
    pa[a] += q; pb[b] += q; pab[a * J.nb + b] += q;
  }
  const hA = entropyOf(pa), hB = entropyOf(pb), hAB = entropyOf(pab), shared = hA + hB - hAB;
  return { redundancy: shared, uniqueA: hAB - hB, uniqueB: hAB - hA, synergy: 0 };
}

// ------------------------------------------------------------------ the page's examples

export type GateId = 'copy' | 'same' | 'xor' | 'and' | 'or' | 'rdnxor' | 'twobit';

/** Input A is 1 with probability pa, B with probability pb, independently (except where the gate ties them). */
export interface GateInputs { pa: number; pb: number }

export interface Gate {
  id: GateId;
  name: string;
  /** Labels of the values of A, B and S, for the truth table. */
  aVals: string[]; bVals: string[]; sVals: string[];
  /** Whether the input scrubs apply (pb is ignored when B is tied to A). */
  usesPa: boolean; usesPb: boolean;
  build: (x: GateInputs) => Joint;
}

const bit = (p: number, v: number) => (v ? p : 1 - p);

function twoInput(f: (a: number, b: number) => number, ns = 2) {
  return ({ pa, pb }: GateInputs) => {
    const rows: [number, number, number, number][] = [];
    for (const a of [0, 1]) for (const b of [0, 1]) rows.push([a, b, f(a, b), bit(pa, a) * bit(pb, b)]);
    return joint(2, 2, ns, rows);
  };
}

export const GATES: Gate[] = [
  { id: 'copy', name: 'S copies A', aVals: ['0', '1'], bVals: ['0', '1'], sVals: ['0', '1'], usesPa: true, usesPb: true, build: twoInput((a) => a) },
  {
    id: 'same', name: 'A and B are the same bit', aVals: ['0', '1'], bVals: ['0', '1'], sVals: ['0', '1'], usesPa: true, usesPb: false,
    build: ({ pa }) => joint(2, 2, 2, [[0, 0, 0, 1 - pa], [1, 1, 1, pa]]),
  },
  { id: 'xor', name: 'S = A XOR B', aVals: ['0', '1'], bVals: ['0', '1'], sVals: ['0', '1'], usesPa: true, usesPb: true, build: twoInput((a, b) => a ^ b) },
  { id: 'and', name: 'S = A AND B', aVals: ['0', '1'], bVals: ['0', '1'], sVals: ['0', '1'], usesPa: true, usesPb: true, build: twoInput((a, b) => a & b) },
  { id: 'or', name: 'S = A OR B', aVals: ['0', '1'], bVals: ['0', '1'], sVals: ['0', '1'], usesPa: true, usesPb: true, build: twoInput((a, b) => a | b) },
  {
    // A = (r, x), B = (r, y), S = (r, x XOR y): one shared bit r, and a bit only the two together give
    id: 'rdnxor', name: 'a shared bit, plus XOR', aVals: ['00', '01', '10', '11'], bVals: ['00', '01', '10', '11'], sVals: ['00', '01', '10', '11'],
    usesPa: false, usesPb: false,
    build: () => {
      const rows: [number, number, number, number][] = [];
      for (const r of [0, 1]) for (const x of [0, 1]) for (const y of [0, 1]) rows.push([2 * r + x, 2 * r + y, 2 * r + (x ^ y), 1]);
      return joint(4, 4, 4, rows);
    },
  },
  {
    id: 'twobit', name: 'S is the pair (A, B)', aVals: ['0', '1'], bVals: ['0', '1'], sVals: ['00', '01', '10', '11'], usesPa: true, usesPb: true,
    build: twoInput((a, b) => 2 * a + b, 4),
  },
];

/** The rows of a gate's joint distribution with nonzero probability: (a, b, s, p). */
export function tableRows(J: Joint): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (let a = 0; a < J.na; a++) for (let b = 0; b < J.nb; b++) for (let s = 0; s < J.ns; s++) {
    const q = J.p[(a * J.nb + b) * J.ns + s];
    if (q > 1e-12) out.push([a, b, s, q]);
  }
  return out;
}

// ------------------------------------------------------------------ the redundancy lattice

/**
 * The nodes of Williams & Beer's redundancy lattice for n sources: the antichains of nonempty subsets of the sources
 * (collections of source sets none of which contains another), excluding the empty collection. Each subset is a bit
 * mask; each node a sorted list of masks.
 */
export function latticeNodes(n: number): number[][] {
  const subsets = Array.from({ length: (1 << n) - 1 }, (_, i) => i + 1);
  const out: number[][] = [];
  const grow = (start: number, chosen: number[]) => {
    if (chosen.length) out.push([...chosen]);
    for (let k = start; k < subsets.length; k++) {
      const m = subsets[k];
      if (chosen.some((c) => (c & m) === c || (c & m) === m)) continue;
      chosen.push(m); grow(k + 1, chosen); chosen.pop();
    }
  };
  grow(0, []);
  return out;
}

/** a <= b in the redundancy lattice: every source set of b contains one of a's. */
export function below(a: number[], b: number[]): boolean {
  return b.every((B) => a.some((A) => (A & B) === A));
}

/** The lattice's Hasse diagram: each node's level (longest chain up from the bottom) and its covering edges. */
export function hasse(n: number): { nodes: number[][]; level: number[]; edges: [number, number][] } {
  const nodes = latticeNodes(n), N = nodes.length;
  const lt = (i: number, j: number) => i !== j && below(nodes[i], nodes[j]) && !below(nodes[j], nodes[i]);
  const edges: [number, number][] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (!lt(i, j)) continue;
    let covered = true;
    for (let k = 0; k < N && covered; k++) if (lt(i, k) && lt(k, j)) covered = false;
    if (covered) edges.push([i, j]);
  }
  const level = new Array<number>(N).fill(0);
  // Longest chain from the bottom: relax along edges N times (the lattice is small)
  for (let it = 0; it < N; it++) for (const [i, j] of edges) level[j] = Math.max(level[j], level[i] + 1);
  return { nodes, level, edges };
}

/** A node's name, smaller sets first, as {1}{23}. */
const popcount = (m: number) => { let c = 0; for (; m; m &= m - 1) c++; return c; };
export const nodeName = (node: number[]) => [...node].sort((x, y) => popcount(x) - popcount(y) || x - y).map((m) => `{${[0, 1, 2, 3, 4].filter((k) => (m >> k) & 1).map((k) => k + 1).join('')}}`).join('');
