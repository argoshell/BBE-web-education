// Classifying two-neuron circuits for maps of parameter space (Beer 1995, section 3.3): the number of
// equilibria (generically 1, 3, 5, 7 or 9) and whether the circuit oscillates.
//
// Oscillation test: in two dimensions a stable limit cycle must surround an equilibrium, and the main
// oscillatory phase portrait (Beer's 1lc) has a single unstable equilibrium that every trajectory
// leaves. When that is the only equilibrium, a rhythm is guaranteed (Poincare-Bendixson), however slow;
// otherwise the circuit is simulated from just off each unstable (non-saddle) equilibrium and checked
// for a sustained oscillation. Rhythms coexisting only with stable equilibria (3lc, 5lc) occupy very
// thin regions (Beer 1995) and are not searched for separately.

import { sigmoid, type CTRNNParams } from '../core/ctrnn';
import { bifurcationCurves } from './bifurcation2';
import { equilibriumBranches } from './dynamics';
import { PlaneSlice } from './phasePlane';

export interface CircuitClass {
  equilibria: number;
  stable: number;
  rhythm: boolean;
  /** Period of the rhythm (NaN if none). */
  period: number;
}

/**
 * Follow the circuit from y0 one turn at a time until two turns in a row are the same, and give that turn: its
 * period, and neuron 1's lowest and highest output in it. A turn runs from one upward crossing of `level` by
 * neuron 1's output to the next; `level` is that output at the equilibrium the circuit was started beside, which a
 * rhythm reached from there goes round. The period is NaN if the circuit comes to rest instead, or if a turn takes
 * longer than `longest`; min and max are then the range it last covered.
 *
 * Waiting for two equal turns matters in two places. Close to a Hopf point a rhythm takes many turns to reach its
 * size, and timed sooner it reads short. And a spiral that is still growing may not be a rhythm at all: with a
 * resting state elsewhere it can grow for hundreds of time units and then fall into it.
 *
 * Fourth-order Runge-Kutta steps, with crossings and turning points read off the cubic through each pair of
 * samples and their rates: with Euler steps of 0.05 the period came out 1 to 5% long (9.68 for part 1's circuit,
 * whose period is 9.56), and rhythms that share the plane with a resting state were lost to the step's error.
 * Against fine-stepped runs to 4,000 time units (maps, center-crossing circuits, random circuits with weights up to
 * 16): the same verdict every time, periods within 0.04%, min and max within 0.0025.
 */
