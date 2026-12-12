// Checks behind the claims of the extended homeostatic adaptation explorable (src/ui/explore/extended/): the stored
// measurements replay, the live figures' default initial weights do what the goals ask, and the numbers and
// statements of the text hold for the evolved robots.

import { describe, expect, it } from 'vitest';
import { randomInitTrial, runEnd, runLife } from '../src/sim/agents/extended/experiments';
import { CONDITIONS, ExtSim, N, trial } from '../src/sim/agents/extended/model';
import { MEASURED, PRESETS, presetRobot, summary } from '../src/ui/explore/extended/extData';

const ext = presetRobot('extended');

describe('stored measurements', () => {
  it('replay: the first trials of the random-initial-weights test give the stored time near the light and homeostasis', () => {
    for (const c of ['extended', 'basic'] as const) {
      const r = randomInitTrial(presetRobot(c), c, 1);
      expect(r.near).toBeCloseTo(MEASURED.init[c].near[0], 4);
      expect(r.homeo).toBeCloseTo(MEASURED.init[c].homeo[0], 4);
    }
  });

  it('the presets are the runs named in the init test, and every condition has its runs', () => {
    const s = summary();
    expect(s.runs).toEqual({ extended: 4, basic: 3, basicDark: 3 });
    for (const c of ['extended', 'basic', 'basicDark'] as const) expect(PRESETS[c].source.startsWith(MEASURED.init[c].run)).toBe(true);
    expect(MEASURED.gens).toBe(1000);
  });

  it('the main result: every extended robot recovers from the swap more often than every basic one', () => {
    const rate = (r: { adapted: number; recovered: number }) => (r.adapted ? r.recovered / r.adapted : 0);
    const extRates = MEASURED.runs.filter((r) => r.condition === 'extended').map(rate);
    const basicRates = MEASURED.runs.filter((r) => r.condition !== 'extended').map(rate);
    expect(Math.min(...extRates)).toBeGreaterThan(0.5);
    expect(Math.max(...basicRates)).toBeLessThan(0.1);
  });

  it('the best-of-generation fitness flatters: every run scores less afresh than its stored best', () => {
    for (const r of MEASURED.runs) expect(r.fresh).toBeLessThan(r.stored);
    const fresh = (c: string) => MEASURED.runs.filter((r) => r.condition === c).map((r) => r.fresh);
    expect(Math.min(...fresh('extended'))).toBeGreaterThan(Math.max(...fresh('basic'), ...fresh('basicDark')));
  });

  it('the preset extended robot recovers in most tested trials but not all', () => {
    const r = MEASURED.runs.find((q) => PRESETS.extended.source.startsWith(q.name + ' '))!;
    expect(r.adapted).toBe(100);
    expect(r.recovered).toBeGreaterThan(90); expect(r.recovered).toBeLessThan(100);
  });

  it('homeostasis went with success in only one extended run of four', () => {
    const corr = summary().corr;
    expect(corr.length).toBe(4);
    expect(corr.filter((v) => v > 0.3).length).toBe(1);
  });

  it('the basic robots keep their neurons in their region nearly all the time', () => {
    for (const r of MEASURED.runs.filter((q) => q.condition !== 'extended')) expect(r.initHomeo).toBeGreaterThan(0.99);
  });
});

describe('the text', () => {
  it('with alpha = -5 a lone neuron at rest fires at 0.007, and with alpha = 0 at 0.5', () => {
    expect(1 / (1 + Math.exp(5))).toBeCloseTo(0.0067, 4);
    expect(CONDITIONS.extended.alpha).toBe(-5); expect(CONDITIONS.extended.beta).toBe(0.5);
    expect(CONDITIONS.basic.alpha).toBe(0); expect(CONDITIONS.basic.beta).toBe(1);
    expect(CONDITIONS.basicDark.alpha).toBe(0); expect(CONDITIONS.basicDark.beta).toBe(0.5);
  });

  it('in the dark the extended robot is out of its region nearly all the time', () => {
    for (const seed of [1, 2, 3]) expect(trial(ext, 'extended', seed, 8, { dark: true }).homeo).toBeLessThan(0.02);
  });

  it('the default initial weights: the robot adapts, recovers from the swap, and adapts again when it is undone', () => {
    const a = runLife(ext, 'extended', 1, { sources: 60, stop: (ap, n) => runEnd(ap, 0, n) >= 0 });
    const adapted = runEnd(a.approached, 0, a.n);
    expect(adapted).toBe(36);
    const sw = adapted + 1;
    const b = runLife(ext, 'extended', 1, { sources: sw + 120, swapAt: sw, stop: (ap, n) => n > sw && runEnd(ap, sw, n) >= 0 });
    const rec = runEnd(b.approached, sw, b.n);
    expect(rec).toBe(58);
    const sb = rec + 1;
    const c = runLife(ext, 'extended', 1, { sources: sb + 120, swapAt: sw, swapBackAt: sb, stop: (ap, n) => n > sb && runEnd(ap, sb, n) >= 0 });
    expect(runEnd(c.approached, sb, c.n)).toBe(70);
  });

  it('before it has the knack its weights change a third of the time; after, its neurons stay above gamma and they change only in brief bursts', () => {
    const sim = new ExtSim(ext, 'extended', 1);
    const stepsPer = 10000;
    const stats = (from: number, to: number) => {
      let homeo = 0, plastic = 0;
      for (let s = from; s < to; s++) { sim.nextSource(); for (let k = 0; k < stepsPer; k++) { sim.step(); homeo += sim.homeostatic; plastic += sim.plastic ? 1 : 0; } }
      const steps = (to - from) * stepsPer;
      return { homeo: homeo / (N * steps), plastic: plastic / steps };
    };
    // Lights 1 to 27 come before the ten in a row (28 to 37, index 36 the last); then 27 more.
    const before = stats(0, 27); stats(27, 37); const after = stats(37, 64);
    expect(before.plastic).toBeGreaterThan(0.25);
    expect(after.plastic).toBeLessThan(0.02);
    expect(after.homeo).toBeGreaterThan(0.99);
  });

  it('a settled basic robot stays settled when its sensors are swapped', () => {
    const basic = presetRobot('basic');
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const l = runLife(basic, 'basic', seed, { sources: 40, swapAt: 20 });
      let h = 0; for (let s = 20; s < 40; s++) h += l.homeo[s];
      expect(h / 20).toBeGreaterThan(0.95);
    }
  });
});
