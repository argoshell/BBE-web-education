// Dynamical analysis of an ultrastability circuit with the proxy to the essential variable held fixed
// (Izquierdo, Aguilera & Beer 2013, Figures 4-6 and 8-10): equilibria and limit cycle at any E, basins of
// attraction of the adapted portrait, which basins the exploratory cycle crosses, and the path through the
// constrained neurons' input space with its saddle-node and Hopf curves. Everything here is built on
// src/sim/analysis (Newton, continuation, shooting); nothing is re-derived.

import type { CTRNNParams } from '../../core/ctrnn';
import { bifurcationCurves, type Codim2Point } from '../../analysis/bifurcation2';
import {
  equilibriumPoints, findLimitCycle, Integrator, outputsOf, type EPType, type ParamFamily, type Stability,
} from '../../analysis/dynamics';
import type { Complex } from '../../analysis/linalg';
import type { PlaneSpec } from '../../analysis/phasePlane';
import {
  clampedCircuit, cornerDistance, envCount, regionOf, runTrial, defaultTrial,
  type SegmentResult, type TrialOptions, type UltrastableCircuit,
} from './model';

// ------------------------------------------------------------------ equilibria

export interface ClampedEquilibrium {
  y: number[];
  outputs: number[];
  eigenvalues: Complex[];
  stability: Stability;
  type: EPType;
  /** The environment (0-based) whose adapted region holds the constrained outputs, or -1. */
  region: number;
  /** Distance of the constrained outputs to each environment's corner. */
  distances: number[];
}

/** Starting states for Newton: y = W o + I on a grid of outputs (every equilibrium has that form). */
function gridStarts(c: CTRNNParams, I: ArrayLike<number>): Float64Array[] {
  const n = c.size, levels = n <= 2 ? [0.02, 0.2, 0.4, 0.6, 0.8, 0.98] : n === 3 ? [0.02, 0.25, 0.5, 0.75, 0.98] : n <= 5 ? [0.02, 0.5, 0.98] : [0.02, 0.98];
  const L = levels.length, out: Float64Array[] = [];
  for (let idx = 0; idx < L ** n; idx++) {
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) y[i] = I[i];
    let q = idx;
    for (let j = 0; j < n; j++) {
      const o = levels[q % L];
      q = Math.floor(q / L);
      for (let i = 0; i < n; i++) y[i] += c.weights[j * n + i] * o;
    }
    out.push(y);
  }
  return out;
}

/** Every equilibrium found with the proxy held at E, with its stability; stable ones first, by region. */
export function equilibriaAt(c: UltrastableCircuit, E: number): ClampedEquilibrium[] {
  const cl = clampedCircuit(c, E), C = c.constrained;
  return equilibriumPoints(cl.circuit, cl.inputs, gridStarts(cl.circuit, cl.inputs), 32)
    .map((e) => ({
      y: Array.from(e.y),
      outputs: Array.from(e.outputs),
      eigenvalues: e.eigenvalues,
      stability: e.stability,
      type: e.type,
      region: regionOf(e.outputs, C),
      distances: Array.from({ length: envCount(C) }, (_, k) => cornerDistance(e.outputs, k, C)),
    }))
    .sort((a, b) => Number(b.stability === 'stable') - Number(a.stability === 'stable') || (a.region < 0 ? 99 : a.region) - (b.region < 0 ? 99 : b.region));
}

export function stableEquilibria(c: UltrastableCircuit, E: number): ClampedEquilibrium[] {
  return equilibriaAt(c, E).filter((e) => e.stability === 'stable');
}

/** The proxy as a one-parameter family, for equilibriumBranches / cycleBranches over E in [0, 1]. */
export function proxyFamily(c: UltrastableCircuit): ParamFamily {
  return { circuit: (E) => clampedCircuit(c, E).circuit, inputs: (E) => clampedCircuit(c, E).inputs };
}

// ------------------------------------------------------------------ basins of attraction

/**
 * Which of `attractors` (stable equilibria at this E) the state y0 flows to with the proxy held at E: its index,
 * or -1 if the flow has not come within `tol` (largest output difference) of one after `maxTime`.
 */
