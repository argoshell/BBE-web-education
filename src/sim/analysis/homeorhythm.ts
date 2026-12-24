// Homeostatic plasticity and rhythm, for the explorable "Rhythms that homeostasis makes and mends": neurons that change
// their own excitability to stay in a target range, after Williams (2004) as used by Stolting, Beer & Izquierdo (2023) and
// Stolting & Beer (2026). Part 1: rhythms that need the plasticity to go on. Part 2: a three-neuron rhythm like the crab's
// pyloric one, and which activity targets bring it back. Checked in tests/homeorhythm.test.ts.

import { RandomState } from '../core/random';
import type { CTRNNParams } from '../core/ctrnn';

export const LB = 0.25, UB = 0.75, LIMIT = 16;
const sig = (x: number) => 1 / (1 + Math.exp(-x));
const clip = (v: number) => (v > LIMIT ? LIMIT : v < -LIMIT ? -LIMIT : v);

/** How strongly, and which way, an output outside the target range pushes its neuron's parameters: 1 when silent, 0 inside, -1 when saturated (Stolting et al. 2023, eq. 4). */
export const push = (o: number, lb = LB, ub = UB): number => (o < lb ? (lb - o) / lb : o > ub ? (ub - o) / (1 - ub) : 0);

// ------------------------------------------------------------------ circuits whose biases and weights look after themselves

export interface Plasticity {
  /** Time constants of the biases' and the weights' own changes. */
  tauBias: number;
  tauWeight: number;
  /** The neurons whose bias changes ("all" adds every weight). */
  regulates: 'all' | number[];
}

/** A CTRNN with homeostatic plasticity, stepped by Euler. Weights are row-major by source neuron. */
export class PlasticCircuit {
  readonly n: number;
  readonly y: Float64Array;
  readonly o: Float64Array;
  readonly bias: Float64Array;
  readonly w: Float64Array;
  private readonly tau: Float64Array;
  private readonly rho: Float64Array;
  hp: Plasticity;
  constructor(c: CTRNNParams, hp: Plasticity) {
    this.hp = hp;
    this.n = c.size;
    this.y = new Float64Array(c.size); this.o = new Float64Array(c.size); this.rho = new Float64Array(c.size);
    this.bias = Float64Array.from(c.biases); this.w = Float64Array.from(c.weights); this.tau = Float64Array.from(c.taus);
    this.setStates(new Array<number>(c.size).fill(0));
  }
  setStates(y: ArrayLike<number>) { for (let i = 0; i < this.n; i++) { this.y[i] = y[i]; this.o[i] = sig(y[i] + this.bias[i]); } }
  step(dt: number, on: boolean) {
    const { n, y, o, w, bias, tau, rho, hp } = this;
    if (on) for (let i = 0; i < n; i++) rho[i] = push(o[i]);
    for (let i = 0; i < n; i++) {
      let input = 0;
      for (let j = 0; j < n; j++) input += w[j * n + i] * o[j];
      y[i] += (dt / tau[i]) * (input - y[i]);
    }
    if (on) {
      const kb = dt / hp.tauBias;
      if (hp.regulates === 'all') {
        const kw = dt / hp.tauWeight;
        for (let i = 0; i < n; i++) if (rho[i] !== 0) {
          bias[i] = clip(bias[i] + kb * rho[i]);
          for (let j = 0; j < n; j++) { const v = w[j * n + i]; w[j * n + i] = clip(v + kw * rho[i] * Math.abs(v)); }
        }
      } else for (const i of hp.regulates) bias[i] = clip(bias[i] + kb * rho[i]);
    }
    for (let i = 0; i < n; i++) o[i] = sig(y[i] + bias[i]);
  }
  run(T: number, dt: number, on: boolean) { const steps = Math.round(T / dt); for (let k = 0; k < steps; k++) this.step(dt, on); }
  /** Beer's (2006) test: over T time units, some output's total change is more than 0.05. */
  oscillates(T: number, dt: number, on: boolean): boolean {
    const total = new Float64Array(this.n), last = Float64Array.from(this.o), steps = Math.round(T / dt);
    for (let k = 0; k < steps; k++) {
      this.step(dt, on);
      for (let i = 0; i < this.n; i++) { total[i] += Math.abs(this.o[i] - last[i]); last[i] = this.o[i]; }
      if (k % 50 === 0 && total.some((v) => v > 0.05)) return true;
    }
    return total.some((v) => v > 0.05);
  }
}

