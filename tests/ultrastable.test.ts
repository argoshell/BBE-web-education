// Ultrastability in small CTRNNs (Izquierdo, Aguilera & Beer 2013). No code was published, so these check the
// model against hand-computed cases, against Beer's CTRNN, and against the two circuits read off the paper's
// figures (presets.ts). The evolved circuits are checked in ultrastable-presets.test.ts.

import { describe, expect, it } from 'vitest';
import { CTRNN, sigmoid } from '../src/sim/core/ctrnn';
import { RandomState } from '../src/sim/core/random';
import { jobs } from '../src/sim/jobs';
import { agentModules } from '../src/sim/agents/registry';
import {
  ADAPT_RADIUS, attractorFitness, attractorsFromGrid, cornerApproach, cornerDistance, coverageCredit, coverageFitness, combinedFitness,
  cycleSequence, decodeUltrastable, defaultTrial, defaultUltrastableEvo, drawSequence, encodeUltrastable, envCorner, envCount,
  evaluateUltrastable, gainsAt, inputsAt, isAdapted, mechanisticRanges, rangesFor, regionOf, runTrial, seedCenterCrossing,
  simulateUltrastable, stage1Fitness, stage2Fitness, stateFrom, stepsIn, transitionTable, trialFitness, ultrastableAgent,
  ultrastableGenomeLabels, ultrastableGenomeSize, UltrastableNet, type UltrastableCircuit,
} from '../src/sim/agents/ultrastable';
import {
  basinGrid, basinsCrossed, constrainedInputs, constrainedSubcircuit, equilibriaAt, inputPlane, limitCycleAt, planeSpecAt,
  proxyFamily, readaptationTimes, stableEquilibria,
} from '../src/sim/agents/ultrastable/analysis';
import { paperFigure10, paperFigure4 } from '../src/sim/agents/ultrastable/presets';

/** One neuron, one constrained: the smallest circuit the task is defined for. */
const one = (over: Partial<{ w: number; bias: number; tau: number; proxy: number; tauE: number; target: 'input' | 'gain' }> = {}): UltrastableCircuit => ({
  circuit: { size: 1, taus: [over.tau ?? 1], biases: [over.bias ?? 0], gains: [1], weights: [over.w ?? 0] },
  constrained: 1,
  target: over.target ?? 'input',
  proxyWeights: [over.proxy ?? 0],
  tauE: over.tauE ?? 1,
});

/** Two neurons that do not talk to each other, each bistable on its own: four attractors, one near each corner. */
const fourCorners: UltrastableCircuit = {
  circuit: { size: 2, taus: [1, 1], biases: [-4.6, -5.3], gains: [1, 1], weights: [10, 0, 0, 10] },
  constrained: 2,
  target: 'input',
  proxyWeights: [0, 0],
  tauE: 5,
};

describe('ultrastability: environments and the adapted test', () => {
  it('puts the four environments on the corners in the order of the paper\'s Figure 4', () => {
    expect(envCount(2)).toBe(4);
    expect([0, 1, 2, 3].map((e) => envCorner(e, 2))).toEqual([[0, 0], [0, 1], [1, 1], [1, 0]]);
    // For more constrained neurons: every corner once, consecutive environments one neuron apart
    for (const C of [1, 3, 5]) {
      const corners = Array.from({ length: envCount(C) }, (_, e) => envCorner(e, C));
      expect(new Set(corners.map((c) => c.join(''))).size).toBe(1 << C);
      for (let e = 1; e < corners.length; e++) expect(corners[e].filter((v, i) => v !== corners[e - 1][i])).toHaveLength(1);
    }
  });

  it('is adapted within 0.49 of the current environment\'s corner, and the regions do not overlap', () => {
    expect(ADAPT_RADIUS).toBe(0.49);
    expect(isAdapted([0.3, 0.3], 0, 2)).toBe(true);        // 0.424 from (0,0)
    expect(isAdapted([0.35, 0.35], 0, 2)).toBe(false);     // 0.495
    expect(isAdapted([0.3, 0.3], 2, 2)).toBe(false);
    expect(cornerDistance([0.9, 0.2], 3, 2)).toBeCloseTo(Math.hypot(0.1, 0.2), 12);
    expect(regionOf([0.9, 0.2], 2)).toBe(3);
    expect(regionOf([0.5, 0.5], 2)).toBe(-1);
    expect(regionOf([0.5, 0.02], 2)).toBe(-1);             // half-way along an edge belongs to no one
    // Only the constrained neurons count
    expect(regionOf([0.1, 0.9, 0.77], 2)).toBe(1);
  });
});

