// The phototaxis task of Di Paolo (2000) §4: a two-wheeled robot with a plastic 8-neuron controller approaches a
// series of distant light sources presented one at a time. This file has the robot-in-the-world simulation, the
// run-time disruptions (sensor swap, sensor and motor gain changes, plasticity off) and the paper's evaluation and
// fitness terms. Details the paper leaves open are marked "Choice:" and listed in docs/PLAN.md.

import { detCos, detSin } from '../../core/detmath';
import { RandomState } from '../../core/random';
import { BODY_RADIUS, lightAtSensor, SENSOR_ANGLE, SENSOR_JITTER } from './body';
import { DT, PlasticNetwork, type PlasticNetParams } from './network';

export const NEURONS = 8;
/**
 * Roles of the neurons. Figure 8 plots w30, w40, w50 as "incoming synaptic efficacies" of the left motor neuron and
 * w21, w31, w51 as those of the right one, so (0-based, w_ij from i to j) neuron 0 drives the left motor and neuron 1
 * the right motor. Choice: the paper does not say which neurons are sensory; here neuron 2 is the left sensor's and
 * neuron 3 the right sensor's (the network is fully connected, so this is only a labelling). Neuron 4 is the
 * "additional effector neuron" that sets the sensor gain when gains are regulated.
 */
export const ML = 0, MR = 1, SL = 2, SR = 3, GAIN_NEURON = 4;
/** Range of the motor and sensor gains (exponentially scaled from the genotype). */
export const GAIN_RANGE: [number, number] = [0.01, 10];

/**
 * Sensor gains are "either encoded genetically or regulated by an additional effector neuron (but only one choice is
 * allowed during each run)". The paper gives no formula. Choice for 'regulated': the firing rate of neuron 4 sets
 * both sensor gains, gain = 0.01 * 1000^z (the same exponential scaling as the genetic gain). 'regulated-linear' is
 * the other simple reading, gain = 0.01 + 9.99 z, in which a neuron inside its homeostatic bounds (z from 0.12 to
 * 0.88) covers gains from 1.2 to 8.8 instead of 0.02 to 4.4.
 */
export type GainMode = 'genetic' | 'regulated' | 'regulated-linear';

export interface RobotParams {
  net: PlasticNetParams;
  /** Gain of both motors (left/right symmetry is enforced for gains only). */
  motorGain: number;
  /** Gain of both sensors (ignored when the gain is regulated). */
  sensorGain: number;
  gainMode: GainMode;
}

export interface WorldConfig {
  /** Nominal presentation time T of a source (400 or 800 in the paper). */
  T: number;
  /** Each source lasts T_S drawn uniformly from [(1 - j) T, (1 + j) T]; j = 0.25. */
  durationJitter: number;
  /** A new source appears at a distance drawn uniformly from this interval, at a uniformly random angle. */
  distance: [number, number];
  /** Source intensity is drawn uniformly from this interval. */
  intensity: [number, number];
  dt: number;
  /** Half-width (rad) of the uniform offset of the sensor pair, drawn once per evaluation. */
  sensorJitter: number;
  /**
   * Sensor noise: "a noise term (mean = 0.25, range = 0.25)" added to the light intensity before the gain; motor
   * noise: "(mean = 0, range = 0.25)" added to the firing rate mapped to [-1, 1] before the gain.
   * Choice: uniform on [mean - range, mean + range], drawn anew at every Euler step, independently per sensor and
   * per motor (so sensor noise lies in [0, 0.5] and is never negative).
   */
  sensorNoiseMean: number;
  sensorNoiseRange: number;
  motorNoiseRange: number;
  /** Distance that counts as "near the source" for F_P: 4 body radii. */
  nearRadius: number;
  /** Damping knee (see network.ts; 0 is the default linear factor). */
  dampingKnee: number;
  /** Directional damping (Di Paolo 2003) in place of the positional factor (absent: false). */
  dampingDirectional?: boolean;
}

export const defaultWorld: WorldConfig = {
  T: 400,
  durationJitter: 0.25,
  distance: [50, 100],
  intensity: [500, 1500],
  dt: DT,
  sensorJitter: SENSOR_JITTER,
  sensorNoiseMean: 0.25,
  sensorNoiseRange: 0.25,
  motorNoiseRange: 0.25,
  nearRadius: 4 * BODY_RADIUS,
  dampingKnee: 0,
};

