// The ultrastability model (Izquierdo, Aguilera & Beer 2013; src/sim/agents/ultrastable) where a review by fault injection
// found nothing checking it: the hand-written RK4 step, the bounds of the parameter ranges, the genome layout with the
// proxy's time constant fixed, the table of transitions, and the nullclines of a circuit with an unconstrained neuron.

import { describe, expect, it } from 'vitest';
import { CTRNN } from '../src/sim/core/ctrnn';
import { RandomState } from '../src/sim/core/random';
import {
  clampedCircuit, decodeUltrastable, defaultUltrastableEvo, drawSequence, mechanisticRanges, rangesFor, runTrial, seedCenterCrossing,
  simulateUltrastable, stage2Fitness, stateFrom, transitionTable, trialFitness, ultrastableGenomeSize, UltrastableNet, type UltrastableCircuit,
} from '../src/sim/agents/ultrastable';
import { equilibriaAt, inputPlane } from '../src/sim/agents/ultrastable/analysis';
import { outputNullclines } from '../src/sim/agents/ultrastable/explore';
import { paperFigure10, paperFigure4, presetCircuits } from '../src/sim/agents/ultrastable/presets';

const sigma = (x: number) => 1 / (1 + Math.exp(-x));

// ---------------------------------------------------------------- RK4

/**
 * The model's equations written out again (eq. 1 and the proxy's, from the header of model.ts), as one vector field
 * over (y_1 .. y_n, E) with the adapted variable a held fixed:
 *   tau_i y_i' = -y_i + sum_j w_ji sigma(g_j (y_j + theta_j)) + I_i,   tau_E E' = a - E,
 *   proxy on the inputs: I_i = pw_i E, g_i = 1;   on the gains: g_i = 1 + pw_i E, I_i = 0.
 */
