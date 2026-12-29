// The classic systems of the sandbox's library: each statement its entry makes is checked here.

import { describe, expect, it } from 'vitest';
import { findLimitCycle, followCycle, lyapunov, nontrivial } from '../src/sim/sandbox/cycles';
import { bifurcationList, equilibriumBranches, findEquilibria } from '../src/sim/sandbox/equilibria';
import { classicEntries } from '../src/sim/sandbox/library/classics';
import { compileModel, type Model } from '../src/sim/sandbox/model';
import { basins, orbitDiagram, saddleManifolds } from '../src/sim/sandbox/portrait';
import { runModel, startOf } from '../src/sim/sandbox/run';
import type { Complex } from '../src/sim/analysis/linalg';

const entry = (id: string) => classicEntries.find((e) => e.id === id)!;
const model = (id: string) => compileModel(entry(id).text);
const withP = (m: Model, set: Record<string, number>) => {
  const p = Float64Array.from(m.p0);
  for (const [k, v] of Object.entries(set)) { expect(m.indexOfParam(k), k).toBeGreaterThanOrEqual(0); p[m.indexOfParam(k)] = v; }
  return p;
};
const abs = (c: Complex) => Math.hypot(c.re, c.im);
const bif = (m: Model, p: ArrayLike<number>, name: string, lo: number, hi: number, box: [number, number][]) =>
  bifurcationList(equilibriumBranches(m, p, m.indexOfParam(name), lo, hi, { box }), hi - lo);

