// The model of Di Paolo (2000), "Homeostatic adaptation to inversion of the visual field and other sensorimotor
// disruptions", on hand-computable cases. No code was published, so there is no fixture: these tests pin the
// paper's equations and the choices recorded in docs/PLAN.md.
import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import { BODY_RADIUS, bodyVelocity, lightAtSensor, moveBody, SENSOR_ANGLE, sensorLight, type Pose } from '../src/sim/agents/phototaxis/body';
import { damping, directionalDamping, DT, facilitation, PlasticNetwork, ruleTerm, threshold, weightRate, type PlasticNetParams } from '../src/sim/agents/phototaxis/network';
import { defaultEval, defaultWorld, drawSeed, fitnessTerms, GAIN_NEURON, ML, MR, PhotoSim, robotFitness, runEvaluation, SL, SR, type RobotParams, type SourceSummary, type WorldConfig } from '../src/sim/agents/phototaxis/model';
import { decodeGenotype, encodeRobot, gainFromGene, GENE, genotypeFromSearch, randomGenotype, REAL_GENES, realGeneLabels, RULE_GENES, SEARCH_GENES, searchFromGenotype } from '../src/sim/agents/phototaxis/genome';
import { defaultGA, linearRankPick, NO_MUTATION, PhotoGA, recombine, ruleMutate, vectorMutate, type GAEvaluator } from '../src/sim/agents/phototaxis/ga';
import { firstMostlyApproached, firstSustained, heldFraction, isApproached, runLifetime } from '../src/sim/agents/phototaxis/experiments';
import { agentModules } from '../src/sim/agents/registry';
import { phototaxisAgent, type PhotoRecording, type PhotoState } from '../src/sim/agents/phototaxis';

const N = 8;
/** A network with every parameter given by a function of the connection or neuron. */
function net(o: { w?: (from: number, to: number) => number; eta?: (from: number, to: number) => number; rule?: (from: number, to: number) => number; tau?: number; bias?: (i: number) => number } = {}): PlasticNetParams {
  const at = (f: ((from: number, to: number) => number) | undefined, d: number) => Array.from({ length: N * N }, (_, k) => (f ? f(Math.floor(k / N), k % N) : d));
  return { size: N, taus: new Array(N).fill(o.tau ?? 1), biases: Array.from({ length: N }, (_, i) => o.bias?.(i) ?? 0), weights: at(o.w, 0), etas: at(o.eta, 0), rules: at(o.rule, 3) };
}
const robot = (n: PlasticNetParams, motorGain = 1, sensorGain = 1): RobotParams => ({ net: n, motorGain, sensorGain, gainMode: 'genetic' });
const quiet: WorldConfig = { ...defaultWorld, sensorNoiseMean: 0, sensorNoiseRange: 0, motorNoiseRange: 0, sensorJitter: 0 };

describe('plastic facilitation p (Figure 2)', () => {
  it('is zero inside the bounds, +-1 beyond +-4, and linear in between', () => {
    for (const x of [-2, -1.3, 0, 0.7, 2]) expect(facilitation(x)).toBe(0);
    for (const x of [4, 5, 8, 100]) { expect(facilitation(x)).toBe(1); expect(facilitation(-x)).toBe(-1); }
    expect(facilitation(3)).toBeCloseTo(0.5, 12);
    expect(facilitation(2.5)).toBeCloseTo(0.25, 12);
    expect(facilitation(-3)).toBeCloseTo(-0.5, 12);
    expect(facilitation(-3.9)).toBeCloseTo(-0.95, 12);
  });

  it('the bounds are firing rates 0.119 and 0.881, as the paper says', () => {
    const z = (x: number) => 1 / (1 + Math.exp(-x));
    expect(z(-2)).toBeCloseTo(0.119, 3);
    expect(z(2)).toBeCloseTo(0.881, 3);
  });

  it('the network keeps z and p in step with y + b', () => {
    const n = new PlasticNetwork(net({ bias: (i) => i - 3 }));
    n.y.set([0, 0, 0, 0, 0, 2.5, 2, 0]);
    n.refresh();
    // y + b = -3, -2, -1, 0, 1, 4.5, 5, 4
    expect(Array.from(n.p)).toEqual([-0.5, 0, 0, 0, 0, 1, 1, 1]);
    expect(n.z[3]).toBe(0.5);
    expect(n.homeostaticCount()).toBe(4);
  });
});

