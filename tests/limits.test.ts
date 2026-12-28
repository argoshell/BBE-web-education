// What the method can't do yet: saturation takes over random CTRNNs as they grow, and center-crossing circuits resist it
// (after Beer 2006; the sampling and criteria are the site's own) (src/sim/analysis/limits.ts).

import { describe, expect, it } from 'vitest';
import { sampleCircuit, scaling, traceCircuit } from '../src/sim/analysis/limits';
import { RandomState } from '../src/sim/core/random';
import { equilibria1D, foldInputs, pushedNeuron, shortestPush } from '../src/sim/analysis/neuron1d';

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

describe('a neuron given a push', () => {
  const p = { tau: 1, w: 6, theta: -3, I: 0 };
  it('has an off and an on state that a push of 1 reduces to the on state', () => {
    expect(equilibria1D(p).map((e) => e.stable)).toEqual([true, false, true]);
    expect(foldInputs(p)![1]).toBeGreaterThan(0.4);
    expect(foldInputs(p)![1]).toBeLessThan(0.43);
    expect(equilibria1D({ ...p, I: 1 })).toHaveLength(1);
  });
  it('is on at the end only if the push outlasts the climb to the dividing point', () => {
    const last = (n: number) => { const r = pushedNeuron(p, 1, n); return r.y[r.y.length - 1]; };
    expect(last(2)).toBeLessThan(0.5);
    expect(last(3.6)).toBeLessThan(0.6);
    expect(last(3.7)).toBeGreaterThan(5.4);
    const s = shortestPush(p, 1);
    expect(s).toBeGreaterThan(3.6);
    expect(s).toBeLessThan(3.7);
    expect(shortestPush(p, 0.3)).toBe(Infinity);
  });
  it('heads for the on state during the push and for the off state after a short one', () => {
    const r = pushedNeuron(p, 1, 2), at = (t: number) => r.target[r.t.findIndex((x) => x >= t - 1e-9)];
    expect(at(3)).toBeGreaterThan(5);
    expect(at(6)).toBeLessThan(0.5);
  });
});
