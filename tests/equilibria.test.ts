import { describe, expect, it } from 'vitest';
import { charPoly, findEquilibria, hurwitzStable, sweepEquilibria } from '../src/sim/analysis/equilibria';
import { PlaneSlice } from '../src/sim/analysis/phasePlane';

const bistable = { size: 2, taus: [1, 1], biases: [-2.75, -1.75], gains: [1, 1], weights: [4.5, -1, 1, 4.5] };

describe('equilibria', () => {
  it('charPoly of a diagonal matrix', () => {
    // (x+1)(x+2)(x-3) = x^3 + 0x^2 - 7x - 6
    const A = Float64Array.from([-1, 0, 0, 0, -2, 0, 0, 0, 3]);
    const p = charPoly(A, 3);
    expect(p.map((v) => Math.round(v * 1e9) / 1e9 + 0)).toEqual([1, 0, -7, -6]);
    expect(hurwitzStable(p)).toBe(false);
    expect(hurwitzStable(charPoly(Float64Array.from([-1, 5, 0, -2]), 2))).toBe(true);
    // Focus with positive real part: x^2 - 0.2x + 1
    expect(hurwitzStable([1, -0.2, 1])).toBe(false);
    // Stable cubic (x+1)^3
    expect(hurwitzStable([1, 3, 3, 1])).toBe(true);
  });

  it('agrees with the 2-neuron phase-plane analysis', () => {
    const full = findEquilibria(bistable, [0, 0]);
    const plane = new PlaneSlice({ circuit: bistable, i: 0, j: 1, space: 'state', outputs: [0, 0], inputs: [0, 0], xRange: [-10, 10], yRange: [-10, 10] }).fixedPoints();
    expect(full.length).toBe(plane.length);
    for (const p of plane) {
      const m = full.find((e) => Math.abs(e.y[0] - p.x) < 1e-6 && Math.abs(e.y[1] - p.y) < 1e-6);
      expect(m).toBeTruthy();
      expect(m!.stable).toBe(p.stable);
    }
  });

  it('finds the hysteresis loop of a self-exciting neuron', () => {
    // tau dy/dt = -y + 8 sigma(y - 4) + I is bistable for I near 0
    const c = { size: 1, taus: [1], biases: [-4], gains: [1], weights: [8] };
    const pts = sweepEquilibria(c, (v) => [v], [-3, 3], 60);
    const at0 = pts.filter((p) => Math.abs(p.param) < 1e-9);
    expect(at0.length).toBe(3);
    expect(at0.filter((p) => p.eq.stable).length).toBe(2);
    expect(pts.filter((p) => Math.abs(p.param + 3) < 1e-9).length).toBe(1);
  });

  it('sweeps an input parameter: every point is an equilibrium of the circuit with that input', () => {
    const pts = sweepEquilibria(bistable, (v) => [v, 0], [-6, 6], 40);
    expect(pts.length).toBeGreaterThanOrEqual(41);
    expect(pts.every((p) => p.eq.outputs.every((o) => o > 0 && o < 1))).toBe(true);
    // 41 inputs from -6 to 6, each with at least one equilibrium, and each point at rest: y_i = I_i + sum_j w_ji o_j
    const params = [...new Set(pts.map((p) => p.param))];
    expect(params.length).toBe(41);
    expect(Math.min(...params)).toBe(-6);
    expect(Math.max(...params)).toBe(6);
    for (const { param, eq } of pts) {
      const o = eq.outputs, w = bistable.weights;
      expect(o[0]).toBeCloseTo(1 / (1 + Math.exp(-(eq.y[0] + bistable.biases[0]))), 12);
      expect(Math.abs(param + w[0] * o[0] + w[2] * o[1] - eq.y[0])).toBeLessThan(1e-8);
      expect(Math.abs(w[1] * o[0] + w[3] * o[1] - eq.y[1])).toBeLessThan(1e-8);
    }
  });
});

import { pca } from '../src/sim/analysis/pca';

