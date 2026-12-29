// The one-legged walker as an agent module (src/sim/agents/legged/index.ts) and the pieces around it: what the lab
// records, decodes and scores must be the walker that the C++ fixtures pin (tests/fixtures/reference.json, from
// Beer's LeggedAgent.cpp and TSearch; reference.test.ts compares the classes themselves).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { beerCpg, blankCircuit, leggedAgent, resizeCircuit, withController, type WalkerEvoConfig, type WalkerState } from '../src/sim/agents/legged';
import { angleReach, defaultBody, LeggedAgent, Pi, type ControllerKind } from '../src/sim/agents/legged/body';
import { evolveWalkerDemo } from '../src/sim/agents/legged/evolveDemo';
import { defaultRanges, defaultRun, evaluateWalker, minNeurons, simulateWalker, type GenomeRanges } from '../src/sim/agents/legged/walker';
import { CTRNN, sigmoid, type CTRNNParams } from '../src/sim/core/ctrnn';
import { RandomState } from '../src/sim/core/random';
import { maxRelErr } from './helpers';

interface WalkerFixture {
  steps: number; randomize: number; seed: number; duration: number; dt: number; avgVelocity: number;
  cx: number[]; vx: number[]; angle: number[]; omega: number[]; footState: number[]; forwardForce: number[]; backwardForce: number[];
  footX: number[]; jointX: number[]; outputs: number[][]; states: number[][];
}
interface SearchFixture { vectorSize: number; bestVector: number[]; bestPerf: number }
const ref = JSON.parse(readFileSync(new URL('./fixtures/reference.json', import.meta.url), 'utf8')) as Record<string, unknown>;
const walkerFixture = (name: string) => ref[name] as WalkerFixture;
const circuitFixture = (name: string) => ref[name] as CTRNNParams;

/** The state the lab would hold for a fixture's walker. */
function stateFor(name: string, circuit: string | null, controller: ControllerKind): WalkerState {
  const f = walkerFixture(name), c = circuit ? circuitFixture(circuit) : blankCircuit(0);
  return { controller, circuit: c, sensorWeights: new Array<number>(c.size).fill(0), body: { ...defaultBody }, run: { duration: f.duration, dt: f.dt, randomize: !!f.randomize, seed: f.seed } };
}
const preset = (controller: ControllerKind) => leggedAgent.presets.map((p) => p.params()).find((s) => s.controller === controller && s.circuit.size <= 3)!;

