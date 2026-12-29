// Claims of the "Learning without changing weights" explorable, on the circuits printed in Izquierdo, Harvey & Beer (2008).
import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import { drawSequence, runSequence, type LearningController } from '../src/sim/agents/learning';
import { accuracy, forgetting, LEARNERS, memoryCorrelation, runEdited, stateAfterPairing } from '../src/sim/agents/learning/explore';

describe('Learning without changing weights', () => {
  it('the 3-node circuit is right on 98% of tests with two temperatures; the 5-node one on 97% on the continuum', () => {
    expect(accuracy('discrete')).toBeCloseTo(0.983, 2);
    expect(accuracy('continuum')).toBeCloseTo(0.97, 2);
  });

  it('the 5-node circuit has three fast nodes and two slow ones, 10 to 70 times slower, and runs at those paces', () => {
    // Time constants of the paper's Table A2 (as printed in index.ts). They are a claim about how the running circuit
    // moves, so it is checked on a lifetime: at every step each node obeys the paper's equation
    //   τ_i Δy_i = dt (−y_i + Σ_j w_ji σ(y_j + θ_j) + tw_i T + fw_i F)
    // with these five numbers (weights by source node, the inputs those of the step being taken).
    const tau = [1.763, 16.9439, 1.5663, 73.9571, 1.0663];
    const { ctl } = LEARNERS.continuum, n = 5, w = ctl.circuit.weights;
    const plan = drawSequence(new RandomState(6), 'continuum', 2, [2, 2]);
    const rows: { y: number[]; o: number[]; T: number; F: number }[] = [];
    runSequence(ctl, plan, 0.1, (ns, _t, info) => { rows.push({ y: Array.from(ns.states), o: Array.from(ns.outputs), T: info.T, F: info.F }); });
    expect(rows.length).toBeGreaterThan(2000);
    let worst = 0;
    const moved = new Array(n).fill(0);
    for (let k = 1; k < rows.length; k++)
      for (let i = 0; i < n; i++) {
        let drive = -rows[k - 1].y[i] + ctl.tw[i] * rows[k].T + ctl.fw[i] * rows[k].F;
        for (let j = 0; j < n; j++) drive += w[j * n + i] * rows[k - 1].o[j];
        worst = Math.max(worst, Math.abs(tau[i] * (rows[k].y[i] - rows[k - 1].y[i]) - 0.1 * drive));
        moved[i] = Math.max(moved[i], Math.abs(rows[k].y[i] - rows[k - 1].y[i]));
      }
    expect(worst).toBeLessThan(1e-10);
    // Every node did move, so the equation was put to the test for each
    for (let i = 0; i < n; i++) expect(moved[i]).toBeGreaterThan(0.01);
    expect(tau.map((v) => v > 10)).toEqual([false, true, false, true, false]);
    expect(tau[1] / Math.max(tau[0], tau[2], tau[4])).toBeGreaterThan(9);
    expect(tau[3] / Math.min(tau[0], tau[2], tau[4])).toBeCloseTo(69, 0);
  });

  it('the slow nodes stay correlated with the paired temperature through the lifetime', () => {
    const rows = memoryCorrelation('continuum').filter((r) => ['pair', 'delay', 'test', 'eval', 'wait', 'reward'].includes(r.phase));
    for (const r of rows) { expect(Math.abs(r.r[1])).toBeGreaterThan(0.75); expect(Math.abs(r.r[3])).toBeGreaterThan(0.85); }
    expect(Math.min(...rows.map((r) => Math.abs(r.r[0])))).toBeLessThan(0.1);
  });

  it('the correlation is Pearson\'s r of the paired temperature and a node\'s state at the end of a phase', () => {
    // A hand-built learner for which r is known. No connections; node 1 gets 3 T + 0.5 F, node 2 gets −2 T, node 3 only
    // F, all with τ = 1. A pairing holds T = the paired temperature and F = 1 for 20 time units, 20 time constants, so at
    // its end y1 = 3 T + 0.5 and y2 = −2 T (to within 0.9^200), straight lines in T: r = +1 and −1 whatever the
    // temperatures drawn. y3 = 1 every time: it does not vary, and the correlation is reported as 0.
    const lines: LearningController = { circuit: { size: 3, taus: [1, 1, 1], biases: [0, 0, 0], gains: [1, 1, 1], weights: new Array(9).fill(0) }, tw: [3, -2, 0], fw: [0.5, 0, 1] };
    const paper = LEARNERS.continuum.ctl;
    LEARNERS.continuum.ctl = lines;
    try {
      const pair = memoryCorrelation('continuum', 5, 11).find((row) => row.phase === 'pair')!;
      expect(pair.r[0]).toBeCloseTo(1, 9);
      expect(pair.r[1]).toBeCloseTo(-1, 9);
      expect(pair.r[2]).toBeCloseTo(0, 9);
    } finally {
      LEARNERS.continuum.ctl = paper;
    }

    // The paper's circuit over five lifetimes (one pairing, two tests each), against r computed from the same lifetimes
    // run directly: the last state of each phase, and r = (n Σxy − Σx Σy) / sqrt((n Σx² − (Σx)²) (n Σy² − (Σy)²))
    const got = memoryCorrelation('continuum', 5, 2);
    const rs = new RandomState(2), points: Record<string, { p: number; y: number[] }[]> = {};
    for (let seq = 0; seq < 5; seq++) {
      const plan = drawSequence(rs, 'continuum', 1, [2, 2]);
      const steps: { phase: string; y: number[] }[] = [];
      runSequence(paper, plan, 0.1, (ns, _t, info) => { steps.push({ phase: info.phase, y: Array.from(ns.states) }); });
      // The lifetime's closing rest is not a phase end that was followed by anything: it is left out
      steps.forEach((st, k) => { if (k + 1 < steps.length && steps[k + 1].phase !== st.phase) (points[st.phase] ??= []).push({ p: plan[0].pair, y: st.y }); });
    }
    const pearson = (pts: { p: number; y: number[] }[], i: number) => {
      let sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0;
      for (const q of pts) { sx += q.p; sy += q.y[i]; sxy += q.p * q.y[i]; sxx += q.p * q.p; syy += q.y[i] * q.y[i]; }
      const m = pts.length;
      return (m * sxy - sx * sy) / Math.sqrt((m * sxx - sx * sx) * (m * syy - sy * sy));
    };
    // One point a lifetime for the pairing and the delay, two for each phase of a test
    expect(points.pair).toHaveLength(5);
    expect(points.delay).toHaveLength(5);
    expect(points.eval).toHaveLength(10);
    for (const phase of ['pair', 'delay', 'test', 'eval', 'wait', 'reward']) {
      const row = got.find((q) => q.phase === phase)!;
      for (let i = 0; i < 5; i++) expect(row.r[i]).toBeCloseTo(pearson(points[phase], i), 9);
      for (const r of row.r) { expect(r).toBeGreaterThanOrEqual(-1); expect(r).toBeLessThanOrEqual(1); }
    }
  });

  it('overwriting the slow nodes after the pairing replaces the memory; overwriting the fast nodes does nothing', () => {
    const c = LEARNERS.continuum.ctl, s18 = stateAfterPairing(c, 1.8), s12 = stateAfterPairing(c, 1.2);
    const plan = (pair: number, test: number) => [{ pair, delay: 20, tests: [{ temp: test, wait1: 10, wait2: 10 }] }];
    const opens = (pair: number, test: number, set?: Record<number, number>) => { const t = runEdited(c, plan(pair, test), set)[0]; return t.correct === t.same; };
    expect(opens(1.2, 1.8)).toBe(false);
    expect(opens(1.2, 1.8, { 1: s18[1], 3: s18[3] })).toBe(true);
    expect(opens(1.2, 1.2, { 1: s18[1], 3: s18[3] })).toBe(false);
    expect(opens(1.8, 1.2, { 0: s12[0], 2: s12[2], 4: s12[4] })).toBe(false);
  });

  it('forgetting: refreshed memories hold, unrefreshed ones fade to about chance by the tenth test', () => {
    const same = forgetting('same', 10, 120), diff = forgetting('different', 10, 120), rand = forgetting('random', 10, 120);
    expect(same[9]).toBeGreaterThan(0.9);
    expect(diff[9]).toBeLessThan(0.55);
    expect(rand[9]).toBeGreaterThan(diff[9]);
    expect(rand[9]).toBeLessThan(same[9]);
  });
});