/** What happened during one source's presentation. */
export interface SourceSummary {
  index: number;
  /** Time the source appeared, and how long it stayed. */
  t0: number;
  duration: number;
  intensity: number;
  /** Distance from the robot's centre to the source when it appeared, and when it was extinguished. */
  di: number;
  df: number;
  /** Fraction of the presentation spent within nearRadius of the source. */
  near: number;
  /** Time-average of the fraction of neurons with p = 0. */
  homeo: number;
  /** Mean distance over the presentation, and over its second half. */
  meanDist: number;
  lateDist: number;
  /** Mean absolute weight change per unit time over the presentation, averaged over the 64 connections. */
  weightSpeed: number;
}

/** A second, independent stream for the noise, so the sequence of sources depends only on the seed. */
function noiseSeed(seed: number): number {
  return 1 + ((Math.abs(Math.trunc(seed)) * 7919 + 104729) % 2147483646);
}

/**
 * The robot in the world. All randomness comes from two RandomState streams derived from `seed`: one for the
 * environment (initial heading, sensor offset, and each source's distance, angle, intensity and duration, in that
 * order) and one for the sensor and motor noise (left sensor neuron, right sensor neuron, left motor, right motor at
 * every step). The same seed therefore gives the same sequence of sources whatever the robot does.
 */
export class PhotoSim {
  readonly net: PlasticNetwork;
  readonly world: WorldConfig;
  readonly robot: RobotParams;
  private readonly env: RandomState;
  private readonly noise: RandomState;

  // ---- body
  x = 0;
  y = 0;
  heading = 0;
  /** Offset of the sensor pair from its nominal position (rad), fixed for the run. */
  sensorOffset = 0;

  // ---- current source
  sourceIndex = -1;
  sx = 0;
  sy = 0;
  intensity = 0;
  /** Steps the current source lasts, and steps of it already taken. */
  sourceSteps = 0;
  sourceStep = 0;

  // ---- run-time switches (the disruptions of §5.2 and §5.3)
  /** Sensors exchanged left/right: each sensory neuron receives the light at the other sensor's position. */
  swapped = false;
  /** Factors on the transduction gains of the motor neurons [left, right] and the sensory neurons [left, right]. */
  motorFactor: [number, number] = [1, 1];
  sensorFactor: [number, number] = [1, 1];

  // ---- values of the last step taken (for recording): light at the left/right sensor positions, input currents
  // of the left/right sensory neurons, motor velocities, distance to the source at the start of the step
  lightL = 0;
  lightR = 0;
  inL = 0;
  inR = 0;
  vL = 0;
  vR = 0;
  dist = 0;

  steps = 0;

  // ---- accumulators for the current source
  private nearSteps = 0;
  private homeoSum = 0;
  private distSum = 0;
  private lateSum = 0;
  private di = 0;
  private t0 = 0;
  private readonly wStart: Float64Array;

  constructor(robot: RobotParams, world: WorldConfig, seed: number) {
    this.robot = robot;
    this.world = world;
    this.net = new PlasticNetwork(robot.net);
    this.net.knee = world.dampingKnee;
    this.net.directional = world.dampingDirectional ?? false;
    this.wStart = new Float64Array(this.net.w.length);
    this.env = new RandomState(seed);
    this.noise = new RandomState(noiseSeed(seed));
    // Choice: the robot starts at the origin with a uniformly random heading (the paper does not say)
    this.heading = this.env.uniformRandom(0, 2 * Math.PI);
    // Choice: "the angle between sensors is 120 degrees, but there is an indeterminacy in the position of sensors
    // with respect to the motors between evaluations ... a uniform variation of +-5 degrees": the pair of sensors
    // is turned as a whole by one offset drawn per evaluation, so the sensors stay 120 degrees apart.
    this.sensorOffset = this.env.uniformRandom(-world.sensorJitter, world.sensorJitter);
  }

  get time(): number {
    return this.steps * this.world.dt;
  }

  /** Distance from the robot's centre to the current source. */
  distance(): number {
    return Math.hypot(this.sx - this.x, this.sy - this.y);
  }

  /**
   * Extinguish the current source and present a new one.
   * Choice: the new source is placed relative to the robot's current position (the figures show the distance
   * returning to 50-100 at every change of source, also while the robot is moving away from sources).
   */
  nextSource(): void {
    const w = this.world, env = this.env;
    const d = env.uniformRandom(w.distance[0], w.distance[1]);
    const a = env.uniformRandom(0, 2 * Math.PI);
    this.intensity = env.uniformRandom(w.intensity[0], w.intensity[1]);
    const ts = env.uniformRandom((1 - w.durationJitter) * w.T, (1 + w.durationJitter) * w.T);
    this.sx = this.x + d * detCos(a);
    this.sy = this.y + d * detSin(a);
    this.sourceSteps = Math.max(1, Math.round(ts / w.dt));
    this.sourceStep = 0;
    this.sourceIndex++;
    this.nearSteps = 0;
    this.homeoSum = 0;
    this.distSum = 0;
    this.lateSum = 0;
    this.di = this.distance();
    this.t0 = this.time;
    this.wStart.set(this.net.w);
  }

