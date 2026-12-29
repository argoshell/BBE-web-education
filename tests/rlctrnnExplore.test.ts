// Claims made on the RL-CTRNN explorable (src/ui/explore/rlctrnn), checked numerically.
import { beforeAll, describe, expect, it } from 'vitest';
import pre from '../src/sim/agents/rlctrnn/precomputed.json';
import { NpRandom } from '../src/sim/core/npRandom';
import { outputChange, RlCtrnn, type RlParams } from '../src/sim/agents/rlctrnn/model';
import { OscillatorTask, type TaskParams } from '../src/sim/agents/rlctrnn/task';
import {
  BEST, distance, landscape, learnPath, meanCurve, perturbed, REGIMES, rlCurve, SCRATCH_NET, SCRATCH_TASK, searchCurve, START2, withWeights,
  type Curve, type Regime, type RlCurve,
} from '../src/sim/agents/rlctrnn/explore';
import { decoyLandscape, HotColdGame, SingleLearner } from '../src/sim/agents/rlctrnn/single';

interface StoredCurve { t: number[]; fit: number[] }
interface StoredMeta { v: number; t: number[]; amp: number[]; fit: number[]; converged: number; finalFit: number[] }
const P = pre as unknown as {
  far: { seed: number; jump: number };
  compare: { start: number[]; startFit: number; rl: StoredCurve; settle: StoredCurve; hill: StoredCurve; walk: StoredCurve; rlFinal: number[]; settleFinal: number[]; hillFinal: number[]; walkFinal: number[]; settleConverged: number };
  grid: number[][]; gridSettle: number[][];
  meta: Record<string, { runs: StoredMeta[] }>;
  sizes: { n: number; f0: number; f: number }[];
};
const ORIG = outputChange(START2);
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
/** The precomputed file keeps three decimals. */
const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** The far start of the comparisons: the evolved oscillator's weights moved a distance 8 along a random direction. */
const FAR = perturbed(START2, P.far.seed, P.far.jump);

describe('one wobbling weight', () => {
  it('finds a target, shrinking its wobble, and finds it again when it moves', () => {
    const s = new SingleLearner(5, 0, 1);
    for (let k = 0; k < 2000; k++) s.step();
    expect(Math.abs(s.center - 5)).toBeLessThan(0.3);
    expect(s.amp).toBeLessThan(1);
    s.target = -3;
    for (let k = 0; k < 3000; k++) s.step();
    expect(Math.abs(s.center + 3)).toBeLessThan(0.3);
  });
});

describe('the hot-or-cold game (decoy and peak)', () => {
  const TARGETS = [6, -5, 5, -6];
  const play = (target: number, policy: (g: HotColdGame, amp: number, t: number) => number, T = 120) => {
    const g = new HotColdGame(target, 1); let amp = 1;
    for (let t = 0; t < T && !g.won; t += 0.01) { amp = Math.max(0, Math.min(4, policy(g, amp, t))); g.step(amp); }
    return g;
  };
  it('a small wobble feels nothing on the flat and gets nowhere', () => {
    for (const target of TARGETS) expect(Math.abs(play(target, () => 0.3).learner.center)).toBeLessThan(0.5);
  });
  it('a wide wobble carries the weight past the target, and narrowing once it stops moving loses', () => {
    for (const target of TARGETS) {
      const wide = play(target, () => 3);
      expect(wide.won).toBe(false);
      expect(Math.abs(wide.learner.center)).toBeGreaterThan(Math.abs(target) + 0.5);
      expect(play(target, (_, __, t) => (t < 60 ? 3 : 0.3)).won).toBe(false);
    }
  });
  it('exploring widely and narrowing fast when the signal turns strong wins', () => {
    const watch = (g: HotColdGame, a: number) => a + (Math.abs(g.signal) > 0.3 ? -2 : 0.5) * 0.01;
    for (const target of TARGETS) expect(play(target, watch).won).toBe(true);
  });
  it('the rule itself: from ±2 it never starts; from ±3 it hovers near the target with a wide wobble', () => {
    for (const target of TARGETS) {
      const from = (amp: number) => {
        const l = new SingleLearner(target, 0, 1, 0.02, { initAmp: amp });
        l.landscape = decoyLandscape(target).perf;
        for (let k = 0; k < 12000; k++) l.step();
        return l;
      };
      expect(Math.abs(from(2).center)).toBeLessThan(0.1);
      const l3 = from(3);
      expect(Math.abs(l3.center - target)).toBeLessThan(2);
      expect(l3.amp).toBeGreaterThan(2.2); expect(l3.amp).toBeLessThan(2.9);
    }
  });
});

