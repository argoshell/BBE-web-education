// The 1974 artificial chemistry of Varela, Maturana and Uribe, with the choices listed in src/sim/analysis/scl.ts: the
// claims made on the explorable "A factory that makes itself", checked.

import { describe, expect, it } from 'vitest';
import {
  breakLink, catalystsOf, cellLifetime, counts, createCell, createScl, enclosure, formationTime, hasCell, HOLE, isBonded, K,
  L, lifetimeSweep, S, SCL_DEFAULTS, stepScl, type Scl,
} from '../src/sim/analysis/scl';

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];

/** Every bond is mutual, joins neighbours, and every link holds at most two. */
function bondsConsistent(s: Scl): boolean {
  for (let i = 0; i < s.cell.length; i++) {
    for (const p of [s.b1[i], s.b2[i]]) {
      if (p < 0) continue;
      if (s.cell[i] !== L || s.cell[p] !== L || (s.b1[p] !== i && s.b2[p] !== i)) return false;
      const dr = Math.abs(Math.floor(p / s.cols) - Math.floor(i / s.cols)), dc = Math.abs((p % s.cols) - (i % s.cols));
      if (Math.max(dr, dc) !== 1) return false;
    }
    if (s.b1[i] >= 0 && s.b1[i] === s.b2[i]) return false;
  }
  return true;
}

