// The sandbox's analysis of an arbitrary model, checked three ways: against Randall Beer's Dynamica (the fixture the
// site's CTRNN analysis is checked against, here reached through circuits written out as equations), against the
// site's own CTRNN analysis, and against systems whose answers are known in closed form.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CTRNNParams } from '../src/sim/core/ctrnn';
import type { Complex } from '../src/sim/analysis/linalg';
import { circuitText } from '../src/sim/sandbox/circuit';
import { findLimitCycle, findPeriodicOrbit, followCycle, lyapunov, nontrivial } from '../src/sim/sandbox/cycles';
import { bifurcationList, equilibriumBranches, findEquilibria, followBranch, newton, type Branch } from '../src/sim/sandbox/equilibria';
import { compileModel } from '../src/sim/sandbox/model';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ref: any = JSON.parse(readFileSync(new URL('./fixtures/dynamica.json', import.meta.url), 'utf8'));
const circuitOf = (c: { taus: number[]; biases: number[]; gains: number[]; weights: number[] }): CTRNNParams => ({ size: c.taus.length, ...c });
const sortEv = (ev: Complex[]) => [...ev].sort((a, b) => a.re - b.re || a.im - b.im);
const abs = (c: Complex) => Math.hypot(c.re, c.im);

interface RefEP { point: number[]; stability: string; type: string; eigenvalues: [number, number][] }

function compareEquilibria(c: CTRNNParams, refEps: RefEP[]) {
  const m = compileModel(circuitText(c));
  const ours = findEquilibria(m, m.p0, { box: m.states.map(() => [-20, 20]) });
  expect(ours.length).toBe(refEps.length);
  for (const r of refEps) {
    const e = ours.find((q) => q.x.every((v, i) => Math.abs(v - r.point[i]) < 1e-8));
    expect(e, `equilibrium ${r.point}`).toBeTruthy();
    expect(e!.stability).toBe(r.stability.toLowerCase());
    expect(e!.type).toBe(r.type.toLowerCase());
    const ev = sortEv(e!.eigenvalues), rev = sortEv(r.eigenvalues.map(([re, im]) => ({ re, im })));
    ev.forEach((x, i) => { expect(x.re).toBeCloseTo(rev[i].re, 8); expect(x.im).toBeCloseTo(rev[i].im, 8); });
  }
}

function compareCycle(c: CTRNNParams, r: { cycleStart: number[]; limitCycle: { period: number; stability: string; multipliers: [number, number][] } }) {
  const m = compileModel(circuitText(c));
  const lc = findLimitCycle(m, m.p0, r.cycleStart, { settle: 20, maxPeriod: 200, h: 0.005 })!;
  expect(lc).toBeTruthy();
  expect(Math.abs(lc.period - r.limitCycle.period) / lc.period).toBeLessThan(1e-7);
  expect(lc.stable).toBe(r.limitCycle.stability === 'Stable');
  // The multipliers Dynamica reports are the two largest; relative agreement, since they span many orders
  const theirs = r.limitCycle.multipliers.map(([re, im]) => Math.hypot(re, im)).sort((a, b) => b - a);
  const ours = lc.multipliers.map(abs);
  theirs.forEach((t, i) => expect(Math.abs(ours[i] - t) / t).toBeLessThan(1e-3));
  expect(Math.abs(ours[0] - 1)).toBeLessThan(1e-5);
}

