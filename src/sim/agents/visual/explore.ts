// Analyses for the "Active categorical perception" explorable, on the ported visual agent (VisualAgent.cpp): the steady-state
// horizontal velocity field (Beer 2003, Plate 1), switching object identity mid-fall (Beer 2003, Fig. 8), and
// catch probability against object size, and the two-way switch that decides a trial (the site's own analysis).

import { CTRNN, type CTRNNParams } from '../../core/ctrnn';
import { RandomState } from '../../core/random';
import { BodySize, EnvWidth, InputGain, MaxRayLength, NumRays, VelGain, VisualAgent, VisualAngle, VisualObject, makeRays, resetRays, type ObjectShape } from './body';
import evolvedPresets from './evolvedPresets.json';
import { runTrial, trialScore } from './index';

/** The evolved categorizer used on the page (seed 3: scans circles, avoids lines). */
export const categorizer: CTRNNParams = (evolvedPresets as { circuit: CTRNNParams }[])[1].circuit;

export const START_Y = 275;
export const FALL_SPEED = 3;
/** Caught when the object lands within this horizontal distance of the agent's center. */
export const CATCH_DISTANCE = BodySize / 2;

/** Ray inputs for an object at (ox, oy) relative to an agent at the origin. */
export function rayInputs(shape: ObjectShape, ox: number, oy: number, size = 30): number[] {
  const rays = makeRays(NumRays);
  resetRays(rays, 0, 0);
  const obj = new VisualObject(shape, ox, oy, 0, size);
  return rays.map((r) => { obj.rayIntersection(r); return (InputGain * (MaxRayLength - r.length)) / MaxRayLength; });
}

/** Ray end points for drawing (lengths after hitting the object). */
export function rayEnds(shape: ObjectShape, ox: number, oy: number, size = 30): [number, number][] {
  const rays = makeRays(NumRays);
  resetRays(rays, 0, 0);
  const obj = new VisualObject(shape, ox, oy, 0, size);
  // Ray i points at angle theta_i from vertical, fanned evenly over the visual angle (as resetRays does)
  return rays.map((r, i) => {
    obj.rayIntersection(r);
    const theta = -VisualAngle / 2 + (i * VisualAngle) / (NumRays - 1);
    return [r.startX + r.length * Math.sin(theta), r.startY + r.length * Math.cos(theta)];
  });
}

/**
 * Steady-state horizontal velocity with the object frozen at (ox, oy) relative to the agent: the circuit
 * receives constant input, so it settles to an equilibrium. Settled from two different starting states; if
 * they end at different velocities, the circuit has more than one stable state there (multistable = true).
 */
export function steadyVelocity(c: CTRNNParams, shape: ObjectShape, ox: number, oy: number): { vx: number; multistable: boolean } {
  const inputs = rayInputs(shape, ox, oy);
  const settle = (init: number) => {
    const ns = CTRNN.fromParams(c);
    for (let i = 0; i < ns.size; i++) ns.setNeuronState(i, init * (i % 2 === 0 ? 1 : -1));
    for (let i = 0; i < NumRays; i++) ns.externalInputs[i] = inputs[i];
    for (let k = 0; k < 600; k++) ns.eulerStep(0.1);
    return VelGain * (ns.outputs[12] - ns.outputs[13]);
  };
  const a = settle(0), b = settle(4);
  return { vx: a, multistable: Math.abs(a - b) > 0.1 };
}

export interface VelocityField { xs: number[]; ys: number[]; vx: number[]; multi: boolean[]; /** False where no ray touches the object. */ visible: boolean[] }

/** The steady-state velocity field over object positions (x relative to the agent, height y). */
export function velocityField(c: CTRNNParams, shape: ObjectShape, nx = 48, ny = 40, xr = 70): VelocityField {
  const xs = Array.from({ length: nx }, (_, k) => -xr + (2 * xr * (k + 0.5)) / nx);
  const ys = Array.from({ length: ny }, (_, k) => BodySize / 2 + ((START_Y - BodySize / 2) * (k + 0.5)) / ny);
  const vx: number[] = [], multi: boolean[] = [], visible: boolean[] = [];
  for (const y of ys) for (const x of xs) {
    const seen = rayInputs(shape, x, y).some((v) => v > 0);
    visible.push(seen);
    // Out of view the input is nothing at all, the same for every such position; skip the settling there
    if (!seen) { vx.push(0); multi.push(false); continue; }
    const s = steadyVelocity(c, shape, x, y); vx.push(s.vx); multi.push(s.multistable);
  }
  return { xs, ys, vx, multi, visible };
}