describe('ultrastability: the proxy to the essential variable', () => {
  it('rises to 1 while unadapted and decays to 0 while adapted (forward Euler in closed form)', () => {
    // An output stuck near 0: adapted to environment 1 (corner 0), never to environment 2 (corner 1)
    const c = one({ bias: -10, tauE: 8 }), net = new UltrastableNet(c), dt = 0.1, q = 1 - dt / 8;
    net.reset(1);
    expect(net.a).toBe(1);
    for (let k = 1; k <= 300; k++) {
      net.step(dt);
      expect(net.E).toBeCloseTo(1 - q ** k, 12);
    }
    const E0 = net.E;
    net.setEnvironment(0);
    expect(net.adapted).toBe(true);
    for (let k = 1; k <= 300; k++) {
      net.step(dt);
      expect(net.E).toBeCloseTo(E0 * q ** k, 12);
    }
    expect(net.time).toBeCloseTo(60, 9);
  });

  it('takes the RK4 step of the same equation, and none at all when clamped', () => {
    const net = new UltrastableNet(one({ bias: -10, tauE: 2 }));
    net.reset(1);
    net.stepRK4(0.5);
    const h = 0.25;
    expect(net.E).toBeCloseTo(1 - (1 - h + h ** 2 / 2 - h ** 3 / 6 + h ** 4 / 24), 14);
    net.clamp = true;
    const E = net.E;
    net.step(0.5);
    net.stepRK4(0.5);
    expect(net.E).toBe(E);
  });

  it('acts on the inputs (I_i = gw_i E) or on the gains (g_i = 1 + sw_i E)', () => {
    const onInput = { ...paperFigure4 }, onGain = { ...paperFigure10 };
    expect(inputsAt(onInput, 0.5)).toEqual([4.33 * 0.5, 0.309 * 0.5]);
    expect(gainsAt(onInput, 0.5)).toEqual([1, 1]);
    expect(inputsAt(onGain, 0.5)).toEqual([0, 0]);
    expect(gainsAt(onGain, 1)[0]).toBeCloseTo(0.5003, 12);
    expect(gainsAt(onGain, 1)[1]).toBeCloseTo(0.515, 12);
    const net = new UltrastableNet(onGain);
    net.setStates([1.2, -0.7], 0.4);
    for (let i = 0; i < 2; i++) expect(net.o[i]).toBe(sigmoid((1 + onGain.proxyWeights[i] * 0.4) * (net.y[i] + onGain.circuit.biases[i])));
    net.setOutputs([0.3, 0.8], 0.9);
    expect(net.o[0]).toBeCloseTo(0.3, 12);
    expect(net.o[1]).toBeCloseTo(0.8, 12);
  });

  it('with the proxy on the inputs, a step is Beer\'s CTRNN Euler step with external inputs gw_i E (bit for bit)', () => {
    const c = paperFigure4, net = new UltrastableNet(c), ref = CTRNN.fromParams(c.circuit);
    net.reset(1);
    for (let i = 0; i < 2; i++) ref.setNeuronState(i, 0);
    let E = 0, maxE = 0;
    for (let k = 0; k < 3000; k++) {
      if (k === 1500) net.setEnvironment(2);
      const a = net.a;
      for (let i = 0; i < 2; i++) ref.externalInputs[i] = c.proxyWeights[i] * E;
      ref.eulerStep(0.1);
      E += (0.1 / c.tauE) * (a - E);
      net.step(0.1);
      expect(net.E).toBe(E);
      expect(net.y[0]).toBe(ref.states[0]);
      expect(net.y[1]).toBe(ref.states[1]);
      expect(net.o[1]).toBe(ref.outputs[1]);
      maxE = Math.max(maxE, E);
    }
    expect(maxE).toBeGreaterThan(0.9);
  });

  it('with the proxy on the gains, a step is the CTRNN Euler step with the gains of the current E', () => {
    const c = paperFigure10, net = new UltrastableNet(c), ref = CTRNN.fromParams(c.circuit);
    net.reset(2);
    for (let i = 0; i < 2; i++) ref.setNeuronState(i, 0);
    let lowest = 1;
    for (let k = 0; k < 500; k++) {
      net.step(0.1);
      ref.eulerStep(0.1);
      // The gains move with E after the step, and with them the outputs
      for (let i = 0; i < 2; i++) { ref.gains[i] = 1 + c.proxyWeights[i] * net.E; ref.setNeuronState(i, ref.states[i]); }
      expect(net.y[0]).toBe(ref.states[0]);
      expect(net.o[1]).toBe(ref.outputs[1]);
      lowest = Math.min(lowest, net.gains[0]);
    }
    expect(lowest).toBeLessThan(0.8);
  });
});

