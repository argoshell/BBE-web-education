// The metabolic cells of "Behavior from metabolism" (Egbert, Barandiaran & Di Paolo 2010) and what the page says about them.

import { describe, expect, it } from 'vitest';
import { BIND, Colony, crossing, DECAY, distances, evenDistance, foodAt, GRID, level, MAKE, meanSd, settled, SPEED, START_LEVEL, TRIAL, tumbleRate, UNBIND, WORLDS, worth, type Spread, type Steering, type WorldName } from '../src/sim/analysis/metabolism';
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

describe('the worlds', () => {
  // The paper gives its fields in the text of each experiment: resources fall off around a place as exp(-d^2 / 2000);
  // Experiment 5 has M only in the strip x < -90; Experiment 6 has [M] = 0.5 (y + 100) / 200 and
  // [E] = 0.5 (x + 100) / 200 with a toxin of peak 3.0 centered at (75, 75).
  it('spread a chemical around a place, everywhere, in a strip, or rising along one axis', () => {
    expect(level(undefined, 3, 4)).toBe(0);
    const around: Spread = { kind: 'around', x: 100, y: 0, peak: 5 };
    expect(level(around, 100, 0)).toBe(5);
    // d^2 = 2000 gives peak / e; d = (30, 40) gives peak * exp(-2500 / 2000)
    expect(level(around, 100, Math.sqrt(2000))).toBeCloseTo(5 / Math.E, 12);
    expect(level(around, 70, -40)).toBeCloseTo(5 * Math.exp(-1.25), 12);
    expect(level({ kind: 'everywhere', level: 0.5 }, -37, 81)).toBe(0.5);
    const strip: Spread = { kind: 'strip', below: -90, level: 1 };
    expect([level(strip, -95, 60), level(strip, -90, 60), level(strip, -85, 60)]).toEqual([1, 0, 0]);
    const alongX: Spread = { kind: 'alongX', level: 0.5 }, alongY: Spread = { kind: 'alongY', level: 0.5 };
    // 0 at one edge of the square, the full level at the other, and no change along the other axis
    expect([-100, -50, 0, 40, 100].map((x) => level(alongX, x, 33))).toEqual([0, 0.125, 0.25, 0.35, 0.5]);
    expect([-100, -50, 0, 40, 100].map((y) => level(alongY, -71, y))).toEqual([0, 0.125, 0.25, 0.35, 0.5]);
    expect(level(alongX, 40, -100)).toBe(level(alongX, 40, 100));
    expect(level(alongY, -100, 40)).toBe(level(alongY, 100, 40));
  });
  it('are the paper’s: the mixture of Experiment 6, the strip of Experiment 5, the poisons of Experiments 3 and 4', () => {
    const mix = WORLDS.mixture.spreads;
    expect(level(mix.E, 40, -70)).toBeCloseTo((0.5 * 140) / 200, 12);
    expect(level(mix.M, 40, -70)).toBeCloseTo((0.5 * 30) / 200, 12);
    expect(level(mix.S, 75, 75)).toBe(3);
    // What that place is worth: the scarcer of M and the E the poison leaves. At (40, -70) the poison is nil
    expect(worth(mix, 40, -70)).toBeCloseTo(0.075, 9);
    expect(worth(mix, 75, 75)).toBe(0);
    expect(WORLDS.history.spreads.M).toEqual({ kind: 'strip', below: -90, level: 1 });
    expect(WORLDS.history.spreads.E).toEqual({ kind: 'around', x: 100, y: 0, peak: 1 });
    expect(WORLDS.two.later.S).toEqual({ kind: 'everywhere', level: 1 });
    expect(WORLDS.poison.later.S).toEqual({ kind: 'around', x: 100, y: 0, peak: 5 });
    expect(WORLDS.plenty.spreads.N).toEqual({ kind: 'everywhere', level: 0.5 });
  });
  it('start their cells with a little of what they live on, and with no M where it lies only in a strip (Experiment 5)', () => {
    const all = (a: Float64Array, v: number) => a.length === 100 && a.every((x) => x === v);
    const food = new Colony(WORLDS.food, 1);
    for (const a of [food.c, food.mc, food.inside.M, food.inside.E]) expect(all(a, START_LEVEL)).toBe(true);
    for (const a of [food.nc, food.inside.N, food.inside.F, food.inside.S]) expect(all(a, 0)).toBe(true);
    const plenty = new Colony(WORLDS.plenty, 1);
    for (const a of [plenty.nc, plenty.inside.N, plenty.inside.F, plenty.mc, plenty.inside.M]) expect(all(a, START_LEVEL)).toBe(true);
    const history = new Colony(WORLDS.history, 1);
    expect(all(history.inside.M, 0)).toBe(true);
    expect(all(history.mc, 0)).toBe(true);
    expect(all(history.inside.E, START_LEVEL)).toBe(true);
    expect(all(history.c, START_LEVEL)).toBe(true);
  });
});

