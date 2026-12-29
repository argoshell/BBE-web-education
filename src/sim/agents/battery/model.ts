// The light-powered robot of Di Paolo (2003), "Organismically-inspired robotics: homeostatic adaptation and teleology
// beyond the closed sensorimotor loop", section 6: a Braitenberg vehicle whose two sensors each drive both motors
// through a piecewise-linear map, and an internal battery that light recharges. The battery is the essential variable:
// while it is within bounds nothing changes; outside them the maps change at random, as in Ashby's Homeostat. There is
// no genetic algorithm. Worker-safe: plain data in and out, all randomness from RandomState streams.
//
// The paper gives the maps, the battery equation and its time constant, the bounds, the random change and its size,
// the clipping of the sensors and the mean duration of a light. Everything else is a choice, marked "Choice:" here and
// listed on the page and in docs/PLAN.md. Where the paper is silent about the body, the light and the noise, the
// choices follow the 2000 robot (src/sim/agents/phototaxis/), which the paper presents as the starting point.

import { RandomState } from '../../core/random';
import { DetGaussian, detCos, detSin } from '../../core/detmath';
import { BODY_RADIUS, lightAtSensor, SENSOR_ANGLE } from '../phototaxis/body';

/** Number of maps (left and right sensor, each to left and right motor) and of points per map. */
export const MAPS = 4;
export const POINTS = 4;
/** The parameters that change: the y-coordinates of every map's four points, encoded in [0, 1]. */
export const PARAMS = MAPS * POINTS;
/** Index of map from sensor s (0 left, 1 right) to motor m (0 left, 1 right). */
export const mapIndex = (s: number, m: number) => 2 * s + m;

export interface BatteryConfig {
  /** Mean duration of a light ("presented on average for a time of 100") and its relative spread. */
  T: number;
  /** Choice: durations uniform within ±25% of T, as in the 2000 robot. */
  durationJitter: number;
  /** Choice: a new light appears 50 to 100 away in a random direction, with intensity 500 to 1500 (as in 2000). */
  distance: [number, number];
  intensity: [number, number];
  dt: number;
  /** Sensor values are clipped to this maximum ("clipped to a maximum of 10"), and the maps are defined on [0, this]. */
  sensorMax: number;
  /**
   * Choice: sensor noise uniform in [mean - range, mean + range] added to the light, and the result clipped to
   * [0, sensorMax]. The 2000 robot's mean of 0.25 would hold the battery near 2.5 with no light at all; in the paper's
   * Figure 6 a robot that has lost phototaxis sits near 0.6, so the noise here is centred on 0.
   */
  sensorNoiseMean: number;
  sensorNoiseRange: number;
  /** Choice: motor noise uniform in ±range added to each motor (2000's ±0.25 on a ±1 scale, here on ±10). */
  motorNoiseRange: number;
  /** Range of the maps' outputs. Choice: [-10, 10], as in the paper's Figures 5 and 8b. */
  yRange: [number, number];
  /** x-coordinates of the two inner points. Choice: fixed at a third and two thirds of the range, as in Figure 5. */
  innerX: [number, number];
  /** Battery: tau_E dE/dt = -E + charge * (S1 + S2) / 2, with tau_E = 2500 and charge 10. */
  tauE: number;
  charge: number;
  /** Choice: the battery starts empty. */
  E0: number;
  /** Bounds: change below Emin or above Emax; with soft bounds its size grows from 0 at the bound to full at E1 / E2. */
  Emin: number;
  Emax: number;
  E1: number;
  E2: number;
  soft: boolean;
  /** Standard deviation of the change per step and parameter (the paper: in [0.0005, 0.001]). */
  sigma: number;
}

