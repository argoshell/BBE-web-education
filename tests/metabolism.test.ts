// The metabolic cells of "Behavior from metabolism" (Egbert, Barandiaran & Di Paolo 2010) and what the page says about them.

import { describe, expect, it } from 'vitest';
import { BIND, Colony, crossing, DECAY, distances, evenDistance, foodAt, GRID, level, MAKE, meanSd, settled, SPEED, TRIAL, tumbleRate, UNBIND, WORLDS, worth, type Steering, type WorldName } from '../src/sim/analysis/metabolism';
import data from '../src/sim/analysis/metabolismData.json';
import { CASES, mapOf, runTrial, summarize } from '../src/sim/analysis/metabolismRuns';

const caseOf = (w: WorldName, s: Steering = 'metabolism') => data.cases.find((c) => c.world === w && c.steering === s)!;
/** Hold every cell where it started for a while. */
function hold(co: Colony, T: number) {
  const x = Float64Array.from(co.x), y = Float64Array.from(co.y);
  for (let k = 0; k < T / 0.05; k++) { co.step(); co.x.set(x); co.y.set(y); }
}
/** Cells per square of the map between two distances from a place. */
function density(map: number[], x: number, y: number, from: number, to: number): number {
  let n = 0, a = 0;
  for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) { const d = Math.hypot(-95 + 10 * i - x, -95 + 10 * j - y); if (d >= from && d < to) { n += map[j * 20 + i]; a++; } }
  return n / a;
}
const EVEN = data.cells / 400;

describe('one cell', () => {
  it('has the rates of the paper’s Table 1', () => {
    expect(BIND).toBeCloseTo(0.0183156, 6); expect(UNBIND).toBeCloseTo(0.367879, 6); expect(MAKE).toBeCloseTo(0.606531, 6); expect(DECAY).toBeCloseTo(0.0183156, 6);
  });
  it('settles at 10.9 times the food, and then hardly moves', () => {
    expect(settled(1)).toBeCloseTo(10.92, 2);
    expect(SPEED / tumbleRate(0)).toBeCloseTo(50, 6);
    expect(SPEED / tumbleRate(settled(0.5))).toBeLessThan(0.01);
    expect(Math.log(2) / DECAY).toBeCloseTo(37.8, 1);
  });
  it('agrees with the paper’s Euler steps of 0.01', () => {
    let E = 0.05, M = 0.05, MC = 0.05, C = 0.05;
    const co = new Colony({ spreads: { M: { kind: 'everywhere', level: 0.3 }, E: { kind: 'everywhere', level: 0.3 } } }, 1, 'metabolism', [[0, 0]]);
    for (let t = 0; t < 600; t += 50) {
      for (let k = 0; k < 5000; k++) { const b = BIND * M * C - UNBIND * MC, m = MAKE * MC * E; E += 0.01 * (0.06 - m); M += 0.01 * (0.06 - b); MC += 0.01 * (b - m); C += 0.01 * (2 * m - b - DECAY * C); }
      co.run(50);
      expect(Math.abs(co.c[0] - C)).toBeLessThan(0.02 + 0.03 * C);
    }
  });
  it('comes to hold what its place is worth', () => {
    for (const w of ['two', 'poison', 'mixture'] as const) {
      const co = new Colony(WORLDS[w], 1, 'metabolism', GRID.filter((_, k) => k % 7 === 0)); co.addNow(); hold(co, 15000);
      for (let i = 0; i < co.n; i++) expect(Math.abs(co.c[i] - settled(worth(co.now(), co.x[i], co.y[i])))).toBeLessThan(0.15);
    }
  });
  it('has less catalyst than a place is worth on the way in, but for a flare-up, and more on the way out', () => {
    const p = crossing(), flare = p.filter((q) => q.x < 0 && q.c > q.settled).map((q) => q.x);
    expect(Math.min(...flare)).toBeGreaterThanOrEqual(-70); expect(Math.max(...flare)).toBeLessThanOrEqual(-60);
    for (const q of p) if (q.x >= 5) expect(q.c).toBeGreaterThan(q.settled);
    data.crossing.c.forEach((c, i) => expect(c).toBeCloseTo(p[i].c, 2));
  });
  it('uses up the M it carries fast near the E, and slowly far out', () => {
    const co = new Colony(WORLDS.history, 1, 'metabolism', [[50, 0], [10, 0]]);
    co.inside.M.fill(100); hold(co, 3000);
    expect(co.inside.M[0]).toBeLessThan(0.5); expect(co.c[0]).toBeLessThan(0.01);
    expect(co.inside.M[1]).toBeGreaterThan(80); expect(co.c[1]).toBeGreaterThan(0.15);
  });
});