describe('the game with the rule setting the wobble', () => {
  const run = (target: number, convRate: number) => {
    const g = new HotColdGame(target, 1, 0.5, 2, { initAmp: 3, convRate, learnRate: 0.02 });
    for (let k = 0; k < 20000 && !g.won; k++) g.step(0);
    return g;
  };
  it('from ±3, beta = 0.0017 hovers, 0.01 pins the target down, 0.02 freezes short of it', () => {
    for (const target of [6, -5, 5, -6]) {
      const slow = run(target, 0.0017);
      expect(slow.won).toBe(false); expect(slow.learner.amp).toBeGreaterThan(2);
      expect(run(target, 0.01).won).toBe(true);
      const fast = run(target, 0.02);
      expect(fast.won).toBe(false); expect(fast.learner.amp).toBeLessThan(0.05);
      expect(Math.abs(fast.learner.center - target)).toBeGreaterThan(0.5);
      expect(Math.abs(fast.learner.center)).toBeLessThan(Math.abs(target));
    }
  });
});

describe('the hook', () => {
  it('starts nearly still and, in the settling regime, settles on a good oscillator', () => {
    const far = perturbed(START2, 2, 2);
    expect(outputChange(far) / ORIG).toBeLessThan(0.05);
    const p = learnPath(far, 0, 1000, REGIMES.settle.net, REGIMES.settle.task);
    expect(p.converged).toBe(true);
    expect(p.end).toBeGreaterThan(150); expect(p.end).toBeLessThan(300);
    expect(outputChange({ ...START2, weights: p.w[p.w.length - 1] }) / ORIG).toBeGreaterThan(0.9);
    // Nothing is learned in the first 100 s
    const k100 = p.t.findIndex((t) => t >= 99);
    expect(p.w[k100]).toEqual(p.w[0]);
  });
  it('with the code’s settings the wobble never dies away', () => {
    const p = learnPath(perturbed(START2, 2, 2), 0, 2000);
    expect(p.converged).toBe(false);
    expect(Math.min(...p.amp.slice(-100))).toBeGreaterThan(1);
    expect(outputChange({ ...START2, weights: p.w[p.w.length - 1] }) / ORIG).toBeGreaterThan(0.9);
  });
});

describe('the fitness landscape slice (self-connections)', () => {
  it('has far more intermediate values with transients than after 250 s', () => {
    const a = landscape(START2, 0, 3, 17, false).flat(), b = landscape(START2, 0, 3, 17, true).flat();
    const mid = (v: number[]) => { const m = Math.max(...v); return v.filter((x) => x > 0.05 * m && x < 0.5 * m).length / v.length; };
    const dark = (v: number[]) => { const m = Math.max(...v); return v.filter((x) => x < 0.02 * m).length / v.length; };
    expect(mid(a)).toBeGreaterThan(2 * mid(b));
    expect(dark(b)).toBeGreaterThan(0.5);
    expect(dark(b)).toBeGreaterThan(dark(a) + 0.2);
  });
});

