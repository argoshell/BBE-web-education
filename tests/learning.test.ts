// Associative learning (Izquierdo, Harvey & Beer 2008). No code was published, so these check the port
// against the evolved circuits in the paper's appendix and against the task as described.

import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import {
  decodeLearning, drawSequence, forgettingCurve, learningAgent, learningFitness, learningGenomeLabels, learningGenomeSize,
  learningMap, phaseNames, runSequence, scoreTests, stages, strobes, tableA1, tableA2, type LearningRecording, type Phase,
} from '../src/sim/agents/learning';

describe('learning task', () => {
  it('genome has N² + 4N genes, time constants mapped exponentially into [1, e^5]', () => {
    expect(learningGenomeSize(3)).toBe(21);
    expect(learningGenomeLabels(5)).toHaveLength(45);
    const lo = decodeLearning(new Array(21).fill(-1), 3), hi = decodeLearning(new Array(21).fill(1), 3);
    expect(lo.circuit.taus[0]).toBeCloseTo(1, 12);
    expect(hi.circuit.taus[2]).toBeCloseTo(Math.exp(5), 9);
    expect(lo.tw[0]).toBe(-10);
    expect(hi.circuit.weights[8]).toBe(10);
  });

  // No code was published for this model. The loop is this site's: a phase of duration d takes d / dt steps (a running
  // sum with a margin against rounding, so 20 time units at 0.1 is 200 steps, not 201), plus one sample of the resting state.
  it('runs each phase for its duration / dt steps and evaluates for 10 time units', () => {
    const phases: Record<string, number> = {};
    runSequence(tableA1, [{ pair: 1, delay: 20, tests: [{ temp: 2, wait1: 10, wait2: 10 }] }], 0.1, (_ns, _t, info) => { phases[info.phase] = (phases[info.phase] ?? 0) + 1; });
    expect(phases).toEqual({ rest: 101, pair: 200, delay: 200, test: 100, eval: 100, wait: 100, reward: 100 });
  });

  it('draws sequences as the paper describes: pairings at 1 or 2, tests the same or the other temperature, K tests per environment', () => {
    // Paper section 2.2 as listed in index.ts: delays of 16-24 after a pairing, waits of 8-12 around a reward, tests that
    // repeat the paired temperature about half the time
    const plan = drawSequence(new RandomState(4), 'discrete', 400, [0, 5]);
    const tests = plan.flatMap((env) => env.tests.map((t) => ({ ...t, pair: env.pair })));
    for (const env of plan) {
      expect([1, 2]).toContain(env.pair);
      expect(env.delay).toBeGreaterThanOrEqual(16);
      expect(env.delay).toBeLessThan(24);
    }
    for (const t of tests) {
      // A discrete test that is not the paired temperature is the other one of the two
      if (t.temp !== t.pair) expect(t.temp).toBe(3 - t.pair);
      for (const w of [t.wait1, t.wait2]) { expect(w).toBeGreaterThanOrEqual(8); expect(w).toBeLessThan(12); }
    }
    // Both temperatures are paired and both kinds of test occur, each about half the time (400 pairings, about 1000 tests:
    // three standard deviations of a fair coin are 0.075 and 0.05)
    const share = (k: number, of: number) => Math.abs(k / of - 0.5);
    expect(share(plan.filter((e) => e.pair === 1).length, plan.length)).toBeLessThan(0.075);
    expect(tests.length).toBeGreaterThan(800);
    expect(share(tests.filter((t) => t.temp === t.pair).length, tests.length)).toBeLessThan(0.05);
    // Every number of tests from 0 to 5 occurs, and no other
    expect([...new Set(plan.map((e) => e.tests.length))].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    // A fixed K draws nothing: exactly that many tests in every environment
    expect(drawSequence(new RandomState(4), 'discrete', 20, [3, 3]).every((e) => e.tests.length === 3)).toBe(true);
    // The delays and waits spread over their ranges rather than sitting at one end
    expect(Math.min(...plan.map((e) => e.delay))).toBeLessThan(16.5);
    expect(Math.max(...plan.map((e) => e.delay))).toBeGreaterThan(23.5);
    expect(Math.min(...tests.map((t) => t.wait1))).toBeLessThan(8.5);
    expect(Math.max(...tests.map((t) => t.wait2))).toBeGreaterThan(11.5);
  });

  it('on the continuum, draws pairings from [1, 2] and tests that repeat the pairing exactly or are drawn afresh', () => {
    const plan = drawSequence(new RandomState(9), 'continuum', 300, [2, 2]);
    const tests = plan.flatMap((env) => env.tests.map((t) => ({ ...t, pair: env.pair })));
    for (const env of plan) { expect(env.pair).toBeGreaterThanOrEqual(1); expect(env.pair).toBeLessThan(2); }
    for (const t of tests) { expect(t.temp).toBeGreaterThanOrEqual(1); expect(t.temp).toBeLessThan(2); }
    expect(tests).toHaveLength(600);
    // About half the tests repeat the pairing to the last bit; the others are spread over the whole range, so their mean
    // distance from the pairing is near 1/3 (two independent uniform draws on an interval of length 1)
    const same = tests.filter((t) => t.temp === t.pair), other = tests.filter((t) => t.temp !== t.pair);
    expect(Math.abs(same.length / 600 - 0.5)).toBeLessThan(0.07);
    expect(other.reduce((a, t) => a + Math.abs(t.temp - t.pair), 0) / other.length).toBeCloseTo(1 / 3, 1);
    expect(new Set(plan.map((e) => e.pair)).size).toBe(300);
  });

  it('the paper\'s 3-node circuit (Table A1) solves the discrete task (paper: 99.99%)', () => {
    // Its few errors come on the first test after a switch from temperature 1 to 2 (see the assumptions about the reward)
    expect(learningFitness(tableA1, 'discrete', stages[2], 200, 0.1, new RandomState(1))).toBeGreaterThan(0.98);
    expect(learningFitness(tableA1, 'discrete', stages[0], 200, 0.1, new RandomState(1))).toBeGreaterThan(0.998);
  });

  it('the paper\'s 5-node circuit (Table A2) learns any temperature on the continuum (Figure 10a)', () => {
    const map = learningMap(tableA2, 11, 0.1);
    for (let a = 0; a < 11; a++)
      for (let b = 0; b < 11; b++) {
        if (a === b) expect(map[a][b]).toBeGreaterThan(0.9);
        else if (Math.abs(a - b) >= 2) expect(map[a][b]).toBeLessThan(0.15);
      }
    // Stage 4 fitness: the paper reports 96.85%; with our assumed reward signal it is a little lower
    expect(learningFitness(tableA2, 'continuum', stages[3], 100, 0.1, new RandomState(2))).toBeGreaterThan(0.88);
  });

  it('memory of the pairing decays slowly over repeated tests (Figure 10d)', () => {
    const c = forgettingCurve(tableA2, 'continuum', 10, 60, 0.1);
    expect(c[0]).toBeGreaterThan(0.9);
    // (from 1.00 to about 0.67 over ten tests)
    expect(c[9]).toBeLessThan(c[0] - 0.2);
    expect(c[9]).toBeGreaterThan(0.5);
  });

  it('strobes the state at the end of every pairing, delay, test signal and reward, in order, with what was paired and tested', () => {
    for (const [ctl, mode] of [[tableA1, 'discrete'], [tableA2, 'continuum']] as const) {
      const got = strobes(ctl, mode, 5, 0.1);
      // The same five lifetimes (three environments, one to three tests each, drawn from seed 1) run directly, keeping
      // the state after every step; the strobes must be the last states of the phases
      const rs = new RandomState(1);
      const want: { kind: string; state: number[]; pair: number; temp: number; same: boolean }[] = [];
      let nTests = 0, nCorrect = 0;
      for (let r = 0; r < 5; r++) {
        const plan = drawSequence(rs, mode, 3, [1, 3]);
        const steps: { phase: Phase; env: number; state: number[] }[] = [];
        const results = runSequence(ctl, plan, 0.1, (ns, _t, info) => { steps.push({ phase: info.phase, env: info.env, state: Array.from(ns.states) }); });
        // In each environment: the pairing, the delay, then for each test the test signal and its reward
        const nextResult = plan.map(() => 0);
        steps.forEach((st, k) => {
          const last = k === steps.length - 1 || steps[k + 1].phase !== st.phase;
          if (!last || !['pair', 'delay', 'test', 'reward'].includes(st.phase)) return;
          const env = plan[st.env], done = nextResult[st.env];
          // Results come in order; a reward belongs to the test before it
          const res = results.filter((q) => q.env === st.env)[st.phase === 'reward' ? done - 1 : done];
          if (st.phase === 'test') nextResult[st.env]++;
          const kind = st.phase === 'pair' ? 'pairing' : st.phase === 'reward' ? (res.correct ? 'reward+' : 'reward−') : st.phase;
          const tested = st.phase === 'test' || st.phase === 'reward';
          want.push({ kind, state: st.state, pair: env.pair, temp: tested ? res.temp : NaN, same: tested ? res.same : false });
        });
        nTests += results.length; nCorrect += results.filter((q) => q.correct).length;
      }
      expect(got.map((g) => g.kind)).toEqual(want.map((w) => w.kind));
      expect(got.map((g) => Array.from(g.state))).toEqual(want.map((w) => w.state));
      expect(got.map((g) => g.pair)).toEqual(want.map((w) => w.pair));
      expect(got.map((g) => g.temp)).toEqual(want.map((w) => w.temp));
      // `same` means something only once a test has been given in the environment
      got.forEach((g, k) => { if (g.kind === 'test' || g.kind.startsWith('reward')) expect(g.same).toBe(want[k].same); });
      // 15 pairings and delays; a test strobe and a reward strobe per test, the reward's sign by whether it was answered right
      const count = (kind: string) => got.filter((g) => g.kind === kind).length;
      expect([count('pairing'), count('delay'), count('test')]).toEqual([15, 15, nTests]);
      expect([count('reward+'), count('reward−')]).toEqual([nCorrect, nTests - nCorrect]);
      expect(nTests).toBeGreaterThanOrEqual(15);
      expect(nCorrect).toBeGreaterThan(0.8 * nTests);
    }
  });

  it('simulate records the lifetime step by step: stimuli, every neuron, the evaluation windows, and the summary of its tests', () => {
    for (const preset of learningAgent.presets) {
      const s = preset.params(), rec = learningAgent.simulate(s), ch = rec.channels, n = s.circuit.size;
      expect(s.dt).toBe(0.1);
      // The same lifetime run directly: the default sequence is 3 environments of 2 or 3 tests each
      const plan = drawSequence(new RandomState(s.sequence.seed), s.mode, s.sequence.L, s.sequence.K);
      expect(plan.map((e) => e.tests.length).every((k) => k === 2 || k === 3)).toBe(true);
      const want: Record<string, number[]> = {};
      const put = (key: string, v: number) => { (want[key] ??= []).push(v); };
      const times: number[] = [];
      const tests = runSequence(s, plan, s.dt, (ns, t, info) => {
        times.push(t);
        put('T', info.T); put('F', info.F); put('mouth', ns.outputs[0]); put('target', info.target);
        put('evalWin', info.phase === 'eval' ? 1 : 0); put('phase', phaseNames.indexOf(info.phase)); put('env', info.env);
        for (let i = 0; i < n; i++) { put(`o${i + 1}`, ns.outputs[i]); put(`y${i + 1}`, ns.states[i]); put(`I${i + 1}`, ns.externalInputs[i]); }
      });
      // Every channel, the last neuron's included, and nothing else
      expect(Object.keys(ch).sort()).toEqual(Object.keys(want).sort());
      expect(Object.keys(ch)).toEqual(expect.arrayContaining([`o${n}`, `y${n}`, `I${n}`]));
      for (const key of Object.keys(want)) expect({ key, same: Array.from(ch[key]).every((v, k) => Object.is(v, want[key][k])) && ch[key].length === want[key].length }).toEqual({ key, same: true });
      expect(Array.from(rec.t)).toEqual(times);
      // Sample 0 is the resting state at t = 0; then one sample a step
      expect(rec.t[0]).toBe(0);
      for (let k = 0; k < rec.t.length; k += 53) expect(rec.t[k]).toBeCloseTo(k * s.dt, 6);
      for (let i = 0; i < n; i++) expect(ch[`y${i + 1}`][0]).toBe(0);
      // What the channels must satisfy by the model's definition: the mouth is node 1's output, o = σ(y + θ), and a node's
      // input is its temperature weight times T plus its food weight times F
      let worst = 0;
      for (let k = 0; k < rec.t.length; k++)
        for (let i = 0; i < n; i++) {
          worst = Math.max(worst, Math.abs(ch[`o${i + 1}`][k] - 1 / (1 + Math.exp(-(ch[`y${i + 1}`][k] + s.circuit.biases[i])))));
          if (k > 0) worst = Math.max(worst, Math.abs(ch[`I${i + 1}`][k] - (s.tw[i] * ch.T[k] + s.fw[i] * ch.F[k])));
        }
      expect(worst).toBeLessThan(1e-12);
      expect(Array.from(ch.mouth)).toEqual(Array.from(ch.o1));
      // Each test: 10 time units of its temperature, then a 10-unit evaluation window with the target (1 to open for the
      // paired temperature, 0 otherwise), food off throughout; the reward later is +1 if it answered right, −1 if not
      const index = (t0: number) => times.findIndex((t) => Math.abs(t - t0) < 1e-6);
      expect(tests.length).toBe(plan.reduce((a, e) => a + e.tests.length, 0));
      for (const t of tests) {
        const k0 = index(t.t0);
        for (let k = k0 + 1; k <= k0 + 100; k++) expect([ch.T[k], ch.F[k], ch.evalWin[k], ch.phase[k]]).toEqual([t.temp, 0, 0, phaseNames.indexOf('test')]);
        for (let k = k0 + 101; k <= k0 + 200; k++) expect([ch.T[k], ch.F[k], ch.evalWin[k], ch.target[k]]).toEqual([0, 0, 1, t.same ? 1 : 0]);
        expect(ch.evalWin[k0 + 201]).toBe(0);
        const reward = Array.from(ch.phase).indexOf(phaseNames.indexOf('reward'), k0);
        expect(ch.F[reward]).toBe(t.correct ? 1 : -1);
        expect(ch.env[k0 + 1]).toBe(t.env);
      }
      expect(Array.from(ch.target).filter((v) => !Number.isNaN(v))).toHaveLength(100 * tests.length);
      // Pairings: 20 time units of the paired temperature with food
      plan.forEach((env, l) => {
        const k0 = Array.from(ch.env).indexOf(l, 1);
        for (let k = k0; k < k0 + 200; k++) expect([ch.T[k], ch.F[k], ch.phase[k]]).toEqual([env.pair, 1, phaseNames.indexOf('pair')]);
      });
      // The summary is the score of these tests, and the tests ride along
      const sc = scoreTests(tests);
      expect(rec.summary).toEqual({ fitness: sc.fitness, accuracy: sc.accuracy, tests: sc.n });
      const counted = tests.filter((t) => t.counts);
      expect(rec.summary.tests).toBe(counted.length);
      expect(rec.summary.accuracy).toBeCloseTo(counted.filter((t) => t.correct).length / counted.length, 12);
      expect(rec.summary.fitness).toBeCloseTo(1 - counted.reduce((a, t) => a + t.error, 0) / counted.length, 12);
      expect((rec as LearningRecording).tests).toEqual(tests);
      // The paper's circuits answer these default lifetimes well
      expect(rec.summary.accuracy).toBeGreaterThan(0.8);
    }
  });
});