describe('leggedAgent.simulate against the C++ traces', () => {
  const cases: [string, string | null, ControllerKind][] = [
    ['walkerCpg', 'cpgCircuit', 'cpg'],
    ['walkerCpgRandomized', 'cpgCircuit', 'cpg'],
    ['walkerTwo', 'twoCircuit', 'two'],
    ['walkerOne', 'oneCircuit', 'one'],
    ['walkerPerfect', null, 'perfect'],
  ];

  it.each(cases)('%s: every recorded channel after the first sample is the C++ trace, and the summary its average velocity', (name, circuit, controller) => {
    const f = walkerFixture(name), s = stateFor(name, circuit, controller);
    const rec = leggedAgent.simulate(s), after = (key: string) => rec.channels[key].subarray(1);
    expect(rec.t.length).toBe(f.steps + 1);
    expect(Array.from(after('footState'))).toEqual(f.footState);
    for (const key of ['cx', 'vx', 'angle', 'omega', 'forwardForce', 'backwardForce', 'footX', 'jointX'] as const) expect(maxRelErr(after(key), f[key]), key).toBeLessThan(1e-9);
    for (let i = 0; i < s.circuit.size; i++) {
      expect(maxRelErr(after(`o${i + 1}`), f.outputs[i]), `o${i + 1}`).toBeLessThan(1e-9);
      expect(maxRelErr(after(`y${i + 1}`), f.states[i]), `y${i + 1}`).toBeLessThan(1e-9);
    }
    expect(maxRelErr([rec.summary.avgVelocity], [f.avgVelocity])).toBeLessThan(1e-9);
    expect(maxRelErr([rec.summary.distance], [f.cx[f.steps - 1]])).toBeLessThan(1e-9);
  });

  it('sample 0 is the state right after reset: at rest, leg fully forward, foot up, neurons at state 0', () => {
    // LeggedAgent::Reset without randomizing: angle = ForwardAngleLimit, joint 12.5 above the body's reference
    // point, foot one leg length (15) along the leg
    const rec = leggedAgent.simulate(leggedAgent.defaultParams()), at0 = (key: string) => rec.channels[key][0];
    for (const key of ['cx', 'vx', 'omega', 'footState', 'forwardForce', 'backwardForce', 'jointX']) expect(at0(key), key).toBe(0);
    expect(at0('angle')).toBe(Pi / 6);
    expect(at0('jointY')).toBe(12.5);
    expect(at0('footX')).toBeCloseTo(15 * Math.sin(Pi / 6), 12);
    expect(at0('footY')).toBeCloseTo(12.5 + 15 * Math.cos(Pi / 6), 12);
    for (let i = 0; i < 5; i++) {
      expect(at0(`y${i + 1}`)).toBe(0);
      expect(at0(`o${i + 1}`)).toBeCloseTo(sigmoid(beerCpg.biases[i]), 12);
      expect(at0(`I${i + 1}`)).toBe(0);
    }
  });

  it('sample k is at time k dt, starting from 0', () => {
    for (const s of [leggedAgent.defaultParams(), { ...leggedAgent.defaultParams(), run: { ...defaultRun, duration: 7, dt: 0.25 } }]) {
      const rec = leggedAgent.simulate(s);
      expect(rec.t[0]).toBe(0);
      expect(rec.t[1]).toBe(s.run.dt);
      for (let k = 0; k < rec.t.length; k++) expect(Math.abs(rec.t[k] - k * s.run.dt)).toBeLessThan(1e-9);
      // one sample per Euler step after the first: the last is the first time at or past the duration
      expect(rec.t[rec.t.length - 1]).toBeGreaterThanOrEqual(s.run.duration - 1e-9);
      expect(rec.t[rec.t.length - 2]).toBeLessThan(s.run.duration);
    }
  });

  it('the recorded joint and foot heights (not in the C++ trace) are the leg the trace describes', () => {
    const rec = leggedAgent.simulate(stateFor('walkerCpgRandomized', 'cpgCircuit', 'cpg')), c = rec.channels;
    let up = 0, down = 0;
    for (let k = 1; k < rec.t.length; k++) {
      expect(c.jointY[k]).toBe(12.5);
      if (c.footState[k] === 1) {
        // a planted foot stays where it is, and the leg's angle is the direction from joint to foot
        expect(c.footY[k]).toBe(c.footY[k - 1]);
        expect(c.footX[k]).toBe(c.footX[k - 1]);
        expect(Math.atan2(c.footX[k] - c.jointX[k], c.footY[k] - c.jointY[k])).toBeCloseTo(c.angle[k], 12);
        down++;
      } else {
        // a lifted foot is one leg length from the joint, along the leg
        expect(c.footX[k]).toBeCloseTo(c.jointX[k] + 15 * Math.sin(c.angle[k]), 12);
        expect(c.footY[k]).toBeCloseTo(c.jointY[k] + 15 * Math.cos(c.angle[k]), 12);
        up++;
      }
    }
    expect(up).toBeGreaterThan(300);
    expect(down).toBeGreaterThan(300);
  });
});

describe('the body', () => {
  it("has LeggedAgent.cpp's constants", () => {
    // LegLength 15, MaxLegForce 0.05, angle limits +-Pi/6 with Pi = 3.1415926 (LeggedAgent.h), MaxVelocity 6.0,
    // MaxTorque 0.5, MaxOmega 1.0; Reset puts the joint at cy + 12.5; the body stalls when cx - FootX > 20
    expect(defaultBody).toEqual({
      legLength: 15, maxLegForce: 0.05, forwardAngleLimit: 3.1415926 / 6, backwardAngleLimit: -3.1415926 / 6,
      maxVelocity: 6, maxTorque: 0.5, maxOmega: 1, jointHeight: 12.5, instabilityDistance: 20,
    });
  });

  it('a swinging leg turns no faster than MaxOmega = 1, however strong the torque', () => {
    // foot up, full backward swing with the swing muscle 1000 times as strong: 0.1 * 500 * 0.05 = 2.5 per step, capped at 1
    const a = new LeggedAgent(new CTRNN(0), { ...defaultBody, maxTorque: 500 });
    a.reset(0, 0, false, new RandomState(1));
    a.stepManual(false, 1, 0, 0.1);
    expect(a.leg.omega).toBe(-1);
    expect(a.leg.angle).toBeCloseTo(Pi / 6 - 0.1, 12);
  });
});