describe('learning curves and the baseline searches', () => {
  it('rlCurve samples a run on a fixed grid of times and reports when, and whether, the wobble died away', () => {
    const settings = { ...REGIMES.settle.net, initAmp: 1 };
    const c = rlCurve(FAR, 2000, { duration: 2000, every: 20, net: settings, task: REGIMES.settle.task });
    // The same run stepped by hand: fitness of the weight centers, amplitude, running average and centers at 20, 40, ... s
    const net = new RlCtrnn(2, settings, new NpRandom(2000));
    net.setCircuit(FAR);
    const task = new OscillatorTask(net, { ...REGIMES.settle.task, duration: 2000 });
    const want = { t: [0], fit: [outputChange(FAR)], amp: [1], avg: [0], w: [Array.from(FAR.weights)] };
    for (let j = 1; j <= 100; j++) {
      while (!task.done && task.k < j * 2000) task.step();
      want.t.push(20 * j); want.fit.push(outputChange(net.circuit())); want.amp.push(net.amp); want.avg.push(task.avg); want.w.push(Array.from(net.weights));
    }
    expect({ t: c.t, fit: c.fit, amp: c.amp, avg: c.avg, w: c.w }).toEqual(want);
    // This run stops when its amplitude falls under 0.05, long before the 2000 s are up: that moment is its end
    expect(task.k).toBeLessThan(task.totalSteps);
    expect(net.amp).toBeLessThan(0.05);
    expect(c.converged).toBe(true);
    expect(c.end).toBe(task.k * 0.01);
    expect(c.end).toBeGreaterThan(100);
    expect(c.end).toBeLessThan(1000);
    // The amplitude was still up at the sample before the end, and nothing changes after it
    const after = c.t.findIndex((t) => t >= c.end);
    expect(c.amp[after - 1]).toBeGreaterThan(0.05);
    expect(new Set(c.fit.slice(after)).size).toBe(1);
    expect(c.w[after]).toEqual(c.w[100]);

    // A run still exploring when its time is up has not converged, and ends at its duration
    const open = rlCurve(FAR, 1000, { duration: 200, every: 50, ...REGIMES.explore });
    expect(open.t).toEqual([0, 50, 100, 150, 200]);
    expect(Math.min(...open.amp)).toBeGreaterThan(0.05);
    expect(open.converged).toBe(false);
    expect(open.end).toBe(200);
  });

  it('searchCurve: the hill climber keeps a step only if it is no worse; the random walk always steps and reports its best so far', () => {
    const T = 10, steps = 30, m = 8, seed = 1003;
    // The paper's baselines (Section 2.4), written out: every iteration adds a uniform step in [−8, 8] to each weight
    // (kept within ±16) and scores the new circuit over 10 s
    const reference = (kind: 'hill' | 'walk') => {
      const rng = new NpRandom(seed), fit = [outputChange(FAR, { duration: T })];
      let w = FAR.weights, here = fit[0], best = fit[0];
      for (let k = 0; k < steps; k++) {
        const cand = w.map((x) => Math.max(-16, Math.min(16, x + rng.uniform(-m, m))));
        const f = outputChange({ ...FAR, weights: cand }, { duration: T });
        if (kind === 'walk' || f >= here) { w = cand; here = f; }
        best = Math.max(best, f);
        fit.push(kind === 'walk' ? best : here);
      }
      return fit;
    };
    const hill = searchCurve('hill', FAR, seed, { mutation: m, duration: T * steps }), walk = searchCurve('walk', FAR, seed, { mutation: m, duration: T * steps });
    // Time counts 10 s per evaluation, from 0
    expect(hill.t).toEqual(Array.from({ length: steps + 1 }, (_, k) => T * k));
    expect(walk.t).toEqual(hill.t);
    expect(hill.fit).toEqual(reference('hill'));
    expect(walk.fit).toEqual(reference('walk'));
    // Neither curve ever falls; they share the first candidate and part ways later
    for (let k = 1; k <= steps; k++) { expect(hill.fit[k]).toBeGreaterThanOrEqual(hill.fit[k - 1]); expect(walk.fit[k]).toBeGreaterThanOrEqual(walk.fit[k - 1]); }
    expect(hill.fit[1]).toBe(walk.fit[1]);
    expect(hill.fit).not.toEqual(walk.fit);
    // Steps of size 0 go nowhere: a flat curve at the start's fitness. A shorter evaluation changes the clock and the score
    const still = searchCurve('hill', FAR, seed, { mutation: 0, duration: 30 });
    expect(still).toEqual({ t: [0, 10, 20, 30], fit: new Array(4).fill(outputChange(FAR)) });
    const quick = searchCurve('walk', FAR, seed, { mutation: 0, duration: 20, evalTime: 5 });
    expect(quick).toEqual({ t: [0, 5, 10, 15, 20], fit: new Array(5).fill(outputChange(FAR, { duration: 5 })) });
  });

  it('meanCurve averages curves point by point, a shorter curve counting at its last value', () => {
    expect(meanCurve([{ t: [0, 1, 2], fit: [1, 2, 3] }, { t: [0, 1, 2], fit: [3, 4, 8] }])).toEqual({ t: [0, 1, 2], fit: [2, 3, 5.5] });
    expect(meanCurve([{ t: [0, 1, 2], fit: [1, 2, 3] }, { t: [0, 1], fit: [3, 5] }]).fit).toEqual([2, 3.5, 4]);
    expect(meanCurve([{ t: [0, 4], fit: [0.25, 0.75] }])).toEqual({ t: [0, 4], fit: [0.25, 0.75] });
  });
});