describe('many cells', () => {
  it('have their spread measured as a mean and a (population) standard deviation', () => {
    // The textbook example: mean 5, squared deviations 9 1 1 1 0 0 4 16 = 32, sd = sqrt(32 / 8) = 2
    expect(meanSd([2, 4, 4, 4, 5, 5, 7, 9])).toEqual({ mean: 5, sd: 2 });
    expect(meanSd([3, 3, 3]).sd).toBe(0);
  });
  it('are measured from the place that matters in each world, and the stored results say so', () => {
    const r1 = (v: number) => +v.toFixed(1);
    expect(data.cases.length).toBe(CASES.length);
    CASES.forEach((c, k) => {
      const stored = data.cases[k];
      expect([stored.world, stored.steering, stored.from]).toEqual([c.world, c.steering, c.from]);
      // The centers of what is spread around a place in that world; in the mixture, the poison's
      const w: { spreads: Record<string, Spread>; later?: Record<string, Spread> } = WORLDS[c.world];
      const centers = [...Object.values(w.spreads), ...Object.values(w.later ?? {})].flatMap((sp) => (sp.kind === 'around' ? [`${sp.x},${sp.y}`] : []));
      expect([...new Set(centers)].sort()).toEqual(c.from.map(([x, y]) => `${x},${y}`).sort());
      // At the start every trial has its 100 cells on the grid, so the stored first moment is the grid's own distance
      c.from.forEach(([x, y], place) => {
        const even = meanSd(GRID.map(([a, b]) => Math.hypot(a - x, b - y)));
        expect(stored.distance[place][0]).toEqual({ mean: r1(even.mean), sd: r1(even.sd) });
        expect(even.mean).toBeCloseTo(evenDistance(x, y), 9);
      });
    });
  });
  it('are recorded as they run, and one trial of each case agrees with the stored results of fifty', () => {
    // The tests below read the stored results (src/sim/analysis/metabolismData.json, 50 trials of each case, seeds 1 to
    // 50). This ties them to the code: trial 1 of each case, run again here, must be one of the fifty (no square of its
    // maps can hold more cells than the stored sum over trials) and its mean distances must lie within three standard
    // errors of the stored means (cells are independent, so that is 3 sd / sqrt(100)).
    CASES.forEach((c, k) => {
      const ends = [runTrial(c, 1)], stored = data.cases[k];
      expect(ends[0].at.map((a) => a.length)).toEqual([100, 100, 100]);
      const s = summarize(c, ends);
      s.maps.forEach((m, moment) => {
        expect(m.reduce((a, b) => a + b, 0)).toBe(100);
        m.forEach((n, sq) => expect(n).toBeLessThanOrEqual(stored.maps[moment][sq]));
      });
      s.distance.forEach((d, place) => d.forEach((one, moment) => {
        const all = stored.distance[place][moment];
        expect(Math.abs(one.mean - all.mean), `${c.world} ${c.steering}, place ${place}, moment ${moment}`).toBeLessThanOrEqual(0.3 * all.sd);
        // The spread of 100 cells is within a quarter of the spread of 5,000 (its standard error is about 7%)
        expect(Math.abs(one.sd - all.sd)).toBeLessThan(0.25 * all.sd);
      }));
      if (c.world === 'history') {
        const share = (stored as { carrying: { share: number } }).carrying.share;
        // A share p of 100 cells has standard error sqrt(p (1 - p) / 100), 0.045 here
        expect(Math.abs(s.carrying!.share - share)).toBeLessThan(0.14);
      }
    });
    expect(mapOf([[-100, -100], [100, 100]])[399]).toBe(1);
    expect(mapOf([[-100, -100], [100, 100]])[0]).toBe(1);
    // Row 0 is the bottom, 20 squares a side: (95, -95) is the last square of the first row
    expect(mapOf([[95, -95]]).indexOf(1)).toBe(19);
    for (const c of data.cases) for (const m of c.maps) expect(m.reduce((a, b) => a + b, 0)).toBe(data.cells);
  }, 120000);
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
