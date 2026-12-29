// Checks behind the claims of the extended homeostatic adaptation explorable (src/ui/explore/extended/): the stored
// measurements replay, the live figures' default initial weights do what the goals ask, and the numbers and
// statements of the text hold for the evolved robots.

import { describe, expect, it } from 'vitest';
import { randomInitTrial, runEnd, runLife, swapTrial } from '../src/sim/agents/extended/experiments';
import { CONDITIONS, decode, ExtSim, fitness, N, trial, type Condition, type Robot } from '../src/sim/agents/extended/model';
import { RandomState } from '../src/sim/core/random';
import { MEASURED, PRESETS, START, presetRobot, summary } from '../src/ui/explore/extended/extData';

const ext = presetRobot('extended');
const CONDS = ['extended', 'basic', 'basicDark'] as const;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
/** The stored row of the run a condition's preset robot comes from. */
const presetRun = (c: Condition) => MEASURED.runs.find((q) => PRESETS[c].source.startsWith(q.name + ' '))!;
/** An evaluation as in the evolution runs: three light and three dark trials of eight lights (docs/PLAN.md). */
const RUN_FITNESS = { sources: 8, lightTrials: 3, darkTrials: 3, rho: 0.5 };
/** The stored "fitness afresh" of a robot: the mean of 50 evaluations with the seeds of scripts/extended-experiments.ts. */
const afresh = (robot: Robot, c: Condition, evals = MEASURED.evals) => {
  const rs = Array.from({ length: evals }, (_, k) => fitness(robot, c, new RandomState(1000 + k), RUN_FITNESS));
  return { F: mean(rs.map((r) => r.F)), fs: mean(rs.map((r) => r.fs)), fh: mean(rs.map((r) => r.fh)), fNh: mean(rs.map((r) => r.fNh)) };
};

