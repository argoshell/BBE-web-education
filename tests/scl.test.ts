// The 1974 artificial chemistry of Varela, Maturana and Uribe, with the choices listed in src/sim/analysis/scl.ts: the
// claims made on the explorable "A factory that makes itself", checked.

import { describe, expect, it } from 'vitest';
import {
  addCatalyst, addLink, bondCount, breakLink, catalystsOf, cellLifetime, cloneScl, counts, createCell, createScl, enclosure, formationTime, hasCell, HOLE,
  isBonded, K, L, lifetimeSweep, removeCatalyst, S, SCL_DEFAULTS, stepScl, type Scl,
} from '../src/sim/analysis/scl';

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];

const bondedTo = (s: Scl, a: number, b: number) => s.b1[a] === b || s.b2[a] === b;

/** Every bond is mutual and joins neighbours, every link holds at most two at an angle of at least 90 degrees, and no
 * two diagonal bonds cross. */
function bondsConsistent(s: Scl): boolean {
  const rc = (i: number) => [Math.floor(i / s.cols), i % s.cols];
  for (let i = 0; i < s.cell.length; i++) {
    const [r, c] = rc(i);
    for (const p of [s.b1[i], s.b2[i]]) {
      if (p < 0) continue;
      if (s.cell[i] !== L || s.cell[p] !== L || (s.b1[p] !== i && s.b2[p] !== i)) return false;
      const [pr, pc] = rc(p);
      if (Math.max(Math.abs(pr - r), Math.abs(pc - c)) !== 1) return false;
      // A diagonal bond: the other diagonal of the same 2 x 2 square holds no bond
      if (pr !== r && pc !== c && bondedTo(s, r * s.cols + pc, pr * s.cols + c)) return false;
    }
    if (s.b1[i] >= 0 && s.b1[i] === s.b2[i]) return false;
    if (s.b1[i] >= 0 && s.b2[i] >= 0) {
      const [ar, ac] = rc(s.b1[i]), [br, bc] = rc(s.b2[i]);
      if ((ar - r) * (br - r) + (ac - c) * (bc - c) > 0) return false;
    }
  }
  return true;
}

