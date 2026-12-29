// Running a sandbox model: the integrators against the site's own CTRNN and against closed forms, and the rules for
// events, stop conditions, thinning and starts.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CTRNN, type CTRNNParams } from '../src/sim/core/ctrnn';
import { RandomState } from '../src/sim/core/random';
import { simpleOscillator } from '../src/sim/agents/oscillator';
import { circuitText } from '../src/sim/sandbox/circuit';
import { compileModel } from '../src/sim/sandbox/model';
import { runModel, startOf, stepsIn } from '../src/sim/sandbox/run';

const ref = JSON.parse(readFileSync(new URL('./fixtures/reference.json', import.meta.url), 'utf8'));

/** The site's CTRNN run from the same start, by either of its steps. */
function native(c: CTRNNParams, inputs: number[], y0: ArrayLike<number>, steps: number, h: number, method: 'euler' | 'rk4'): Float64Array[] {
  const net = new CTRNN(c.size);
  net.setParams(c);
  for (let i = 0; i < c.size; i++) { net.externalInputs[i] = inputs[i]; net.setNeuronState(i, y0[i]); }
  const out = Array.from({ length: c.size }, () => new Float64Array(steps + 1));
  for (let k = 0; k <= steps; k++) {
    for (let i = 0; i < c.size; i++) out[i][k] = net.states[i];
    if (method === 'euler') net.eulerStep(h); else net.rk4Step(h);
  }
  return out;
}

const worst = (a: ArrayLike<number>, b: ArrayLike<number>) => { let w = 0; for (let i = 0; i < a.length; i++) w = Math.max(w, Math.abs(a[i] - b[i]) / (1 + Math.abs(b[i]))); return w; };

const fiveNeurons: CTRNNParams = {
  size: 5, taus: [1, 2.5, 0.8, 4, 1.5], biases: [-2.75, -1.75, 0.5, -3, 1], gains: [1, 1.2, 0.9, 1, 1],
  weights: [4.5, -1, 2, 0, -3, 1, 4.5, -2, 1, 0, -1, 3, 5, -4, 2, 0.5, -0.5, 1, 6, -1, 2, -3, 0, 1, 4],
};

describe('sandbox runs: against the site’s CTRNN', () => {
  it('SimpleCTRNNMain written as equations follows the C++ trace', () => {
    const m = compileModel(circuitText(simpleOscillator, { randomStart: [-0.5, 0.5], step: 0.01, duration: 25 }));
    // The lab's start: the site's generator with seed 1, one draw for each neuron
    const rs = new RandomState(1), y0 = [rs.uniformRandom(-0.5, 0.5), rs.uniformRandom(-0.5, 0.5)];
    expect(Array.from(startOf(m, m.p0, null, 1))).toEqual(y0);
    const run = runModel(m, { seed: 1 });
    expect(run.t.length).toBe(2501);
    const o1 = run.aux[m.aux.indexOf('o[1]')], o2 = run.aux[m.aux.indexOf('o[2]')];
    for (let i = 0; i < 2501; i++) {
      expect(Math.abs(o1[i] - ref.ctrnnEuler.o1[i])).toBeLessThan(1e-11);
      expect(Math.abs(o2[i] - ref.ctrnnEuler.o2[i])).toBeLessThan(1e-11);
    }
  });

  for (const method of ['euler', 'rk4'] as const)
    it(`a five-neuron circuit with inputs, ${method}: the same states as the site's step`, () => {
      const inputs = [0.3, -0.2, 0, 1.5, -1], y0 = [0.1, -0.4, 2, 0, -1.2], h = 0.05, steps = 400;
      const m = compileModel(circuitText(fiveNeurons, { inputs, start: y0, method, step: h, duration: steps * h }));
      const run = runModel(m), want = native(fiveNeurons, inputs, y0, steps, h, method);
      expect(run.t.length).toBe(steps + 1);
      for (let i = 0; i < 5; i++) expect(worst(run.states[i], want[i])).toBeLessThan(1e-9);
      // And the two methods are different runs: the comparison above is not trivially true
      const other = native(fiveNeurons, inputs, y0, steps, h, method === 'euler' ? 'rk4' : 'euler');
      expect(worst(run.states[0], other[0])).toBeGreaterThan(1e-5);
    });
});