// ---- one neuron
/** The bias at which a lone neuron with self-weight w rests at output o. */
export const restBias = (w: number, o: number): number => Math.log(o / (1 - o)) - w * o;
/** Above this self-weight no resting state is left inside the target range, so a lone regulated neuron never settles. */
export const ONE_NEURON_THRESHOLD = 1 / (LB * (1 - LB));
export const loneNeuron = (w: number, bias: number): CTRNNParams => ({ size: 1, taus: [1], biases: [bias], gains: [1], weights: [w] });

// ---- two neurons, the first one's bias regulated (Stolting et al. 2023, section II)
export function randomCircuit(n: number, rs: RandomState): CTRNNParams {
  const weights = Array.from({ length: n * n }, () => rs.uniformRandom(-LIMIT, LIMIT)), biases = Array.from({ length: n }, () => rs.uniformRandom(-LIMIT, LIMIT));
  return { size: n, taus: Array.from({ length: n }, () => rs.uniformRandom(0.5, 10)), biases, gains: new Array<number>(n).fill(1), weights };
}

/** Three two-neuron circuits for the page: one whose rhythm needs its plasticity, one whose rhythm doesn't, and one between. The bias of neuron 1 is only where it starts. */
export const PAIRS: { id: 'needs' | 'free' | 'some'; circuit: CTRNNParams }[] = [
  { id: 'needs', circuit: { size: 2, taus: [1, 1], biases: [-5, -7], gains: [1, 1], weights: [11, 6, -4, 6] } },
  { id: 'free', circuit: { size: 2, taus: [2, 2], biases: [-6, 0], gains: [1, 1], weights: [9, -9, 10, 10] } },
  { id: 'some', circuit: { size: 2, taus: [3, 3], biases: [-3.5, -7], gains: [1, 1], weights: [10, 11, -6, 9] } },
];

export interface RestPoint { bias: number; o: number; stable: boolean }

/** A two-neuron circuit's equilibria for every bias of neuron 1, as neuron 1's output: following neuron 2's state gives both outputs, and then the bias that rests there. */
export function restCurve(c: CTRNNParams, points = 1600): RestPoint[] {
  const [w11, w12, w21, w22] = c.weights, out: RestPoint[] = [], span = Math.abs(w12) + Math.abs(w22);
  for (let k = 0; k <= points; k++) {
    const y2 = -span + (2 * span * k) / points, o2 = sig(y2 + c.biases[1]), o1 = (y2 - w22 * o2) / w12;
    if (o1 < 0.001 || o1 > 0.999) continue;
    const g1 = o1 * (1 - o1), g2 = o2 * (1 - o2), [r1, r2] = [1 / c.taus[0], 1 / c.taus[1]];
    const trace = r1 * (w11 * g1 - 1) + r2 * (w22 * g2 - 1), det = r1 * r2 * ((w11 * g1 - 1) * (w22 * g2 - 1) - w21 * w12 * g1 * g2);
    out.push({ bias: Math.log(o1 / (1 - o1)) - w11 * o1 - w21 * o2, o: o1, stable: trace < 0 && det > 0 });
  }
  return out;
}

/** Lowest and highest output of neuron 1 on the rhythm the circuit has with its biases held, for each bias of neuron 1; null where it has none. */
export function heldRhythms(c: CTRNNParams, biases: number[]): ([number, number] | null)[] {
  return biases.map((b) => {
    for (const y of [[-10, -10], [10, 10], [10, -10], [-10, 10]]) {
      const p = new PlasticCircuit({ ...c, biases: [b, c.biases[1]] }, PAIR_HP); p.setStates(y); p.run(200, 0.05, false);
      let lo = 1, hi = 0;
      for (let k = 0; k < 1200; k++) { p.step(0.05, false); lo = Math.min(lo, p.o[0]); hi = Math.max(hi, p.o[0]); }
      if (hi - lo > 0.05) return [lo, hi];
    }
    return null;
  });
}

/** Time from one rise of neuron 1's output through a half to the next, once settled, with plasticity on; undefined if it doesn't cross. */
export function periodAt(c: CTRNNParams, tauBias: number, dt = 0.02): number | undefined {
  const p = new PlasticCircuit(c, { tauBias, tauWeight: 40, regulates: [0] });
  p.run(300 + 15 * tauBias, dt, true);
  const ups: number[] = [];
  let was = p.o[0] > 0.5;
  for (let k = 0; k < (200 + 20 * tauBias) / dt && ups.length < 4; k++) { p.step(dt, true); const now = p.o[0] > 0.5; if (now && !was) ups.push(k * dt); was = now; }
  return ups.length > 1 ? (ups[ups.length - 1] - ups[0]) / (ups.length - 1) : undefined;
}