describe('manual control (stepManual)', () => {
  const fresh = () => { const a = new LeggedAgent(); a.reset(0, 0, false, new RandomState(1)); return a; };

  it('foot down and pushing: the body speeds up by dt times the push, and the planted foot stays put', () => {
    // full push: force = MaxLegForce = 0.05; vx = 0.1 * 0.05 = 0.005, cx = 0.1 * 0.005 = 0.0005
    const a = fresh(), footX = a.leg.footX;
    a.stepManual(true, 1, 0, 0.1);
    expect(a.leg.footState).toBe(1);
    expect(a.vx).toBeCloseTo(0.005, 15);
    expect(a.cx).toBeCloseTo(0.0005, 15);
    expect(a.leg.footX).toBe(footX);
    // half the push next step: vx = 0.005 + 0.1 * 0.025
    a.stepManual(true, 0.5, 0, 0.1);
    expect(a.vx).toBeCloseTo(0.0075, 15);
    expect(a.leg.angle).toBeLessThan(Pi / 6);
  });

  it('foot up: the body stays where it is and the leg swings, backward for legBack and forward for legForward', () => {
    // torque = backwardForce - forwardForce = -0.05; omega = 0.1 * 0.5 * -0.05 = -0.0025, angle falls by 0.00025
    const a = fresh();
    a.stepManual(false, 1, 0, 0.1);
    expect(a.leg.footState).toBe(0);
    expect(a.cx).toBe(0);
    expect(a.vx).toBe(0);
    expect(a.leg.omega).toBeCloseTo(-0.0025, 15);
    expect(a.leg.angle).toBeCloseTo(Pi / 6 - 0.00025, 15);
    // swinging forward undoes it: omega back to 0
    a.stepManual(false, 0, 1, 0.1);
    expect(a.leg.omega).toBeCloseTo(0, 15);
  });

  it("driven with the CPG's own outputs, it walks exactly as the CPG does", () => {
    // Step reads the foot from neuron 1 (down above 0.5), the push from neuron 2 and the forward swing from neuron 3
    const cpg = new LeggedAgent(CTRNN.fromParams(beerCpg)), hand = fresh();
    cpg.reset(0, 0, false, new RandomState(1));
    for (let k = 0; k < 2000; k++) {
      cpg.step('cpg', 0.1);
      const o = cpg.nervousSystem.outputs;
      hand.stepManual(o[0] > 0.5, o[1], o[2], 0.1);
      if (hand.cx !== cpg.cx || hand.leg.angle !== cpg.leg.angle || hand.leg.footState !== cpg.leg.footState) throw new Error(`step ${k}: the hand-driven leg is at ${hand.cx}, the CPG at ${cpg.cx}`);
    }
    // the C++ trace's distance over the same 2000 steps
    expect(hand.cx).toBeCloseTo(walkerFixture('walkerCpg').cx[1999], 9);
  });
});