export const defaultBattery: BatteryConfig = {
  T: 100,
  durationJitter: 0.25,
  distance: [50, 100],
  intensity: [500, 1500],
  dt: 0.2,
  sensorMax: 10,
  sensorNoiseMean: 0,
  sensorNoiseRange: 0.25,
  motorNoiseRange: 2.5,
  yRange: [-10, 10],
  innerX: [10 / 3, 20 / 3],
  tauE: 2500,
  charge: 10,
  E0: 0,
  // Figure 6: lower bound 3, upper bound 20; E2 = Emax + 10; E1 from the paper's range [0.1, 0.5]
  Emin: 3,
  Emax: 20,
  E1: 0.5,
  E2: 30,
  soft: true,
  sigma: 0.001,
};

/** Value at x of the piecewise-linear map through (0, y0), (x1, y1), (x2, y2), (max, y3); flat beyond the ends. */
export function mapValue(x: number, y: ArrayLike<number>, offset: number, innerX: [number, number], max: number): number {
  if (x <= 0) return y[offset];
  if (x >= max) return y[offset + 3];
  const [a, b] = innerX;
  if (x < a) return y[offset] + ((y[offset + 1] - y[offset]) * x) / a;
  if (x < b) return y[offset + 1] + ((y[offset + 2] - y[offset + 1]) * (x - a)) / (b - a);
  return y[offset + 2] + ((y[offset + 3] - y[offset + 2]) * (x - b)) / (max - b);
}

/** Scale of the random change for battery level E: 0 within bounds, 1 outside (hard), or ramping up (soft). */
export function changeScale(E: number, c: BatteryConfig): number {
  if (E >= c.Emin && E <= c.Emax) return 0;
  if (!c.soft) return 1;
  if (E < c.Emin) return E <= c.E1 ? 1 : (c.Emin - E) / (c.Emin - c.E1);
  return E >= c.E2 ? 1 : (E - c.Emax) / (c.E2 - c.Emax);
}

/** Reflect a value back into [0, 1] ("reflexion is applied if a parameter falls outside this range"). */
export function reflect(p: number): number {
  for (;;) {
    if (p < 0) p = -p;
    else if (p > 1) p = 2 - p;
    else return p;
  }
}

function streamSeed(seed: number, k: number): number {
  return 1 + ((Math.abs(Math.trunc(seed)) * 7919 + 104729 * k) % 2147483646);
}

/**
 * The robot in its world. Three RandomState streams from `seed`: the environment (initial maps, heading, then each
 * light's distance, angle, intensity and duration), the sensor and motor noise, and the random change. So the lights
 * follow the same sequence whatever the robot does, and the noise does not depend on whether the maps are changing.
 */
export class BatterySim {
  readonly cfg: BatteryConfig;
  private readonly env: RandomState;
  private readonly noise: RandomState;
  private readonly gauss: DetGaussian;
  /** The parameters in [0, 1], and the maps' y-values they encode. */
  readonly p = new Float64Array(PARAMS);
  readonly y = new Float64Array(PARAMS);

  x = 0;
  yPos = 0;
  heading = 0;
  E: number;

  sourceIndex = -1;
  sx = 0;
  sy = 0;
  intensity = 0;
  sourceSteps = 0;
  sourceStep = 0;
  /** Sensors exchanged left/right. */
  swapped = false;
  /** Exchange the sensors at every new light (Taylor's goggles on in the morning, off in the afternoon). */
  alternate = false;

  // Values of the last step (for drawing): sensor values as the maps receive them, motor outputs, change scale
  sL = 0;
  sR = 0;
  mL = 0;
  mR = 0;
  scale = 0;
  steps = 0;
  /** Steps taken with the battery out of bounds. */
  changingSteps = 0;

  constructor(cfg: BatteryConfig, seed: number) {
    this.cfg = cfg;
    this.env = new RandomState(seed);
    this.noise = new RandomState(streamSeed(seed, 1));
    const change = new RandomState(streamSeed(seed, 2));
    this.gauss = new DetGaussian((a, b) => change.uniformRandom(a, b));
    // "The robot is initialised with random mappings"
    for (let k = 0; k < PARAMS; k++) this.p[k] = this.env.uniformRandom(0, 1);
    this.decode();
    // Choice: the robot starts at the origin with a random heading
    this.heading = this.env.uniformRandom(0, 2 * Math.PI);
    this.E = cfg.E0;
  }