function rhythmFrom(c: CTRNNParams, y0: [number, number], level: number, longest = 400, most = 3000, dt = 0.1): { period: number; min: number; max: number } {
  const w = c.weights, g1 = c.gains[0], g2 = c.gains[1], th1 = c.biases[0], th2 = c.biases[1], r1 = 1 / c.taus[0], r2 = 1 / c.taus[1], h = dt / 2;
  let y1 = y0[0], y2 = y0[1];
  let po = NaN, pv = NaN;                               // the sample before: neuron 1's output and its rate of change
  let lo = Infinity, hi = -Infinity;                    // the turn in progress
  let crossed = NaN;                                    // when it began
  let last: { period: number; min: number; max: number } | null = null;   // the turn before it
  let wide: [number, number] = [Infinity, -Infinity];   // the range of the turn before and this one together
  const steps = Math.round(most / dt);
  for (let s = 0; s <= steps; s++) {
    let o1 = sigmoid(g1 * (y1 + th1)), o2 = sigmoid(g2 * (y2 + th2));
    const a1 = (w[0] * o1 + w[2] * o2 - y1) * r1, a2 = (w[1] * o1 + w[3] * o2 - y2) * r2;
    const o = o1, v = g1 * o1 * (1 - o1) * a1;
    if (s > 0) {
      // From the last sample to this one: p(u) = po + A u + q2 u^2 + q3 u^3, u from 0 to 1
      const D = o - po, A = pv * dt, B = v * dt, q2 = 3 * D - 2 * A - B, q3 = A + B - 2 * D;
      if (pv * v < 0) {
        // A turning point in between: where the cubic's slope is 0
        let u = A / (A - B);
        for (let k = 0; k < 3; k++) u -= (A + u * (2 * q2 + 3 * q3 * u)) / (2 * q2 + 6 * q3 * u);
        if (u > 0 && u < 1) { const e = po + u * (A + u * (q2 + u * q3)); if (e < lo) lo = e; if (e > hi) hi = e; }
      }
      if (o < lo) lo = o; if (o > hi) hi = o;
      if (po < level && o >= level) {
        let u = (level - po) / D;
        for (let k = 0; k < 3; k++) u -= (po + u * (A + u * (q2 + u * q3)) - level) / (A + u * (2 * q2 + 3 * q3 * u));
        const at = (s - 1 + Math.min(1, Math.max(0, u))) * dt;
        if (crossed === crossed) {
          const turn = { period: at - crossed, min: lo, max: hi }, size = hi - lo;
          if (size < 1e-6) return { period: NaN, min: lo, max: hi };
          if (last && Math.abs(turn.period - last.period) <= 1e-4 * turn.period && Math.abs(turn.min - last.min) <= 1e-4 * size && Math.abs(turn.max - last.max) <= 1e-4 * size) return turn;
          last = turn;
        }
        wide = [lo, hi]; crossed = at; lo = Math.min(level, o); hi = Math.max(level, o);
      }
    }
    // At rest, or a turn too slow to time
    if (Math.abs(a1) + Math.abs(a2) < 1e-7) return { period: NaN, min: o, max: o };
    if (s * dt - (crossed === crossed ? crossed : 0) > longest) return { period: NaN, min: Math.min(lo, wide[0]), max: Math.max(hi, wide[1]) };
    po = o; pv = v;
    let u1 = y1 + h * a1, u2 = y2 + h * a2;
    o1 = sigmoid(g1 * (u1 + th1)); o2 = sigmoid(g2 * (u2 + th2));
    const b1 = (w[0] * o1 + w[2] * o2 - u1) * r1, b2 = (w[1] * o1 + w[3] * o2 - u2) * r2;
    u1 = y1 + h * b1; u2 = y2 + h * b2;
    o1 = sigmoid(g1 * (u1 + th1)); o2 = sigmoid(g2 * (u2 + th2));
    const c1 = (w[0] * o1 + w[2] * o2 - u1) * r1, c2 = (w[1] * o1 + w[3] * o2 - u2) * r2;
    u1 = y1 + dt * c1; u2 = y2 + dt * c2;
    o1 = sigmoid(g1 * (u1 + th1)); o2 = sigmoid(g2 * (u2 + th2));
    const d1 = (w[0] * o1 + w[2] * o2 - u1) * r1, d2 = (w[1] * o1 + w[3] * o2 - u2) * r2;
    y1 += (dt / 6) * (a1 + 2 * b1 + 2 * c1 + d1); y2 += (dt / 6) * (a2 + 2 * b2 + 2 * c2 + d2);
  }
  // Still changing after all that time (very close to a Hopf point): the latest turn is the best there is
  return last ?? { period: NaN, min: Math.min(lo, wide[0]), max: Math.max(hi, wide[1]) };
}

export function classifyTwoNeuron(c: CTRNNParams): CircuitClass & { min: number; max: number } {
  const slice = new PlaneSlice({ circuit: c, i: 0, j: 1, space: 'output', outputs: [0, 0], inputs: [0, 0], xRange: [0, 1], yRange: [0, 1] });
  const fixed = slice.fixedPoints(10);
  let r = { period: NaN, min: NaN, max: NaN };
  for (const f of fixed) {
    if (f.stable || f.kind === 'saddle') continue;
    // Output -> state, then a small push off the unstable equilibrium
    const toY = (o: number, k: number) => Math.log(o / (1 - o)) / c.gains[k] - c.biases[k];
    const q = rhythmFrom(c, [toY(f.x, 0) + 0.05, toY(f.y, 1) - 0.05], f.x);
    if (Number.isFinite(q.period)) { r = q; break; }
    // Too slow to time: keep the range it swung through
    if (!Number.isFinite(r.min)) r = q;
  }
  // Analysis settles what simulation can miss: trajectories are bounded, so if the only equilibrium repels them
  // they must circle it (Poincare-Bendixson), even when the rhythm is too slow to measure in the simulated time.
  const lone = fixed.length === 1 && !fixed[0].stable && fixed[0].kind !== 'saddle';
  return { equilibria: fixed.length, stable: fixed.filter((f) => f.stable).length, rhythm: Number.isFinite(r.period) || lone, period: r.period, min: r.min, max: r.max };
}

/** Compact code for a map cell: 2 * equilibria + (rhythm ? 1 : 0). */
export const classCode = (k: CircuitClass) => 2 * k.equilibria + (k.rhythm ? 1 : 0);

/**
 * Bias range over which neuron i is dynamically active (Beer 2006): with self-weight w > 4, it is saturated
 * off when even its largest input from the other neuron leaves it below the lower fold, and saturated on when
 * even its smallest input leaves it above the upper fold. Returns [theta_off, theta_on]: saturated off for
 * theta below the first, on above the second. For w <= 4 (no fold), the boundaries are where the neuron's
 * whole input range sits more than `margin` beyond its sigmoid's center (default 4, output within 2% of 0 or 1).
 */
