// Extended homeostatic adaptation (Iizuka & Di Paolo 2008): a wheeled robot with four light sensors and an 8-neuron
// CTRNN whose connection strengths are beta sin(w), with plasticity on w while a post-synaptic neuron fires below gamma.
//
// From the paper: body radius 4, two opposed motors, sensors at +-pi/4 and +-3pi/4, light proportional to intensity over
// distance, body shadows; tau_i y_i' = -(y_i - alpha) + sum_j beta sin(w_ji) z_j + I_i with no biases, z = 1/(1 + e^-y);
// tau in [0.1, 10], sensor gain in [1, 100], two neurons per motor with the output from the ratio of their firing rates
// mapped to [-5, 5] times a motor gain in [1, 10]; dw_ij = eta_ij (1 - z_i) p(z_j), p(x) = 0 for x > gamma, else
// 1 - x/gamma, with gamma in [0, 0.5] and eta in [-1, 1]; weights random at the start of every trial; gains scaled
// exponentially; light trials of 8 sources for 1000 each, dark trials as long; near is within 20 for fitness and 30 in
// the tests, where sources appear 60 away. (alpha, beta) = (-5, 0.5) extended, (0, 1) basic, (0, 0.5) basic with dark.
//
// Choices (the paper does not say): neurons 0-3 are the sensory neurons (front-left, front-right, back-left, back-right)
// and 4-7 the motor neurons (4, 5 the left motor; 6, 7 the right); the motor output is gain (10 z_a / (z_a + z_b) - 5);
// one gamma for the network; initial weights uniform in [0, 2 pi); initial potentials 0; Euler steps of 0.1; source
// intensity 10 (with 1, a lit sensor 60 away cannot lift the other neurons above any useful gamma, and evolution
// finds only gamma near 0 or gamma too high); every source appears 60 from the robot in a random direction, also during evolution; motors move the
// body as in Di Paolo (2000) (tangential velocities); no noise; rho = 0.5. See docs/PLAN.md.

import { detCos, detExp, detSin } from '../../core/detmath';
import { RandomState } from '../../core/random';
import { mapSearchParameter } from '../../core/tsearch';

export const N = 8;
export const SENSORS = 4;
/** Sensor angles from the midline (positive: to the left): front-left, front-right, back-left, back-right. */
export const SENSOR_ANGLES = [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4];
/** The paper's diagonal swap (pi/4 with -3pi/4, -pi/4 with 3pi/4): sensor k's light goes to neuron DIAGONAL[k]. */
export const DIAGONAL = [3, 2, 1, 0];
const SENSOR_COS = SENSOR_ANGLES.map((a) => detCos(a)), SENSOR_SIN = SENSOR_ANGLES.map((a) => detSin(a));
export const BODY_RADIUS = 4;
export const TWO_PI = 2 * Math.PI;

export type Condition = 'extended' | 'basic' | 'basicDark';
export interface ConditionSpec { alpha: number; beta: number; dark: boolean; label: string }
export const CONDITIONS: Record<Condition, ConditionSpec> = {
  extended: { alpha: -5, beta: 0.5, dark: true, label: 'extended (α = −5, β = 0.5, light and dark)' },
  basic: { alpha: 0, beta: 1, dark: false, label: 'basic (α = 0, β = 1, light only)' },
  basicDark: { alpha: 0, beta: 0.5, dark: true, label: 'basic with dark trials (α = 0, β = 0.5)' },
};

export interface Robot {
  tau: number[];
  /** eta[from * N + to]. */
  eta: number[];
  gamma: number;
  sensorGain: number;
  motorGain: number;
}

export const GENOME_SIZE = N + N * N + 3;

const expMap = (g: number, lo: number, hi: number) => lo * Math.pow(hi / lo, (g + 1) / 2);

/** TSearch search values in [-1, 1]: tau linear, eta linear, gamma linear, gains exponential. */
export function decode(g: ArrayLike<number>): Robot {
  const tau: number[] = [], eta: number[] = [];
  for (let i = 0; i < N; i++) tau.push(mapSearchParameter(g[i], 0.1, 10));
  for (let k = 0; k < N * N; k++) eta.push(mapSearchParameter(g[N + k], -1, 1));
  const o = N + N * N;
  return { tau, eta, gamma: mapSearchParameter(g[o], 0, 0.5), sensorGain: expMap(g[o + 1], 1, 100), motorGain: expMap(g[o + 2], 1, 10) };
}

export interface ExtConfig {
  dt: number;
  /** Duration of each source. */
  T: number;
  /** Distance from the robot at which a new source appears. */
  distance: number;
  intensity: number;
}
export const defaultExt: ExtConfig = { dt: 0.1, T: 1000, distance: 60, intensity: 10 };