describe('plastic rules', () => {
  it('thresholds: z0 is 0 at w = -8, 0.5 at w = 0 and 1 at w = +8', () => {
    expect(threshold(-8)).toBe(0);
    expect(threshold(0)).toBe(0.5);
    expect(threshold(8)).toBe(1);
    expect(threshold(4)).toBe(0.75);
  });

  it('R0 is Hebbian or anti-Hebbian with the sign of eta * p', () => {
    expect(ruleTerm(0, 0.8, 0.5, 0)).toBeCloseTo(0.4, 12);
    expect(weightRate(0, 0.5, 1, 0.8, 0.5, 0)).toBeCloseTo(0.2, 12);
    expect(weightRate(0, 0.5, -1, 0.8, 0.5, 0)).toBeCloseTo(-0.2, 12);
    expect(weightRate(0, -0.5, 1, 0.8, 0.5, 0)).toBeCloseTo(-0.2, 12);
  });

  it('R1 changes sign where the presynaptic rate crosses the threshold; R2 where the postsynaptic rate does', () => {
    // w = 4: z0 = 0.75, delta = 0.5
    expect(ruleTerm(1, 0.9, 0.6, 4)).toBeCloseTo(0.15 * 0.6, 12);
    expect(ruleTerm(1, 0.5, 0.6, 4)).toBeCloseTo(-0.25 * 0.6, 12);
    expect(ruleTerm(1, 0.75, 0.6, 4)).toBeCloseTo(0, 12);
    expect(ruleTerm(2, 0.6, 0.9, 4)).toBeCloseTo(0.6 * 0.15, 12);
    expect(ruleTerm(2, 0.6, 0.5, 4)).toBeCloseTo(-0.6 * 0.25, 12);
    expect(ruleTerm(2, 0.6, 0.75, 4)).toBeCloseTo(0, 12);
    expect(weightRate(2, 0.9, 1, 0.6, 0.9, 4)).toBeCloseTo(0.5 * 0.9 * 0.6 * 0.15, 12);
  });

  it('R3 never changes the weight, and nothing changes without facilitation', () => {
    expect(weightRate(3, 0.9, 1, 1, 1, 0)).toBe(0);
    for (const rule of [0, 1, 2]) expect(weightRate(rule, 0.9, 0, 0.7, 0.7, 1)).toBe(0);
  });

  it('damping: 1 at w = 0, linear in |w|, 0 at the limits (a weight at a limit stays there)', () => {
    expect(damping(0)).toBe(1);
    expect(damping(4)).toBe(0.5);
    expect(damping(-6)).toBe(0.25);
    expect(damping(8)).toBe(0);
    expect(damping(-8)).toBe(0);
    for (const rule of [0, 1, 2]) for (const w of [-8, 8]) expect(Math.abs(weightRate(rule, 0.9, 1, 0.9, 0.9, w))).toBe(0);
    // the optional knee: full rate up to knee * 8, then linear to 0
    expect(damping(4, 0.5)).toBe(1);
    expect(damping(6, 0.5)).toBe(0.5);
  });

  it('a network step applies dw = dt * delta * eta * p * term to every incoming weight of a neuron out of bounds', () => {
    const rule = (from: number, to: number) => (from + to) % 4, eta = (from: number, to: number) => 0.9 - 0.2 * from - 0.1 * to;
    const w = (from: number, to: number) => from - to;
    const n = new PlasticNetwork(net({ w, eta, rule, bias: (i) => (i === 1 ? 3 : i === 4 ? -3.5 : i === 6 ? 5 : 0) }));
    const z = Array.from(n.z), p = Array.from(n.p);
    expect(p).toEqual([0, 0.5, 0, 0, -0.75, 0, 1, 0]);
    n.step(DT);
    for (let from = 0; from < N; from++) for (let to = 0; to < N; to++)
      expect(n.w[from * N + to]).toBeCloseTo(w(from, to) + DT * weightRate(rule(from, to), eta(from, to), p[to], z[from], z[to], w(from, to)), 12);
    // only the weights into neurons 1, 4 and 6 moved
    for (let from = 0; from < N; from++) for (const to of [0, 2, 3, 5, 7]) expect(n.w[from * N + to]).toBe(w(from, to));
  });

  it('weights never leave [-8, 8], and the plasticity switch freezes them', () => {
    const n = new PlasticNetwork(net({ w: () => 7.9, eta: () => 0.9, rule: () => 0, bias: () => 3 }));
    for (let k = 0; k < 5000; k++) n.step(DT);
    for (const w of n.w) { expect(w).toBeLessThanOrEqual(8); expect(w).toBeGreaterThan(7.9); }
    const f = new PlasticNetwork(net({ w: () => 1, eta: () => 0.9, rule: () => 0, bias: () => 3 }));
    f.plastic = false;
    for (let k = 0; k < 100; k++) f.step(DT);
    expect(Array.from(f.w)).toEqual(new Array(64).fill(1));
  });

  it('an Euler step of the potentials: tau dy/dt = -y + sum_j w_ji z_j + I', () => {
    const n = new PlasticNetwork(net({ w: (from, to) => (from === 2 && to === 0 ? 4 : 0), tau: 2 }));
    n.input[2] = 1;
    n.step(DT);
    // z was 0.5 everywhere: neuron 0 gets 4 * 0.5, neuron 2 gets its input
    expect(n.y[0]).toBeCloseTo((DT * 2) / 2, 12);
    expect(n.y[2]).toBeCloseTo((DT * 1) / 2, 12);
    expect(n.y[1]).toBe(0);
  });
});

describe('directional damping (Di Paolo 2003, an option)', () => {
  it('falls from 1 at the bottom to 0 at the top when raising a weight, the other way when lowering it', () => {
    expect(directionalDamping(-8, 1)).toBe(1);
    expect(directionalDamping(8, 1)).toBe(0);
    expect(directionalDamping(0, 1)).toBe(0.5);
    expect(directionalDamping(8, -1)).toBe(1);
    expect(directionalDamping(-8, -1)).toBe(0);
  });

  it('in the network: a weight at the top limit, pushed down, moves; pushed up, stays', () => {
    const mk = (eta: number) => {
      const p = new PlasticNetwork({ size: 2, taus: [1, 1], biases: [0, 0], weights: [0, 8, 0, 0], etas: [0, eta, 0, 0], rules: [3, 0, 3, 3] });
      p.directional = true; p.y[1] = 5; p.y[0] = 5; p.z[1] = 1 / (1 + Math.exp(-5)); p.z[0] = p.z[1]; p.p[1] = 1;
      p.step(DT); return p.w[1];
    };
    expect(mk(0.5)).toBe(8);
    expect(mk(-0.5)).toBeLessThan(8);
  });
});