describe('against simple searches', () => {
  // The whole comparison (the paper's Fig. 3) is run again here, as scripts/rlctrnn-precompute.ts runs it: 100 runs each of
  // the RL rule in both regimes, the hill climber and the random walk (steps of ±8), 2000 s from the far start, seeds
  // 1000-1099. The claims below are made of these runs; the file the page reads must hold the same numbers.
  const D = 2000, R = 100;
  let rl: RlCurve[] = [], settle: RlCurve[] = [], hill: Curve[] = [], walk: Curve[] = [];
  beforeAll(() => {
    rl = Array.from({ length: R }, (_, k) => rlCurve(FAR, 1000 + k, { duration: D, every: 20, ...REGIMES.explore }));
    settle = Array.from({ length: R }, (_, k) => rlCurve(FAR, 1000 + k, { duration: D, every: 20, ...REGIMES.settle }));
    hill = Array.from({ length: R }, (_, k) => searchCurve('hill', FAR, 1000 + k, { mutation: 8, duration: D }));
    walk = Array.from({ length: R }, (_, k) => searchCurve('walk', FAR, 1000 + k, { mutation: 8, duration: D }));
  }, 120000);
  const finals = (cs: Curve[]) => cs.map((c) => r3(c.fit[c.fit.length - 1] / ORIG));
  const meanFit = (cs: Curve[]) => meanCurve(cs.map((c) => ({ t: c.t, fit: c.fit.map((f) => f / ORIG) }))).fit.map(r3);

  it('the stored comparison is what the model gives: the start, every final fitness and all four mean curves', () => {
    const c = P.compare;
    expect(c.start).toEqual(FAR.weights.map(r3));
    expect(c.startFit).toBe(r3(outputChange(FAR) / ORIG));
    expect(c.rlFinal).toEqual(finals(rl));
    expect(c.settleFinal).toEqual(finals(settle));
    expect(c.hillFinal).toEqual(finals(hill));
    expect(c.walkFinal).toEqual(finals(walk));
    expect(c.settleConverged).toBe(settle.filter((r) => r.converged).length);
    expect(c.rl).toEqual({ t: rl[0].t, fit: meanFit(rl) });
    expect(c.settle).toEqual({ t: settle[0].t, fit: meanFit(settle) });
    expect(c.hill).toEqual({ t: hill[0].t, fit: meanFit(hill) });
    expect(c.walk).toEqual({ t: walk[0].t, fit: meanFit(walk) });
    // The curves start at the far start's fitness, at time 0
    expect([c.rl.t[0], c.hill.t[0], c.rl.fit[0], c.hill.fit[0]]).toEqual([0, 0, c.startFit, c.startFit]);
  });
  it('the exploring RL rule keeps pace with the hill climber and beats the random walk', () => {
    expect(outputChange(FAR) / ORIG).toBeLessThan(0.05);
    expect(mean(finals(rl))).toBeGreaterThan(0.9); expect(mean(finals(hill))).toBeGreaterThan(0.9);
    expect(Math.abs(mean(finals(rl)) - mean(finals(hill)))).toBeLessThan(0.05);
    expect(mean(finals(walk))).toBeLessThan(0.65);
    // With the code's settings no run ever stops exploring
    expect(rl.filter((r) => r.converged)).toHaveLength(0);
  });
  it('the settling rule almost always stops exploring, about half the time on a good oscillator', () => {
    expect(settle.filter((r) => r.converged).length).toBeGreaterThan(95);
    const good = finals(settle).filter((v) => v > 0.9).length;
    expect(good).toBeGreaterThan(40); expect(good).toBeLessThan(60);
  });
});