export function attractorReached(c: UltrastableCircuit, E: number, y0: ArrayLike<number>, attractors: readonly { outputs: ArrayLike<number> }[],
  opts: { maxTime?: number; h?: number; tol?: number } = {}, integ?: Integrator): number {
  const cl = clampedCircuit(c, E), n = cl.circuit.size;
  const run = integ ?? new Integrator(cl.circuit, cl.inputs);
  const h = opts.h ?? 0.1, tol = opts.tol ?? 0.02, maxTime = opts.maxTime ?? 3000;
  const y = Float64Array.from(y0);
  const near = (): number => {
    for (let m = 0; m < attractors.length; m++) {
      let ok = true;
      for (let j = 0; j < n && ok; j++) {
        const o = 1 / (1 + Math.exp(-cl.circuit.gains[j] * (y[j] + cl.circuit.biases[j])));
        if (Math.abs(o - attractors[m].outputs[j]) > tol) ok = false;
      }
      if (ok) return m;
    }
    return -1;
  };
  // A small neighbourhood of a stable equilibrium lies in its basin, so arriving there settles the question
  for (let t = 0; t < maxTime; t += 5) {
    const m = near();
    if (m >= 0) return m;
    run.run(y, null, 5, h);
    if (!y.every(Number.isFinite)) return -1;
  }
  return near();
}

export interface BasinGrid {
  res: number;
  /** labels[row * res + col]: index into `attractors` for o1 = (col + 0.5) / res, o2 = (row + 0.5) / res; -1 = none. */
  labels: Int8Array;
  attractors: ClampedEquilibrium[];
}

/**
 * Basins of attraction in the output plane of the two constrained neurons with the proxy held at E (0 for the
 * adapted portrait of Figures 4 and 10). In larger circuits the other neurons start at the given outputs
 * (`others`, one per unconstrained neuron; 0.5 if omitted), which picks one slice of the higher-dimensional basins
 * of Figure 8. The layout matches the 'phase.basins' job.
 */
export function basinGrid(c: UltrastableCircuit, opts: { E?: number; res?: number; others?: number[]; maxTime?: number; h?: number } = {}): BasinGrid {
  if (c.constrained !== 2) throw new Error('basinGrid needs exactly two constrained neurons');
  const E = opts.E ?? 0, res = opts.res ?? 64, cl = clampedCircuit(c, E), n = cl.circuit.size;
  const attractors = stableEquilibria(c, E), labels = new Int8Array(res * res).fill(-1);
  const integ = new Integrator(cl.circuit, cl.inputs), y0 = new Float64Array(n);
  const toY = (o: number, i: number) => Math.log(o / (1 - o)) / cl.circuit.gains[i] - cl.circuit.biases[i];
  for (let i = 2; i < n; i++) y0[i] = toY(opts.others?.[i - 2] ?? 0.5, i);
  for (let row = 0; row < res; row++)
    for (let col = 0; col < res; col++) {
      y0[0] = toY((col + 0.5) / res, 0);
      y0[1] = toY((row + 0.5) / res, 1);
      labels[row * res + col] = attractorReached(c, E, y0, attractors, { maxTime: opts.maxTime, h: opts.h }, integ);
    }
  return { res, labels, attractors };
}

// ------------------------------------------------------------------ the exploratory limit cycle

export interface ClampedCycle {
  period: number;
  stable: boolean;
  multipliers: Complex[];
  /** States and outputs sampled around one period (the last sample repeats the first). */
  states: number[][];
  outputs: number[][];
  /** Environments (0-based) whose adapted regions the cycle passes through, in the order it meets them. */
  regions: number[];
  /** Closest approach of the cycle to each environment's corner. */
  closest: number[];
}

/** Collapse consecutive repeats, and a last entry equal to the first (the samples go once round a cycle). */
function runsOf(labels: number[]): number[] {
  const out: number[] = [];
  for (const v of labels) if (v >= 0 && out[out.length - 1] !== v) out.push(v);
  if (out.length > 1 && out[0] === out[out.length - 1]) out.pop();
  return out;
}

/**
 * The limit cycle with the proxy held at E, or null if the flow settles on an equilibrium from every start tried
 * (rest, and a nudge away from each unstable equilibrium). Found by simulation and refined by shooting
 * (findLimitCycle), so only attracting cycles are found.
 */
