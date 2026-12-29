// The sandbox's pictures of state space, against what is known in closed form: nullclines, the curves through a
// saddle, basins of attraction and orbit diagrams.

import { describe, expect, it } from 'vitest';
import { findEquilibria } from '../src/sim/sandbox/equilibria';
import { compileModel } from '../src/sim/sandbox/model';
import { basins, orbitDiagram, planeData, saddleManifolds } from '../src/sim/sandbox/portrait';
import { runModel } from '../src/sim/sandbox/run';

const points = (seg: Float32Array) => Array.from({ length: seg.length / 2 }, (_, k) => [seg[2 * k], seg[2 * k + 1]]);

describe('sandbox portrait: nullclines and arrows', () => {
  it('each nullcline lies where its state’s rate is zero', () => {
    const m = compileModel("x' = y - x^2\ny' = -x - 0.5*y + 1");
    const d = planeData(m, m.p0, { i: 0, j: 1, at: [0, 0], xr: [-2, 2], yr: [-1, 4], res: 100 });
    const nx = points(d.nullX), ny = points(d.nullY);
    expect(nx.length).toBeGreaterThan(150);
    expect(ny.length).toBeGreaterThan(150);
    // Straight segments across cells 0.04 wide: off the parabola by at most its sag across a cell
    for (const [x, y] of nx) expect(Math.abs(y - x * x)).toBeLessThan(1e-3);
    for (const [x, y] of ny) expect(Math.abs(-x - 0.5 * y + 1)).toBeLessThan(1e-5);
    // The parabola is covered across the whole window, not just somewhere
    expect(Math.min(...nx.map((q) => q[0]))).toBeLessThan(-1.95);
    expect(Math.max(...nx.map((q) => q[0]))).toBeGreaterThan(1.95);
  });

  it('arrows are the rates at the centers of their cells', () => {
    const m = compileModel("x' = y - x^2\ny' = -x - 0.5*y + 1");
    const d = planeData(m, m.p0, { i: 0, j: 1, at: [0, 0], xr: [-2, 2], yr: [-1, 4], arrows: 5, res: 10 });
    expect(d.arrows).toBe(5);
    // Third column, second row from the bottom: x = 0, y = 0.5
    expect(d.u[1 * 5 + 2]).toBeCloseTo(0.5, 6);
    expect(d.v[1 * 5 + 2]).toBeCloseTo(0.75, 6);
    // Bottom-left cell: x = -1.6, y = -0.5
    expect(d.u[0]).toBeCloseTo(-0.5 - 2.56, 5);
    expect(d.v[0]).toBeCloseTo(1.6 + 0.25 + 1, 5);
  });

  it('axes can be swapped, and the other states are held where they are given', () => {
    const m = compileModel("x' = y - z\ny' = x\nz' = 0");
    const a = planeData(m, m.p0, { i: 0, j: 1, at: [0, 0, 1.5], xr: [-3, 3], yr: [-3, 3], res: 40 });
    for (const [, y] of points(a.nullX)) expect(y).toBeCloseTo(1.5, 6);
    const b = planeData(m, m.p0, { i: 1, j: 0, at: [0, 0, 1.5], xr: [-3, 3], yr: [-3, 3], res: 40 });
    // Horizontal axis is now y: the x-nullcline (y = 1.5) is the vertical line at 1.5, and it is reported as nullY
    for (const [h] of points(b.nullY)) expect(h).toBeCloseTo(1.5, 6);
    for (const [, v] of points(b.nullX)) expect(v).toBeCloseTo(0, 6);
  });

  it('a jump in a rate is not drawn as a nullcline', () => {
    const m = compileModel("x' = if(x > 0.1, 1, -1)\ny' = -y");
    const d = planeData(m, m.p0, { i: 0, j: 1, at: [0, 0], xr: [-1, 1], yr: [-1, 1], res: 60 });
    expect(d.nullX.length).toBe(0);
    for (const [, y] of points(d.nullY)) expect(Math.abs(y)).toBeLessThan(1e-9);
    // A relay that does cross zero continuously on one side still shows only its true zeros
    const r = compileModel("x' = if(x > 0, -x + 0.5, 1)\ny' = -y");
    const dr = planeData(r, r.p0, { i: 0, j: 1, at: [0, 0], xr: [-1, 1], yr: [-1, 1], res: 60 });
    for (const [x] of points(dr.nullX)) expect(x).toBeCloseTo(0.5, 6);
    expect(dr.nullX.length).toBeGreaterThan(100);
  });

  it('for a map, the curves are where each state repeats', () => {
    const m = compileModel('x(t+1) = 1 - 1.4*x^2 + y\ny(t+1) = 0.3*x');
    const d = planeData(m, m.p0, { i: 0, j: 1, at: [0, 0], xr: [-2, 2], yr: [-1, 1], res: 80 });
    for (const [x, y] of points(d.nullX)) expect(Math.abs(1 - 1.4 * x * x + y - x)).toBeLessThan(2e-3);
    for (const [x, y] of points(d.nullY)) expect(Math.abs(0.3 * x - y)).toBeLessThan(1e-6);
    expect(d.nullX.length).toBeGreaterThan(50);
  });
});