describe('sandbox analysis vs. Dynamica, through circuits written as equations', () => {
  it('oscillator (SimpleCTRNNMain): equilibrium and limit cycle', () => {
    const c = circuitOf(ref.oscillator.circuit);
    compareEquilibria(c, ref.oscillator.equilibria);
    compareCycle(c, ref.oscillator);
  });

  it('bistable circuit: two stable nodes and a saddle', () => {
    compareEquilibria(circuitOf(ref.bistable.circuit), ref.bistable.equilibria);
  });

  it("Beer's cpg.ns walker circuit: equilibrium and walking limit cycle", () => {
    const c = circuitOf(ref.cpg.circuit);
    compareEquilibria(c, ref.cpg.equilibria);
    compareCycle(c, ref.cpg);
  });

  it('oscillator over its first bias: the two Hopf points, and nothing else', () => {
    const m = compileModel(circuitText(circuitOf(ref.oscillator.circuit)));
    const k = m.indexOfParam('theta[1]');
    const branches = equilibriumBranches(m, m.p0, k, -8, 4, { box: [[-20, 20], [-20, 20]] });
    const ours = bifurcationList(branches, 12);
    const theirs = ref.oscillatorBranches.bifurcations as { type: string; point: number[]; parameters: number[] }[];
    expect(ours.map((b) => b.kind)).toEqual(['hopf', 'hopf']);
    for (const t of theirs) {
      const b = ours.find((q) => Math.abs(q.lambda - t.parameters[0]) < 1e-9);
      expect(b, `Hopf at ${t.parameters[0]}`).toBeTruthy();
      b!.x.forEach((v, i) => expect(v).toBeCloseTo(t.point[i], 8));
    }
  });

  it('self-exciting neuron over its input: the two folds', () => {
    const m = compileModel(circuitText({ size: 1, taus: [1], biases: [-4], gains: [1], weights: [8] }));
    const branches = equilibriumBranches(m, m.p0, m.indexOfParam('I[1]'), -3, 3, { box: [[-10, 15]] });
    const ours = bifurcationList(branches, 6);
    expect(ours.map((b) => b.kind)).toEqual(['fold', 'fold']);
    for (const t of ref.selfExcitingBranches.bifurcations as { point: number[]; parameters: number[] }[]) {
      const b = ours.find((q) => Math.abs(q.lambda - t.parameters[0]) < 1e-9);
      expect(b, `fold at ${t.parameters[0]}`).toBeTruthy();
      expect(b!.x[0]).toBeCloseTo(t.point[0], 6);
    }
    // One S-shaped branch: stable, unstable in the middle, stable
    expect(branches.length).toBe(1);
    const mid = branches[0].points.filter((q) => Math.abs(q.lambda) < 0.05).map((q) => q.stability);
    expect(new Set(mid)).toEqual(new Set(['stable', 'unstable']));
  });

  it('the oscillator’s rhythm across its first bias: born and ended at the Hopf points, with Dynamica’s periods', () => {
    const m = compileModel(circuitText(circuitOf(ref.oscillator.circuit))), k = m.indexOfParam('theta[1]');
    const start = findLimitCycle(m, m.p0, ref.oscillator.cycleStart, { settle: 20, maxPeriod: 200, h: 0.05 })!;
    const branch = followCycle(m, m.p0, k, start, -2.75, -8, 4, { steps: 240, h: 0.05 });
    const hopfs = (ref.oscillatorBranches.bifurcations as { parameters: number[] }[]).map((b) => b.parameters[0]).sort((a, b) => a - b);
    const pts = branch.points;
    expect(branch.ends).toEqual(['lost', 'lost']);
    expect(Math.abs(pts[0].lambda - hopfs[0])).toBeLessThan(0.01);
    expect(Math.abs(pts[pts.length - 1].lambda - hopfs[1])).toBeLessThan(0.01);
    expect(pts.every((q) => q.stable)).toBe(true);
    for (const r of ref.oscillatorCycles as { lambda: number; period: number }[]) {
      const i = pts.findIndex((q) => q.lambda >= r.lambda), a = pts[i - 1], b = pts[i];
      const T = a.period + ((r.lambda - a.lambda) / (b.lambda - a.lambda)) * (b.period - a.period);
      expect(Math.abs(T - r.period) / r.period).toBeLessThan(2e-3);
    }
    // The swing shrinks to nothing at each end
    const swing = (q: typeof pts[0]) => q.max[0] - q.min[0];
    expect(swing(pts[0])).toBeLessThan(0.15 * swing(pts[Math.floor(pts.length / 2)]));
    expect(swing(pts[pts.length - 1])).toBeLessThan(0.15 * swing(pts[Math.floor(pts.length / 2)]));
  });
});