describe('leggedAgent.decode and evaluate', () => {
  const walkRun = { duration: 220, dt: 0.1, randomize: false, seed: 0 };
  // The genome of the C++ search fixtures: a 3-neuron CPG with the default ranges (decodeWalker in native/harness/fixtures.cpp)
  const fixtureEvo: WalkerEvoConfig = { spec: { controller: 'cpg', size: 3, ranges: defaultRanges }, run: walkRun, body: defaultBody };

  it.each(['searchWalkerGA', 'searchWalkerHillReEval', 'searchWalkerGACross'])('%s: evaluate gives the best C++ genome the fitness the C++ search gave it', (name) => {
    const f = ref[name] as SearchFixture;
    expect(leggedAgent.genomeSize(fixtureEvo)).toBe(f.vectorSize);
    expect(maxRelErr([leggedAgent.evaluate(Float64Array.from(f.bestVector), fixtureEvo, new RandomState(1))], [f.bestPerf])).toBeLessThan(1e-9);
  });

  it('decode puts each gene where the walker reads it: time constants, biases, gains if evolved, weights by source neuron, sensor weights', () => {
    const ranges: GenomeRanges = { tau: [1, 2], bias: [-3, 3], weight: [-5, 5], sensor: [-7, 7], gain: [0.5, 2] };
    const e: WalkerEvoConfig = { spec: { controller: 'sensor', size: 3, ranges }, run: { ...defaultRun, seed: 9 }, body: { ...defaultBody, legLength: 20 } };
    expect(leggedAgent.genomeSize(e)).toBe(21);
    const g = Float64Array.from({ length: 21 }, (_, k) => (k - 10) / 10.5); // 21 different genes in (-1, 1)
    const s = leggedAgent.decode(g, e);
    for (let i = 0; i < 3; i++) {
      expect(s.circuit.taus[i]).toBeCloseTo(1.5 + 0.5 * g[i], 12);
      expect(s.circuit.biases[i]).toBeCloseTo(3 * g[3 + i], 12);
      expect(s.circuit.gains[i]).toBeCloseTo(1.25 + 0.75 * g[6 + i], 12);
      expect(s.sensorWeights[i]).toBeCloseTo(7 * g[18 + i], 12);
    }
    // gene 9 + 3 i + j is the connection from neuron i to neuron j, as the circuit itself reads its weights
    const ns = CTRNN.fromParams(s.circuit);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) expect(ns.weight(i, j)).toBeCloseTo(5 * g[9 + 3 * i + j], 12);
    expect(s.controller).toBe('sensor');
    expect(s.body).toEqual(e.body);
    expect(s.run).toEqual(e.run);
    expect(s.run).not.toBe(e.run);

    // without evolved gains the weights follow the biases, and gains are 1; without a sensor there are no sensor genes
    const plain: WalkerEvoConfig = { ...e, spec: { controller: 'two', size: 2, ranges: { ...ranges, gain: undefined } } };
    expect(leggedAgent.genomeSize(plain)).toBe(8);
    const p = leggedAgent.decode(g.subarray(0, 8), plain);
    expect(p.circuit.gains).toEqual([1, 1]);
    expect(p.sensorWeights).toEqual([0, 0]);
    for (let k = 0; k < 4; k++) expect(p.circuit.weights[k]).toBeCloseTo(5 * g[4 + k], 12);
  });

  it('genome sizes: 2n + n² genes, n more for a sensor and n more for evolved gains; none for PerfectStep', () => {
    const size = (controller: ControllerKind, n: number, gain?: [number, number]) => leggedAgent.genomeSize({ ...fixtureEvo, spec: { controller, size: n, ranges: { ...defaultRanges, gain } } });
    expect(size('cpg', 5)).toBe(35);
    expect(size('sensor', 5)).toBe(40);
    expect(size('sensor', 3, [0.5, 2])).toBe(21);
    expect(size('one', 1)).toBe(3);
    expect(size('perfect', 0)).toBe(0);
  });

  it('evaluate(genome) is the average velocity of simulate(decode(genome)), from a fixed start and from a random one', () => {
    const rs = new RandomState(21);
    for (const [controller, n, randomize] of [['cpg', 3, false], ['sensor', 4, true], ['two', 2, true], ['one', 1, false]] as const) {
      const e: WalkerEvoConfig = { spec: { controller, size: n, ranges: { ...defaultRanges, gain: [0.5, 2] } }, run: { duration: 60, dt: 0.1, randomize, seed: 13 }, body: defaultBody };
      for (let trial = 0; trial < 3; trial++) {
        const g = Float64Array.from({ length: leggedAgent.genomeSize(e) }, () => rs.uniformRandom(-1, 1));
        const rec = leggedAgent.simulate(leggedAgent.decode(g, e));
        expect(leggedAgent.evaluate(g, e, new RandomState(e.run.seed))).toBe(rec.summary.avgVelocity);
        expect(rec.summary.avgVelocity).toBe(rec.channels.cx[rec.t.length - 1] / 60);
      }
    }
  });

  it('the evolution config follows the walker on screen; PerfectStep, which has nothing to evolve, gets a 5-neuron CPG', () => {
    const s = preset('sensor'), e = leggedAgent.defaultEvoConfig(s);
    expect(e.spec).toEqual({ controller: 'sensor', size: s.circuit.size, ranges: defaultRanges });
    expect(e.body).toEqual(s.body);
    expect(e.run.duration).toBe(220);
    const p = leggedAgent.defaultEvoConfig(leggedAgent.presets.map((q) => q.params()).find((q) => q.controller === 'perfect')!);
    expect(p.spec.controller).toBe('cpg');
    expect(p.spec.size).toBe(5);
    expect(leggedAgent.genomeSize(p)).toBe(35);
  });
});

