// Perceptual crossing with a partner that lives faster or slower: a port of Gabriel Severino's Evolving_Interaction
// (github.com/GJSeverino/Evolving_Interaction, BSD-3-Clause, copyright Gabriel Severino; after Eduardo Izquierdo's
// PerceptualCrossing): PerceptualCrosser.cpp, and FitnessFunction1 and TimescaleAnalysis of main.cpp. It is the model of
// Severino, Winkler & Barwich (2025), "The effect of timescale dependence on dyadic interactions" (CogSci 47), and of
// Severino, Winkler, Beer & Barwich (2026), "Social contingency in embodied neural networks relies on co-constructed
// dynamical mechanisms" (Phil. Trans. R. Soc. B 381: 20250098). Checked against the original C++ in tests/timescale.test.ts.
// The original's license and copyright notice are in LICENSE-Evolving_Interaction.txt beside this file.
//
// Two copies of one three-neuron CTRNN face opposite ways on a ring of length 600. Each has one graded touch sensor, which
// reads the nearest of the other agent, the other agent's shadow (48 further round the ring) and a fixed object.
// (The site's other perceptual crossing agents, src/sim/agents/pce, are ports of a different model.)
// Uses detExp so every JavaScript engine gives the same trajectories (see src/sim/core/detmath.ts).

import { detExp } from '../../core/detmath';
import { mapSearchParameter } from '../../core/tsearch';

export const TS_N = 3;
export const TS_RING = 600;
export const TS_HALF = TS_RING / 2;
/** Both shadows are this far round the ring the same way, so the two agents never touch each other's shadow at once. */
export const TS_SHADOW = 48;
/** The fixed object each agent can feel. */
export const TS_OBJECTS: readonly [number, number] = [450, 150];
/** Greatest speed. */
export const TS_SPEED = 2;
export const TS_DT = 0.01;
export const TS_T = 800;
/** The score counts the distance after this time. */
export const TS_TRANSIENT = 400;
/** Distances below this count as this, so touching is as close as counts. */
export const TS_CLOSE = 2;

export interface TsCircuit {
  taus: Float64Array;
  biases: Float64Array;
  /** w[from * 3 + to]. */
  w: Float64Array;
  /** Sensor -> neuron i. */
  sensorW: Float64Array;
}

/** 3 time constants, 3 biases, 9 weights, 3 sensor weights. */
export const TS_GENES = 18;

/** GenPhenMapping. Genes in [-1, 1]. */
export function decodeTs(g: ArrayLike<number>): TsCircuit {
  let k = 0;
  const take = (n: number, lo: number, hi: number) => Float64Array.from({ length: n }, () => mapSearchParameter(g[k++], lo, hi));
  return { taus: take(3, 1, 10), biases: take(3, -8, 8), w: take(9, -8, 8), sensorW: take(3, -8, 8) };
}

const sigma = (x: number) => 1 / (1 + detExp(-x));
export const tsDist = (a: number, b: number) => { const d = Math.abs(a - b); return d > TS_HALF ? TS_RING - d : d; };
const wrap = (x: number) => { if (x >= TS_RING) x -= TS_RING; return x < 0 ? TS_RING + x : x; };
/** The sensor's reading for something at distance d. */
export const tsSensor = (d: number) => 1 / (1 + detExp(8 * (d - 1)));

/** What is nearest: 1 the partner, 2 its shadow, 3 the fixed object. */
export type TsThing = 1 | 2 | 3;

/** How many times faster one agent lives: its neurons, and how far it moves for the same motor commands. */
export interface TsRates { brain: number; body: number }
export const TS_SAME: TsRates = { brain: 1, body: 1 };

export interface TsOptions {
  noShadow?: boolean;
  noObject?: boolean;
  /** The second agent's rates; the first always lives at the rate it evolved at. */
  partner?: TsRates;
}

