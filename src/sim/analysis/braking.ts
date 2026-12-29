// Braking by time to contact (Lee 1976), for the explorable of that name: the optical angle of an object ahead, tau (the
// angle over its rate of growth, which equals the time to contact at the current speed whatever the object's size), and its
// rate of change tau-dot, whose value -1/2 separates braking that stops in time from braking that does not. Units are metres
// and seconds. Checked in tests/braking.test.ts.

/** The angle an object of width w subtends at distance z. */
export const opticalAngle = (w: number, z: number) => 2 * Math.atan(w / (2 * z));

/** The width of its image on a flat screen (a camera's, or a picture's) one unit from the eye: w / z. */
export const imageSize = (w: number, z: number) => w / z;

/** The image's rate of growth when closing at speed v: w v / z^2. */
export const imageRate = (w: number, z: number, v: number) => (w * v) / (z * z);

/** Tau from the image alone, its size over its rate of growth: exactly z / v, whatever the object's width. */
export const imageTau = (w: number, z: number, v: number) => imageSize(w, z) / imageRate(w, z, v);

/** The same from the visual angle instead, which matches z / v only while the object looks small. */
export const angleTau = (w: number, z: number, v: number) => opticalAngle(w, z) / ((w * v) / (z * z + (w * w) / 4));

/** Tau-dot for a car at distance z, speed v, decelerating at d: tau = z / v, so its rate is -1 + z d / v^2 (Lee 1976, eq. 14). */
export const tauDot = (z: number, v: number, d: number) => -1 + (z * d) / (v * v);

/** The constant deceleration that stops exactly at the object, v^2 / (2 z); holding it keeps tau-dot at -1/2 throughout. */
export const idealDecel = (z: number, v: number) => (v * v) / (2 * z);

/** Below this speed (m/s) the car counts as at rest. */
export const REST = 0.05;

export interface Drive {
  t: number[]; z: number[]; v: number[]; d: number[]; tauDot: number[];
  /** How it ended: at rest short of the object (with the gap), or hitting it (with the speed at contact). */
  end: { crashed: false; gap: number } | { crashed: true; speed: number };
  /** True if the brakes reached their limit at some point. */
  saturated: boolean;
  /** True if time ran out with the car still moving: `end.gap` is then the gap at that moment, not where it stopped. */
  timedOut: boolean;
}

/** Drive toward the object with the deceleration given by `decel(t, z, v, d)`, limited to [0, dMax], until at rest or contact. */
export function drive(z0: number, v0: number, decel: (t: number, z: number, v: number, prev: number) => number, dMax = Infinity, dt = 0.005, tMax = 30): Drive {
  const out: Drive = { t: [], z: [], v: [], d: [], tauDot: [], end: { crashed: false, gap: z0 }, saturated: false, timedOut: false };
  let z = z0, v = v0, d = 0, t = 0;
  for (let i = 0; t < tMax; i++, t += dt) {
    d = decel(t, z, v, d);
    if (d >= dMax) { d = dMax; out.saturated = true; }
    if (d < 0) d = 0;
    if (i % 4 === 0) { out.t.push(t); out.z.push(z); out.v.push(v); out.d.push(d); out.tauDot.push(tauDot(z, v, d)); }
    const v1 = v - d * dt;
    if (v1 <= REST) {
      // Practically at rest (holding tau-dot above -1/2 ends in an ever slower creep)
      if (v1 > 0) { out.end = { crashed: false, gap: Math.max(0, z - ((v + v1) / 2) * dt) }; z = out.end.gap; break; }
      // Comes to rest within this step
      z -= (v * v) / (2 * d);
      if (z <= 0) { const speed = Math.sqrt(Math.max(0, -2 * d * z)); out.end = speed > REST ? { crashed: true, speed } : { crashed: false, gap: 0 }; break; }
      out.end = { crashed: false, gap: z }; break;
    }
    const z1 = z - ((v + v1) / 2) * dt;
    if (z1 <= 0) {
      // Reaches the object within this step: solve z - v s + d s^2 / 2 = 0 for the time s
      const s = d > 0 ? (v - Math.sqrt(Math.max(0, v * v - 2 * d * z))) / d : z / v;
      const speed = v - d * s;
      out.end = speed > REST ? { crashed: true, speed } : { crashed: false, gap: 0 }; break;
    }
    z = z1; v = v1;
  }
  // Left the loop without stopping or reaching the object: still moving when time ran out
  if (t >= tMax) { out.timedOut = true; out.end = { crashed: false, gap: Math.max(0, z) }; }
  out.t.push(t); out.z.push(Math.max(0, z)); out.v.push(out.end.crashed ? out.end.speed : out.timedOut ? v : 0); out.d.push(d); out.tauDot.push(NaN);
  return out;
}

/** Brake at a constant deceleration from the start. */
export const constantBraking = (z0: number, v0: number, d: number) => drive(z0, v0, () => d);

/**
 * Hold tau-dot at k from the start: each moment, brake at the deceleration that gives tau-dot = k, (k + 1) v^2 / z, within the
 * brakes' limit. Without a limit every k between -1 and 0 reaches the object just as the speed reaches zero; for k above -1/2
 * the deceleration needed falls to zero on the way, and below -1/2 it grows without bound, so a real limit means a crash.
 * Lee (1976, appendix eqs. 20-23) solves this motion in closed form (his figure 4 plots k from -1/2 upward); he assumes the
 * braking reaches its starting value at once, as here.
 */
export const holdTauDot = (z0: number, v0: number, k: number, dMax: number) =>
  drive(z0, v0, (_t, z, v) => ((k + 1) * v * v) / Math.max(z, 1e-9), dMax);

/**
 * A driver who sees only the image of an object of width w: tau from the image's size and rate, tau-dot from how tau changes
 * over the last step, and the brake pushed harder in proportion to how far tau-dot is below the target.
 */
export function opticalDriver(z0: number, v0: number, w: number, gain: number, target: number, dMax: number): Drive {
  let lastTau = NaN, lastT = 0;
  return drive(z0, v0, (t, z, v, d) => {
    const tau = imageTau(w, z, v);
    const td = Number.isFinite(lastTau) && t > lastT ? (tau - lastTau) / (t - lastT) : -1;
    const step = t - lastT;
    lastTau = tau; lastT = t;
    return d + gain * (target - td) * step;
  }, dMax);
}

/** The five starting conditions the controller figure tries at once: speed, distance and object width. */
export const STARTS: { v0: number; z0: number; w: number }[] = [
  { v0: 12, z0: 30, w: 1 }, { v0: 16, z0: 70, w: 4 }, { v0: 20, z0: 50, w: 2 }, { v0: 25, z0: 90, w: 2.5 }, { v0: 30, z0: 100, w: 1.5 },
];