export function limitCycleAt(c: UltrastableCircuit, E: number, opts: { settle?: number; h?: number; maxPeriod?: number } = {}): ClampedCycle | null {
  const cl = clampedCircuit(c, E), n = cl.circuit.size, C = c.constrained;
  const starts: number[][] = [new Array(n).fill(0)];
  for (const e of equilibriaAt(c, E)) if (e.stability !== 'stable') starts.push(e.y.map((v, i) => v + 0.05 * (i + 1)));
  for (const y0 of starts) {
    const lc = findLimitCycle(cl.circuit, cl.inputs, y0, { settle: opts.settle ?? 1500, h: opts.h ?? 0.05, maxPeriod: opts.maxPeriod ?? 3000 });
    if (!lc) continue;
    const outputs = lc.trajectory.map((y) => Array.from(outputsOf(cl.circuit, y)));
    let amp = 0;
    for (const o of outputs) for (let i = 0; i < n; i++) amp = Math.max(amp, Math.abs(o[i] - outputs[0][i]));
    if (amp < 1e-3) continue;
    return {
      period: lc.period,
      stable: lc.stable,
      multipliers: lc.multipliers,
      states: lc.trajectory.map((y) => Array.from(y)),
      outputs,
      regions: runsOf(outputs.map((o) => regionOf(o, C))),
      closest: Array.from({ length: envCount(C) }, (_, k) => Math.min(...outputs.map((o) => cornerDistance(o, k, C)))),
    };
  }
  return null;
}

/**
 * The basins of the adapted portrait (proxy at 0) that the exploratory cycle (proxy at `E`, 1 by default) passes
 * through: each sampled state of the cycle is released with the proxy at 0 and followed to its attractor.
 * `labels` has one entry per cycle sample (index into `attractors`, -1 = none); `order` lists the basins in the
 * order the cycle crosses them, and `regions` the environments those attractors are adapted to (-1 = none).
 */
export function basinsCrossed(c: UltrastableCircuit, cycle: ClampedCycle | null = limitCycleAt(c, 1)): { attractors: ClampedEquilibrium[]; labels: number[]; order: number[]; regions: number[] } {
  const attractors = stableEquilibria(c, 0);
  if (!cycle) return { attractors, labels: [], order: [], regions: [] };
  const cl = clampedCircuit(c, 0), integ = new Integrator(cl.circuit, cl.inputs);
  const labels = cycle.states.map((y) => attractorReached(c, 0, y, attractors, {}, integ));
  const order = runsOf(labels);
  return { attractors, labels, order, regions: order.map((m) => attractors[m].region) };
}

// ------------------------------------------------------------------ parameter space (Figures 5 and 9)

/** The constrained neurons on their own: the other neurons' outputs then act as extra inputs (Figure 9's reading). */
export function constrainedSubcircuit(c: UltrastableCircuit, E = 0): CTRNNParams {
  const cl = clampedCircuit(c, E).circuit, n = cl.size, C = c.constrained;
  const weights: number[] = [];
  for (let from = 0; from < C; from++) for (let to = 0; to < C; to++) weights.push(cl.weights[from * n + to]);
  return { size: C, taus: cl.taus.slice(0, C), biases: cl.biases.slice(0, C), gains: cl.gains.slice(0, C), weights };
}

/**
 * The total input each constrained neuron receives from outside the constrained subcircuit: the proxy's
 * gw_i E (when it acts on the inputs) plus w_ki o_k from every unconstrained neuron k at output `others[k - C]`.
 */
export function constrainedInputs(c: UltrastableCircuit, E: number, others: ArrayLike<number> = []): number[] {
  const n = c.circuit.size, C = c.constrained;
  return Array.from({ length: C }, (_, i) => {
    let s = c.target === 'input' ? c.proxyWeights[i] * E : 0;
    for (let k = C; k < n; k++) s += c.circuit.weights[k * n + i] * (others[k - C] ?? 0);
    return s;
  });
}