describe('how far can it come from', () => {
  // The paper's Fig. 5: every combination of the four weights over −16 .. 16 in steps of 4 (6,561 starts), 10,000 s each,
  // in both regimes. That is too long to run again here, so each test below runs a few of the starts as
  // scripts/rlctrnn-precompute.ts does and requires the stored row to match, before reading the stored ensemble.
  const VALS = [-16, -12, -8, -4, 0, 4, 8, 12, 16];
  const weightsOf = (i: number) => [VALS[Math.floor(i / 729) % 9], VALS[Math.floor(i / 81) % 9], VALS[Math.floor(i / 9) % 9], VALS[i % 9]];
  const final = (i: number, regime: Regime) => {
    const net = new RlCtrnn(2, REGIMES[regime].net, new NpRandom(i));
    net.setCircuit(withWeights(START2, weightsOf(i)));
    const task = new OscillatorTask(net, { ...REGIMES[regime].task, duration: 10000 });
    while (!task.done) task.step();
    return r3(outputChange(net.circuit()) / ORIG);
  };
  it('the precomputed grid still matches the model (start 1234, both regimes)', () => {
    const i = 1234;
    expect(r3(outputChange(withWeights(START2, weightsOf(i))) / ORIG)).toBe(P.grid[i][1]);
    expect(final(i, 'explore')).toBe(P.grid[i][2]);
    expect(final(i, 'settle')).toBe(P.gridSettle[i][2]);
  }, 30000);
  const bins = (rows: number[][]) => [0, 10, 20, 30, 40].map((lo) => { const r = rows.filter((g) => g[0] >= lo && g[0] < (lo === 40 ? 55 : lo + 10)); return r.filter((g) => g[2] > 0.9).length / r.length; });
  it('success falls with distance: almost all near, none from the far corners', () => {
    expect(P.grid).toHaveLength(6561);
    // Every row's distance from the evolved weights and its start's own fitness, computed again
    const off = P.grid.flatMap((g, i) => (g[0] === r3(distance(weightsOf(i), START2.weights)) && g[1] === r3(outputChange(withWeights(START2, weightsOf(i))) / ORIG) ? [] : [i]));
    expect(off).toEqual([]);
    // Two of the runs, again: a start 2 away that ends on a good oscillator, and the far corner (all −16) that goes nowhere
    expect(P.grid[4298][0]).toBeLessThan(2);
    expect(final(4298, 'explore')).toBe(P.grid[4298][2]);
    expect(P.grid[4298][2]).toBeGreaterThan(0.9);
    expect(weightsOf(0)).toEqual([-16, -16, -16, -16]);
    expect(P.grid[0][0]).toBeGreaterThan(40);
    expect(final(0, 'explore')).toBe(P.grid[0][2]);
    expect(P.grid[0][2]).toBeLessThan(0.1);
    const b = bins(P.grid);
    expect(Math.max(...P.grid.map((g) => g[0]))).toBeLessThan(55);
    expect(b[0]).toBeGreaterThan(0.95); expect(b[4]).toBe(0);
    for (let k = 1; k < 5; k++) expect(b[k]).toBeLessThan(b[k - 1]);
  }, 30000);
  it('the settling learner succeeds less often at every distance', () => {
    // The two files describe the same starts
    expect(P.gridSettle.map((g) => [g[0], g[1]])).toEqual(P.grid.map((g) => [g[0], g[1]]));
    // Two starts, run again in both regimes, from which the exploring learner reaches a good oscillator and the settling
    // one stops short
    for (const i of [4949, 6505]) {
      expect(final(i, 'explore')).toBe(P.grid[i][2]);
      expect(final(i, 'settle')).toBe(P.gridSettle[i][2]);
      expect(P.grid[i][2]).toBeGreaterThan(0.9);
      expect(P.gridSettle[i][2]).toBeLessThan(0.5);
    }
    const a = bins(P.grid), s = bins(P.gridSettle);
    for (let k = 0; k < 4; k++) expect(s[k]).toBeLessThan(a[k]);
  }, 30000);
});

