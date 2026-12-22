// The dynamic field model of the A-not-B error (Dineva & Schöner 2018) and the claims its explorable makes.

import { describe, expect, it } from 'vitest';
import { crowd, crowdStats, DEFAULT_FIELD, freshState, PAGE_DT, runParadigm, runTrial, settle, YOUNG } from '../src/sim/analysis/anotb';
import { RandomState } from '../src/sim/core/random';

const quiet = { ...DEFAULT_FIELD, noiseGain: 0 };
const reaches = (r: { reach: string }[]) => r.map((t) => t.reach[0]).join('');

describe('A-not-B field', () => {
  it('a young field lets the cue at B decay below threshold during the delay; an older one sustains it as a peak', () => {
    const atEnd = (hRest: number) => runTrial({ ...quiet, hRest }, freshState({ ...quiet, hRest }), 'B', new RandomState(1)).endOfDelay.b;
    expect(atEnd(-12)).toBeLessThan(-5);
    expect(atEnd(-9)).toBeGreaterThan(2);
  });

  it('without noise, the young infant reaches to A on every trial; with no delay, or when older, to B on the B trials', () => {
    expect(reaches(runParadigm(quiet, 1))).toBe('AAAAAAAA');
    expect(reaches(runParadigm(quiet, 1, { delay: 0 }))).toBe('AAAAAABB');
    expect(reaches(runParadigm({ ...quiet, hRest: -9 }, 1, { delay: 600 }))).toBe('AAAAAABB');
    expect(reaches(runParadigm(quiet, 1, { standUp: true }))).toBe('AAAAAABB');
  });

  it("the page's 50 ms step gives the same decisions and nearly the same activations as the paper's 10 ms", () => {
    const fine = runParadigm(quiet, 1), coarse = runParadigm({ ...quiet, dt: PAGE_DT }, 1);
    expect(reaches(coarse)).toBe(reaches(fine));
    coarse.forEach((t, i) => {
      expect(t.endOfDelay.a).toBeCloseTo(fine[i].endOfDelay.a, 1);
      expect(t.endOfDelay.b).toBeCloseTo(fine[i].endOfDelay.b, 1);
    });
  });

  it('with the noise divided by the time constant there are no spontaneous errors; added directly, about the paper’s rates', () => {
    const weak = { ...DEFAULT_FIELD, dt: PAGE_DT, noiseGain: 1 / DEFAULT_FIELD.tau };
    const errors = Array.from({ length: 22 }, (_, s) => runParadigm(weak, s + 1, { specStr: 1 + (s % 11) }).slice(0, 6).filter((t) => t.reach === 'B').length);
    expect(errors.reduce((a, b) => a + b, 0)).toBe(0);
    const s = crowdStats(crowd({ ...YOUNG, specStr: 'mixed' }, 0, 132));
    // the pooled infants: about 20% of A trials, about half with none, perseveration falling with spontaneous errors
    expect(s.spontaneous).toBeGreaterThan(0.1);
    expect(s.spontaneous).toBeLessThan(0.25);
    expect(s.noErrors).toBeGreaterThan(0.35);
    expect(s.noErrors).toBeLessThan(0.65);
    const rate = (lo: number, hi: number) => {
      const g = s.byErrors.filter((b) => b.n >= lo && b.n <= hi);
      return g.reduce((a, b) => a + b.persevere, 0) / g.reduce((a, b) => a + b.count, 0);
    };
    expect(rate(0, 0)).toBeGreaterThan(0.7);
    expect(rate(2, 6)).toBeLessThan(rate(0, 0) - 0.25);
  }, 120_000);

  it('without training, spontaneous errors are more common', () => {
    const st = { ...YOUNG, specStr: 'mixed' as const };
    const withT = crowdStats(crowd(st, 0, 44)).spontaneous, without = crowdStats(crowd({ ...st, training: false }, 0, 44)).spontaneous;
    expect(without).toBeGreaterThan(withT + 0.1);
  }, 60_000);

  it('the age goal: after 3 s, young infants mostly perseverate and at −9.5 or above at most 1 in 10 do', () => {
    expect(crowdStats(crowd(YOUNG, 0, 40)).persevere).toBeGreaterThan(0.5);
    expect(crowdStats(crowd({ ...YOUNG, hRest: -9.5 }, 0, 40)).persevere).toBeLessThanOrEqual(0.1);
  }, 60_000);

  it('the decision figure: with equal inputs the boost picks either lid; a trace at A favours A; no boost, no peak', () => {
    const picks = Array.from({ length: 40 }, (_, s) => settle(0, true, s).reach);
    expect(picks.filter((r) => r === 'A').length).toBeGreaterThan(8);
    expect(picks.filter((r) => r === 'B').length).toBeGreaterThan(8);
    expect(Array.from({ length: 40 }, (_, s) => settle(1, true, s).reach).filter((r) => r === 'A').length).toBeGreaterThan(28);
    expect(settle(1, false, 1).reach).toBe('none');
  });

  it("the page's goal for one infant is reachable by a shorter delay or a stronger cue", () => {
    const one = (st: typeof YOUNG) => runParadigm({ ...DEFAULT_FIELD, dt: PAGE_DT }, 2, { delay: 100 * st.delay, specStr: st.specStr as number }).map((t) => t.reach).join('');
    expect(one(YOUNG)).toBe('AAAAAAAA');
    expect(one({ ...YOUNG, delay: 0 })).toBe('AAAAAABB');
    expect(one({ ...YOUNG, specStr: 17 })).toBe('AAAAAABB');
  });
});
