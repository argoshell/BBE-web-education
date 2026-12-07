// The rhythmic pattern generation task of Yoder et al. (2022), ported from jason/simple_oscillator_task.py
// (SimpleOscillatorTask.simulate with its default performance and reward functions), plus two options the paper
// describes that the published code doesn't have: a transient period before learning starts, and a sliding-window
// running average (eq. 9) in place of the code's exponential one.
//
// Performance (eq. 7): P(t) = sum_j |o_j(t) - o_j(t')| / N, minus a small constant `perfBias` in the code.
// Reward: R(t) = P(t) - Pr(t), the performance now minus its running average ("how much better it is currently
// doing than it has recently done"). The paper's eq. (8) prints the difference the other way round; the code and the
// text agree on this sign.

import { aranged, RlCtrnn } from './model';

export interface TaskParams {
  /** Simulated time, step size. */
  duration: number; dt: number;
  /** Stop when the fluctuation amplitude falls below epsilon. */
  stopAtConvergence: boolean; epsilon: number;
  /** Exponential running average: Pr <- Pr (1 - rate) + rate P (the code's). */
  updateRate: number;
  /** Subtracted from every performance (the code's performance_bias). */
  perfBias: number;
  /** If > 0, the running average is instead the mean of the last `window` performances (the paper's eq. 9). */
  window: number;
  /** Time before any reward is given (the paper's 100 s for transients to die away); 0 in the code. */
  transient: number;
}

export const defaultTaskParams: TaskParams = { duration: 500, dt: 0.01, stopAtConvergence: true, epsilon: 0.05, updateRate: 0.03, perfBias: 0.05, window: 0, transient: 0 };

export interface TaskSample { t: number; perf: number; avg: number; reward: number; amp: number }

/** Steps the task one dt at a time, so it can run live in the page as well as in batch. */
export class OscillatorTask {
  readonly net: RlCtrnn;
  readonly p: TaskParams;
  k = 0;
  t = 0;
  perf = 0; avg = 0; rewardNow = 0;
  done = false;
  private last: Float64Array;
  private buf: number[] = [];
  private bufSum = 0;

  constructor(net: RlCtrnn, p: Partial<TaskParams> = {}) {
    this.net = net; this.p = { ...defaultTaskParams, ...p };
    net.initializeState(new Float64Array(net.n));
    this.last = Float64Array.from(net.outputs);
  }

  /** One step of SimpleOscillatorTask.simulate. */
  step(): void {
    const net = this.net, p = this.p, n = net.n;
    net.step(p.dt);
    let s = 0;
    for (let i = 0; i < n; i++) s += Math.abs(net.outputs[i] - this.last[i]);
    const perf = s / n - p.perfBias;
    let prev: number, avg: number;
    if (p.window > 0) {
      prev = this.buf.length ? this.bufSum / this.buf.length : 0;
      this.buf.push(perf); this.bufSum += perf;
      if (this.buf.length > p.window) this.bufSum -= this.buf.shift()!;
      avg = this.bufSum / this.buf.length;
    } else {
      prev = this.avg;
      avg = this.avg * (1 - p.updateRate) + p.updateRate * perf;
    }
    const reward = this.t >= p.transient ? perf - prev : 0;
    net.reward(reward);
    this.last.set(net.outputs);
    this.perf = perf; this.avg = avg; this.rewardNow = reward;
    this.k++;
    this.t += p.dt;
    if ((p.stopAtConvergence && net.amp < p.epsilon) || this.k >= this.totalSteps) this.done = true;
  }

  get totalSteps(): number { return aranged(this.p.duration, this.p.dt); }

  sample(): TaskSample { return { t: this.t, perf: this.perf, avg: this.avg, reward: this.rewardNow, amp: this.net.amp }; }
}

export interface LearnRun {
  t: number[]; avg: number[]; amp: number[]; perf: number[];
  /** Weight centers (and biases) every sample, row-major by source. */
  w: number[][]; b: number[][];
  /** Effective (fluctuating) weights every sample. */
  wf: number[][];
  o: number[][];
  steps: number;
}

/** Run a task to the end, recording every `every` steps. */
export function runTask(task: OscillatorTask, every = 100): LearnRun {
  const net = task.net, n = net.n;
  const out: LearnRun = { t: [], avg: [], amp: [], perf: [], w: [], b: [], wf: [], o: Array.from({ length: n }, () => []), steps: 0 };
  const total = task.totalSteps;
  while (!task.done && task.k < total) {
    task.step();
    if (task.k % every === 0 || task.done) {
      out.t.push(task.t); out.avg.push(task.avg); out.amp.push(net.amp); out.perf.push(task.perf);
      out.w.push(Array.from(net.weights)); out.b.push(Array.from(net.biases));
      out.wf.push(Array.from({ length: n * n }, (_, k) => net.effectiveWeight(k)));
      for (let i = 0; i < n; i++) out.o[i].push(net.outputs[i]);
    }
  }
  out.steps = task.k;
  return out;
}