  get time(): number {
    return this.steps * this.cfg.dt;
  }

  distance(): number {
    return Math.hypot(this.sx - this.x, this.sy - this.yPos);
  }

  private decode(): void {
    const [lo, hi] = this.cfg.yRange;
    for (let k = 0; k < PARAMS; k++) this.y[k] = lo + (hi - lo) * this.p[k];
  }

  /** Put out the light and present a new one, relative to the robot's position. */
  nextSource(): void {
    const c = this.cfg, env = this.env;
    const d = env.uniformRandom(c.distance[0], c.distance[1]);
    const a = env.uniformRandom(0, 2 * Math.PI);
    this.intensity = env.uniformRandom(c.intensity[0], c.intensity[1]);
    const ts = env.uniformRandom((1 - c.durationJitter) * c.T, (1 + c.durationJitter) * c.T);
    this.sx = this.x + d * detCos(a);
    this.sy = this.yPos + d * detSin(a);
    this.sourceSteps = Math.max(1, Math.round(ts / c.dt));
    this.sourceStep = 0;
    this.sourceIndex++;
    if (this.alternate && this.sourceIndex > 0) this.swapped = !this.swapped;
  }

  sourceDone(): boolean {
    return this.sourceStep >= this.sourceSteps;
  }

  /** One Euler step of battery, maps and body, all from the current state. A new light is presented when one ends. */
  step(): void {
    if (this.sourceDone()) this.nextSource();
    const c = this.cfg, noise = this.noise;
    const aL = this.heading + SENSOR_ANGLE, aR = this.heading - SENSOR_ANGLE;
    const nxL = detCos(aL), nyL = detSin(aL), nxR = detCos(aR), nyR = detSin(aR);
    const lightL = lightAtSensor(this.x + BODY_RADIUS * nxL, this.yPos + BODY_RADIUS * nyL, nxL, nyL, this.sx, this.sy, this.intensity);
    const lightR = lightAtSensor(this.x + BODY_RADIUS * nxR, this.yPos + BODY_RADIUS * nyR, nxR, nyR, this.sx, this.sy, this.intensity);
    const lo = c.sensorNoiseMean - c.sensorNoiseRange, hi = c.sensorNoiseMean + c.sensorNoiseRange;
    const rawL = lightL + noise.uniformRandom(lo, hi), rawR = lightR + noise.uniformRandom(lo, hi);
    // Sensor values clipped to [0, 10]; with the sensors swapped each map receives the other sensor's value
    const atL = rawL < 0 ? 0 : rawL > c.sensorMax ? c.sensorMax : rawL, atR = rawR < 0 ? 0 : rawR > c.sensorMax ? c.sensorMax : rawR;
    const sL = this.swapped ? atR : atL, sR = this.swapped ? atL : atR;
    // "Each motor averages the signal it receives from each sensor"
    const y = this.y, ix = c.innerX, mx = c.sensorMax;
    const mL = (mapValue(sL, y, 4 * mapIndex(0, 0), ix, mx) + mapValue(sR, y, 4 * mapIndex(1, 0), ix, mx)) / 2 + noise.uniformRandom(-c.motorNoiseRange, c.motorNoiseRange);
    const mR = (mapValue(sL, y, 4 * mapIndex(0, 1), ix, mx) + mapValue(sR, y, 4 * mapIndex(1, 1), ix, mx)) / 2 + noise.uniformRandom(-c.motorNoiseRange, c.motorNoiseRange);
    // Random change while the battery is out of bounds
    const scale = changeScale(this.E, c);
    if (scale > 0) {
      const sd = c.sigma * scale;
      for (let k = 0; k < PARAMS; k++) this.p[k] = reflect(this.p[k] + this.gauss.next(0, sd));
      this.decode();
      this.changingSteps++;
    }
    // Battery, charged by the light at the sensors (S1 and S2 as clipped, before any swap: the light itself)
    this.E += (c.dt * (-this.E + (c.charge * (atL + atR)) / 2)) / c.tauE;
    // Body: wheel speeds are the motor outputs (choice), as in the 2000 robot's kinematics
    const v = (mL + mR) / 2;
    this.x += c.dt * v * detCos(this.heading);
    this.yPos += c.dt * v * detSin(this.heading);
    this.heading += (c.dt * (mR - mL)) / (2 * BODY_RADIUS);
    this.sL = sL; this.sR = sR; this.mL = mL; this.mR = mR; this.scale = scale;
    this.steps++;
    this.sourceStep++;
  }
}