describe('ultrastability: trials and eq. 2', () => {
  it('counts 2000 steps per environment and cycles 1-2-3-4-1 in stage 1', () => {
    expect(stepsIn(200, 0.1)).toBe(2000);
    expect(stepsIn(200, 0.05)).toBe(4000);
    expect(cycleSequence(2)).toEqual([0, 1, 2, 3, 0]);
    expect(cycleSequence(3)).toHaveLength(9);
  });

  it('scores a hand-computed trial: time-squared weights, divided by the number of times it became unadapted', () => {
    // One neuron, tau = tau_E = dt = 1, so every step lands exactly on its target: y jumps to the input 5 E and E
    // to a. In environment 2 (corner 1) the output goes 0.5, 0.5, s(5), s(5), 0.5, ... and a = 1 0 0 1 1 0 0 1.
    const c = one({ proxy: 5 });
    const a: number[] = [];
    const [seg] = runTrial(c, [1], { envDuration: 8, dt: 1, method: 'euler' }, (net, t) => { if (t > 0) a.push(net.a); });
    expect(a).toEqual([1, 0, 0, 1, 1, 0, 0, 1]);
    // adapted at t = 2, 3, 6, 7: (4 + 9 + 36 + 49) / (1 + 4 + ... + 64)
    expect(seg.adaptedShare).toBeCloseTo(98 / 204, 14);
    expect(seg.unadaptedCount).toBe(3);   // at the start, at t = 4 and at t = 8
    expect(seg.score).toBeCloseTo(98 / 204 / 3, 14);
    expect(seg.firstAdapted).toBe(2);
    expect(seg.readaptTime).toBeNaN();
    expect(seg.adaptedAtEnd).toBe(false);
    expect(trialFitness([seg])).toBe(seg.score);
  });

  it('does not score the first environment, and averages the others', () => {
    // An output frozen near 0 is adapted to environment 1 only
    const frozen = one({ bias: -10 });
    const segs = runTrial(frozen, [0, 1, 0], { envDuration: 20, dt: 0.1, method: 'euler' });
    expect(segs.map((s) => s.adaptedShare)).toEqual([1, 0, 1]);
    expect(segs.map((s) => s.unadaptedCount)).toEqual([0, 1, 0]);
    expect(segs.map((s) => s.readaptTime)).toEqual([0, NaN, 0]);
    expect(trialFitness(segs)).toBe(0.5);
    // Late unadaptedness weighs more than early: unadapted for the first quarter costs 1/64, for the last 37/64
    const late = one({ proxy: 0, bias: -10 });
    const w = (from: number, to: number) => { let s = 0, d = 0; for (let k = 1; k <= 200; k++) { const t = k * 0.1; d += t * t; if (t > from && t <= to) s += t * t; } return s / d; };
    expect(w(0, 5)).toBeCloseTo(1 / 64, 2);
    expect(w(15, 20)).toBeCloseTo(37 / 64, 2);
    expect(stage1Fitness({ ...late, constrained: 1 }, { envDuration: 20, dt: 0.1, method: 'euler' })).toBe(0.5);   // cycle 1-2-1
  });

  it('draws random sequences that never repeat an environment and meet every ordered pair', () => {
    const rs = new RandomState(3), pairs = new Set<number>();
    for (let r = 0; r < 20; r++) {
      const seq = drawSequence(rs, 2, 12);
      expect(seq).toHaveLength(13);
      for (let k = 1; k < seq.length; k++) {
        expect(seq[k]).not.toBe(seq[k - 1]);
        expect(seq[k]).toBeGreaterThanOrEqual(0);
        expect(seq[k]).toBeLessThan(4);
        pairs.add(seq[k - 1] * 4 + seq[k]);
      }
    }
    expect(pairs.size).toBe(12);
    expect(drawSequence(new RandomState(5), 3, 30)).toEqual(drawSequence(new RandomState(5), 3, 30));
    // Stage 2 is the mean over such sequences, and is deterministic given the seed
    expect(stage2Fitness(paperFigure10, new RandomState(2), 2, 6)).toBe(stage2Fitness(paperFigure10, new RandomState(2), 2, 6));
  });

  it('a circuit with an attractor in every corner but no way to move between them adapts to its first environment only', () => {
    // From rest both neurons fall to their low state: corner (0,0)
    const segs = runTrial(fourCorners, cycleSequence(2));
    expect(segs.map((s) => s.adaptedAtEnd)).toEqual([true, false, false, false, true]);
    expect(stage1Fitness(fourCorners)).toBeCloseTo(0.25, 6);
  });
});