/** The object's position relative to the agent over a normal trial (for drawing on the field). */
export function trialPath(c: CTRNNParams, shape: ObjectShape, offset: number): [number, number][] {
  const out: [number, number][] = [];
  runTrial(CTRNN.fromParams(c), { shape, offset, vy: -FALL_SPEED, size: 30 }, 0.1, (a, o) => out.push([o.cx - a.cx, o.cy]));
  return out;
}

/** Final horizontal distance when the object starts as `start` and switches to the other shape at time ts. */
export function switchTrial(c: CTRNNParams, start: ObjectShape, offset: number, ts: number): number {
  const a = new VisualAgent(CTRNN.fromParams(c));
  const o = new VisualObject(start, offset, START_Y, -FALL_SPEED, 30);
  a.reset(new RandomState(1), 0, 0, false);
  for (let t = 0; o.cy > BodySize / 2; t += 0.1) {
    if (t >= ts) o.shape = start === 'circle' ? 'line' : 'circle';
    a.step(0.1, o);
    o.step(0.1);
  }
  return a.cx - o.cx;
}

/** Caught (true) or avoided, over initial offsets x switch times (Beer 2003, Fig. 8B). */
export function switchGrid(c: CTRNNParams, start: ObjectShape, offsets: number[], times: number[]): boolean[][] {
  return offsets.map((off) => times.map((ts) => Math.abs(switchTrial(c, start, off, ts)) < CATCH_DISTANCE));
}

/** Fraction of trials (offsets -40..40) in which an object of each size is caught. */
export function catchCurve(c: CTRNNParams, shape: ObjectShape, sizes: number[]): number[] {
  return sizes.map((size) => {
    let caught = 0, n = 0;
    for (let off = -40; off <= 40; off += 2) { if (Math.abs(runTrial(CTRNN.fromParams(c), { shape, offset: off, vy: -FALL_SPEED, size }, 0.1)) < CATCH_DISTANCE) caught++; n++; }
    return caught / n;
  });
}

/** Performance (mean score over offsets -50..50) with the interneurons' time constants scaled. */
export function inertiaPerformance(c: CTRNNParams, tauScale: number): number {
  const scaled = { ...c, taus: c.taus.map((t, i) => (i >= 7 && i <= 11 ? t * tauScale : t)) };
  let total = 0, n = 0;
  for (const shape of ['circle', 'line'] as const)
    for (let off = -50; off <= 50; off += 5) {
      total += trialScore(shape, runTrial(CTRNN.fromParams(scaled), { shape, offset: off, vy: -FALL_SPEED, size: 30 }, 0.1), 45); n++;
    }
  return total / n;
}

// ------------------------------------------------------------------ the two-way switch (the site's own analysis)
//
// With nothing in view this circuit has two resting states: drifting left and drifting right. An object in view pulls the
// agent toward itself, and a trial is decided by whether that pull tips the circuit from one drift to the other before the
// object passes out of view. Checked in tests/categorizer.test.ts.

/** Changes made to the agent to test the explanation. */
export interface Tweak {
  /** The rays' readings are multiplied by this. */
  gain?: number;
  /** The interneurons' time constants are multiplied by this. */
  tauScale?: number;
}

const tweakedCircuit = (c: CTRNNParams, k: Tweak): CTRNNParams =>
  (k.tauScale ?? 1) === 1 ? c : { ...c, taus: c.taus.map((t, i) => (i >= 7 && i <= 11 ? t * k.tauScale! : t)) };

/** True when some ray touches the object. */
export function inView(inputs: ArrayLike<number>): boolean {
  for (let i = 0; i < NumRays; i++) if (inputs[i] > 0) return true;
  return false;
}

/** The velocity the agent ends at from these neuron states, with the rays' readings held as given (null: nothing in view). */
export function settledVelocity(c: CTRNNParams, states: ArrayLike<number>, inputs: ArrayLike<number> | null, steps = 600): number {
  const ns = CTRNN.fromParams(c);
  for (let i = 0; i < ns.size; i++) ns.setNeuronState(i, states[i]);
  for (let i = 0; i < NumRays; i++) ns.externalInputs[i] = inputs ? inputs[i] : 0;
  for (let k = 0; k < steps; k++) ns.eulerStep(0.1);
  return VelGain * (ns.outputs[12] - ns.outputs[13]);
}

