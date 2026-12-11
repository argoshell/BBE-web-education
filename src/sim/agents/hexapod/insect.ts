// Genome, evaluation and recording for the six-legged insect (body.ts). The genome is Beer's 50 parameters: the leg
// circuit's 5 time constants, 5 biases and 25 weights, 5 sensor weights, 5 cross-body and 5 intersegmental weights.

import { RandomState } from '../../core/random';
import { mapSearchParameter, inverseMapSearchParameter } from '../../core/tsearch';
import type { WalkerParams } from '../legged/walker';
import { hillSlope } from './terrain';
import { defaultInsectBody, Insect, LEG_NEURONS, NUM_LEGS, type InsectBody, type InsectController } from './body';

export const INSECT_GENOME_SIZE = 50;
const TAU: [number, number] = [0.5, 10], W: [number, number] = [-16, 16];

export function decodeInsect(g: ArrayLike<number>): InsectController {
  let k = 0;
  const next = (r: [number, number]) => mapSearchParameter(g[k++], r[0], r[1]);
  const m = LEG_NEURONS;
  const taus = Array.from({ length: m }, () => next(TAU));
  const biases = Array.from({ length: m }, () => next(W));
  const weights = Array.from({ length: m * m }, () => next(W));
  const sensorWeights = Array.from({ length: m }, () => next(W));
  const cross = Array.from({ length: m }, () => next(W));
  const inter = Array.from({ length: m }, () => next(W));
  return { leg: { size: m, taus, biases, gains: new Array(m).fill(1), weights }, sensorWeights, cross, inter };
}

export function encodeInsect(c: InsectController): Float64Array {
  const out: number[] = [];
  const put = (x: number, r: [number, number]) => out.push(inverseMapSearchParameter(x, r[0], r[1]));
  c.leg.taus.forEach((x) => put(x, TAU));
  c.leg.biases.forEach((x) => put(x, W));
  c.leg.weights.forEach((x) => put(x, W));
  c.sensorWeights.forEach((x) => put(x, W));
  c.cross.forEach((x) => put(x, W));
  c.inter.forEach((x) => put(x, W));
  return Float64Array.from(out);
}

export interface InsectRun {
  duration: number;
  dt: number;
  /** Seed of the random starting state (leg angles, neuron states). */
  seed: number;
  body?: InsectBody;
  /** Ground slope in radians, uphill positive (an extension: Beer's insect walked on flat ground). */
  slope?: number;
  /** Rolling hills with slopes up to this many degrees (overrides `slope`; see terrain.ts). */
  hills?: number;
  sensorCut?: boolean;
}

export const defaultInsectRun: InsectRun = { duration: 220, dt: 0.1, seed: 1 };

export function makeInsect(c: InsectController, run: InsectRun): Insect {
  const a = new Insect(c, run.body ?? defaultInsectBody);
  a.slope = run.slope ?? 0;
  if (run.sensorCut) a.sensorScale = 0;
  a.reset(new RandomState(run.seed));
  return a;
}

/** Average forward velocity over the run, and the fraction of steps without support. */
export function evaluateInsect(c: InsectController, run: InsectRun = defaultInsectRun): { speed: number; fallen: number } {
  const a = makeInsect(c, run);
  let steps = 0;
  for (let t = 0; t < run.duration; t += run.dt) { if (run.hills) a.slope = hillSlope(a.cx, run.hills); a.step(run.dt); steps++; }
  return { speed: a.cx / run.duration, fallen: a.falls / steps };
}

/** Foot states of the six legs over a run (for gait diagrams), sampled every `every` steps. */
export function insectGait(c: InsectController, run: InsectRun = defaultInsectRun, every = 2): { t: number[]; feet: number[][]; speed: number } {
  const a = makeInsect(c, run);
  const t: number[] = [], feet: number[][] = Array.from({ length: NUM_LEGS }, () => []);
  let k = 0, time = 0;
  for (; time < run.duration; time += run.dt, k++) {
    if (run.hills) a.slope = hillSlope(a.cx, run.hills);
    a.step(run.dt);
    if (k % every === 0) { t.push(time); for (let l = 0; l < NUM_LEGS; l++) feet[l].push(a.legs[l].footState); }
  }
  return { t, feet, speed: a.cx / run.duration };
}

/** Six copies of a one-legged walker's circuit (any controller but 'perfect'), with the given coupling. */
export function insectFromWalker(p: WalkerParams, cross?: number[], inter?: number[]): InsectController {
  const n = p.circuit.size, zero = () => new Array<number>(n).fill(0);
  const mapping = p.controller === 'one' ? 'one' : p.controller === 'two' ? 'two' : 'step';
  const sensorWeights = p.controller === 'one' ? [5, ...zero().slice(1)] : p.controller === 'sensor' ? p.sensorWeights.slice(0, n) : zero();
  return { leg: p.circuit, mapping, sensorWeights, cross: cross ?? zero(), inter: inter ?? zero() };
}
