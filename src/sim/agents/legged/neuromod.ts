// Neuromodulation of the one-legged walker, after Yoder & Izquierdo (2018), "Behavioral stability in the face of
// neuromodulation in brain-body-environment systems" (ALIFE 2018). An extrinsic signal M(t) enters as in the paper's
// equation (1): tau_i y_i' = -y_i + sum_j w_ji sigma(M y_j + theta_j) + M sw_i S. M scales every neuron's state before
// its bias is added (so the signal it sends, including along its self-connection) and the leg-angle sensor input;
// biases are not modulated. M = 1 is the unmodulated walker. The paper's signal is one slow sine period per evaluation: M(t) = 1 + A sin(2π t / D), with
// D = 2200 time units (about 50 steps of a perfect walker).

import { RandomState } from '../../core/random';
import { makeAgent, type WalkerParams } from './walker';
import { defaultBody } from './body';
import type { CTRNNParams } from '../../core/ctrnn';
import { foldInputs } from '../../analysis/neuron1d';
import walkersJson from './neuromodWalkers.json';

export const NM_DURATION = 2200;
export const NM_DT = 0.1;

export type Modulation = { kind: 'constant'; m: number } | { kind: 'sine'; amplitude: number };

/**
 * Where M acts. 'state' (the paper's equation (1), the default and what the page uses): input_i = sum_j w_ji
 * sigma(M y_j + theta_j), computed exactly with gain M g and bias theta / M: sigma(M g (y + theta / M)) =
 * sigma(g (M y + theta)). 'weights' (an alternative reading of the paper's text): every weight, self-connections
 * included, is multiplied by M: input_i = sum_j M w_ji sigma(y_j + theta_j). Both multiply the sensor signal by M and
 * leave biases alone. Without a sensor the two are the same system (z = M y); with one, 'state' amounts to scaling
 * the sensor by M^2 in z.
 */
export type ModForm = 'weights' | 'state';

/** The unmodulated parameters of a circuit, to modulate from. */
export interface NmBase { w0: Float64Array; g0: Float64Array; b0: Float64Array }
export const nmBase = (ns: { weights: Float64Array; gains: Float64Array; biases: Float64Array }): NmBase =>
  ({ w0: Float64Array.from(ns.weights), g0: Float64Array.from(ns.gains), b0: Float64Array.from(ns.biases) });

/** Set a circuit to modulation level m (from its unmodulated parameters). The sensor is scaled separately. */
export function applyModulation(ns: { size: number; weights: Float64Array; gains: Float64Array; biases: Float64Array }, base: NmBase, m: number, form: ModForm = 'state') {
  if (form === 'weights') for (let i = 0; i < base.w0.length; i++) ns.weights[i] = base.w0[i] * m;
  else for (let i = 0; i < ns.size; i++) { ns.gains[i] = base.g0[i] * m; ns.biases[i] = base.b0[i] / m; }
}

export const modulationAt = (mod: Modulation, t: number, duration = NM_DURATION) =>
  mod.kind === 'constant' ? mod.m : 1 + mod.amplitude * Math.sin((2 * Math.PI * t) / duration);

export interface NmRun {
  /** Average forward velocity over the run (the paper's fitness is proportional to distance). */
  speed: number;
  /** Sampled every `every` steps: time, M, body x, foot state, neuron outputs. */
  t: number[]; m: number[]; x: number[]; foot: number[]; outputs: number[][];
}

/** Simulate a walker for `duration` time units under modulation. */
export interface NmOptions {
  duration?: number; every?: number; sensorCut?: boolean;
  form?: ModForm;
  /** When given, the neuron outputs start at random in [0, 1] (as in the paper) instead of from the fixed state. */
  start?: RandomState;
}

export function runModulated(p: WalkerParams, mod: Modulation, opts: NmOptions = {}): NmRun {
  const duration = opts.duration ?? NM_DURATION, every = opts.every ?? 0, form = opts.form ?? 'state';
  const cut = opts.sensorCut ?? !!p.sensorCut;
  const a = makeAgent({ ...p, sensorCut: cut });
  a.reset(0, 0, false, new RandomState(1));
  const ns = a.nervousSystem, base = nmBase(ns);
  if (opts.start) ns.randomizeCircuitOutput(0, 1, opts.start);
  const out: NmRun = { speed: 0, t: [], m: [], x: [], foot: [], outputs: Array.from({ length: ns.size }, () => []) };
  let k = 0;
  for (let t = 0; t < duration; t += NM_DT, k++) {
    const m = modulationAt(mod, t, duration);
    applyModulation(ns, base, m, form);
    // The sensor input is modulated too (sensorScale multiplies the leg-angle signal)
    a.sensorScale = cut ? 0 : m;
    a.step(p.controller, NM_DT);
    if (every && k % every === 0) {
      out.t.push(t); out.m.push(m); out.x.push(a.cx); out.foot.push(a.leg.footState);
      for (let i = 0; i < ns.size; i++) out.outputs[i].push(ns.outputs[i]);
    }
  }
  out.speed = a.cx / duration;
  return out;
}

