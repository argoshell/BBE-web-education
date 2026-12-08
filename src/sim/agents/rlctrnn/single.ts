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
    this.perf = -Math.abs(this.value - this.target);
    // The running average starts at the first performance (so the first reward is 0)
    if (Number.isNaN(this.avg)) this.avg = this.perf;
    const r = reward ?? this.perf - this.avg;
    this.avg = this.avg * (1 - this.rate) + this.rate * this.perf;
    this.reward = r;
    this.net.reward(r);
    this.t += dt;
  }
}

/**
 * The hot-or-cold game: the same single weight, but the reader sets the wobble's size; the center still moves by the
 * rule (eq. 5). Won by holding the center within `tolerance` of the hidden target with a wobble below `tolerance`
 * for `hold` seconds.
 */
export class HotColdGame {
  readonly learner: SingleLearner;
  target: number; tolerance: number; hold: number;
  /** Smoothed reward, for a readable warmer/colder signal (the rule itself uses the raw reward). */
  signal = 0;
  held = 0;
  won = false;
  constructor(target: number, seed = 1, tolerance = 0.5, hold = 2) {
    this.target = target; this.tolerance = tolerance; this.hold = hold;
    // The center moves 10x more slowly than in the automatic figure, at a pace a person can steer
    this.learner = new SingleLearner(target, 0, seed, 0.02, { convRate: 0, initAmp: 1, learnRate: 0.002 });
  }
  /** Advance by dt with the reader's wobble size. */
  step(amp: number, dt = 0.01) {
    const l = this.learner;
    l.net.amp = Math.max(0, Math.min(l.net.p.maxAmp, amp));
    l.step(dt);
    this.signal += (l.reward - this.signal) * 0.03;
    const close = Math.abs(l.center - this.target) < this.tolerance && l.net.amp < this.tolerance;
    this.held = close ? this.held + dt : 0;
    if (this.held >= this.hold) this.won = true;
  }
}
