// Small functions the explorables' figures call directly, which the pages' own tests only reach through others.
import { describe, expect, it } from 'vitest';
import { imageRate, imageSize, imageTau } from '../src/sim/analysis/braking';
import { hasse, below, nodeName } from '../src/sim/analysis/pid';
import { multiAgent, offsetGrid, objectCentred } from '../src/sim/analysis/onecircuit';
import { runMulti } from '../src/sim/agents/minimal/multieffector';
import { CLASS_FROM_CANONICAL, findGliders, frameLattice, GLIDER_STATES, perturbedNext, stepLattice, trackGlider } from '../src/sim/analysis/glider';

describe('the redundancy lattice as drawn', () => {
  it('has 4 nodes for two sources and 18 for three, one bottom and one top, with edges only between neighbors in it', () => {
    for (const [n, count] of [[2, 4], [3, 18]]) {
      const { nodes, level, edges } = hasse(n);
      expect(nodes).toHaveLength(count);
      const top = Math.max(...level);
      expect(level.filter((l) => l === 0)).toHaveLength(1);
      expect(level.filter((l) => l === top)).toHaveLength(1);
      for (const [i, j] of edges) {
        expect(below(nodes[i], nodes[j])).toBe(true);
        expect(level[j]).toBeGreaterThan(level[i]);
        // Neighbors: no third node lies strictly between the two
        for (let k = 0; k < nodes.length; k++) if (k !== i && k !== j) expect(below(nodes[i], nodes[k]) && below(nodes[k], nodes[j]), `${nodeName(nodes[k])} between ${nodeName(nodes[i])} and ${nodeName(nodes[j])}`).toBe(false);
      }
      // and every pair of neighbors has its edge: a node below another is joined to it by a chain of edges
      const up = (i: number): Set<number> => { const out = new Set<number>([i]); for (const [a, b] of edges) if (a === i) for (const v of up(b)) out.add(v); return out; };
      for (let i = 0; i < nodes.length; i++) for (let j = 0; j < nodes.length; j++) expect(up(i).has(j)).toBe(below(nodes[i], nodes[j]));
    }
  });

  it('is the lattice of Williams & Beer (2010, Figure 2): levels of 1, 2, 1 nodes for two sources and 1, 3, 3, 4, 3, 3, 1 for three', () => {
    const sizes = (n: number) => { const { level } = hasse(n); return Array.from({ length: Math.max(...level) + 1 }, (_, l) => level.filter((v) => v === l).length); };
    expect(sizes(2)).toEqual([1, 2, 1]);
    expect(sizes(3)).toEqual([1, 3, 3, 4, 3, 3, 1]);
    // Two sources: {1}{2} under {1} and {2}, both under {12}: four edges. Three sources: 3 + 6 + 6 + 6 + 6 + 3 = 30
    // (each node of a level of three joins two of the next; {12}{13}{23} joins all three above it)
    expect(hasse(2).edges).toHaveLength(4);
    expect(hasse(3).edges).toHaveLength(30);
    const h = hasse(3), named = h.nodes.map(nodeName), at = (l: number) => named.filter((_, i) => h.level[i] === l).sort();
    expect(at(0)).toEqual(['{1}{2}{3}']);
    expect(at(1)).toEqual(['{1}{2}', '{1}{3}', '{2}{3}']);
    expect(at(2)).toEqual(['{1}{23}', '{2}{13}', '{3}{12}']);
    expect(at(3)).toEqual(['{12}{13}{23}', '{1}', '{2}', '{3}']);
    expect(at(4)).toEqual(['{12}{13}', '{12}{23}', '{13}{23}']);
    expect(at(5)).toEqual(['{12}', '{13}', '{23}']);
    expect(at(6)).toEqual(['{123}']);
    const edge = (a: string, b: string) => h.edges.some(([i, j]) => named[i] === a && named[j] === b);
    expect(edge('{1}{23}', '{1}')).toBe(true);
    expect(edge('{1}{23}', '{12}{13}{23}')).toBe(true);
    expect(edge('{1}', '{12}{13}')).toBe(true);
    expect(edge('{1}', '{12}{23}')).toBe(false);
    expect(edge('{1}{2}', '{1}')).toBe(false); // {1}{23} lies between
  });
});

describe('braking', () => {
  it('reads tau off the image: its size over its rate of growth is distance over speed', () => {
    expect(imageSize(2, 40)).toBeCloseTo(0.05, 12);
    expect(imageRate(2, 40, 20)).toBeCloseTo(0.025, 12);
    for (const w of [0.5, 2, 7]) expect(imageTau(w, 40, 20)).toBeCloseTo(2, 12);
  });
});