describe('sandbox portrait: the curves through a saddle', () => {
  it('a linear saddle: out along one axis, in along the other', () => {
    const m = compileModel("x' = x\ny' = -2*y");
    const eq = findEquilibria(m), man = saddleManifolds(m, m.p0, eq, [-1, 1], [-1, 1]);
    expect(man.length).toBe(4);
    const un = man.filter((q) => q.kind === 'unstable'), st = man.filter((q) => q.kind === 'stable');
    expect([un.length, st.length]).toEqual([2, 2]);
    for (const q of un) for (const [, y] of points(q.points)) expect(Math.abs(y)).toBeLessThan(1e-9);
    for (const q of st) for (const [x] of points(q.points)) expect(Math.abs(x)).toBeLessThan(1e-9);
    // Each runs out of the window (which is enlarged by half each way), one each way
    expect(un.map((q) => Math.sign(q.points[q.points.length - 2])).sort()).toEqual([-1, 1]);
    for (const q of un) expect(Math.abs(q.points[q.points.length - 2])).toBeGreaterThan(1.4);
  });

  it('a double well: the unstable curves end in the two wells, and the stable curves divide their basins', () => {
    const m = compileModel("x' = y\ny' = x - x^3 - 0.3*y");
    const eq = findEquilibria(m, m.p0, { box: [[-2, 2], [-2, 2]] });
    expect(eq.map((e) => e.stability)).toEqual(['stable', 'saddle', 'stable']);
    const man = saddleManifolds(m, m.p0, eq, [-2, 2], [-2, 2]);
    expect(man.every((q) => q.of === 1)).toBe(true);
    const ends = man.filter((q) => q.kind === 'unstable').map((q) => [q.points[q.points.length - 2], q.points[q.points.length - 1]]);
    expect(ends.map((e) => Math.round(e[0])).sort()).toEqual([-1, 1]);
    for (const e of ends) { expect(Math.abs(Math.abs(e[0]) - 1)).toBeLessThan(1e-3); expect(Math.abs(e[1])).toBeLessThan(1e-3); }
    // Two starts a hair to either side of a stable curve go to different wells
    const st = man.find((q) => q.kind === 'stable')!, pts = points(st.points);
    let checked = 0;
    for (const k of [Math.floor(pts.length * 0.3), Math.floor(pts.length * 0.6), Math.floor(pts.length * 0.9)]) {
      const [x, y] = pts[k], [x2, y2] = pts[k + 1], len = Math.hypot(x2 - x, y2 - y);
      if (!(len > 0) || Math.abs(x) > 1.9 || Math.abs(y) > 1.9) continue;
      const nx = -(y2 - y) / len, ny = (x2 - x) / len, e = 0.01;
      const a = runModel(m, { x0: [x + e * nx, y + e * ny], duration: 150 }).final[0], b = runModel(m, { x0: [x - e * nx, y - e * ny], duration: 150 }).final[0];
      expect(Math.sign(a)).toBe(-Math.sign(b));
      expect(Math.abs(Math.abs(a) - 1)).toBeLessThan(1e-3);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(2);
  });

  it('only for a flow of two states', () => {
    const m = compileModel("x' = x\ny' = -y\nz' = -z");
    expect(saddleManifolds(m, m.p0, findEquilibria(m), [-1, 1], [-1, 1])).toEqual([]);
  });
});

describe('sandbox portrait: basins', () => {
  it('two resting states split the plane where the middle one stands', () => {
    const m = compileModel("x' = x - x^3\ny' = -y\nduration 40\nstep 0.05");
    const b = basins(m, m.p0, { i: 0, j: 1, at: [0, 0], xr: [-2, 2], yr: [-1, 1], res: 20 });
    expect(b.attractors.length).toBe(2);
    expect(b.attractors.every((a) => a.kind === 'point')).toBe(true);
    expect(b.attractors.map((a) => Math.round(a.lo[0] * 1e6) / 1e6).sort()).toEqual([-1, 1]);
    expect(b.attractors.map((a) => a.count)).toEqual([200, 200]);
    expect(b.escaped).toBe(0);
    for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) expect(b.attractors[b.cls[r * 20 + c]].lo[0]).toBeCloseTo(c < 10 ? -1 : 1, 6);
  });

  it('a resting state inside a rhythm: the unstable cycle between them is the boundary', () => {
    // r' = mu r + r^3 - r^5 at mu = -0.1: rest at 0, an unstable cycle at r = 0.3357 and a stable one at r = 0.9418
    const m = compileModel("x' = mu*x - y + x*r2 - x*r2^2\ny' = x + mu*y + y*r2 - y*r2^2\nr2 = x^2 + y^2\nmu = -0.1\nduration 150\nstep 0.02");
    const rIn = Math.sqrt((1 - Math.sqrt(0.6)) / 2), rOut = Math.sqrt((1 + Math.sqrt(0.6)) / 2), res = 24;
    const b = basins(m, m.p0, { i: 0, j: 1, at: [0, 0], xr: [-1.5, 1.5], yr: [-1.5, 1.5], res });
    expect(b.attractors.length).toBe(2);
    const rest = b.attractors.findIndex((a) => a.kind === 'point'), cyc = b.attractors.findIndex((a) => a.kind === 'moving');
    expect(rest >= 0 && cyc >= 0).toBe(true);
    expect(b.attractors[cyc].hi[0]).toBeCloseTo(rOut, 3);
    expect(b.attractors[cyc].lo[1]).toBeCloseTo(-rOut, 3);
    let inside = 0;
    for (let r = 0; r < res; r++) for (let c = 0; c < res; c++) {
      const rad = Math.hypot(-1.5 + ((c + 0.5) * 3) / res, -1.5 + ((r + 0.5) * 3) / res);
      if (Math.abs(rad - rIn) < 0.02) continue;
      expect(b.cls[r * res + c]).toBe(rad < rIn ? rest : cyc);
      if (rad < rIn) inside++;
    }
    expect(inside).toBeGreaterThan(10);
  });

  it('starts that escape are counted apart, and stop conditions count as leaving', () => {
    const m = compileModel("x' = x^2 - 1\ny' = -y\nduration 30\nstep 0.01");
    const b = basins(m, m.p0, { i: 0, j: 1, at: [0, 0], xr: [-3, 3], yr: [-1, 1], res: 12 });
    // Starts right of the unstable point at 1 run off; the rest settle at -1
    expect(b.escaped).toBe(12 * 4);
    expect(b.attractors.length).toBe(1);
    expect(b.attractors[0].lo[0]).toBeCloseTo(-1, 6);
    const stop = compileModel("x' = -x\ny' = -y\nstop when abs(x) < 0.01\nduration 30");
    expect(basins(stop, stop.p0, { i: 0, j: 1, at: [0, 0], xr: [-1, 1], yr: [-1, 1], res: 6 }).escaped).toBe(36);
  });

  it('the held states matter: a slice at another value is another picture', () => {
    const m = compileModel("x' = x - x^3 + z\ny' = -y\nz' = 0\nduration 60\nstep 0.05");
    const at0 = basins(m, m.p0, { i: 0, j: 1, at: [0, 0, 0], xr: [-2, 2], yr: [-1, 1], res: 8 });
    const at1 = basins(m, m.p0, { i: 0, j: 1, at: [0, 0, 1], xr: [-2, 2], yr: [-1, 1], res: 8 });
    expect(at0.attractors.length).toBe(2);
    // With z = 1 only the upper state is left (the fold is at z = 0.385)
    expect(at1.attractors.length).toBe(1);
    expect(at1.attractors[0].lo[0]).toBeGreaterThan(1.3);
  });
});

