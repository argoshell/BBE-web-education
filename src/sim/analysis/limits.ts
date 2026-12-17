// What the method can't do yet: an empirical look at one scaling problem Beer (2006) analysed, how random CTRNNs of growing
// size fill up with saturated neurons, and how center-crossing circuits resist it. The sampling and the criteria for
// "active" and "oscillating" are this site's own. Checked in tests/limits.test.ts.

import { RandomState } from '../core/random';

const sig = (x: number) => 1 / (1 + Math.exp(-x));

export type Sampling = 'random' | 'center';

export interface CircuitSample {
  /** Every neuron's output stays within the sigmoid's working range somewhere on the final stretch. */
  allActive: boolean;
  /** Some neuron's output still changes over the final stretch. */
  oscillating: boolean;
  /** How many neurons are active. */
  active: number;
}

/**
 * Draw a circuit of n neurons with weights in [-wmax, wmax], biases in [-bmax, bmax] (or, for center-crossing circuits, each
 * bias set to minus half the sum of the neuron's incoming weights), time constants 1, and run it from random states for
 * time T. A neuron counts as active if its output leaves [0, lo] and [1 - lo, 1] at some time in the last `tail`.
 */
export function sampleCircuit(n: number, mode: Sampling, rs: RandomState, o: { wmax?: number; bmax?: number; T?: number; tail?: number; dt?: number; lo?: number } = {}): CircuitSample {
  const wmax = o.wmax ?? 16, bmax = o.bmax ?? 24, T = o.T ?? 120, tail = o.tail ?? 30, dt = o.dt ?? 0.1, lo = o.lo ?? 0.02;
  const w = new Float64Array(n * n), b = new Float64Array(n);
  for (let i = 0; i < n * n; i++) w[i] = rs.uniformRandom(-wmax, wmax);
  for (let i = 0; i < n; i++) b[i] = rs.uniformRandom(-bmax, bmax);
  if (mode === 'center') for (let j = 0; j < n; j++) { let s = 0; for (let i = 0; i < n; i++) s += w[i * n + j]; b[j] = -s / 2; }
  const y = new Float64Array(n), out = new Float64Array(n), mn = new Float64Array(n).fill(Infinity), mx = new Float64Array(n).fill(-Infinity);
  for (let i = 0; i < n; i++) y[i] = rs.uniformRandom(-bmax, bmax);
  const steps = Math.round(T / dt), from = Math.round((T - tail) / dt);
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < n; i++) out[i] = sig(y[i] + b[i]);
    for (let j = 0; j < n; j++) {
      let input = 0;
      for (let i = 0; i < n; i++) input += w[i * n + j] * out[i];
      y[j] += dt * (input - y[j]);
    }
    if (s >= from) for (let i = 0; i < n; i++) { const v = sig(y[i] + b[i]); if (v < mn[i]) mn[i] = v; if (v > mx[i]) mx[i] = v; }
  }
  let active = 0, osc = false;
  for (let i = 0; i < n; i++) {
    if (mx[i] > lo && mn[i] < 1 - lo) active++;
    if (mx[i] - mn[i] > 0.01) osc = true;
  }
  return { allActive: active === n, oscillating: osc, active };
}

export interface ScalingRow { n: number; allActive: number; oscillating: number; meanActiveShare: number }

/** For each size, the share of `samples` circuits that are all active and that oscillate, and the mean share of active neurons. */
export function scaling(sizes: number[], samples: number, mode: Sampling, seed = 1): ScalingRow[] {
  const rs = new RandomState(seed);
  return sizes.map((n) => {
    let all = 0, osc = 0, share = 0;
    for (let k = 0; k < samples; k++) {
      const c = sampleCircuit(n, mode, rs);
      if (c.allActive) all++;
      if (c.oscillating) osc++;
      share += c.active / n;
    }
    return { n, allActive: all / samples, oscillating: osc / samples, meanActiveShare: share / samples };
  });
}

export interface CircuitTrace extends CircuitSample { t: number[]; outputs: number[][] }

/** One circuit drawn as in `sampleCircuit` (from its own seed), with every neuron's output over the last `shown` time recorded for plotting. */
export function traceCircuit(n: number, mode: Sampling, seed: number, shown = 40): CircuitTrace {
  const rs = new RandomState(seed), wmax = 16, bmax = 24, T = 120, tail = 30, dt = 0.1, lo = 0.02;
  const w = new Float64Array(n * n), b = new Float64Array(n);
  for (let i = 0; i < n * n; i++) w[i] = rs.uniformRandom(-wmax, wmax);
  for (let i = 0; i < n; i++) b[i] = rs.uniformRandom(-bmax, bmax);
  if (mode === 'center') for (let j = 0; j < n; j++) { let s = 0; for (let i = 0; i < n; i++) s += w[i * n + j]; b[j] = -s / 2; }
  const y = new Float64Array(n), out = new Float64Array(n);
  for (let i = 0; i < n; i++) y[i] = rs.uniformRandom(-bmax, bmax);
  const t: number[] = [], outputs: number[][] = Array.from({ length: n }, () => []);
  const mn = new Array(n).fill(Infinity), mx = new Array(n).fill(-Infinity);
  const steps = Math.round(T / dt), from = Math.round((T - tail) / dt);
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < n; i++) out[i] = sig(y[i] + b[i]);
    if (s * dt >= T - shown - 1e-9 && s % 2 === 0) { t.push(s * dt); for (let i = 0; i < n; i++) outputs[i].push(out[i]); }
    for (let j = 0; j < n; j++) {
      let input = 0;
      for (let i = 0; i < n; i++) input += w[i * n + j] * out[i];
      y[j] += dt * (input - y[j]);
    }
    if (s >= from) for (let i = 0; i < n; i++) { const v = sig(y[i] + b[i]); if (v < mn[i]) mn[i] = v; if (v > mx[i]) mx[i] = v; }
  }
  let active = 0, osc = false;
  for (let i = 0; i < n; i++) { if (mx[i] > lo && mn[i] < 1 - lo) active++; if (mx[i] - mn[i] > 0.01) osc = true; }
  return { t, outputs, allActive: active === n, oscillating: osc, active };
}
