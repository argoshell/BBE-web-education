// The RL-CTRNN port (src/sim/agents/rlctrnn) against the original Python (github.com/jasonayoder/RL_CTRNN), from
// tests/fixtures/rlctrnn.json written by native/harness/rlctrnn_harness.py.
import { describe, expect, it } from 'vitest';
import fx from './fixtures/rlctrnn.json';
import { NpRandom } from '../src/sim/core/npRandom';
import { circuitTrace, outputChange, RlCtrnn, type Circuit } from '../src/sim/agents/rlctrnn/model';
import { OscillatorTask, runTask } from '../src/sim/agents/rlctrnn/task';
import { SCRATCH_NET, SCRATCH_TASK } from '../src/sim/agents/rlctrnn/explore';
import solutions from '../src/sim/agents/rlctrnn/solutions.json';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-12, Math.abs(b));
const fromNormalized = (n: number, g: number[]): Circuit => ({ n, weights: g.slice(0, n * n).map((x) => x * 16), biases: g.slice(n * n, n * n + n).map((x) => x * 16), taus: new Array(n).fill(1) });

describe('numpy legacy random generator', () => {
  it('draws the same numbers as numpy', () => {
    const r = new NpRandom(0);
    expect(fx.rng.sample.map(() => r.randomSample())).toEqual(fx.rng.sample);
    r.seed(7); expect(fx.rng.uniform.flat().map(() => r.uniform(-16, 16))).toEqual(fx.rng.uniform.flat());
    r.seed(3); expect(fx.rng.normal.map(() => r.normal(6, 1))).toEqual(fx.rng.normal);
    r.seed(4294967295); expect(fx.rng.bigSeed.map(() => r.randomSample())).toEqual(fx.rng.bigSeed);
  });
});

describe('fitness (average output change)', () => {
  it('matches the original for the evolved solutions, with and without transients', () => {
    for (const row of fx.fitness) {
      const c = fromNormalized(row.n, row.params);
      expect(rel(outputChange(c), row.fit)).toBeLessThan(1e-9);
      expect(rel(outputChange(c, { transient: 250, duration: 50 }), row.fitNoTransient)).toBeLessThan(1e-8);
    }
  });
  it('the plotted trace of a circuit is the trajectory the fitness measures', () => {
    // The fitness is the summed change of the outputs over 1000 steps of 0.01 from rest (outputs σ(θ)), per neuron and
    // time unit; the trace of the same 10 s, kept every step, must add up to the original's number
    for (const row of fx.fitness.filter((r) => r.n <= 3)) {
      const c = fromNormalized(row.n, row.params), tr = circuitTrace(c, 10, 1);
      expect(tr.t.slice(0, 3)).toEqual([0, 0.01, 0.02]);
      // As many steps as the fitness takes, not one more
      expect(tr.t).toHaveLength(1000);
      expect(tr.o[0]).toHaveLength(1000);
      let change = 0;
      for (let i = 0; i < c.n; i++) {
        let past = 1 / (1 + Math.exp(-c.biases[i]));
        for (let k = 0; k < 1000; k++) { change += Math.abs(tr.o[i][k] - past); past = tr.o[i][k]; }
      }
      expect(rel(change / c.n / 10, row.fit)).toBeLessThan(1e-9);
      // Kept every fifth step, it holds every fifth of those rows
      const coarse = circuitTrace(c, 10);
      expect(coarse.o[0].slice(0, 200)).toEqual(tr.o[0].filter((_, k) => k % 5 === 0).slice(0, 200));
      expect(coarse.t[1]).toBeCloseTo(0.05, 12);
    }
  });

  it('the solutions file holds the same circuits', () => {
    const s = solutions.start2;
    const f = fx.fitness.find((r) => r.n === 2 && r.seed === 0)!;
    expect(rel(outputChange(s), f.fit)).toBeLessThan(1e-12);
  });
});

type Rec = typeof fx.recoverShort;

/** The perturbation of run_perturb_experiment, consuming the seeded generator as the original does. */
function perturbed(seed: number, jump: number, rng: NpRandom): Circuit {
  rng.seed(seed);
  const s = solutions.start2, v = Array.from({ length: 4 }, () => rng.uniform(-1, 1));
  let ss = 0; for (const x of v) ss += x ** 2;
  const norm = Math.sqrt(ss);
  return { ...s, weights: s.weights.map((w, k) => Math.min(16, Math.max(-16, w + ((2 * 2 * v[k]) / norm) * jump))) };
}