describe('body', () => {
  it('equal motor velocities give a straight line; opposite ones a turn on the spot', () => {
    const p: Pose = { x: 0, y: 0, heading: Math.PI / 2 };
    for (let k = 0; k < 10; k++) moveBody(p, 2, 2, DT);
    expect(p.x).toBeCloseTo(0, 12);
    expect(p.y).toBeCloseTo(4, 12);
    expect(p.heading).toBe(Math.PI / 2);
    // angular speed = (difference of tangential velocities) / body diameter
    expect(bodyVelocity(-1, 1)).toEqual({ v: 0, omega: 2 / (2 * BODY_RADIUS) });
    for (let k = 0; k < 10; k++) moveBody(p, -1, 1, DT);
    expect(p.x).toBeCloseTo(0, 12);
    expect(p.y).toBeCloseTo(4, 12);
    expect(p.heading).toBeCloseTo(Math.PI / 2 + 2 * 0.25, 12);
  });

  it('a faster right motor turns the robot to its left, around a centre on its left', () => {
    // v = 1.5, omega = 1/8: a circle of radius 12 around (0, 12)
    const p: Pose = { x: 0, y: 0, heading: 0 };
    const steps = Math.round((2 * Math.PI * 8) / 0.001 / 4);
    for (let k = 0; k < steps; k++) moveBody(p, 1, 2, 0.001);
    expect(p.heading).toBeCloseTo(Math.PI / 2, 3);
    expect(p.x).toBeCloseTo(12, 1);
    expect(p.y).toBeCloseTo(12, 1);
  });

  it('light falls off with the square of the distance from sensor to source', () => {
    expect(lightAtSensor(0, 0, 1, 0, 10, 0, 1000)).toBeCloseTo(10, 12);
    expect(lightAtSensor(0, 0, 1, 0, 20, 0, 1000)).toBeCloseTo(2.5, 12);
    expect(lightAtSensor(0, 0, 1, 0, 30, 40, 1000)).toBeCloseTo(0.4, 12);
    // the distance is measured from the sensor on the rim, not from the body's centre
    const pose: Pose = { x: 0, y: 0, heading: 0 };
    expect(sensorLight(pose, 0, 14, 0, 500)).toBeCloseTo(5, 12);
  });

  it('the body shadows a sensor exactly when the source is behind the tangent at the sensor', () => {
    const pose: Pose = { x: 0, y: 0, heading: 0 };
    // left sensor at +60 degrees: sees a source ahead-left, not one to the right or behind
    const at = (deg: number) => sensorLight(pose, SENSOR_ANGLE, 100 * Math.cos((deg * Math.PI) / 180), 100 * Math.sin((deg * Math.PI) / 180), 1000);
    for (const deg of [-25, 0, 60, 120, 145]) expect(at(deg)).toBeGreaterThan(0);
    for (const deg of [-35, -90, 155, 180, 240]) expect(at(deg)).toBe(0);
    // a source straight ahead lights both sensors equally; one at 90 degrees left lights only the left sensor
    expect(sensorLight(pose, -SENSOR_ANGLE, 100, 0, 1000)).toBeCloseTo(at(0), 12);
    expect(sensorLight(pose, -SENSOR_ANGLE, 0, 100, 1000)).toBe(0);
    // a source underneath the body lights neither
    expect(sensorLight(pose, SENSOR_ANGLE, 1, 1, 1000)).toBe(0);
    expect(sensorLight(pose, -SENSOR_ANGLE, 1, 1, 1000)).toBe(0);
  });
});

