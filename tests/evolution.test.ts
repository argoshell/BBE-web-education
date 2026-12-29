// Claims made on "Evolved, not designed" (src/ui/explore/evolution), checked against the stored searches and by running
// the site's walkers.
import { describe, expect, it } from 'vitest';
import {
  averageOfTop, bestPossible, blended, blendLine, BREAKTHROUGH, brokenBy, climb, GENES3, ONE_PUSH, randomTries, RUNS, sliceMap, sliceWalker, speed, TOP, walker3,
} from '../src/sim/analysis/evolution';
import { defaultRun, evaluateWalker } from '../src/sim/agents/legged/walker';
import { RandomState } from '../src/sim/core/random';
import { defaultSearchConfig, localEvaluator, TSearch } from '../src/sim/core/tsearch';

const found = (at: number[]) => at.filter((g) => g >= 0).length;
const wait = (v: number) => found(RUNS.wait.find((r) => r.variance === v)!.at);
const after = (v: number, g: number) => RUNS.climb.find((r) => r.variance === v)!.median[g];

describe('random circuits', () => {
  it('mostly never move, sometimes push once, and almost never walk', () => {
    const r = randomTries(0, 5000), share = (f: (v: number) => boolean) => r.speeds.filter(f).length / 5000;
    expect(share((v) => v < 0.01)).toBeGreaterThan(0.7);
    expect(share((v) => Math.abs(v - ONE_PUSH) < 0.005)).toBeGreaterThan(0.14);
    expect(share((v) => Math.abs(v - ONE_PUSH) < 0.005)).toBeLessThan(0.2);
    expect(r.speeds.filter((v) => v > BREAKTHROUGH)).toHaveLength(1);
    expect(r.best.speed).toBeLessThan(0.45);
    expect(speed(walker3(r.best.genome))).toBe(r.best.speed);
  }, 30000);
});

describe('the landscape of one-neuron walkers', () => {
  it('has dead ground, a shelf at one push, and a ridge of walkers at strong self-excitation', () => {
    const n = 32, m = sliceMap(n), at = (k: number) => -16 + k + 0.5;
    expect(m.filter((v) => v < 0.01).length / m.length).toBeGreaterThan(0.3);
    expect(m.filter((v) => v > BREAKTHROUGH).length / m.length).toBeLessThan(0.15);
    expect(Math.max(...m)).toBeGreaterThan(0.55);
    m.forEach((v, k) => { if (v > 0.5) expect(at(k % n)).toBeGreaterThan(4); });
    expect(speed(sliceWalker(-6, 8))).toBeCloseTo(ONE_PUSH, 1);
  }, 20000);
});

describe('a population on the landscape', () => {
  it('stays on dead ground with small mutations, and leaves it with larger ones', async () => {
    expect(Math.max(...(await climb({ w: 2, b: -14, variance: 0.003, seed: 1 }, 40)).best)).toBeLessThan(0.01);
    for (const seed of [1, 2, 3]) expect(Math.max(...(await climb({ w: 2, b: -14, variance: 0.05, seed }, 40)).best)).toBeGreaterThan(0.5);
  }, 30000);

  it('records its starting cluster too: the best and the mean of the forty walkers it starts from', async () => {
    // Started on the ridge, where speeds differ from walker to walker (0.32 to 0.52 in this cluster)
    const c = await climb({ w: 10, b: -5, variance: 0.003, seed: 1 }, 3);
    expect(c.gens.length).toBe(4);
    expect(c.gens[0].length).toBe(40);
    const speeds = c.gens[0].map(([w, b]) => speed(sliceWalker(w, b)));
    expect(Math.max(...speeds) - Math.min(...speeds)).toBeGreaterThan(0.1);
    expect(c.best[0]).toBe(Math.max(...speeds));
    expect(c.avg[0]).toBeCloseTo(speeds.reduce((a, v) => a + v, 0) / 40, 12);
    // The cluster is small next to the landscape's 32 by 32: scattered around the starting point with a variance of
    // 0.0015 of the half-range on each axis (a standard deviation of 0.62), so all within 3 of it
    for (const [w, b] of c.gens[0]) { expect(Math.abs(w - 10)).toBeLessThan(3); expect(Math.abs(b + 5)).toBeLessThan(3); }
    expect(Math.max(...c.gens[0].map(([w]) => Math.abs(w - 10)))).toBeGreaterThan(0.6);
  });
});