  /** True when the current source has run its time (or none has been presented yet). */
  sourceDone(): boolean {
    return this.sourceStep >= this.sourceSteps;
  }

  /** One Euler step of network, weights and body together. */
  step(): void {
    const net = this.net, z = net.z, w = this.world, r = this.robot, noise = this.noise;
    // Light at the two sensor positions on the rim
    const base = this.heading + this.sensorOffset;
    const aL = base + SENSOR_ANGLE, aR = base - SENSOR_ANGLE;
    const nxL = detCos(aL), nyL = detSin(aL), nxR = detCos(aR), nyR = detSin(aR);
    const lightL = lightAtSensor(this.x + BODY_RADIUS * nxL, this.y + BODY_RADIUS * nyL, nxL, nyL, this.sx, this.sy, this.intensity);
    const lightR = lightAtSensor(this.x + BODY_RADIUS * nxR, this.y + BODY_RADIUS * nyR, nxR, nyR, this.sx, this.sy, this.intensity);
    // Sensory currents: (light + noise) * gain
    const gs = r.gainMode === 'genetic' ? r.sensorGain
      : r.gainMode === 'regulated' ? GAIN_RANGE[0] * Math.pow(GAIN_RANGE[1] / GAIN_RANGE[0], z[GAIN_NEURON])
        : GAIN_RANGE[0] + (GAIN_RANGE[1] - GAIN_RANGE[0]) * z[GAIN_NEURON];
    const sLo = w.sensorNoiseMean - w.sensorNoiseRange, sHi = w.sensorNoiseMean + w.sensorNoiseRange;
    const inL = gs * this.sensorFactor[0] * ((this.swapped ? lightR : lightL) + noise.uniformRandom(sLo, sHi));
    const inR = gs * this.sensorFactor[1] * ((this.swapped ? lightL : lightR) + noise.uniformRandom(sLo, sHi));
    net.input[SL] = inL;
    net.input[SR] = inR;
    // Motor velocities: (firing rate mapped to [-1, 1] + noise) * gain
    const vL = r.motorGain * this.motorFactor[0] * (2 * z[ML] - 1 + noise.uniformRandom(-w.motorNoiseRange, w.motorNoiseRange));
    const vR = r.motorGain * this.motorFactor[1] * (2 * z[MR] - 1 + noise.uniformRandom(-w.motorNoiseRange, w.motorNoiseRange));
    // Statistics of the state at the start of the step
    const dx = this.sx - this.x, dy = this.sy - this.y, dist = Math.sqrt(dx * dx + dy * dy);
    if (dist <= w.nearRadius) this.nearSteps++;
    this.homeoSum += net.homeostaticCount();
    this.distSum += dist;
    if (2 * this.sourceStep >= this.sourceSteps) this.lateSum += dist;
    this.lightL = lightL; this.lightR = lightR; this.inL = inL; this.inR = inR; this.vL = vL; this.vR = vR; this.dist = dist;
    // Advance everything from the current state
    net.step(w.dt);
    const v = (vL + vR) / 2;
    this.x += w.dt * v * detCos(this.heading);
    this.y += w.dt * v * detSin(this.heading);
    this.heading += (w.dt * (vR - vL)) / (2 * BODY_RADIUS);
    this.steps++;
    this.sourceStep++;
  }

  /** Summary of the current source (call when it is done). */
  summary(): SourceSummary {
    const n = this.sourceStep, w = this.net.w;
    let dw = 0;
    for (let k = 0; k < w.length; k++) dw += Math.abs(w[k] - this.wStart[k]);
    return {
      index: this.sourceIndex,
      t0: this.t0,
      duration: n * this.world.dt,
      intensity: this.intensity,
      di: this.di,
      df: this.distance(),
      near: this.nearSteps / n,
      homeo: this.homeoSum / (n * this.net.n),
      meanDist: this.distSum / n,
      lateDist: this.lateSum / Math.max(1, n - Math.ceil(this.sourceSteps / 2)),
      weightSpeed: dw / (w.length * n * this.world.dt),
    };
  }

  /** Present a new source and run it to its end. onStep is called after every step. */
  runSource(onStep?: (sim: PhotoSim) => void): SourceSummary {
    this.nextSource();
    while (this.sourceStep < this.sourceSteps) {
      this.step();
      onStep?.(this);
    }
    return this.summary();
  }
}

// ------------------------------------------------------------------ evaluation and fitness (§4.3)

