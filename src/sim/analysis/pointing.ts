// Pointing finer than the rays (Beer 1996, §6), on this site's evolved pointers (src/sim/agents/minimal/pointing.ts):
// what a ray reports for a given sensor bias and gain, each ray's output against the object's angle (binary steps or
// overlapping graded curves), the steady drive on the arm against its angle (the arm comes to rest where it is zero),
// and pointing error over object angles and distances. Checked in tests/pointing.test.ts.

import { MovingCircle, ProximityAgent } from '../agents/minimal/body';
import { decodePointer, OBJECT_DIAMETER, OBJECT_DISTANCE, OBJECT_MAX, pointEye, pointTrial, ARM_GAIN, ARM_MAX, POINT_N, type PointMode, type Pointer } from '../agents/minimal/pointing';
import presets from '../agents/minimal/pointingPresets.json';
import { CTRNN } from '../core/ctrnn';
import { InputGain } from '../agents/visual/body';

const sig = (x: number) => 1 / (1 + Math.exp(-x));

export type PointerKey = 'binary' | 'fixed' | 'found';

interface Preset { key: PointerKey; mode: PointMode; genome: number[]; fitness: number }

export function pointer(key: PointerKey): Pointer {
  const p = (presets as Preset[]).find((q) => q.key === key)!;
  return decodePointer(p.genome, p.mode);
}

/** A ray's sensory input for a hit at `length` from the body's edge (0 for a miss at full length). */
export function rayInput(length: number): number {
  return (InputGain * (pointEye.length - length)) / pointEye.length;
}

/** A ray sensor's steady output for a ray of this length, with bias θ and gain g. */
export function rayResponse(length: number, bias: number, gain: number): number {
  return sig(gain * (rayInput(length) + bias));
}

const probe = new ProximityAgent(new CTRNN(POINT_N), pointEye, 0);
probe.reset(0);

/** The five rays' lengths with the object at this angle and distance. */
export function rayLengths(objAngle: number, distance = OBJECT_DISTANCE): number[] {
  const o = new MovingCircle(distance * Math.sin(objAngle), distance * Math.cos(objAngle), 0, 0, OBJECT_DIAMETER);
  return probe.rayLengths([o]);
}

/** Where a ray that hits the object can end: from the front (straight on) to a graze, at arm's length. */
export const HIT_RANGE: [number, number] = [OBJECT_DISTANCE - OBJECT_DIAMETER / 2 - 15, Math.sqrt(OBJECT_DISTANCE ** 2 - (OBJECT_DIAMETER / 2) ** 2) - 15];

/** The five ray sensors' steady outputs for the object at this angle. */
export function rayOutputs(p: Pointer, objAngle: number, distance = OBJECT_DISTANCE): number[] {
  return rayLengths(objAngle, distance).map((len, i) => sig(p.circuit.gains[i] * (rayInput(len) + p.circuit.biases[i])));
}

/** Each ray's steady output against the object's angle: tuning[i][k] for ray i at angles[k]. */
export function tuning(p: Pointer, angles: number[]): number[][] {
  const out: number[][] = Array.from({ length: 5 }, () => []);
  for (const a of angles) rayOutputs(p, a).forEach((v, i) => out[i].push(v));
  return out;
}

/** The arm's angular velocity once the (feedforward) circuit has settled, for an object angle and an arm angle. */
export function armDrive(p: Pointer, objAngle: number, arm: number, distance = OBJECT_DISTANCE): number {
  const c = p.circuit, N = c.size, rays = rayOutputs(p, objAngle, distance);
  const inter = [5, 6, 7].map((j) => { let y = 0; for (let i = 0; i < 5; i++) y += c.weights[i * N + j] * rays[i]; return sig(c.gains[j] * (y + c.biases[j])); });
  const a1 = Math.max(0, arm / ARM_MAX), a2 = Math.max(0, -arm / ARM_MAX);
  const motor = (m: number, armIn: number) => { let y = armIn; for (let j = 0; j < 3; j++) y += c.weights[(5 + j) * N + m] * inter[j]; return sig(c.gains[m] * (y + c.biases[m])); };
  const m1 = motor(8, p.armWeights[0] * a1 + p.armWeights[1] * a2), m2 = motor(9, p.armWeights[0] * a2 + p.armWeights[1] * a1);
  return ARM_GAIN * (m1 - m2);
}

/** Angles where the drive crosses zero going down (the arm comes to rest there), within the arm's range. */
export function restAngles(p: Pointer, objAngle: number, n = 400): number[] {
  const out: number[] = [];
  let prev = armDrive(p, objAngle, -ARM_MAX), prevA = -ARM_MAX;
  for (let k = 1; k <= n; k++) {
    const a = -ARM_MAX + (2 * ARM_MAX * k) / n, d = armDrive(p, objAngle, a);
    if (prev > 0 && d <= 0) {
      let lo = prevA, hi = a;
      for (let j = 0; j < 50; j++) { const m = (lo + hi) / 2; if (armDrive(p, objAngle, m) > 0) lo = m; else hi = m; }
      out.push((lo + hi) / 2);
    }
    prev = d; prevA = a;
  }
  return out;
}

export function angleGrid(n: number, max = OBJECT_MAX): number[] {
  return Array.from({ length: n }, (_, i) => -max + (2 * max * i) / (n - 1));
}

/** Final arm angles over `n` object angles for each pointer. */
export function sweep(keys: PointerKey[], n = 101): { angles: number[]; finals: Record<string, number[]> } {
  const angles = angleGrid(n), finals: Record<string, number[]> = {};
  for (const k of keys) { const p = pointer(k); finals[k] = angles.map((a) => pointTrial(p, a).final); }
  return { angles, finals };
}

/** Mean pointing error in degrees over `n` object angles, for objects at each distance. */
export function distanceErrors(keys: PointerKey[], distances: number[], n = 31): Record<string, number[]> {
  const angles = angleGrid(n), out: Record<string, number[]> = {};
  for (const k of keys) {
    const p = pointer(k);
    out[k] = distances.map((d) => { let e = 0; for (const a of angles) e += Math.abs(a - pointTrial(p, a, false, d).final); return (e / n) * 180 / Math.PI; });
  }
  return out;
}

export const deg = (r: number) => (r * 180) / Math.PI;
