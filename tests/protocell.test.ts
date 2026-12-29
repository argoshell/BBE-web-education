// The protocell of McShaffrey & Beer (2023), "Decomposing viability space", and the other claims of the explorable
// "Precarious and viable": its numbers checked against the papers.

import { describe, expect, it } from 'vitest';
import { classOf, findGliders, frameLattice, perturb, stepLattice } from '../src/sim/analysis/glider';
import { deriv, equilibria, limits, portrait, PROTO_DEFAULTS as P, rk4, survivalMap, survivalTime, trajectory, viable } from '../src/sim/analysis/protocell';
import { FRAGILE, INTRINSIC } from '../src/sim/analysis/precarious';

describe('the protocell', () => {
  it('has the paper\'s three equilibria: (0, 0) and a stable one, both stable, with a saddle between', () => {
    const eq = equilibria(P);
    expect(eq.map((e) => e.kind)).toEqual(['stable', 'saddle', 'stable']);
    expect(eq[0].m1).toBe(0);
    expect(eq[1].m1).toBeCloseTo(4.00785, 4);
    expect(eq[1].m2).toBeCloseTo(2.40706, 4);
    expect(eq[2].m1).toBeCloseTo(13.8108, 3);
    expect(eq[2].m2).toBeCloseTo(4.68615, 4);
    expect(eq.map((e) => e.viable)).toEqual([false, true, true]);
  });

  it('has one mortality point on each limit; the one on the lysis limit is the paper\'s MP3', () => {
    const L = limits(P);
    expect(L.map((l) => l.mortality.length)).toEqual([1, 1, 1]);
    const [m1, m2] = L[2].mortality[0];
    // The paper prints MP3 = (14.8632, 5.16385); its M1 must be 14.8362, since MP3 lies on M1 + M2 = 20
    expect(m2).toBeCloseTo(5.16385, 4);
    expect(m1).toBeCloseTo(14.8362, 4);
    expect(m1 + m2).toBeCloseTo(20, 9);
    // On the lysis limit: fatality above MP3 (smaller M1), recovery below
    expect(L[2].stretches.map((s) => s.kind)).toEqual(['fatality', 'recovery']);
    // The other two lie near the origin, in the dying basin
    expect(L[0].mortality[0][1]).toBeLessThan(1);
    expect(L[1].mortality[0][0]).toBeLessThan(1.2);
  });

  it('bounds the survivors by MP3\'s backward trajectory, which reaches the M1 limit', () => {
    const pt = portrait(P);
    expect(pt.mortalityBoundaries).toHaveLength(1);
    const b = pt.mortalityBoundaries[0];
    expect(b[b.length - 2]).toBeLessThan(P.lo);
    expect(b[b.length - 1]).toBeGreaterThan(9);
    expect(b[b.length - 1]).toBeLessThan(11);
  });

  it('dies from inside the limits when starting in the wrong place, and lives in the right one', () => {
    // In the basin of (0, 0): viable at first, then M1 or M2 runs too low
    expect(survivalTime(P, 2, 1, 200)).toBeGreaterThan(20);
    expect(survivalTime(P, 2, 1, 200)).toBeLessThan(200);
    // In the basin of the viable equilibrium but above the mortality boundary: bursts on the way
    expect(survivalTime(P, 2, 12, 200)).toBeLessThan(200);
    expect(survivalTime(P, 14, 4, 200)).toBe(200);
  });

  it('maps four regions: no survival outside, two transiently viable regions and one asymptotically viable', { timeout: 60000 }, () => {
    const m = survivalMap(P, 60, 200);
    const at = (m1: number, m2: number) => m.score[Math.floor((m2 / 20) * 60) * 60 + Math.floor((m1 / 20) * 60)];
    expect(at(15, 15)).toBe(0);
    expect(at(2, 1)).toBeGreaterThan(0);
    expect(at(2, 1)).toBeLessThan(1);
    expect(at(2, 14)).toBeGreaterThan(0);
    expect(at(2, 14)).toBeLessThan(1);
    expect(at(10, 3)).toBe(1);
    let full = 0;
    for (const s of m.score) if (s >= 1) full++;
    expect(full / m.score.length).toBeGreaterThan(0.2);
    expect(full / m.score.length).toBeLessThan(0.35);
  });

  it('can survive only for food F2 between about 4.56 and 6.43 (with F1 = 28)', () => {
    const asym = (F2: number) => equilibria({ ...P, F2 }).some((e) => e.kind === 'stable' && e.viable);
    expect(asym(4.5)).toBe(false);
    expect(asym(4.6)).toBe(true);
    expect(asym(6.4)).toBe(true);
    expect(asym(6.45)).toBe(false);
    // Below: only (0, 0); above: the stable state lies beyond the lysis limit
    expect(equilibria({ ...P, F2: 4.5 })).toHaveLength(1);
    const hi = equilibria({ ...P, F2: 8 })[2];
    expect(hi.kind).toBe('stable');
    expect(hi.m1 + hi.m2).toBeGreaterThan(20);
  });
});