describe('robot in the world', () => {
  /** A sim with one source placed by hand. */
  function simWith(r: RobotParams, sx: number, sy: number, world = quiet): PhotoSim {
    const s = new PhotoSim(r, world, 1);
    s.x = 0; s.y = 0; s.heading = 0; s.sensorOffset = 0;
    s.nextSource();
    s.sx = sx; s.sy = sy; s.intensity = 1000;
    return s;
  }

  it('sensory neurons receive gain * light at their own sensor; the swap exchanges the two', () => {
    const r = robot(net(), 1, 0.5);
    const s = simWith(r, 0, 50);
    s.step();
    const left = 1000 / ((4 * Math.cos(SENSOR_ANGLE)) ** 2 + (50 - 4 * Math.sin(SENSOR_ANGLE)) ** 2);
    expect(s.lightL).toBeCloseTo(left, 12);
    expect(s.lightR).toBe(0);
    expect(s.net.input[SL]).toBeCloseTo(0.5 * left, 12);
    expect(s.net.input[SR]).toBe(0);
    const t = simWith(r, 0, 50);
    t.swapped = true;
    t.step();
    expect(t.lightL).toBeCloseTo(left, 12);
    expect(t.net.input[SL]).toBe(0);
    expect(t.net.input[SR]).toBeCloseTo(0.5 * left, 12);
  });

  it('swapping the sensors is the same as mirroring the source in the body midline', () => {
    const r = robot(net());
    const a = simWith(r, 30, 20), b = simWith(r, 30, -20);
    a.swapped = true;
    a.step(); b.step();
    expect(a.net.input[SL]).toBeCloseTo(b.net.input[SL], 12);
    expect(a.net.input[SR]).toBeCloseTo(b.net.input[SR], 12);
  });

  it('motor velocity is gain * (2z - 1): a silent network stands still, biased motor neurons drive straight', () => {
    const still = simWith(robot(net(), 3), 50, 0);
    for (let k = 0; k < 20; k++) still.step();
    expect([still.x, still.y, still.heading]).toEqual([0, 0, 0]);
    // z = sigma(1) on both motors, time constant long enough that y stays put: v = 3 * (2 sigma(1) - 1)
    const go = simWith(robot(net({ bias: (i) => (i === ML || i === MR ? 1 : 0) }), 3), 50, 0);
    go.step();
    const v = 3 * (2 / (1 + Math.exp(-1)) - 1);
    expect(go.vL).toBeCloseTo(v, 12);
    expect(go.vR).toBeCloseTo(v, 12);
    expect(go.x).toBeCloseTo(DT * v, 12);
    expect(go.y).toBe(0);
  });

  it('gain disruptions scale one motor or one sensory neuron', () => {
    const r = robot(net({ bias: (i) => (i === ML || i === MR ? 1 : 0) }), 3, 2);
    const a = simWith(r, 50, 10), b = simWith(r, 50, 10);
    b.motorFactor = [1, 0.6];
    b.sensorFactor = [0.25, 1];
    a.step(); b.step();
    expect(b.vL).toBeCloseTo(a.vL, 12);
    expect(b.vR).toBeCloseTo(0.6 * a.vR, 12);
    expect(b.inL).toBeCloseTo(0.25 * a.inL, 12);
    expect(b.inR).toBeCloseTo(a.inR, 12);
  });

  it('the source summary reports the mean distance over the presentation and over its second half', () => {
    // constant speed straight at a far source: the distance falls linearly
    const go = simWith(robot(net({ bias: (i) => (i === ML || i === MR ? 1 : 0) }), 0.05), 5000, 0);
    const n = go.sourceSteps, v = 0.05 * (2 / (1 + Math.exp(-1)) - 1);
    while (!go.sourceDone()) go.step();
    const sum = go.summary();
    const d = (k: number) => 5000 - v * 0.2 * k;
    let all = 0, late = 0, m = 0;
    for (let k = 0; k < n; k++) { all += d(k); if (2 * k >= n) { late += d(k); m++; } }
    expect(sum.meanDist).toBeCloseTo(all / n, 6);
    expect(sum.lateDist).toBeCloseTo(late / m, 6);
    expect(sum.lateDist).toBeLessThan(sum.meanDist);
    expect(sum.df).toBeCloseTo(d(n), 6);
  });

  it('regulated sensor gain: neuron 5 sets both sensor gains, 0.01 * 1000^z, in place of the genetic gain', () => {
    for (const bias of [-3, 0, 2]) {
      const r: RobotParams = { ...robot(net({ bias: (i) => (i === GAIN_NEURON ? bias : 0) }), 1, 7), gainMode: 'regulated' };
      const s = simWith(r, 50, 0);
      s.step();
      const z = 1 / (1 + Math.exp(-bias)), gain = 0.01 * 1000 ** z;
      expect(s.inL).toBeCloseTo(gain * s.lightL, 12);
      expect(s.inR).toBeCloseTo(gain * s.lightR, 12);
    }
    // z = 0.5 gives the geometric middle of the range
    expect(0.01 * 1000 ** 0.5).toBeCloseTo(Math.sqrt(0.01 * 10), 12);
    // the linear reading: 0.01 + 9.99 z
    const lin = simWith({ ...robot(net({ bias: (i) => (i === GAIN_NEURON ? 1 : 0) }), 1, 7), gainMode: 'regulated-linear' }, 50, 0);
    lin.step();
    expect(lin.inL).toBeCloseTo((0.01 + 9.99 / (1 + Math.exp(-1))) * lin.lightL, 12);
  });

  it('noise: sensor noise is uniform on [0, 0.5] (mean 0.25, range 0.25), motor noise on [-0.25, 0.25]', () => {
    const s = new PhotoSim(robot(net(), 1, 1), { ...defaultWorld, intensity: [0, 0] }, 3);
    s.nextSource();
    let sMin = 1, sMax = -1, sSum = 0, mMin = 1, mMax = -1, mSum = 0;
    const n = 20000;
    for (let k = 0; k < n; k++) {
      s.x = 0; s.y = 0; s.heading = 0; s.net.y.fill(0); s.net.refresh();
      s.step();
      sMin = Math.min(sMin, s.inL, s.inR); sMax = Math.max(sMax, s.inL, s.inR); sSum += s.inL;
      mMin = Math.min(mMin, s.vL, s.vR); mMax = Math.max(mMax, s.vL, s.vR); mSum += s.vR;
    }
    expect(sMin).toBeGreaterThanOrEqual(0); expect(sMin).toBeLessThan(0.01);
    expect(sMax).toBeLessThanOrEqual(0.5); expect(sMax).toBeGreaterThan(0.49);
    expect(sSum / n).toBeCloseTo(0.25, 2);
    expect(mMin).toBeGreaterThanOrEqual(-0.25); expect(mMin).toBeLessThan(-0.24);
    expect(mMax).toBeLessThanOrEqual(0.25); expect(mMax).toBeGreaterThan(0.24);
    expect(mSum / n).toBeCloseTo(0, 2);
  });

  it('sources: 50-100 away from the robot, intensity 500-1500, lasting 0.75 T to 1.25 T; the sensor pair is offset by at most 5 degrees', () => {
    const offsets: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const s = new PhotoSim(robot(net({ bias: (i) => (i === ML ? 1 : 0) }), 2), defaultWorld, seed);
      offsets.push(s.sensorOffset);
      for (let k = 0; k < 4; k++) {
        const r = s.runSource();
        expect(r.di).toBeGreaterThanOrEqual(50); expect(r.di).toBeLessThanOrEqual(100);
        expect(r.intensity).toBeGreaterThanOrEqual(500); expect(r.intensity).toBeLessThanOrEqual(1500);
        expect(r.duration).toBeGreaterThanOrEqual(300 - 0.2); expect(r.duration).toBeLessThanOrEqual(500 + 0.2);
      }
    }
    const deg = offsets.map((o) => (o * 180) / Math.PI);
    expect(Math.min(...deg)).toBeGreaterThanOrEqual(-5); expect(Math.max(...deg)).toBeLessThanOrEqual(5);
    expect(Math.max(...deg) - Math.min(...deg)).toBeGreaterThan(7);
  });

  it('is deterministic given the seed, and the sequence of sources does not depend on what the robot does', () => {
    const rs = new RandomState(5);
    const a = decodeGenotype(randomGenotype(rs, 4)), b = decodeGenotype(randomGenotype(rs, 4));
    const cfg = { ...defaultEval, sources: 3 };
    expect(runEvaluation(a, cfg, 11)).toEqual(runEvaluation(a, cfg, 11));
    const ea = runEvaluation(a, cfg, 11), eb = runEvaluation(b, cfg, 11);
    expect(ea.sources.map((s) => [s.duration, s.intensity])).toEqual(eb.sources.map((s) => [s.duration, s.intensity]));
    expect(ea.fitness).not.toBe(eb.fitness);
    expect(robotFitness(a, cfg, new RandomState(3))).toEqual(robotFitness(a, cfg, new RandomState(3)));
  });
});