/** The resting velocities the circuit reaches from random states with nothing in view (rounded to hundredths, sorted). */
export function restingDrifts(c: CTRNNParams, tries = 60, seed = 1): number[] {
  const rs = new RandomState(seed), found = new Set<number>();
  for (let k = 0; k < tries; k++) {
    const y = Array.from({ length: c.size }, () => rs.uniformRandom(-12, 12));
    const a = settledVelocity(c, y, null, 3000), b = settledVelocity(c, y, null, 3200);
    // A circuit still moving after this long is not at rest: NaN marks it
    found.add(Math.abs(a - b) > 1e-6 ? NaN : Math.round(a * 100) / 100);
  }
  return [...found].sort((p, q) => p - q);
}

/** VisualAgent.step with the rays' readings multiplied by `gain`. */
function stepSeeing(a: VisualAgent, o: VisualObject, gain: number, dt: number): void {
  if (gain === 1) { a.step(dt, o); return; }
  a.resetRays();
  const ns = a.nervousSystem;
  for (let i = 0; i < NumRays; i++) {
    o.rayIntersection(a.rays[i]);
    ns.externalInputs[i] = (gain * InputGain * (MaxRayLength - a.rays[i].length)) / MaxRayLength;
  }
  ns.eulerStep(dt);
  a.vx = VelGain * (ns.outputs[12] - ns.outputs[13]);
  a.cx = Math.max(-EnvWidth / 2, Math.min(EnvWidth / 2, a.cx + dt * a.vx));
}

export interface CommitSample {
  t: number;
  /** The object's height, and its position relative to the agent. */
  y: number;
  x: number;
  seen: boolean;
  /** The agent's velocity; what it would settle to with the object held where it is; and with the object gone. */
  v: number;
  heading: number;
  drift: number;
}

export interface CommitRun {
  samples: CommitSample[];
  caught: boolean;
  /** When the object first passes out of view after being seen: is the agent set to drift back toward it? null: it never leaves view. */
  backAtFirstExit: boolean | null;
  /** The object's height when it was first seen (NaN: never). */
  firstSeen: number;
}

/** A normal trial, with what the circuit is heading for sampled every `every` steps (0: no samples). */
export function commitTrial(c0: CTRNNParams, shape: ObjectShape, offset: number, tweak: Tweak = {}, every = 5): CommitRun {
  const c = tweakedCircuit(c0, tweak), gain = tweak.gain ?? 1;
  const a = new VisualAgent(CTRNN.fromParams(c)), o = new VisualObject(shape, offset, START_Y, -FALL_SPEED, 30);
  a.reset(new RandomState(1), 0, 0, false);
  const ns = a.nervousSystem, samples: CommitSample[] = [];
  let was = false, back: boolean | null = null, firstSeen = NaN;
  for (let k = 0; o.cy > BodySize / 2; k++) {
    const y = o.cy;
    stepSeeing(a, o, gain, 0.1);
    o.step(0.1);
    const seen = inView(ns.externalInputs), x = o.cx - a.cx;
    if (seen && Number.isNaN(firstSeen)) firstSeen = y;
    if (was && !seen && back === null) back = Math.sign(settledVelocity(c, ns.states, null)) === Math.sign(x);
    was = seen;
    if (every && k % every === 0) {
      const drift = settledVelocity(c, ns.states, null);
      samples.push({ t: (k + 1) * 0.1, y: o.cy, x, seen, v: a.vx, heading: seen ? settledVelocity(c, ns.states, ns.externalInputs) : drift, drift });
    }
  }
  return { samples, caught: Math.abs(a.cx - o.cx) < CATCH_DISTANCE, backAtFirstExit: back, firstSeen };
}

export const OUTCOME_OFFSETS = Array.from({ length: 51 }, (_, k) => -50 + 2 * k);

/** Caught or not for each starting position, for both shapes. */
export function outcomes(c: CTRNNParams, tweak: Tweak = {}): { circle: boolean[]; line: boolean[] } {
  const run = (shape: ObjectShape) => OUTCOME_OFFSETS.map((off) => commitTrial(c, shape, off, tweak, 0).caught);
  return { circle: run('circle'), line: run('line') };
}

/** Of the positions where both objects are in view, the share where the two fields point opposite ways (both faster than 0.2). */
export function fieldDisagreement(a: VelocityField, b: VelocityField): number {
  let n = 0, opposite = 0;
  for (let k = 0; k < a.vx.length; k++) {
    if (!a.visible[k] || !b.visible[k]) continue;
    n++;
    if (a.vx[k] * b.vx[k] < 0 && Math.min(Math.abs(a.vx[k]), Math.abs(b.vx[k])) > 0.2) opposite++;
  }
  return opposite / n;
}