export class TsWorld {
  circuits: [TsCircuit, TsCircuit];
  pos: [number, number];
  /** Where each agent was before its last step. */
  past: [number, number];
  /** States and outputs: [agent * 3 + neuron]. */
  y = new Float64Array(6);
  o = new Float64Array(6);
  /** What each sensor read at the last step, and what was nearest. */
  s: [number, number] = [0, 0];
  nearest: [TsThing, TsThing] = [1, 1];
  t = 0;
  opts: TsOptions;
  constructor(c: TsCircuit | [TsCircuit, TsCircuit], pos: readonly [number, number], opts: TsOptions = {}) {
    this.circuits = Array.isArray(c) ? c : [c, c];
    this.pos = [pos[0], pos[1]]; this.past = [pos[0], pos[1]]; this.opts = opts;
    for (let i = 0; i < 6; i++) this.o[i] = sigma(this.y[i] + this.circuits[i < 3 ? 0 : 1].biases[i % 3]);
  }
  shadow(a: 0 | 1): number { return wrap(this.pos[a] + TS_SHADOW); }
  /** PerceptualCrosser::Sense for both agents. */
  sense(): void {
    for (let a = 0; a < 2; a++) {
      const q = (1 - a) as 0 | 1, x = this.pos[a];
      let d = tsDist(x, this.pos[q]), n: TsThing = 1;
      if (!this.opts.noShadow) { const e = tsDist(x, this.shadow(q)); if (e < d) { d = e; n = 2; } }
      if (!this.opts.noObject) { const e = tsDist(x, TS_OBJECTS[a]); if (e < d) { d = e; n = 3; } }
      this.s[a] = tsSensor(d); this.nearest[a] = n;
    }
  }
  /** Both agents sense, then each takes an Euler step (PerceptualCrosser::Step): dt, times its rates for the second. */
  step(dt: number): void {
    this.sense();
    const { y, o } = this, input = [0, 0, 0];
    for (let a = 0; a < 2; a++) {
      const { taus, biases, w, sensorW } = this.circuits[a], r = a === 1 ? this.opts.partner ?? TS_SAME : TS_SAME, k = 3 * a, h = dt * r.brain;
      for (let i = 0; i < 3; i++) {
        let s = this.s[a] * sensorW[i];
        for (let j = 0; j < 3; j++) s += w[3 * j + i] * o[k + j];
        input[i] = s;
      }
      for (let i = 0; i < 3; i++) y[k + i] += h * (1 / taus[i]) * (input[i] - y[k + i]);
      for (let i = 0; i < 3; i++) o[k + i] = sigma(y[k + i] + biases[i]);
      this.past[a] = this.pos[a];
      this.pos[a] = wrap(this.pos[a] + dt * r.body * (a === 0 ? 1 : -1) * TS_SPEED * (o[k + 1] - o[k]));
    }
    this.t += dt;
  }
}

export interface TsTouches { partner: number; shadow: number; object: number }

export interface TsRun {
  /** 1 − (mean distance − 2)/298 over the scored part, distances under 2 counting as 2. */
  score: number;
  /** Time each agent's sensor read over a half because of the partner, its shadow or the fixed object (scored part). */
  touches: [TsTouches, TsTouches];
  /** Times the two passed each other in the scored part. */
  crossings: number;
}

export function runTs(c: TsCircuit | [TsCircuit, TsCircuit], pos: readonly [number, number], opts: TsOptions & { dt?: number; T?: number; from?: number } = {}): TsRun {
  const dt = opts.dt ?? TS_DT, T = opts.T ?? TS_T, from = opts.from ?? TS_TRANSIENT;
  const w = new TsWorld(c, pos, opts), touch = [new Float64Array(4), new Float64Array(4)];
  let sum = 0, n = 0, crossings = 0;
  for (let t = 0; t < T; t += dt) {
    w.step(dt);
    if (!(t > from)) continue;
    const d = tsDist(w.pos[1], w.pos[0]);
    sum += d < TS_CLOSE ? TS_CLOSE : d; n++;
    if ((w.past[0] < w.past[1] && w.pos[0] >= w.pos[1]) || (w.past[0] > w.past[1] && w.pos[0] <= w.pos[1])) crossings++;
    if (w.s[0] > 0.5) touch[0][w.nearest[0]] += dt;
    if (w.s[1] > 0.5) touch[1][w.nearest[1]] += dt;
  }
  const of = (q: Float64Array): TsTouches => ({ partner: q[1], shadow: q[2], object: q[3] });
  return { score: 1 - (sum / n - TS_CLOSE) / (TS_HALF - TS_CLOSE), touches: [of(touch[0]), of(touch[1])], crossings };
}

/** The 78 pairs of starting places of FitnessFunction1. */
export const TS_STARTS: readonly [number, number][] = Array.from({ length: 12 }, (_, i) => Array.from({ length: 12 - i }, (_, j): [number, number] => [50 * i, 50 * j])).flat();
/** Shadows only, objects only, both. */
export const TS_CONDITIONS: readonly TsOptions[] = [{ noObject: true }, { noShadow: true }, {}];

/** FitnessFunction1: the mean score over 78 starts in three conditions. */
export function tsFitness(c: TsCircuit, dt = TS_DT): number {
  let s = 0;
  for (const o of TS_CONDITIONS) for (const p of TS_STARTS) s += runTs(c, p, { ...o, dt }).score;
  return s / (TS_STARTS.length * TS_CONDITIONS.length);
}

/**
 * One point of TimescaleAnalysis: the second agent's integration step is `rate` times the first's 0.01, from starts 300 and
 * 400 with nothing else on the ring; the score is over the last 100 of 1600 time units. (The authors then plot scores
 * below 0.95 as 0.)
 */
export const timescaleRun = (c: TsCircuit, rate: number): TsRun => runTs(c, [300, 400], { noShadow: true, noObject: true, partner: { brain: rate, body: rate }, T: 1600, from: 1500 });
