// Experiments for the RL-CTRNN explorable (src/ui/explore/rlctrnn), after Yoder et al. (2022): starting points
// perturbed from an evolved oscillator (the code's run_perturb_experiment), learning curves, and the two baselines
// the paper compares against, a random walk and a hill climber through weight space (Section 2.4; they aren't in the
// published code, so they follow the paper's description).

import { NpRandom } from '../../core/npRandom';
import { outputChange, RlCtrnn, type Circuit, type RlParams } from './model';
import { OscillatorTask, type TaskParams } from './task';
import solutions from './solutions.json';

/** The evolved 2-neuron oscillator the paper's experiments perturb (seed 0 of the code's evolved solutions). */
export const START2 = solutions.start2 as Circuit;
export const BEST: Record<number, Circuit> = Object.fromEntries(Object.values(solutions.best).map((c) => [c.n, c as Circuit]));

/** Settings of the published code's perturb-and-recover experiment (jason/xp_perturb_and_recover.py), weights only. */
export const CODE_NET: Partial<RlParams> = { initAmp: 1, maxAmp: 10, periodMin: 2, periodMax: 10, convRate: 0.1, learnRate: 1, gaussian: true };
export const CODE_TASK: Partial<TaskParams> = { dt: 0.01, stopAtConvergence: true, epsilon: 0.05, updateRate: 0.03, perfBias: 0.05 };
/**
 * Settings under which the fluctuations shrink to nothing as the circuit improves, as in the paper's Figs. 1-2: a
 * larger initial amplitude (the paper's 4), a 100 s wait for transients, and a slower running average (~1000 steps,
 * as in the code's learning from scratch). With the code's ~33-step average the summed reward is too small to bring
 * the amplitude down, so learning never stops (see the explorable).
 */
export const SETTLE_NET: Partial<RlParams> = { ...CODE_NET, initAmp: 4, convRate: 0.1 };
export const SETTLE_TASK: Partial<TaskParams> = { ...CODE_TASK, updateRate: 0.001, perfBias: 0.005, transient: 100 };
export type Regime = 'explore' | 'settle';
export const REGIMES: Record<Regime, { net: Partial<RlParams>; task: Partial<TaskParams> }> = { explore: { net: CODE_NET, task: CODE_TASK }, settle: { net: SETTLE_NET, task: SETTLE_TASK } };
/** Settings of the code's learning from scratch (jason/xp_discovery_from_scratch_rlctrnn.py): weights and biases fluctuate. */
export const SCRATCH_NET: Partial<RlParams> = { initAmp: 1, maxAmp: 32, periodMin: 4, periodMax: 8, convRate: 0.03, learnRate: 1, gaussian: false, biasInitAmp: 1, biasMaxAmp: 32, biasPeriodMin: 4, biasPeriodMax: 8, biasConvRate: 0.03 };
export const SCRATCH_TASK: Partial<TaskParams> = { dt: 0.01, stopAtConvergence: false, updateRate: 0.001, perfBias: 0.005 };

export const distance = (a: ArrayLike<number>, b: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };

/** run_perturb_experiment: move the weights a distance 4 * jump along a random direction (drawn from rng seeded with `seed`), clipped to ±16. */
export function perturbed(base: Circuit, seed: number, jump: number, rng = new NpRandom(seed)): Circuit {
  rng.seed(seed);
  const n2 = base.n * base.n, v = Array.from({ length: n2 }, () => rng.uniform(-1, 1));
  let ss = 0; for (const x of v) ss += x ** 2;
  const norm = Math.sqrt(ss);
  return { ...base, weights: base.weights.map((w, k) => Math.min(16, Math.max(-16, w + ((2 * 2 * v[k]) / norm) * jump))) };
}

/** A circuit with given weights and the evolved solution's biases. */
export const withWeights = (base: Circuit, weights: number[]): Circuit => ({ ...base, weights });

export interface Curve { t: number[]; fit: number[] }
export interface RlCurve extends Curve { amp: number[]; avg: number[]; w: number[][]; end: number; converged: boolean }

/**
 * Learn with the RL rule from `start`, measuring the 10 s fitness of the weight centers every `every` time units.
 * `seed` seeds the fluctuation periods (numpy's generator, as the code does after perturbing).
 */
