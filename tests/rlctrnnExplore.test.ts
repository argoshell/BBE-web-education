// Claims made on the RL-CTRNN explorable (src/ui/explore/rlctrnn), checked numerically.
import { describe, expect, it } from 'vitest';
import pre from '../src/sim/agents/rlctrnn/precomputed.json';
import { NpRandom } from '../src/sim/core/npRandom';
import { outputChange, RlCtrnn } from '../src/sim/agents/rlctrnn/model';
import { OscillatorTask } from '../src/sim/agents/rlctrnn/task';
import { BEST, landscape, learnPath, perturbed, REGIMES, START2, withWeights, type Regime } from '../src/sim/agents/rlctrnn/explore';
import { decoyLandscape, HotColdGame, SingleLearner } from '../src/sim/agents/rlctrnn/single';

const P = pre as unknown as {
  compare: { startFit: number; rlFinal: number[]; settleFinal: number[]; hillFinal: number[]; walkFinal: number[]; settleConverged: number };
  grid: number[][]; gridSettle: number[][];
  meta: Record<string, { runs: { v: number; converged: number; finalFit: number[] }[] }>;
  sizes: { n: number; f0: number; f: number }[];
};
const ORIG = outputChange(START2);
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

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

describe('against simple searches', () => {
  const c = P.compare;
  it('the exploring RL rule keeps pace with the hill climber and beats the random walk', () => {
    expect(c.startFit).toBeLessThan(0.05);
    expect(mean(c.rlFinal)).toBeGreaterThan(0.9); expect(mean(c.hillFinal)).toBeGreaterThan(0.9);
    expect(Math.abs(mean(c.rlFinal) - mean(c.hillFinal))).toBeLessThan(0.05);
    expect(mean(c.walkFinal)).toBeLessThan(0.65);
  });
  it('the settling rule almost always stops exploring, about half the time on a good oscillator', () => {
    expect(c.settleConverged).toBeGreaterThan(95);
    const good = c.settleFinal.filter((v) => v > 0.9).length;
    expect(good).toBeGreaterThan(40); expect(good).toBeLessThan(60);
  });
});

describe('how far can it come from', () => {
  // The tests below read the precomputed ensembles; this one ties that file to the model, so a change to the model
  // (or a stale file) shows up: one of the 6,561 starts, recomputed as scripts/rlctrnn-precompute.ts does
  it('the precomputed grid still matches the model (start 1234, both regimes)', () => {
    const vals = [-16, -12, -8, -4, 0, 4, 8, 12, 16], i = 1234;
    const w = [vals[Math.floor(i / 729) % 9], vals[Math.floor(i / 81) % 9], vals[Math.floor(i / 9) % 9], vals[i % 9]];
    const final = (regime: Regime) => {
      const net = new RlCtrnn(2, REGIMES[regime].net, new NpRandom(i));
      net.setCircuit(withWeights(START2, w));
      const task = new OscillatorTask(net, { ...REGIMES[regime].task, duration: 10000 });
      while (!task.done) task.step();
      return Math.round((outputChange(net.circuit()) / ORIG) * 1000) / 1000;
    };
    expect(Math.round((outputChange(withWeights(START2, w)) / ORIG) * 1000) / 1000).toBe(P.grid[i][1]);
    expect(final('explore')).toBe(P.grid[i][2]);
    expect(final('settle')).toBe(P.gridSettle[i][2]);
  }, 30000);
  const bins = (rows: number[][]) => [0, 10, 20, 30, 40].map((lo) => { const r = rows.filter((g) => g[0] >= lo && g[0] < (lo === 40 ? 55 : lo + 10)); return r.filter((g) => g[2] > 0.9).length / r.length; });
  it('success falls with distance: almost all near, none from the far corners', () => {
    const b = bins(P.grid);
    expect(P.grid).toHaveLength(6561);
    expect(Math.max(...P.grid.map((g) => g[0]))).toBeLessThan(55);
    expect(b[0]).toBeGreaterThan(0.95); expect(b[4]).toBe(0);
    for (let k = 1; k < 5; k++) expect(b[k]).toBeLessThan(b[k - 1]);
  });
  it('the settling learner succeeds less often at every distance', () => {
    const a = bins(P.grid), s = bins(P.gridSettle);
    for (let k = 0; k < 4; k++) expect(s[k]).toBeLessThan(a[k]);
  });
});

describe('metaparameters (settling regime)', () => {
  const run = (key: string, v: number) => P.meta[key].runs.find((r) => r.v === v)!;
  it('initial wobble: too small settles early on worse circuits, too large never settles', () => {
    expect(run('initAmp', 1).converged).toBe(10); expect(mean(run('initAmp', 1).finalFit)).toBeLessThan(mean(run('initAmp', 4).finalFit) - 0.2);
    expect(run('initAmp', 8).converged).toBe(0); expect(mean(run('initAmp', 8).finalFit)).toBeLessThan(0.5);
  });
  it('convergence rate: slow never settles, fast settles prematurely', () => {
    expect(run('convRate', 0.03).converged).toBe(0);
    expect(run('convRate', 1).converged).toBe(10); expect(mean(run('convRate', 1).finalFit)).toBeLessThan(0.5);
  });
  it('periods: too short and the learner struggles', () => {
    expect(mean(run('periodMin', 0.5).finalFit)).toBeLessThan(0.3);
    expect(mean(run('periodMin', 2).finalFit)).toBeGreaterThan(0.9);
  });
  it('averaging window: short windows never settle, a very long one settles prematurely', () => {
    expect(run('window', 100).converged).toBe(0); expect(run('window', 300).converged).toBe(0);
    expect(run('window', 3000).converged).toBe(10);
    expect(mean(run('window', 3000).finalFit)).toBeLessThan(mean(run('window', 300).finalFit));
  });
});

describe('everything at once: sizes 2 to 10, weights and biases', () => {
  it('almost every random circuit improves, to a median around 0.65, at every size', () => {
    for (let n = 2; n <= 10; n++) {
      const r = P.sizes.filter((s) => s.n === n);
      expect(r).toHaveLength(100);
      expect(r.filter((s) => s.f > s.f0 + 0.05).length).toBeGreaterThanOrEqual(95);
      expect(median(r.map((s) => s.f0))).toBeLessThan(0.05);
      expect(median(r.map((s) => s.f))).toBeGreaterThan(0.6); expect(median(r.map((s) => s.f))).toBeLessThan(0.75);
    }
  });
  it('the learned circuits stay below the best evolved ones, more so the bigger they are', () => {
    const gap = (n: number) => outputChange(BEST[n]) - median(P.sizes.filter((s) => s.n === n).map((s) => s.f));
    expect(gap(2)).toBeGreaterThan(0); expect(gap(10)).toBeGreaterThan(2);
    expect(gap(10)).toBeGreaterThan(gap(5)); expect(gap(5)).toBeGreaterThan(gap(2));
  });
});