describe('ultrastability: genome', () => {
  it('has N^2 + 3N genes plus the proxy\'s time constant, mapped linearly onto the paper\'s ranges', () => {
    const e2 = defaultUltrastableEvo(2, 2), e3 = defaultUltrastableEvo(3, 2);
    expect(ultrastableGenomeSize(e2)).toBe(11);
    expect(ultrastableGenomeSize(e3)).toBe(19);
    expect(ultrastableGenomeSize({ ...e3, evolveTauE: false })).toBe(18);
    expect(ultrastableGenomeLabels(e3)).toHaveLength(19);
    expect(ultrastableGenomeLabels({ ...e3, evolveTauE: false })).toHaveLength(18);
    const lo = decodeUltrastable(new Array(19).fill(-1), e3), hi = decodeUltrastable(new Array(19).fill(1), e3);
    expect(lo.circuit.taus).toEqual([1, 1, 1]);
    expect(hi.circuit.taus).toEqual([10, 10, 10]);
    expect([lo.tauE, hi.tauE]).toEqual([1, 10]);
    expect(lo.circuit.biases[0]).toBe(-10);
    expect(hi.circuit.weights).toEqual(new Array(9).fill(10));
    expect(lo.circuit.gains).toEqual([1, 1, 1]);
    expect(hi.constrained).toBe(2);
    expect(decodeUltrastable(new Array(18).fill(0), { ...e3, evolveTauE: false, tauE: 6.5 }).tauE).toBe(6.5);
  });

  it('gives the proxy weights the range the figures show, or the one the text states', () => {
    expect(rangesFor('input', 'figures').proxy).toEqual([-10, 10]);
    expect(rangesFor('gain', 'figures').proxy).toEqual([-0.5, 0.5]);
    expect(rangesFor('input', 'text').proxy).toEqual([-0.5, 0.5]);
    expect(rangesFor('gain', 'text').proxy).toEqual([-10, 10]);
    expect(decodeUltrastable(new Array(11).fill(1), defaultUltrastableEvo(2, 2, 'gain')).proxyWeights).toEqual([0.5, 0.5]);
    const m = mechanisticRanges();
    expect(m.selfWeight).toEqual([4, 50]);
    expect(m.weight).toEqual([-50, 50]);
    const wide = decodeUltrastable(new Array(11).fill(-1), { ...defaultUltrastableEvo(2, 2), ranges: m });
    expect(wide.circuit.weights).toEqual([4, -50, -50, 4]);
  });

  it('encodes a circuit back to the genome that decodes to it', () => {
    const e = defaultUltrastableEvo(2, 2), g = encodeUltrastable(paperFigure4, e), c = decodeUltrastable(g, e);
    expect(c.circuit.taus[0]).toBeCloseTo(7.5, 12);
    expect(c.circuit.weights[2]).toBeCloseTo(5.97, 12);
    expect(c.proxyWeights[0]).toBeCloseTo(4.33, 12);
    expect(c.tauE).toBeCloseTo(8.14, 12);
    expect(evaluateUltrastable(g, e, new RandomState(1))).toBeCloseTo(stage1Fitness(paperFigure4), 9);
  });

  it('can also require the score with longer environments (holdFactor, not in the paper; off by default)', () => {
    const e = defaultUltrastableEvo(2, 2), g = encodeUltrastable(paperFigure4, e), c = decodeUltrastable(g, e);
    expect(e.holdFactor).toBe(1);
    const short = stage1Fitness(c), long = stage1Fitness(c, { ...defaultTrial, envDuration: 1000 });
    expect(long).toBeLessThan(short);
    expect(evaluateUltrastable(g, e, new RandomState(1))).toBe(short);
    expect(evaluateUltrastable(g, { ...e, holdFactor: 5 }, new RandomState(1))).toBe(long);
  });

  it('seeds center-crossing biases, theta_i = -sum_j w_ji / 2, and touches nothing else', () => {
    const e = defaultUltrastableEvo(3, 2), rs = new RandomState(8);
    const g = Float64Array.from({ length: ultrastableGenomeSize(e) }, () => rs.uniformRandom(-0.5, 0.5)), before = Array.from(g);
    const c = decodeUltrastable(seedCenterCrossing(g, e), e);
    for (let i = 0; i < 3; i++) {
      let s = 0;
      for (let j = 0; j < 3; j++) s += c.circuit.weights[j * 3 + i];
      expect(c.circuit.biases[i]).toBeCloseTo(-s / 2, 12);
    }
    // Genes: 3 taus, tau_E, 3 biases, 9 weights, 3 proxy weights
    for (let k = 0; k < g.length; k++) if (k < 4 || k > 6) expect(g[k]).toBe(before[k]);
  });
});