describe('fitness (section 4.3)', () => {
  const src = (di: number, df: number, near: number, homeo: number, duration: number): SourceSummary => ({ index: 0, t0: 0, duration, intensity: 1000, di, df, near, homeo, meanDist: 0, lateDist: 0, weightSpeed: 0 });

  it('F_D is 1 - Df/Di per source (0 when the robot ends farther away), averaged; F_P and F_H are time-weighted', () => {
    const t = fitnessTerms([src(100, 25, 0.5, 1, 300), src(80, 160, 0, 0.5, 500)], { fd: 0.21, fp: 0.64, fh: 0.15 });
    expect(t.fd).toBeCloseTo((0.75 + 0) / 2, 12);
    expect(t.fp).toBeCloseTo((0.5 * 300) / 800, 12);
    expect(t.fh).toBeCloseTo((300 + 250) / 800, 12);
    expect(t.fitness).toBeCloseTo(0.21 * t.fd + 0.64 * t.fp + 0.15 * t.fh, 12);
  });

  it('a robot that does not move and stays in bounds scores F_H = 1 and nothing else', () => {
    const e = runEvaluation(robot(net(), 0.01, 0.01), defaultEval, 4);
    expect(e.fh).toBe(1);
    expect(e.fp).toBe(0);
    expect(e.fd).toBeLessThan(0.02);
  });

  it('fitness of a robot is the mean over evaluations minus 20% of their standard deviation', () => {
    const r = decodeGenotype(randomGenotype(new RandomState(9), 4));
    const cfg = { ...defaultEval, sources: 2, evaluations: 4 };
    const f = robotFitness(r, cfg, new RandomState(21));
    const rs = new RandomState(21);
    const each = [0, 1, 2, 3].map(() => runEvaluation(r, cfg, 1 + Math.floor(rs.ran1() * 2147483645)).fitness);
    const mean = each.reduce((a, b) => a + b) / 4, std = Math.sqrt(each.reduce((a, b) => a + (b - mean) ** 2, 0) / 4);
    expect(f.mean).toBeCloseTo(mean, 12);
    expect(f.std).toBeCloseTo(std, 10);
    expect(f.fitness).toBeCloseTo(mean - 0.2 * std, 10);
  });
});

describe('weights carried between evaluations (optional reading)', () => {
  it('an evaluation returns its final weights; carried, they start the next evaluation', () => {
    const rs = new RandomState(8);
    const plasticRobot = decodeGenotype(randomGenotype(rs, 4)), cfg = { ...defaultEval, evaluations: 3 };
    const fixed: RobotParams = { ...plasticRobot, net: { ...plasticRobot.net, rules: new Array(64).fill(3) } };
    // without plasticity nothing is carried: same fitness either way, and the final weights are the genetic ones
    expect(Array.from(runEvaluation(fixed, cfg, 5).endWeights)).toEqual(Array.from(fixed.net.weights));
    expect(robotFitness(fixed, { ...cfg, carryWeights: true }, new RandomState(3))).toEqual(robotFitness(fixed, cfg, new RandomState(3)));
    // with plasticity the first evaluation is the same and the later ones start where the previous one ended
    const first = runEvaluation(plasticRobot, cfg, 5);
    expect(Array.from(first.endWeights)).not.toEqual(Array.from(plasticRobot.net.weights));
    const second = runEvaluation(plasticRobot, cfg, 6, first.endWeights), fresh = runEvaluation(plasticRobot, cfg, 6);
    expect(second.sources[0].di).toBe(fresh.sources[0].di);
    expect(Array.from(second.endWeights)).not.toEqual(Array.from(fresh.endWeights));
    const seeds = new RandomState(3), s1 = drawSeed(seeds), s2 = drawSeed(seeds), s3 = drawSeed(seeds);
    const e1 = runEvaluation(plasticRobot, cfg, s1), e2 = runEvaluation(plasticRobot, cfg, s2, e1.endWeights), e3 = runEvaluation(plasticRobot, cfg, s3, e2.endWeights);
    const f = robotFitness(plasticRobot, { ...cfg, carryWeights: true }, new RandomState(3));
    expect(f.mean).toBeCloseTo((e1.fitness + e2.fitness + e3.fitness) / 3, 12);
  });
});