function field(c: UltrastableCircuit, a: number, clamp = false) {
  const n = c.circuit.size, k = c.circuit;
  return (s: number[]): number[] => {
    const E = s[n], out = new Array<number>(n + 1);
    const o = Array.from({ length: n }, (_, j) => sigma((c.target === 'gain' ? k.gains[j] + c.proxyWeights[j] * E : k.gains[j]) * (s[j] + k.biases[j])));
    for (let i = 0; i < n; i++) {
      let sum = c.target === 'input' ? c.proxyWeights[i] * E : 0;
      for (let j = 0; j < n; j++) sum += k.weights[j * n + i] * o[j];
      out[i] = (sum - s[i]) / k.taus[i];
    }
    out[n] = clamp ? 0 : (a - E) / c.tauE;
    return out;
  };
}
/** The classical fourth-order Runge-Kutta step (Butcher tableau 0, 1/2, 1/2, 1; weights 1/6, 1/3, 1/3, 1/6). */
function rk4(f: (s: number[]) => number[], s: number[], h: number): number[] {
  const add = (x: number[], y: number[], m: number) => x.map((v, i) => v + m * y[i]);
  const k1 = f(s), k2 = f(add(s, k1, h / 2)), k3 = f(add(s, k2, h / 2)), k4 = f(add(s, k3, h));
  return s.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

describe('ultrastability: the RK4 step', () => {
  it('has fourth-order accuracy on a problem with a closed form: halving the step divides the error by about 16', () => {
    // Two neurons with no connections, driven by the proxy while unadapted (a = 1): from y = 0, E = 0,
    //   E(t) = 1 - e^(-t/tauE),   y_i(t) = gw_i (1 - e^(-t/tau_i)) - gw_i tauE / (tauE - tau_i) (e^(-t/tauE) - e^(-t/tau_i)).
    // Neuron 1 is the constrained one; with a bias of 6 its output stays above 0.99, so it is never within 0.49 of
    // environment 1's corner (output 0) and a stays 1 throughout.
    const taus = [2, 3], gw = [1.5, -2], tauE = 5, T = 4;
    const c: UltrastableCircuit = { circuit: { size: 2, taus, biases: [6, 0], gains: [1, 1], weights: [0, 0, 0, 0] }, constrained: 1, target: 'input', proxyWeights: gw, tauE };
    const exactE = 1 - Math.exp(-T / tauE);
    const exactY = taus.map((tau, i) => gw[i] * (1 - Math.exp(-T / tau)) - ((gw[i] * tauE) / (tauE - tau)) * (Math.exp(-T / tauE) - Math.exp(-T / tau)));
    const errorAt = (h: number) => {
      const net = new UltrastableNet(c);
      net.reset(0);
      for (let k = 0; k < Math.round(T / h); k++) { net.stepRK4(h); expect(net.a).toBe(1); }
      expect(net.time).toBeCloseTo(T, 9);
      return [Math.abs(net.y[0] - exactY[0]), Math.abs(net.y[1] - exactY[1]), Math.abs(net.E - exactE)];
    };
    const e1 = errorAt(0.8), e2 = errorAt(0.4), e3 = errorAt(0.2);
    for (let q = 0; q < 3; q++) {
      // Each of the three variables on its own (a wrong stage for one neuron lowers that neuron's order)
      expect(e1[q] / e2[q], `variable ${q}, 0.8 against 0.4`).toBeGreaterThan(13);
      expect(e1[q] / e2[q]).toBeLessThan(20);
      expect(e2[q] / e3[q], `variable ${q}, 0.4 against 0.2`).toBeGreaterThan(13);
      expect(e2[q] / e3[q]).toBeLessThan(20);
      expect(e3[q]).toBeLessThan(5e-7);
    }
    // Forward Euler at the same step is far off (first order): the comparison above is not passed by any integrator
    const euler = new UltrastableNet(c);
    euler.reset(0);
    for (let k = 0; k < 20; k++) euler.step(0.2);
    expect(Math.abs(euler.y[0] - exactY[0])).toBeGreaterThan(1e-3);
  });

  it('is the classical Runge-Kutta step of eq. 1 and the proxy’s equation, for coupled neurons, with the proxy on the inputs or on the gains', () => {
    for (const c of [paperFigure4, paperFigure10, presetCircuits.threeNeuron]) {
      const n = c.circuit.size, net = new UltrastableNet(c);
      net.reset(2);
      // Away from rest, so every term is in play
      net.setStates(Array.from({ length: n }, (_, i) => 1.5 - 1.1 * i), 0.3);
      net.setEnvironment(2);
      let s = [...net.y, net.E], moved = 0;
      for (let k = 0; k < 300; k++) {
        // a keeps the value it had at the start of the step
        s = rk4(field(c, net.a), s, 0.1);
        const before = net.y[0];
        net.stepRK4(0.1);
        moved += Math.abs(net.y[0] - before);
        for (let i = 0; i < n; i++) expect(Math.abs(net.y[i] - s[i]), `${c.target} step ${k} y${i + 1}`).toBeLessThan(1e-11);
        expect(Math.abs(net.E - s[n])).toBeLessThan(1e-12);
      }
      expect(moved).toBeGreaterThan(1);
    }
  });

  it('with the proxy held, is Beer’s CTRNN RK4 step (checked against the C++ in reference.test.ts) of the circuit at that proxy value', () => {
    for (const [c, E] of [[paperFigure4, 0.7], [paperFigure10, 0.4], [presetCircuits.threeNeuron, 1]] as const) {
      const n = c.circuit.size, net = new UltrastableNet(c), cl = clampedCircuit(c, E), ns = CTRNN.fromParams(cl.circuit);
      net.clamp = true;
      const y0 = Array.from({ length: n }, (_, i) => -2 + 1.7 * i);
      net.setStates(y0, E);
      for (let i = 0; i < n; i++) { ns.setNeuronState(i, y0[i]); ns.externalInputs[i] = cl.inputs[i]; }
      for (let k = 0; k < 400; k++) {
        net.stepRK4(0.1);
        ns.rk4Step(0.1);
        for (let i = 0; i < n; i++) expect(Math.abs(net.y[i] - ns.states[i]), `${c.target} step ${k} y${i + 1}`).toBeLessThan(1e-11);
      }
      expect(net.E).toBe(E);
    }
  });
});

// ---------------------------------------------------------------- ranges and genome

describe('ultrastability: parameter ranges and the genome', () => {
  it('decodes the two ends of every gene to the ends of the ranges: time constants [1, 10], weights and biases [-10, 10]', () => {
    for (const target of ['input', 'gain'] as const) {
      const r = rangesFor(target);
      expect(r.tau).toEqual([1, 10]);
      expect(r.tauE).toEqual([1, 10]);
      expect(r.weight).toEqual([-10, 10]);
      expect(r.selfWeight).toEqual([-10, 10]);
      expect(r.bias).toEqual([-10, 10]);
      const e = defaultUltrastableEvo(3, 2, target), n = ultrastableGenomeSize(e);
      const lo = decodeUltrastable(new Array(n).fill(-1), e), hi = decodeUltrastable(new Array(n).fill(1), e);
      const p = target === 'input' ? 10 : 0.5;
      expect(lo).toEqual({ circuit: { size: 3, taus: [1, 1, 1], biases: [-10, -10, -10], gains: [1, 1, 1], weights: new Array(9).fill(-10) }, constrained: 2, target, proxyWeights: [-p, -p, -p], tauE: 1 });
      expect(hi).toEqual({ circuit: { size: 3, taus: [10, 10, 10], biases: [10, 10, 10], gains: [1, 1, 1], weights: new Array(9).fill(10) }, constrained: 2, target, proxyWeights: [p, p, p], tauE: 10 });
    }
    // The mechanistic-fitness experiments: "w_ji, theta_j, and sw_i [-50, 50], and w_ii [4, 50]" (quoted in index.ts)
    const m = mechanisticRanges();
    expect([m.tau, m.weight, m.selfWeight, m.bias, m.proxy]).toEqual([[1, 10], [-50, 50], [4, 50], [-50, 50], [-50, 50]]);
  });

  it('puts each gene where the layout says, with the proxy’s time constant evolved or fixed', () => {
    for (const evolveTauE of [true, false]) {
      const e = { ...defaultUltrastableEvo(3, 2), evolveTauE, tauE: 6.5 }, n = ultrastableGenomeSize(e);
      expect(n).toBe(evolveTauE ? 19 : 18);
      // Gene k holds a value that names its position; the layout is taus[3], tauE (if evolved), biases[3], weights[9], proxy weights[3]
      const g = Array.from({ length: n }, (_, k) => -0.9 + 0.1 * k), c = decodeUltrastable(g, e);
      const at = (k: number, lo: number, hi: number) => lo + ((g[k] + 1) / 2) * (hi - lo);
      const shift = evolveTauE ? 1 : 0;
      for (let i = 0; i < 3; i++) expect(c.circuit.taus[i]).toBeCloseTo(at(i, 1, 10), 12);
      expect(c.tauE).toBeCloseTo(evolveTauE ? at(3, 1, 10) : 6.5, 12);
      for (let i = 0; i < 3; i++) expect(c.circuit.biases[i]).toBeCloseTo(at(3 + shift + i, -10, 10), 12);
      for (let q = 0; q < 9; q++) expect(c.circuit.weights[q]).toBeCloseTo(at(6 + shift + q, -10, 10), 12);
      for (let i = 0; i < 3; i++) expect(c.proxyWeights[i]).toBeCloseTo(at(15 + shift + i, -10, 10), 12);
    }
  });

  it('center-crossing seeding rewrites the bias genes and no others, also when the proxy’s time constant is not a gene', () => {
    for (const evolveTauE of [true, false]) {
      const e = { ...defaultUltrastableEvo(3, 2), evolveTauE, tauE: 6.5 }, n = ultrastableGenomeSize(e), rs = new RandomState(8);
      const g = Float64Array.from({ length: n }, () => rs.uniformRandom(-0.5, 0.5)), before = Array.from(g);
      const c = decodeUltrastable(seedCenterCrossing(g, e), e);
      // theta_i = -sum_j w_ji / 2 (Mathayomchan & Beer 2002), from the weights the genome decodes to
      const w = decodeUltrastable(before, e).circuit.weights;
      for (let i = 0; i < 3; i++) expect(c.circuit.biases[i]).toBeCloseTo(-(w[i] + w[3 + i] + w[6 + i]) / 2, 12);
      const first = evolveTauE ? 4 : 3;
      for (let k = 0; k < n; k++) if (k < first || k >= first + 3) expect(g[k], `gene ${k}`).toBe(before[k]);
      expect(c.circuit.taus).toEqual(decodeUltrastable(before, e).circuit.taus);
      expect(c.circuit.weights).toEqual(w);
    }
  });
});

// ---------------------------------------------------------------- trials

describe('ultrastability: trials', () => {
  it('eq. 2 per environment is the time-squared-weighted adapted share over the number of times it became unadapted, on a real trial', () => {
    // The sums recomputed from the adapted variable the trial reports at each step
    for (const c of [paperFigure4, paperFigure10]) {
      const seq = [0, 1, 2, 3, 0], a: number[][] = seq.map(() => []);
      const segs = runTrial(c, seq, { envDuration: 200, dt: 0.1, method: 'euler' }, (net, t, s) => { if (t > 0) a[s].push(net.a); });
      let partly = 0;
      segs.forEach((seg, s) => {
        expect(a[s].length).toBe(2000);
        let num = 0, den = 0;
        a[s].forEach((v, k) => { const t = (k + 1) * 0.1; den += t * t; if (v === 0) num += t * t; });
        expect(seg.adaptedShare).toBeCloseTo(num / den, 12);
        // Became unadapted: at the change of environment if it is unadapted then, and at every later 0 -> 1 of a.
        // a at the change is that of the last state of the environment before, tested against the new corner; for the
        // first environment, the state at rest (outputs 0.5-ish: unadapted unless the trial says otherwise).
        let count = 0;
        for (let k = 1; k < 2000; k++) if (a[s][k - 1] === 0 && a[s][k] === 1) count++;
        expect(seg.unadaptedCount).toBeGreaterThanOrEqual(count);
        expect(seg.unadaptedCount).toBeLessThanOrEqual(count + 2);
        expect(seg.score).toBeCloseTo(seg.adaptedShare / Math.max(1, seg.unadaptedCount), 14);
        expect(seg.adaptedAtEnd).toBe(a[s][1999] === 0);
        if (seg.adaptedShare > 0.01 && seg.adaptedShare < 0.9999) partly++;
      });
      expect(partly).toBeGreaterThan(0);
    }
  });

  it('weighs late unadaptedness more than early: unadapted for the first step of eight costs 1/204 of the share, for the last four 174/204', () => {
    // tau = tau_E = dt = 1, so every Euler step lands on its target: y <- w o + gw E, E <- a (as in the hand-computed
    // trial of ultrastable.test.ts). The weights are t^2 at t = 1 .. 8, which sum to 204.
    const opts = { envDuration: 8, dt: 1, method: 'euler' as const };
    const trace = (c: UltrastableCircuit, env: number) => { const a: number[] = []; const [seg] = runTrial(c, [env], opts, (net, t) => { if (t > 0) a.push(net.a); }); return { a, seg }; };
    // Early: the output starts at sigma(-10), far from environment 2's corner (output 1). After one step E = 1 drives
    // y to 15, the output to sigma(5) = 0.993, and the self-weight of 20 keeps it there: unadapted at t = 1 only.
    const early = trace({ circuit: { size: 1, taus: [1], biases: [-10], gains: [1], weights: [20] }, constrained: 1, target: 'input', proxyWeights: [15], tauE: 1 }, 1);
    expect(early.a).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
    expect(early.seg.adaptedShare).toBeCloseTo(203 / 204, 14);
    expect(early.seg.unadaptedCount).toBe(1);
    expect(early.seg.firstAdapted).toBe(2);
    expect(early.seg.readaptTime).toBe(2);
    // Late: no proxy weight; y <- 12 sigma(y - 3) creeps up from 0 (there is no low resting point) and leaves
    // environment 1's region (output under 0.49) after a few steps. The same map iterated here:
    let y = 0;
    const a: number[] = [];
    for (let t = 1; t <= 8; t++) { y = 12 * sigma(y - 3); a.push(sigma(y - 3) < 0.49 ? 0 : 1); }
    expect(a).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
    const late = trace({ circuit: { size: 1, taus: [1], biases: [-3], gains: [1], weights: [12] }, constrained: 1, target: 'input', proxyWeights: [0], tauE: 1 }, 0);
    expect(late.a).toEqual(a);
    expect(late.seg.adaptedShare).toBeCloseTo((1 + 4 + 9 + 16) / 204, 14);
    expect(late.seg.unadaptedCount).toBe(1);
    expect(late.seg.firstAdapted).toBe(0);
    expect(late.seg.readaptTime).toBeNaN();
    expect(late.seg.adaptedAtEnd).toBe(false);
  });

  it('a random sequence is a first environment drawn from all, then each next one drawn from the others, off one random stream', () => {
    for (const [C, transitions] of [[2, 12], [3, 30]] as const) {
      const seq = drawSequence(new RandomState(5), C, transitions), n = 1 << C;
      // The same draws made here: one integer in [0, n - 1], then a jump of 1 .. n - 1 per change
      const rs = new RandomState(5), want = [rs.uniformRandomInteger(0, n - 1)];
      for (let k = 0; k < transitions; k++) want.push((want[k] + rs.uniformRandomInteger(1, n - 1)) % n);
      expect(seq).toEqual(want);
      for (let k = 1; k < seq.length; k++) expect(seq[k]).not.toBe(seq[k - 1]);
    }
  });

  it('stage 2 is the mean, over sequences drawn one after another from the stream, of the trial fitness', () => {
    const rs = new RandomState(2);
    let total = 0;
    const fits: number[] = [];
    for (let r = 0; r < 3; r++) { const f = trialFitness(runTrial(paperFigure4, drawSequence(rs, 2, 6))); fits.push(f); total += f; }
    expect(stage2Fitness(paperFigure4, new RandomState(2), 3, 6)).toBeCloseTo(total / 3, 14);
    // The sequences differ, and so do their scores for this circuit (it cannot reach environment 4)
    expect(new Set(fits.map((f) => f.toFixed(6))).size).toBeGreaterThan(1);
  });

  it('the table of transitions has each ordered pair of different environments once, scored as that change is in a trial', () => {
    const table = transitionTable(paperFigure4, new RandomState(4), undefined, 1);
    expect(table.map((r) => [r.from, r.to])).toEqual([[0, 1], [0, 2], [0, 3], [1, 0], [1, 2], [1, 3], [2, 0], [2, 1], [2, 3], [3, 0], [3, 1], [3, 2]]);
    // With one repeat each entry is the first occurrence of that change in the sequences drawn from the same stream
    const rs = new RandomState(4), seq = drawSequence(rs, 2, 48), segs = runTrial(paperFigure4, seq);
    const first = new Map<number, number>();
    for (let k = 1; k < seq.length; k++) if (!first.has(seq[k - 1] * 4 + seq[k])) first.set(seq[k - 1] * 4 + seq[k], k);
    let checked = 0;
    for (const r of table) {
      const k = first.get(r.from * 4 + r.to);
      if (k === undefined) continue;
      checked++;
      expect(r.score, `${r.from} -> ${r.to}`).toBe(segs[k].score);
      expect(r.readaptTime).toBe(segs[k].adaptedAtEnd ? segs[k].readaptTime : Infinity);
    }
    expect(checked).toBeGreaterThanOrEqual(10);
    // This circuit's scores depend on where it comes from as well as where it goes (it has no attractor for environment 4)
    expect(new Set(table.map((r) => r.score.toFixed(3))).size).toBeGreaterThan(2);
  });

  it('the module’s summary: fitness is the sum of the scored environments over the number of changes', () => {
    for (const seq of [[0, 1, 2, 3, 0], [2, 1], [1]]) {
      const rec = simulateUltrastable(stateFrom(paperFigure4, seq)), segs = rec.segments!;
      const scored = seq.length === 1 ? segs : segs.slice(1);
      expect(rec.summary.changes).toBe(scored.length);
      expect(rec.summary.fitness * rec.summary.changes).toBeCloseTo(scored.reduce((s, r) => s + r.score, 0), 12);
      expect(rec.summary.adaptedEnvironments).toBe(scored.filter((r) => r.adaptedAtEnd).length);
    }
  });
});

// ---------------------------------------------------------------- figures

describe('ultrastability: what the figures draw', () => {
  /** tau_i dy_i/dt for neuron i of the whole circuit at these outputs, with the proxy at E (eq. 1 written out). */
  const rate = (c: UltrastableCircuit, E: number, o: number[], i: number) => {
    const n = c.circuit.size, g = c.target === 'gain' ? c.circuit.gains[i] + c.proxyWeights[i] * E : c.circuit.gains[i];
    const y = Math.log(o[i] / (1 - o[i])) / g - c.circuit.biases[i];
    let s = c.target === 'input' ? c.proxyWeights[i] * E : 0;
    for (let j = 0; j < n; j++) s += c.circuit.weights[j * n + i] * o[j];
    return s - y;
  };

  it('on a nullcline that neuron is at rest, with the unconstrained neurons held where the caller says; many of its points are inside the square', () => {
    const three = presetCircuits.threeNeuron;
    expect(three.circuit.size).toBe(3);
    const cases: [UltrastableCircuit, number, number[]][] = [
      [paperFigure4, 0, []], [paperFigure4, 1, []], [paperFigure10, 0.5, []], [three, 0, [0.9]], [three, 0.6, [0.25]], [three, 1, [0]],
    ];
    for (const [c, E, others] of cases) {
      const lines = outputNullclines(c, E, others);
      lines.forEach((line, i) => {
        let inside = 0;
        for (const [o1, o2] of line) {
          if (!(o1 > 0.001 && o1 < 0.999 && o2 > 0.001 && o2 < 0.999)) continue;
          inside++;
          expect(Math.abs(rate(c, E, [o1, o2, ...others], i)), `neuron ${i + 1} at E = ${E}`).toBeLessThan(1e-9);
        }
        expect(inside, `points of neuron ${i + 1}'s nullcline in the square, E = ${E}`).toBeGreaterThan(10);
      });
    }
    // The third neuron's output matters to the three-neuron circuit's nullclines
    const a = outputNullclines(three, 0, [0])[0], b = outputNullclines(three, 0, [1])[0];
    expect(Math.abs(a[80][1] - b[80][1])).toBeGreaterThan(0.05);
  });

  it('every equilibrium of the three-neuron circuit lies on both nullclines drawn for its own third output', () => {
    const three = presetCircuits.threeNeuron;
    let checked = 0;
    for (const E of [0, 1]) for (const eq of equilibriaAt(three, E)) {
      const [o1, o2, o3] = eq.outputs;
      if (!(o1 > 0.02 && o1 < 0.98 && o2 > 0.02 && o2 < 0.98)) continue;
      const [n1, n2] = outputNullclines(three, E, [o3]);
      // Distance from the equilibrium to each sampled curve (161 samples: within a sample's spacing)
      const near = (line: [number, number][]) => Math.min(...line.map(([a, b]) => Math.hypot(a - o1, b - o2)));
      expect(near(n1)).toBeLessThan(0.03);
      expect(near(n2)).toBeLessThan(0.03);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('finds all 81 equilibria of four neurons that are each bistable on their own', () => {
    // A neuron with self-weight 10 and the center-crossing bias -5 has three resting outputs (low, 1/2, high); four of
    // them without connections have 3^4 combinations: 2^4 stable, one with every neuron at 1/2 (unstable), the rest saddles.
    // Random starting points alone do not find them all; the starts on a grid of outputs do.
    const w = new Array<number>(16).fill(0);
    for (let i = 0; i < 4; i++) w[i * 4 + i] = 10;
    const c: UltrastableCircuit = { circuit: { size: 4, taus: [1, 1, 1, 1], biases: [-5, -5, -5, -5], gains: [1, 1, 1, 1], weights: w }, constrained: 2, target: 'input', proxyWeights: [0, 0, 0, 0], tauE: 5 };
    const eq = equilibriaAt(c, 0);
    expect(eq.length).toBe(81);
    expect(eq.filter((e) => e.stability === 'stable').length).toBe(16);
    expect(eq.filter((e) => e.stability === 'unstable').length).toBe(1);
    expect(eq.filter((e) => e.stability === 'saddle').length).toBe(64);
    // Each resting output solves o = sigma(10 o - 5): 0.00719, 0.5 or 0.99281
    for (const e of eq) for (const o of e.outputs) expect(Math.min(Math.abs(o - 0.5), Math.abs(o - 0.007188), Math.abs(o - 0.992812))).toBeLessThan(1e-5);
  });

  it('the input plane’s default box holds every path the proxy drives the circuit along', () => {
    const three: UltrastableCircuit = {
      circuit: { size: 3, taus: [1, 2, 3], biases: [-1, -2, -3], gains: [1, 1, 1], weights: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
      constrained: 2, target: 'input', proxyWeights: [0.5, -0.25, 2], tauE: 4,
    };
    // Third neuron off: (0, 0) to (0.5, -0.25); on (it sends 7 and 8): (7, 8) to (7.5, 7.75)
    const plane = inputPlane(three, { samples: 4, slices: 3 });
    for (const p of plane.paths) for (const [x, y] of p.points) {
      expect(x).toBeGreaterThan(plane.box.l1[0]); expect(x).toBeLessThan(plane.box.l1[1]);
      expect(y).toBeGreaterThan(plane.box.l2[0]); expect(y).toBeLessThan(plane.box.l2[1]);
    }
    expect(plane.paths.flatMap((p) => p.points).length).toBe(10);
  }, 60000);

  it('the gain-modulated circuit read off Figure 10 has the time constants its comment chooses: the smallest in range, tau_2 = 3 tau_1, and a proxy twice as slow as the faster neuron', () => {
    const [t1, t2] = paperFigure10.circuit.taus;
    expect(t1).toBe(rangesFor('gain').tau[0]);
    expect(t2 / t1).toBe(3);
    expect(paperFigure10.tauE).toBe(2 * Math.min(t1, t2));
  });
});