describe('sandbox library: classics', () => {
  it('every entry compiles, runs, and opens with names the model has', () => {
    expect(new Set(classicEntries.map((e) => e.id)).size).toBe(classicEntries.length);
    for (const e of classicEntries) {
      const m = compileModel(e.text);
      expect(m.title.length, e.id).toBeGreaterThan(3);
      const run = runModel(m);
      expect(run.end, e.id).toBe('end');
      const names = new Set([...m.states, ...m.aux]);
      for (const k of ['x', 'y', 'of'] as const) if (e.open?.[k]) expect(names.has(e.open[k]!), `${e.id} ${k}`).toBe(true);
      if (e.open?.param) expect(m.indexOfParam(e.open.param), e.id).toBeGreaterThanOrEqual(0);
      expect(e.tryIt.length, e.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('saddle-node: states at -1 and +1, a fold at r = 0, a slow passage just past it', () => {
    const m = model('saddle-node');
    const eq = findEquilibria(m, m.p0, { box: [[-3, 3]] });
    expect(eq.map((e) => [Math.round(e.x[0] * 1e9) / 1e9, e.stability])).toEqual([[-1, 'stable'], [1, 'unstable']]);
    const list = bif(m, m.p0, 'r', -2, 1, [[-3, 3]]);
    expect(list.map((b) => b.kind)).toEqual(['fold']);
    expect(list[0].lambda).toBeCloseTo(0, 6);
    expect(findEquilibria(m, withP(m, { r: 0.01 }), { box: [[-3, 3]] })).toEqual([]);
    // The passage takes about pi / sqrt(r) = 31; at r = 0.5 it takes about 4.4
    const slow = runModel(m, { p: withP(m, { r: 0.01 }), duration: 60 }), fast = runModel(m, { p: withP(m, { r: 0.5 }), duration: 60 });
    expect(slow.end).toBe('diverged');
    expect(slow.tFinal).toBeGreaterThan(25);
    expect(fast.tFinal).toBeLessThan(8);
  });

  it('pitchfork: a fork at r = 0 that an imperfection takes apart; basins split at zero', () => {
    const m = model('pitchfork');
    const sym = bif(m, m.p0, 'r', -1, 2, [[-2, 2]]);
    expect(sym.map((b) => b.kind)).toEqual(['pitchfork']);
    expect(sym[0].lambda).toBeCloseTo(0, 5);
    const eq = findEquilibria(m, m.p0, { box: [[-2, 2]] });
    expect(eq.map((e) => [Math.round(e.x[0] * 1e9) / 1e9 + 0, e.stability])).toEqual([[-1, 'stable'], [0, 'unstable'], [1, 'stable']]);
    const p = withP(m, { h: 0.1 }), branches = equilibriumBranches(m, p, m.indexOfParam('r'), -1, 2, { box: [[-2, 2]] });
    const broken = bifurcationList(branches, 3);
    expect(broken.map((b) => b.kind)).toEqual(['fold']);
    // The fold of h + r x - x^3: r = 3 (h/2)^(2/3)
    expect(broken[0].lambda).toBeCloseTo(3 * Math.pow(0.05, 2 / 3), 6);
    expect(branches.length).toBe(2);
    // Which side of zero a start is on decides where it ends
    for (const [x0, end] of [[-0.05, -1], [0.05, 1], [-1.8, -1], [1.8, 1]]) expect(runModel(m, { x0: [x0] }).final[0]).toBeCloseTo(end, 6);
  });

  it('Hopf: period, radius and multiplier of the rhythm; the Hopf point; the subcritical basin', () => {
    const m = model('hopf');
    const lc = findLimitCycle(m, m.p0, startOf(m), { settle: 60, h: 0.005 })!;
    expect(lc.period).toBeCloseTo(2 * Math.PI, 8);
    expect(lc.max[0]).toBeCloseTo(Math.sqrt(0.3), 5);
    expect(abs(nontrivial(lc.multipliers)[0])).toBeCloseTo(Math.exp(-4 * Math.PI * 0.3), 7);
    const list = bif(m, m.p0, 'mu', -1, 1, [[-2, 2], [-2, 2]]);
    expect(list.map((b) => b.kind)).toEqual(['hopf']);
    expect(list[0].lambda).toBeCloseTo(0, 8);
    const branch = followCycle(m, m.p0, m.indexOfParam('mu'), lc, 0.3, -1, 1, { steps: 20, h: 0.01 });
    for (const q of branch.points) if (q.lambda > 0.01) expect(q.max[0]).toBeCloseTo(Math.sqrt(q.lambda), 4);
    // Subcritical with a fifth-order term: rest inside radius sqrt((1 - sqrt(0.6)) / 2) = 0.336
    const p = withP(m, { s: 1, c: 1, mu: -0.1 }), rIn = Math.sqrt((1 - Math.sqrt(0.6)) / 2);
    expect(rIn).toBeCloseTo(0.34, 2);
    const b = basins(m, p, { i: 0, j: 1, at: [0, 0], xr: [-1.5, 1.5], yr: [-1.5, 1.5], res: 20, settle: 150, rests: [[0, 0]] });
    expect(b.attractors.map((a) => a.kind).sort()).toEqual(['moving', 'point']);
    const rest = b.attractors.findIndex((a) => a.kind === 'point');
    for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) {
      const rad = Math.hypot(-1.5 + (c + 0.5) * 0.15, -1.5 + (r + 0.5) * 0.15);
      if (Math.abs(rad - rIn) > 0.03) expect(b.cls[r * 20 + c] === rest).toBe(rad < rIn);
    }
  });

  it('damped oscillator: the eigenvalue formula, spiral to node at z = 1, unstable below 0, neutral at 0', () => {
    const m = model('damped-oscillator');
    const at = (z: number) => findEquilibria(m, withP(m, { z }))[0];
    const e = at(0.1);
    expect([e.stability, e.type]).toEqual(['stable', 'spiral']);
    expect(e.eigenvalues[0].re).toBeCloseTo(-0.2, 12);
    expect(Math.abs(e.eigenvalues[0].im)).toBeCloseTo(2 * Math.sqrt(0.99), 12);
    expect([at(1.2).stability, at(1.2).type]).toEqual(['stable', 'node']);
    expect([at(-0.1).stability, at(-0.1).type]).toEqual(['unstable', 'spiral']);
    const lc = findLimitCycle(m, withP(m, { z: 0 }), [1, 0], { settle: 5, h: 0.002 })!;
    expect(lc.period).toBeCloseTo(Math.PI, 7);
    expect([lc.stable, lc.neutral]).toEqual([false, true]);
  });

  it('van der Pol: period 6.663 and swing 2.009 at mu = 1, from inside and from outside', () => {
    const m = model('van-der-pol');
    for (const start of [[0.1, 0], [4, 4]]) {
      const lc = findLimitCycle(m, m.p0, start, { settle: 60, h: 0.005 })!;
      expect(lc.period).toBeCloseTo(6.663, 3);
      expect(lc.max[0]).toBeCloseTo(2.009, 3);
      expect(lc.stable).toBe(true);
      expect(abs(nontrivial(lc.multipliers)[0])).toBeLessThan(0.01);
    }
    // At mu = 6 the rhythm is slower: most of the time is spent crawling
    const slow = findLimitCycle(m, withP(m, { mu: 6 }), [0.1, 0], { settle: 80, h: 0.005 })!;
    expect(slow.period).toBeGreaterThan(11);
  });

  it('FitzHugh-Nagumo: one resting state, excitable; Hopf points at 0.331 and 1.419; firing between them', () => {
    const m = model('fitzhugh-nagumo');
    const eq = findEquilibria(m, m.p0, { box: [[-3, 3], [-2, 3]] });
    expect(eq.length).toBe(1);
    expect(eq[0].stability).toBe('stable');
    expect(eq[0].x[0]).toBeCloseTo(-1.19941, 4);
    // A small kick returns directly; a larger one makes a spike (v passes +1.5 on the way)
    const small = runModel(m, { x0: [-0.9, eq[0].x[1]] }), large = runModel(m, { x0: [-0.6, eq[0].x[1]] });
    expect(Math.max(...small.states[0])).toBeLessThan(0);
    expect(Math.max(...large.states[0])).toBeGreaterThan(1.5);
    expect(large.final[0]).toBeCloseTo(eq[0].x[0], 3);
    const list = bif(m, m.p0, 'I', 0, 2, [[-3, 3], [-2, 3]]);
    expect(list.map((b) => b.kind)).toEqual(['hopf', 'hopf']);
    // Where the trace 1 - v^2 - eps b vanishes
    const v = Math.sqrt(1 - 0.08 * 0.8), I = (s: number) => (s * v + 0.7) / 0.8 - s * v + (s * v) ** 3 / 3;
    expect(list[0].lambda).toBeCloseTo(I(-1), 8);
    expect(list[1].lambda).toBeCloseTo(I(1), 8);
    expect(list[0].lambda).toBeCloseTo(0.331, 3);
    expect(list[1].lambda).toBeCloseTo(1.419, 3);
    const lc = findLimitCycle(m, withP(m, { I: 0.5 }), startOf(m), { settle: 200, h: 0.01 })!;
    expect(lc.stable).toBe(true);
    expect(lc.max[0] - lc.min[0]).toBeGreaterThan(3);
  });

  it('Lotka-Volterra: coexistence at (g/d, a/b) is a center, and the orbits are neutral', () => {
    const m = model('lotka-volterra');
    const eq = findEquilibria(m, m.p0, { box: [[-1, 8], [-1, 6]] });
    expect(eq.length).toBe(2);
    expect(eq[0].stability).toBe('saddle');
    expect(Math.hypot(eq[0].x[0], eq[0].x[1])).toBeLessThan(1e-9);
    expect(eq[1].x[0]).toBeCloseTo(3, 9);
    expect(eq[1].x[1]).toBeCloseTo(2, 9);
    expect(eq[1].stability).toBe('nonhyperbolic');
    expect(Math.abs(eq[1].eigenvalues[0].im)).toBeCloseTo(Math.sqrt(0.6), 10);
    const lc = findLimitCycle(m, m.p0, startOf(m), { settle: 5, h: 0.002 })!;
    expect([lc.stable, lc.neutral]).toEqual([false, true]);
    // Two starts keep their own orbits: the conserved quantity d x - g ln x + b y - a ln y differs and stays put
    const H = (x: number, y: number) => 0.2 * x - 0.6 * Math.log(x) + 0.5 * y - Math.log(y);
    for (const start of [[2, 1], [3, 3]]) {
      const run = runModel(m, { x0: start });
      expect(H(run.final[0], run.final[1])).toBeCloseTo(H(start[0], start[1]), 6);
    }
    expect(Math.abs(H(2, 1) - H(3, 3))).toBeGreaterThan(0.1);
  });

  it('Brusselator: rest at (a, b/a), Hopf at b = 1 + a^2, a strongly attracting rhythm at b = 3', () => {
    const m = model('brusselator');
    const eq = findEquilibria(m, m.p0, { box: [[0, 5], [0, 5]] });
    expect(eq[0].x[0]).toBeCloseTo(1, 10);
    expect(eq[0].x[1]).toBeCloseTo(1.5, 10);
    const list = bif(m, m.p0, 'b', 0, 4, [[0, 5], [0, 5]]);
    expect(list.map((b) => b.kind)).toEqual(['hopf']);
    expect(list[0].lambda).toBeCloseTo(2, 8);
    const p = withP(m, { a: 1.5 });
    expect(bif(m, p, 'b', 0, 4, [[0, 5], [0, 5]])[0].lambda).toBeCloseTo(3.25, 8);
    const lc = findLimitCycle(m, withP(m, { b: 3 }), [1, 1], { settle: 80, h: 0.005 })!;
    expect(lc.stable).toBe(true);
    expect(abs(nontrivial(lc.multipliers)[0])).toBeLessThan(0.01);
  });

  it('double well: two wells and a saddle; the basins meet along the curves into the saddle; less friction, more bands', () => {
    const m = model('double-well');
    const eq = findEquilibria(m, m.p0, { box: [[-2, 2], [-2, 2]] });
    expect(eq.map((e) => [Math.round(e.x[0]) + 0, e.stability])).toEqual([[-1, 'stable'], [0, 'saddle'], [1, 'stable']]);
    // As the page asks: runs are cut short once they are closing in on a stable resting state
    const rests = eq.filter((e) => e.stability === 'stable').map((e) => Array.from(e.x));
    const res = 40, spec = { i: 0, j: 1, at: [0, 0], xr: [-2.5, 2.5] as [number, number], yr: [-2.5, 2.5] as [number, number], res, rests };
    const b = basins(m, m.p0, spec);
    expect(b.attractors.length).toBe(2);
    // Each point of the stable curves lies on the boundary: the cells around it are not all of one basin
    const man = saddleManifolds(m, m.p0, eq, spec.xr, spec.yr).filter((q) => q.kind === 'stable');
    let onBoundary = 0, total = 0;
    for (const q of man) for (let k = 0; k + 1 < q.points.length; k += 40) {
      const x = q.points[k], y = q.points[k + 1], c = Math.floor(((x + 2.5) / 5) * res), r = Math.floor(((y + 2.5) / 5) * res);
      if (c < 1 || r < 1 || c > res - 2 || r > res - 2) continue;
      const seen = new Set<number>();
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) seen.add(b.cls[(r + dr) * res + c + dc]);
      total++;
      if (seen.size > 1) onBoundary++;
    }
    expect(total).toBeGreaterThan(30);
    expect(onBoundary / total).toBeGreaterThan(0.95);
    // Bands along a line: the number of changes of basin across the top row of cells
    const changes = (bb: typeof b) => { let n = 0; for (let c = 1; c < res; c++) if (bb.cls[(res - 1) * res + c] !== bb.cls[(res - 1) * res + c - 1]) n++; return n; };
    const low = basins(m, withP(m, { k: 0.1 }), { ...spec, settle: 400 });
    expect(changes(low)).toBeGreaterThan(changes(b));
  });

  it('forced Duffing: hopping with a positive exponent at F = 0.5; one well and the forcing period at F = 0.2', () => {
    const m = model('forced-duffing');
    const run = runModel(m);
    let hops = 0;
    for (let k = 1; k < run.t.length; k++) if (Math.sign(run.states[0][k]) !== Math.sign(run.states[0][k - 1])) hops++;
    expect(hops).toBeGreaterThan(20);
    const l = lyapunov(m, m.p0, startOf(m), { transient: 100, duration: 3000, h: 0.02 });
    expect(l.exponents[0]).toBeGreaterThan(0.08);
    expect(l.exponents[0]).toBeLessThan(0.25);
    // Volumes shrink at the rate of the friction
    expect(l.exponents[0] + l.exponents[1]).toBeCloseTo(-0.3, 4);
    const calm = runModel(m, { p: withP(m, { F: 0.2 }), duration: 400, maxSamples: 30000 });
    expect(calm.every).toBe(1);
    const tail = Array.from(calm.states[0]).slice(Math.floor(calm.t.length / 2));
    expect(Math.min(...tail)).toBeGreaterThan(0);
    // It repeats with the forcing: the same value one forcing period (2 pi / w) later, to within the step
    const period = (2 * Math.PI) / 1.2, per = Math.round(period / 0.02), n = calm.t.length;
    expect(Math.abs(calm.states[0][n - 1] - calm.states[0][n - 1 - per])).toBeLessThan(5e-3);
    expect(lyapunov(m, withP(m, { F: 0.2 }), startOf(m), { transient: 200, duration: 1000, h: 0.02 }).exponents[0]).toBeLessThan(0);
  });

  it('Lorenz: the exponents at r = 28, the pitchfork at 1 and the Hopf points at 24.74', () => {
    const m = model('lorenz');
    const l = lyapunov(m, m.p0, startOf(m), { transient: 50, duration: 1500, h: 0.005 });
    expect(Math.abs(l.exponents[0] - 0.906)).toBeLessThan(0.03);
    expect(Math.abs(l.exponents[1])).toBeLessThan(0.01);
    expect(Math.abs(l.exponents[2] + 14.57)).toBeLessThan(0.03);
    expect(l.exponents.reduce((a, b) => a + b)).toBeCloseTo(-(10 + 1 + 8 / 3), 4);
    const list = bif(m, m.p0, 'r', 0, 30, [[-20, 20], [-30, 30], [-5, 50]]);
    expect(list.map((b) => b.kind)).toEqual(['pitchfork', 'hopf', 'hopf']);
    expect(list[0].lambda).toBeCloseTo(1, 5);
    expect(list[1].lambda).toBeCloseTo(24.7368, 4);
  });

  it('Rossler: one peak, then two, then four, then chaos; the doubled rhythm has about twice the period', () => {
    const m = model('rossler');
    const d = orbitDiagram(m, m.p0, { k: m.indexOfParam('c'), lo: 2.5, hi: 5.5, n: 7, of: { kind: 'state', index: 0 }, x0: [1, 1, 0], settle: 600, watch: 300 });
    const peaks = (c: number) => {
      const seen = new Set<number>();
      for (let i = 0; i < d.lambda.length; i++) if (Math.abs(d.lambda[i] - c) < 1e-6 && d.kind[i] === 1) seen.add(Math.round(d.value[i] * 50) / 50);
      return seen.size;
    };
    expect(peaks(2.5)).toBe(1);
    expect(peaks(3.5)).toBe(2);
    expect(peaks(4)).toBe(4);
    expect(peaks(5.5)).toBeGreaterThan(8);
    const one = findLimitCycle(m, withP(m, { c: 2.5 }), [1, 1, 0], { settle: 400, h: 0.01, maxPeriod: 60 })!;
    const two = findLimitCycle(m, withP(m, { c: 3.5 }), [1, 1, 0], { settle: 400, h: 0.01, maxPeriod: 60 })!;
    expect(one.stable && two.stable).toBe(true);
    expect(two.period / one.period).toBeGreaterThan(1.9);
    expect(two.period / one.period).toBeLessThan(2.1);
    const l = lyapunov(m, m.p0, [1, 1, 0], { transient: 200, duration: 6000, h: 0.02 });
    expect(l.exponents[0]).toBeGreaterThan(0.05);
    expect(l.exponents[0]).toBeLessThan(0.09);
  });

  it('Henon: exponents 0.42 and -1.62 summing to ln b; first doubling at a = 0.3675', () => {
    const m = model('henon');
    const l = lyapunov(m, m.p0, startOf(m), { duration: 100000 });
    expect(l.exponents[0]).toBeCloseTo(0.42, 2);
    expect(l.exponents[1]).toBeCloseTo(-1.62, 2);
    expect(l.exponents[0] + l.exponents[1]).toBeCloseTo(Math.log(0.3), 9);
    const list = bif(m, m.p0, 'a', 0, 1.4, [[-2, 2], [-1, 1]]);
    // The first doubling: a = 3 (1 - b)^2 / 4
    const flip = list.find((b) => b.kind === 'flip')!;
    expect(flip.lambda).toBeCloseTo((3 * 0.49) / 4, 8);
    expect(flip.lambda).toBeCloseTo(0.3675, 10);
  });
});