describe('sandbox analysis: equilibria in closed form', () => {
  it('linear systems are classified by their eigenvalues', () => {
    const cases: [string, string, string, [number, number][]][] = [
      ["x' = -x\ny' = -2*y", 'stable', 'node', [[-2, 0], [-1, 0]]],
      ["x' = x\ny' = 3*y", 'unstable', 'node', [[1, 0], [3, 0]]],
      ["x' = x\ny' = -y", 'saddle', 'node', [[-1, 0], [1, 0]]],
      ["x' = -x - 2*y\ny' = 2*x - y", 'stable', 'spiral', [[-1, -2], [-1, 2]]],
      ["x' = 0.5*x - y\ny' = x + 0.5*y", 'unstable', 'spiral', [[0.5, -1], [0.5, 1]]],
      ["x' = y\ny' = -x", 'nonhyperbolic', 'spiral', [[0, -1], [0, 1]]],
    ];
    for (const [text, stability, type, ev] of cases) {
      const m = compileModel(text), eq = findEquilibria(m);
      expect(eq.length, text).toBe(1);
      expect(Math.hypot(eq[0].x[0], eq[0].x[1])).toBeLessThan(1e-12);
      expect([eq[0].stability, eq[0].type]).toEqual([stability, type]);
      sortEv(eq[0].eigenvalues).forEach((e, i) => { expect(e.re).toBeCloseTo(ev[i][0], 12); expect(e.im).toBeCloseTo(ev[i][1], 12); });
      expect(eq[0].unstable).toBe(ev.filter((e) => e[0] > 0).length);
    }
  });

  it('a three-state system with a saddle-spiral is "mixed"', () => {
    const eq = findEquilibria(compileModel("x' = -x - 2*y\ny' = 2*x - y\nz' = z"));
    expect([eq[0].stability, eq[0].type, eq[0].unstable]).toEqual(['saddle', 'mixed', 1]);
  });

  it('the Lorenz system: the origin and the two wings, with the eigenvalues of the characteristic polynomial', () => {
    const m = compileModel("x' = s*(y - x)\ny' = x*(r - z) - y\nz' = x*y - b*z\ns = 10\nr = 28\nb = 8/3");
    const eq = findEquilibria(m, m.p0, { box: [[-20, 20], [-30, 30], [0, 50]] });
    expect(eq.length).toBe(3);
    const c = Math.sqrt((8 / 3) * 27);
    expect(Array.from(eq[0].x)).toEqual([-c, -c, 27].map((v) => expect.closeTo(v, 10)));
    expect(Array.from(eq[1].x).map(Math.abs)).toEqual([0, 0, 0].map((v) => expect.closeTo(v, 10)));
    expect(Array.from(eq[2].x)).toEqual([c, c, 27].map((v) => expect.closeTo(v, 10)));
    // Origin: -b, and the roots of l^2 + (s + 1) l + s (1 - r)
    const disc = Math.sqrt(121 + 40 * 27), want = [(-11 - disc) / 2, -8 / 3, (-11 + disc) / 2];
    sortEv(eq[1].eigenvalues).forEach((e, i) => expect(e.re).toBeCloseTo(want[i], 9));
    expect(eq[1].stability).toBe('saddle');
    // Wings: each eigenvalue is a root of l^3 + (s + b + 1) l^2 + b (s + r) l + 2 s b (r - 1)
    for (const e of [eq[0], eq[2]]) {
      expect([e.stability, e.unstable]).toEqual(['saddle', 2]);
      for (const l of e.eigenvalues) {
        // Evaluate the cubic at the complex l
        const mul = (a: Complex, b2: Complex) => ({ re: a.re * b2.re - a.im * b2.im, im: a.re * b2.im + a.im * b2.re });
        const l2 = mul(l, l), l3 = mul(l2, l), a2 = 10 + 8 / 3 + 1, a1 = (8 / 3) * 38, a0 = 2 * 10 * (8 / 3) * 27;
        expect(Math.hypot(l3.re + a2 * l2.re + a1 * l.re + a0, l3.im + a2 * l2.im + a1 * l.im)).toBeLessThan(1e-8);
      }
    }
  });

  it('fixed points of a map are classified by the unit circle', () => {
    const m = compileModel('x(t+1) = r*x*(1 - x)\nr = 2.5');
    const at = (r: number) => findEquilibria(m, [r], { box: [[-2, 2]] });
    let eq = at(2.5);
    expect(eq.map((e) => e.x[0])).toEqual([expect.closeTo(0, 12), expect.closeTo(0.6, 12)]);
    expect(eq.map((e) => e.stability)).toEqual(['unstable', 'stable']);
    expect(eq[1].eigenvalues[0].re).toBeCloseTo(2 - 2.5, 12);
    eq = at(3.2);
    expect(eq.map((e) => e.stability)).toEqual(['unstable', 'unstable']);
    eq = at(0.5);
    expect(eq.map((e) => e.stability)).toEqual(['unstable', 'stable']);
    expect(eq[1].x[0]).toBeCloseTo(0, 12);
    expect(eq[0].x[0]).toBeCloseTo(-1, 12);
  });

  it('a state that never changes gives a line of equilibria, found without failing and marked nonhyperbolic', () => {
    const m = compileModel("x' = c - x\nc' = 0");
    const eq = findEquilibria(m, m.p0, { tries: 6, box: [[-3, 3], [-3, 3]] });
    // (a few of the line are kept, not one for every start)
    expect(eq.length).toBe(4);
    for (const e of eq) { expect(e.x[0]).toBeCloseTo(e.x[1], 8); expect(e.stability).toBe('nonhyperbolic'); }
  });

  it('Newton refuses where there is nothing to find, and says when an event would move the state on', () => {
    expect(newton(compileModel("x' = x^2 + 1"), [], [0.3])).toBeNull();
    expect(newton(compileModel("x' = 1/x"), [], [2])).toBeNull();
    const m = compileModel("x' = 1 - x\nwhen x > 0.5: x = 0");
    expect(findEquilibria(m)[0].jumps).toBe(true);
    expect(findEquilibria(compileModel("x' = 1 - x\nwhen x > 1.5: x = 0"))[0].jumps).toBe(false);
  });

  it('the auxiliary quantities are reported at each equilibrium', () => {
    const m = compileModel("x' = 2 - x\no = sigma(x)\nsq = x^2");
    const e = findEquilibria(m)[0];
    expect(Array.from(e.aux)).toEqual([expect.closeTo(1 / (1 + Math.exp(-2)), 12), expect.closeTo(4, 12)]);
  });
});

