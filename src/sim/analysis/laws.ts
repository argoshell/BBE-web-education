// Phenomenal and mechanistic laws (Beer 2023, section 2; Zednik 2011), for the explorable of that name: Kepler's ellipses
// against Newton's inverse-square law, and the Haken-Kelso-Bunz (1985) law for the relative phase of two fingers against
// two coupled oscillators beneath it. Checked in tests/laws.test.ts.

import { RandomState } from '../core/random';

// ------------------------------------------------------------------ Kepler and Newton

export interface Orbit {
  /** Flat [x, y, x, y, ...] positions, every `dt`, from (1, 0) with velocity (0, v0), around a sun of GM = 1 at the origin. */
  pts: number[];
  /** Energy per unit mass, v^2 / 2 - 1 / r: negative for a bound orbit. */
  energy: number;
  eccentricity: number;
  bound: boolean;
  /** For a bound orbit: its period (Kepler's third law, T = 2 pi a^(3/2)). */
  period: number | null;
}

/** Newton's law of gravity, integrated by leapfrog until a bound orbit closes or an escaping one leaves radius 8. */
export function orbit(v0: number, dt = 0.002, tMax = 60): Orbit {
  const energy = v0 * v0 / 2 - 1, h = v0;
  const eccentricity = Math.sqrt(Math.max(0, 1 + 2 * energy * h * h));
  const bound = energy < 0;
  const period = bound ? 2 * Math.PI * Math.pow(-1 / (2 * energy), 1.5) : null;
  let x = 1, y = 0, vx = 0, vy = v0;
  const acc = (px: number, py: number): [number, number] => { const r3 = Math.pow(px * px + py * py, 1.5); return [-px / r3, -py / r3]; };
  let [ax, ay] = acc(x, y);
  const pts = [x, y];
  const end = Math.min(tMax, period ?? tMax);
  const every = Math.max(1, Math.round(0.02 / dt));
  for (let k = 1; k * dt <= end + 1e-9; k++) {
    vx += (dt / 2) * ax; vy += (dt / 2) * ay;
    x += dt * vx; y += dt * vy;
    [ax, ay] = acc(x, y);
    vx += (dt / 2) * ax; vy += (dt / 2) * ay;
    if (k % every === 0) pts.push(x, y);
    if (x * x + y * y > 64) { pts.push(x, y); break; }
  }
  return { pts, energy, eccentricity, bound, period };
}

// ------------------------------------------------------------------ the HKB phase law

/** dphi/dt = -a sin(phi) - 2 b sin(2 phi): relative phase phi of two rhythmic movements (Haken, Kelso & Bunz 1985). */
export const hkbRate = (phi: number, a: number, b: number) => -a * Math.sin(phi) - 2 * b * Math.sin(2 * phi);

/** Its potential, V(phi) = -a cos(phi) - b cos(2 phi), whose minima are the stable patterns. */
export const hkbPotential = (phi: number, a: number, b: number) => -a * Math.cos(phi) - b * Math.cos(2 * phi);

/** Anti-phase (phi = pi) is stable when V''(pi) = 4b - a > 0, that is when b / a > 1/4. */
export const antiPhaseStable = (a: number, b: number) => 4 * b - a > 0;