describe('paths seen from the circle', () => {
  it('start at minus the offset, one per offset', () => {
    const offsets = offsetGrid(3), r = objectCentred('wheels', offsets);
    expect(offsets).toEqual([-150, 0, 150]);
    r.paths.forEach((p, i) => { expect(p).toHaveLength(r.t.length); expect(Math.abs(p[0] + offsets[i])).toBeLessThan(2); });
  });

  it('are the agent\'s own path with the circle\'s place taken off, and end at the circle when it is caught', () => {
    const offsets = [-100, 40], r = objectCentred('wheels', offsets), c = multiAgent();
    offsets.forEach((o, i) => {
      const run = runMulti(c, o, 'wheels', {}, true, 5);
      expect(r.t).toEqual(run.t);
      expect(r.paths[i]).toEqual(run.x.map((x) => x - o));
      expect(r.perf[i]).toBe(run.perf);
      // Both of these are caught (a score over 0.97): the path ends within 5 of the circle, having started |offset| away
      expect(r.perf[i]).toBeGreaterThan(0.97);
      expect(Math.abs(r.paths[i][r.paths[i].length - 1])).toBeLessThan(5);
      expect(Math.abs(r.paths[i][0])).toBeGreaterThan(30);
    });
  });
});

describe('a perturbed glider', () => {
  it('with nothing around it becomes the next glider state, five cells on', () => {
    for (const form of ['W', 'R'] as const) expect(perturbedNext(form, 0)).toHaveLength(GLIDER_STATES[0].on.length);
  });

  it('is updated on its patch as the same cells are on a lattice: alone, and with each cell of its environment on', () => {
    // perturbedNext works on rows of bits; frameLattice and stepLattice on a torus of cells. The frame's origin is put
    // at (8, 8) of a 20 x 20 torus, far from the wrap.
    const viaLattice = (form: 'W' | 'R', p: number) => {
      const L = stepLattice(frameLattice(form, p, 20, 20, 8, 8)), out: string[] = [];
      L.cells.forEach((v, k) => { if (v) out.push(`${Math.floor(k / 20) - 8},${(k % 20) - 8}`); });
      return out.sort();
    };
    for (const form of ['W', 'R'] as const) {
      for (const p of [0, ...Array.from({ length: 24 }, (_, i) => 1 << i), 0b101000000100000, 0xffffff]) {
        expect(perturbedNext(form, p).map(([r, c]) => `${r},${c}`).sort(), `${form} ${p}`).toEqual(viaLattice(form, p));
      }
      // Alone it is a glider again (in its next state), and it is found as one
      const L = stepLattice(frameLattice(form, 0, 20, 20, 8, 8));
      expect(findGliders(L)).toHaveLength(1);
    }
  });
});

describe('following a glider', () => {
  it('finds the glider that continues it only within one cell of where it was', () => {
    const L = frameLattice('W', 0, 20, 20, 8, 8), [g] = findGliders(L);
    expect(g).toBeTruthy();
    // Looked for where it is, or one cell off in any direction: found, at its own place
    for (const [dr, dc] of [[0, 0], [1, 0], [0, -1], [1, 1], [-1, 1]]) {
      const t = trackGlider(L, { name: g.name, r: g.r + dr, c: g.c + dc });
      expect(t, `${dr},${dc}`).not.toBeNull();
      expect([t!.name, t!.r, t!.c]).toEqual([g.name, g.r, g.c]);
    }
    // Two cells off, with none nearer: lost (a glider moves at most one cell an update)
    for (const [dr, dc] of [[2, 0], [0, -2], [2, 2], [-2, 1]]) expect(trackGlider(L, { name: g.name, r: g.r + dr, c: g.c + dc }), `${dr},${dc}`).toBeNull();
    // After an update with nothing around it, it is found again in its next state, at most one cell on
    const L1 = stepLattice(L), next = trackGlider(L1, g)!;
    expect(next).not.toBeNull();
    expect(Math.max(Math.abs(next.r - g.r), Math.abs(next.c - g.c))).toBeLessThanOrEqual(1);
    expect(next.name).not.toBe(g.name);
    // Left alone, a glider takes the steps of its own cycle: from the canonical wedge the step the source calls BLACK
    // (to the rocket one row on), then from that rocket the step in place it calls GRAY (CLASS_FROM_CANONICAL)
    expect(g.name).toBe('W0R');
    expect([next.name, next.r - g.r, next.c - g.c, next.cls]).toEqual([CLASS_FROM_CANONICAL.BLACK.to, CLASS_FROM_CANONICAL.BLACK.dr, CLASS_FROM_CANONICAL.BLACK.dc, 'BLACK']);
    const after = trackGlider(stepLattice(L1), next)!;
    expect([after.r - next.r, after.c - next.c, after.cls]).toEqual([0, 0, 'GRAY']);
    // After four updates it is the same glider one cell on along the diagonal
    let L4 = L;
    for (let k = 0; k < 4; k++) L4 = stepLattice(L4);
    expect(findGliders(L4)).toEqual([{ name: g.name, r: g.r + 1, c: g.c + 1 }]);
  });
});