describe('genotype', () => {
  it('has 146 real genes and 64 rule genes, scaled linearly (gains exponentially)', () => {
    expect(REAL_GENES).toBe(146);
    expect(RULE_GENES).toBe(64);
    expect(realGeneLabels()).toHaveLength(146);
    const lo = decodeGenotype({ real: new Array(146).fill(0), rules: new Array(64).fill(2) });
    const hi = decodeGenotype({ real: new Array(146).fill(1), rules: new Array(64).fill(0) });
    const mid = decodeGenotype({ real: new Array(146).fill(0.5), rules: new Array(64).fill(1) });
    expect([lo.net.weights[5], lo.net.etas[5], lo.net.taus[5], lo.net.biases[5], lo.motorGain, lo.sensorGain]).toEqual([-8, -0.9, 0.4, -3, 0.01, 0.01]);
    expect([hi.net.weights[5], hi.net.etas[5], hi.net.taus[5], hi.net.biases[5]]).toEqual([8, 0.9, 4, 3]);
    expect(hi.motorGain).toBeCloseTo(10, 12);
    expect([mid.net.weights[5], mid.net.etas[5], mid.net.taus[5], mid.net.biases[5]]).toEqual([0, 0, 2.2, 0]);
    expect(mid.motorGain).toBeCloseTo(Math.sqrt(0.1), 12);
    expect(gainFromGene(1 / 3)).toBeCloseTo(0.1, 12);
    expect(lo.net.rules[7]).toBe(2);
  });

  it('weights are indexed from * 8 + to, and encoding inverts decoding', () => {
    const g = randomGenotype(new RandomState(2), 4);
    const r = decodeGenotype(g);
    expect(r.net.weights[3 * 8 + 0]).toBeCloseTo(-8 + 16 * g.real[GENE.weights + 24], 12);
    expect(realGeneLabels()[24]).toBe('w SR→ML');
    const back = encodeRobot(r);
    back.real.forEach((x, k) => expect(x).toBeCloseTo(g.real[k], 12));
    expect(back.rules).toEqual(g.rules);
  });

  it('the site search vector (210 values in [-1, 1]) maps onto the genotype, rules from equal intervals', () => {
    expect(SEARCH_GENES).toBe(210);
    const g = randomGenotype(new RandomState(4), 4);
    const back = genotypeFromSearch(searchFromGenotype(g));
    back.real.forEach((x, k) => expect(x).toBeCloseTo(g.real[k], 12));
    expect(back.rules).toEqual(g.rules);
    const v = new Array(210).fill(0);
    v[146] = -1; v[147] = -0.51; v[148] = -0.49; v[149] = 0.49; v[150] = 0.51; v[151] = 1;
    expect(genotypeFromSearch(v).rules.slice(0, 6)).toEqual([0, 0, 1, 2, 3, 3]);
    expect(genotypeFromSearch(v, 3).rules.slice(0, 6)).toEqual([0, 0, 0, 2, 2, 2]);
  });
});