/** A grid of substrate with no catalyst, where every link that can bond does (no inhibition): for bonding by hand. */
const bench = (rows = 6, cols = 7) => createScl(rows, cols, [], { ...SCL_DEFAULTS, inhibition: false, catalystInhibition: false }, 1);
/** Put bonded links on these (row, column) cells, each bonded to the next. */
function chain(s: Scl, cells: [number, number][]) {
  const at = cells.map(([r, c]) => r * s.cols + c);
  for (const i of at) { s.cell[i] = L; s.born[i] = 0; }
  for (let k = 0; k + 1 < at.length; k++) {
    const a = at[k], b = at[k + 1];
    if (s.b1[a] < 0) s.b1[a] = b; else s.b2[a] = b;
    if (s.b1[b] < 0) s.b1[b] = a; else s.b2[b] = a;
  }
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

  it('bonds two free links that meet, and a third only at an angle of 90 degrees or more', () => {
    const s = bench(), at = (r: number, c: number) => r * s.cols + c;
    addLink(s, at(2, 2));
    expect(bondCount(s, at(2, 2))).toBe(0);
    expect(isBonded(s, at(2, 2))).toBe(false);
    addLink(s, at(2, 3));
    expect(bondedTo(s, at(2, 2), at(2, 3))).toBe(true);
    // One bond is enough to count as bonded (the end of a chain); substrate never does
    expect([at(2, 2), at(2, 3), at(2, 4)].map((i) => isBonded(s, i))).toEqual([true, true, false]);
    expect(s.born[at(2, 3)]).toBe(0);
    // Below the end of the pair: a right angle at (2, 3), so it bonds there, and not to (2, 2) (45 degrees there)
    addLink(s, at(3, 3));
    expect(bondedTo(s, at(3, 3), at(2, 3))).toBe(true);
    expect(bondedTo(s, at(3, 3), at(2, 2))).toBe(false);
    expect(bondCount(s, at(2, 3))).toBe(2);
    // The fourth corner joins the two ends: a closed square of four
    addLink(s, at(3, 2));
    for (const i of [at(2, 2), at(2, 3), at(3, 3), at(3, 2)]) expect(bondCount(s, i)).toBe(2);
    expect(bondedTo(s, at(3, 2), at(2, 2))).toBe(true);
    expect(bondedTo(s, at(3, 2), at(3, 3))).toBe(true);
    expect(bondsConsistent(s)).toBe(true);
    // A link is put only in place of substrate or a hole
    const before = cloneScl(s);
    addLink(s, at(2, 2));
    expect(Array.from(s.b1)).toEqual(Array.from(before.b1));
    expect(Array.from(s.b2)).toEqual(Array.from(before.b2));
  });

  it('does not let two diagonal bonds cross', () => {
    // A diagonal bond (2, 2)-(3, 3). Free links on the other two corners of the square cannot bond to its ends (the
    // angle there would be 45 degrees), and may not bond to each other across it.
    const s = bench(), at = (r: number, c: number) => r * s.cols + c;
    addLink(s, at(2, 2));
    addLink(s, at(3, 3));
    expect(bondedTo(s, at(2, 2), at(3, 3))).toBe(true);
    addLink(s, at(2, 3));
    expect(bondCount(s, at(2, 3))).toBe(0);
    addLink(s, at(3, 2));
    expect(bondCount(s, at(3, 2))).toBe(0);
    expect(bondCount(s, at(2, 3))).toBe(0);
    expect(bondsConsistent(s)).toBe(true);
    // Without the first bond the same two links do bond, diagonally (in either direction of the diagonal)
    for (const [a, b] of [[at(2, 3), at(3, 2)], [at(3, 2), at(2, 3)], [at(2, 2), at(3, 3)], [at(3, 3), at(2, 2)]]) {
      const f = bench();
      addLink(f, a);
      addLink(f, b);
      expect(bondedTo(f, a, b)).toBe(true);
    }
    // and the check used throughout this file does see a crossing
    const x = bench();
    chain(x, [[2, 2], [3, 3]]);
    chain(x, [[2, 3], [3, 2]]);
    expect(bondsConsistent(x)).toBe(false);
  });

  it('puts catalysts only in place of substrate or holes, and takes only catalysts away', () => {
    const s = createCell(20, 20, 6, SCL_DEFAULTS, 1), k0 = catalystsOf(s)[0], link = 7 * 20 + 9, sub = 2 * 20 + 2, hole = 2 * 20 + 3;
    expect(k0).toBe(10 * 20 + 10);
    s.cell[hole] = HOLE;
    expect([s.cell[link], s.cell[sub]]).toEqual([L, S]);
    addCatalyst(s, sub);
    addCatalyst(s, hole);
    addCatalyst(s, link);
    addCatalyst(s, k0);
    expect([s.cell[sub], s.cell[hole], s.cell[link], s.cell[k0]]).toEqual([K, K, L, K]);
    expect(catalystsOf(s)).toEqual([sub, hole, k0]);
    expect(counts(s)).toEqual({ S: 400 - 20 - 3, holes: 0, free: 0, bonded: 20, K: 3 });
    removeCatalyst(s, sub);
    removeCatalyst(s, link);
    removeCatalyst(s, 0);
    expect([s.cell[sub], s.cell[link], s.cell[0]]).toEqual([S, L, S]);
    expect(catalystsOf(s)).toEqual([hole, k0]);
    // Links too go only in place of substrate or a hole, never over a catalyst
    addLink(s, k0);
    expect(s.cell[k0]).toBe(K);
    s.cell[3 * 20 + 15] = HOLE;
    addLink(s, 3 * 20 + 15);
    addLink(s, 5 * 20 + 15);
    expect([s.cell[3 * 20 + 15], s.cell[5 * 20 + 15]]).toEqual([L, L]);
    expect([s.born[3 * 20 + 15], s.born[5 * 20 + 15]]).toEqual([0, 0]);
  });

  it('copies a grid so that the copy runs on exactly as the original would, and apart from it', () => {
    const a = createCell(20, 20, 6, SCL_DEFAULTS, 4);
    for (let t = 0; t < 50; t++) stepScl(a);
    const b = cloneScl(a), cellAt50 = Array.from(a.cell);
    for (let t = 0; t < 200; t++) stepScl(a);
    // The original's 200 steps did not touch the copy
    expect(b.t).toBe(50);
    expect(Array.from(b.cell)).toEqual(cellAt50);
    expect(Array.from(a.cell)).not.toEqual(cellAt50);
    for (let t = 0; t < 200; t++) stepScl(b);
    expect(Array.from(b.cell)).toEqual(Array.from(a.cell));
    expect(Array.from(b.b1)).toEqual(Array.from(a.b1));
    expect(Array.from(b.born)).toEqual(Array.from(a.born));
    expect([b.t, b.produced, b.decayed]).toEqual([a.t, a.produced, a.decayed]);
    expect(a.produced).toBeGreaterThan(0);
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
    // The ready-made membrane: the 20 cells round the edge of the square of rows and columns 7 to 12, each a link with two
    // bonds and born at step 0 (which is how the test of outlasting the original links tells them apart). The 16 that
    // the enclosure reports are those with a side on the inside (all but the four corners).
    const edge: number[] = [];
    for (let r = 7; r <= 12; r++) for (let c = 7; c <= 12; c++) if (r === 7 || r === 12 || c === 7 || c === 12) edge.push(r * 20 + c);
    expect(edge.length).toBe(20);
    const corners = [7 * 20 + 7, 7 * 20 + 12, 12 * 20 + 7, 12 * 20 + 12];
    expect([...e.membrane].sort((a, b) => a - b)).toEqual(edge.filter((i) => !corners.includes(i)));
    for (let i = 0; i < s.cell.length; i++) {
      const inRing = edge.includes(i);
      expect(s.cell[i] === L, `cell ${i}`).toBe(inRing);
      expect(s.born[i]).toBe(inRing ? 0 : -1);
      expect(bondCount(s, i)).toBe(inRing ? 2 : 0);
    }
    expect(counts(s)).toEqual({ S: 400 - 20 - 1, holes: 0, free: 0, bonded: 20, K: 1 });
    expect(bondsConsistent(s)).toBe(true);
    // A gap in the membrane opens it
    breakLink(s, 7 * 20 + 9);
    expect(enclosure(s, catalystsOf(s)[0]).closed).toBe(false);
  });

  it('calls a region open when it reaches any of the four edges of the grid', () => {
    // A catalyst in a pocket of bonded links that opens onto one edge only, away from the grid's corners
    const pocket = (walls: [number, number][], k: [number, number]) => {
      const s = createScl(6, 7, [k], SCL_DEFAULTS, 1);
      chain(s, walls);
      return { s, e: enclosure(s, k[0] * 7 + k[1]) };
    };
    const top = pocket([[0, 2], [1, 2], [2, 2], [2, 3], [2, 4], [1, 4], [0, 4]], [1, 3]);
    expect(top.e.region.sort((a, b) => a - b)).toEqual([3, 10]);
    expect(top.e.closed).toBe(false);
    const bottom = pocket([[5, 2], [4, 2], [3, 2], [3, 3], [3, 4], [4, 4], [5, 4]], [4, 3]);
    expect(bottom.e.region.sort((a, b) => a - b)).toEqual([31, 38]);
    expect(bottom.e.closed).toBe(false);
    const west = pocket([[2, 0], [2, 1], [2, 2], [3, 2], [4, 2], [4, 1], [4, 0]], [3, 1]);
    expect(west.e.region.sort((a, b) => a - b)).toEqual([21, 22]);
    expect(west.e.closed).toBe(false);
    const east = pocket([[2, 6], [2, 5], [2, 4], [3, 4], [4, 4], [4, 5], [4, 6]], [3, 5]);
    expect(east.e.region.sort((a, b) => a - b)).toEqual([26, 27]);
    expect(east.e.closed).toBe(false);
    // A catalyst walled in on the edge itself, in a single cell: open on each of the four edges
    for (const [walls, k] of [
      [[[0, 2], [1, 2], [1, 3], [1, 4], [0, 4]], [0, 3]], [[[5, 2], [4, 2], [4, 3], [4, 4], [5, 4]], [5, 3]],
      [[[2, 0], [2, 1], [3, 1], [4, 1], [4, 0]], [3, 0]], [[[2, 6], [2, 5], [3, 5], [4, 5], [4, 6]], [3, 6]],
    ] as [[number, number][], [number, number]][]) {
      const e = pocket(walls, k).e;
      expect(e.region).toEqual([k[0] * 7 + k[1]]);
      expect(e.closed, `catalyst at ${k}`).toBe(false);
    }
    // One cell in from the edge is not the edge: a single cell inside a diamond of four links, next to two edges
    for (const [r, c] of [[1, 1], [4, 5], [1, 5], [4, 1]]) {
      const e = pocket([[r - 1, c], [r, c - 1], [r + 1, c], [r, c + 1], [r - 1, c]], [r, c]).e;
      expect(e.region).toEqual([r * 7 + c]);
      expect(e.closed, `catalyst at ${r}, ${c}`).toBe(true);
      expect(e.membrane.length).toBe(4);
    }
    // With the mouth of the pocket shut by one more bonded link the region is closed, and its membrane is the wall
    const shut = pocket([[1, 2], [2, 2], [3, 2], [3, 3], [3, 4], [2, 4], [1, 4], [1, 3], [1, 2]], [2, 3]);
    expect(shut.e.region).toEqual([17]);
    expect(shut.e.closed).toBe(true);
    expect(shut.e.membrane.sort((a, b) => a - b)).toEqual([10, 16, 18, 24]);
    // a crust with no room inside is not counted as a cell
    expect(hasCell(shut.s)).toBe(false);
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
    // No decay, so the membrane stays whole; a catalyst that tries to move at every step
    const s = createCell(20, 20, 6, { ...SCL_DEFAULTS, pd: 0, kMobility: 1 }, 5);
    // Empty the inside of substrate: what refills it has come through the membrane
    const inside0 = enclosure(s, catalystsOf(s)[0]).region;
    expect(inside0.length).toBe(16);
    for (const i of inside0) if (s.cell[i] !== K) s.cell[i] = HOLE;
    // A free link outside, next to the membrane. Placed by hand it has no birth step (-1), which tells it apart from the
    // links the catalyst makes inside (born at step 1 or later) and from the membrane's (born at 0).
    const start = 6 * 20 + 9;
    s.cell[start] = L;
    const outsider = () => { const at: number[] = []; for (let i = 0; i < s.cell.length; i++) if (s.cell[i] === L && s.born[i] === -1) at.push(i); return at; };
    expect(outsider()).toEqual([start]);
    let substrateIn = 0;
    const linkAt = new Set<number>(), catalystAt = new Set<number>();
    for (let t = 0; t < 50; t++) {
      stepScl(s);
      const k = catalystsOf(s);
      expect(k.length).toBe(1);
      const e = enclosure(s, k[0]);
      expect(e.closed).toBe(true);
      // The catalyst's region stays within the same 16 cells (links made inside may bond and take some of it up), and
      // the link from outside is never among them
      expect(e.region.every((i) => inside0.includes(i))).toBe(true);
      const o = outsider();
      expect(o.length).toBe(1);
      expect(inside0.includes(o[0])).toBe(false);
      expect(bondCount(s, o[0])).toBe(0);
      linkAt.add(o[0]); catalystAt.add(k[0]);
      // Substrate inside, or the links made of it (two each)
      substrateIn = Math.max(substrateIn, e.region.filter((i) => s.cell[i] === S).length + 2 * e.region.filter((i) => s.cell[i] === L).length);
    }
    expect(substrateIn).toBeGreaterThan(4);
    // Both were free to move, and did
    expect(linkAt.size).toBeGreaterThan(3);
    expect(catalystAt.size).toBeGreaterThan(3);
  });

  it('lasts longest at decay rates of 0.005 to 0.01, briefly at 0.02, not at all at 0.05, and less with little decay', { timeout: 60000 }, () => {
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

  it('needs bond inhibition at low decay rates: without it the cell dies sooner', { timeout: 60000 }, () => {
    const sw = lifetimeSweep({ pds: [0.0005, 0.001, 0.002, 0.005], runs: 12, steps: 3000 });
    sw.pds.forEach((_, j) => expect(median(sw.lifetimes[0][j]), `pd ${sw.pds[j]}`).toBeGreaterThan(1.4 * median(sw.lifetimes[1][j])));
  });

  it('measures a lifetime by the last step the cell was closed, once it has been open for more than the grace period', () => {
    for (const [pd, grace] of [[0.05, 200], [0.02, 200], [0.02, 20]]) {
      const s = createCell(20, 20, 6, { ...SCL_DEFAULTS, pd }, 2), twin = cloneScl(s);
      const life = cellLifetime(s, 3000, grace);
      // The same run step by step: the last closed step before the first stretch of more than `grace` open steps
      let last = 0, open = 0;
      while (open <= grace) { stepScl(twin); if (hasCell(twin)) { last = twin.t; open = 0; } else open++; }
      expect(life, `pd ${pd}, grace ${grace}`).toBe(last);
      expect(s.t).toBe(life + grace + 1);
      expect(hasCell(s)).toBe(false);
    }
    // A short grace period ends the count at the first long gap (after step 1 here); a long one counts the repairs after it (1287)
    const run = (grace: number) => cellLifetime(createCell(20, 20, 6, { ...SCL_DEFAULTS, pd: 0.02 }, 2), 3000, grace);
    expect(run(20)).toBeLessThan(run(200));
    expect(run(200)).toBeGreaterThan(200);
    expect(cellLifetime(createCell(20, 20, 6, { ...SCL_DEFAULTS, pd: 0.05 }, 2), 1000)).toBeLessThan(20);
    // A cell that never opens (no decay) lasts the whole run
    expect(cellLifetime(createCell(20, 20, 6, { ...SCL_DEFAULTS, pd: 0 }, 2), 300)).toBe(300);
  });
});