describe('many searches', () => {
  // The searches behind src/sim/agents/legged/searchRuns.json, as scripts/evolution-search.ts runs them
  const ev = localEvaluator((g) => evaluateWalker(walker3(g), defaultRun, new RandomState(1)));
  const search = (seed: number, mutationVariance: number) => new TSearch({ ...defaultSearchConfig, vectorSize: GENES3, populationSize: RUNS.pop, maxGenerations: RUNS.gens, seed, mutationVariance }, ev);

  it('are stored as they run: the generation of the first walker is reproduced for a sample of the stored searches', async () => {
    // (seed, mutation variance) of four of the quicker ones; the stored waits are 7, 15, 25 and 26 generations
    for (const [seed, variance] of [[3, 0.1], [10, 0.1], [1, 0.3], [12, 1]]) {
      const s = search(seed, variance);
      await s.run((g) => g.bestSoFar <= BREAKTHROUGH);
      const stored = RUNS.wait.find((r) => r.variance === variance)!.at[seed - 1];
      expect(stored).toBeGreaterThan(0);
      expect(s.bestPerf).toBeGreaterThan(BREAKTHROUGH);
      expect(s.gen, `seed ${seed}, variance ${variance}`).toBe(stored);
    }
  }, 60000);

  it('from center-crossing circuits: which of the 80 start with a walker already is reproduced, more than half of them', async () => {
    const n = 3;
    let atStart = 0;
    for (let seed = 1; seed <= RUNS.runs; seed++) {
      const s = search(seed, RUNS.centered.variance);
      await s.initialize();
      // Each circuit of the random starting population gets center-crossing biases: minus half the weights into each
      // neuron (genes: 3 time constants, 3 biases, 9 weights by source; weights and biases share a range)
      const best = Math.max(...s.saveState().population.map((g) => {
        const h = g.slice();
        for (let k = 0; k < n; k++) { let sum = 0; for (let from = 0; from < n; from++) sum += h[2 * n + from * n + k]; h[n + k] = Math.max(-1, Math.min(1, -sum / 2)); }
        return speed(walker3(h));
      }));
      expect(best > BREAKTHROUGH, `seed ${seed}`).toBe(RUNS.centered.at[seed - 1] === 0);
      if (best > BREAKTHROUGH) atStart++;
    }
    expect(atStart).toBe(43);
    expect(brokenBy(RUNS.centered.at, RUNS.gens)[0]).toBe(43 / 80);
  }, 120000);

  it('counts the share of runs that have a walker by each generation', () => {
    // Runs that broke through at generations 0, 2 and 5, and one that never did
    expect(brokenBy([0, 2, -1, 5], 5)).toEqual([0.25, 0.25, 0.5, 0.5, 0.5, 0.75]);
    expect(brokenBy([3, 3], 2)).toEqual([0, 0, 0]);
    // The page's curves: all 80 centered runs get there, most at once; with the smallest mutations 6 of 80 do in 300
    const centered = brokenBy(RUNS.centered.at, RUNS.gens);
    expect(centered.length).toBe(RUNS.gens + 1);
    expect(centered[0]).toBeGreaterThan(0.5);
    expect(centered[RUNS.gens]).toBe(1);
    const small = brokenBy(RUNS.wait[0].at, RUNS.gens);
    expect(small[0]).toBe(1 / 80); // one random population holds a walker from the start
    expect(small[RUNS.gens]).toBe(6 / 80);
    for (let g = 1; g <= RUNS.gens; g++) expect(small[g]).toBeGreaterThanOrEqual(small[g - 1]);
  });

  it('wait less for a first walker with larger mutations, and hardly at all from center-crossing circuits', () => {
    expect(RUNS.wait.map((r) => found(r.at))).toEqual([6, 21, 43, 49, 72, 73]);
    expect(found(RUNS.centered.at)).toBe(80);
    expect(RUNS.centered.at.filter((g) => g === 0).length).toBeGreaterThan(40);
    expect(wait(0.3)).toBeGreaterThan(wait(0.003) * 10);
  });
  it('climb faster after it with small and medium mutations than with the largest', () => {
    for (const v of [0.003, 0.01, 0.05]) for (const g of [10, 20, 50]) { expect(after(v, g)).toBeGreaterThan(after(0.3, g)); expect(after(0.3, g)).toBeGreaterThan(after(1, g)); }
  });
});

describe('ten good walkers', () => {
  it('are nearly equally fast, just below what the leg allows', () => {
    for (const t of TOP) expect(speed(walker3(t.genome))).toBeCloseTo(t.speed, 3);
    expect(TOP[9].speed / TOP[0].speed).toBeGreaterThan(0.95);
    expect(bestPossible()).toBeCloseTo(0.626, 3);
    expect(TOP[0].speed).toBeLessThan(bestPossible());
  });
  it('fall into two families: halfway within one walks, halfway across them does not, and neither does the average', () => {
    const half = (i: number, j: number) => speed(walker3(blended(i, j, 0.5))), one = [0, 5, 4, 1, 8], other = [6, 2, 7, 3, 9];
    for (const f of [one, other]) for (const i of f) for (const j of f) if (i < j) expect(half(i, j), `${i}-${j}`).toBeGreaterThan(0.35);
    const across = one.flatMap((i) => other.map((j) => ({ i, j, v: half(Math.min(i, j), Math.max(i, j)) })));
    expect(across.filter((x) => x.v < 0.2).length).toBeGreaterThanOrEqual(22);
    // one pair bridges the families: G (6) and I (8)
    expect(across.filter((x) => x.v > 0.45)).toMatchObject([{ i: 8, j: 6 }]);
    expect(speed(walker3(averageOfTop()))).toBeCloseTo(ONE_PUSH, 2);
  });
  it('are joined by a straight line of circuits whose speeds run from one walker to the other', () => {
    const line = blendLine(0, 6, 4);
    expect(line.length).toBe(5);
    expect(line[0]).toBe(speed(walker3(TOP[0].genome)));
    expect(line[4]).toBe(speed(walker3(TOP[6].genome)));
    expect(line[2]).toBe(speed(walker3(blended(0, 6, 0.5))));
    // Halfway, each gene is the mean of the two walkers' genes
    blended(0, 6, 0.5).forEach((v, k) => expect(v).toBeCloseTo((TOP[0].genome[k] + TOP[6].genome[k]) / 2, 12));
    // Across the two families the middle of the line does not walk
    expect(line[2]).toBeLessThan(0.2);
    // The average of the ten: each gene the mean of the ten walkers' genes
    const avg = averageOfTop();
    expect(avg.length).toBe(GENES3);
    avg.forEach((v, k) => expect(v).toBeCloseTo(TOP.reduce((a, t) => a + t.genome[k], 0) / 10, 12));
    expect(TOP.length).toBe(10);
  });
});