describe('ultrastability: agent module', () => {
  it('is registered, and simulates a trial to named channels', () => {
    expect(agentModules.ultrastable).toBe(ultrastableAgent);
    const s = stateFrom(paperFigure4), rec = simulateUltrastable(s);
    expect(rec.t).toHaveLength(5 * 2000 + 1);
    for (const k of ['E', 'env', 'adapted', 'distance', 'o1', 'o2', 'y1', 'y2', 'I1', 'I2', 'g1', 'g2']) expect(rec.channels[k], k).toHaveLength(10001);
    expect(ultrastableAgent.channels(s).map((c) => c.key).sort()).toEqual(Object.keys(rec.channels).sort());
    // The sample at a change of environment still belongs to the old one
    expect(rec.channels.env[2000]).toBe(1);
    expect(rec.channels.env[2001]).toBe(2);
    expect(rec.channels.env[10000]).toBe(1);
    expect(rec.t[2000]).toBeCloseTo(200, 9);
    for (let k = 0; k <= 10000; k += 7) {
      expect(rec.channels.adapted[k]).toBe(rec.channels.distance[k] < 0.49 ? 1 : 0);
      expect(rec.channels.I1[k]).toBe(4.33 * rec.channels.E[k]);
      expect(rec.channels.g2[k]).toBe(1);
      expect(rec.channels.E[k]).toBeGreaterThanOrEqual(0);
      expect(rec.channels.E[k]).toBeLessThanOrEqual(1);
    }
    expect(rec.summary?.fitness).toBe(stage1Fitness(paperFigure4));
    expect(rec.summary?.adaptedEnvironments).toBe(3);
    expect(rec.segments).toHaveLength(5);
    expect(() => structuredClone(rec)).not.toThrow();
    expect(() => structuredClone(ultrastableAgent.defaultParams())).not.toThrow();
  });

  it('shows the circuit, sweeps the proxy as an input, and evaluates genomes like the model', () => {
    const s = stateFrom(paperFigure4), view = ultrastableAgent.circuitView(s);
    expect(view?.circuit).toEqual(paperFigure4.circuit);
    expect(view?.outputKey(1)).toBe('o2');
    expect(ultrastableAgent.inputSweep?.(s)?.inputs(0.5)).toEqual([2.165, 0.1545]);
    expect(ultrastableAgent.inputSweep?.(stateFrom(paperFigure10))).toBeNull();
    const e = ultrastableAgent.defaultEvoConfig(stateFrom(paperFigure10));
    expect(e.target).toBe('gain');
    expect(ultrastableAgent.genomeSize(e)).toBe(11);
    const g = encodeUltrastable(paperFigure10, e);
    expect(ultrastableAgent.decode(g, e).circuit.weights[1]).toBeCloseTo(-3.066, 12);
    expect(ultrastableAgent.evaluate(g, e, new RandomState(1))).toBeGreaterThan(0.99);
    expect(ultrastableAgent.evaluate(g, { ...e, stage: 2 }, new RandomState(1))).toBeGreaterThan(0.99);
    expect(ultrastableAgent.genomeLabels(e)).toHaveLength(11);
  });
});

