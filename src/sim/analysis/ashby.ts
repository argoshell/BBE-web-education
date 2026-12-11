// Systems and data for the walkthrough of W. Ross Ashby's Design for a Brain (2nd edition, 1960), chapters 1-3.
// "S. 2/15" is Ashby's own numbering: chapter 2, section 15. Tables are transcribed from the book; the equations of
// motion are ours wherever the book gives none (it gives none in these chapters), and say so.

/** The rate of change of every variable at a state: what Ashby's primary operation (S. 2/8) observes, per unit time. */
export type Flow = (s: ArrayLike<number>, out: Float64Array) => void;

/** One fourth-order Runge-Kutta step of `dt`, in place. `work` holds 5 scratch vectors of the state's length. */
export function rk4Step(flow: Flow, s: Float64Array, dt: number, work: Float64Array[]): void {
  const n = s.length, [k1, k2, k3, k4, tmp] = work;
  flow(s, k1);
  for (let i = 0; i < n; i++) tmp[i] = s[i] + 0.5 * dt * k1[i];
  flow(tmp, k2);
  for (let i = 0; i < n; i++) tmp[i] = s[i] + 0.5 * dt * k2[i];
  flow(tmp, k3);
  for (let i = 0; i < n; i++) tmp[i] = s[i] + dt * k3[i];
  flow(tmp, k4);
  for (let i = 0; i < n; i++) s[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
}

export const rk4Work = (n: number) => Array.from({ length: 5 }, () => new Float64Array(n));

/**
 * A line of behaviour (S. 2/11): the states passed through from `s0`, one every `dt`, `steps` of them after the first.
 * `sub` integration steps are taken per recorded state.
 */
export function lineOfBehaviour(flow: Flow, s0: ArrayLike<number>, dt: number, steps: number, sub = 4): number[][] {
  const s = Float64Array.from(s0), work = rk4Work(s.length), out: number[][] = [Array.from(s)];
  for (let k = 0; k < steps; k++) {
    for (let j = 0; j < sub; j++) rk4Step(flow, s, dt / sub, work);
    out.push(Array.from(s));
  }
  return out;
}

// ---------------------------------------------------------------- chapter 2

/** Table 2/13/1: a line of behaviour of two variables at times 0, 1, 2, 3, plotted as Figure 2/13/1. */
export const TABLE_2_13_1 = { x: [5, 6, 7, 5], y: [10, 9, 7, 4] };

/** Table 2/15/1: two lines of behaviour, 0.1 s apart, of a system that is not state-determined. */
export const TABLE_2_15_1 = [
  { x: [0, 0.2, 0.4, 0.6], y: [2.0, 2.1, 2.3, 2.6] },
  { x: [-0.2, -0.1, 0, 0.1], y: [2.4, 2.2, 2.0, 1.8] },
];

/** The simple pendulum of Figure 2/15/1: 40 cm long, g = 981 cm/s². */
export const PENDULUM = { length: 40, g: 981 };

/**
 * Its field's flow: x is the angle from the vertical (radians), y the angular velocity (radians/s). Ashby gives the
 * field, not the equation; this is the textbook one for a point mass on a light rod, with optional friction.
 */
export function pendulumFlow(friction = 0, p = PENDULUM): Flow {
  const k = p.g / p.length;
  return (s, out) => { out[0] = s[1]; out[1] = -k * Math.sin(s[0]) - friction * s[1]; };
}

/** Period of small swings, seconds. */
export const pendulumPeriod = (p = PENDULUM) => 2 * Math.PI * Math.sqrt(p.length / p.g);

export interface Conflict { line: [number, number]; at: [number, number]; state: number[]; next: [number[], number[]] }

/**
 * The test of S. 2/15 applied to recorded lines of behaviour: a system is state-determined only if equal states are
 * always followed by equal states. Returns the pairs of samples whose recorded variables `vars` agree within `tol`
 * (each in its own units) but whose successors differ by more than `tolNext`.
 */
export function conflicts(lines: number[][][], vars: number[], tol: number[], tolNext: number[], limit = 50): Conflict[] {
  const out: Conflict[] = [];
  const near = (a: number[], b: number[], t: number[]) => vars.every((v, k) => Math.abs(a[v] - b[v]) <= t[k]);
  for (let a = 0; a < lines.length; a++) for (let b = a; b < lines.length; b++) {
    const A = lines[a], B = lines[b];
    for (let i = 0; i + 1 < A.length; i++) for (let j = a === b ? i + 1 : 0; j + 1 < B.length; j++) {
      if (!near(A[i], B[j], tol) || near(A[i + 1], B[j + 1], tolNext)) continue;
      out.push({ line: [a, b], at: [i, j], state: vars.map((v) => A[i][v]), next: [vars.map((v) => A[i + 1][v]), vars.map((v) => B[j + 1][v])] });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

// ---------------------------------------------------------------- chapter 3

/**
 * Table 3/5/1: four angles, in degrees, of the legs of "a man moving forward with body vertical", every 0.1 s.
 * w, x: right and left thigh to the vertical, positive when the knee is forward. y, z: the angle between thigh and
 * tibia, right and left, measured behind the knee (180 is a straight leg). Ashby does not name the activity.
 */
export const TABLE_3_5_1 = {
  dt: 0.1,
  w: [45, 10, -10, -20, -35, 0, 60, 70, 45],
  x: [-35, 0, 60, 70, 45, 10, -10, -20, -35],
  y: [170, 180, 180, 160, 120, 80, 60, 100, 170],
  z: [120, 80, 60, 100, 170, 180, 180, 160, 120],
};

/** The four angles at time t (seconds), interpolated between the table's columns; the cycle repeats every 0.8 s. */
export function legAngles(t: number): { w: number; x: number; y: number; z: number } {
  const T = TABLE_3_5_1, n = T.w.length - 1, u = (((t / T.dt) % n) + n) % n, i = Math.floor(u), f = u - i;
  const at = (a: number[]) => a[i] + (a[i + 1] - a[i]) * f;
  return { w: at(T.w), x: at(T.x), y: at(T.y), z: at(T.z) };
}

/**
 * Knee and ankle of one leg, with the hip at the origin, forward along +x and up along +y: the thigh makes `thigh`
 * degrees with the vertical (knee forward when positive) and the shank folds back behind it by 180 - `knee` degrees.
 */
export function legPoints(thigh: number, knee: number, thighLen = 0.45, shankLen = 0.45): { knee: [number, number]; ankle: [number, number] } {
  const a = (thigh * Math.PI) / 180, b = a - ((180 - knee) * Math.PI) / 180;
  const kx = thighLen * Math.sin(a), ky = -thighLen * Math.cos(a);
  return { knee: [kx, ky], ankle: [kx + shankLen * Math.sin(b), ky - shankLen * Math.cos(b)] };
}

/**
 * Bicycle and rider, balancing only (S. 3/10). Ashby gives the chain of causes: the hand turns the front wheel, the
 * wheels' points of contact move sideways, the centre of gravity is no longer above them, the rider starts to fall,
 * the organs of balance are stimulated and the nervous system makes the hand push back. He gives no equations; these
 * are ours, the standard point-mass bicycle on his moving band. State: lean angle (radians), its rate, handlebar angle.
 */
export interface BicycleParams {
  /** Height of the centre of gravity (m), wheelbase (m), speed of the band (m/s), gravity. */
  height: number; wheelbase: number; speed: number; g: number;
  /** How hard the rider steers into a lean, and into the rate of leaning; how quickly the hands follow (s). */
  gain: number; rateGain: number; lag: number;
  /** The two actions of S. 3/11: 1 or 0. Senses: environment acts on organism. Muscles: organism acts on environment. */
  senses: number; muscles: number;
}

export const BICYCLE: BicycleParams = { height: 1, wheelbase: 1, speed: 4, g: 9.81, gain: 2, rateGain: 0.6, lag: 0.15, senses: 1, muscles: 1 };

/** The lean beyond which the rider has fallen: the limit of this system's essential variable (S. 3/14). */
export const BICYCLE_FALL = (35 * Math.PI) / 180;

export function bicycleFlow(p: BicycleParams = BICYCLE): Flow {
  const a = p.g / p.height, b = (p.speed * p.speed) / (p.wheelbase * p.height);
  return (s, out) => {
    // What the rider's nervous system asks of the hands, from what the organs of balance report
    const want = p.senses * (p.gain * s[0] + p.rateGain * s[1]);
    out[0] = s[1];
    out[1] = a * Math.sin(s[0]) - b * s[2] * Math.cos(s[0]);
    out[2] = p.muscles * (want - s[2]) / p.lag;
  };
}

/** Time (s) at which a line of behaviour of the bicycle leaves the limits, or null if it stays inside for `T` seconds. */
export function bicycleFallTime(p: BicycleParams, s0: ArrayLike<number>, T = 20, dt = 0.005): number | null {
  const flow = bicycleFlow(p), s = Float64Array.from(s0), work = rk4Work(3);
  for (let t = 0; t < T; t += dt) {
    if (Math.abs(s[0]) > BICYCLE_FALL) return t;
    rk4Step(flow, s, dt, work);
  }
  return null;
}

/**
 * The same bicycle in a wind: a fourth variable carries the time, and a small slow torque, `gust` (rad/s²) at its
 * largest, keeps tipping the rider one way and then the other. With no rider it is enough to bring the bicycle down.
 */
export function gustyBicycleFlow(p: BicycleParams = BICYCLE, gust = 0.15): Flow {
  const still = bicycleFlow(p);
  return (s, out) => {
    still(s, out);
    out[1] += gust * (0.6 * Math.sin(1.3 * s[3]) + 0.4 * Math.sin(2.9 * s[3] + 1));
    out[3] = 1;
  };
}

/**
 * The bicycle with hands that follow at once: only the lean and its rate are left, so its whole field can be drawn in
 * a plane (the three-variable bicycle's lines, drawn in that plane, would cross).
 */
export function bicyclePlaneFlow(p: BicycleParams = BICYCLE): Flow {
  const a = p.g / p.height, b = (p.speed * p.speed) / (p.wheelbase * p.height), k = p.senses * p.muscles;
  return (s, out) => {
    out[0] = s[1];
    out[1] = a * Math.sin(s[0]) - b * k * (p.gain * s[0] + p.rateGain * s[1]) * Math.cos(s[0]);
  };
}

/**
 * Survival as Ashby defines it (S. 3/15): the line of behaviour from `s0` is followed for `T` and reported with
 * whether variable `v` stayed within ±`limit`. The line stops where it leaves.
 */
export function lineWithinLimits(flow: Flow, s0: ArrayLike<number>, v: number, limit: number, dt: number, T: number, sub = 4): { line: number[][]; left: boolean } {
  const s = Float64Array.from(s0), work = rk4Work(s.length), line: number[][] = [Array.from(s)];
  for (let t = 0; t < T - 1e-9; t += dt) {
    for (let j = 0; j < sub; j++) rk4Step(flow, s, dt / sub, work);
    line.push(Array.from(s));
    if (Math.abs(s[v]) > limit) return { line, left: true };
  }
  return { line, left: Math.abs(s0[v]) > limit };
}