describe('sandbox analysis: bifurcations in closed form', () => {
  const kinds = (bs: Branch[], scale: number) => bifurcationList(bs, scale).map((b) => [b.kind, Math.round(b.lambda * 1e6) / 1e6, ...Array.from(b.x, (v) => Math.round(v * 1e4) / 1e4)]);

  it('saddle-node: x\' = r + x^2 folds at r = 0', () => {
    const m = compileModel("x' = r + x^2\nr = -1");
    const bs = equilibriumBranches(m, m.p0, 0, -2, 1, { box: [[-3, 3]] });
    expect(bs.length).toBe(1);
    expect(kinds(bs, 3)).toEqual([['fold', expect.closeTo(0, 6), expect.closeTo(0, 3)]]);
    // The two halves of the parabola, stable below and unstable above
    for (const q of bs[0].points) {
      if (q.lambda > -1e-3) continue;
      expect(Math.abs(q.x[0])).toBeCloseTo(Math.sqrt(-q.lambda), 8);
      expect(q.stability).toBe(q.x[0] < 0 ? 'stable' : 'unstable');
    }
    expect(Math.min(...bs[0].points.map((q) => q.lambda))).toBe(-2);
  });

  it('transcritical: x\' = r x - x^2 exchanges stability where the two lines cross', () => {
    const m = compileModel("x' = r*x - x^2\nr = 1");
    const bs = equilibriumBranches(m, m.p0, 0, -2, 2, { box: [[-3, 3]] });
    expect(bs.length).toBe(2);
    expect(kinds(bs, 4)).toEqual([['transcritical', expect.closeTo(0, 5), expect.closeTo(0, 3)]]);
    for (const b of bs) for (const q of b.points) {
      if (Math.abs(q.lambda) < 0.02) continue;
      const onZero = Math.abs(q.x[0]) < 1e-9;
      if (!onZero) expect(q.x[0]).toBeCloseTo(q.lambda, 8);
      expect(q.stability).toBe((onZero ? q.lambda < 0 : q.lambda > 0) ? 'stable' : 'unstable');
    }
  });

  it('pitchfork: x\' = r x - x^3 has one branch crossing and one turning at r = 0', () => {
    const m = compileModel("x' = r*x - x^3\nr = 1");
    const bs = equilibriumBranches(m, m.p0, 0, -1, 2, { box: [[-2, 2]] });
    expect(kinds(bs, 3)).toEqual([['pitchfork', expect.closeTo(0, 5), expect.closeTo(0, 2)]]);
    const side = bs.flatMap((b) => b.points).filter((q) => Math.abs(q.x[0]) > 0.05);
    expect(side.length).toBeGreaterThan(20);
    for (const q of side) { expect(Math.abs(q.x[0])).toBeCloseTo(Math.sqrt(q.lambda), 7); expect(q.stability).toBe('stable'); }
    expect(side.some((q) => q.x[0] > 0) && side.some((q) => q.x[0] < 0)).toBe(true);
  });

  it('Hopf: the normal form loses stability at mu = 0 with period 2 pi / omega', () => {
    const m = compileModel("x' = mu*x - w*y - x*(x^2 + y^2)\ny' = w*x + mu*y - y*(x^2 + y^2)\nmu = -0.5\nw = 2");
    const b = followBranch(m, m.p0, 0, Float64Array.of(0, 0), -0.5, -1, 1);
    expect(b.bifurcations.length).toBe(1);
    expect(b.bifurcations[0].kind).toBe('hopf');
    expect(b.bifurcations[0].lambda).toBeCloseTo(0, 9);
    expect(b.bifurcations[0].period).toBeCloseTo(Math.PI, 8);
    expect(b.points[0].lambda).toBe(-1);
    expect(b.points[b.points.length - 1].lambda).toBe(1);
  });

  it('the Lorenz system over r: pitchfork at 1, Hopf on the wings at s (s + b + 3) / (s - b - 1)', () => {
    const m = compileModel("x' = s*(y - x)\ny' = x*(r - z) - y\nz' = x*y - b*z\ns = 10\nr = 28\nb = 8/3");
    const bs = equilibriumBranches(m, m.p0, m.indexOfParam('r'), 0, 30, { box: [[-20, 20], [-30, 30], [-5, 50]] });
    const list = bifurcationList(bs, 30);
    const rH = (10 * (10 + 8 / 3 + 3)) / (10 - 8 / 3 - 1);
    expect(list.map((b) => b.kind)).toEqual(['pitchfork', 'hopf', 'hopf']);
    expect(list[0].lambda).toBeCloseTo(1, 5);
    expect(list[1].lambda).toBeCloseTo(rH, 8);
    expect(list[2].lambda).toBeCloseTo(rH, 8);
    expect(list[1].x[0]).toBeCloseTo(-list[2].x[0], 6);
    // At the Hopf point the frequency is sqrt(b (s + r))
    expect(list[1].period).toBeCloseTo((2 * Math.PI) / Math.sqrt((8 / 3) * (10 + rH)), 7);
  });

  it('the logistic map over r: exchange of stability at 1, period doubling at 3', () => {
    const m = compileModel('x(t+1) = r*x*(1 - x)\nr = 2');
    const bs = equilibriumBranches(m, m.p0, 0, 0.5, 3.8, { box: [[-1.5, 1.5]] });
    const list = bifurcationList(bs, 3.3);
    expect(list.map((b) => b.kind)).toEqual(['transcritical', 'flip']);
    expect(list[0].lambda).toBeCloseTo(1, 5);
    expect(list[1].lambda).toBeCloseTo(3, 9);
    expect(list[1].x[0]).toBeCloseTo(2 / 3, 8);
  });

  it('a map’s complex pair leaving the unit circle is a torus (Neimark-Sacker) point', () => {
    // The delayed logistic map: x(t+1) = r x (1 - y), y(t+1) = x; the fixed point 1 - 1/r loses stability at r = 2
    const m = compileModel('x(t+1) = r*x*(1 - y)\ny(t+1) = x\nr = 1.5');
    const b = followBranch(m, m.p0, 0, Float64Array.of(1 / 3, 1 / 3), 1.5, 1.2, 2.5);
    expect(b.bifurcations.map((q) => q.kind)).toEqual(['torus']);
    expect(b.bifurcations[0].lambda).toBeCloseTo(2, 9);
  });

  it('agrees with the site’s CTRNN continuation on a two-neuron circuit with four folds', () => {
    // Weights 7, -5, 5, 7 across theta1 at theta2 = -1: the folds of tests/biasMap.test.ts
    const m = compileModel(circuitText({ size: 2, taus: [1, 1], biases: [-6, -1], gains: [1, 1], weights: [7, -5, 5, 7] }));
    const bs = equilibriumBranches(m, m.p0, m.indexOfParam('theta[1]'), -12, 0, { box: [[-20, 20], [-20, 20]] });
    const list = bifurcationList(bs, 12);
    expect(list.map((b) => b.kind)).toEqual(['fold', 'fold', 'fold', 'fold']);
    [-8.401, -7.745, -4.255, -3.599].forEach((v, i) => expect(Math.abs(list[i].lambda - v)).toBeLessThan(1e-3));
  });
});