describe('leggedAgent.inputSweep', () => {
  it('has a sweep only where the leg angle reaches the neurons', () => {
    for (const controller of ['cpg', 'two', 'perfect'] as const) expect(leggedAgent.inputSweep!({ ...leggedAgent.defaultParams(), controller })).toBeNull();
  });

  // an evolved 3-neuron walker with a sensor, the evolved 1-neuron walker, and Step1 on a 5-neuron circuit (only neuron 1 senses)
  const sensing: [string, () => WalkerState][] = [['sensor', () => preset('sensor')], ['one', () => preset('one')], ['one, 5 neurons', () => withController(leggedAgent.defaultParams(), 'one')]];
  it.each(sensing)('%s: the inputs it gives for a leg angle are the inputs the walker recorded at that angle', (_name, make) => {
    const s = make(), sweep = leggedAgent.inputSweep!(s)!, rec = leggedAgent.simulate(s);
    const angle = rec.channels[sweep.channel];
    let largest = 0;
    for (let k = 0; k + 1 < rec.t.length; k += 7) {
      // the step from sample k to k + 1 senses the angle of sample k
      const inputs = sweep.inputs(angle[k]);
      expect(inputs).toHaveLength(s.circuit.size);
      for (let i = 0; i < s.circuit.size; i++) { expect(rec.channels[`I${i + 1}`][k + 1]).toBeCloseTo(inputs[i], 12); largest = Math.max(largest, Math.abs(inputs[i])); }
    }
    expect(largest).toBeGreaterThan(1);
    // the sweep covers every angle the walker recorded (a planted leg is carried well past the backward swing limit)
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < angle.length; k++) { lo = Math.min(lo, angle[k]); hi = Math.max(hi, angle[k]); }
    expect(lo).toBeLessThan(s.body.backwardAngleLimit - 0.3);
    expect(sweep.range[0]).toBeLessThan(lo);
    expect(sweep.range[1]).toBeGreaterThan(hi);
  });
});

describe('where the leg can be (angleReach)', () => {
  it('is the swing limits in front, and behind, the angle at which the foot is the instability distance behind the joint', () => {
    const [back, front] = angleReach(defaultBody);
    expect(front).toBe(Pi / 6);
    // 20 behind a joint 12.5 up: atan(20 / 12.5) = 1.0122 rad, about 58 degrees
    expect(back).toBeCloseTo(-1.0122, 4);
    // A body that cannot be carried that far keeps its swing limit
    expect(angleReach({ ...defaultBody, instabilityDistance: 2 })[0]).toBe(defaultBody.backwardAngleLimit);
  });

  it('holds every angle recorded by the default walker and by every preset, and the drawn range is that reach', () => {
    for (const make of [() => leggedAgent.defaultParams(), ...leggedAgent.presets.map((p) => p.params)]) {
      const s = make(), rec = leggedAgent.simulate(s), angle = rec.channels.angle, [back, front] = angleReach(s.body);
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < angle.length; k++) { lo = Math.min(lo, angle[k]); hi = Math.max(hi, angle[k]); }
      expect(lo).toBeGreaterThanOrEqual(back);
      expect(hi).toBeLessThanOrEqual(front + 1e-12);
      // The planted leg does get most of the way there, so the swing limits alone would cut the trace off
      expect(lo).toBeLessThan(0.9 * back);
      expect(leggedAgent.channels(s).find((c) => c.key === 'angle')!.range).toEqual([back, front]);
    }
  });
});

