// Claims made on "Evolved, not designed" (src/ui/explore/evolution), checked against the stored searches and by running
// the site's walkers.
import { describe, expect, it } from 'vitest';
import {
  averageOfTop, bestPossible, blended, BREAKTHROUGH, climb, ONE_PUSH, randomTries, RUNS, sliceMap, sliceWalker, speed, TOP, walker3,
} from '../src/sim/analysis/evolution';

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
});

describe('many searches', () => {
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
});