const HALF_PI = Math.PI / 2;
/**
 * sin(x) from IEEE arithmetic alone (identical in every engine): reduction to [-pi/2, pi/2] and the Taylor series to
 * x^15, within 1e-9 of sin. About four times faster than detSin; used for the 64 connection strengths at every step.
 */
export function polySin(x: number): number {
  let r = x - TWO_PI * Math.round(x / TWO_PI);
  if (r > HALF_PI) r = Math.PI - r; else if (r < -HALF_PI) r = -Math.PI - r;
  const r2 = r * r;
  return r * (1 + r2 * (-1 / 6 + r2 * (1 / 120 + r2 * (-1 / 5040 + r2 * (1 / 362880 + r2 * (-1 / 39916800 + r2 * (1 / 6227020800 + r2 * (-1 / 1307674368000))))))));
}

/** Light at a sensor on the rim with outward normal (nx, ny): intensity over distance, 0 in the body's shadow. */
function light(px: number, py: number, nx: number, ny: number, sx: number, sy: number, intensity: number) {
  const dx = sx - px, dy = sy - py;
  if (dx * nx + dy * ny <= 0) return 0;
  const d = Math.sqrt(dx * dx + dy * dy);
  return intensity / (d > 1e-4 ? d : 1e-4);
}

export class ExtSim {
  readonly robot: Robot;
  readonly spec: ConditionSpec;
  readonly cfg: ExtConfig;
  private readonly env: RandomState;
  readonly y = new Float64Array(N);
  readonly z = new Float64Array(N);
  /** w[from * N + to] and its sine. */
  readonly w = new Float64Array(N * N);
  readonly s = new Float64Array(N * N);
  readonly input = new Float64Array(N);
  x = 0;
  yPos = 0;
  heading = 0;
  /** Light on (false: dark trial). */
  lit = true;
  sx = 0;
  sy = 0;
  swapped = false;
  sourceIndex = -1;
  sourceStart = 0;
  steps = 0;
  mL = 0;
  mR = 0;
  /** Neurons within their homeostatic region (z > gamma) after the last step. */
  homeostatic = 0;
  /** A weight changed in the last step. */
  plastic = false;
  private readonly dy = new Float64Array(N);
  private readonly pz = new Float64Array(N);

  constructor(robot: Robot, condition: Condition | ConditionSpec, seed: number, cfg: ExtConfig = defaultExt) {
    this.robot = robot;
    this.spec = typeof condition === 'string' ? CONDITIONS[condition] : condition;
    this.cfg = cfg;
    this.env = new RandomState(seed);
    for (let k = 0; k < N * N; k++) { this.w[k] = this.env.uniformRandom(0, TWO_PI); this.s[k] = polySin(this.w[k]); }
    this.heading = this.env.uniformRandom(0, TWO_PI);
    for (let i = 0; i < N; i++) this.z[i] = 1 / (1 + detExp(-this.y[i]));
    this.countHomeostatic();
  }

  get time() { return this.steps * this.cfg.dt; }

  /** Present a new source `distance` from the robot in a random direction. */
  nextSource() {
    const a = this.env.uniformRandom(0, TWO_PI);
    this.sx = this.x + this.cfg.distance * detCos(a);
    this.sy = this.yPos + this.cfg.distance * detSin(a);
    this.sourceIndex++;
    this.sourceStart = this.steps;
  }

  sourceDone() { return this.sourceIndex < 0 || (this.steps - this.sourceStart) * this.cfg.dt >= this.cfg.T - 1e-9; }

  distance() { return Math.hypot(this.sx - this.x, this.sy - this.yPos); }

  private countHomeostatic() {
    let h = 0;
    for (let i = 0; i < N; i++) if (this.z[i] > this.robot.gamma) h++;
    this.homeostatic = h;
  }