describe('ultrastability: the mechanistic fitness functions', () => {
  it('f_a counts the resting points reached from the 3^C starts: (k / 2^C)^5', () => {
    expect(attractorsFromGrid(fourCorners)).toHaveLength(4);
    expect(attractorFitness(fourCorners)).toBe(1);
    // One neuron no longer bistable: two attractors of four
    const two = { ...fourCorners, circuit: { ...fourCorners.circuit, weights: [10, 0, 0, 2] } };
    expect(attractorsFromGrid(two)).toHaveLength(2);
    expect(attractorFitness(two)).toBe(1 / 32);
    // A circuit that is still oscillating after 100 time units has no resting point
    const cycling = { ...paperFigure10, circuit: { ...paperFigure10.circuit, gains: gainsAt(paperFigure10, 1) }, proxyWeights: [0, 0] };
    expect(attractorsFromGrid(cycling)).toHaveLength(0);
    expect(attractorFitness(paperFigure10)).toBe(1);
  });

  it('f_b credits each corner by the closest approach of one trajectory with the proxy at 1', () => {
    expect(coverageCredit(0.1)).toBe(1);
    expect(coverageCredit(0.25)).toBe(1);
    expect(coverageCredit(0.625)).toBeCloseTo(0.5, 12);
    expect(coverageCredit(1)).toBeCloseTo(0, 12);
    // A circuit at rest covers one corner: closest approaches 0.1, 1, sqrt(2), 1 from (0.07, 0.07)
    const d = cornerApproach(fourCorners, [0.07, 0.07]);
    expect(d[0]).toBeLessThan(0.11);
    expect(d[2]).toBeGreaterThan(1.3);
    // The paper's gain circuit circles through all four regions when unadapted: closest approaches 0.2 to 0.4
    const far = cornerApproach(paperFigure10, [0.5, 0.6]);
    for (const v of far) expect(v).toBeLessThan(ADAPT_RADIUS);
    const fb = coverageFitness(paperFigure10, new RandomState(1));
    expect(fb).toBeGreaterThan(0.5);
    expect(fb).toBeLessThan(0.9);
    expect(combinedFitness(paperFigure10, new RandomState(1))).toBe(fb);   // f_a = 1
    expect(coverageFitness(fourCorners, new RandomState(1))).toBeLessThan(0.2);
  });
});