function recover(rec: Rec) {
  const rng = new NpRandom(0);
  const start = perturbed(rec.seed, rec.jump, rng);
  const bias = rec.biasFlux;
  const net = new RlCtrnn(2, { initAmp: 1, maxAmp: 10, periodMin: 2, periodMax: 10, convRate: 0.1, learnRate: 1, gaussian: rec.gaussian,
    biasInitAmp: bias ? 1 : 0, biasMaxAmp: bias ? 10 : 0, biasPeriodMin: 2, biasPeriodMax: 10, biasConvRate: 0.1 }, rng);
  net.setCircuit(start);
  const task = new OscillatorTask(net, { duration: rec.duration, dt: 0.01, stopAtConvergence: true, epsilon: 0.05, updateRate: rec.updateRate, perfBias: rec.perfBias });
  return { start, net, task };
}

function compareTrace(rec: Rec, steps: number) {
  const { start, net, task } = recover(rec);
  expect(start.weights.map((w, k) => rel(w, rec.startW[k])).every((e) => e < 1e-12)).toBe(true);
  let worst = 0;
  for (let k = 0; k < steps; k++) {
    task.step();
    if (k % rec.every !== 0) continue;
    const r = k / rec.every;
    worst = Math.max(worst, ...Array.from(net.outputs, (o, i) => Math.abs(o - rec.o[r][i])), ...Array.from(net.weights, (w, i) => Math.abs(w - rec.w[r][i])),
      ...Array.from(net.biases, (b, i) => Math.abs(b - rec.b[r][i])), Math.abs(net.amp - rec.amp[r]), Math.abs(task.rewardNow - rec.reward[r]), Math.abs(task.avg - rec.avg[r]));
  }
  return worst;
}

describe('learning: the perturb-and-recover experiment', () => {
  it('follows the original step by step for 10 s (Gaussian periods, fluctuating biases)', () => {
    expect(compareTrace(fx.recoverShort, fx.recoverShort.steps)).toBeLessThan(1e-9);
  });
  it('and with uniform periods', () => {
    expect(compareTrace(fx.recoverUniform, fx.recoverUniform.steps)).toBeLessThan(1e-9);
  });
  it('runTask keeps the run as the original logs it: every step of the 10 s recovery', () => {
    const rec = fx.recoverShort, { net, task } = recover(rec);
    const run = runTask(task, 1);
    expect(run.steps).toBe(rec.steps);
    expect(run.t).toHaveLength(rec.steps);
    let worst = 0;
    for (let r = 0; r < rec.steps; r++) {
      // The original logs the time before each step; the run's rows carry the time after it
      worst = Math.max(worst, Math.abs(run.t[r] - (rec.t[r] + 0.01)), Math.abs(run.avg[r] - rec.avg[r]), Math.abs(run.amp[r] - rec.amp[r]), Math.abs(run.perf[r] - rec.perf[r]),
        ...run.w[r].map((w, i) => Math.abs(w - rec.w[r][i])), ...run.b[r].map((b, i) => Math.abs(b - rec.b[r][i])), ...run.o.map((o, i) => Math.abs(o[r] - rec.o[r][i])));
      // The weights the neurons feel swing around the centers by no more than the fluctuation amplitude
      for (let k = 0; k < 4; k++) expect(Math.abs(run.wf[r][k] - run.w[r][k])).toBeLessThanOrEqual(run.amp[r] + 1e-12);
    }
    expect(worst).toBeLessThan(1e-9);
    expect(run.wf.some((wf, r) => Math.abs(wf[0] - run.w[r][0]) > 0.5)).toBe(true);
    expect(Array.from(net.weights)).toEqual(run.w[rec.steps - 1]);
  });

  it('runTask, kept every 100 steps, has one row per 100 steps and ends where the original does', () => {
    const rec = fx.recoverLong, { task } = recover(rec);
    const run = runTask(task, 100);
    expect(run.steps).toBe(rec.steps);
    expect(run.t).toHaveLength(rec.steps / 100);
    expect(run.t[0]).toBeCloseTo(1, 9);
    expect(run.t[run.t.length - 1]).toBeCloseTo(rec.duration, 6);
    expect(Math.max(...run.w[run.w.length - 1].map((w, i) => Math.abs(w - rec.finalW[i])))).toBeLessThan(1e-6);
    expect(Math.max(...run.b[run.b.length - 1].map((b, i) => Math.abs(b - rec.finalB[i])))).toBeLessThan(1e-6);
    expect(Math.abs(run.amp[run.amp.length - 1] - rec.finalAmp)).toBeLessThan(1e-6);
  });

  it('a 500 s run ends where the original does', () => {
    const rec = fx.recoverLong, { net, task } = recover(rec);
    while (!task.done) task.step();
    expect(task.k).toBe(rec.steps);
    expect(Math.max(...Array.from(net.weights, (w, i) => Math.abs(w - rec.finalW[i])))).toBeLessThan(1e-6);
    expect(rel(outputChange(net.circuit()), rec.finalFit)).toBeLessThan(1e-6);
  });
});