export type Role = 'none' | 'needs' | 'free' | 'some';
export const PAIR_HP: Plasticity = { tauBias: 20, tauWeight: 40, regulates: [0] };
/** Every bias and every weight regulated, as in the papers' surveys. */
export const FULL_HP: Plasticity = { tauBias: 20, tauWeight: 40, regulates: 'all' };

/** What a circuit does when all its biases and weights are regulated: no rhythm on some try (none); or one that always stops (needs), never stops (free) or sometimes stops (some) when it is switched off. */
export function roleOf(c: CTRNNParams, rs: RandomState, tries = 3, dt = 0.05): Role {
  let on = 0, after = 0;
  for (let k = 0; k < tries; k++) {
    const p = new PlasticCircuit(c, FULL_HP);
    p.setStates(Array.from({ length: c.size }, () => rs.uniformRandom(-LIMIT, LIMIT)));
    p.run(500, dt, true);
    if (!p.oscillates(50, dt, true)) return 'none';
    on++;
    p.run(500, dt, false);
    if (p.oscillates(50, dt, false)) after++;
  }
  return after === 0 ? 'needs' : after === on ? 'free' : 'some';
}

/** The roles of `count` random circuits, numbered from `from`. */
export function sampleRoles(from: number, count: number): Record<Role, number> {
  const out: Record<Role, number> = { none: 0, needs: 0, free: 0, some: 0 };
  for (let k = 0; k < count; k++) { const rs = new RandomState(1 + from + k); out[roleOf(randomCircuit(2, rs), rs)]++; }
  return out;
}

// ------------------------------------------------------------------ a rhythm in three parts
// Neurons 0, 1, 2 are LP, PY and PD.

export type Kind = 0 | 1 | 2 | 3;
/** The kinds of steady behavior: not one neuron bursts, some do, all do in another order, and LP, PY, PD in the right one. */
export const SILENT: Kind = 0, PARTIAL: Kind = 1, DISORDERED: Kind = 2, PYLORIC: Kind = 3;

export interface Rhythm {
  kind: Kind;
  /** Average output of each neuron, over whole cycles when there is a rhythm. */
  avg: [number, number, number];
  period?: number;
  /** Start and end of each neuron's burst as fractions of a cycle from the start of LP's, when all burst once per cycle. */
  bursts?: [number, number][];
  /** Which of the three rules hold: silence before LP, PY starts before LP ends, LP ends before PY does. */
  rules?: [boolean, boolean, boolean];
}

const THIRD_DT = 0.01;

