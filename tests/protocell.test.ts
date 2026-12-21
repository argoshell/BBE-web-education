// The protocell of McShaffrey & Beer (2023), "Decomposing viability space", and the other claims of the explorable
// "Precarious and viable": its numbers checked against the papers.

import { describe, expect, it } from 'vitest';
import { classOf, findGliders, frameLattice, perturb, stepLattice } from '../src/sim/analysis/glider';
import { equilibria, limits, portrait, PROTO_DEFAULTS as P, survivalMap, survivalTime } from '../src/sim/analysis/protocell';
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

  it('maps four regions: no survival outside, two transiently viable regions and one asymptotically viable', { timeout: 20000 }, () => {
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

describe('precariousness', () => {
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