export const nmSpeed = (p: WalkerParams, mod: Modulation, sensorCut?: boolean, form?: ModForm) => runModulated(p, mod, { sensorCut, form }).speed;

/** Speed at constant levels of modulation (the paper's Fig. 6). */
export function constantCurve(p: WalkerParams, ms: number[], sensorCut?: boolean, form?: ModForm): number[] {
  return ms.map((m) => nmSpeed(p, { kind: 'constant', m }, sensorCut, form));
}

/**
 * Robustness to neuromodulation (the paper's definition): the fraction of 50 sinusoidal modulations with amplitude
 * A spread over [0.01, 0.5] under which the walker still covers more than 90% of its best (unmodulated) distance.
 */
export function robustness(p: WalkerParams, sensorCut?: boolean, count = 50, form?: ModForm): number {
  const best = nmSpeed(p, { kind: 'constant', m: 1 }, sensorCut, form);
  if (!(best > 0)) return 0;
  let ok = 0;
  for (let k = 0; k < count; k++) {
    const A = 0.01 + (0.49 * k) / (count - 1);
    if (nmSpeed(p, { kind: 'sine', amplitude: A }, sensorCut, form) > 0.9 * best) ok++;
  }
  return ok / count;
}

/** Levels of constant modulation used for the speed curves. */
export const NM_LEVELS = Array.from({ length: 41 }, (_, k) => 0.5 + k * 0.025);

/**
 * The switch in a 2-neuron CPG under equation (1): neuron 2 rests where y = w22 sigma(M y + theta2) + I, and the input
 * I = w12 sigma(M y1 + theta1) neuron 1 gives it ranges from 0 to w12 whatever M is. Neuron 2 is bistable for inputs
 * between two folds, which move with M. The rhythm needs neuron 1 to push neuron 2 past the upper fold (switch on),
 * and, once neuron 1 lets go, the lower fold to sit above 0 (switch off). In z = M y the folds are those of a neuron
 * with self-weight M w22 at input M I, so they are those inputs divided by M.
 */
export function switchWindow(c: CTRNNParams, m: number): { off: number; on: number; drive: number } | null {
  const f = foldInputs({ w: m * c.weights[3], theta: c.biases[1] });
  return f ? { off: f[0] / m, on: f[1] / m, drive: c.weights[1] } : null;
}

export type NmKind = 'cpg' | 'rpg' | 'mpg';
export interface NmWalker { kind: NmKind; withMod: boolean; seed: number; speed: number; robustness: number; params: WalkerParams }

/** 3-neuron walkers evolved for 2200 time units, 12 seeds per group, with (A = 0.5) or without modulation; only those that walk (speed > 0.3). */
type RawWalker = Omit<NmWalker, 'params'> & { params: Omit<WalkerParams, 'body'> };
export const NM_WALKERS: NmWalker[] = (walkersJson as unknown as { walkers: RawWalker[] }).walkers
  .map((w) => ({ kind: w.kind, withMod: w.withMod, seed: w.seed, speed: w.speed, robustness: w.robustness, params: { ...w.params, body: defaultBody } }))
  .sort((a, b) => a.kind.localeCompare(b.kind) || Number(a.withMod) - Number(b.withMod) || a.seed - b.seed);

/**
 * The "brittle walker" of Yoder & Izquierdo (2018): the best three-neuron CPG of Chiel, Beer & Gallagher (1999),
 * from their Table 1. Neurons: FT (foot), BS (backward swing), FS (forward swing); weights row-major by source.
 */
export const CHIEL_CPG3: WalkerParams = {
  controller: 'cpg', sensorWeights: [0, 0, 0], body: defaultBody,
  circuit: {
    size: 3, taus: [2.926110, 7.277699, 2.304232], biases: [-7.014952, -9.573342, 12.322079], gains: [1, 1, 1],
    //         FT→FT      FT→BS      FT→FS       BS→FT      BS→BS      BS→FS       FS→FT      FS→BS      FS→FS
    weights: [6.167427, -3.208949, -12.919737, 13.606401, 15.546387, -12.697064, -3.227799, 11.594109, 1.562798],
  },
};

/** Number of times the foot was put down in a run recorded with every = 1. */
export const footfalls = (r: NmRun) => { let n = 0; for (let k = 1; k < r.foot.length; k++) if (r.foot[k] === 1 && r.foot[k - 1] !== 1) n++; return n; };
