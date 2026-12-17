// What the method can't do yet: saturation takes over random CTRNNs as they grow, and center-crossing circuits resist it
// (after Beer 2006; the sampling and criteria are the site's own) (src/sim/analysis/limits.ts).

import { describe, expect, it } from 'vitest';
import { sampleCircuit, scaling, traceCircuit } from '../src/sim/analysis/limits';
import { RandomState } from '../src/sim/core/random';

describe('random circuits of growing size', () => {
  it('almost never keep every neuron active beyond a few neurons, while center-crossing ones often do and oscillate more', () => {
    const sizes = [1, 2, 3, 5, 8];
    const r = scaling(sizes, 200, 'random', 1), c = scaling(sizes, 200, 'center', 1);
    for (let i = 1; i < sizes.length; i++) expect(r[i].allActive).toBeLessThanOrEqual(r[i - 1].allActive + 0.01);
    expect(r[0].allActive).toBeGreaterThan(0.1);
    expect(r[3].allActive).toBeLessThan(0.02);
    expect(r[4].allActive).toBeLessThan(0.01);
    for (let i = 0; i < sizes.length; i++) expect(c[i].allActive).toBeGreaterThan(r[i].allActive);
    expect(c[4].allActive).toBeGreaterThan(0.15);
    expect(c[4].oscillating).toBeGreaterThan(r[4].oscillating + 0.2);
    expect(c[4].oscillating).toBeGreaterThan(c[1].oscillating);
  }, 20000);

  it('traces the same circuit it summarizes', () => {
    for (const seed of [3, 4, 5]) {
      const tr = traceCircuit(6, 'center', seed), s = sampleCircuit(6, 'center', new RandomState(seed));
      expect(tr.active).toBe(s.active);
      expect(tr.oscillating).toBe(s.oscillating);
      expect(tr.outputs).toHaveLength(6);
    }
  });
});
