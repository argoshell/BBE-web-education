// Analyses for the "Catch or avoid" explorable, on the ported visual agent (VisualAgent.cpp): the steady-state
// horizontal velocity field (Beer 2003, Plate 1), switching object identity mid-fall (Beer 2003, Fig. 8), and
// catch probability against object size.

import { CTRNN, type CTRNNParams } from '../../core/ctrnn';
import { RandomState } from '../../core/random';
import { BodySize, InputGain, MaxRayLength, NumRays, VelGain, VisualAgent, VisualAngle, VisualObject, makeRays, resetRays, type ObjectShape } from './body';
import evolvedPresets from './evolvedPresets.json';
import { runTrial } from './index';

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
      const d = Math.min(Math.abs(runTrial(CTRNN.fromParams(scaled), { shape, offset: off, vy: -FALL_SPEED, size: 30 }, 0.1)), 45) / 45;
      total += shape === 'circle' ? 1 - d : d; n++;
    }
  return total / n;
}
