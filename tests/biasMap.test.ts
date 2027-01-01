// Maps of two-neuron bias space (CTRNN explorable part 2), checked against Beer (1995, 2006) and against
// the numerics the explorable's text relies on.

import { describe, expect, it } from 'vitest';
import { bifurcationCurves } from '../src/sim/analysis/bifurcation2';
import { activeBiasRange, centerCrossingBiases, centerEigenvalues, circuitAt, classCode, classifyTwoNeuron, defaultBox, lineDiagram, mapRows, sampleCircuits } from '../src/sim/analysis/biasMap';
import { equilibriumPoints } from '../src/sim/analysis/dynamics';
import { circuitPeriod } from '../src/sim/analysis/neuron1d';
import { cycleStats } from '../src/sim/analysis/oscillation';
import { equilibriumTests, foldPassage } from '../src/sim/analysis/twoNeuron';
import { sigmoid } from '../src/sim/core/ctrnn';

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

  it('a map cell holds the class of the circuit at the cell\'s center: columns along theta1, rows along theta2 from the bottom', () => {
    // A box that is not square and not centered, so that swapping the axes, a wrong cell size or a wrong origin shows.
    // Cell (row b, column k) of a 4 x 4 grid is the circuit at theta1 = -9 + 1.5 (k + 0.5), theta2 = -6 + 1 (b + 0.5).
    const w = [7, -5, 5, 7], box = { t1: [-9, -3] as [number, number], t2: [-6, -2] as [number, number] };
    const at = (k: number, b: number) => classCode(classifyTwoNeuron(circuitAt(spec(w), -9 + 1.5 * (k + 0.5), -6 + b + 0.5)));
    const all = mapRows({ ...spec(w), box }, 4, 0, 4);
    expect(all.length).toBe(16);
    const expected = Array.from({ length: 16 }, (_, i) => at(i % 4, Math.floor(i / 4)));
    expect(Array.from(all)).toEqual(expected);
    // The box crosses the rhythm's region and its surroundings: several classes, differently along the two axes
    expect(new Set(expected).size).toBeGreaterThanOrEqual(3);
    expect(expected).not.toEqual(Array.from({ length: 16 }, (_, i) => at(Math.floor(i / 4), i % 4)));
    // Rows can be computed in pieces (as the page's workers do)
    expect(Array.from(mapRows({ ...spec(w), box }, 4, 1, 3))).toEqual(expected.slice(4, 12));
    // Beer 1995 Fig. 7A: the middle cell of an odd grid over the default box is the center-crossing circuit, with nine
    // equilibria and no rhythm (code 18); the box's corners lie outside both active ranges, with one (code 2)
    const w7 = [6.5, 1, 1, 6.5], m = mapRows({ ...spec(w7), box: defaultBox(w7) }, 5, 0, 5);
    expect(m[12]).toBe(18);
    expect([m[0], m[4], m[20], m[24]]).toEqual([2, 2, 2, 2]);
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

describe('the period a circuit is given', () => {
  const W = [7, -5, 5, 7];
  /**
   * A fine-stepped run (Runge-Kutta, steps of 0.01) from beside the circuit's unstable equilibrium: the period it is on
   * between `transient` and T (NaN: at rest). Not Euler steps: beside a saddle even steps of 0.002 put the period 3% out.
   */
  const longRun = (c: ReturnType<typeof circuitAt>, T: number, transient: number) => {
    const e = equilibriumTests(c).find((q) => q.fate === 'unstable')!, w = c.weights, dt = 0.01;
    const f = (a: number, b: number): [number, number] => {
      const o1 = sigmoid(c.gains[0] * (a + c.biases[0])), o2 = sigmoid(c.gains[1] * (b + c.biases[1]));
      return [(w[0] * o1 + w[2] * o2 - a) / c.taus[0], (w[1] * o1 + w[3] * o2 - b) / c.taus[1]];
    };
    let y1 = e.y[0] + 0.05, y2 = e.y[1] - 0.05;
    const t: number[] = [], x: number[] = [];
    for (let s = 0, n = Math.round(T / dt); s <= n; s++) {
      if (s * dt >= transient) { t.push(s * dt); x.push(sigmoid(c.gains[0] * (y1 + c.biases[0]))); }
      const k1 = f(y1, y2), k2 = f(y1 + (dt / 2) * k1[0], y2 + (dt / 2) * k1[1]), k3 = f(y1 + (dt / 2) * k2[0], y2 + (dt / 2) * k2[1]), k4 = f(y1 + dt * k3[0], y2 + dt * k3[1]);
      y1 += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); y2 += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    }
    return cycleStats(t, x).period;
  };

  it('is the circuit’s own, not the step size’s: 9.56 for part 1’s circuit (as in the sandbox’s library), 15.4 at a drive of 1, within a thousandth of a fine-stepped run', () => {
    const cases: [number[], number[], number[]][] = [[W, [1, 1], [-6, -1]], [W, [1, 1], [-7.5, -2.5]], [W, [1, 0.2], [-6, -1]], [W, [1, 5], [-6, -1]], [[5.5, -1, 1, 5.5], [1, 1], [-3.25, -2.25]], [W, [1, 1], [-7.7, -1]]];
    const periods = cases.map(([w, taus, th]) => {
      const c = circuitAt({ weights: w, taus }, th[0], th[1]), shown = classifyTwoNeuron(c).period, fine = circuitPeriod(c, { T: 900, transient: 500, dt: 0.001, y0: [0.3, -0.2] });
      expect(Math.abs(shown - fine) / fine, `${w} ${taus} ${th}`).toBeLessThan(1e-3);
      return shown;
    });
    expect(periods[0]).toBeCloseTo(9.56, 2);
    expect(periods[1]).toBeCloseTo(15.4, 1);
    expect(periods[2]).toBeCloseTo(4.21, 2);
  });

  it('is read once the rhythm has reached its size: just past the Hopf point, where that takes many turns, 14.8 and not the 14.7 of a rhythm still growing', () => {
    // The drive line of step 2 at a drive of 0.975 (the Hopf point is at 0.973): the rhythm grows by half a percent a time unit
    const c = circuitAt({ weights: W, taus: [1, 1] }, -8.5 + 0.975, -3.5 + 0.975), k = classifyTwoNeuron(c);
    expect(k.period).toBeCloseTo(14.78, 2);
    expect(Math.abs(k.period - longRun(c, 4000, 3500)) / k.period).toBeLessThan(2e-4);
    expect(k.min).toBeCloseTo(0.266, 2); expect(k.max).toBeCloseTo(0.329, 2);
    // Timed between 150 and 300 time units, as this used to be, it has not finished growing
    expect(longRun(c, 300, 150)).toBeLessThan(14.72);
  });

  it('a spiral that is still growing is not yet a rhythm: one that later falls into a resting state is not counted, and one that lasts is', () => {
    // Two cells of part 1's map (their centers) with a resting state, a saddle and an unstable equilibrium that pushes spiral out from
    const grows = circuitAt({ weights: W, taus: [1, 1] }, -6.65625, -3.53125), lasts = circuitAt({ weights: W, taus: [1, 1] }, -6.84375, -3.34375);
    for (const c of [grows, lasts]) expect(equilibriumTests(c).map((q) => q.fate).sort()).toEqual(['saddle', 'stable', 'unstable']);
    // The first is still circling between 150 and 300 time units, and at rest long before 3000
    expect(longRun(grows, 300, 150)).toBeGreaterThan(10);
    expect(longRun(grows, 3000, 2700)).toBeNaN();
    expect(classifyTwoNeuron(grows)).toMatchObject({ equilibria: 3, stable: 1, rhythm: false });
    // The second is a rhythm beside a resting state: the same at 3000 as at 300
    const k = classifyTwoNeuron(lasts);
    expect(k).toMatchObject({ equilibria: 3, stable: 1, rhythm: true });
    expect(k.period).toBeCloseTo(12.86, 2);
    expect(Math.abs(k.period - longRun(lasts, 3000, 2700)) / k.period).toBeLessThan(2e-4);
  });

  it('a slow rhythm is timed too, up to a period of 400: the 42.8 and 81.6 the page quotes beside the fold of step 2', () => {
    // The period climbs as 5.48 / sqrt(distance past the fold) + 4 (tests/twoNeuron.test.ts)
    const fold = foldPassage(circuitAt({ weights: W, taus: [1, 1] }, -7.76, -1), 0, [6.2, 6.05])!.theta;
    expect(fold).toBeCloseTo(-7.7446, 4);
    const at = (d: number) => classifyTwoNeuron(circuitAt({ weights: W, taus: [1, 1] }, fold + d, -1));
    expect(at(0.02).period).toBeCloseTo(42.8, 1);
    expect(at(0.005).period).toBeCloseTo(81.6, 1);
    const far = at(0.0003);
    expect(far.period).toBeGreaterThan(300); expect(far.period).toBeLessThan(330);
    expect(far.min).toBeCloseTo(0.014, 3); expect(far.max).toBeCloseTo(0.910, 3);
  });
});

describe('random circuits', () => {
  it('are mostly simple; centering the biases makes rhythms far more common', () => {
    const uni = sampleCircuits(400, 'uniform', 16, 1), cen = sampleCircuits(400, 'centered', 16, 1);
    expect((uni['1'] ?? 0) / 400).toBeGreaterThan(0.8);
    // Rhythms: 1 in 400 with uniform biases, 35 in 400 with centered ones in this sample (15 to 35 with other seeds,
    // 0 or 1). Bounds on each, since "three times as many" says nothing when the first count is 0.
    expect(uni['1lc'] ?? 0).toBeLessThanOrEqual(4);
    expect(cen['1lc'] ?? 0).toBeGreaterThanOrEqual(20);
    expect(Object.values(uni).reduce((a, b) => a + b, 0)).toBe(400);
    expect(Object.values(cen).reduce((a, b) => a + b, 0)).toBe(400);
  });
});

describe('analysis behind the maps (Beer 1995, section 3)', () => {
  it('the center equilibrium\'s eigenvalues follow Beer\'s formula also with unequal self-weights, real or complex', () => {
    // At the center every sigma' = 1/4, so the Jacobian (tau = 1) is [[w11/4 - 1, w21/4], [w12/4, w22/4 - 1]].
    // w = [6, 1, 1, 2]: [[0.5, 0.25], [0.25, -0.5]], eigenvalues +-sqrt(0.25 + 0.0625) = +-0.5590
    const real = centerEigenvalues([6, 1, 1, 2]);
    expect(real.re[0]).toBeCloseTo(Math.sqrt(0.3125), 12);
    expect(real.re[1]).toBeCloseTo(-Math.sqrt(0.3125), 12);
    expect(real.im).toEqual([0, 0]);
    // w = [5, -4, 4, 3]: [[0.25, 1], [-1, -0.25]], trace 0, determinant 0.9375: eigenvalues +-i sqrt(0.9375)
    const cplx = centerEigenvalues([5, -4, 4, 3]);
    expect(cplx.re).toEqual([0, 0]);
    expect(cplx.im[0]).toBeCloseTo(Math.sqrt(0.9375), 12);
    expect(cplx.im[1]).toBeCloseTo(-Math.sqrt(0.9375), 12);
    // and they are the eigenvalues the general analysis finds at that equilibrium of the center-crossing circuit
    for (const w of [[6, 1, 1, 2], [5, -4, 4, 3], [3, 2, -1, 7.5]]) {
      const [t1, t2] = centerCrossingBiases(w);
      const c = circuitAt(spec(w), t1, t2);
      const center = equilibriumPoints(c, [0, 0]).find((e) => e.outputs.every((o) => Math.abs(o - 0.5) < 1e-9));
      expect(center, `center equilibrium of ${w}`).toBeTruthy();
      const ours = centerEigenvalues(w);
      const pairs = [0, 1].map((k) => [ours.re[k], ours.im[k]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const theirs = center!.eigenvalues.map((e) => [e.re, e.im]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      pairs.forEach((p, k) => { expect(p[0]).toBeCloseTo(theirs[k][0], 9); expect(p[1]).toBeCloseTo(theirs[k][1], 9); });
    }
  });

  it('the center equilibrium of an antisymmetric center-crossing circuit loses stability at self-weights 4 (Hopf), whatever the cross-weights', async () => {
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

  it('every rhythm along the center line is timed; one too slow to time (a turn of more than 400) is still a rhythm, and reports a range', () => {
    const w = [7, -5, 5, 7], box = defaultBox(w), cc = centerCrossingBiases(w);
    let rhythms = 0;
    for (let k = 0; k <= 400; k++) {
      const cl = classifyTwoNeuron(circuitAt(spec(w), box.t1[0] + (k / 400) * (box.t1[1] - box.t1[0]), cc[1]));
      if (cl.rhythm) { rhythms++; expect(Number.isFinite(cl.period), `${k}`).toBe(true); }
    }
    expect(rhythms).toBeGreaterThan(100);
    // A twenty-thousandth past the fold at theta1 = -7.7446 a turn takes about 800 time units
    const slow = classifyTwoNeuron(circuitAt(spec(w), -7.7446 + 5e-5, cc[1]));
    expect(slow.rhythm).toBe(true);
    expect(slow.period).toBeNaN();
    expect(slow.max - slow.min).toBeGreaterThan(0.5);
  });
});