describe('the 1974 chemistry', () => {
  it('keeps its bookkeeping: bonds are mutual, the catalyst stays, and each production uses two substrate', () => {
    const s = createScl(20, 20, [[10, 10]], SCL_DEFAULTS, 3);
    const total = (x: Scl) => { const c = counts(x); return c.S + 2 * (c.free + c.bonded); };
    for (let t = 0; t < 600; t++) {
      const before = total(s), made = s.produced, gone = s.decayed;
      stepScl(s);
      expect(bondsConsistent(s)).toBe(true);
      expect(counts(s).K).toBe(1);
      // Production turns 2 S into one L (worth 2); decay gives 2 S back unless there is no hole for the second
      expect(total(s)).toBeLessThanOrEqual(before);
      expect(s.produced - made).toBeLessThanOrEqual(1);
      expect(s.decayed).toBeGreaterThanOrEqual(gone);
    }
  });

  it('makes a closed cell round a lone catalyst within a few hundred steps', () => {
    const times = Array.from({ length: 20 }, (_, r) => formationTime(24, 24, SCL_DEFAULTS, 1000, 700 + r));
    expect(times.filter((t) => t > 0).length).toBeGreaterThanOrEqual(19);
    expect(median(times.filter((t) => t > 0))).toBeLessThan(150);
  });

  it('counts a cell only when the catalyst is enclosed with room inside', () => {
    const s = createCell(20, 20, 6, SCL_DEFAULTS, 1);
    const e = enclosure(s, catalystsOf(s)[0]);
    expect(e.closed).toBe(true);
    expect(e.region.length).toBe(16);
    expect(e.membrane.length).toBe(16);
    expect(hasCell(s)).toBe(true);
    // A gap in the membrane opens it
    breakLink(s, 7 * 20 + 9);
    expect(enclosure(s, catalystsOf(s)[0]).closed).toBe(false);
  });

  it('repairs a membrane broken in two places, usually within a few dozen steps', () => {
    let opened = 0;
    const times: number[] = [];
    for (let r = 0; r < 24; r++) {
      const s = createCell(20, 20, 6, SCL_DEFAULTS, 900 + r);
      for (let t = 0; t < 100; t++) stepScl(s);
      if (!hasCell(s)) continue;
      // Break the two links of the membrane nearest the top left
      for (const i of enclosure(s, catalystsOf(s)[0]).membrane.sort((a, b) => a - b).slice(0, 2)) breakLink(s, i);
      if (hasCell(s)) continue;
      opened++;
      for (let t = 1; t <= 300; t++) { stepScl(s); if (hasCell(s)) { times.push(t); break; } }
    }
    expect(opened).toBeGreaterThanOrEqual(6);
    expect(times.length).toBe(opened);
    expect(median(times)).toBeLessThan(30);
  });

  it('keeps its membrane closed about half the time at the default decay rate, mending each gap within about ten steps', () => {
    let n = 0, closed = 0;
    const gaps: number[] = [];
    for (let r = 0; r < 8; r++) {
      const s = createCell(20, 20, 6, SCL_DEFAULTS, 400 + r);
      let gap = 0;
      for (let t = 0; t < 1500; t++) {
        stepScl(s);
        n++;
        if (enclosure(s, catalystsOf(s)[0]).closed) { closed++; if (gap) gaps.push(gap); gap = 0; } else gap++;
      }
    }
    expect(closed / n).toBeGreaterThan(0.35);
    expect(closed / n).toBeLessThan(0.7);
    expect(median(gaps)).toBeLessThanOrEqual(12);
  });

  it('outlasts every one of its original links', () => {
    let outlived = 0;
    for (let r = 0; r < 12; r++) {
      const s = createCell(20, 20, 6, SCL_DEFAULTS, 1100 + r);
      for (let t = 0; t < 1200; t++) stepScl(s);
      let original = 0;
      for (let i = 0; i < s.cell.length; i++) if (s.cell[i] === L && s.born[i] === 0) original++;
      if (hasCell(s) && original === 0) outlived++;
    }
    expect(outlived).toBeGreaterThanOrEqual(3);
  });

  it('lets substrate through the membrane, but not links or the catalyst', () => {
    const s = createCell(20, 20, 6, { ...SCL_DEFAULTS, pd: 0 }, 5);
    // Empty the inside of substrate: what refills it has come through the membrane
    const inside = enclosure(s, catalystsOf(s)[0]).region.filter((i) => s.cell[i] !== K);
    for (const i of inside) s.cell[i] = HOLE;
    // A free link outside, next to the membrane
    s.cell[6 * 20 + 9] = L;
    let substrateIn = 0;
    for (let t = 0; t < 50; t++) {
      stepScl(s);
      const e = enclosure(s, catalystsOf(s)[0]);
      expect(e.closed).toBe(true);
      substrateIn = Math.max(substrateIn, e.region.filter((i) => s.cell[i] === S).length + e.region.filter((i) => s.cell[i] === L).length);
    }
    expect(substrateIn).toBeGreaterThan(4);
    expect(s.cell[catalystsOf(s)[0]]).toBe(K);
  });

  it('lasts longest at decay rates of 0.005 to 0.01, briefly at 0.02, not at all at 0.05, and less with little decay', { timeout: 30000 }, () => {
    // The explorable's chart: the same runs (seeds 400 to 411)
    const sw = lifetimeSweep({ pds: [0.0005, 0.001, 0.005, 0.01, 0.02, 0.05], runs: 12, steps: 3000 });
    const [m0005, m001, m005, m01, m02, m05] = sw.lifetimes[0].map(median);
    expect(Math.min(m005, m01)).toBeGreaterThan(1000);
    expect(Math.max(m0005, m001)).toBeLessThan(0.5 * m005);
    // A few hundred steps
    expect(m02).toBeGreaterThan(200);
    expect(m02).toBeLessThan(Math.min(1000, 0.6 * Math.min(m005, m01)));
    expect(m05).toBeLessThan(20);
  });

  it('needs bond inhibition at low decay rates: without it the cell dies sooner', { timeout: 30000 }, () => {
    const sw = lifetimeSweep({ pds: [0.0005, 0.001, 0.002, 0.005], runs: 12, steps: 3000 });
    sw.pds.forEach((_, j) => expect(median(sw.lifetimes[0][j]), `pd ${sw.pds[j]}`).toBeGreaterThan(1.4 * median(sw.lifetimes[1][j])));
  });

  it('measures a lifetime by the last step the cell was closed', () => {
    const s = createCell(20, 20, 6, { ...SCL_DEFAULTS, pd: 0.05 }, 2);
    const life = cellLifetime(s, 1000);
    expect(life).toBeLessThan(20);
    expect(s.t).toBeLessThanOrEqual(life + 201);
    for (let i = 0; i < s.cell.length; i++) if (isBonded(s, i)) expect(s.cell[i]).toBe(L);
  });
});