/** Relax phi under the phase law for time T (RK4 steps of dt), with phi kept in (-pi, pi]. */
export function relaxPhase(phi: number, a: number, b: number, T: number, dt = 0.01): number {
  for (let t = 0; t < T - 1e-12; t += dt) {
    const k1 = hkbRate(phi, a, b), k2 = hkbRate(phi + (dt / 2) * k1, a, b), k3 = hkbRate(phi + (dt / 2) * k2, a, b), k4 = hkbRate(phi + dt * k3, a, b);
    phi += (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
  }
  return wrap(phi);
}

export const wrap = (p: number) => { let q = ((p + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; if (q === -Math.PI) q = Math.PI; return q; };

// ------------------------------------------------------------------ two coupled oscillators

/**
 * Two oscillators of the hybrid van der Pol-Rayleigh form of Haken, Kelso & Bunz (1985, eq. 3.9), written out as
 * x'' + eps x' + w^2 x + gamma x^2 x' + delta x'^3 = coupling (their eps1 = gamma, eps2 = delta,
 * eps = -(eps1 + eps2 w0^2) r0^2); they derived and simulated with the Rayleigh part alone (gamma = 0). The coupling is
 * their time-derivative coupling, (x_i' - x_j') (alpha + beta (x_i - x_j)^2). Each oscillator alone settles to an
 * amplitude r with r^2 = -4 eps / (gamma + 3 delta w^2) (their eq. 3.10, with r twice their |A|), which shrinks as the
 * frequency w rises. Averaging the coupled pair, as they did, gives a phase law of the HKB form with
 * a = -alpha - beta r^2 / 2 and b = beta r^2 / 8 (their result, with their r half the swing), so anti-phase holds while
 * alpha + beta r^2 > 0 and gives way as the amplitude falls. Checked against simulation in tests/laws.test.ts.
 * alpha = -0.2 is theirs; with their beta = 0.2 and gamma = 0 the anti-phase swing blows up at tempos below about 1.17,
 * so this site uses gamma = 8 and beta = 0.6, which keep their averaged switch at sqrt(4/3). beta below
 * (gamma + 3 delta w^2) / 8 keeps anti-phase amplitudes bounded.
 */
export interface OscParams { eps: number; gamma: number; delta: number; alpha: number; beta: number; w1: number; w2: number }

export const OSC_DEFAULTS: OscParams = { eps: -1, gamma: 8, delta: 1, alpha: -0.2, beta: 0.6, w1: 1, w2: 1 };

export type OscState = [number, number, number, number];

function oscDeriv(p: OscParams, x1: number, v1: number, x2: number, v2: number, out: Float64Array) {
  const d = x1 - x2, c = (v1 - v2) * (p.alpha + p.beta * d * d);
  out[0] = v1;
  out[1] = -p.eps * v1 - p.w1 * p.w1 * x1 - p.gamma * x1 * x1 * v1 - p.delta * v1 * v1 * v1 + c;
  out[2] = v2;
  out[3] = -p.eps * v2 - p.w2 * p.w2 * x2 - p.gamma * x2 * x2 * v2 - p.delta * v2 * v2 * v2 - c;
}

const K1 = new Float64Array(4), K2 = new Float64Array(4), K3 = new Float64Array(4), K4 = new Float64Array(4);

/** One RK4 step of the coupled pair. */
export function oscStep(p: OscParams, s: OscState, dt: number): OscState {
  const h = dt / 2;
  oscDeriv(p, s[0], s[1], s[2], s[3], K1);
  oscDeriv(p, s[0] + h * K1[0], s[1] + h * K1[1], s[2] + h * K1[2], s[3] + h * K1[3], K2);
  oscDeriv(p, s[0] + h * K2[0], s[1] + h * K2[1], s[2] + h * K2[2], s[3] + h * K2[3], K3);
  oscDeriv(p, s[0] + dt * K3[0], s[1] + dt * K3[1], s[2] + dt * K3[2], s[3] + dt * K3[3], K4);
  const f = dt / 6;
  return [
    s[0] + f * (K1[0] + 2 * K2[0] + 2 * K3[0] + K4[0]), s[1] + f * (K1[1] + 2 * K2[1] + 2 * K3[1] + K4[1]),
    s[2] + f * (K1[2] + 2 * K2[2] + 2 * K3[2] + K4[2]), s[3] + f * (K1[3] + 2 * K2[3] + 2 * K3[3] + K4[3]),
  ];
}

/** The free amplitude of one oscillator at frequency w, from averaging. */
export const freeAmplitude = (p: OscParams, w: number) => Math.sqrt((-4 * p.eps) / (p.gamma + 3 * p.delta * w * w));

/** Each oscillator's phase angle, from its position and velocity scaled by its frequency. */
export const phaseOf = (x: number, v: number, w: number) => Math.atan2(-v / w, x);

/** Relative phase of oscillator 1 to oscillator 2, in (-pi, pi]. */
export const relativePhase = (p: OscParams, s: OscState) => wrap(phaseOf(s[0], s[1], p.w1) - phaseOf(s[2], s[3], p.w2));

/** A state with both at their free amplitude and the given relative phase. */
export function startState(p: OscParams, phi: number): OscState {
  const r1 = freeAmplitude(p, p.w1), r2 = freeAmplitude(p, p.w2);
  return [r1, 0, r2 * Math.cos(-phi), -r2 * p.w2 * Math.sin(-phi)];
}

/** Run for time T and report the mean relative phase over the last `tail` (as a circular mean) and its spread. */
export function settle(p: OscParams, phi0: number, T: number, dt = 0.01, tail = 20): { phi: number; spread: number; amplitude: number } {
  let s = startState(p, phi0), sx = 0, sy = 0, n = 0, amp = 0;
  for (let t = 0; t < T; t += dt) {
    s = oscStep(p, s, dt);
    if (t > T - tail) {
      const f = relativePhase(p, s);
      sx += Math.cos(f); sy += Math.sin(f); n++;
      amp = Math.max(amp, Math.abs(s[0]));
    }
  }
  const R = Math.hypot(sx, sy) / n;
  return { phi: Math.atan2(sy, sx), spread: 1 - R, amplitude: amp };
}

/** The phase law's coefficients that averaging gives for the coupled pair at a common frequency w (up to a common factor). */
export function averagedLaw(p: OscParams, w: number): { a: number; b: number; ratio: number } {
  const r2 = freeAmplitude(p, w) ** 2;
  const a = -p.alpha - (p.beta * r2) / 2, b = (p.beta * r2) / 8;
  return { a, b, ratio: b / a };
}

/** The frequency at which averaging predicts anti-phase to give way (alpha + beta r^2 = 0), or null if it never does. */
export function predictedSwitch(p: OscParams): number | null {
  const w2 = ((4 * p.eps * p.beta) / p.alpha - p.gamma) / (3 * p.delta);
  return w2 > 0 ? Math.sqrt(w2) : null;
}

export interface RampRun {
  t: Float64Array; x1: Float64Array; x2: Float64Array;
  /** Relative phase in degrees, from -90 to 270 so that neither in-phase (0) nor anti-phase (180) wraps round. */
  phase: Float64Array;
  /** The first oscillator's frequency at each sample. */
  w: Float64Array;
  /** When anti-phase gave way (the phase first came within 60 degrees of in-phase), and the frequency then; null if never. */
  switchAt: { t: number; w: number } | null;
  /** 1 minus the length of the mean phase vector over the last quarter: near 0 when the phase is steady, larger when it drifts. */
  spread: number;
}

export interface RampOptions {
  w0: number; w1: number; up: number; hold: number; down: boolean; detune: number;
  /** Strength of small random kicks to both velocities (the fluctuations of a real movement); 0 for none. */
  noise?: number; seed?: number; dt?: number; every?: number; phi0?: number;
}

/**
 * Start in anti-phase at frequency w0, raise it steadily to w1 over `up` time units, hold for `hold`, then (if `down`) lower it
 * back to w0 over another `up`. The second oscillator runs `detune` faster than the first throughout. Without noise an
 * unstable anti-phase pattern can linger for very long, since the ramp's slow start leaves it almost exactly in place.
 */
export function ramp(p: OscParams, o: RampOptions): RampRun {
  const dt = o.dt ?? 0.02, every = o.every ?? 5, noise = o.noise ?? 0;
  const rng = new RandomState(o.seed ?? 1);
  const total = o.up + o.hold + (o.down ? o.up : 0);
  const wAt = (t: number) => t < o.up ? o.w0 + (o.w1 - o.w0) * (t / o.up) : t < o.up + o.hold ? o.w1 : o.w1 - (o.w1 - o.w0) * ((t - o.up - o.hold) / o.up);
  const n = Math.floor(total / dt / every) + 1;
  const T = new Float64Array(n), X1 = new Float64Array(n), X2 = new Float64Array(n), PH = new Float64Array(n), W = new Float64Array(n);
  const q: OscParams = { ...p, w1: o.w0, w2: o.w0 + o.detune };
  let s = startState(q, o.phi0 ?? Math.PI - 0.05);
  let switchAt: RampRun['switchAt'] = null, k = 0, sx = 0, sy = 0, m = 0;
  const kick = noise * Math.sqrt(dt);
  for (let i = 0; k < n; i++) {
    const t = i * dt;
    q.w1 = wAt(t); q.w2 = q.w1 + o.detune;
    if (i % every === 0) {
      const f = relativePhase(q, s);
      T[k] = t; X1[k] = s[0]; X2[k] = s[2]; PH[k] = ((((f * 180) / Math.PI + 90) % 360) + 360) % 360 - 90; W[k] = q.w1;
      if (!switchAt && Math.abs(f) < Math.PI / 3) switchAt = { t, w: q.w1 };
      if (k >= (3 * n) / 4) { sx += Math.cos(f); sy += Math.sin(f); m++; }
      k++;
    }
    s = oscStep(q, s, dt);
    if (kick) { s[1] += kick * rng.gaussianRandom(0, 1); s[3] += kick * rng.gaussianRandom(0, 1); }
  }
  return { t: T, x1: X1, x2: X2, phase: PH, w: W, switchAt, spread: m ? 1 - Math.hypot(sx, sy) / m : 0 };
}

/** Relax the phase law at each ratio b/a in turn (a = 1), starting from phi0, and return where it ends at each. */
export function sweepPhase(phi0: number, ratios: number[], T = 40): number[] {
  let phi = phi0;
  return ratios.map((r) => (phi = relaxPhase(phi + 1e-3, 1, r, T)));
}
