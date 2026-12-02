// The single self-connected neuron behind the CTRNN explorable, and the two-neuron oscillator's period.

import { describe, expect, it } from 'vitest';
import { circuitPeriod, drive, equilibria1D, equilibriumCurve, foldInputs, leakyResponse } from '../src/sim/analysis/neuron1d';
import { simpleOscillator } from '../src/sim/agents/oscillator';

describe('self-connected neuron', () => {
  it('without a self-connection rests at y = I', () => {
    const eq = equilibria1D({ tau: 1, w: 0, theta: 0, I: 1.7 });
    expect(eq).toHaveLength(1);
    expect(eq[0].y).toBeCloseTo(1.7, 9);
    expect(eq[0].stable).toBe(true);
  });

  it('is bistable for w = 6, theta = -3 (stable, unstable, stable)', () => {
    const p = { tau: 1, w: 6, theta: -3, I: 0 };
    const eq = equilibria1D(p);
    expect(eq.map((e) => e.stable)).toEqual([true, false, true]);
    for (const e of eq) expect(Math.abs(drive(p, e.y))).toBeLessThan(1e-9);
    expect(eq[1].y).toBeCloseTo(3, 9); // the center-crossing point
  });

  it('has a single equilibrium whenever w <= 4', () => {
    for (const w of [-8, -2, 0, 2, 4]) for (const theta of [-4, -2, 0, 2]) for (const I of [-3, 0, 3])
      expect(equilibria1D({ tau: 1, w, theta, I })).toHaveLength(1);
  });

  it('folds of the equilibrium curve bound the bistable range of inputs', () => {
    const p = { tau: 1, w: 6, theta: -3 };
    const [lo, hi] = foldInputs(p)!;
    expect(lo).toBeLessThan(0);
    expect(hi).toBeGreaterThan(0);
    expect(equilibria1D({ ...p, I: lo + 0.01 })).toHaveLength(3);
    expect(equilibria1D({ ...p, I: hi - 0.01 })).toHaveLength(3);
    expect(equilibria1D({ ...p, I: lo - 0.01 })).toHaveLength(1);
    expect(equilibria1D({ ...p, I: hi + 0.01 })).toHaveLength(1);
    // The curve's points are equilibria
    for (const q of equilibriumCurve(p, [-2, 8], 50)) expect(Math.abs(drive({ ...p, I: q.I }, q.y))).toBeLessThan(1e-12);
    expect(foldInputs({ w: 3.9, theta: 0 })).toBeNull();
  });

  it('leaky response reaches 63% of the way in one time constant', () => {
    expect(leakyResponse(2, 1, 0, 2)).toBeCloseTo(1 - Math.exp(-1), 12);
  });
});

describe('two-neuron oscillator', () => {
  it('oscillates, and doubling both time constants doubles the period', () => {
    const p = circuitPeriod(simpleOscillator);
    expect(p).toBeGreaterThan(1);
    const slow = circuitPeriod({ ...simpleOscillator, taus: [2, 2] }, { T: 300, transient: 100 });
    expect(slow / p).toBeCloseTo(2, 2);
  });

  it('settles without cross-connections', () => {
    expect(circuitPeriod({ ...simpleOscillator, weights: [4.5, 0, 0, 4.5] })).toBeNaN();
  });
});

describe('basins of two independent switches', () => {
  it('split the plane into quadrants at output 0.5', async () => {
    const { jobs } = await import('../src/sim/jobs');
    const attractors: [number, number][] = [[0.07, 0.07], [0.07, 0.93], [0.93, 0.07], [0.93, 0.93]];
    const res = 10;
    const labels = jobs['phase.basins']({ circuit: { size: 2, taus: [1, 1], biases: [-3, -3], gains: [1, 1], weights: [6, 0, 0, 6] }, attractors, res });
    for (let b = 0; b < res; b++) for (let k = 0; k < res; k++) {
      const hi1 = k >= res / 2, hi2 = b >= res / 2;
      expect(labels[b * res + k]).toBe((hi1 ? 2 : 0) + (hi2 ? 1 : 0));
    }
  });
});