describe('metaparameters (settling regime)', () => {
  // The paper's Figs. 6-9: one setting of the settling regime changed at a time, 10 runs of 2000 s from the far start
  // (seeds 2000-2009), as scripts/rlctrnn-precompute.ts runs them. Each sweep value a claim uses is run again here and
  // must equal the stored entry: how many runs converged, every final fitness, and the mean amplitude and fitness curves.
  const APPLY: Record<string, (v: number) => { net?: Partial<RlParams>; task?: Partial<TaskParams> }> = {
    initAmp: (v) => ({ net: { initAmp: v } }),
    convRate: (v) => ({ net: { convRate: v } }),
    periodMin: (v) => ({ net: { periodMin: v, periodMax: 2 * v } }),
    // A running average over about v steps
    window: (v) => ({ task: { updateRate: 1 / v } }),
  };
  const done = new Map<string, { converged: number; finalFit: number[] }>();
  const run = (key: string, v: number) => {
    const hit = done.get(`${key}:${v}`);
    if (hit) return hit;
    const m = APPLY[key](v);
    const runs = Array.from({ length: 10 }, (_, k) => rlCurve(FAR, 2000 + k, { duration: 2000, every: 20, net: { ...REGIMES.settle.net, ...m.net }, task: { ...REGIMES.settle.task, ...m.task } }));
    const meanOf = (f: (r: RlCurve) => number[]) => runs[0].t.map((_, j) => r3(runs.reduce((sum, r) => sum + f(r)[j], 0) / runs.length));
    const got = { v, t: runs[0].t, amp: meanOf((r) => r.amp), fit: meanOf((r) => r.fit.map((f) => f / ORIG)), converged: runs.filter((r) => r.converged).length, finalFit: runs.map((r) => r3(r.fit[r.fit.length - 1] / ORIG)) };
    const stored = P.meta[key].runs.find((r) => r.v === v)!;
    expect({ key, ...got }).toEqual({ key, v: stored.v, t: stored.t, amp: stored.amp, fit: stored.fit, converged: stored.converged, finalFit: stored.finalFit });
    done.set(`${key}:${v}`, got);
    return got;
  };
  it('the stored sweeps are what the model gives, for every value of every metaparameter', () => {
    expect(Object.keys(P.meta).sort()).toEqual(Object.keys(APPLY).sort());
    for (const key of Object.keys(APPLY)) {
      expect(P.meta[key].runs).toHaveLength(4);
      for (const r of P.meta[key].runs) run(key, r.v);
    }
  }, 60000);
  it('initial wobble: too small settles early on worse circuits, too large never settles', () => {
    expect(run('initAmp', 1).converged).toBe(10); expect(mean(run('initAmp', 1).finalFit)).toBeLessThan(mean(run('initAmp', 4).finalFit) - 0.2);
    expect(run('initAmp', 8).converged).toBe(0); expect(mean(run('initAmp', 8).finalFit)).toBeLessThan(0.5);
  }, 60000);
  it('convergence rate: slow never settles, fast settles prematurely', () => {
    expect(run('convRate', 0.03).converged).toBe(0);
    expect(run('convRate', 1).converged).toBe(10); expect(mean(run('convRate', 1).finalFit)).toBeLessThan(0.5);
  }, 60000);
  it('periods: too short and the learner struggles', () => {
    expect(mean(run('periodMin', 0.5).finalFit)).toBeLessThan(0.3);
    expect(mean(run('periodMin', 2).finalFit)).toBeGreaterThan(0.9);
  }, 60000);
  it('averaging window: short windows never settle, a very long one settles prematurely', () => {
    expect(run('window', 100).converged).toBe(0); expect(run('window', 300).converged).toBe(0);
    expect(run('window', 3000).converged).toBe(10);
    expect(mean(run('window', 3000).finalFit)).toBeLessThan(mean(run('window', 300).finalFit));
  }, 60000);
});