/** What a three-neuron circuit settles into, with fixed parameters (bursts are outputs above a half; Stolting & Beer 2026, section 2.1). */
export function rhythmOf(c: { taus: ArrayLike<number>; biases: ArrayLike<number>; weights: ArrayLike<number> }, settle = 50, look = 50, start: ArrayLike<number> = [0, 0, 0]): Rhythm {
  const dt = THIRD_DT, w = c.weights, [t0, t1, t2] = [dt / c.taus[0], dt / c.taus[1], dt / c.taus[2]], [b0, b1, b2] = [c.biases[0], c.biases[1], c.biases[2]];
  let y0 = start[0], y1 = start[1], y2 = start[2], o0 = sig(y0 + b0), o1 = sig(y1 + b1), o2 = sig(y2 + b2);
  const step = () => {
    const i0 = w[0] * o0 + w[3] * o1 + w[6] * o2, i1 = w[1] * o0 + w[4] * o1 + w[7] * o2, i2 = w[2] * o0 + w[5] * o1 + w[8] * o2;
    y0 += t0 * (i0 - y0); y1 += t1 * (i1 - y1); y2 += t2 * (i2 - y2);
    o0 = sig(y0 + b0); o1 = sig(y1 + b1); o2 = sig(y2 + b2);
  };
  for (let k = Math.round(settle / dt); k > 0; k--) step();
  // Crossings of a half by each neuron, and running sums of the outputs
  const ups: [number[], number[], number[]] = [[], [], []], downs: [number[], number[], number[]] = [[], [], []];
  let s0 = 0, s1 = 0, s2 = 0;
  const marks: { t: number; s: [number, number, number] }[] = [];
  const steps = Math.round(look / dt);
  let k = 0;
  for (; k < steps; k++) {
    const a = o0 > 0.5, b = o1 > 0.5, d = o2 > 0.5;
    step(); s0 += o0; s1 += o1; s2 += o2;
    if (o0 > 0.5 !== a) { (a ? downs : ups)[0].push(k); if (!a) marks.push({ t: k, s: [s0, s1, s2] }); }
    if (o1 > 0.5 !== b) (b ? downs : ups)[1].push(k);
    if (o2 > 0.5 !== d) (d ? downs : ups)[2].push(k);
    if (marks.length === 6) break;
  }
  const bursting = [0, 1, 2].filter((i) => ups[i].length > 0 && downs[i].length > 0).length;
  const whole = (m0: typeof marks[0], m1: typeof marks[0]): [number, number, number] => { const T = m1.t - m0.t; return [(m1.s[0] - m0.s[0]) / T, (m1.s[1] - m0.s[1]) / T, (m1.s[2] - m0.s[2]) / T]; };
  if (marks.length < 2) {
    // LP doesn't burst: average over the cycles of whichever neuron does, or simply over the window
    return { kind: bursting ? PARTIAL : SILENT, avg: [s0 / k, s1 / k, s2 / k] };
  }
  const last = marks[marks.length - 1], prev = marks[marks.length - 2], avg = whole(marks[0], last);
  if (bursting < 3) return { kind: PARTIAL, avg };
  const T = last.t - prev.t, inside = (a: number[]) => a.filter((t) => t > prev.t && t <= last.t).map((t) => (t - prev.t) / T);
  // A steady rhythm repeats: the cycle before took as long
  const T0 = marks.length > 2 ? prev.t - marks[marks.length - 3].t : T, same = Math.abs(T - T0) <= Math.max(2, 0.02 * T);
  const u = ups.map(inside), dn = downs.map(inside);
  if (!same || dn[0].length !== 1 || u[1].length !== 1 || dn[1].length !== 1 || u[2].length !== 1 || dn[2].length !== 1) return { kind: DISORDERED, avg, period: T * dt };
  const bursts: [number, number][] = [[0, dn[0][0]], [u[1][0], dn[1][0]], [u[2][0], dn[2][0]]];
  const rules: [boolean, boolean, boolean] = [bursts[1][0] < bursts[1][1] && bursts[2][0] < bursts[2][1], bursts[1][0] < bursts[0][1], bursts[0][1] < bursts[1][1]];
  return { kind: rules.every(Boolean) ? PYLORIC : DISORDERED, avg, period: T * dt, bursts, rules };
}

/** Prinz et al.'s (2004) lobster timing: LP and PY start after PD's, and each neuron's share of the cycle spent bursting; mean and standard deviation. */
export const TIMING = { startLP: [0.533, 0.054], startPY: [0.758, 0.06], dutyLP: [0.264, 0.059], dutyPY: [0.348, 0.054], dutyPD: [0.385, 0.04] } as const;

/** Mean distance from the lobster's timing, in standard deviations. */
export function timingError(r: Rhythm): number {
  const [lp, py, pd] = r.bursts!, z = (v: number, [m, s]: readonly [number, number]) => Math.abs(v - m) / s, wrap = (v: number) => ((v % 1) + 1) % 1;
  return (z(wrap(-pd[0]), TIMING.startLP) + z(wrap(py[0] - pd[0]), TIMING.startPY) + z(lp[1], TIMING.dutyLP) + z(py[1] - py[0], TIMING.dutyPY) + z(pd[1] - pd[0], TIMING.dutyPD)) / 5;
}

export interface Trio { taus: number[]; biases: number[]; weights: number[] }

/** The trio with LP's and PD's biases replaced. */
export const withBiases = (c: Trio, lp: number, pd: number): Trio => ({ ...c, biases: [lp, c.biases[1], pd] });

export interface Targets { lp: number; pd: number }
export interface Recovery { /** LP's and PD's biases every `every` time units. */ path: [number, number][]; end: Rhythm }

/** How often a recovery checks whether it has settled, and how little its biases have then moved. */
const STILL_T = 1000, STILL = 0.01;

