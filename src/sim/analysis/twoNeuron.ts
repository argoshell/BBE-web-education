// The equations behind "Two-neuron parameter space" (Beer 1995, section 3): what a small push does near an
// equilibrium, where two numbers decide; how wide a self-connected neuron's fold is; how slowly a rhythm passes the
// place where two equilibria have just merged; and the inputs a neuron can receive against those for which it has a
// choice of resting states (Beer 2006's saturation). Each is checked against the simulation in tests/twoNeuron.test.ts.
// As elsewhere on the site, an equilibrium is any state that stays put and a resting state is a stable one.

import { sigmoid, type CTRNNParams } from '../core/ctrnn';
import { PlaneSlice } from './phasePlane';

export interface PushTest {
  /** Outputs and states at the equilibrium. */
  o: [number, number];
  y: [number, number];
  /** Slope of each neuron's output there: g o (1 - o). */
  slope: [number, number];
  /** Each neuron by itself: (w_ii s_i - 1) / tau_i, its self-excitation against its leak. */
  a: [number, number];
  /** Once round through the other neuron and back: w12 s1 w21 s2 / (tau1 tau2). */
  loop: number;
  /** T = a1 + a2 is the sum of the two growth rates of a small push, and D = a1 a2 - loop their product. */
  T: number;
  D: number;
  /** The two growth rates (equal when the push turns as it goes), and how fast it turns (0 when it does not). */
  growth: [number, number];
  turn: number;
  /** D < 0: a saddle. D > 0: every push dies away if T < 0, and grows otherwise. */
  fate: 'stable' | 'saddle' | 'unstable';
}

/** The two numbers at given outputs (an equilibrium or not): weights[from * 2 + to]. */
export function pushTest(c: CTRNNParams, o: [number, number]): Pick<PushTest, 'slope' | 'a' | 'loop' | 'T' | 'D' | 'growth' | 'turn' | 'fate'> {
  const w = c.weights, s: [number, number] = [c.gains[0] * o[0] * (1 - o[0]), c.gains[1] * o[1] * (1 - o[1])];
  const a: [number, number] = [(w[0] * s[0] - 1) / c.taus[0], (w[3] * s[1] - 1) / c.taus[1]];
  const loop = (w[1] * s[0] * w[2] * s[1]) / (c.taus[0] * c.taus[1]);
  const T = a[0] + a[1], D = a[0] * a[1] - loop, disc = T * T - 4 * D;
  const growth: [number, number] = disc >= 0 ? [(T + Math.sqrt(disc)) / 2, (T - Math.sqrt(disc)) / 2] : [T / 2, T / 2];
  return { slope: s, a, loop, T, D, growth, turn: disc >= 0 ? 0 : Math.sqrt(-disc) / 2, fate: D < 0 ? 'saddle' : D > 0 && T < 0 ? 'stable' : 'unstable' };
}

/** Every equilibrium of a two-neuron circuit with its two numbers, ordered by neuron 1's output (then neuron 2's). */
export function equilibriumTests(c: CTRNNParams): PushTest[] {
  const fixed = new PlaneSlice({ circuit: c, i: 0, j: 1, space: 'state', outputs: [0, 0], inputs: [0, 0], xRange: [0, 1], yRange: [0, 1] }).fixedPoints(10);
  return fixed.map((f): PushTest => {
    const o: [number, number] = [sigmoid(c.gains[0] * (f.x + c.biases[0])), sigmoid(c.gains[1] * (f.y + c.biases[1]))];
    return { o, y: [f.x, f.y], ...pushTest(c, o) };
  }).sort((p, q) => p.o[0] - q.o[0] || p.o[1] - q.o[1]);
}

export interface Fold {
  /** sqrt(1 - 4/w): how far the two turning points' outputs are apart. */
  r: number;
  /** With bias 0, the neuron has three equilibria for a steady input between these two. */
  lo: number;
  hi: number;
  /** hi - lo = w r - 2 ln((1 + r) / (1 - r)). */
  width: number;
}

/** The fold of a single neuron with self-weight w (gain 1, bias 0), or null when w <= 4 and there is none. */
export function foldEnds(w: number): Fold | null {
  if (!(w > 4)) return null;
  const r = Math.sqrt(1 - 4 / w), turn = Math.log((1 + r) / (1 - r));
  // The turning points are at outputs (1 -+ r) / 2, that is at net inputs -+turn; the input there is y - w o
  const hi = -turn - (w * (1 - r)) / 2, lo = turn - (w * (1 + r)) / 2;
  return { r, lo, hi, width: w * r - 2 * turn };
}

export interface Reach {
  /** What the neuron's net input gets from outside itself: its bias plus anything the other neuron can send. */
  range: [number, number];
  /** The values of that for which it has three equilibria (null without a fold). */
  fold: [number, number] | null;
  /** Off or on whatever the other neuron does, or able to take part. */
  state: 'off' | 'on' | 'active';
}

/**
 * Neuron i (0 or 1) of a two-neuron circuit with gains 1. With a fold, it is off for good when even the most it can
 * receive is below the fold, and on for good when even the least is above it. Without one (self-weight 4 or less)
 * the ends are where its whole range is more than `margin` beyond the middle of its sigmoid, as in `activeBiasRange`.
 */