describe('the protocell\'s integrator', () => {
  it('is exact RK4 where the equations are linear: without production, a step multiplies each metabolite by 1 + z + z^2/2 + z^3/6 + z^4/24', () => {
    // vmax = 0 leaves dM/dt = -kd M, whose solution is M0 e^(-kd t). A classical RK4 step of dt multiplies by R(-kd dt)
    // exactly, forward or backward in time; any other stage point or weight gives another polynomial.
    const R = (z: number) => 1 + z + (z * z) / 2 + z ** 3 / 6 + z ** 4 / 24;
    const q = { ...P, vmax: 0, kd: 0.3 };
    for (const dt of [0.5, -0.5, 2]) {
      const [a, b] = rk4(q, 7, 3, dt);
      expect(Math.abs(a - 7 * R(-0.3 * dt))).toBeLessThan(1e-14);
      expect(Math.abs(b - 3 * R(-0.3 * dt))).toBeLessThan(1e-14);
    }
    // Ten steps of 0.5 against the exponential: R(-0.15)^10 and e^-1.5 differ by 1.5e-6
    let m1 = 7, m2 = 3;
    for (let k = 0; k < 10; k++) [m1, m2] = rk4(q, m1, m2, 0.5);
    expect(Math.abs(m1 - 7 * Math.exp(-1.5))).toBeLessThan(2e-5);
    expect(Math.abs(m1 - 7 * Math.exp(-1.5))).toBeGreaterThan(1e-7);
    expect(m2 / m1).toBeCloseTo(3 / 7, 14);
  });

  it('is fourth-order on the paper\'s equations: half the step, a sixteenth of the error, from starts in each basin', () => {
    const run = (m1: number, m2: number, n: number) => { for (let k = 0; k < n; k++) [m1, m2] = rk4(P, m1, m2, 20 / n); return [m1, m2]; };
    for (const [a, b] of [[6, 3], [2, 1], [10, 6]]) {
      const fine = run(a, b, 4096);
      const err = (n: number) => { const r = run(a, b, n); return Math.hypot(r[0] - fine[0], r[1] - fine[1]); };
      // Steps of 1 and 0.5 over 20 time units: errors of 5e-8 to 5e-7, ratio 16.4 to 16.6 (2 for a first-order
      // scheme, 4 for a second-order one, which is what a wrong stage point for either metabolite leaves)
      const e1 = err(20), e2 = err(40);
      expect(e1).toBeGreaterThan(1e-8);
      expect(e1 / e2).toBeGreaterThan(14);
      expect(e1 / e2).toBeLessThan(18);
    }
  });

  it('dies at the first step outside the viability limits, by either route', () => {
    const tr = trajectory(P, 2, 1, 200);
    const n = tr.pts.length / 2;
    expect(tr.died).toBeCloseTo((n - 1) * 0.1, 9);
    expect(viable(P, tr.pts[2 * n - 2], tr.pts[2 * n - 1])).toBe(false);
    expect(viable(P, tr.pts[2 * n - 4], tr.pts[2 * n - 3])).toBe(true);
    expect(survivalTime(P, 2, 1, 200)).toBe(tr.died);
    // The points are steps of rk4 from the start
    expect([tr.pts[2], tr.pts[3]]).toEqual(rk4(P, 2, 1, 0.1));
    // In the basin of the viable equilibrium nothing dies, and the run goes the whole time
    const live = trajectory(P, 14, 4, 50);
    expect(live.died).toBeNull();
    expect(live.pts.length).toBe(2 * 501);
  });
});

