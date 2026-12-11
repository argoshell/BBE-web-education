// Maps of two-neuron bias space (CTRNN explorable part 2), checked against Beer (1995, 2006) and against
// the numerics the explorable's text relies on.

import { describe, expect, it } from 'vitest';
import { bifurcationCurves } from '../src/sim/analysis/bifurcation2';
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

describe('analysis behind the maps (Beer 1995, section 3)', () => {
  it('the center equilibrium of an antisymmetric center-crossing circuit loses stability at self-weights 4 (Hopf), whatever the cross-weights', async () => {
    const { centerEigenvalues } = await import('../src/sim/analysis/biasMap');
    for (const c of [1, 3, 5]) {
      expect(centerEigenvalues([4, -c, c, 4]).re[0]).toBeCloseTo(0, 12);
      expect(centerEigenvalues([4, -c, c, 4]).im[0]).toBeCloseTo(c / 4, 12);
      const [a1, a2] = centerCrossingBiases([3.95, -c, c, 3.95]), [b1, b2] = centerCrossingBiases([4.05, -c, c, 4.05]);
      expect(classifyTwoNeuron(circuitAt(spec([3.95, -c, c, 3.95]), a1, a2)).rhythm).toBe(false);
      expect(classifyTwoNeuron(circuitAt(spec([4.05, -c, c, 4.05]), b1, b2)).rhythm).toBe(true);
    }
  });

  it('the rhythm at the center gives way to nine equilibria once each fold is wider than the cross-weight, d(w) = |c|', async () => {
    const { foldWidth } = await import('../src/sim/analysis/biasMap');
    for (const c of [3, 5, 7]) {
      let wd = 4; while (foldWidth(wd) < c) wd += 0.005;
      const at = (w: number) => { const ww = [w, -c, c, w], [t1, t2] = centerCrossingBiases(ww); return classifyTwoNeuron(circuitAt(spec(ww), t1, t2)); };
      expect(at(wd - 0.1).rhythm).toBe(true);
      expect(at(wd + 0.1).equilibria).toBe(9);
    }
    // Beer (1995): with |w12| = 1 the asymptotic boundary is at w22 = 6.28755
    let w1 = 4; while (foldWidth(w1) < 1) w1 += 0.0001;
    expect(w1).toBeCloseTo(6.2876, 3);
  });

  it('equilibria lie on both input-space curves', async () => {
    const { inputSpaceCurves } = await import('../src/sim/analysis/biasMap');
    const { PlaneSlice } = await import('../src/sim/analysis/phasePlane');
    const w = [6.5, 1, 1, 6.5], th = centerCrossingBiases(w) as [number, number];
    const curves = inputSpaceCurves(w, th, 4000);
    const fixed = new PlaneSlice({ circuit: circuitAt(spec(w), th[0], th[1]), i: 0, j: 1, space: 'output', outputs: [0, 0], inputs: [0, 0], xRange: [0, 1], yRange: [0, 1] }).fixedPoints(10);
    expect(fixed).toHaveLength(9);
    const dist = (pts: [number, number][], p: [number, number]) => Math.min(...pts.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1])));
    for (const f of fixed) {
      const J: [number, number] = [w[2] * f.y, w[1] * f.x];
      expect(dist(curves.n1, J)).toBeLessThan(0.02);
      expect(dist(curves.n2, J)).toBeLessThan(0.02);
    }
  });
});

describe('closed bifurcation curves', () => {
  it('traces the closed Hopf curve of w = [7, -5, 5, 7] once', () => {
    const w = [7, -5, 5, 7], box = defaultBox(w);
    const { curves, codim2 } = bifurcationCurves({ circuit: (a, b) => circuitAt(spec(w), a, b), inputs: () => [0, 0] }, { l1: box.t1, l2: box.t2 });
    const hopf = curves.filter((c) => c.kind === 'hopf');
    expect(hopf.length).toBe(1);
    // Around once: the polyline is about as long as the loop (15.6), not a multiple of it
    const p = hopf[0].points;
    let len = 0;
    for (let k = 1; k < p.length; k++) len += Math.hypot(p[k].l1 - p[k - 1].l1, p[k].l2 - p[k - 1].l2);
    expect(len).toBeGreaterThan(14);
    expect(len).toBeLessThan(18);
    // It changes between Hopf and neutral saddle eight times, each reported once
    expect(codim2.filter((q) => q.kind === 'bt').length).toBe(8);
    expect(codim2.filter((q) => q.kind === 'cusp').length).toBe(4);
  });

  it('a rhythm too slow to time still reports the range it swings through', () => {
    const w = [7, -5, 5, 7], box = defaultBox(w), cc = centerCrossingBiases(w);
    let slow = 0;
    for (let k = 0; k <= 4000; k++) {
      const cl = classifyTwoNeuron(circuitAt(spec(w), box.t1[0] + (k / 4000) * (box.t1[1] - box.t1[0]), cc[1]));
      if (cl.rhythm && !Number.isFinite(cl.period)) { slow++; expect(Number.isFinite(cl.min) && Number.isFinite(cl.max)).toBe(true); }
    }
    expect(slow).toBeGreaterThan(0);
  });
});