export function reach(w: number[], theta: [number, number], i: 0 | 1, margin = 4): Reach {
  const wSelf = w[i * 3], wIn = w[i === 0 ? 2 : 1], range: [number, number] = [theta[i] + Math.min(0, wIn), theta[i] + Math.max(0, wIn)];
  const f = foldEnds(wSelf);
  if (f) return { range, fold: [f.lo, f.hi], state: range[1] < f.lo ? 'off' : range[0] > f.hi ? 'on' : 'active' };
  return { range, fold: null, state: range[1] + Math.max(0, wSelf) < -margin ? 'off' : range[0] + Math.min(0, wSelf) > margin ? 'on' : 'active' };
}

export interface Passage {
  /** The bias at which the two equilibria merge, and the state where they do. */
  theta: number;
  y: [number, number];
  /** Near there, along the direction in which the circuit is slow: rate = a x^2 + b (bias - theta). */
  a: number;
  b: number;
  /** Time to get through when the bias is `past` beyond theta on the side with neither of them left: pi / sqrt(a b past). */
  time: (past: number) => number;
}

/**
 * The fold of a two-neuron circuit reached by changing bias k alone, found from a guess at the state (the circuit's
 * own bias k is the guess at the bias). Null if the search does not settle.
 */
export function foldPassage(c: CTRNNParams, k: 0 | 1, guess: [number, number]): Passage | null {
  const w = c.weights, g = c.gains, tau = c.taus;
  const at = (v: number[]) => {
    const th = [c.biases[0], c.biases[1]]; th[k] = v[2];
    const o = [sigmoid(g[0] * (v[0] + th[0])), sigmoid(g[1] * (v[1] + th[1]))], s = [g[0] * o[0] * (1 - o[0]), g[1] * o[1] * (1 - o[1])];
    const J = [[(w[0] * s[0] - 1) / tau[0], (w[2] * s[1]) / tau[0]], [(w[1] * s[0]) / tau[1], (w[3] * s[1] - 1) / tau[1]]];
    const f = [(w[0] * o[0] + w[2] * o[1] - v[0]) / tau[0], (w[1] * o[0] + w[3] * o[1] - v[1]) / tau[1]];
    return { o, s, J, res: [f[0], f[1], J[0][0] * J[1][1] - J[0][1] * J[1][0]] };
  };
  let v = [guess[0], guess[1], c.biases[k]], ok = false;
  for (let it = 0; it < 60 && !ok; it++) {
    const r0 = at(v).res, M: number[][] = [0, 1, 2].map((i) => [0, 1, 2].map((j) => { const q = [...v]; q[j] += 1e-6; return (at(q).res[i] - r0[i]) / 1e-6; }).concat(-r0[i]));
    // Gaussian elimination with pivoting on the 3 x 3 system
    for (let i = 0; i < 3; i++) {
      let p = i;
      for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
      if (Math.abs(M[p][i]) < 1e-14) return null;
      [M[i], M[p]] = [M[p], M[i]];
      for (let r = 0; r < 3; r++) if (r !== i) { const q = M[r][i] / M[i][i]; for (let j = i; j < 4; j++) M[r][j] -= q * M[i][j]; }
    }
    const step = M.map((r, i) => r[3] / r[i]);
    v = v.map((x, i) => x + step[i]);
    if (!v.every(Number.isFinite)) return null;
    ok = Math.abs(step[0]) + Math.abs(step[1]) + Math.abs(step[2]) < 1e-10;
  }
  if (!ok) return null;
  const { o, s, J } = at(v);
  // The slow direction (J times it is 0) and the row that picks out motion along it (it times J is 0)
  const n = Math.hypot(J[0][1], J[0][0]);
  if (n < 1e-12) return null;
  const dir = [-J[0][1] / n, J[0][0] / n], row = [-J[1][0], J[0][0]];
  const curve = [0, 1].map((j) => g[j] * s[j] * (1 - 2 * o[j]) * dir[j] * dir[j]);
  const bend = [(w[0] * curve[0] + w[2] * curve[1]) / tau[0], (w[1] * curve[0] + w[3] * curve[1]) / tau[1]];
  const push = [(w[k * 2] * s[k]) / tau[0], (w[k * 2 + 1] * s[k]) / tau[1]];
  const along = row[0] * dir[0] + row[1] * dir[1];
  const a = (0.5 * (row[0] * bend[0] + row[1] * bend[1])) / along, b = (row[0] * push[0] + row[1] * push[1]) / along;
  return { theta: v[2], y: [v[0], v[1]], a, b, time: (past) => Math.PI / Math.sqrt(Math.abs(a * b * past)) };
}

export interface CenterOutlook {
  /** The growth rates of a small push from the middle of a center-crossing circuit, and how fast it turns. */
  growth: [number, number];
  turn: number;
  /** Width of the narrower of the two neurons' folds (0 without one). */
  fold: number;
  /** Every push dies away; pushes grow one way and die away the other; every push grows; or exactly between two of these. */
  says: 'attracts' | 'watershed' | 'repels' | 'edge';
}

/** What the two numbers say at the middle of the center-crossing circuit with these weights (time constants and gains 1), where every slope is 1/4. */
export function centerOutlook(w: number[]): CenterOutlook {
  const t = pushTest({ size: 2, taus: [1, 1], biases: [0, 0], gains: [1, 1], weights: w }, [0.5, 0.5]);
  const edge = Math.abs(t.D) < 1e-12 || (t.D > 0 && Math.abs(t.T) < 1e-12);
  return { growth: t.growth, turn: t.turn, fold: Math.min(foldEnds(w[0])?.width ?? 0, foldEnds(w[3])?.width ?? 0), says: edge ? 'edge' : t.fate === 'stable' ? 'attracts' : t.fate === 'saddle' ? 'watershed' : 'repels' };
}