describe('genetic algorithm', () => {
  it('linear ranking: the best is picked twice as often as the average, the worst never (bias 2)', () => {
    const n = 60, counts = new Array(n).fill(0), rs = new RandomState(1), draws = 200000;
    for (let k = 0; k < draws; k++) counts[linearRankPick(rs.ran1(), n, 2)]++;
    expect((counts[0] * n) / draws).toBeCloseTo(2, 1);
    expect((counts[30] * n) / draws).toBeCloseTo(1 - 1 / 59, 1);
    expect(counts[59]).toBe(0);
  });

  it('vector mutation adds one random vector and leaves a component alone if it would leave [0, 1]', () => {
    const rs = new RandomState(8), real = new Array(146).fill(0.5);
    real[0] = 0; real[1] = 1; real[2] = 0.0001; real[3] = 0.9999;
    const before = real.slice();
    vectorMutate(real, 0.5, rs);
    const d = real.map((x, k) => x - before[k]);
    for (const x of real) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); }
    // at least one of each pair of edge genes was pushed outward and kept its value
    expect(d.slice(0, 4).filter((x) => x === 0).length).toBeGreaterThanOrEqual(1);
    expect(d.filter((x) => x !== 0).length).toBeGreaterThan(140);
    expect(Math.hypot(...d)).toBeLessThan(2);
  });

  it('point mutation moves a rule to one of the other alleles; the default rates leave 70% of children unmutated', () => {
    const rs = new RandomState(3);
    const seen = new Set<number>();
    for (let k = 0; k < 400; k++) { const r = [1]; ruleMutate(r, 1, 4, rs); expect(r[0]).not.toBe(1); seen.add(r[0]); }
    expect([...seen].sort()).toEqual([0, 2, 3]);
    for (let k = 0; k < 200; k++) { const r = [1]; ruleMutate(r, 1, 3, rs); expect([0, 2]).toContain(r[0]); }
    expect((1 - defaultGA.vectorMutationProbability) * (1 - defaultGA.ruleMutationRate) ** 64).toBeCloseTo(NO_MUTATION, 12);
  });

  it('uniform recombination takes every gene from one of the two parents', () => {
    const rs = new RandomState(6), a = randomGenotype(rs, 4), b = randomGenotype(rs, 4);
    const c = recombine(a, b, rs);
    let fromA = 0;
    c.real.forEach((x, k) => { expect(x === a.real[k] || x === b.real[k]).toBe(true); if (x === a.real[k]) fromA++; });
    expect(fromA).toBeGreaterThan(50); expect(fromA).toBeLessThan(96);
    c.rules.forEach((x, k) => expect(x === a.rules[k] || x === b.rules[k]).toBe(true));
  });

  it('is steady state with elitism, deterministic, and resumes exactly from a snapshot', async () => {
    // A stand-in fitness: the mean of the first ten genes
    const evaluator: GAEvaluator = async (jobs) => jobs.map((j) => { const f = j.real.slice(0, 10).reduce((a, b) => a + b) / 10; return { fitness: f, mean: f, std: 0, fd: 0, fp: 0, fh: 0 }; });
    const cfg = { ...defaultGA, populationSize: 20, batch: 4, seed: 5 };
    const a = await PhotoGA.create(cfg, evaluator);
    const first = a.ranked()[0].fit.fitness;
    for (let g = 0; g < 5; g++) await a.runGeneration();
    expect(a.births).toBe(100);
    expect(a.population).toHaveLength(20);
    const snap = structuredClone(a.snapshot());
    for (let g = 0; g < 5; g++) await a.runGeneration();
    // elitism: the best never gets worse
    a.history.forEach((h, k) => { if (k) expect(h.best).toBeGreaterThanOrEqual(a.history[k - 1].best); });
    expect(a.ranked()[0].fit.fitness).toBeGreaterThan(first);
    const b = PhotoGA.restore(snap, evaluator);
    for (let g = 0; g < 5; g++) await b.runGeneration();
    expect(b.snapshot()).toEqual(a.snapshot());
    const c = await PhotoGA.create(cfg, evaluator);
    for (let g = 0; g < 10; g++) await c.runGeneration();
    expect(c.snapshot()).toEqual(a.snapshot());
  });

  it('optional re-evaluation: picked individuals keep the running mean of all their evaluations', async () => {
    // A noisy stand-in fitness: the mean of the first ten genes plus a term from the evaluation seed
    const noise = (seed: number) => (seed % 1000) / 1000 - 0.5;
    const evaluator: GAEvaluator = async (jobs) => jobs.map((j) => { const f = j.real.slice(0, 10).reduce((a, b) => a + b) / 10 + noise(j.seed); return { fitness: f, mean: f, std: 0, fd: f, fp: 0, fh: 0 }; });
    const ga = await PhotoGA.create({ ...defaultGA, populationSize: 20, batch: 4, seed: 7, reevaluate: 3 }, evaluator);
    for (let g = 0; g < 10; g++) await ga.runGeneration();
    const again = ga.population.filter((x) => (x.evals ?? 1) > 1);
    expect(again.length).toBeGreaterThan(0);
    for (const x of again) {
      // the mean over n evaluations stays within the noise of the true score, and fd follows fitness
      const truth = x.real.slice(0, 10).reduce((a, b) => a + b) / 10;
      expect(Math.abs(x.fit.fitness - truth)).toBeLessThanOrEqual(0.5);
      expect(x.fit.fd).toBeCloseTo(x.fit.fitness, 12);
    }
  });
});

describe('experiment bookkeeping', () => {
  const src = (near: number): SourceSummary => ({ index: 0, t0: 0, duration: 400, intensity: 1000, di: 80, df: 5, near, homeo: 1, meanDist: 0, lateDist: 0, weightSpeed: 0 });

  it('held sources and the first sustained run', () => {
    const s = [0.9, 0.8, 0.1, 0.6, 0.5, 0.49, 0.7, 0.7, 0.7, 0.7].map(src);
    expect(heldFraction(s)).toBeCloseTo(0.8, 12);
    expect(firstSustained(s, 0, 2)).toBe(0);
    expect(firstSustained(s, 2, 2)).toBe(3);
    expect(firstSustained(s, 2, 3)).toBe(6);
    expect(firstSustained(s, 2, 5)).toBe(-1);
  });

  it('the looser reading: a source is approached when it ends under a fifth of its starting distance, and 8 of a window of 10 bring phototaxis back', () => {
    const at = (df: number): SourceSummary => ({ ...src(0), di: 100, df });
    expect(isApproached(at(19.9))).toBe(true);
    expect(isApproached(at(20))).toBe(false);
    expect(isApproached({ ...at(0), di: 0 })).toBe(false);
    // far, far, then 10 sources with two misses: the window starting at index 2 has 8 approached
    const s = [90, 90, 5, 5, 50, 5, 5, 5, 50, 5, 5, 5].map(at);
    expect(firstMostlyApproached(s, 0)).toBe(2);
    expect(firstMostlyApproached(s, 3)).toBe(-1); // windows from 3 run off the end
    // a third miss in the window rules it out
    expect(firstMostlyApproached([5, 50, 5, 50, 5, 50, 5, 5, 5, 5].map(at), 0)).toBe(-1);
  });

  it('a disruption is applied at the first change of source at or after its time, and events switch the run-time flags', () => {
    const r = robot(net({ bias: (i) => (i === ML ? 1 : 0), eta: () => 0.5, rule: () => 0, w: () => 1 }), 0.5);
    const life = runLifetime(r, { world: defaultWorld, seed: 2, sources: 8, events: [{ atTime: 1000, swap: true }, { atSource: 5, plastic: false }], keepWeights: true, traceEvery: 10 });
    const k = life.applied[0].source;
    expect(life.sources[k].t0).toBe(life.applied[0].time);
    expect(life.sources[k].t0).toBeGreaterThanOrEqual(1000);
    expect(life.sources[k - 1].t0).toBeLessThan(1000);
    expect(life.applied[1].source).toBe(5);
    expect(life.weights).toHaveLength(9 * 64);
    const total = life.sources.reduce((a, s) => a + s.duration, 0);
    expect(life.trace!.t).toHaveLength(Math.floor(total / 10));
    expect(life.trace!.z).toHaveLength(8);
  });
});

