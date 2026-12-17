// What the body contributes (Chiel & Beer 1997), for the explorable of that name: a muscle as a low-pass filter of its motor
// neuron's output, the site's evolved walkers in legs with other swing ranges (matching between circuit and body), and a
// joint held by two spring-like muscles whose equilibrium returns the limb after a push with no change in the command.
// The models are this site's own illustrations. Checked in tests/body.test.ts.

import { RandomState } from '../core/random';
import { defaultRun, evaluateWalker, type WalkerParams } from '../agents/legged/walker';

// ------------------------------------------------------------------ the muscle as a filter

export interface MuscleRun {
  t: Float64Array; drive: Float64Array; force: Float64Array;
  /** The slow swing: mean force over the last quarter of the final burst minus that over the last quarter of the pause after it. */
  rhythm: number;
  /** The fast ripple: peak-to-peak force over the final burst's last pulse interval, as a share of the burst's mean force. */
  ripple: number;
}

/**
 * A motor neuron fires in bursts: on for half of each `period` seconds, and while on, a brief pulse every 1 / `rate`
 * seconds. The muscle's activation follows the drive with time constant `tau` (seconds): tau a' = drive - a, and the force
 * is the activation. Pulses are scaled so that their average over a burst is 1.
 */
export function muscle(tau: number, o: { period?: number; rate?: number; width?: number; T?: number; dt?: number } = {}): MuscleRun {
  const period = o.period ?? 1, rate = o.rate ?? 25, width = o.width ?? 0.008, T = o.T ?? 4, dt = o.dt ?? 0.0005;
  const n = Math.round(T / dt), every = 4, m = Math.floor((n - 1) / every) + 1;
  const t = new Float64Array(m), drive = new Float64Array(m), force = new Float64Array(m);
  const height = 1 / (width * rate);
  // The final cycle starts at T - period: a burst, then a pause
  const c0 = T - period, burstEnd = c0 + period / 2;
  let a = 0, k = 0, onSum = 0, onN = 0, offSum = 0, offN = 0, rMax = -Infinity, rMin = Infinity;
  for (let i = 0; i < n; i++) {
    const ti = i * dt, ph = ti % period, on = ph < period / 2;
    const u = on && (ph % (1 / rate)) < width ? height : 0;
    a += (dt / tau) * (u - a);
    if (ti >= burstEnd - period / 8 && ti < burstEnd) { onSum += a; onN++; }
    if (ti >= T - period / 8) { offSum += a; offN++; }
    if (ti >= burstEnd - 1 / rate && ti < burstEnd) { rMax = Math.max(rMax, a); rMin = Math.min(rMin, a); }
    if (i % every === 0 && k < m) { t[k] = ti; drive[k] = u; force[k] = a; k++; }
  }
  const onMean = onSum / onN;
  return { t, drive, force, rhythm: onMean - offSum / offN, ripple: (rMax - rMin) / onMean };
}

// ------------------------------------------------------------------ matching: walkers in legs with other swing ranges

/** Each walker's average speed over the standard run in a leg whose swing range is +-r, for each r. */
export function rangeCurves(walkers: WalkerParams[], ranges: number[]): number[][] {
  return walkers.map((p) => ranges.map((r) => evaluateWalker({ ...p, body: { ...p.body, forwardAngleLimit: r, backwardAngleLimit: -r } }, defaultRun, new RandomState(defaultRun.seed))));
}

// ------------------------------------------------------------------ an equilibrium point at a joint

/** Two muscles pull a limb toward their own ends of its range (degrees) with a stiffness proportional to their activation. */
export const FLEXOR_END = -60, EXTENSOR_END = 60;

/** The angle at which the two pulls balance, and the joint's stiffness there. */
export function equilibrium(flex: number, ext: number): { angle: number; stiffness: number } {
  const k = flex + ext;
  return { angle: k > 0 ? (flex * FLEXOR_END + ext * EXTENSOR_END) / k : 0, stiffness: k };
}

export interface JointRun { t: Float64Array; angle: Float64Array; eq: number; maxDeflection: number }

/**
 * The limb starts at rest at the equilibrium, and at time 0.5 s a push (an impulse) knocks it. Its motion follows
 * I angle'' = -b angle' - K (angle - eq), with the muscle commands unchanged throughout.
 */
export function joint(flex: number, ext: number, push = 120, o: { I?: number; b?: number; gain?: number; T?: number; dt?: number } = {}): JointRun {
  const I = o.I ?? 1, b = o.b ?? 4, gain = o.gain ?? 40, T = o.T ?? 4, dt = o.dt ?? 0.002;
  const { angle: eq, stiffness } = equilibrium(flex, ext), K = gain * stiffness;
  const n = Math.round(T / dt) + 1, every = 5, m = Math.floor((n - 1) / every) + 1;
  const t = new Float64Array(m), angle = new Float64Array(m);
  let x = eq, v = 0, k = 0, maxDev = 0;
  for (let i = 0; i < n; i++) {
    const ti = i * dt;
    if (Math.abs(ti - 0.5) < dt / 2) v += push / I;
    // Semi-implicit Euler
    v += (dt * (-b * v - K * (x - eq))) / I;
    x += dt * v;
    if (ti >= 0.5) maxDev = Math.max(maxDev, Math.abs(x - eq));
    if (i % every === 0 && k < m) { t[k] = ti; angle[k] = x; k++; }
  }
  return { t, angle, eq, maxDeflection: maxDev };
}
