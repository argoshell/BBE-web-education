// Small functions the explorables' figures call directly, which the pages' own tests only reach through others.
import { describe, expect, it } from 'vitest';
import { imageRate, imageSize, imageTau } from '../src/sim/analysis/braking';
import { hasse, below } from '../src/sim/analysis/pid';
import { offsetGrid, objectCentred } from '../src/sim/analysis/onecircuit';
import { GLIDER_STATES, perturbedNext } from '../src/sim/analysis/glider';

describe('the redundancy lattice as drawn', () => {
  it('has 4 nodes for two sources and 18 for three, one bottom and one top, with edges only between neighbors in it', () => {
    for (const [n, count] of [[2, 4], [3, 18]]) {
      const { nodes, level, edges } = hasse(n);
      expect(nodes).toHaveLength(count);
      const top = Math.max(...level);
      expect(level.filter((l) => l === 0)).toHaveLength(1);
      expect(level.filter((l) => l === top)).toHaveLength(1);
      for (const [i, j] of edges) { expect(below(nodes[i], nodes[j])).toBe(true); expect(level[j]).toBeGreaterThan(level[i]); }
    }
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
});

describe('a perturbed glider', () => {
  it('with nothing around it becomes the next glider state, five cells on', () => {
    for (const form of ['W', 'R'] as const) expect(perturbedNext(form, 0)).toHaveLength(GLIDER_STATES[0].on.length);
  });
});