describe('stored measurements', () => {
  // The stored tests were run on thirty evolved robots; the three presets are the only ones kept in the repo, so
  // the replays below are of their rows. Each claim the page makes from the stored numbers is checked with the
  // replay of the quantity it rests on.

  it('the presets: each robot is what its genome decodes to and comes from the run named in the stored init test; ten runs of each network for 4,000 generations, as in the paper', () => {
    for (const c of CONDS) {
      expect(PRESETS[c].condition).toBe(c);
      expect(decode(PRESETS[c].genome)).toEqual(PRESETS[c].robot);
      expect(PRESETS[c].source.startsWith(MEASURED.init[c].run)).toBe(true);
      expect(presetRun(c).condition).toBe(c);
      expect(MEASURED.fitness[c].length).toBe(4000 / MEASURED.fitnessEvery + 1);
    }
    expect(summary().runs).toEqual({ extended: 10, basic: 10, basicDark: 10 });
    expect(MEASURED.gens).toBe(4000);
  });

  it('random initial weights (Figure 2): the first five stored trials of each preset replay, and its run\'s row summarizes its hundred; every extended robot finds the light from more random starts than every basic one', () => {
    const pearson = (x: number[], y: number[]) => {
      const mx = mean(x), my = mean(y);
      return mean(x.map((v, i) => (v - mx) * (y[i] - my))) / Math.sqrt(mean(x.map((v) => (v - mx) ** 2)) * mean(y.map((v) => (v - my) ** 2)));
    };
    for (const c of CONDS) {
      const stored = MEASURED.init[c], run = presetRun(c);
      for (let seed = 1; seed <= 5; seed++) {
        const r = randomInitTrial(presetRobot(c), c, seed);
        expect(r.near).toBeCloseTo(stored.near[seed - 1], 4);
        expect(r.homeo).toBeCloseTo(stored.homeo[seed - 1], 4);
      }
      // The run's row: trials near the light more than half the time, mean homeostasis, and their correlation
      expect(stored.near).toHaveLength(100);
      expect(run.initTrials).toBe(100);
      expect(run.initGood).toBe(stored.near.filter((v) => v > 0.5).length);
      expect(summary().init[c].good).toBe(run.initGood);
      expect(run.initHomeo).toBeCloseTo(mean(stored.homeo), 3);
      expect(run.initCorr).toBeCloseTo(pearson(stored.near, stored.homeo), 2);
    }
    const good = (c: string) => MEASURED.runs.filter((r) => r.condition === c).map((r) => r.initGood);
    expect(Math.min(...good('extended'))).toBeGreaterThan(Math.max(...good('basic'), ...good('basicDark')));
    // The basic robots keep their neurons in their region nearly all the time
    for (const r of MEASURED.runs.filter((q) => q.condition !== 'extended')) expect(r.initHomeo).toBeGreaterThan(0.99);
    // Homeostasis went with success in two extended runs of ten
    const s = summary();
    expect(s.corr.length).toBe(10);
    expect(s.corrWith.length).toBe(2);
    expect(Math.max(...s.corrWithout)).toBeLessThan(0.2);
  }, 30000);

  it('the swap test (Figure 3): the first trials of the extended and the basic preset replay within the stored counts; every extended robot recovers more often than every basic one', () => {
    // The stored counts are over the first 100 trials that adapt (initial weights 1, 2, 3, ...). All of them take
    // minutes (replayed once outside the suite: the extended preset's 100 are among weights 1 to 108, and 86 recover,
    // as stored); here the first ten of the extended preset and the first five of the basic one, which must fit
    // inside the stored counts.
    const replay = (c: Condition, seeds: number) => Array.from({ length: seeds }, (_, k) => swapTrial(presetRobot(c), c, k + 1));
    const fits = (c: Condition, trials: ReturnType<typeof replay>) => {
      const run = presetRun(c), adapted = trials.filter((t) => t.adapted >= 0), recovered = adapted.filter((t) => t.recovered >= 0);
      expect(run.adapted).toBe(100);
      expect(recovered.length).toBeLessThanOrEqual(run.recovered);
      expect(adapted.length - recovered.length).toBeLessThanOrEqual(run.adapted - run.recovered);
      for (const t of adapted) {
        // The swap comes with the light after the tenth approached in a row; a recovery is ten in a row after it
        expect(t.adapted).toBeGreaterThanOrEqual(9); expect(t.adapted).toBeLessThan(100);
        expect(t.swapAt).toBe(t.adapted + 1);
        if (t.recovered >= 0) { expect(t.recovered).toBeGreaterThanOrEqual(t.swapAt + 9); expect(t.recovered).toBeLessThan(t.swapAt + 300); }
      }
      return { adapted: adapted.length, recovered: recovered.length };
    };
    const e = replay('extended', 10), eN = fits('extended', e);
    // Most of the extended preset's trials adapt and most of those recover, but not all: weights 2 do not (the
    // failure the page shows, below)
    expect(eN.adapted).toBeGreaterThanOrEqual(8);
    expect(eN.recovered / eN.adapted).toBeGreaterThan(0.7);
    expect(e[1]).toEqual({ adapted: 9, swapAt: 10, recovered: -1 });
    const pr = presetRun('extended');
    expect(pr.recovered).toBeGreaterThan(80); expect(pr.recovered).toBeLessThan(100);
    // The basic preset: one stored recovery in 100, and none among its first trials that adapt
    const bN = fits('basic', replay('basic', 5));
    expect(bN.adapted).toBeGreaterThanOrEqual(1);
    expect(bN.recovered).toBe(0);
    // The main result, in the stored rows
    const rate = (r: { adapted: number; recovered: number }) => (r.adapted ? r.recovered / r.adapted : 0);
    const extRates = MEASURED.runs.filter((r) => r.condition === 'extended').map(rate);
    const basicRates = MEASURED.runs.filter((r) => r.condition !== 'extended').map(rate);
    expect(Math.min(...extRates)).toBeGreaterThan(0.5);
    expect(Math.max(...basicRates)).toBeLessThan(0.1);
    // Every run's robot adapted to its initial weights in enough trials to test 100 swaps (no "never adapted" note).
    for (const r of MEASURED.runs) expect(r.adapted).toBeGreaterThanOrEqual(80);
  }, 60000);

  it('fitness afresh: the basic preset\'s 50 new evaluations replay; the best-of-generation fitness flatters, the basic robots most, and afresh every extended robot scores above every basic one', () => {
    const run = presetRun('basic'), f = afresh(presetRobot('basic'), 'basic');
    expect(MEASURED.evals).toBe(50);
    expect(f.F).toBeCloseTo(run.fresh, 4);
    expect(f.fs).toBeCloseTo(run.freshParts.fs, 4);
    expect(f.fh).toBeCloseTo(run.freshParts.fh, 4);
    expect(run.freshParts.fNh).toBe(0);
    // The extended preset's 50 evaluations take longer than a test should (replayed once outside the suite: 0.5082,
    // as stored). Its dark term is nearly constant, so the first three evaluations give the stored figure to 0.001;
    // every extended robot is unsettled in the dark.
    const e = afresh(ext, 'extended', 3);
    expect(e.fNh).toBeCloseTo(presetRun('extended').freshParts.fNh, 3);
    expect(e.F).toBeGreaterThan(0.3);
    expect(summary().darkMin).toBeGreaterThan(0.99);
    for (const r of MEASURED.runs) expect(r.fresh).toBeLessThan(r.stored);
    const of = (c: string) => MEASURED.runs.filter((r) => r.condition === c);
    const fresh = (c: string) => of(c).map((r) => r.fresh);
    expect(Math.min(...fresh('extended'))).toBeGreaterThan(Math.max(...fresh('basic'), ...fresh('basicDark')));
    const gap = (c: string) => mean(of(c).map((r) => r.stored - r.fresh));
    expect(gap('basic')).toBeGreaterThan(gap('extended'));
    expect(gap('basicDark')).toBeGreaterThan(gap('extended'));
    // The lines: extended levels off within the paper's 0.6 to 0.7, the basic ones above its ceilings of 0.2 and 0.3...
    const s = summary();
    expect(s.fitnessEnd.extended).toBeGreaterThan(0.6); expect(s.fitnessEnd.extended).toBeLessThan(0.7);
    expect(Math.min(s.fitnessEnd.basic, s.fitnessEnd.basicDark)).toBeGreaterThan(0.35);
    // ...and afresh the basic robots score about where the paper's basic curves level off.
    for (const c of ['basic', 'basicDark']) { expect(mean(fresh(c))).toBeGreaterThan(0.12); expect(mean(fresh(c))).toBeLessThan(0.32); }
  }, 30000);

  it('fitness afresh with dark trials: the basic-with-dark preset\'s 50 evaluations replay, dark term included', () => {
    const run = presetRun('basicDark'), f = afresh(presetRobot('basicDark'), 'basicDark');
    expect(f.F).toBeCloseTo(run.fresh, 4);
    expect(f.fs).toBeCloseTo(run.freshParts.fs, 4);
    expect(f.fh).toBeCloseTo(run.freshParts.fh, 4);
    expect(f.fNh).toBeCloseTo(run.freshParts.fNh, 4);
  }, 40000);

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

});

describe('the text', () => {
  it('with alpha = -5 a lone neuron at rest fires at 0.007, and with alpha = 0 at 0.5', () => {
    // The model's neurons with every connection strength 0 (sin(w) = 0, and gamma = 0 so no weight changes), in the
    // dark, run until they rest (200 time units; the slowest time constant is 10)
    const rest = (c: Condition) => {
      const sim = new ExtSim({ ...presetRobot(c), gamma: 0 }, c, 1);
      sim.lit = false; sim.w.fill(0); sim.s.fill(0);
      for (let k = 0; k < 2000; k++) sim.step();
      expect(sim.plastic).toBe(false);
      return Array.from(sim.z);
    };
    for (const z of rest('extended')) expect(z).toBeCloseTo(0.0067, 4);
    for (const c of ['basic', 'basicDark'] as const) for (const z of rest(c)) expect(z).toBeCloseTo(0.5, 6);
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