describe('many cells', () => {
  it('are recorded as they run', () => {
    const ends = [runTrial(CASES[0], 1)];
    expect(ends[0].at.map((a) => a.length)).toEqual([100, 100, 100]);
    const s = summarize(CASES[0], ends);
    expect(s.maps[2].reduce((a, b) => a + b, 0)).toBe(100);
    expect(s.distance[0][2].mean).toBeGreaterThan(65); expect(s.distance[0][2].mean).toBeLessThan(97);
    expect(mapOf([[-100, -100], [100, 100]])[399]).toBe(1);
    for (const c of data.cases) for (const m of c.maps) expect(m.reduce((a, b) => a + b, 0)).toBe(data.cells);
  }, 60000);
  it('gather with a metabolism, not with an instant sensor, and less with one that remembers', () => {
    const [m, s, r] = (['metabolism', 'sensor', 'memory'] as const).map((k) => caseOf('food', k).distance[0]);
    expect(m[0].mean).toBeCloseTo(evenDistance(100, 0), 0);
    expect(m[2].mean).toBeLessThan(85);
    expect(s[2].mean).toBeGreaterThan(m[0].mean);
    expect(r[2].mean).toBeGreaterThan(m[2].mean + 10); expect(r[2].mean).toBeLessThan(m[0].mean - 10);
  });
  it('are densest 40 to 80 units from the food, not on it', () => {
    const map = caseOf('food').maps[2];
    expect(density(map, 100, 0, 40, 80)).toBeGreaterThan(2.7 * EVEN);
    expect(density(map, 100, 0, 0, 30)).toBeLessThan(1.6 * EVEN);
  });
  it('stay where they are with plenty of a second food, as in the paper (118.17)', () => {
    expect(caseOf('plenty').distance[0][2].mean).toBeCloseTo(118.5, 0);
  });
  it('leave the food whose E is poisoned, and only that one', () => {
    const [first, second] = caseOf('two').distance;
    expect(Math.abs(first[1].mean - second[1].mean)).toBeLessThan(3);
    expect(first[2].mean).toBeGreaterThan(first[1].mean + 15); expect(second[2].mean).toBeLessThan(second[1].mean - 15);
  });
  it('leave the surroundings of a poison', () => {
    const { maps } = caseOf('poison');
    expect(density(maps[1], 100, 0, 0, 50)).toBeGreaterThan(0.9 * EVEN); expect(density(maps[2], 100, 0, 0, 50)).toBeLessThan(0.2 * EVEN);
    const mix = caseOf('mixture').maps[2];
    expect(density(mix, 75, 75, 0, 50)).toBeLessThan(0.2 * EVEN); expect(density(mix, 75, 75, 80, 200)).toBeGreaterThan(EVEN);
  });
  it('carrying M collect in a ring around the E, and are rare close to it', () => {
    const c = caseOf('history'), map = (c as { carrying: { maps: number[][] } }).carrying.maps[2];
    expect(density(map, 100, 0, 80, 120)).toBeGreaterThan(2 * density(map, 100, 0, 120, 170));
    expect(density(map, 100, 0, 0, 60)).toBeLessThan(0.05 * EVEN);
  });
  it('gather again when the food is moved', () => {
    const co = new Colony(foodAt(100, 0), 1); co.run(20000);
    const share = () => meanSd(distances(co, -80, 0)).mean / evenDistance(-80, 0);
    co.setWorld(foodAt(-80, 0)); expect(share()).toBeGreaterThan(1.1);
    co.run(TRIAL); expect(share()).toBeLessThan(0.9);
    expect(level(co.now().E, -80, 0)).toBe(1);
  }, 60000);
});