describe('everything at once: sizes 2 to 10, weights and biases', () => {
  // The paper's Fig. 10: 100 random circuits of each size learn for 10,000 s with weights and biases fluctuating. Running
  // all 900 again takes too long; each test runs a few as scripts/rlctrnn-precompute.ts does (a random circuit drawn from
  // numpy's generator seeded with the run's number, the from-scratch settings) and requires the stored entry to match.
  const scratch = (n: number, seed: number) => {
    const rng = new NpRandom(seed), net = new RlCtrnn(n, SCRATCH_NET, rng);
    rng.seed(seed); net.randomize();
    const f0 = outputChange(net.circuit());
    const task = new OscillatorTask(net, { ...SCRATCH_TASK, duration: 10000 });
    while (!task.done) task.step();
    return { n, f0: r3(f0), f: r3(outputChange(net.circuit())) };
  };
  /** Entries are stored by size, then seed. */
  const stored = (n: number, seed: number) => P.sizes[(n - 2) * 100 + seed];
  it('almost every random circuit improves, to a median around 0.65, at every size', () => {
    expect(P.sizes).toHaveLength(900);
    for (const [n, seed] of [[2, 0], [2, 1], [2, 2], [3, 5]]) {
      const again = scratch(n, seed);
      expect(again).toEqual(stored(n, seed));
      expect(again.f).toBeGreaterThan(again.f0 + 0.05);
    }
    // ...and one of the few that does not: seed 4 of size 2 starts and stays at rest
    expect(scratch(2, 4)).toEqual({ n: 2, f0: 0, f: 0 });
    expect(stored(2, 4)).toEqual({ n: 2, f0: 0, f: 0 });
    for (let n = 2; n <= 10; n++) {
      const r = P.sizes.filter((s) => s.n === n);
      expect(r).toHaveLength(100);
      expect(r.filter((s) => s.f > s.f0 + 0.05).length).toBeGreaterThanOrEqual(95);
      expect(median(r.map((s) => s.f0))).toBeLessThan(0.05);
      expect(median(r.map((s) => s.f))).toBeGreaterThan(0.6); expect(median(r.map((s) => s.f))).toBeLessThan(0.75);
    }
  }, 60000);
  it('the learned circuits stay below the best evolved ones, more so the bigger they are', () => {
    // One learner of each of three sizes, run again: each ends below the best evolved circuit of its size
    for (const [n, seed] of [[2, 3], [5, 0], [10, 0]]) {
      const again = scratch(n, seed);
      expect(again).toEqual(stored(n, seed));
      expect(again.f).toBeLessThan(outputChange(BEST[n]));
    }
    const gap = (n: number) => outputChange(BEST[n]) - median(P.sizes.filter((s) => s.n === n).map((s) => s.f));
    expect(gap(2)).toBeGreaterThan(0); expect(gap(10)).toBeGreaterThan(2);
    expect(gap(10)).toBeGreaterThan(gap(5)); expect(gap(5)).toBeGreaterThan(gap(2));
  }, 60000);
});
