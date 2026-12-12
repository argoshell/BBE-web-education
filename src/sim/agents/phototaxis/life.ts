// A robot's life stepped one Euler step at a time, for the live figures of the homeostatic-adaptation explorable.
// The order of operations is that of runLifetime (experiments.ts): at every change of source, waiting disruptions are
// applied and then the new source is presented, so a life with the same seed and the same disruption at the same
// time reproduces an experiment exactly. Also the single-synapse demonstration of plastic facilitation.

import { detExp } from '../../core/detmath';
import { ADAPTED_RUN, applyDisruption, isHeld, type Disruption } from './experiments';
import { ML, MR, NEURONS, PhotoSim, type RobotParams, type SourceSummary, type WorldConfig } from './model';
import { PlasticNetwork, type Rule } from './network';

/** Time units per sample of the life series. */
export const LIFE_WINDOW = 10;
/** Steps of the robot's path kept for drawing. */
export const TRAIL_STEPS = 600;

export interface AppliedDisruption { source: number; time: number; disruption: Disruption }

/** The first run of ADAPTED_RUN held sources after the latest disruption. */
export interface Recovery { source: number; time: number; after: number }

export class PhotoLife {
  readonly sim: PhotoSim;
  /** Applied at the next change of source. */
  pending: Disruption | null = null;
  /** Applied at the first change of source at or after `auto.at` (as the experiments do). */
  auto: { at: number; disruption: Disruption; done: boolean } | null;
  readonly sources: SourceSummary[] = [];
  readonly applied: AppliedDisruption[] = [];
  /** Run of held sources in a row since the latest disruption, and the recovery once the run reaches ADAPTED_RUN. */
  streak = 0;
  recovery: Recovery | null = null;

  // ---- series, one sample per LIFE_WINDOW time units: time at the end of the window, largest distance to the
  // source within it, mean fraction of neurons in bounds, and the weights into the two motor neurons at its end
  readonly t: number[] = [];
  readonly maxDist: number[] = [];
  readonly homeo: number[] = [];
  /** motorW[k] holds weight from (k % 8) into motor neuron (k < 8 ? ML : MR). */
  readonly motorW: number[][] = Array.from({ length: 2 * NEURONS }, () => []);
  private readonly windowSteps: number;
  private inWindow = 0;
  private dMax = 0;
  private hSum = 0;

  // ---- recent path (ring buffer of positions)
  readonly trailX = new Float64Array(TRAIL_STEPS);
  readonly trailY = new Float64Array(TRAIL_STEPS);
  trailLen = 0;
  trailHead = 0;

  constructor(robot: RobotParams, world: WorldConfig, seed: number, auto?: { at: number; disruption: Disruption }) {
    this.sim = new PhotoSim(robot, world, seed);
    this.auto = auto ? { ...auto, done: false } : null;
    this.windowSteps = Math.max(1, Math.round(LIFE_WINDOW / world.dt));
  }

  get time(): number { return this.sim.time; }

  /** The disruption in force since the latest change: is the robot's vision swapped, is it still plastic, etc. */
  get latest(): AppliedDisruption | null { return this.applied.length ? this.applied[this.applied.length - 1] : null; }

  private endSource(): void {
    const s = this.sim.summary();
    this.sources.push(s);
    if (!this.applied.length || this.recovery) return;
    this.streak = isHeld(s) ? this.streak + 1 : 0;
    if (this.streak === ADAPTED_RUN) {
      const first = this.sources[this.sources.length - ADAPTED_RUN];
      this.recovery = { source: first.index, time: first.t0, after: first.t0 - this.latest!.time };
    }
  }

  private apply(d: Disruption): void {
    applyDisruption(this.sim, d);
    this.applied.push({ source: this.sim.sourceIndex + 1, time: this.sim.time, disruption: d });
    this.streak = 0;
    this.recovery = null;
  }

  /** One Euler step; a change of source first when the current one has run its time. */
  step(): void {
    const sim = this.sim;
    if (sim.sourceDone()) {
      if (sim.sourceIndex >= 0) this.endSource();
      if (this.auto && !this.auto.done && sim.time >= this.auto.at) { this.auto.done = true; this.apply(this.auto.disruption); }
      if (this.pending) { const d = this.pending; this.pending = null; this.apply(d); }
      sim.nextSource();
    }
    sim.step();
    // Path
    this.trailX[this.trailHead] = sim.x; this.trailY[this.trailHead] = sim.y;
    this.trailHead = (this.trailHead + 1) % TRAIL_STEPS;
    if (this.trailLen < TRAIL_STEPS) this.trailLen++;
    // Series
    if (sim.dist > this.dMax) this.dMax = sim.dist;
    this.hSum += sim.net.homeostaticCount();
    if (++this.inWindow === this.windowSteps) {
      this.t.push(sim.time); this.maxDist.push(this.dMax); this.homeo.push(this.hSum / (this.windowSteps * NEURONS));
      const w = sim.net.w;
      for (let k = 0; k < NEURONS; k++) { this.motorW[k].push(w[k * NEURONS + ML]); this.motorW[NEURONS + k].push(w[k * NEURONS + MR]); }
      this.inWindow = 0; this.dMax = 0; this.hSum = 0;
    }
  }

  /** Held sources among the last n completed ones. */
  heldOfLast(n: number): { held: number; of: number } {
    const from = Math.max(0, this.sources.length - n);
    let held = 0;
    for (let k = from; k < this.sources.length; k++) if (isHeld(this.sources[k])) held++;
    return { held, of: this.sources.length - from };
  }
}

// ------------------------------------------------------------------ one synapse

/**
 * Two neurons and one plastic synapse, for showing plastic facilitation at work. Neuron 1 fires steadily: its bias of
 * 2 puts it exactly at the upper bound, where it facilitates nothing (and none of its incoming weights can change).
 * Neuron 2 receives the input I and the plastic connection w from neuron 1, with the given rule and rate. Its cell
 * potential settles at y = w z1 + I, so whether it is in bounds depends on I and on w.
 */
export const SYN_PRE_BIAS = 2;
export const synPreRate = 1 / (1 + detExp(-SYN_PRE_BIAS));

export function synapseNet(input: number, rule: Rule, eta: number, w0: number): PlasticNetwork {
  const net = new PlasticNetwork({ size: 2, taus: [1, 1], biases: [SYN_PRE_BIAS, 0], weights: [0, w0, 0, 0], etas: [0, eta, 0, 0], rules: [3, rule, 3, 3] });
  net.input[1] = input;
  // Start at rest for the initial weight
  net.y[1] = w0 * synPreRate + input;
  net.refresh();
  return net;
}

/** The weight of the plastic synapse. */
export const synWeight = (net: PlasticNetwork) => net.w[1];