describe('changing the circuit size and the controller', () => {
  it('resizeCircuit keeps the neurons that remain and adds blank ones (time constant and gain 1, no bias, no connections)', () => {
    const small = resizeCircuit(beerCpg, 3);
    expect(small.size).toBe(3);
    for (let i = 0; i < 3; i++) {
      expect(small.taus[i]).toBe(beerCpg.taus[i]);
      expect(small.biases[i]).toBe(beerCpg.biases[i]);
      expect(small.gains[i]).toBe(beerCpg.gains[i]);
      for (let j = 0; j < 3; j++) expect(small.weights[i * 3 + j]).toBe(beerCpg.weights[i * 5 + j]);
    }
    const big = resizeCircuit({ ...beerCpg, gains: [1, 2, 3, 4, 5] }, 7);
    expect(big.taus.slice(5)).toEqual([1, 1]);
    expect(big.biases.slice(5)).toEqual([0, 0]);
    expect(big.gains).toEqual([1, 2, 3, 4, 5, 1, 1]);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) expect(big.weights[i * 7 + j]).toBe(i < 5 && j < 5 ? beerCpg.weights[i * 5 + j] : 0);
    expect(resizeCircuit(resizeCircuit(beerCpg, 7), 5)).toEqual(beerCpg);
  });

  it('blank neurons added to a walker change nothing about its walk', () => {
    const s = leggedAgent.defaultParams();
    const grown = { ...s, circuit: resizeCircuit(s.circuit, 7), sensorWeights: new Array<number>(7).fill(0) };
    expect(leggedAgent.simulate(grown).summary.avgVelocity).toBe(leggedAgent.simulate(s).summary.avgVelocity);
  });

  it('each controller needs as many neurons as it reads: Step and the sensor variant 3, Step2 2, Step1 1, PerfectStep none', () => {
    // LeggedAgent.cpp: Step reads the foot, backward swing and forward swing from neurons 1-3, Step2 from 1-2,
    // Step1 from neuron 1. With one neuron fewer a force is read from a neuron that is not there.
    const finite = (controller: ControllerKind, n: number) => {
      const rec = simulateWalker({ controller, circuit: blankCircuit(n), sensorWeights: new Array<number>(n).fill(0), body: defaultBody }, { ...defaultRun, duration: 5 });
      return Object.values(rec.channels).every((ch) => ch.every((v) => Number.isFinite(v)));
    };
    expect(minNeurons).toEqual({ cpg: 3, sensor: 3, two: 2, one: 1, perfect: 0 });
    for (const controller of ['cpg', 'sensor', 'two', 'one', 'perfect'] as const) {
      expect(finite(controller, minNeurons[controller]), controller).toBe(true);
      if (minNeurons[controller] > 0) expect(finite(controller, minNeurons[controller] - 1), `${controller} with one neuron fewer`).toBe(false);
    }
  });

  it('withController grows a circuit that is too small for the new controller, keeps one that is large enough, and empties it for PerfectStep', () => {
    const two = preset('two');
    const asCpg = withController(two, 'cpg');
    expect(asCpg.controller).toBe('cpg');
    expect(asCpg.circuit).toEqual(resizeCircuit(two.circuit, 3));
    expect(asCpg.sensorWeights).toEqual([0, 0, 0]);
    expect(asCpg.run).toEqual(two.run);

    const five = { ...leggedAgent.defaultParams(), sensorWeights: [1, 2, 3, 4, 5] };
    for (const kind of ['cpg', 'sensor', 'two', 'one'] as const) {
      const s = withController(five, kind);
      expect(s.controller).toBe(kind);
      expect(s.circuit).toBe(five.circuit);
      expect(s.sensorWeights).toEqual([1, 2, 3, 4, 5]);
    }
    const one = withController(preset('one'), 'sensor');
    expect(one.circuit.size).toBe(3);
    expect(one.circuit.taus[0]).toBe(preset('one').circuit.taus[0]);
    expect(one.circuit.weights[0]).toBe(preset('one').circuit.weights[0]);

    const perfect = withController(five, 'perfect');
    expect(perfect.circuit.size).toBe(0);
    expect(perfect.sensorWeights).toEqual([]);
    // and every result can be simulated
    for (const s of [asCpg, one, perfect]) expect(Number.isFinite(leggedAgent.simulate({ ...s, run: { ...s.run, duration: 5 } }).summary.avgVelocity)).toBe(true);
  });
});

describe('the evolution demo of the walking explorable (evolveWalkerDemo)', () => {
  it('each snapshot stores the best walker so far and the speed that walker walks at', async () => {
    const d = await evolveWalkerDemo({ seed: 3, gens: 6, pop: 12, size: 3 });
    expect(d.snapshots.map((s) => s.gen)).toEqual([0, 1, 2, 3, 5, 6]);
    for (const s of d.snapshots) {
      const speed = evaluateWalker(s.params, defaultRun, new RandomState(1));
      expect(speed).toBeGreaterThan(0);
      expect(s.fitness).toBe(speed);
      expect(s.fitness).toBe(d.best[s.gen]);
    }
    for (let g = 1; g < d.best.length; g++) expect(d.best[g]).toBeGreaterThanOrEqual(d.best[g - 1]);
  });
});