describe('sandbox portrait: orbit diagrams', () => {
  it('the logistic map: one value, then two, then four', () => {
    const m = compileModel('x(t+1) = r*x*(1 - x)\nr = 2');
    const d = orbitDiagram(m, m.p0, { k: 0, lo: 2.5, hi: 3.5, n: 11, of: { kind: 'state', index: 0 }, x0: [0.3], settle: 3000, watch: 64 });
    const at = (r: number) => [...new Set(Array.from(d.lambda).map((l, i) => [l, d.value[i]] as const).filter(([l]) => Math.abs(l - r) < 1e-6).map(([, v]) => Math.round(v * 1e5) / 1e5))].sort();
    expect(at(2.5)).toEqual([0.6]);
    expect(at(2.8)).toEqual([Math.round((1 - 1 / 2.8) * 1e5) / 1e5]);
    const d2 = Math.sqrt(0.2 * 4.2);
    expect(at(3.2)).toEqual([(4.2 - d2) / 6.4, (4.2 + d2) / 6.4].map((v) => Math.round(v * 1e5) / 1e5));
    expect(at(3.5).length).toBe(4);
    expect(Array.from(d.kind).every((k) => k === 3)).toBe(true);
  });

  it('a flow across a Hopf point: one resting value, then peaks and troughs at plus and minus sqrt(mu)', () => {
    const m = compileModel("x' = mu*x - y - x*(x^2 + y^2)\ny' = x + mu*y - y*(x^2 + y^2)\nmu = 0\nx(0) = 0.2\nduration 150\nstep 0.01");
    const d = orbitDiagram(m, m.p0, { k: 0, lo: -0.5, hi: 0.5, n: 5, of: { kind: 'state', index: 0 }, x0: [0.2, 0] });
    const at = (mu: number) => Array.from(d.lambda).map((l, i) => ({ l, v: d.value[i], k: d.kind[i] })).filter((q) => Math.abs(q.l - mu) < 1e-6);
    expect(at(-0.5)).toEqual([{ l: -0.5, v: expect.closeTo(0, 6), k: 0 }]);
    const on = at(0.5);
    expect(on.length).toBeGreaterThan(10);
    for (const q of on) expect(q.v).toBeCloseTo(q.k === 1 ? Math.sqrt(0.5) : -Math.sqrt(0.5), 5);
    expect(new Set(on.map((q) => q.k))).toEqual(new Set([1, 2]));
  });

  it('an auxiliary quantity can be the one plotted', () => {
    const m = compileModel("x' = a - x\nsq = x^2\na = 1\nduration 40");
    const d = orbitDiagram(m, m.p0, { k: 0, lo: 1, hi: 3, n: 3, of: { kind: 'aux', index: 0 }, x0: [0] });
    expect(Array.from(d.value)).toEqual([1, 4, 9].map((v) => expect.closeTo(v, 5)));
  });

  it('carrying the state along shows hysteresis: up and down sweeps differ between the folds', () => {
    // x' = c + x - x^3 has two resting states for |c| < 2 / (3 sqrt 3) = 0.385
    const m = compileModel("x' = c + x - x^3\nc = 0\nduration 60\nstep 0.02");
    const spec = { k: 0, lo: -1, hi: 1, n: 41, of: { kind: 'state' as const, index: 0 }, x0: [-1.3], carry: true };
    const up = orbitDiagram(m, m.p0, spec), down = orbitDiagram(m, m.p0, { ...spec, down: true });
    const val = (d: typeof up, c: number) => d.value[Array.from(d.lambda).findIndex((l) => Math.abs(l - c) < 1e-6)];
    for (const c of [-0.3, -0.1, 0.1, 0.3]) { expect(val(up, c)).toBeLessThan(0); expect(val(down, c)).toBeGreaterThan(0); }
    for (const c of [-0.5, 0.5, 0.9]) expect(val(up, c)).toBeCloseTo(val(down, c), 5);
    // Without carrying, every run starts from x0 and the lower state is found wherever it exists
    const fresh = orbitDiagram(m, m.p0, { ...spec, carry: false, down: true });
    expect(val(fresh, 0.3)).toBeLessThan(0);
  });

  it('runs that escape leave no points', () => {
    const m = compileModel("x' = x^2 + c\nc = 0\nduration 30");
    // From 0.1: at c = -1 the state falls to -1; at c = 0 and 1 it runs off in finite time
    const d = orbitDiagram(m, m.p0, { k: 0, lo: -1, hi: 1, n: 3, of: { kind: 'state', index: 0 }, x0: [0.1] });
    expect(Array.from(d.lambda)).toEqual([-1]);
    expect(d.value[0]).toBeCloseTo(-1, 6);
  });
});
