// Claims of the "Learning without changing weights" explorable, on the circuits printed in Izquierdo, Harvey & Beer (2008).
import { describe, expect, it } from 'vitest';
import { accuracy, forgetting, LEARNERS, memoryCorrelation, runEdited, stateAfterPairing } from '../src/sim/agents/learning/explore';

describe('Learning without changing weights', () => {
  it('the 3-node circuit is right on 98% of tests with two temperatures; the 5-node one on 97% on the continuum', () => {
    expect(accuracy('discrete')).toBeCloseTo(0.983, 2);
    expect(accuracy('continuum')).toBeCloseTo(0.97, 2);
  });

  it('the 5-node circuit has three fast nodes and two slow ones, 10 to 70 times slower', () => {
    const t = LEARNERS.continuum.ctl.circuit.taus;
    expect(t.map((v) => v > 10)).toEqual([false, true, false, true, false]);
    expect(t[1] / Math.max(t[0], t[2], t[4])).toBeGreaterThan(9);
    expect(t[3] / Math.min(t[0], t[2], t[4])).toBeCloseTo(69, 0);
  });

  it('the slow nodes stay correlated with the paired temperature through the lifetime', () => {
    const rows = memoryCorrelation('continuum').filter((r) => ['pair', 'delay', 'test', 'eval', 'wait', 'reward'].includes(r.phase));
    for (const r of rows) { expect(Math.abs(r.r[1])).toBeGreaterThan(0.75); expect(Math.abs(r.r[3])).toBeGreaterThan(0.85); }
    expect(Math.min(...rows.map((r) => Math.abs(r.r[0])))).toBeLessThan(0.1);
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
