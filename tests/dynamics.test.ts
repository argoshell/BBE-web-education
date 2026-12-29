import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { equilibriumBranches, equilibriumPoints, findLimitCycle, flowWithMonodromy, followEquilibriumBranch, Integrator, type ParamFamily } from '../src/sim/analysis/dynamics';
import { simpleOscillator } from '../src/sim/agents/oscillator';
import { cycleStats } from '../src/sim/analysis/oscillation';
import { runOutputs } from '../src/sim/agents/oscillator';

describe('dynamics', () => {
  it('classifies the SimpleCTRNNMain oscillator: unstable spiral surrounded by a stable limit cycle', () => {
    const eps = equilibriumPoints(simpleOscillator, [0, 0]);
    expect(eps.length).toBe(1);
    expect(eps[0].stability).toBe('unstable');
    expect(eps[0].type).toBe('spiral');
    const lc = findLimitCycle(simpleOscillator, [0, 0], [0.1, -0.2])!;
    expect(lc).not.toBeNull();
    expect(lc.stable).toBe(true);
    // The trivial multiplier is ~1; the other is inside the unit circle
    const mags = lc.multipliers.map((m) => Math.hypot(m.re, m.im)).sort((a, b) => b - a);
    expect(mags[0]).toBeCloseTo(1, 4);
    expect(mags[1]).toBeLessThan(1);
    // Period agrees with direct simulation (RK4, fine step)
    const { t, outputs } = runOutputs(simpleOscillator, { duration: 400, dt: 0.005, integrator: 'rk4', transient: 200, initRange: 0.5, seed: 1 });
    const sim = cycleStats(t, outputs[0], Math.round(200 / 0.005)).period;
    expect(lc.period).toBeCloseTo(sim, 2);
  });

  it('a self-exciting neuron has a fold-bounded bistable region in its input, with the folds where the closed form puts them', () => {
    // tau dy/dt = -y + 8 sigma(y - 4) + I. Equilibria: I = y - 8 o with o = sigma(y - 4); a fold is where dI/dy = 0,
    // that is 8 o (1 - o) = 1, o = (1 +- sqrt(1/2)) / 2. That gives I = -1.0656799507 at y = 5.7627471740 (the upper
    // fold) and I = +1.0656799507 at y = 2.2372528260: symmetric about I = 0. Dynamica finds the same two
    // (tests/fixtures/dynamica.json, selfExcitingBranches: -1.065679950707104 and 1.0656799507071042).
    const c = { size: 1, taus: [1], biases: [-4], gains: [1], weights: [8] };
    const fam: ParamFamily = { circuit: () => c, inputs: (l) => [l] };
    const branches = equilibriumBranches(fam, -3, 3);
    // The S-shaped curve is one connected branch: the equilibria found at the other seed inputs lie on it already
    expect(branches.length).toBe(1);
    expect(branches[0].bifurcations.map((b) => b.kind)).toEqual(['fold', 'fold']);
    const folds = [...branches[0].bifurcations].sort((p, q) => p.lambda - q.lambda);
    const oHi = (1 + Math.SQRT1_2) / 2, yHi = 4 + Math.log(oHi / (1 - oHi)), iHi = yHi - 8 * oHi;
    expect(iHi).toBeCloseTo(-1.0656799507, 10);
    // Bisection on det J along the branch ends 1e-12 of a branch step apart; near a fold lambda is quadratic in the
    // distance along the branch, so lambda is good to rounding and y to about 1e-12 (observed 5e-14)
    expect(Math.abs(folds[0].lambda - iHi)).toBeLessThan(1e-12);
    expect(Math.abs(folds[1].lambda + iHi)).toBeLessThan(1e-12);
    expect(Math.abs(folds[0].y[0] - yHi)).toBeLessThan(1e-11);
    expect(Math.abs(folds[1].y[0] - (8 - yHi))).toBeLessThan(1e-11);
    expect(folds[0].outputs[0]).toBeCloseTo(oHi, 11);
    // Between the folds: three equilibria, the middle one unstable; outside: one
    const at = (l: number) => {
      const pts = branches[0].points, out: string[] = [];
      for (let k = 1; k < pts.length; k++) if ((pts[k - 1].lambda - l) * (pts[k].lambda - l) < 0) out.push(pts[k].stability);
      return out;
    };
    expect(at(0.013)).toEqual(['stable', 'unstable', 'stable']);
    expect(at(1.05)).toEqual(['stable', 'unstable', 'stable']);
    expect(at(1.08)).toEqual(['stable']);
    expect(at(-1.08)).toEqual(['stable']);
  });

  it('detects the Hopf bifurcation of the oscillator as a bias varies', () => {
    const fam: ParamFamily = {
      circuit: (l) => ({ ...simpleOscillator, biases: [l, simpleOscillator.biases[1]] }),
      inputs: () => [0, 0],
    };
    const eq = equilibriumPoints(fam.circuit(-2.75), [0, 0])[0];
    const b = followEquilibriumBranch(fam, eq.y, -2.75, -8, 4, { step: 0.02 });
    const hopfs = b.bifurcations.filter((x) => x.kind === 'hopf');
    // Two Hopf points bound the oscillatory region around the default bias -2.75, and nothing else happens on the branch
    expect(b.bifurcations.map((x) => x.kind)).toEqual(['hopf', 'hopf']);
    expect(hopfs.length).toBe(2);
    expect(hopfs[0].lambda).toBeLessThan(-2.75);
    expect(hopfs[1].lambda).toBeGreaterThan(-2.75);
    // At a Hopf point the Jacobian [[4.5 s1 - 1, s2], [-s1, 4.5 s2 - 1]] (s = o (1 - o)) has trace 0 and positive determinant
    for (const h of hopfs) {
      const s1 = h.outputs[0] * (1 - h.outputs[0]), s2 = h.outputs[1] * (1 - h.outputs[1]);
      expect(Math.abs(4.5 * s1 - 1 + 4.5 * s2 - 1)).toBeLessThan(1e-10);
      expect((4.5 * s1 - 1) * (4.5 * s2 - 1) + s1 * s2).toBeGreaterThan(0.01);
    }
    // Past the Hopf points the equilibrium is stable and the oscillation is gone
    for (const h of hopfs) {
      const below = b.points.filter((p) => p.lambda < h.lambda - 0.05).at(-1), above = b.points.find((p) => p.lambda > h.lambda + 0.05);
      expect(below && above && below.stability !== above.stability).toBe(true);
    }
  });
});

