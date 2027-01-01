// The single self-connected neuron behind the CTRNN explorable, and the two-neuron oscillator's period.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { circuitPeriod, circuitTerms, drive, driveSlope, driveTerms, equilibria1D, equilibriumCurve, flipStep, foldInputs, leakyResponse, steppedOutputs, steppedStates, stepTerms } from '../src/sim/analysis/neuron1d';
import { CTRNN } from '../src/sim/core/ctrnn';
import { PlaneSlice } from '../src/sim/analysis/phasePlane';
import { sigmoid } from '../src/sim/core/ctrnn';
import { simpleOscillator } from '../src/sim/agents/oscillator';

// Dynamica's folds of the neuron with w = 8, theta = -4 over its input (tests/fixtures/dynamica.json)
const dynamicaFolds = (JSON.parse(readFileSync(new URL('./fixtures/dynamica.json', import.meta.url), 'utf8')).selfExcitingBranches.bifurcations as { type: string; point: number[]; parameters: number[] }[])
  .map((b) => ({ I: b.parameters[0], y: b.point[0] })).sort((a, b) => a.I - b.I);

describe('self-connected neuron', () => {
  it('the terms shown under the equation add up to the rate the simulation uses', () => {
    for (const p of [{ tau: 1, w: 0, theta: 0, I: 3 }, { tau: 2.5, w: 6, theta: -3, I: 0 }, { tau: 0.4, w: -5, theta: 1.5, I: 0.7 }]) for (const y of [-2, 0, 0.6, 4]) {
      const t = driveTerms(p, y), net = CTRNN.fromParams({ size: 1, taus: [p.tau], biases: [p.theta], gains: [1], weights: [p.w] }), dt = 1e-3;
      expect(t.total).toBe(drive(p, y));
      net.setNeuronState(0, y);
      expect(t.self).toBeCloseTo(p.w * net.outputs[0], 12);
      net.externalInputs[0] = p.I;
      net.eulerStep(dt);
      expect((net.states[0] - y) / dt).toBeCloseTo(t.rate, 9);
    }
  });

  it('no line of slope 1 is crossed three times unless w is more than 4', () => {
    // The last lines of the page's derivation: the curve's slope is w o (1 - o), at most w / 4
    for (const w of [2, 4, 6]) {
      let steepest = -Infinity;
      for (let y = -10; y <= 10; y += 0.01) steepest = Math.max(steepest, driveSlope({ tau: 1, w, theta: 0, I: 0 }, y) + 1);
      expect(steepest).toBeCloseTo(w / 4, 4);
    }
  });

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

  it('has its folds where Dynamica finds them: I = -1.0656799507 (at y = 5.7627) and +1.0656799507 (at y = 2.2373) for w = 8, theta = -4', () => {
    expect(dynamicaFolds.map((f) => f.I)).toEqual([-1.065679950707104, 1.0656799507071042]);
    const [lo, hi] = foldInputs({ w: 8, theta: -4 })!;
    expect(Math.abs(lo - dynamicaFolds[0].I)).toBeLessThan(1e-13);
    expect(Math.abs(hi - dynamicaFolds[1].I)).toBeLessThan(1e-13);
    // With another bias the folds move by the same amount the other way: I + theta is what the neuron sees
    const [lo2, hi2] = foldInputs({ w: 8, theta: -1.5 })!;
    expect(lo2).toBeCloseTo(lo - 2.5, 12);
    expect(hi2).toBeCloseTo(hi - 2.5, 12);
  });

  it('marks the curve of equilibria as unstable between the folds and stable outside them', () => {
    // The middle branch runs from the fold at y = 2.2373 to the one at y = 5.7627 (Dynamica's fold points)
    const p = { w: 8, theta: -4 }, yLo = dynamicaFolds[1].y, yHi = dynamicaFolds[0].y;
    expect(yLo).toBeCloseTo(2.2372528, 6);
    expect(yHi).toBeCloseTo(5.7627472, 6);
    const curve = equilibriumCurve(p, [-3, 11], 700);
    expect(curve.length).toBe(701);
    for (const q of curve) expect(q.stable, `y = ${q.y}`).toBe(q.y < yLo || q.y > yHi);
    expect(curve.filter((q) => !q.stable).length).toBe(177); // the points y = 2.24, 2.26, ..., 5.76
    // The same answer as the slope of the drive at that equilibrium, and as the equilibria found by scanning
    for (const q of curve.filter((_, k) => k % 50 === 7)) {
      expect(q.stable).toBe(driveSlope({ tau: 1, ...p, I: q.I }, q.y) < 0);
      const m = equilibria1D({ tau: 1, ...p, I: q.I }).find((e) => Math.abs(e.y - q.y) < 1e-8);
      expect(m, `equilibrium at y = ${q.y}`).toBeTruthy();
      expect(m!.stable).toBe(q.stable);
    }
    // Without self-excitation above 4 every equilibrium is stable
    expect(equilibriumCurve({ w: 3.9, theta: -2 }, [-3, 8], 200).every((q) => q.stable)).toBe(true);
    expect(equilibriumCurve({ w: -6, theta: 3 }, [-8, 3], 200).every((q) => q.stable)).toBe(true);
  });

  it('leaky response is y(t) = I + (y0 - I) e^(-t / tau): 63% of the way in one time constant, from any start', () => {
    expect(leakyResponse(2, 1, 0, 2)).toBeCloseTo(1 - Math.exp(-1), 12);
    expect(leakyResponse(2, 1, 0.4, 0)).toBe(0.4);
    expect(leakyResponse(2, 1, 0.4, 3)).toBeCloseTo(1 - 0.6 * Math.exp(-1.5), 12);
    expect(leakyResponse(0.5, -3, 2, 1)).toBeCloseTo(-3 + 5 * Math.exp(-2), 12);
    expect(leakyResponse(2, 1, 0.4, 200)).toBeCloseTo(1, 12);
    // It solves tau dy/dt = I - y
    const e = 1e-5, dydt = (leakyResponse(2, 1, 0.4, 3 + e) - leakyResponse(2, 1, 0.4, 3 - e)) / (2 * e);
    expect(dydt).toBeCloseTo((1 - leakyResponse(2, 1, 0.4, 3)) / 2, 9);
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

describe('the opening circuit (steady drive in, rhythm out)', () => {
  it('rests below a drive of 1 and oscillates from 1 to 2.5, faster with more drive', async () => {
    const { DRIVEN_OSCILLATOR: c } = await import('../src/ui/explore/ctrnn/circuits');
    const at = (I: number) => circuitPeriod({ ...c, biases: c.biases.map((b) => b + I) }, { T: 400, transient: 200 });
    for (const I of [0, 0.5, 0.9]) expect(at(I)).toBeNaN();
    const periods = [1, 1.5, 2, 2.5].map(at);
    for (const P of periods) expect(Number.isFinite(P)).toBe(true);
    for (let k = 1; k < periods.length; k++) expect(periods[k]).toBeLessThan(periods[k - 1] + 1e-6);
  });

  it('a steady input is equivalent to a bias shift', async () => {
    const { CTRNN } = await import('../src/sim/core/ctrnn');
    const { DRIVEN_OSCILLATOR: c } = await import('../src/ui/explore/ctrnn/circuits');
    const a = CTRNN.fromParams(c), b = CTRNN.fromParams({ ...c, biases: c.biases.map((x) => x + 2) });
    a.externalInputs[0] = a.externalInputs[1] = 2;
    // Same outputs when b's state is a's state minus the input
    for (let i = 0; i < 2; i++) { a.setNeuronState(i, 0.3 * i); b.setNeuronState(i, 0.3 * i - 2); }
    for (let k = 0; k < 2000; k++) { a.eulerStep(0.01); b.eulerStep(0.01); }
    for (let i = 0; i < 2; i++) expect(a.outputs[i]).toBeCloseTo(b.outputs[i], 9);
  });
});

describe('continuous vs discrete time for one neuron', () => {
  it('a discrete-time network is the CTRNN stepped with dt = tau', async () => {
    const { steppedOutputs } = await import('../src/sim/analysis/neuron1d');
    const { sigmoid } = await import('../src/sim/core/ctrnn');
    const p = { w: -8, theta: 4, I: 0.3 };
    const o = steppedOutputs(p, 1, 1.2, 20);
    let y = 1.2;
    for (let k = 1; k <= 20; k++) { y = p.w * sigmoid(y + p.theta) + p.I; expect(o[k]).toBeCloseTo(sigmoid(y + p.theta), 12); }
  });

  it('the flip step size is where the Euler map\'s slope 1 + h (w/4 - 1) reaches -1, and there is none from w = 4 up', () => {
    // A neuron with no self-connection flips at h = 2 (y <- y - 2y = -y); w = -4 halves that
    expect(flipStep(0)).toBe(2);
    expect(flipStep(-4)).toBe(1);
    expect(flipStep(-12)).toBe(0.5);
    for (const w of [-10, -3, 1, 3.9]) expect(1 + flipStep(w) * (w / 4 - 1)).toBeCloseTo(-1, 12);
    // From w = 4 the slope is at least 1 for every step size
    for (const w of [4, 4.5, 5, 8]) expect(flipStep(w)).toBe(Infinity);
  });

  it('a self-inhibiting neuron flips every step only above the flip step size', async () => {
    const { steppedOutputs, flipStep } = await import('../src/sim/analysis/neuron1d');
    for (const w of [-6, -8, -10]) {
      const h = flipStep(w), p = { w, theta: -w / 2, I: 0 };
      const settled = (o: number[]) => Math.abs(o[o.length - 1] - o[o.length - 2]) < 1e-6;
      expect(settled(steppedOutputs(p, 0.01, w / 2 + 1.5, 20000))).toBe(true);
      expect(settled(steppedOutputs(p, h * 0.9, w / 2 + 1.5, 4000))).toBe(true);
      expect(settled(steppedOutputs(p, h * 1.1, w / 2 + 1.5, 4000))).toBe(false);
    }
  });
});

describe('klinotaxis worm (explorable claims)', () => {
  it('both sensory pathways matter, and a step in concentration turns the worm by an amount that depends sinusoidally on the head-sweep phase', async () => {
    const { presetWorms, lesionScores, phaseCurves } = await import('../src/sim/agents/chemotaxis/explore');
    const w = presetWorms[0].worm;
    const s = lesionScores(w);
    expect(s.intact).toBeGreaterThan(0.95);
    expect(s.both).toBeLessThan(0.3);
    expect(s.cutOn).toBeLessThan(s.intact - 0.2);
    expect(s.cutOff).toBeLessThan(s.intact - 0.2);
    const c = phaseCurves(w, 0.05, 12);
    // Half a sweep later, the same step turns the worm the other way; steps down mostly turn it opposite to steps up
    for (let k = 0; k < 6; k++) expect(c.up[k + 6]).toBeCloseTo(-c.up[k], 6);
    const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
    const u = c.up.slice(0, 12), d = c.down.slice(0, 12), mu = mean(u), md = mean(d);
    const r = u.reduce((acc, x, k) => acc + (x - mu) * (d[k] - md), 0) / Math.sqrt(u.reduce((a, x) => a + (x - mu) ** 2, 0) * d.reduce((a, x) => a + (x - md) ** 2, 0));
    expect(r).toBeLessThan(-0.7);
    expect(Math.max(...c.up)).toBeGreaterThan(0.5);
  }, 120000);
});

describe('catch-or-avoid agent (explorable claims)', () => {
  it('needs slow interneurons, has a size boundary for circles, and commits partway down', async () => {
    const v = await import('../src/sim/agents/visual/explore');
    const c = v.categorizer;
    // "Neuronal inertia": faster interneurons ruin discrimination (Beer 2003)
    expect(v.inertiaPerformance(c, 0.5)).toBeLessThan(v.inertiaPerformance(c, 1) - 0.2);
    // Circles below about 25 wide are avoided, above about 32 caught
    const cc = v.catchCurve(c, 'circle', [20, 25, 32, 40]);
    expect(cc[0]).toBeLessThan(0.1); expect(cc[1]).toBeLessThan(0.1); expect(cc[2]).toBeGreaterThan(0.85); expect(cc[3]).toBeGreaterThan(0.85);
    // A circle switched to a line early is avoided; switched late it is still caught
    expect(Math.abs(v.switchTrial(c, 'circle', 20, 5))).toBeGreaterThan(v.CATCH_DISTANCE);
    expect(Math.abs(v.switchTrial(c, 'circle', 20, 80))).toBeLessThan(v.CATCH_DISTANCE);
    // The frozen-object field: an object straight overhead and close by gives no horizontal motion
    expect(Math.abs(v.steadyVelocity(c, 'circle', 0, 60).vx)).toBeLessThan(0.05);
  }, 120000);
});

describe('the equations and derivations of steps 4 to 7', () => {
  const osc = { size: 2, taus: [1, 1], biases: [-2.75, -1.75], gains: [1, 1], weights: [4.5, -1, 1, 4.5] };

  it('the terms of a circuit add up to the rates the simulation uses, with weights read from sender to receiver', () => {
    const c = { size: 2, taus: [0.5, 3], biases: [-2, 1], gains: [1, 1], weights: [6, -3, 2, 1.5] }, y = [0.7, -1.2], I = [0.4, -0.3], dt = 1e-3;
    const t = circuitTerms(c, y, I), net = CTRNN.fromParams(c);
    y.forEach((v, i) => { net.setNeuronState(i, v); net.externalInputs[i] = I[i]; });
    expect(t[1].from[0]).toBeCloseTo(-3 * net.outputs[0], 12);
    expect(t[0].from[1]).toBeCloseTo(2 * net.outputs[1], 12);
    net.eulerStep(dt);
    y.forEach((v, i) => expect((net.states[i] - v) / dt).toBeCloseTo(t[i].rate, 9));
  });

  it('memory: the branches end at o = 0.211 and 0.789, y = 1.683 and 4.317, I = +0.415 and -0.415', () => {
    const w = 6, theta = -3, folds = foldInputs({ w, theta })!;
    [[0.211, 1.683, 0.415], [0.789, 4.317, -0.415]].forEach(([o, y, I], k) => {
      const oo = (1 + (k ? 1 : -1) * Math.sqrt(1 - 4 / w)) / 2, yy = Math.log(oo / (1 - oo)) - theta;
      expect(oo).toBeCloseTo(o, 3); expect(yy).toBeCloseTo(y, 3); expect(yy - w * oo).toBeCloseTo(I, 3); expect(folds[1 - k]).toBeCloseTo(I, 3);
    });
  });

  it('plane: neuron 1 is still on o2 = (y1 - w11 o1) / w21', () => {
    const slice = new PlaneSlice({ circuit: osc, i: 0, j: 1, space: 'output', outputs: [0, 0], inputs: [0, 0], xRange: [0, 1], yRange: [0, 1] });
    let n = 0;
    for (const [a, b] of slice.nullclines(200).xNull) {
      if (a < 0.05 || a > 0.95) continue;
      expect(b).toBeCloseTo((Math.log(a / (1 - a)) + 2.75 - 4.5 * a) / 1, 2); n++;
    }
    expect(n).toBeGreaterThan(50);
  });

  it('rhythm: near the middle a push grows at 0.125 and turns at 0.25; the full rhythm has a period of about 29', () => {
    const y = osc.biases.map((b) => -b), e = 1e-5;
    const J = [0, 1].map((i) => [0, 1].map((j) => { const at = (s: number) => circuitTerms(osc, y.map((v, k) => v + (k === j ? s * e : 0)))[i].rate; return (at(1) - at(-1)) / (2 * e); }));
    expect(circuitTerms(osc, y).map((t) => Math.abs(t.rate))).toEqual([0, 0]);
    [[0.125, 0.25], [-0.25, 0.125]].forEach((r, i) => r.forEach((v, j) => expect(J[i][j]).toBeCloseTo(v, 6)));
    expect(Math.round(circuitPeriod(osc, { T: 400, transient: 150, y0: [0.3, -0.2] }))).toBe(29);
  });

  it('time step: a step is (1 - h) of the old state plus h of the input, and a small push is multiplied by 1 - h (1 - w/4)', () => {
    const p = { w: -8, theta: 4, I: 0 };
    for (const h of [0.05, 0.6, 1, 1.4]) {
      const y = steppedStates(p, h, -2.5, 12), o = steppedOutputs(p, h, -2.5, 12);
      for (let k = 0; k < 12; k++) { expect(stepTerms(p, h, y[k]).next).toBeCloseTo(y[k + 1], 10); expect(o[k]).toBe(sigmoid(y[k] + 4)); }
      expect((stepTerms(p, h, -4 + 1e-5).next + 4) / 1e-5).toBeCloseTo(1 - 3 * h, 5);
    }
    expect(stepTerms(p, 1, -2.5).keep === 0).toBe(true);
  });
});
