// The dynamic field model of the A-not-B error (Dineva & Schöner 2018) and the claims its explorable makes.

import { describe, expect, it } from 'vitest';
import { crowd, crowdStats, DEFAULT_FIELD, freshState, PAGE_DT, recordInfant, runParadigm, runTrial, settle, YOUNG } from '../src/sim/analysis/anotb';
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
    // the pooled infants: about 20% of A trials, about half with none, perseveration falling with spontaneous errors.
    // These 132 (seeds 1 to 132) make 127 spontaneous errors in 792 A trials (0.160), and 64 make none (0.485); of
    // those 64, 55 perseverate (0.86), against 13 of the 32 with two or more errors (0.41).
    expect(s.count).toBe(132);
    expect(s.spontaneous).toBeGreaterThan(0.13);
    expect(s.spontaneous).toBeLessThan(0.19);
    expect(s.noErrors).toBeGreaterThan(0.44);
    expect(s.noErrors).toBeLessThan(0.53);
    expect(s.byErrors.reduce((a, b) => a + b.count, 0)).toBe(132);
    expect(s.byErrors.reduce((a, b) => a + b.n * b.count, 0) / (6 * 132)).toBeCloseTo(s.spontaneous, 12);
    expect(s.byErrors.reduce((a, b) => a + b.persevere, 0) / 132).toBeCloseTo(s.persevere, 12);
    const rate = (lo: number, hi: number) => {
      const g = s.byErrors.filter((b) => b.n >= lo && b.n <= hi);
      return g.reduce((a, b) => a + b.persevere, 0) / g.reduce((a, b) => a + b.count, 0);
    };
    expect(rate(0, 0)).toBeGreaterThan(0.8);
    expect(rate(2, 6)).toBeLessThan(0.5);
    expect(rate(2, 6)).toBeLessThan(rate(0, 0) - 0.35);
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

  it('counts reaches as the page reports them', () => {
    // Five infants by hand: errors on the A trials 0, 0, 1, 2 and 6; the first, third and last perseverate (reach to A
    // on the first B trial, the seventh of the eight)
    const s = crowdStats(['AAAAAAAB', 'AAAAAABA', 'AABAAAAA', 'BAAAABBB', 'BBBBBBA-']);
    expect(s.count).toBe(5);
    expect(s.spontaneous).toBeCloseTo(9 / 30, 12);
    expect(s.persevere).toBe(0.6);
    expect(s.noErrors).toBe(0.4);
    expect(s.byErrors.map((b) => [b.n, b.count, b.persevere])).toEqual([[0, 2, 1], [1, 1, 1], [2, 1, 0], [3, 0, 0], [4, 0, 0], [5, 0, 0], [6, 1, 1]]);
    expect(crowdStats([])).toMatchObject({ count: 0, spontaneous: 0, persevere: 0, noErrors: 0 });
  });

  it("the page's young infant is the model's default trial: rest level -12, a cue of strength 10, a delay of 3 s (300 steps of 10 ms)", () => {
    expect(YOUNG.hRest).toBe(DEFAULT_FIELD.hRest);
    expect(YOUNG.specStr).toBe(DEFAULT_FIELD.specStr);
    expect(100 * YOUNG.delay).toBe(DEFAULT_FIELD.delay);
    expect(YOUNG.training && !YOUNG.standUp).toBe(true);
    // so a crowd of them is the paradigm run with the defaults, seed by seed (seeds count from 1)
    const direct = [1, 2, 3].map((seed) => runParadigm({ ...DEFAULT_FIELD, dt: PAGE_DT }, seed).map((t) => (t.reach === 'none' ? '-' : t.reach)).join(''));
    expect(crowd(YOUNG, 0, 3)).toEqual(direct);
    expect(new Set(direct).size).toBe(3);
    expect(crowd(YOUNG, 1, 2)).toEqual(direct.slice(1));
    expect(crowd(YOUNG, 0, 2, 4).map((r) => r.length)).toEqual([10, 10]);
  });

  it('records an infant for display: the field and the trace row by row, with the phase boundaries where the phases change', () => {
    const r = recordInfant(YOUNG, 2), n = DEFAULT_FIELD.n;
    // Eight trials of 16 s (relax 3, cue 3, delay 3, reach 7), a row every 4 steps of 50 ms, and the state at the end
    expect(r.n).toBe(n);
    expect(r.rowsPerTrial).toEqual(Array(8).fill(81));
    expect(r.field.length).toBe(8 * 81 * n);
    expect(r.trace.length).toBe(8 * 81 * n);
    expect(r.cued.join('')).toBe('AAAAAABB');
    expect(r.reaches.join('')).toBe(runParadigm({ ...DEFAULT_FIELD, dt: PAGE_DT }, 2).map((t) => t.reach).join(''));
    // The boundaries, as rows: 3 s, 6 s and 9 s at 0.2 s a row
    expect(r.bounds).toEqual([15, 30, 45]);
    const row = (a: Float32Array, trial: number, k: number) => a.subarray((trial * 81 + k) * n, (trial * 81 + k + 1) * n);
    for (const trial of [0, 3, 6, 7]) {
      const at = trial < 6 ? DEFAULT_FIELD.locA : DEFAULT_FIELD.locB;
      // Each trial starts with the field at rest
      expect(Array.from(row(r.field, trial, 0)).every((v) => v === DEFAULT_FIELD.hRest)).toBe(true);
      // The cue comes on at the first boundary: over the three rows before it the field at the cued place only
      // fluctuates (by under 1), over the three after it rises (by 2.3 to 4.4), to at least 5 higher by the second
      // boundary, where the cue goes off and the field falls again (by 2.4 to 4.1 in three rows)
      const u = (k: number) => row(r.field, trial, k)[at], [b0, b1] = r.bounds;
      expect(Math.abs(u(b0) - u(b0 - 3))).toBeLessThan(1.5);
      expect(u(b0 + 3) - u(b0)).toBeGreaterThan(2);
      expect(u(b1) - u(b0)).toBeGreaterThan(5);
      expect(u(b1 + 3) - u(b1)).toBeLessThan(-2);
      // The memory trace changes only during the reach, which starts at the third boundary: unchanged up to that row
      // and changed in the next
      const start = Array.from(row(r.trace, trial, 0));
      for (const k of [1, 20, 44, 45]) expect(Array.from(row(r.trace, trial, k))).toEqual(start);
      expect(Array.from(row(r.trace, trial, 46))).not.toEqual(start);
    }
    // The trace carries over from trial to trial: a trial starts with the trace the one before ended with, and it has
    // grown at A after the first reach there (to 0.40)
    expect(Array.from(row(r.trace, 1, 0))).toEqual(Array.from(row(r.trace, 0, 80)));
    expect(row(r.trace, 0, 80)[DEFAULT_FIELD.locA]).toBeGreaterThan(0.3);
    expect(row(r.trace, 0, 80)[DEFAULT_FIELD.locB]).toBeLessThan(0.01);
  });

  it('the decision figure draws the input each place gets: rest level, the two lids, the trace at A, and the boost', () => {
    // With a trace of 0.7 at A and the boost on: -12 + 2 + 0.7 + 9 at A, -12 + 2 + 9 at B, and next to nothing but
    // rest level and boost halfway between; one lid-width from A the two bumps there are down by exp(-1/2)
    const s = settle(0.7, true, 3), { locA, locB } = DEFAULT_FIELD;
    expect(s.input.length).toBe(DEFAULT_FIELD.n);
    expect(s.input[locA]).toBeCloseTo(-0.3, 9);
    expect(s.input[locB]).toBeCloseTo(-1, 9);
    expect(s.input[100]).toBeCloseTo(-3, 4);
    expect(s.input[locA + 10]).toBeCloseTo(-3 + 2.7 * Math.exp(-0.5), 9);
    expect(s.input[locA - 10]).toBeCloseTo(s.input[locA + 10], 12);
    // Without the boost: 9 lower everywhere, and no place gets above zero, so no peak
    const off = settle(0.7, false, 3);
    off.input.forEach((v, x) => expect(v).toBeCloseTo(s.input[x] - 9, 9));
    expect(Math.max(...off.input)).toBeLessThan(0);
    expect(off.reach).toBe('none');
    expect(Math.max(...off.u)).toBeLessThan(0);
    // With it the field ends in a peak at one lid, far above its input there, and pushed down at the other
    expect(s.reach).toBe('A');
    expect(s.u[locA]).toBeGreaterThan(s.input[locA] + 5);
    expect(s.u[locB]).toBeLessThan(s.input[locB] - 5);
  });

  it("the page's goal for one infant is reachable by a shorter delay or a stronger cue", () => {
    const one = (st: typeof YOUNG) => runParadigm({ ...DEFAULT_FIELD, dt: PAGE_DT }, 2, { delay: 100 * st.delay, specStr: st.specStr as number }).map((t) => t.reach).join('');
    expect(one(YOUNG)).toBe('AAAAAAAA');
    expect(one({ ...YOUNG, delay: 0 })).toBe('AAAAAABB');
    expect(one({ ...YOUNG, specStr: 17 })).toBe('AAAAAABB');
  });
});