export function activeBiasRange(wSelf: number, wIn: number, margin = 4): [number, number] {
  const lo = Math.min(0, wIn), hi = Math.max(0, wIn);
  if (wSelf <= 4) {
    // Net input y + theta, with y ranging over [lo + min(0,wSelf), hi + max(0,wSelf)]
    return [-(hi + Math.max(0, wSelf)) - margin, -(lo + Math.min(0, wSelf)) + margin];
  }
  // Folds of the self-connected neuron at bias 0: bistable for inputs in [IL, IR]
  const r = Math.sqrt(1 - 4 / wSelf);
  const xs = [(1 - r) / 2, (1 + r) / 2].map((o) => Math.log(o / (1 - o)));
  const Is = xs.map((x) => x - wSelf * sigmoid(x));
  const IL = Math.min(...Is), IR = Math.max(...Is);
  // With bias theta, the folds sit at IL - theta and IR - theta. Off: hi < IL - theta. On: lo > IR - theta.
  return [IL - hi, IR - lo];
}

// ------------------------------------------------------------------ maps of the bias plane

/** A two-neuron circuit with its weights and time constants fixed and its two biases free, over a box. */
export interface BiasPlaneSpec {
  /** Row-major by source neuron: [w11, w12, w21, w22]. */
  weights: number[];
  taus: number[];
  box: { t1: [number, number]; t2: [number, number] };
}

export const circuitAt = (spec: Pick<BiasPlaneSpec, 'weights' | 'taus'>, t1: number, t2: number): CTRNNParams =>
  ({ size: 2, taus: spec.taus, biases: [t1, t2], gains: [1, 1], weights: spec.weights });

/** Center-crossing biases for the given weights: theta_i = -(sum of weights into i) / 2. */
/** The opening circuit of the CTRNN explorable: rests below a steady drive of about 1, oscillates above it, fastest
 *  near 2.5 (see tests). weights[from * 2 + to]. */
export const DRIVEN_OSCILLATOR: CTRNNParams = { size: 2, taus: [1, 1], biases: [-8.5, -3.5], gains: [1, 1], weights: [7, -5, 5, 7] };

export const centerCrossingBiases = (w: number[]): [number, number] => [-(w[0] + w[2]) / 2, -(w[1] + w[3]) / 2];

/** Default box: centered on the center-crossing circuit, wide enough to show the central structure. */
export function defaultBox(w: number[]): BiasPlaneSpec['box'] {
  const [c1, c2] = centerCrossingBiases(w);
  const R = Math.max(2.5, (Math.max(Math.abs(w[0]), Math.abs(w[3])) + Math.max(Math.abs(w[1]), Math.abs(w[2]))) / 2);
  return { t1: [c1 - R, c1 + R], t2: [c2 - R, c2 + R] };
}

/** Class codes for rows [row0, row1) of a res x res grid over the box (row 0 at the bottom, theta2 lowest). */
export function mapRows(spec: BiasPlaneSpec, res: number, row0: number, row1: number): Int8Array {
  const out = new Int8Array((row1 - row0) * res);
  const { t1, t2 } = spec.box;
  for (let b = row0; b < row1; b++) for (let k = 0; k < res; k++) {
    const x = t1[0] + ((t1[1] - t1[0]) * (k + 0.5)) / res, y = t2[0] + ((t2[1] - t2[0]) * (b + 0.5)) / res;
    out[(b - row0) * res + k] = classCode(classifyTwoNeuron(circuitAt(spec, x, y)));
  }
  return out;
}

/** Fold curves and Hopf curves over the box, as polylines of (theta1, theta2). Hopf polylines keep only true Hopf points. */
export function mapCurves(spec: BiasPlaneSpec): { fold: [number, number][][]; hopf: [number, number][][] } {
  const { curves } = bifurcationCurves({ circuit: (a, b) => circuitAt(spec, a, b), inputs: () => [0, 0] }, { l1: spec.box.t1, l2: spec.box.t2 });
  const fold: [number, number][][] = [], hopf: [number, number][][] = [];
  for (const c of curves) {
    if (c.kind === 'fold') { fold.push(c.points.map((p): [number, number] => [p.l1, p.l2])); continue; }
    // Split Hopf curves into runs of true Hopf points (drop neutral-saddle stretches)
    let run: [number, number][] = [];
    for (const p of c.points) {
      if (p.type === 'hopf') run.push([p.l1, p.l2]);
      else { if (run.length > 1) hopf.push(run); run = []; }
    }
    if (run.length > 1) hopf.push(run);
  }
  return { fold, hopf };
}

export interface LineDiagram {
  /** Equilibrium branches: neuron 1's output along the line parameter s in [0, 1], with stability. */
  branches: { s: number; o1: number; stable: boolean }[][];
  folds: number[];
  hopfs: number[];
  /** Rhythm along the line: neuron 1's output range and period where the circuit oscillates. */
  rhythm: { s: number; lo: number; hi: number; period: number }[];
}

