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
