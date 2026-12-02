// Maps of two-neuron bias space (CTRNN explorable part 2), checked against Beer (1995, 2006) and against
// the numerics the explorable's text relies on.

import { describe, expect, it } from 'vitest';
import { activeBiasRange, centerCrossingBiases, circuitAt, classifyTwoNeuron, defaultBox, lineDiagram, mapRows, sampleCircuits } from '../src/sim/analysis/biasMap';

const spec = (w: number[]) => ({ weights: w, taus: [1, 1] });

describe('classifying two-neuron circuits', () => {
  it("Beer 1995 Fig. 7A (w11 = w22 = 6.5, w12 = w21 = 1): nine equilibria at the center-crossing point, four stable", () => {
    const w = [6.5, 1, 1, 6.5], [c1, c2] = centerCrossingBiases(w);
    const k = classifyTwoNeuron(circuitAt(spec(w), c1, c2));
    expect(k.equilibria).toBe(9);
    expect(k.stable).toBe(4);
    expect(k.rhythm).toBe(false);
  });

  it('Beer 1995 Fig. 7B (w11 = w22 = 5.5, w12 = -1, w21 = 1): a limit cycle around one unstable equilibrium at the center', () => {
    const w = [5.5, -1, 1, 5.5], [c1, c2] = centerCrossingBiases(w);
    const k = classifyTwoNeuron(circuitAt(spec(w), c1, c2));
    expect(k.equilibria).toBe(1);
    expect(k.rhythm).toBe(true);
  });

  it('generic circuits have an odd number of equilibria (1, 3, 5, 7 or 9)', () => {
    const w = [6.5, 1, 1, 6.5], box = defaultBox(w);
    const codes = mapRows({ ...spec(w), box }, 24, 0, 24);
    for (const c of codes) expect([1, 3, 5, 7, 9]).toContain(c >> 1);
  });

  it('in the corners outside both active ranges, both neurons are saturated: one stable equilibrium near a corner of output space', () => {
    const w = [7, -5, 5, 7];
    const r1 = activeBiasRange(w[0], w[2]), r2 = activeBiasRange(w[3], w[1]);
    const k = classifyTwoNeuron(circuitAt(spec(w), r1[0] - 1, r2[1] + 1));
    expect(k.equilibria).toBe(1);
    expect(k.stable).toBe(1);
  });
});

describe('the two ways a rhythm begins (weights 7, -5, 5, 7)', () => {
  const w = [7, -5, 5, 7];
  it('across the center horizontally, the rhythm starts at folds (saddle-node on a loop): full size, very long period near the edge', () => {
    const d = lineDiagram(spec(w), [-12, -1], [0, -1], 60);
    const theta = (s: number) => -12 + 12 * s;
    const folds = d.folds.map(theta);
    expect(folds).toHaveLength(4);
    [-8.401, -7.745, -4.255, -3.599].forEach((v, k) => expect(Math.abs(folds[k] - v)).toBeLessThan(0.01));
    expect(d.hopfs).toHaveLength(0);
    const first = d.rhythm[0];
    expect(first.hi - first.lo).toBeGreaterThan(0.8);
    expect(first.period).toBeGreaterThan(d.rhythm[Math.floor(d.rhythm.length / 2)].period * 1.3);
  });

  it("along the opening's drive line, the rhythm starts at a Hopf bifurcation: small at first", () => {
    // Biases (-8.5 + I, -3.5 + I) for drive I in [0, 3]
    const d = lineDiagram(spec(w), [-8.5, -3.5], [-5.5, -0.5], 300);
    expect(d.hopfs.length).toBeGreaterThan(0);
    const I = d.hopfs[0] * 3;
    expect(I).toBeGreaterThan(0.9);
    expect(I).toBeLessThan(1.05);
    const first = d.rhythm[0];
    expect(first.hi - first.lo).toBeLessThan(0.3);
  });
});

describe('random circuits', () => {
  it('are mostly simple; centering the biases makes rhythms far more common', () => {
    const uni = sampleCircuits(400, 'uniform', 16, 1), cen = sampleCircuits(400, 'centered', 16, 1);
    expect((uni['1'] ?? 0) / 400).toBeGreaterThan(0.8);
    expect((cen['1lc'] ?? 0)).toBeGreaterThan((uni['1lc'] ?? 0) * 3);
  });
});