describe('agent module', () => {
  const state = (): PhotoState => {
    const s = phototaxisAgent.defaultParams();
    return { ...s, robot: decodeGenotype(randomGenotype(new RandomState(12), 4)), run: { ...s.run, sources: 3, events: [{ atSource: 1, swap: true }, { atSource: 2, plastic: false, motorFactor: [1, 0.6] }], recordWeights: 'all' } };
  };

  it('is registered, and simulate returns every declared channel, one sample per time unit, from the initial state', () => {
    expect(agentModules.phototaxis).toBe(phototaxisAgent);
    const s = state(), rec = phototaxisAgent.simulate(s) as PhotoRecording;
    const specs = phototaxisAgent.channels(s);
    for (const c of specs) expect(rec.channels[c.key], c.key).toHaveLength(rec.t.length);
    expect(Object.keys(rec.channels).sort()).toEqual(specs.map((c) => c.key).sort());
    expect(specs.filter((c) => c.group === 'Weights')).toHaveLength(64);
    expect(rec.t[0]).toBe(0);
    expect(rec.t[1]).toBeCloseTo(1, 12);
    const total = rec.sources!.reduce((a, x) => a + x.duration, 0);
    expect(rec.t.length).toBe(Math.ceil(total - 1e-9));
    // the initial state: at the origin, potentials 0, the genetic weights
    expect([rec.channels.x[0], rec.channels.y[0], rec.channels.y1[0], rec.channels.y8[0]]).toEqual([0, 0, 0, 0]);
    expect(rec.channels.w3_1[0]).toBe(s.robot.net.weights[2 * 8 + 0]);
    expect(rec.channels.o4[0]).toBeCloseTo(1 / (1 + Math.exp(-s.robot.net.biases[3])), 12);
    expect(rec.channels.dist[0]).toBeCloseTo(rec.sources![0].di, 12);
    expect(() => structuredClone(rec)).not.toThrow();
  });

  it('events switch at changes of source; the sensory currents are the inputs of neurons 3 and 4', () => {
    const s = state(), rec = phototaxisAgent.simulate(s) as PhotoRecording, c = rec.channels;
    const t1 = rec.sources![1].t0, t2 = rec.sources![2].t0;
    rec.t.forEach((t, k) => {
      expect(c.swapped[k]).toBe(t >= t1 ? 1 : 0);
      expect(c.plastic[k]).toBe(t >= t2 ? 0 : 1);
      expect(c.source[k]).toBe(t >= t2 ? 2 : t >= t1 ? 1 : 0);
      expect(c.I3[k]).toBe(c.inL[k]);
      expect(c.I4[k]).toBe(c.inR[k]);
      expect(c.I1[k]).toBe(0);
      // light at the left position reaches the left neuron before the swap and the right neuron after it
      const noise = (t >= t1 ? c.inR[k] : c.inL[k]) / s.robot.sensorGain - c.lightL[k];
      expect(noise).toBeGreaterThanOrEqual(-1e-9); expect(noise).toBeLessThanOrEqual(0.5 + 1e-9);
    });
    // weights are frozen from the third source on
    const last = rec.t.length - 1, k2 = rec.t.findIndex((t) => t >= t2);
    for (let from = 1; from <= 8; from++) for (let to = 1; to <= 8; to++) expect(c[`w${from}_${to}`][last]).toBe(c[`w${from}_${to}`][k2]);
    expect(rec.summary.fitness).toBeCloseTo(0.21 * rec.summary.fd + 0.64 * rec.summary.fp + 0.15 * rec.summary.fh, 12);
  });

  it('the search genome has 210 labelled entries; decoding and evaluation are deterministic', () => {
    const e = phototaxisAgent.defaultEvoConfig(phototaxisAgent.defaultParams());
    expect(phototaxisAgent.genomeSize(e)).toBe(210);
    expect(phototaxisAgent.genomeLabels(e)).toHaveLength(210);
    const g = Float64Array.from(searchFromGenotype(randomGenotype(new RandomState(31), 4)));
    const small = { ...e, eval: { ...e.eval, sources: 2, evaluations: 2 } };
    expect(phototaxisAgent.evaluate(g, small, new RandomState(5))).toBe(phototaxisAgent.evaluate(g, small, new RandomState(5)));
    const p = phototaxisAgent.decode(g, e);
    expect(p.robot.net.rules).toEqual(genotypeFromSearch(g).rules);
    expect(phototaxisAgent.circuitView(p)!.circuit.weights).toEqual(p.robot.net.weights);
  });
});