describe('the protocell\'s portrait', () => {
  const pt = portrait(P);
  const saddle = pt.eq.find((e) => e.kind === 'saddle')!;
  // Jacobian of the flow at the saddle by central differences of `deriv`: [[-kd, a], [b, -kd]]
  const e = 1e-6, col = (dx: number, dy: number) => { const u = deriv(P, saddle.m1 + dx, saddle.m2 + dy), v = deriv(P, saddle.m1 - dx, saddle.m2 - dy); return [(u[0] - v[0]) / (2 * e), (u[1] - v[1]) / (2 * e)]; };
  const [j11, j21] = col(e, 0), [j12, j22] = col(0, e);

  it('starts the saddle\'s manifolds 1e-4 along the eigenvectors of the Jacobian there: the separatrix on the contracting one', () => {
    expect(j11).toBeCloseTo(-P.kd, 8);
    expect(j22).toBeCloseTo(-P.kd, 8);
    expect(pt.separatrix.length).toBe(2);
    expect(pt.unstable.length).toBe(2);
    for (const [branches, sign] of [[pt.separatrix, -1], [pt.unstable, 1]] as const)
      for (const b of branches) {
        const dx = b[0] - saddle.m1, dy = b[1] - saddle.m2;
        expect(Math.hypot(dx, dy)).toBeCloseTo(1e-4, 12);
        const jx = j11 * dx + j12 * dy, jy = j21 * dx + j22 * dy;
        // J d is parallel to d (observed 2e-11) with eigenvalue -kd -+ sqrt(a b): -0.1460 and +0.0460
        expect(Math.abs(jx * dy - jy * dx) / (dx * dx + dy * dy)).toBeLessThan(1e-8);
        expect((jx * dx + jy * dy) / (dx * dx + dy * dy)).toBeCloseTo(-P.kd + sign * Math.sqrt(j12 * j21), 8);
      }
    expect(Math.sqrt(j12 * j21)).toBeGreaterThan(P.kd);
    // The two branches of each leave in opposite directions
    expect(pt.separatrix[0][0] - saddle.m1).toBeCloseTo(-(pt.separatrix[1][0] - saddle.m1), 12);
    expect(pt.unstable[0][0] - saddle.m1).toBeCloseTo(-(pt.unstable[1][0] - saddle.m1), 12);
  });

  it('runs the unstable manifold into the two stable equilibria and the separatrix out of the square', () => {
    const stable = pt.eq.filter((x) => x.kind === 'stable');
    const ends = pt.unstable.map((b) => [b[b.length - 2], b[b.length - 1]]);
    // After 400 time units, along the slow direction (rate kd - sqrt(ab) at the far equilibrium), within 0.05
    for (const s of stable) expect(ends.some(([a, b]) => Math.hypot(a - s.m1, b - s.m2) < 0.05), `reaches (${s.m1}, ${s.m2})`).toBe(true);
    for (const b of pt.separatrix) {
      const a = b[b.length - 2], c = b[b.length - 1];
      expect(a < -1 || c < -1 || a > 30 || c > 30).toBe(true);
      // and it is a trajectory: forward in time from a point well along it, the state comes back to the saddle
      let m1 = b[2 * 600], m2 = b[2 * 600 + 1], closest = Infinity;
      for (let k = 0; k < 4000; k++) { [m1, m2] = rk4(P, m1, m2, 0.01); closest = Math.min(closest, Math.hypot(m1 - saddle.m1, m2 - saddle.m2)); }
      expect(closest).toBeLessThan(1e-3);
    }
  });
});

describe('precariousness', () => {
  it('the two patterns are the four cells e6, e15, e17, e18 of the glider\'s environment, and the same with e13', () => {
    // Bit i of a pattern is cell e(i+1)
    const cells = (p: number) => Array.from({ length: 24 }, (_, i) => i + 1).filter((e) => (p >> (e - 1)) & 1);
    expect(cells(FRAGILE.survives)).toEqual([6, 15, 17, 18]);
    expect(cells(FRAGILE.dies)).toEqual([6, 13, 15, 17, 18]);
    expect(FRAGILE.dies).toBe(FRAGILE.survives | (1 << 12));
  });


  it('shows systemic fragility: a glider survives one pattern, and one more cell destroys it', () => {
    const ok = perturb('W', FRAGILE.survives);
    expect(ok.map((c) => classOf('W', c))).toEqual(['BROWN']);
    expect(perturb('W', FRAGILE.dies)).toEqual([]);
    let a = frameLattice('W', FRAGILE.survives, 20, 20, 7, 7), b = frameLattice('W', FRAGILE.dies, 20, 20, 7, 7);
    for (let t = 0; t < 40; t++) { a = stepLattice(a); b = stepLattice(b); }
    expect(findGliders(a)).toHaveLength(1);
    expect(b.cells.reduce((x, y) => x + y, 0)).toBe(0);
  });

  it('the figure: the four cells reverse the glider\'s heading, and with one more the lattice is empty by update 5', () => {
    // The page's 16 x 16 torus; a glider moves one cell diagonally every four updates
    const where = (p: number, t: number) => {
      let L = frameLattice('W', p, 16, 16, 5, 5);
      for (let k = 0; k < t; k++) L = stepLattice(L);
      return { gliders: findGliders(L), on: L.cells.reduce((x, y) => x + y, 0) };
    };
    // Compare each glider with itself eight updates later, in the same phase
    const move = (p: number) => {
      const [a] = where(p, 4).gliders, [b] = where(p, 12).gliders;
      return [a.name === b.name, b.r - a.r, b.c - a.c];
    };
    expect(move(0)).toEqual([true, 2, 2]);
    // The figure runs the glider alone for 8 updates from two cells back, arriving where the cells are added
    let pre = frameLattice('W', 0, 16, 16, 3, 3);
    for (let k = 0; k < 8; k++) pre = stepLattice(pre);
    expect(Array.from(pre.cells)).toEqual(Array.from(frameLattice('W', 0, 16, 16, 5, 5).cells));
    expect(move(FRAGILE.survives)).toEqual([true, -2, -2]);
    expect(where(FRAGILE.dies, 1).gliders).toEqual([]);
    expect(where(FRAGILE.dies, 4).on).toBeGreaterThan(0);
    expect(where(FRAGILE.dies, 5).on).toBe(0);
  });

  it('quotes counts for a glider\'s intrinsic viability constraint that partition all 2^78 configurations', () => {
    const { interior, boundary, outside } = INTRINSIC;
    expect(interior + boundary + outside).toBe(2n ** 78n);
  });
});