export function rlCurve(start: Circuit, seed: number, opts: { net?: Partial<RlParams>; task?: Partial<TaskParams>; duration: number; every: number }): RlCurve {
  const rng = new NpRandom(seed);
  const net = new RlCtrnn(start.n, { ...CODE_NET, ...opts.net }, rng);
  net.setCircuit(start);
  const task = new OscillatorTask(net, { ...CODE_TASK, ...opts.task, duration: opts.duration });
  const out: RlCurve = { t: [0], fit: [outputChange(start)], amp: [net.amp], avg: [0], w: [Array.from(start.weights)], end: 0, converged: false };
  // Sample on a fixed grid of times; after convergence the circuit no longer changes, so its values carry on
  const per = Math.round(opts.every / task.p.dt), samples = Math.round(opts.duration / opts.every);
  let fit = out.fit[0];
  for (let j = 1; j <= samples; j++) {
    while (!task.done && task.k < j * per) task.step();
    if (!task.done || task.k === j * per || out.end === 0) {
      fit = outputChange(net.circuit());
      if (task.done && out.end === 0) { out.end = task.k * task.p.dt; out.converged = task.k < task.totalSteps; }
    }
    out.t.push(j * opts.every); out.fit.push(fit); out.amp.push(net.amp); out.avg.push(task.avg); out.w.push(Array.from(net.weights));
  }
  if (out.end === 0) out.end = task.k * task.p.dt;
  return out;
}

/**
 * The paper's baselines: every iteration adds a uniform random step in [-mutation, mutation] to each weight and
 * evaluates the new circuit for 10 s. The random walker always moves and reports the best fitness it has met; the
 * hill climber moves only if the new circuit does at least as well. Time counts 10 s per evaluation.
 */
export function searchCurve(kind: 'hill' | 'walk', start: Circuit, seed: number, opts: { mutation: number; duration: number; evalTime?: number }): Curve {
  const rng = new NpRandom(seed), T = opts.evalTime ?? 10;
  let cur = start, curFit = outputChange(start, { duration: T }), best = curFit;
  const out: Curve = { t: [0], fit: [curFit] };
  for (let t = T; t <= opts.duration + 1e-9; t += T) {
    const cand = { ...cur, weights: cur.weights.map((w) => Math.min(16, Math.max(-16, w + rng.uniform(-opts.mutation, opts.mutation)))) };
    const f = outputChange(cand, { duration: T });
    if (kind === 'walk') { cur = cand; curFit = f; best = Math.max(best, f); }
    else if (f >= curFit) { cur = cand; curFit = f; best = f; }
    out.t.push(t); out.fit.push(best);
  }
  return out;
}

/** Mean of curves sampled at the same times. */
export function meanCurve(cs: Curve[]): Curve {
  const t = cs[0].t;
  return { t, fit: t.map((_, k) => cs.reduce((s, c) => s + c.fit[Math.min(k, c.fit.length - 1)], 0) / cs.length) };
}

/** One learning run sampled every second (for the weight-space figure): centers, fluctuating weights, amplitude, running performance. */
export function learnPath(start: Circuit, seed: number, duration: number, net: Partial<RlParams> = {}, taskP: Partial<TaskParams> = {}) {
  const rl = new RlCtrnn(start.n, { ...CODE_NET, ...net }, new NpRandom(seed));
  rl.setCircuit(start);
  const task = new OscillatorTask(rl, { ...CODE_TASK, ...taskP, duration });
  const n2 = start.n * start.n;
  const out = { t: [0], w: [Array.from(start.weights)], wf: [Array.from(start.weights)], amp: [rl.amp], avg: [0], end: duration, converged: false };
  while (!task.done) {
    task.step();
    if (task.k % 25 === 0 || task.done) {
      out.t.push(task.k * task.p.dt); out.w.push(Array.from(rl.weights)); out.wf.push(Array.from({ length: n2 }, (_, q) => rl.effectiveWeight(q)));
      out.amp.push(rl.amp); out.avg.push(task.avg);
    }
  }
  out.end = task.k * task.p.dt; out.converged = task.k < task.totalSteps;
  return out;
}
export type LearnPath = ReturnType<typeof learnPath>;

/**
 * A slice of the fitness landscape of a 2-neuron circuit: vary two weights (indices a, b) over [-16, 16], others
 * fixed; fitness is the 10 s output change, or the change over 50 s after 250 s of transients (the paper's Fig. 4).
 */
export function landscape(base: Circuit, a: number, b: number, size: number, transients: boolean): number[][] {
  const vals = Array.from({ length: size }, (_, k) => -16 + (32 * k) / (size - 1));
  return vals.map((vb) => vals.map((va) => {
    const w = [...base.weights]; w[a] = va; w[b] = vb;
    return transients ? outputChange({ ...base, weights: w }, { transient: 250, duration: 50 }) : outputChange({ ...base, weights: w });
  }));
}