describe('ultrastability: the paper\'s two-neuron circuit (Figures 3 to 6)', () => {
  const c = paperFigure4;

  it('has three attractors at rest, in the regions of environments 1, 2 and 3, and none for environment 4', () => {
    const eq = equilibriaAt(c, 0), stable = eq.filter((e) => e.stability === 'stable');
    expect(eq).toHaveLength(5);
    expect(stable.map((e) => e.region)).toEqual([0, 1, 2]);
    // The blue disks of Figure 4, read off the page
    const drawn = [[0.0002, 0.114], [0.065, 0.987], [0.8405, 0.852]];
    stable.forEach((e, k) => {
      expect(e.outputs[0]).toBeCloseTo(drawn[k][0], 2);
      expect(e.outputs[1]).toBeCloseTo(drawn[k][1], 2);
      expect(e.distances[e.region]).toBeLessThan(0.25);
    });
    // and its two green disks
    const saddles = eq.filter((e) => e.stability === 'saddle').map((e) => e.outputs);
    expect(saddles).toHaveLength(2);
    expect(saddles[0][1]).toBeCloseTo(0.215, 2);
    expect(saddles[1][0]).toBeCloseTo(0.464, 2);
    expect(stableEquilibria(c, 0)).toHaveLength(3);
  });

  it('has a single unstable equilibrium and a limit cycle through all four regions when unadapted', () => {
    const eq = equilibriaAt(c, 1);
    expect(eq).toHaveLength(1);
    expect(eq[0].stability).toBe('unstable');
    expect(eq[0].outputs[0]).toBeCloseTo(0.261, 2);   // the red disk of Figure 4
    expect(eq[0].outputs[1]).toBeCloseTo(0.312, 2);
    const cycle = limitCycleAt(c, 1);
    expect(cycle).not.toBeNull();
    expect(cycle!.stable).toBe(true);
    expect(cycle!.period).toBeGreaterThan(230);
    expect(cycle!.period).toBeLessThan(250);
    expect(cycle!.regions).toHaveLength(4);
    expect(new Set(cycle!.regions).size).toBe(4);
    for (const d of cycle!.closest) expect(d).toBeLessThan(ADAPT_RADIUS);
    // "the limit cycle can transit between all evolved basins of attraction in the adapted phase"
    const crossed = basinsCrossed(c, cycle);
    expect(new Set(crossed.regions)).toEqual(new Set([0, 1, 2]));
    // No cycle at rest
    expect(limitCycleAt(c, 0)).toBeNull();
  }, 30000);

  it('re-adapts to three of the four environments in order: fitness "around 75%"', () => {
    const segs = runTrial(c, cycleSequence(2));
    expect(segs.map((s) => s.adaptedAtEnd)).toEqual([true, true, true, false, true]);
    expect(segs.map((s) => s.unadaptedCount)).toEqual([0, 1, 1, 2, 0]);
    // Figure 3: adapted about 48 time units into environment 2 and 11 into environment 3
    expect(segs[1].readaptTime).toBeCloseTo(48.5, 0);
    expect(segs[2].readaptTime).toBeCloseTo(11.4, 0);
    const f = stage1Fitness(c);
    expect(f).toBeGreaterThan(0.75);
    expect(f).toBeLessThan(0.79);
    expect(readaptationTimes(c, cycleSequence(2)).map((r) => r.time)).toEqual(segs.map((s) => s.readaptTime));
  });

  it('scores the same at half the step, with RK4, and with environments five times longer', () => {
    const f = stage1Fitness(c);
    expect(stage1Fitness(c, { ...defaultTrial, dt: 0.05 })).toBeCloseTo(f, 2);
    expect(stage1Fitness(c, { ...defaultTrial, method: 'rk4' })).toBeCloseTo(f, 2);
    // Its three adapted states are attractors, so they hold for as long as the environment lasts
    expect(Math.abs(stage1Fitness(c, { ...defaultTrial, envDuration: 1000 }) - f)).toBeLessThan(0.03);
  });

  it('cannot reach environment 4 from anywhere, so random sequences defeat it', () => {
    const table = transitionTable(c, new RandomState(7));
    expect(table).toHaveLength(12);
    for (const r of table.filter((x) => x.to === 3)) expect(r.score).toBeLessThan(0.05);
    expect(stage2Fitness(c, new RandomState(11), 5, 12)).toBeLessThan(0.5);
  });

  it('moves along a straight line in input space, from five equilibria across saddle-node curves to the cycle (Figure 5)', () => {
    const plane = inputPlane(c, { box: { l1: [-1, 6.5], l2: [-0.3, 0.5] } });
    expect(plane.paths).toHaveLength(1);
    expect(plane.paths[0].points[0]).toEqual([0, 0]);
    expect(plane.paths[0].points.at(-1)).toEqual([4.33, 0.309]);
    expect(plane.curves.filter((cv) => cv.kind === 'fold').length).toBeGreaterThan(0);
    expect(plane.curves.filter((cv) => cv.kind === 'hopf').length).toBeGreaterThan(0);
    // The count of equilibria along the path falls from 5 to 1, two at a time
    const counts = [0, 0.25, 0.5, 0.75, 1].map((E) => equilibriaAt(c, E).length);
    expect(counts[0]).toBe(5);
    expect(counts[4]).toBe(1);
    for (const k of counts) expect(k % 2).toBe(1);
    expect(proxyFamily(c).inputs(0.5)).toEqual([2.165, 0.1545]);
    expect(planeSpecAt(c, 1).inputs).toEqual([4.33, 0.309]);
  }, 30000);

  it('maps the basins of the adapted portrait, in the layout of the phase.basins job', () => {
    const grid = basinGrid(c, { res: 16 });
    expect(grid.attractors.map((a) => a.region)).toEqual([0, 1, 2]);
    expect(grid.labels).toHaveLength(256);
    expect(Array.from(grid.labels).every((v) => v >= 0)).toBe(true);
    const share = [0, 1, 2].map((m) => grid.labels.filter((v) => v === m).length / 256);
    // The basin of environment 2's attractor is the largest and that of environment 3's the smallest
    expect(share[1]).toBeGreaterThan(share[0]);
    expect(share[0]).toBeGreaterThan(share[2]);
    expect(share[2]).toBeGreaterThan(0.03);
    // Every attractor sits in its own basin: labels[row * res + col], o1 along columns
    grid.attractors.forEach((a, m) => expect(grid.labels[Math.floor(a.outputs[1] * 16) * 16 + Math.floor(a.outputs[0] * 16)]).toBe(m));
    const job = jobs['phase.basins']({ circuit: c.circuit, attractors: grid.attractors.map((a) => [a.outputs[0], a.outputs[1]] as [number, number]), res: 16 });
    let same = 0;
    for (let k = 0; k < 256; k++) if (job[k] === grid.labels[k]) same++;
    expect(same).toBeGreaterThan(245);
  }, 30000);
});