  step() {
    const { robot, spec, cfg, y, z, w, s, input, dy, pz } = this;
    const dt = cfg.dt;
    // Sensors
    input.fill(0);
    const ch = detCos(this.heading), sh = detSin(this.heading);
    if (this.lit) {
      for (let k = 0; k < SENSORS; k++) {
        const nx = ch * SENSOR_COS[k] - sh * SENSOR_SIN[k], ny = sh * SENSOR_COS[k] + ch * SENSOR_SIN[k];
        const v = robot.sensorGain * light(this.x + BODY_RADIUS * nx, this.yPos + BODY_RADIUS * ny, nx, ny, this.sx, this.sy, cfg.intensity);
        input[this.swapped ? DIAGONAL[k] : k] = v;
      }
    }
    // Neurons (all from the current state)
    for (let i = 0; i < N; i++) {
      let sum = 0;
      for (let j = 0; j < N; j++) sum += s[j * N + i] * z[j];
      dy[i] = (-(y[i] - spec.alpha) + spec.beta * sum + input[i]) / robot.tau[i];
    }
    // Plasticity: dw_ij = eta_ij (1 - z_i) p(z_j), i pre-synaptic, j post-synaptic
    let plastic = false;
    const g = robot.gamma;
    for (let j = 0; j < N; j++) pz[j] = z[j] > g ? 0 : 1 - z[j] / g;
    for (let j = 0; j < N; j++) {
      if (pz[j] === 0) continue;
      plastic = true;
      for (let i = 0; i < N; i++) {
        const k = i * N + j;
        let nw = w[k] + dt * robot.eta[k] * (1 - z[i]) * pz[j];
        if (nw >= TWO_PI) nw -= TWO_PI; else if (nw < 0) nw += TWO_PI;
        w[k] = nw; s[k] = polySin(nw);
      }
    }
    this.plastic = plastic;
    for (let i = 0; i < N; i++) { y[i] += dt * dy[i]; z[i] = 1 / (1 + detExp(-y[i])); }
    this.countHomeostatic();
    // Motors and body (motor outputs are the tangential velocities at the motors)
    this.mL = robot.motorGain * ((10 * z[4]) / (z[4] + z[5]) - 5);
    this.mR = robot.motorGain * ((10 * z[6]) / (z[6] + z[7]) - 5);
    const v = (this.mL + this.mR) / 2, omega = (this.mR - this.mL) / (2 * BODY_RADIUS);
    this.x += dt * v * ch;
    this.yPos += dt * v * sh;
    this.heading += dt * omega;
    this.steps++;
  }
}

/** Connection strength beta sin(w) from neuron `from` to neuron `to`. */
export const strength = (sim: ExtSim, from: number, to: number) => sim.spec.beta * sim.s[from * N + to];

export interface TrialResult {
  /** Fraction of time within `near` of the source (light trials). */
  near: number;
  /** Time average of the fraction of neurons in their homeostatic region. */
  homeo: number;
}

/** A light trial of `sources` sources (dark: the same time with no light). */
export function trial(robot: Robot, condition: Condition, seed: number, sources: number, opts: { dark?: boolean; near?: number; cfg?: ExtConfig } = {}): TrialResult {
  const cfg = opts.cfg ?? defaultExt, near = opts.near ?? 20;
  const sim = new ExtSim(robot, condition, seed, cfg);
  sim.lit = !opts.dark;
  const stepsPer = Math.round(cfg.T / cfg.dt), total = stepsPer * sources;
  let inNear = 0, homeo = 0;
  for (let n = 0; n < total; n++) {
    if (n % stepsPer === 0) sim.nextSource();
    sim.step();
    if (sim.lit && sim.distance() < near) inNear++;
    homeo += sim.homeostatic;
  }
  return { near: inNear / total, homeo: homeo / (N * total) };
}

export interface FitnessConfig { sources: number; lightTrials: number; darkTrials: number; rho: number; cfg?: ExtConfig }
export const defaultFitness: FitnessConfig = { sources: 8, lightTrials: 1, darkTrials: 1, rho: 0.5 };

export interface Fitness { F: number; fs: number; fh: number; fNh: number }

/**
 * F = rho fs fh + (1 - rho) avg(fs) fNh, with fs fh averaged over the light trials and fNh over the dark ones; the
 * basic condition (no dark trials) is fs fh alone. Trial seeds come from `rs`.
 */
export function fitness(robot: Robot, condition: Condition, rs: RandomState, fc: FitnessConfig = defaultFitness): Fitness {
  const spec = CONDITIONS[condition];
  let fsfh = 0, fs = 0, fh = 0, fNh = 0;
  for (let t = 0; t < fc.lightTrials; t++) {
    const r = trial(robot, condition, rs.uniformRandomInteger(1, 2147483646), fc.sources, { cfg: fc.cfg });
    fsfh += r.near * r.homeo; fs += r.near; fh += r.homeo;
  }
  fsfh /= fc.lightTrials; fs /= fc.lightTrials; fh /= fc.lightTrials;
  if (!spec.dark) return { F: fsfh, fs, fh, fNh: 0 };
  for (let t = 0; t < fc.darkTrials; t++) fNh += 1 - trial(robot, condition, rs.uniformRandomInteger(1, 2147483646), fc.sources, { dark: true, cfg: fc.cfg }).homeo;
  fNh /= fc.darkTrials;
  return { F: fc.rho * fsfh + (1 - fc.rho) * fs * fNh, fs, fh, fNh };
}