describe('pca', () => {
  it('finds the main axis of elongated data', () => {
    const data = Array.from({ length: 200 }, (_, k) => {
      const t = Math.sin(k * 12.9898) * 10, u = Math.cos(k * 78.233);
      return [t + 0.1 * u, t - 0.1 * u, 0.5 * u];
    });
    const p = pca(data, 2);
    expect(Math.abs(Math.abs(p.components[0][0]) - Math.SQRT1_2)).toBeLessThan(1e-3);
    expect(p.explained[0]).toBeGreaterThan(0.95);
    const proj = p.project(data[3]);
    expect(proj.length).toBe(2);
  });
});

describe('pca of a cloud with known axes', () => {
  // Six points at +-3 q1, +-2 q2, +-1 q3 around a center, with q1, q2, q3 orthonormal: the covariance (over n - 1 = 5)
  // is (2/5) (9 q1 q1' + 4 q2 q2' + q3 q3'), so the components are q1, q2, q3 and the shares of variance 9/14, 4/14, 1/14.
  const q = [[2 / 3, 2 / 3, 1 / 3], [-2 / 3, 1 / 3, 2 / 3], [1 / 3, -2 / 3, 2 / 3]];
  const center = [10, -4, 0.5];
  const data = [3, 2, 1].flatMap((len, k) => [1, -1].map((s) => center.map((c, i) => c + s * len * q[k][i])));
  const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  it('finds each component, in order of variance, with its share', () => {
    const p = pca(data, 3);
    expect(Array.from(p.mean)).toEqual(center.map((c) => expect.closeTo(c, 12)));
    expect(p.components.length).toBe(3);
    p.components.forEach((v, k) => {
      expect(Math.hypot(v[0], v[1], v[2])).toBeCloseTo(1, 12);
      // The power iteration stops when a step changes the vector by under 1e-10
      expect(Math.abs(Math.abs(dot(v, q[k])) - 1)).toBeLessThan(1e-9);
    });
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) expect(Math.abs(dot(p.components[a], p.components[b]))).toBeLessThan(1e-8);
    expect(p.explained[0]).toBeCloseTo(9 / 14, 9);
    expect(p.explained[1]).toBeCloseTo(4 / 14, 9);
    expect(p.explained[2]).toBeCloseTo(1 / 14, 9);
    expect(p.explained.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
  });

  it('projects a point onto the components, measured from the mean', () => {
    const p = pca(data, 2);
    expect(p.components.length).toBe(2);
    expect(p.explained.length).toBe(2);
    // center + 5 q1 - 0.7 q2 + 4 q3 has coordinates (+-5, -+0.7) whatever the third; the mean itself projects to 0
    const x = center.map((c, i) => c + 5 * q[0][i] - 0.7 * q[1][i] + 4 * q[2][i]);
    const proj = p.project(x), s0 = Math.sign(dot(p.components[0], q[0])), s1 = Math.sign(dot(p.components[1], q[1]));
    expect(proj[0]).toBeCloseTo(5 * s0, 8);
    expect(proj[1]).toBeCloseTo(-0.7 * s1, 8);
    expect(p.project(center).map(Math.abs)).toEqual([expect.closeTo(0, 12), expect.closeTo(0, 12)]);
  });

  it('asks for no more components than there are dimensions', () => {
    const p = pca([[1, 2], [3, 6], [5, 10], [7, 14]], 5);
    expect(p.components.length).toBe(2);
    // All the variance lies along (1, 2) / sqrt(5)
    expect(p.explained[0]).toBeCloseTo(1, 12);
    expect(Math.abs(p.components[0][1] / p.components[0][0])).toBeCloseTo(2, 9);
    expect(p.explained[1]).toBeCloseTo(0, 9);
    // The shares are of the total, however small the total: the same cloud a hundred times smaller
    expect(pca([[0.01, 0.02], [0.03, 0.06], [0.05, 0.1], [0.07, 0.14]], 2).explained[0]).toBeCloseTo(1, 12);
    // No variance at all: nothing is explained
    expect(pca([[1, 2], [1, 2], [1, 2]], 2).explained).toEqual([0, 0]);
  });
});