/** Weights of the three fitness terms; they sum to 1. */
export interface FitnessWeights {
  /** F_D: reduction of the distance to each source. */
  fd: number;
  /** F_P: time near the source. */
  fp: number;
  /** F_H: neurons behaving homeostatically. */
  fh: number;
}

/** The weights of the individual of Figure 3 (T = 400) and of Figure 4 (T = 800). */
export const FIG3_WEIGHTS: FitnessWeights = { fd: 0.21, fp: 0.64, fh: 0.15 };
export const FIG4_WEIGHTS: FitnessWeights = { fd: 0.12, fp: 0.68, fh: 0.2 };

export interface EvalConfig {
  world: WorldConfig;
  /** Sources per evaluation (6). */
  sources: number;
  /** Independent evaluations per robot ("typically 5"). */
  evaluations: number;
  weights: FitnessWeights;
  /** Fitness is the mean over evaluations minus this fraction of their standard deviation (0.2). */
  stdPenalty: number;
  /**
   * Not the default reading. When true the weights are not reset between a robot's evaluations: each evaluation
   * starts from the weights the previous one ended with (position, heading, potentials, sensor offset and sources
   * are new), so that one fitness measurement covers evaluations x sources presentations of a single plastic life.
   */
  carryWeights?: boolean;
}

export const defaultEval: EvalConfig = { world: defaultWorld, sources: 6, evaluations: 5, weights: FIG3_WEIGHTS, stdPenalty: 0.2 };

export interface EvalTerms {
  fd: number;
  fp: number;
  fh: number;
  fitness: number;
}

/**
 * The three terms from the sources of one evaluation.
 *   F_D: 1 - D_f / D_i per source (0 if D_f > D_i), averaged over the sources.
 *   F_P: proportion of the whole evaluation's time spent within 4 body radii of the current source.
 *   F_H: time-average of the proportion of neurons that are not inducing plasticity.
 * Choice: a neuron "behaves homeostatically" at a time step when its p is 0 at that step; all 8 neurons count.
 */
export function fitnessTerms(sources: SourceSummary[], weights: FitnessWeights): EvalTerms {
  let fd = 0, near = 0, homeo = 0, time = 0;
  for (const s of sources) {
    fd += s.df > s.di ? 0 : 1 - s.df / s.di;
    near += s.near * s.duration;
    homeo += s.homeo * s.duration;
    time += s.duration;
  }
  fd /= sources.length;
  const fp = near / time, fh = homeo / time;
  return { fd, fp, fh, fitness: weights.fd * fd + weights.fp * fp + weights.fh * fh };
}

/**
 * One evaluation: a fresh robot (genetic weights, state at rest) and `sources` sources in series. `startWeights`
 * replaces the genetic weights at the start (used only by `carryWeights`).
 */
export function runEvaluation(robot: RobotParams, cfg: EvalConfig, seed: number, startWeights?: ArrayLike<number>): EvalTerms & { sources: SourceSummary[]; endWeights: Float64Array } {
  const sim = new PhotoSim(robot, cfg.world, seed);
  if (startWeights) sim.net.w.set(startWeights);
  const sources: SourceSummary[] = [];
  for (let k = 0; k < cfg.sources; k++) sources.push(sim.runSource());
  return { ...fitnessTerms(sources, cfg.weights), sources, endWeights: Float64Array.from(sim.net.w) };
}

/** A seed for one evaluation, drawn from the individual's random stream. */
export function drawSeed(rs: RandomState): number {
  return 1 + Math.floor(rs.ran1() * 2147483645);
}

export interface FitnessResult {
  /** Mean over the evaluations minus stdPenalty times their standard deviation. */
  fitness: number;
  mean: number;
  std: number;
  /** Means of the three terms over the evaluations. */
  fd: number;
  fp: number;
  fh: number;
}

/**
 * Fitness of a robot: "averaging the fitness obtained in each evaluation minus 20% of the standard deviation".
 * Choice: the population standard deviation (dividing by the number of evaluations).
 */
export function robotFitness(robot: RobotParams, cfg: EvalConfig, rs: RandomState): FitnessResult {
  let sum = 0, sum2 = 0, fd = 0, fp = 0, fh = 0;
  const n = cfg.evaluations;
  let carried: Float64Array | undefined;
  for (let k = 0; k < n; k++) {
    const e = runEvaluation(robot, cfg, drawSeed(rs), carried);
    if (cfg.carryWeights) carried = e.endWeights;
    sum += e.fitness; sum2 += e.fitness * e.fitness;
    fd += e.fd; fp += e.fp; fh += e.fh;
  }
  const mean = sum / n, std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  return { fitness: mean - cfg.stdPenalty * std, mean, std, fd: fd / n, fp: fp / n, fh: fh / n };
}