describe('learning from a random start (weights and biases fluctuate)', () => {
  it('randomizes in the original order and follows it step by step', () => {
    const rec = fx.discoverShort, rng = new NpRandom(0);
    const p = { initAmp: rec.init_flux_amp, maxAmp: rec.max_flux_amp, periodMin: rec.flux_period_min, periodMax: rec.flux_period_max, convRate: rec.flux_conv_rate, learnRate: rec.learn_rate };
    const net = new RlCtrnn(rec.n, { ...p, gaussian: false, biasInitAmp: p.initAmp, biasMaxAmp: p.maxAmp, biasPeriodMin: p.periodMin, biasPeriodMax: p.periodMax, biasConvRate: p.convRate }, rng);
    rng.seed(rec.seed); net.randomize();
    expect(Array.from(net.weights)).toEqual(rec.start.w);
    expect(Array.from(net.biases)).toEqual(rec.start.b);
    expect(Array.from(net.periods)).toEqual(rec.start.periods);
    const task = new OscillatorTask(net, { duration: rec.duration, stopAtConvergence: false, updateRate: 0.001, perfBias: 0.005 });
    let worst = 0;
    for (let k = 0; k < rec.steps; k++) {
      task.step();
      worst = Math.max(worst, ...Array.from(net.outputs, (o, i) => Math.abs(o - rec.o[k][i])), ...Array.from(net.weights, (w, i) => Math.abs(w - rec.w[k][i])), ...Array.from(net.biases, (b, i) => Math.abs(b - rec.b[k][i])));
    }
    expect(worst).toBeLessThan(1e-9);
  });

  it('the explorable’s from-scratch settings (SCRATCH_NET, SCRATCH_TASK) are the original script’s: the same run, running average and reward included', () => {
    const rec = fx.discoverShort, rng = new NpRandom(0);
    // The fixture names the network's settings, for the weights and (the same) for the biases
    expect(SCRATCH_NET).toEqual({
      initAmp: rec.init_flux_amp, maxAmp: rec.max_flux_amp, periodMin: rec.flux_period_min, periodMax: rec.flux_period_max, convRate: rec.flux_conv_rate, learnRate: rec.learn_rate,
      gaussian: false, biasInitAmp: rec.init_flux_amp, biasMaxAmp: rec.max_flux_amp, biasPeriodMin: rec.flux_period_min, biasPeriodMax: rec.flux_period_max, biasConvRate: rec.flux_conv_rate,
    });
    // The task's are read off the original's log. The running average starts at 0, so after the first step it is
    // rate × performance, and the first reward is that performance: the rate is their ratio, 0.001 (a 1000-step average).
    // The performance is the mean output change less the performance bias: 0.005.
    expect(rec.reward[0]).toBe(rec.perf[0]);
    expect(SCRATCH_TASK.updateRate).toBeCloseTo(rec.avg[0] / rec.perf[0], 12);
    expect(SCRATCH_TASK.updateRate).toBe(0.001);
    const net = new RlCtrnn(rec.n, SCRATCH_NET, rng);
    rng.seed(rec.seed); net.randomize();
    const task = new OscillatorTask(net, { ...SCRATCH_TASK, duration: rec.duration });
    const atRest = Array.from(net.outputs);
    expect(task.totalSteps).toBe(rec.steps);
    let worst = 0;
    for (let k = 0; k < rec.steps; k++) {
      task.step();
      if (k === 0) {
        const change = Array.from(net.outputs, (o, i) => Math.abs(o - atRest[i])).reduce((a, b) => a + b, 0) / rec.n;
        expect(SCRATCH_TASK.perfBias).toBeCloseTo(change - rec.perf[0], 12);
      }
      worst = Math.max(worst, ...Array.from(net.outputs, (o, i) => Math.abs(o - rec.o[k][i])), ...Array.from(net.weights, (w, i) => Math.abs(w - rec.w[k][i])), ...Array.from(net.biases, (b, i) => Math.abs(b - rec.b[k][i])),
        Math.abs(task.avg - rec.avg[k]) / Math.abs(rec.avg[k]), Math.abs(task.rewardNow - rec.reward[k]), Math.abs(task.perf - rec.perf[k]), Math.abs(net.amp - rec.amp[k]), Math.abs(net.biasAmp - rec.bamp[k]));
    }
    expect(worst).toBeLessThan(1e-9);
    // It never stops early: learning from scratch runs for the whole duration
    expect(task.done).toBe(true);
    expect(SCRATCH_TASK.stopAtConvergence).toBe(false);
  });
});
