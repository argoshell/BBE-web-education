// Checks behind the claims of the extended homeostatic adaptation explorable (src/ui/explore/extended/): the stored
// measurements replay, the live figures' default initial weights do what the goals ask, and the numbers and
// statements of the text hold for the evolved robots.

import { describe, expect, it } from 'vitest';
import { randomInitTrial, runEnd, runLife } from '../src/sim/agents/extended/experiments';
import { CONDITIONS, ExtSim, N, trial } from '../src/sim/agents/extended/model';
import { MEASURED, PRESETS, START, presetRobot, summary } from '../src/ui/explore/extended/extData';

const ext = presetRobot('extended');

describe('stored measurements', () => {
  it('replay: the first trials of the random-initial-weights test give the stored time near the light and homeostasis', () => {
    for (const c of ['extended', 'basic'] as const) {
      const r = randomInitTrial(presetRobot(c), c, 1);
      expect(r.near).toBeCloseTo(MEASURED.init[c].near[0], 4);
      expect(r.homeo).toBeCloseTo(MEASURED.init[c].homeo[0], 4);
    }
  });

  it('ten runs of each network for 4,000 generations, as in the paper; the presets are the runs named in the init test', () => {
    const s = summary();
    expect(s.runs).toEqual({ extended: 10, basic: 10, basicDark: 10 });
    for (const c of ['extended', 'basic', 'basicDark'] as const) expect(PRESETS[c].source.startsWith(MEASURED.init[c].run)).toBe(true);
    expect(MEASURED.gens).toBe(4000);
    for (const c of ['extended', 'basic', 'basicDark'] as const) expect(MEASURED.fitness[c].length).toBe(4000 / MEASURED.fitnessEvery + 1);
  });

  it('the main result: every extended robot recovers from the swap more often than every basic one', () => {
    const rate = (r: { adapted: number; recovered: number }) => (r.adapted ? r.recovered / r.adapted : 0);
    const extRates = MEASURED.runs.filter((r) => r.condition === 'extended').map(rate);
    const basicRates = MEASURED.runs.filter((r) => r.condition !== 'extended').map(rate);
    expect(Math.min(...extRates)).toBeGreaterThan(0.5);
    expect(Math.max(...basicRates)).toBeLessThan(0.1);
    // Every run's robot adapted to its initial weights in enough trials to test 100 swaps (no "never adapted" note).
    for (const r of MEASURED.runs) expect(r.adapted).toBeGreaterThanOrEqual(80);
  });

  it('every extended robot finds the light from more random starts than every basic one', () => {
    const good = (c: string) => MEASURED.runs.filter((r) => r.condition === c).map((r) => r.initGood);
    expect(Math.min(...good('extended'))).toBeGreaterThan(Math.max(...good('basic'), ...good('basicDark')));
  });

  it('the best-of-generation fitness flatters, the basic robots most; afresh, every extended robot scores above every basic one', () => {
    for (const r of MEASURED.runs) expect(r.fresh).toBeLessThan(r.stored);
    const of = (c: string) => MEASURED.runs.filter((r) => r.condition === c);
    const fresh = (c: string) => of(c).map((r) => r.fresh);
    expect(Math.min(...fresh('extended'))).toBeGreaterThan(Math.max(...fresh('basic'), ...fresh('basicDark')));
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const gap = (c: string) => mean(of(c).map((r) => r.stored - r.fresh));
    expect(gap('basic')).toBeGreaterThan(gap('extended'));
    expect(gap('basicDark')).toBeGreaterThan(gap('extended'));
    // The lines: extended levels off within the paper's 0.6 to 0.7, the basic ones above its ceilings of 0.2 and 0.3...
    const s = summary();
    expect(s.fitnessEnd.extended).toBeGreaterThan(0.6); expect(s.fitnessEnd.extended).toBeLessThan(0.7);
    expect(Math.min(s.fitnessEnd.basic, s.fitnessEnd.basicDark)).toBeGreaterThan(0.35);
    // ...and afresh the basic robots score about where the paper's basic curves level off.
    for (const c of ['basic', 'basicDark']) { expect(mean(fresh(c))).toBeGreaterThan(0.12); expect(mean(fresh(c))).toBeLessThan(0.32); }
  });

  it('the preset extended robot recovers in most tested trials but not all', () => {
    const r = MEASURED.runs.find((q) => PRESETS.extended.source.startsWith(q.name + ' '))!;
    expect(r.adapted).toBe(100);
    expect(r.recovered).toBeGreaterThan(80); expect(r.recovered).toBeLessThan(100);
  });

  it('when it fails, it settles with every neuron above gamma and the light out of reach', () => {
    // Initial weights 2: the first tested trial that does not recover within 300 lights of the swap (as swapTrial
    // runs it: the swap at the light after the robot adapts). One life of 310 lights checks both.
    const a = runLife(ext, 'extended', 2, { sources: 100, stop: (ap, n) => runEnd(ap, 0, n) >= 0 });
    const swapAt = runEnd(a.approached, 0, a.n) + 1;
    expect(swapAt).toBe(10);
    const l = runLife(ext, 'extended', 2, { sources: swapAt + 300, swapAt });
    expect(runEnd(l.approached, swapAt, l.n)).toBe(-1);
    let homeo = 0, approached = 0;
    for (let s = l.n - 100; s < l.n; s++) { homeo += l.homeo[s]; approached += l.approached[s]; }
    expect(homeo / 100).toBeGreaterThan(0.999);
    expect(approached).toBe(0);
  }, 30000);

  it('homeostasis went with success in two extended runs of ten, and every extended robot is unsettled in the dark', () => {
    const s = summary();
    expect(s.corr.length).toBe(10);
    expect(s.corrWith.length).toBe(2);
    expect(Math.max(...s.corrWithout)).toBeLessThan(0.2);
    expect(s.darkMin).toBeGreaterThan(0.99);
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

  it('the initial weights of the swap figure: the robot adapts, recovers from the swap, and adapts again when it is undone', () => {
    const seed = START.swap;
    const a = runLife(ext, 'extended', seed, { sources: 60, stop: (ap, n) => runEnd(ap, 0, n) >= 0 });
    const adapted = runEnd(a.approached, 0, a.n);
    expect(adapted).toBe(11);
    const sw = adapted + 1;
    const b = runLife(ext, 'extended', seed, { sources: sw + 120, swapAt: sw, stop: (ap, n) => n > sw && runEnd(ap, sw, n) >= 0 });
    const rec = runEnd(b.approached, sw, b.n);
    expect(rec).toBe(27);
    const sb = rec + 1;
    const c = runLife(ext, 'extended', seed, { sources: sb + 120, swapAt: sw, swapBackAt: sb, stop: (ap, n) => n > sb && runEnd(ap, sb, n) >= 0 });
    expect(runEnd(c.approached, sb, c.n)).toBe(40);
  });

  it('from the initial weights of the life figure: before it has the knack its weights drift; after, its neurons stay above gamma and they stop changing', () => {
    const sim = new ExtSim(ext, 'extended', START.life);
    const stepsPer = 10000;
    const stats = (from: number, to: number) => {
      let homeo = 0, plastic = 0;
      for (let s = from; s < to; s++) { sim.nextSource(); for (let k = 0; k < stepsPer; k++) { sim.step(); homeo += sim.homeostatic; plastic += sim.plastic ? 1 : 0; } }
      const steps = (to - from) * stepsPer;
      return { homeo: homeo / (N * steps), plastic: plastic / steps };
    };
    // Lights 1 to 8 come before the ten in a row (9 to 18, index 17 the last); then 27 more.
    const a = runLife(ext, 'extended', START.life, { sources: 60, stop: (ap, n) => runEnd(ap, 0, n) >= 0 });
    expect(runEnd(a.approached, 0, a.n)).toBe(17);
    const before = stats(0, 8); stats(8, 18); const after = stats(18, 45);
    expect(before.plastic).toBeGreaterThan(0.5);
    expect(after.plastic).toBeLessThan(0.002);
    expect(after.homeo).toBeGreaterThan(0.999);
  });

  it('a settled basic robot stays settled when its sensors are swapped', () => {
    const basic = presetRobot('basic');
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const l = runLife(basic, 'basic', seed, { sources: 40, swapAt: 20 });
      let h = 0; for (let s = 20; s < 40; s++) h += l.homeo[s];
      expect(h / 20).toBeGreaterThan(0.95);
    }
  }, 30000);
});