/** Let LP and PD regulate their biases toward average outputs (targets of zero width; Stolting & Beer 2026, eq. 10), from the given biases, for time T or, with `stop`, until the biases stay put. */
export function recover(c: Trio, from: [number, number], targets: Targets, T: number, every: number, stop = false, tau = 150): Recovery {
  const dt = THIRD_DT, w = c.weights, [t0, t1, t2] = [dt / c.taus[0], dt / c.taus[1], dt / c.taus[2]], k = dt / tau, b1 = c.biases[1];
  const still = Math.round(STILL_T / dt);
  let was0 = Infinity, was2 = Infinity, b0 = from[0], b2 = from[1], y0 = 0, y1 = 0, y2 = 0, o0 = sig(b0), o1 = sig(b1), o2 = sig(b2);
  const path: [number, number][] = [[b0, b2]], settle = Math.round(50 / dt), steps = Math.round(T / dt), mark = Math.round(every / dt);
  for (let s = -settle; s < steps; s++) {
    const i0 = w[0] * o0 + w[3] * o1 + w[6] * o2, i1 = w[1] * o0 + w[4] * o1 + w[7] * o2, i2 = w[2] * o0 + w[5] * o1 + w[8] * o2;
    y0 += t0 * (i0 - y0); y1 += t1 * (i1 - y1); y2 += t2 * (i2 - y2);
    if (s >= 0) { b0 = clip(b0 + k * (targets.lp - o0)); b2 = clip(b2 + k * (targets.pd - o2)); if ((s + 1) % mark === 0) path.push([b0, b2]); }
    if (stop && s >= 0 && (s + 1) % still === 0) { if (Math.abs(b0 - was0) < STILL && Math.abs(b2 - was2) < STILL) break; was0 = b0; was2 = b2; }
    o0 = sig(y0 + b0); o1 = sig(y1 + b1); o2 = sig(y2 + b2);
  }
  // Judged where it ended, from the state it ended in, with the biases held (they hardly move in one cycle)
  return { path, end: rhythmOf(withBiases(c, b0, b2), 20, 50, [y0, y1, y2]) };
}

export interface Plane { n: number; kind: Uint8Array; lp: Float32Array; pd: Float32Array }
export const cellAt = (n: number, k: number): number => -LIMIT + ((k + 0.5) * 2 * LIMIT) / n;

/** Every pair of LP and PD biases on an n x n grid of cell centers (row: PD's, lowest first), and what the circuit does there. */
export function planeOf(c: Trio, n: number): Plane {
  const out: Plane = { n, kind: new Uint8Array(n * n), lp: new Float32Array(n * n), pd: new Float32Array(n * n) };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r = rhythmOf(withBiases(c, cellAt(n, i), cellAt(n, j)));
    out.kind[j * n + i] = r.kind; out.lp[j * n + i] = r.avg[0]; out.pd[j * n + i] = r.avg[2];
  }
  return out;
}

/** The settled outputs of a trio over `T` time units, every `every` steps, starting as LP's burst starts when there is one. */
export function outputsOf(c: Trio, T: number, every = 5, settle = 50): { t: number[]; o: [number[], number[], number[]] } {
  const p = new PlasticCircuit({ size: 3, taus: c.taus, biases: c.biases, gains: [1, 1, 1], weights: c.weights }, FULL_HP), dt = THIRD_DT;
  p.setStates([0, 0, 0]); p.run(settle, dt, false);
  for (let k = 0, was = true; k < 30 / dt; k++) { p.step(dt, false); const now = p.o[0] > 0.5; if (now && !was) break; was = now; }
  const out: { t: number[]; o: [number[], number[], number[]] } = { t: [], o: [[], [], []] };
  for (let k = 0; k * dt <= T; k++) { if (k % every === 0) { out.t.push(k * dt); for (let i = 0; i < 3; i++) out.o[i].push(p.o[i]); } p.step(dt, false); }
  return out;
}

export const STARTS: [number, number][] = [-10, 0, 10].flatMap((a) => [-10, 0, 10].map((b): [number, number] => [a, b]));
/** Recoveries from the nine starts, each with its biases' path. */
export const recoverAll = (c: Trio, targets: Targets, T = 30000, every = 100): Recovery[] => STARTS.map((s) => recover(c, s, targets, T, every, true));

/** A plane as stored for the page: kinds as digits, averages in steps of 1/100 as pairs of characters. */
export interface StoredPlane { n: number; kind: string; lp: string; pd: string }
const two = (a: Float32Array) => Array.from(a, (v) => String(Math.min(99, Math.round(v * 100))).padStart(2, '0')).join('');
export const packPlane = (p: Plane): StoredPlane => ({ n: p.n, kind: Array.from(p.kind).join(''), lp: two(p.lp), pd: two(p.pd) });
export function unpackPlane(s: StoredPlane): Plane {
  const read = (t: string) => Float32Array.from({ length: s.n * s.n }, (_, k) => Number(t.slice(2 * k, 2 * k + 2)) / 100);
  return { n: s.n, kind: Uint8Array.from(s.kind, Number), lp: read(s.lp), pd: read(s.pd) };
}