describe('sandbox runs: closed forms', () => {
  it('exponential decay: Euler is (1 - h)^k exactly, and RK4 is within its fourth-order error', () => {
    const text = "x' = -x\nx(0) = 1\nduration 2\nstep 0.1";
    const e = runModel(compileModel(`${text}\nmethod euler`));
    expect(e.t.length).toBe(21);
    for (let k = 0; k <= 20; k++) expect(e.states[0][k]).toBeCloseTo(Math.pow(0.9, k), 14);
    const r = runModel(compileModel(text));
    // Each RK4 step is off by h^5/120 of the value, so after k steps the error is about k h^5/120 e^(-kh)
    for (let k = 1; k <= 20; k++) {
      const err = Math.abs(r.states[0][k] - Math.exp(-0.1 * k)), predicted = (k * 1e-5 / 120) * Math.exp(-0.1 * k);
      expect(err).toBeLessThan(1.1 * predicted);
      expect(err).toBeGreaterThan(0.9 * predicted);
    }
    // Halving the step cuts the RK4 error by about 16
    const r2 = runModel(compileModel(text.replace('step 0.1', 'step 0.05')));
    const err = Math.abs(r.final[0] - Math.exp(-2)), err2 = Math.abs(r2.final[0] - Math.exp(-2));
    expect(err / err2).toBeGreaterThan(14);
    expect(err / err2).toBeLessThan(18);
  });

  it('a harmonic oscillator returns to its start after 2 pi / omega', () => {
    const m = compileModel("x' = v\nv' = -w^2*x\nw = 2*pi\nx(0) = 1\nstep 0.001\nduration 1");
    const run = runModel(m);
    expect(run.final[0]).toBeCloseTo(1, 9);
    expect(run.final[1]).toBeCloseTo(0, 8);
    expect(run.tFinal).toBe(1);
    // A quarter of the way round, all the energy is in the speed
    expect(run.states[0][250]).toBeCloseTo(0, 9);
    expect(run.states[1][250]).toBeCloseTo(-2 * Math.PI, 8);
    // Energy is kept along the way
    for (let k = 0; k < run.t.length; k += 100) expect(run.states[1][k] ** 2 / (4 * Math.PI ** 2) + run.states[0][k] ** 2).toBeCloseTo(1, 9);
  });

  it('time-dependent forcing uses the time within the step (RK4 stages)', () => {
    // x' = cos(t): x = sin(t)
    const run = runModel(compileModel("x' = cos(t)\nstep 0.1\nduration 3"));
    for (let k = 0; k < run.t.length; k++) expect(Math.abs(run.states[0][k] - Math.sin(run.t[k]))).toBeLessThan(1e-6);
    // Starting later shifts the forcing with it
    const later = runModel(compileModel("x' = cos(t)\nstep 0.1\nduration 1"), { t0: 2, x0: [Math.sin(2)] });
    expect(later.t[0]).toBe(2);
    expect(later.final[0]).toBeCloseTo(Math.sin(3), 6);
  });

  it('the logistic map at r = 4 follows sin^2(2^k theta)', () => {
    const th = 0.3, m = compileModel(`x(t+1) = 4*x*(1 - x)\nx(0) = sin(${th})^2\nduration 12`);
    const run = runModel(m);
    expect(run.t.length).toBe(13);
    expect(Array.from(run.t)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (let k = 0; k <= 12; k++) expect(run.states[0][k]).toBeCloseTo(Math.sin(2 ** k * th) ** 2, 9);
  });
});

describe('sandbox runs: events, stops and bookkeeping', () => {
  it('a bouncing ball loses the same share of its speed at each bounce', () => {
    const m = compileModel("y' = v\nv' = -10\ny(0) = 5\nwhen y < 0 and v < 0: v = -0.8*v, y = 0\nstep 0.0005\nduration 6\nmethod euler");
    const run = runModel(m);
    // Bounce times: fall for 1 s, then each flight lasts 2 v / g with v shrinking by 0.8
    const want = [1, 1 + 1.6, 1 + 1.6 + 1.28, 1 + 1.6 + 1.28 + 1.024];
    expect(run.events.length).toBeGreaterThanOrEqual(4);
    want.forEach((t, k) => expect(Math.abs(run.events[k].t - t)).toBeLessThan(0.02));
    // Each flight is 0.8 of the one before
    const flights = [1, 2, 3].map((k) => run.events[k].t - run.events[k - 1].t);
    expect(flights[1] / flights[0]).toBeCloseTo(0.8, 2);
    expect(flights[2] / flights[1]).toBeCloseTo(0.8, 2);
    expect(run.events.every((e) => e.k === 0)).toBe(true);
    expect(Math.min(...run.states[0])).toBeGreaterThanOrEqual(0);
  });

  it('an event fires after any step that leaves its condition true: a clamp holds on every step', () => {
    const run = runModel(compileModel("x' = 1\nwhen x > 1: x = 1\nstep 0.1\nduration 3\nmethod euler"));
    expect(Math.max(...run.states[0])).toBe(1);
    expect(run.final[0]).toBe(1);
    // 0.1 added ten times is just under 1, so the clamp first acts on the eleventh step, and on each one after
    expect(run.events.length).toBe(20);
  });

  it('events apply in the order they are written, each seeing the last', () => {
    const run = runModel(compileModel("x' = 0\ny' = 0\nx(0) = 1\nwhen x == 1: x = 2\nwhen x == 2: y = 5\nduration 1\nstep 1\nmethod euler"));
    expect(Array.from(run.final)).toEqual([2, 5]);
    expect(run.events.map((e) => e.k)).toEqual([0, 1]);
  });

  it('a stop condition ends the run at the first step where it holds', () => {
    const run = runModel(compileModel("x' = 1\nstop when x >= 0.95\nstep 0.1\nduration 10\nmethod euler"));
    expect(run.end).toBe('stop');
    expect(run.stopLine).toBe(2);
    expect(run.steps).toBe(10);
    expect(run.tFinal).toBeCloseTo(1, 12);
    expect(run.t[run.t.length - 1]).toBeCloseTo(1, 12);
    // Already true at the start: nothing runs
    const none = runModel(compileModel("x' = 1\nx(0) = 3\nstop when x > 2"));
    expect([none.end, none.t.length, none.steps]).toEqual(['stop', 1, 0]);
  });

  it('a run that blows up is cut off and says so', () => {
    const run = runModel(compileModel("x' = x^2\nx(0) = 1\nstep 0.01\nduration 5"));
    expect(run.end).toBe('diverged');
    expect(run.tFinal).toBeGreaterThan(0.9);
    expect(run.tFinal).toBeLessThan(1.3);
    const nan = runModel(compileModel("x' = sqrt(-1 - x)\nduration 1"));
    expect(nan.end).toBe('diverged');
    expect(nan.steps).toBe(1);
  });

  it('long runs are thinned evenly and always keep the last step', () => {
    const m = compileModel("x' = 1\nstep 0.001\nduration 10\nmethod euler");
    const run = runModel(m, { maxSamples: 300 });
    expect(run.every).toBe(34);
    expect(run.steps).toBe(10000);
    expect(run.t.length).toBe(Math.floor(10000 / 34) + 2);
    expect(run.t[1]).toBeCloseTo(0.034, 12);
    expect(run.t[run.t.length - 1]).toBeCloseTo(10, 9);
    expect(run.final[0]).toBeCloseTo(10, 9);
    // Thinning changes what is kept, not what is computed
    const full = runModel(m);
    expect(full.t.length).toBe(10001);
    expect(full.final[0]).toBe(run.final[0]);
  });

  it('time is the step count times the step, so it does not drift', () => {
    const run = runModel(compileModel("x' = 0\nstep 0.1\nduration 1000\nmethod euler"));
    expect(run.t[run.t.length - 1]).toBe(1000);
    expect(run.t[3]).toBe(3 * 0.1);
    expect(stepsIn(200, 0.1)).toBe(2000);
    expect(stepsIn(0.04, 0.1)).toBe(1);
  });

  it('a start can be overridden state by state; parameters can be overridden without recompiling', () => {
    const m = compileModel("x' = -a*x\ny' = 0\na = 1\nx(0) = 2\ny(0) = 3\nstep 0.1\nduration 0.1\nmethod euler");
    expect(Array.from(runModel(m, { x0: [NaN, 7] }).states.map((s) => s[0]))).toEqual([2, 7]);
    expect(runModel(m).final[0]).toBeCloseTo(1.8, 14);
    expect(runModel(m, { p: [3] }).final[0]).toBeCloseTo(1.4, 14);
    expect(runModel(m, { step: 0.05 }).steps).toBe(2);
    expect(runModel(m, { method: 'rk4' }).final[0]).toBeCloseTo(2 * Math.exp(-0.1), 6);
  });

  it('auxiliary quantities are recorded at each kept sample, and can be left out', () => {
    const m = compileModel("x' = 1\nsq = x^2\nstep 0.5\nduration 2\nmethod euler");
    expect(Array.from(runModel(m).aux[0])).toEqual([0, 0.25, 1, 2.25, 4]);
    expect(runModel(m, { aux: false }).aux[0].length).toBe(0);
  });

  it('random jumps repeat with the seed', () => {
    const m = compileModel("x' = 1\nwhen x > 1: x = uniform(0, 0.5)\nstep 0.1\nduration 20\nmethod euler");
    const a = runModel(m, { seed: 3 }), b = runModel(m, { seed: 3 }), c = runModel(m, { seed: 4 });
    expect(Array.from(a.states[0])).toEqual(Array.from(b.states[0]));
    expect(Array.from(a.states[0])).not.toEqual(Array.from(c.states[0]));
  });
});
