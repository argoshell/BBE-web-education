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