describe('Integrator (RK4 for the state and the variational equations)', () => {
  const R = (z: number) => 1 + z + (z * z) / 2 + z ** 3 / 6 + z ** 4 / 24;

  it('reproduces the C++ CTRNN RK4 trajectory step for step', () => {
    // tests/fixtures/reference.json, ctrnnRK4: 2500 steps of 0.01 of Beer's CTRNN::RK4Step on the SimpleCTRNNMain
    // circuit. Observed agreement 7e-16; the bound is the 1e-9 used for every comparison with the C++.
    const f = JSON.parse(readFileSync(new URL('./fixtures/reference.json', import.meta.url), 'utf8')).ctrnnRK4 as { y1: number[]; y2: number[] };
    const integ = new Integrator(simpleOscillator, [0, 0]);
    const y = Float64Array.from([f.y1[0], f.y2[0]]);
    let worst = 0;
    for (let k = 1; k <= 2500; k++) {
      integ.run(y, null, 0.01, 0.01);
      worst = Math.max(worst, Math.abs(y[0] - f.y1[k]) / Math.max(1, Math.abs(f.y1[k])), Math.abs(y[1] - f.y2[k]) / Math.max(1, Math.abs(f.y2[k])));
    }
    expect(worst).toBeLessThan(1e-9);
    // One call over the whole time takes the same 2500 steps
    const z = Float64Array.from([f.y1[0], f.y2[0]]);
    integ.run(z, null, 25, 0.01);
    expect(Math.abs(z[0] - f.y1[2500])).toBeLessThan(1e-9);
    expect(Math.abs(z[1] - f.y2[2500])).toBeLessThan(1e-9);
  });

  it('is exact RK4 on a circuit without connections: each step multiplies y - I and M by 1 + z + z^2/2 + z^3/6 + z^4/24', () => {
    // dy_i/dt = (I_i - y_i) / tau_i and dM/dt = -M / tau_i (row i) are linear, so a classical RK4 step of dt multiplies
    // by R(-dt / tau_i) exactly; a wrong stage point or weight for any neuron or any entry of M gives another polynomial.
    const c = { size: 3, taus: [1, 2.5, 0.4], biases: [0.3, -1, 2], gains: [1, 2, 0.5], weights: new Array(9).fill(0) };
    const I = [1, -2, 0.5], y0 = [3, 0.25, -1];
    // T = 2 with steps of about 0.07: ceil(2 / 0.07) = 29 steps of 2/29
    const steps = 29, dt = 2 / steps;
    const { y, M } = flowWithMonodromy(c, I, Float64Array.from(y0), 2, 0.07);
    for (let i = 0; i < 3; i++) {
      const g = R(-dt / c.taus[i]) ** steps;
      expect(Math.abs(y[i] - (I[i] + (y0[i] - I[i]) * g))).toBeLessThan(1e-13);
      for (let k = 0; k < 3; k++) expect(Math.abs(M[i * 3 + k] - (i === k ? g : 0))).toBeLessThan(1e-13);
      // and so close to the exponential: for tau = 0.4, R(-0.1724)^29 and e^-5 differ by 3e-7
      expect(Math.abs(g - Math.exp(-2 / c.taus[i]))).toBeLessThan(1e-6);
    }
    // A general starting matrix is carried the same way, entry by entry
    const M2 = Float64Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9]), y2 = Float64Array.from(y0);
    new Integrator(c, I).run(y2, M2, 2, 0.07);
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) expect(Math.abs(M2[i * 3 + k] - (i * 3 + k + 1) * R(-dt / c.taus[i]) ** steps)).toBeLessThan(1e-12);
  });

  it('is fourth-order on the oscillator, for the state and for the monodromy matrix: half the step, a sixteenth of the error', () => {
    const y0 = Float64Array.from([0.3, -0.4]);
    const fine = flowWithMonodromy(simpleOscillator, [0, 0], y0, 6, 6 / 4096);
    const err = (h: number) => {
      const r = flowWithMonodromy(simpleOscillator, [0, 0], y0, 6, h);
      return [Math.hypot(r.y[0] - fine.y[0], r.y[1] - fine.y[1]), Math.hypot(...Array.from(r.M, (v, i) => v - fine.M[i]))];
    };
    const a = err(0.25), b = err(0.125);
    // Errors 3.7e-7 and 1.9e-8 for y (ratio 19.8), 4.6e-7 and 2.9e-8 for M (ratio 16.2); second order would give 4
    for (const k of [0, 1]) {
      expect(a[k]).toBeGreaterThan(1e-7);
      expect(a[k] / b[k]).toBeGreaterThan(12);
      expect(a[k] / b[k]).toBeLessThan(24);
    }
  });

  it('the monodromy matrix is the derivative of the flow with respect to the starting point', () => {
    const y0 = [0.3, -0.4], T = 6, h = 0.01, e = 1e-5;
    const { M } = flowWithMonodromy(simpleOscillator, [0, 0], Float64Array.from(y0), T, h);
    for (let k = 0; k < 2; k++) {
      const up = Float64Array.from(y0), dn = Float64Array.from(y0);
      up[k] += e; dn[k] -= e;
      const a = flowWithMonodromy(simpleOscillator, [0, 0], up, T, h).y, b = flowWithMonodromy(simpleOscillator, [0, 0], dn, T, h).y;
      for (let i = 0; i < 2; i++) expect(Math.abs(M[i * 2 + k] - (a[i] - b[i]) / (2 * e))).toBeLessThan(1e-7);
    }
  });
});
