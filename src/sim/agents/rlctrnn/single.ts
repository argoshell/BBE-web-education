// One fluctuating parameter learning with Wei & Webb's rule, for the explorable's first figure: a single weight of
// an RlCtrnn (the same code as the networks) whose performance is how close its current, fluctuating value is to a
// target, P = -|w(t) - target|, with reward R = P - (running average of P), as in the oscillation task.

import { NpRandom } from '../../core/npRandom';
import { RlCtrnn, type RlParams } from './model';

export const SINGLE_PARAMS: Partial<RlParams> = { weightRange: 16, initAmp: 2, maxAmp: 4, periodMin: 2, periodMax: 4, convRate: 0.0017, learnRate: 0.02, gaussian: false };

export class SingleLearner {
  readonly net: RlCtrnn;
  avg = NaN; perf = 0; reward = 0; t = 0;
  target: number;
  /** Rate of the running average of performance. */
  rate: number;
  /** Performance as a function of the weight's current value; by default -|w - target|. */
  landscape: ((w: number) => number) | null = null;
  constructor(target: number, start = 0, seed = 1, rate = 0.02, p: Partial<RlParams> = {}) {
    this.target = target; this.rate = rate;
    this.net = new RlCtrnn(1, { ...SINGLE_PARAMS, ...p }, new NpRandom(seed));
    this.net.weights[0] = start;
    this.net.initializeState([0]);
  }
  get center() { return this.net.weights[0]; }
  get value() { return this.net.effectiveWeight(0); }
  get amp() { return this.net.amp; }
  /** Advance the fluctuation by dt, then reward. `reward` overrides the task's reward (for the manual buttons). */
  step(dt = 0.01, reward?: number) {
    this.net.step(dt);
    this.perf = this.landscape ? this.landscape(this.value) : -Math.abs(this.value - this.target);
    // The running average starts at the first performance (so the first reward is 0)
    if (Number.isNaN(this.avg)) this.avg = this.perf;
    const r = reward ?? this.perf - this.avg;
    this.avg = this.avg * (1 - this.rate) + this.rate * this.perf;
    this.reward = r;
    this.net.reward(r);
    this.t += dt;
  }
}

const tri = (w: number, c: number, halfWidth: number, h: number) => h * Math.max(0, 1 - Math.abs(w - c) / halfWidth);

/**
 * The game's landscape: flat around the start (0), a broad, gentle decoy hill, and a narrow, tall peak (the target)
 * on the decoy's near flank. A wide wobble blurs the peak away and the weight climbs past it toward the decoy; a narrow
 * one feels nothing on the flat. Peak: half-width 0.8, height 2.5; decoy: 4 beyond the peak, height 1.5, its foot 2
 * from the start, so the ground is flat within 2 of the start on every board.
 */
export function decoyLandscape(peak: number) {
  const decoy = peak + Math.sign(peak) * 4, half = Math.abs(decoy) - 2;
  return { peak, decoy, perf: (w: number) => tri(w, decoy, half, 1.5) + tri(w, peak, 0.8, 2.5) };
}

/**
 * The hot-or-cold game: the same single weight on the decoy-and-peak landscape, but the reader sets the wobble's
 * size; the center still moves by the rule (eq. 5). Won by holding the center within `tolerance` of the peak with a
 * wobble below `tolerance` for `hold` seconds. With `rule` given, the rule sets the wobble's size too (eq. 6), from
 * those settings, and the reader only watches.
 */
export interface GameRule { initAmp: number; convRate: number; learnRate: number }

export class HotColdGame {
  readonly learner: SingleLearner;
  target: number; tolerance: number; hold: number;
  readonly decoy: number;
  /** Smoothed reward, for a readable warmer/colder signal (the rule itself uses the raw reward). */
  signal = 0;
  held = 0;
  won = false;
  readonly rule: GameRule | null;
  constructor(target: number, seed = 1, tolerance = 0.5, hold = 2, rule: GameRule | null = null) {
    this.target = target; this.tolerance = tolerance; this.hold = hold; this.rule = rule;
    const land = decoyLandscape(target);
    this.decoy = land.decoy;
    // The center moves more slowly than in the automatic figure, at a pace a person can steer
    this.learner = new SingleLearner(target, 0, seed, 0.02, rule ?? { convRate: 0, initAmp: 1, learnRate: 0.012 });
    this.learner.landscape = land.perf;
  }
  /** Advance by dt with the reader's wobble size (ignored when the rule sets it). */
  step(amp: number, dt = 0.01) {
    const l = this.learner;
    if (!this.rule) l.net.amp = Math.max(0, Math.min(l.net.p.maxAmp, amp));
    l.step(dt);
    this.signal += (l.reward - this.signal) * 0.03;
    const close = Math.abs(l.center - this.target) < this.tolerance && l.net.amp < this.tolerance;
    this.held = close ? this.held + dt : 0;
    if (this.held >= this.hold) this.won = true;
  }
}
