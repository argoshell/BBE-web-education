// Neuromodulation of the one-legged walker, after Yoder & Izquierdo (2018), "Behavioral stability in the face of
// neuromodulation in brain-body-environment systems" (ALIFE 2018). An extrinsic signal M(t) multiplies every
// connection weight (including self-connections) and the leg-angle sensor input, but not the biases; M = 1 is the
// unmodulated walker. The paper's signal is one slow sine period per evaluation: M(t) = 1 + A sin(2π t / D), with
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

export const modulationAt = (mod: Modulation, t: number, duration = NM_DURATION) =>
  mod.kind === 'constant' ? mod.m : 1 + mod.amplitude * Math.sin((2 * Math.PI * t) / duration);

export interface NmRun {
  /** Average forward velocity over the run (the paper's fitness is proportional to distance). */
  speed: number;
  /** Sampled every `every` steps: time, M, body x, foot state, neuron outputs. */
  t: number[]; m: number[]; x: number[]; foot: number[]; outputs: number[][];
}

/** Simulate a walker for `duration` time units under modulation. */
export function runModulated(p: WalkerParams, mod: Modulation, opts: { duration?: number; every?: number; sensorCut?: boolean } = {}): NmRun {
  const duration = opts.duration ?? NM_DURATION, every = opts.every ?? 0;
  const cut = opts.sensorCut ?? !!p.sensorCut;
  const a = makeAgent({ ...p, sensorCut: cut });
  a.reset(0, 0, false, new RandomState(1));
  const ns = a.nervousSystem, w0 = Float64Array.from(ns.weights);
  const out: NmRun = { speed: 0, t: [], m: [], x: [], foot: [], outputs: Array.from({ length: ns.size }, () => []) };
  let k = 0;
  for (let t = 0; t < duration; t += NM_DT, k++) {
    const m = modulationAt(mod, t, duration);
    for (let i = 0; i < w0.length; i++) ns.weights[i] = w0[i] * m;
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

export const nmSpeed = (p: WalkerParams, mod: Modulation, sensorCut?: boolean) => runModulated(p, mod, { sensorCut }).speed;

/** Speed at constant levels of modulation (the paper's Fig. 6). */
export function constantCurve(p: WalkerParams, ms: number[], sensorCut?: boolean): number[] {
  return ms.map((m) => nmSpeed(p, { kind: 'constant', m }, sensorCut));
}

/**
 * Robustness to neuromodulation (the paper's definition): the fraction of 50 sinusoidal modulations with amplitude
 * A spread over [0.01, 0.5] under which the walker still covers more than 90% of its best (unmodulated) distance.
 */
export function robustness(p: WalkerParams, sensorCut?: boolean, count = 50): number {
  const best = nmSpeed(p, { kind: 'constant', m: 1 }, sensorCut);
  if (!(best > 0)) return 0;
  let ok = 0;
  for (let k = 0; k < count; k++) {
    const A = 0.01 + (0.49 * k) / (count - 1);
    if (nmSpeed(p, { kind: 'sine', amplitude: A }, sensorCut) > 0.9 * best) ok++;
  }
  return ok / count;
}

/** Levels of constant modulation used for the speed curves. */
export const NM_LEVELS = Array.from({ length: 41 }, (_, k) => 0.5 + k * 0.025);

/**
 * The switch in a 2-neuron CPG (neuron 1 drives neuron 2, which excites itself): under modulation M, neuron 2 is
 * bistable for inputs between its two folds, and the input neuron 1 can give it ranges from 0 to M·w12. The rhythm
 * needs neuron 1 to push neuron 2 past its upper fold (switch on) and, once neuron 1 lets go, the lower fold to sit
 * above 0 (switch off again).
 */
export function switchWindow(c: CTRNNParams, m: number): { off: number; on: number; drive: number } | null {
  const f = foldInputs({ w: m * c.weights[3], theta: c.biases[1] });
  return f ? { off: f[0], on: f[1], drive: m * c.weights[1] } : null;
}

export type NmKind = 'cpg' | 'rpg' | 'mpg';
export interface NmWalker { kind: NmKind; withMod: boolean; seed: number; speed: number; robustness: number; params: WalkerParams }

/** 3-neuron walkers evolved for 2200 time units, 12 seeds per group, with (A = 0.5) or without modulation; only those that walk (speed > 0.3). */
type RawWalker = Omit<NmWalker, 'params'> & { params: Omit<WalkerParams, 'body'> };
export const NM_WALKERS: NmWalker[] = (walkersJson as unknown as { walkers: RawWalker[] }).walkers
  .map((w) => ({ kind: w.kind, withMod: w.withMod, seed: w.seed, speed: w.speed, robustness: w.robustness, params: { ...w.params, body: defaultBody } }))
  .sort((a, b) => a.kind.localeCompare(b.kind) || Number(a.withMod) - Number(b.withMod) || a.seed - b.seed);