describe('sandbox analysis: rhythms in closed form', () => {
  it('Hopf normal form: radius sqrt(mu), period 2 pi / omega, multiplier exp(-4 pi mu / omega)', () => {
    const m = compileModel("x' = mu*x - w*y - x*(x^2 + y^2)\ny' = w*x + mu*y - y*(x^2 + y^2)\nmu = 0.3\nw = 2\nr = sqrt(x^2 + y^2)");
    const lc = findLimitCycle(m, m.p0, [0.1, 0], { settle: 60, h: 0.002 })!;
    expect(lc.period).toBeCloseTo(Math.PI, 9);
    expect(lc.stable).toBe(true);
    expect(abs(lc.multipliers[0])).toBeCloseTo(1, 8);
    expect(abs(lc.multipliers[1])).toBeCloseTo(Math.exp(-2 * 0.3 * Math.PI), 8);
    for (const q of lc.orbit) expect(Math.hypot(q[0], q[1])).toBeCloseTo(Math.sqrt(0.3), 9);
    expect(lc.max[0]).toBeCloseTo(Math.sqrt(0.3), 5);
    expect(lc.min[1]).toBeCloseTo(-Math.sqrt(0.3), 5);
    expect([lc.auxMin[0], lc.auxMax[0]]).toEqual([expect.closeTo(Math.sqrt(0.3), 9), expect.closeTo(Math.sqrt(0.3), 9)]);
    // The orbit closes on itself
    expect(Array.from(lc.orbit[lc.orbit.length - 1])).toEqual(Array.from(lc.orbit[0]).map((v) => expect.closeTo(v, 8)));
  });

  it('the same cycle is unstable when the cubic term pushes outward, and is found by running time backward', () => {
    const m = compileModel("x' = mu*x - y + x*(x^2 + y^2)\ny' = x + mu*y + y*(x^2 + y^2)\nmu = -0.2");
    expect(findLimitCycle(m, m.p0, [0.4, 0], { settle: 60 })).toBeNull();
    const lc = findLimitCycle(m, m.p0, [0.4, 0], { settle: 60, reverse: true, h: 0.002 })!;
    expect(lc.stable).toBe(false);
    expect(lc.period).toBeCloseTo(2 * Math.PI, 8);
    expect(abs(nontrivial(lc.multipliers)[0])).toBeCloseTo(Math.exp(0.4 * 2 * Math.PI), 6);
    expect(Math.hypot(lc.x[0], lc.x[1])).toBeCloseTo(Math.sqrt(0.2), 9);
  });

  it('van der Pol at mu = 1 has the period of the literature, 6.663287', () => {
    const m = compileModel("x' = y\ny' = mu*(1 - x^2)*y - x\nmu = 1");
    const lc = findLimitCycle(m, m.p0, [2, 0], { settle: 50, h: 0.002 })!;
    expect(lc.period).toBeCloseTo(6.6632869, 6);
    expect(lc.max[0]).toBeCloseTo(2.00862, 4);
    expect(lc.stable).toBe(true);
  });

  it('nothing is reported where the flow settles, escapes, or the model is a map', () => {
    expect(findLimitCycle(compileModel("x' = -x - y\ny' = x - y"), [], [1, 1])).toBeNull();
    expect(findLimitCycle(compileModel("x' = x\ny' = 1"), [], [1, 1])).toBeNull();
    expect(findLimitCycle(compileModel('x(t+1) = -x'), [], [1])).toBeNull();
    // A center: closed orbits, but none of them isolated. Shooting still closes, with both multipliers 1
    const c = findLimitCycle(compileModel("x' = y\ny' = -x"), [], [1, 0], { settle: 5, h: 0.002 });
    if (c) { expect(c.period).toBeCloseTo(2 * Math.PI, 7); expect([c.stable, c.neutral]).toEqual([false, true]); }
  });

  it('a cycle followed across a parameter keeps radius sqrt(mu) and is lost at the Hopf point', () => {
    const m = compileModel("x' = mu*x - y - x*(x^2 + y^2)\ny' = x + mu*y - y*(x^2 + y^2)\nmu = 0.5");
    const start = findLimitCycle(m, m.p0, [0.5, 0], { settle: 40, h: 0.005 })!;
    const b = followCycle(m, m.p0, 0, start, 0.5, -0.5, 1, { steps: 30, h: 0.005 });
    expect(b.ends).toEqual(['lost', 'range']);
    expect(b.points[b.points.length - 1].lambda).toBe(1);
    // The branch ends at the Hopf point itself (where a loop of almost no size closes as well as rounding can tell),
    // and nothing is reported past it, where every loop spirals in
    expect(b.points[0].lambda).toBeLessThan(0.06);
    expect(b.points[0].lambda).toBeGreaterThan(-1e-9);
    expect(b.points[0].max[0]).toBeLessThan(0.25);
    for (const q of b.points) {
      if (q.lambda < 1e-3) { expect(q.max[0]).toBeLessThan(1e-3); continue; }
      expect(q.max[0]).toBeCloseTo(Math.sqrt(q.lambda), 4);
      expect(q.period).toBeCloseTo(2 * Math.PI, 6);
      expect(q.leading).toBeCloseTo(Math.exp(-4 * Math.PI * q.lambda), 6);
      expect(q.stable).toBe(true);
    }
  });

  it('the logistic map: the period-2 orbit past r = 3, with multiplier 4 + 2r - r^2, then period 4', () => {
    const m = compileModel('x(t+1) = r*x*(1 - x)\nr = 3.2');
    const o2 = findPeriodicOrbit(m, [3.2], [0.3])!;
    expect(o2.period).toBe(2);
    const d = Math.sqrt((3.2 - 3) * (3.2 + 1)), want = [(3.2 + 1 - d) / 6.4, (3.2 + 1 + d) / 6.4];
    expect(o2.points.map((q) => q[0]).sort()).toEqual(want.map((v) => expect.closeTo(v, 12)));
    expect(o2.multipliers[0].re).toBeCloseTo(4 + 6.4 - 3.2 * 3.2, 10);
    expect(o2.stable).toBe(true);
    expect(findPeriodicOrbit(m, [3.5], [0.3])!.period).toBe(4);
    expect(findPeriodicOrbit(m, [2.5], [0.3])!.period).toBe(1);
    // In the chaotic range nothing of short period attracts
    expect(findPeriodicOrbit(m, [3.9], [0.3])).toBeNull();
    // The period-2 orbit stops attracting at r = 1 + sqrt(6)
    expect(findPeriodicOrbit(m, [1 + Math.sqrt(6) - 0.01], [0.3], { settle: 20000 })!.period).toBe(2);
    expect(findPeriodicOrbit(m, [1 + Math.sqrt(6) + 0.01], [0.3], { settle: 20000 })!.period).toBe(4);
  });
});