export interface InputPlane {
  box: { l1: [number, number]; l2: [number, number] };
  /** Saddle-node ('fold') and Hopf curves of the two constrained neurons in their (I1, I2) plane. */
  curves: { kind: 'fold' | 'hopf'; points: [number, number][] }[];
  codim2: Codim2Point[];
  /** Where the circuit sits as the proxy goes from 0 to 1, for each setting of the unconstrained neurons' outputs. */
  paths: { others: number[]; points: [number, number][] }[];
}

/**
 * Figure 5 (and Figure 9 for circuits with unconstrained neurons): the (I1, I2) plane of the two constrained
 * neurons with their saddle-node and Hopf curves, and the straight path the proxy drives the circuit along,
 * (gw_1 E, gw_2 E) for E from 0 to 1. With unconstrained neurons there is one path per entry of `others` (their
 * outputs held fixed, e.g. [[0], [1]] for the third neuron off and on: Figure 9's two adapted configurations).
 * With the proxy on the gains the inputs do not move (each path is a point) and the curves are those of the
 * gains at `E`.
 */
export function inputPlane(c: UltrastableCircuit, opts: { box?: InputPlane['box']; others?: number[][]; samples?: number; E?: number; slices?: number } = {}): InputPlane {
  if (c.constrained !== 2) throw new Error('inputPlane needs exactly two constrained neurons');
  const others = opts.others ?? (c.circuit.size > 2 ? [new Array(c.circuit.size - 2).fill(0), new Array(c.circuit.size - 2).fill(1)] : [[]]);
  const samples = opts.samples ?? 20;
  const paths = others.map((o) => ({
    others: o,
    points: Array.from({ length: samples + 1 }, (_, k) => constrainedInputs(c, k / samples, o) as [number, number]),
  }));
  let box = opts.box;
  if (!box) {
    const xs = paths.flatMap((p) => p.points.map((q) => q[0])), ys = paths.flatMap((p) => p.points.map((q) => q[1]));
    const pad = (lo: number, hi: number): [number, number] => { const m = Math.max(1, 0.5 * (hi - lo)); return [lo - m, hi + m]; };
    box = { l1: pad(Math.min(...xs), Math.max(...xs)), l2: pad(Math.min(...ys), Math.max(...ys)) };
  }
  const sub = constrainedSubcircuit(c, opts.E ?? 0);
  const found = bifurcationCurves({ circuit: () => sub, inputs: (l1, l2) => [l1, l2] }, box, { slices: opts.slices ?? 7 });
  return {
    box,
    curves: found.curves.map((cv) => ({ kind: cv.kind, points: cv.points.filter((p) => cv.kind === 'fold' || p.type === 'hopf').map((p) => [p.l1, p.l2] as [number, number]) })).filter((cv) => cv.points.length > 1),
    codim2: found.codim2,
    paths,
  };
}

/** A two-neuron slice for PlaneSlice (nullclines, fixed points, saddle manifolds) with the proxy at E, in output space. */
export function planeSpecAt(c: UltrastableCircuit, E: number, others: number[] = []): PlaneSpec {
  const cl = clampedCircuit(c, E), n = cl.circuit.size;
  const outputs = Array.from({ length: n }, (_, i) => (i < 2 ? 0 : others[i - 2] ?? 0));
  return { circuit: cl.circuit, i: 0, j: 1, space: 'output', outputs, inputs: cl.inputs, xRange: [0, 1], yRange: [0, 1] };
}

// ------------------------------------------------------------------ re-adaptation

export interface Readaptation {
  /** Position in the sequence and the environment (0-based). */
  index: number;
  env: number;
  /** Time from the change until the agent is adapted for good (NaN if it is unadapted when the environment ends). */
  time: number;
  /** Time from the change until it is first adapted (NaN if never). */
  firstAdapted: number;
  /** How many times it became unadapted in this environment (1 = just the change). */
  unadaptedCount: number;
  score: number;
}

/** Replay a trial and return, per environment, the time to re-adapt. The first entry is the settling from rest. */
export function readaptationTimes(c: UltrastableCircuit, sequence: readonly number[], trial: TrialOptions = defaultTrial): Readaptation[] {
  return runTrial(c, sequence, trial).map((s: SegmentResult, index) => ({ index, env: s.env, time: s.readaptTime, firstAdapted: s.firstAdapted, unadaptedCount: s.unadaptedCount, score: s.score }));
}