describe('ultrastability: the paper\'s gain-modulated circuit (Figure 10)', () => {
  const c = paperFigure10;

  it('has an attractor in every region at rest, and a limit cycle through all their basins when unadapted', () => {
    const eq = equilibriaAt(c, 0);
    expect(eq.filter((e) => e.stability === 'stable').map((e) => e.region)).toEqual([0, 1, 2, 3]);
    expect(eq.filter((e) => e.stability === 'saddle')).toHaveLength(4);
    expect(eq.filter((e) => e.stability === 'unstable')).toHaveLength(1);
    const un = equilibriaAt(c, 1);
    expect(un).toHaveLength(1);
    expect(un[0].stability).toBe('unstable');
    expect(un[0].outputs[0]).toBeCloseTo(0.566, 2);   // the red disk of Figure 10
    expect(un[0].outputs[1]).toBeCloseTo(0.481, 2);
    const cycle = limitCycleAt(c, 1);
    expect(cycle?.stable).toBe(true);
    expect(new Set(cycle!.regions).size).toBe(4);
    // The cycle drawn in Figure 10 spans o1 from 0.10 to 0.92 and o2 from 0.22 to 0.86
    const o1 = cycle!.outputs.map((o) => o[0]), o2 = cycle!.outputs.map((o) => o[1]);
    expect(Math.min(...o1)).toBeCloseTo(0.103, 2);
    expect(Math.max(...o1)).toBeCloseTo(0.921, 2);
    expect(Math.min(...o2)).toBeCloseTo(0.224, 2);
    expect(Math.max(...o2)).toBeCloseTo(0.857, 2);
    expect(new Set(basinsCrossed(c, cycle).regions)).toEqual(new Set([0, 1, 2, 3]));
  }, 30000);

  it('adapts to all four environments in any order, at either step', () => {
    expect(runTrial(c, cycleSequence(2)).every((s) => s.adaptedAtEnd && s.unadaptedCount <= 1)).toBe(true);
    expect(stage1Fitness(c)).toBeGreaterThan(0.99);
    expect(stage1Fitness(c, { ...defaultTrial, dt: 0.05 })).toBeGreaterThan(0.99);
    expect(stage1Fitness(c, { ...defaultTrial, envDuration: 1000 })).toBeGreaterThan(0.99);
    const table = transitionTable(c, new RandomState(7));
    expect(table).toHaveLength(12);
    for (const r of table) {
      expect(r.score, `${r.from + 1} to ${r.to + 1}`).toBeGreaterThan(0.98);
      expect(r.readaptTime).toBeLessThan(40);
    }
  });
});

describe('ultrastability: analysis helpers', () => {
  it('finds all nine equilibria of two independent bistable neurons', () => {
    const eq = equilibriaAt(fourCorners, 0);
    expect(eq.filter((e) => e.stability === 'stable').map((e) => e.region)).toEqual([0, 1, 2, 3]);
    expect(eq.filter((e) => e.stability === 'saddle')).toHaveLength(4);
    expect(eq.filter((e) => e.stability === 'unstable')).toHaveLength(1);
    expect(limitCycleAt(fourCorners, 1)).toBeNull();
    expect(basinsCrossed(fourCorners, null).order).toEqual([]);
  });

  it('treats the unconstrained neurons of a larger circuit as extra inputs to the constrained pair (Figure 9)', () => {
    const three: UltrastableCircuit = {
      circuit: { size: 3, taus: [1, 2, 3], biases: [-1, -2, -3], gains: [1, 1, 1], weights: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
      constrained: 2,
      target: 'input',
      proxyWeights: [0.5, -0.25, 2],
      tauE: 4,
    };
    expect(constrainedSubcircuit(three)).toEqual({ size: 2, taus: [1, 2], biases: [-1, -2], gains: [1, 1], weights: [1, 2, 4, 5] });
    // Neuron 3 sends w31 = 7 and w32 = 8
    expect(constrainedInputs(three, 0, [0])).toEqual([0, 0]);
    expect(constrainedInputs(three, 1, [0])).toEqual([0.5, -0.25]);
    expect(constrainedInputs(three, 0, [1])).toEqual([7, 8]);
    expect(constrainedInputs(three, 0.5, [0.5])).toEqual([3.75, 3.875]);
    const plane = inputPlane(three, { samples: 4, slices: 3 });
    expect(plane.paths.map((p) => p.others)).toEqual([[0], [1]]);
    expect(plane.paths[1].points[0]).toEqual([7, 8]);
    expect(plane.paths[1].points[4]).toEqual([7.5, 7.75]);
    expect(planeSpecAt(three, 0, [1]).outputs).toEqual([0, 0, 1]);
    expect(() => basinGrid({ ...three, constrained: 3 })).toThrow();
    // A slice of the basins with the third neuron started low
    const grid = basinGrid(three, { res: 4, others: [0.1] });
    expect(grid.labels).toHaveLength(16);
  }, 30000);
});