describe('sandbox analysis: Lyapunov exponents', () => {
  it('a linear flow has its eigenvalues’ real parts', () => {
    const m = compileModel("x' = -x - 2*y\ny' = 2*x - y\nz' = -0.25*z");
    // A finite run still carries the frame's first stretch, which fades as 1 / duration; the sum (the trace) is exact
    const l = lyapunov(m, m.p0, [1, 0, 1], { transient: 0, duration: 40, h: 0.01 });
    [-0.25, -1, -1].forEach((v, i) => expect(Math.abs(l.exponents[i] - v)).toBeLessThan(0.05));
    expect(l.exponents[0] + l.exponents[1] + l.exponents[2]).toBeCloseTo(-2.25, 7);
    const longer = lyapunov(m, m.p0, [1, 0, 1], { transient: 0, duration: 800, h: 0.01 });
    [-0.25, -1, -1].forEach((v, i) => expect(Math.abs(longer.exponents[i] - v)).toBeLessThan(0.003));
    // With one direction growing, the largest exponent is its rate (measured until the state leaves all bounds)
    const grow = lyapunov(compileModel("x' = -x\nz' = 0.5*z"), [], [1, 1e-3], { transient: 0, duration: 30, h: 0.01 });
    expect(Math.abs(grow.exponents[0] - 0.5)).toBeLessThan(0.05);
    expect(l.ok).toBe(true);
  });

  it('the logistic map at r = 4 has exponent ln 2, and a negative one on its period-2 orbit', () => {
    const m = compileModel('x(t+1) = r*x*(1 - x)\nr = 4');
    expect(lyapunov(m, [4], [0.3], { duration: 200000 }).exponents[0]).toBeCloseTo(Math.LN2, 2);
    // On the 2-cycle the exponent is half the logarithm of its multiplier
    expect(lyapunov(m, [3.2], [0.3], { duration: 4000 }).exponents[0]).toBeCloseTo(0.5 * Math.log(Math.abs(4 + 6.4 - 10.24)), 6);
  });

  it('the Henon map: exponents near 0.419 and -1.623, summing to ln 0.3 exactly', () => {
    const m = compileModel('x(t+1) = 1 - a*x^2 + y\ny(t+1) = b*x\na = 1.4\nb = 0.3');
    const l = lyapunov(m, m.p0, [0.1, 0.1], { duration: 100000 });
    expect(l.exponents[0]).toBeCloseTo(0.419, 2);
    expect(l.exponents[1]).toBeCloseTo(-1.623, 2);
    expect(l.exponents[0] + l.exponents[1]).toBeCloseTo(Math.log(0.3), 9);
    expect(l.dimension).toBeCloseTo(1.26, 1);
  });

  it('the Lorenz attractor: about 0.906, 0 and -14.57, summing to minus (s + 1 + b)', () => {
    const m = compileModel("x' = s*(y - x)\ny' = x*(r - z) - y\nz' = x*y - b*z\ns = 10\nr = 28\nb = 8/3");
    const l = lyapunov(m, m.p0, [1, 1, 20], { transient: 50, duration: 2000, h: 0.005 });
    expect(Math.abs(l.exponents[0] - 0.906)).toBeLessThan(0.03);
    expect(Math.abs(l.exponents[1])).toBeLessThan(0.01);
    expect(Math.abs(l.exponents[2] + 14.572)).toBeLessThan(0.03);
    // The divergence of the field is constant, so the sum is exact whatever the orbit does
    expect(l.exponents[0] + l.exponents[1] + l.exponents[2]).toBeCloseTo(-(10 + 1 + 8 / 3), 4);
    expect(Math.abs(l.dimension - 2.062)).toBeLessThan(0.01);
    expect(l.largest.length).toBeGreaterThan(100);
  });

  it('on a limit cycle the largest exponent is 0 and the next is the logarithm of the multiplier over the period', () => {
    const m = compileModel("x' = mu*x - y - x*(x^2 + y^2)\ny' = x + mu*y - y*(x^2 + y^2)\nmu = 0.3");
    const l = lyapunov(m, m.p0, [Math.sqrt(0.3), 0], { transient: 20, duration: 200, h: 0.005 });
    // The frame's first stretch is averaged away only as 1 / duration
    expect(Math.abs(l.exponents[0])).toBeLessThan(0.01);
    expect(Math.abs(l.exponents[1] + 0.6)).toBeLessThan(0.01);
    expect(l.exponents[0] + l.exponents[1]).toBeCloseTo(-0.6, 5);
  });

  it('says when the run escaped', () => {
    expect(lyapunov(compileModel("x' = x^2"), [], [1], { transient: 0, duration: 50 }).ok).toBe(false);
  });
});