/** One-parameter bifurcation diagram along the segment of the bias plane from `from` to `to`. */
export function lineDiagram(spec: Pick<BiasPlaneSpec, 'weights' | 'taus'>, from: [number, number], to: [number, number], samples = 120): LineDiagram {
  const at = (s: number) => circuitAt(spec, from[0] + s * (to[0] - from[0]), from[1] + s * (to[1] - from[1]));
  const brs = equilibriumBranches({ circuit: at, inputs: () => [0, 0] }, 0, 1);
  const branches = brs.map((b) => b.points.map((p) => ({ s: p.lambda, o1: p.outputs[0], stable: p.stability === 'stable' })));
  const folds: number[] = [], hopfs: number[] = [];
  const near = (xs: number[], v: number) => xs.some((x) => Math.abs(x - v) < 1e-3);
  for (const b of brs) for (const bp of b.bifurcations) {
    const list = bp.kind === 'fold' ? folds : hopfs;
    if (!near(list, bp.lambda)) list.push(bp.lambda);
  }
  const rhythm: LineDiagram['rhythm'] = [];
  for (let k = 0; k <= samples; k++) {
    const s = k / samples, cl = classifyTwoNeuron(at(s));
    if (cl.rhythm) rhythm.push({ s, lo: cl.min, hi: cl.max, period: cl.period });
  }
  return { branches, folds: folds.sort((a, b) => a - b), hopfs: hopfs.sort((a, b) => a - b), rhythm };
}

/** Counts of phase-portrait classes ("1", "1lc", "3", ...) among n random two-neuron circuits. */
export function sampleCircuits(n: number, mode: 'uniform' | 'centered', range: number, seed: number): Record<string, number> {
  // Small deterministic PRNG (mulberry32)
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const u = (lo: number, hi: number) => lo + (hi - lo) * rnd();
  const counts: Record<string, number> = {};
  for (let k = 0; k < n; k++) {
    const w = [u(-range, range), u(-range, range), u(-range, range), u(-range, range)];
    const [c1, c2] = centerCrossingBiases(w);
    const th: [number, number] = mode === 'uniform' ? [u(-range, range), u(-range, range)] : [c1 + u(-1, 1), c2 + u(-1, 1)];
    const cl = classifyTwoNeuron(circuitAt({ weights: w, taus: [1, 1] }, th[0], th[1]));
    const key = `${cl.equilibria}${cl.rhythm ? 'lc' : ''}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

// ------------------------------------------------------------------ analysis (Beer 1995, section 3)

/** Width d(w) of a self-connected neuron's fold in input space: the range of inputs with two resting states (0 if w <= 4). */
export function foldWidth(w: number): number {
  if (w <= 4) return 0;
  const r = Math.sqrt(1 - 4 / w);
  const Is = [(1 - r) / 2, (1 + r) / 2].map((o) => { const x = Math.log(o / (1 - o)); return x - w * sigmoid(x); });
  return Math.abs(Is[1] - Is[0]);
}

/**
 * Nullclines in synaptic input space (Beer 1995, Fig. 3): J1 = w21 o2 is neuron 1's input from neuron 2 and
 * J2 = w12 o1 neuron 2's input from neuron 1. Neuron 1 rests where J1 = y1 - w11 sigma(y1 + theta1), with
 * J2 = w12 sigma(y1 + theta1): a copy of the single neuron's resting curve, slid by its bias, scaled by w12,
 * folded by w11. Likewise for neuron 2. Equilibria are where the two curves cross.
 */
export function inputSpaceCurves(w: number[], theta: [number, number], n = 400): { n1: [number, number][]; n2: [number, number][] } {
  const n1: [number, number][] = [], n2: [number, number][] = [];
  for (let k = 0; k <= n; k++) {
    const u = -14 + (28 * k) / n, o = sigmoid(u);
    n1.push([u - theta[0] - w[0] * o, w[1] * o]);
    n2.push([w[2] * o, u - theta[1] - w[3] * o]);
  }
  return { n1, n2 };
}

/**
 * Eigenvalues of the central equilibrium of a center-crossing circuit (tau = 1), where every sigma' = 1/4 (Beer
 * 1995, section 3.3.1): lambda = -1 + (w11 + w22)/8 +- sqrt(((w11 - w22)/8)^2 + w12 w21 / 16).
 */
export function centerEigenvalues(w: number[]): { re: [number, number]; im: [number, number] } {
  const m = -1 + (w[0] + w[3]) / 8, disc = ((w[0] - w[3]) / 8) ** 2 + (w[1] * w[2]) / 16;
  return disc >= 0 ? { re: [m + Math.sqrt(disc), m - Math.sqrt(disc)], im: [0, 0] } : { re: [m, m], im: [Math.sqrt(-disc), -Math.sqrt(-disc)] };
}