/**
 * A light counts as approached when the robot comes within this distance of it. Choice: in the paper's Figure 7 the
 * robot settles about 18 from each light it approaches (where its sensors saturate), so a criterion based on ending
 * close to the light would miss them.
 */
export const APPROACH = 25;

export interface BatteryRunOptions {
  sources: number;
  /** Swap the sensors when this light appears (0-based). */
  swapAt?: number;
  /** Swap the sensors at every light after this one (0-based): the first exchange is at the next light. */
  alternateFrom?: number;
  /** Record one sample per this many time units (0: none). */
  recordEvery?: number;
}

export interface BatteryRun {
  /** Per light: mean battery level, closest approach, and whether it came within APPROACH of the light. */
  meanE: Float32Array;
  closest: Float32Array;
  approached: Uint8Array;
  /** Samples: time, battery level, distance, and the 16 map values (row per sample). */
  t: Float64Array;
  E: Float32Array;
  dist: Float32Array;
  maps: Float32Array;
  /** Fraction of the run with the battery out of bounds. */
  changing: number;
}

/** A whole run, for experiments and tests. */
export function runBattery(cfg: BatteryConfig, seed: number, o: BatteryRunOptions): BatteryRun {
  const sim = new BatterySim(cfg, seed);
  const meanE = new Float32Array(o.sources), closest = new Float32Array(o.sources), approached = new Uint8Array(o.sources);
  const every = o.recordEvery ? Math.max(1, Math.round(o.recordEvery / cfg.dt)) : 0;
  const t: number[] = [], E: number[] = [], dist: number[] = [], maps: number[] = [];
  for (let s = 0; s < o.sources; s++) {
    sim.nextSource();
    if (o.swapAt === s) sim.swapped = !sim.swapped;
    if (o.alternateFrom === s) { sim.alternate = true; }
    let sum = 0, n = 0, near = Infinity;
    while (!sim.sourceDone()) {
      sim.step();
      sum += sim.E; n++;
      const d = sim.distance(); if (d < near) near = d;
      if (every && sim.steps % every === 0) {
        t.push(sim.time); E.push(sim.E); dist.push(sim.distance());
        for (let k = 0; k < PARAMS; k++) maps.push(sim.y[k]);
      }
    }
    meanE[s] = sum / n;
    closest[s] = near;
    approached[s] = near < APPROACH ? 1 : 0;
  }
  return { meanE, closest, approached, t: Float64Array.from(t), E: Float32Array.from(E), dist: Float32Array.from(dist), maps: Float32Array.from(maps), changing: sim.changingSteps / sim.steps };
}

/** Lights in a row with the mean battery level above the lower bound that count as settled. */
export const SETTLE = 500;

/** First light at or after `from` (counted from `from`) that starts SETTLE lights with mean battery above Emin; -1: none. */
export function settledAt(meanE: ArrayLike<number>, from: number, to: number, Emin: number): number {
  let run = 0;
  for (let s = from; s < to; s++) {
    run = meanE[s] > Emin ? run + 1 : 0;
    if (run >= SETTLE) return s - SETTLE + 1 - from;
  }
  return -1;
}

