import { describe, expect, it } from 'vitest';
import { CONDITIONS, decode, defaultExt, DIAGONAL, ExtSim, fitness, GENOME_SIZE, N, polySin, SENSOR_ANGLES, strength, trial, TWO_PI, type Condition, type Robot } from '../src/sim/agents/extended/model';
import { NEAR_TEST, runEnd, runLife, swapTrial } from '../src/sim/agents/extended/experiments';
import { RandomState } from '../src/sim/core/random';
import presets from '../src/sim/agents/extended/presets.json';

/** The evolved robot of each condition (scripts/extended-experiments.ts). */
const evolved = (c: Condition): Robot => (presets as unknown as Record<Condition, { robot: Robot }>)[c].robot;

const robotFrom = (seed: number): Robot => {
  const rs = new RandomState(seed);
  return decode(Array.from({ length: GENOME_SIZE }, () => rs.uniformRandom(-1, 1)));
};

describe('extended homeostatic adaptation (Iizuka & Di Paolo 2008): model', () => {
  it('decodes the paper ranges: tau [0.1, 10], eta [-1, 1], gamma [0, 0.5], gains exponential in [1, 100] and [1, 10]', () => {
    expect(GENOME_SIZE).toBe(75);
    const lo = decode(new Array(GENOME_SIZE).fill(-1)), hi = decode(new Array(GENOME_SIZE).fill(1)), mid = decode(new Array(GENOME_SIZE).fill(0));
    expect(lo.tau[0]).toBeCloseTo(0.1, 12); expect(hi.tau[7]).toBeCloseTo(10, 12);
    expect(lo.eta[0]).toBe(-1); expect(hi.eta[63]).toBe(1);
    expect(lo.gamma).toBe(0); expect(hi.gamma).toBe(0.5);
    expect(lo.sensorGain).toBeCloseTo(1, 12); expect(hi.sensorGain).toBeCloseTo(100, 12); expect(mid.sensorGain).toBeCloseTo(10, 12);
    expect(hi.motorGain).toBeCloseTo(10, 12); expect(mid.motorGain).toBeCloseTo(Math.sqrt(10), 12);
  });

  it('polySin is within 1e-11 of sin over many periods', () => {
    let e = 0;
    for (let i = 0; i < 200000; i++) { const x = -40 + i * 0.0004; e = Math.max(e, Math.abs(polySin(x) - Math.sin(x))); }
    expect(e).toBeLessThan(1e-11);
  });

  it('the conditions are the paper\'s', () => {
    expect(CONDITIONS.extended).toMatchObject({ alpha: -5, beta: 0.5, dark: true });
    expect(CONDITIONS.basic).toMatchObject({ alpha: 0, beta: 1, dark: false });
    expect(CONDITIONS.basicDark).toMatchObject({ alpha: 0, beta: 0.5, dark: true });
  });

  it('sensors at +-pi/4 and +-3pi/4; the diagonal swap pairs pi/4 with -3pi/4 and -pi/4 with 3pi/4', () => {
    expect(SENSOR_ANGLES.map((a) => a / Math.PI)).toEqual([0.25, -0.25, 0.75, -0.75]);
    for (let k = 0; k < 4; k++) expect(SENSOR_ANGLES[DIAGONAL[k]]).toBeCloseTo(SENSOR_ANGLES[k] > 0 ? SENSOR_ANGLES[k] - Math.PI : SENSOR_ANGLES[k] + Math.PI, 12);
  });

  it('light falls as intensity/d on the lit sensors, the body shadows the others, and the swap moves each reading to the diagonal neuron', () => {
    const r = { ...robotFrom(1), sensorGain: 1 };
    const sim = new ExtSim(r, 'extended', 1);
    sim.heading = 0; sim.sx = 100; sim.sy = 0; sim.sourceIndex = 0;
    sim.step();
    const front = sim.input[0];
    expect(sim.input[0]).toBeCloseTo(sim.input[1], 12);
    expect(sim.input[2]).toBe(0); expect(sim.input[3]).toBe(0);
    const p = 4 * Math.SQRT1_2, d = Math.hypot(100 - p, p);
    expect(defaultExt.intensity).toBe(10);
    expect(front).toBeCloseTo(defaultExt.intensity / d, 6);
    const b = new ExtSim(r, 'extended', 1);
    b.heading = 0; b.sx = 100; b.sy = 0; b.sourceIndex = 0; b.swapped = true;
    b.step();
    expect(b.input[3]).toBeCloseTo(front, 6); expect(b.input[2]).toBeCloseTo(front, 6);
    expect(b.input[0]).toBe(0); expect(b.input[1]).toBe(0);
  });

  it('initial weights are uniform in [0, 2pi) and differ by seed; a neuron below gamma drives its incoming weights by eta (1 - z_pre) p(z_post)', () => {
    const r = robotFrom(2), a = new ExtSim(r, 'extended', 1), b = new ExtSim(r, 'extended', 2);
    expect(Array.from(a.w).every((w) => w >= 0 && w < TWO_PI)).toBe(true);
    expect(a.w[0]).not.toBe(b.w[0]);
    const sim = new ExtSim({ ...r, gamma: 0.4 }, 'extended', 3);
    sim.lit = false;
    // Put neuron 5 below gamma and every other above, then check one step of plasticity
    for (let i = 0; i < N; i++) { sim.y[i] = i === 5 ? -3 : 3; sim.z[i] = 1 / (1 + Math.exp(-sim.y[i])); }
    const w0 = Float64Array.from(sim.w), z = Float64Array.from(sim.z);
    sim.step();
    const p = 1 - z[5] / 0.4;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const k = i * N + j;
      const want = j === 5 ? (w0[k] + 0.1 * sim.robot.eta[k] * (1 - z[i]) * p + TWO_PI) % TWO_PI : w0[k];
      expect(sim.w[k]).toBeCloseTo(want, 12);
    }
    expect(sim.plastic).toBe(true);
  });

  it('motors: gain times the ratio of each pair mapped to [-5, 5]', () => {
    const r = { ...robotFrom(3), motorGain: 2 };
    const sim = new ExtSim(r, 'basic', 1);
    sim.lit = false; sim.step();
    const z = sim.z;
    expect(sim.mL).toBeCloseTo(2 * (10 * z[4] / (z[4] + z[5]) - 5), 12);
    expect(sim.mR).toBeCloseTo(2 * (10 * z[6] / (z[6] + z[7]) - 5), 12);
  });

  it('one Euler step by hand: tau y\' = -(y - alpha) + beta sum_j sin(w_ji) z_j + I, then the motors and the body', () => {
    // No plasticity (gamma 0: no firing rate is below it), dark, every time constant 2, potentials 0 (z = 0.5), and one
    // connection only: sin(w) = 1 from neuron 0 to neuron 4. Extended condition: alpha = -5, beta = 0.5, dt = 0.1.
    //   y_4 = 0.1 (-(0 + 5) + 0.5 * 1 * 0.5) / 2 = -0.2375; every other y = 0.1 (-5) / 2 = -0.25
    const r: Robot = { tau: new Array(N).fill(2), eta: new Array(N * N).fill(0.7), gamma: 0, sensorGain: 1, motorGain: 3 };
    const sim = new ExtSim(r, 'extended', 1);
    sim.lit = false; sim.w.fill(0); sim.s.fill(0); sim.w[4] = Math.PI / 2; sim.s[4] = 1; sim.heading = Math.PI / 2; // w[from * N + to], from 0 to 4
    sim.step();
    for (let i = 0; i < N; i++) expect(sim.y[i]).toBeCloseTo(i === 4 ? -0.2375 : -0.25, 12);
    expect(sim.plastic).toBe(false);
    expect(sim.w[4]).toBe(Math.PI / 2);
    // Motors from the new firing rates: left = 3 (10 z_4 / (z_4 + z_5) - 5), right = 0 (z_6 = z_7)
    const z4 = 1 / (1 + Math.exp(0.2375)), z5 = 1 / (1 + Math.exp(0.25)), mL = 3 * ((10 * z4) / (z4 + z5) - 5);
    expect(mL).toBeGreaterThan(0.05);
    expect(sim.mL).toBeCloseTo(mL, 12); expect(sim.mR).toBe(0);
    // Body (Di Paolo 2000): the centre moves at the mean of the motor velocities along the heading (straight up
    // here), and turns at their difference over the diameter, 8: a faster left motor turns the robot to its right
    expect(sim.x).toBeCloseTo(0, 12);
    expect(sim.yPos).toBeCloseTo(0.1 * (mL / 2), 12);
    expect(sim.heading).toBeCloseTo(Math.PI / 2 - (0.1 * mL) / 8, 12);
    expect(sim.time).toBeCloseTo(0.1, 12);

    // The general case, in the light: unequal time constants, potentials and weights, and the sensors' input
    const q: Robot = { ...r, tau: Array.from({ length: N }, (_, i) => 1 + i), sensorGain: 5 };
    const g = new ExtSim(q, 'extended', 2);
    for (let k = 0; k < N * N; k++) { g.w[k] = 0.05 * k; g.s[k] = Math.sin(g.w[k]); }
    for (let i = 0; i < N; i++) { g.y[i] = 0.1 * i - 0.3; g.z[i] = 1 / (1 + Math.exp(-g.y[i])); }
    g.heading = 0; g.sx = 50; g.sy = 0; g.sourceIndex = 0;
    const y0 = Array.from(g.y), z0 = Array.from(g.z);
    g.step();
    expect(g.input[0]).toBeGreaterThan(0.5); expect(g.input[2]).toBe(0);
    for (let i = 0; i < N; i++) {
      let sum = 0;
      for (let j = 0; j < N; j++) sum += Math.sin(0.05 * (j * N + i)) * z0[j];
      expect(g.y[i]).toBeCloseTo(y0[i] + (0.1 * (-(y0[i] + 5) + 0.5 * sum + g.input[i])) / (1 + i), 12);
      expect(g.z[i]).toBeCloseTo(1 / (1 + Math.exp(-g.y[i])), 12);
    }
  });

  it('a source is done when it has been shown for T (and before the first one); the next appears 60 from the robot', () => {
    const sim = new ExtSim(robotFrom(6), 'basic', 1, { ...defaultExt, T: 2 });
    expect(sim.sourceDone()).toBe(true);
    sim.nextSource();
    expect(sim.sourceIndex).toBe(0);
    expect(sim.sourceDone()).toBe(false);
    for (let k = 0; k < 19; k++) { sim.step(); expect(sim.sourceDone()).toBe(false); }
    sim.step();
    expect(sim.time).toBeCloseTo(2, 12);
    expect(sim.sourceDone()).toBe(true);
    sim.nextSource();
    expect(sim.sourceIndex).toBe(1);
    expect(sim.sourceDone()).toBe(false);
    expect(Math.hypot(sim.sx - sim.x, sim.sy - sim.yPos)).toBeCloseTo(60, 9);
    expect(sim.distance()).toBeCloseTo(60, 9);
  });

  it('in the dark the extended network falls to its resting potential and below gamma', () => {
    const r = { ...robotFrom(4), gamma: 0.1 };
    expect(trial(r, 'extended', 5, 2, { dark: true }).homeo).toBeLessThan(0.05);
    // The evolved robot: above gamma most of the time in the light, hardly ever in the dark (the same initial weights)
    const e = evolved('extended');
    expect(trial(e, 'extended', 5, 8).homeo).toBeGreaterThan(0.5);
    expect(trial(e, 'extended', 5, 8, { dark: true }).homeo).toBeLessThan(0.02);
  });

  it('a trial counts the time within 20 of the light (30 in the tests) and the share of neurons above gamma, as a recorded life does', () => {
    // trial() and runLife() run the same protocol from the same seed; runLife keeps the per-source figures (to
    // float precision), with near = 30. Their averages over the sources must be the trial's.
    const r = evolved('extended'), l = runLife(r, 'extended', 3, { sources: 4 });
    const t30 = trial(r, 'extended', 3, 4, { near: NEAR_TEST }), t20 = trial(r, 'extended', 3, 4);
    const avg = (a: Float32Array) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(NEAR_TEST).toBe(30);
    expect(t30.near).toBeGreaterThan(0.2);
    expect(t30.near).toBeCloseTo(avg(l.near), 6);
    expect(t30.homeo).toBeCloseTo(avg(l.homeo), 6);
    expect(t20.homeo).toBe(t30.homeo);
    // Within 20 is within 30 (from these initial weights the robot circles the first lights between the two)
    expect(t20.near).toBeLessThan(t30.near);
  });

  it('fitness: F = rho fs fh + (1 - rho) fs fNh over light and dark trials (basic: fs fh alone), with the trial seeds drawn from the stream', () => {
    // The evolved robots, so that no term is 0. Two light and two dark trials of 4 sources, rho = 0.3: the terms are
    // recomputed here from separate trials with the seeds the stream gives, light trials first.
    const fc = { sources: 4, lightTrials: 2, darkTrials: 2, rho: 0.3 };
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    for (const c of ['extended', 'basicDark'] as const) {
      const r = evolved(c), f = fitness(r, c, new RandomState(9), fc);
      const rs = new RandomState(9);
      const light = [0, 1].map(() => trial(r, c, rs.uniformRandomInteger(1, 2147483646), 4));
      const dark = [0, 1].map(() => trial(r, c, rs.uniformRandomInteger(1, 2147483646), 4, { dark: true }));
      const fs = avg(light.map((t) => t.near)), fNh = avg(dark.map((t) => 1 - t.homeo));
      for (const v of [fs, f.fh, fNh]) { expect(v).toBeGreaterThan(0.05); expect(v).toBeLessThanOrEqual(1); }
      expect(f.fs).toBeCloseTo(fs, 12);
      expect(f.fh).toBeCloseTo(avg(light.map((t) => t.homeo)), 12);
      expect(f.fNh).toBeCloseTo(fNh, 12);
      // fs fh is averaged trial by trial; the dark term uses the mean time near the light
      expect(f.F).toBeCloseTo(0.3 * avg(light.map((t) => t.near * t.homeo)) + 0.7 * fs * fNh, 12);
      expect(dark.every((t) => t.near === 0)).toBe(true);
      expect(fitness(r, c, new RandomState(9), fc)).toEqual(f);
      // rho weighs the two terms: all on the light term, F is fs fh
      expect(fitness(r, c, new RandomState(9), { ...fc, rho: 1 }).F).toBeCloseTo(avg(light.map((t) => t.near * t.homeo)), 12);
    }
    // Basic: no dark trials (the stream gives only the light seeds), F = fs fh
    const b = evolved('basic'), fb = fitness(b, 'basic', new RandomState(4), fc), rs = new RandomState(4);
    const light = [0, 1].map(() => trial(b, 'basic', rs.uniformRandomInteger(1, 2147483646), 4));
    expect(fb.fs).toBeGreaterThan(0.05);
    expect(fb.F).toBeCloseTo(avg(light.map((t) => t.near * t.homeo)), 12);
    expect(fb.fNh).toBe(0);
    expect(fb.fs).toBeCloseTo(avg(light.map((t) => t.near)), 12);
  }, 20000);

  it('runs of approached sources, and the swap trial on a robot that never approaches', () => {
    expect(runEnd([1, 1, 0, 1, 1, 1], 0, 6, 3)).toBe(5);
    expect(runEnd([1, 1, 1, 0], 1, 4, 3)).toBe(-1);
    const r = robotFrom(5);
    expect(swapTrial({ ...r, sensorGain: 1, motorGain: 1 }, 'basic', 1, 12, 5)).toEqual({ adapted: -1, swapAt: -1, recovered: -1 });
  });

  it('a recorded life: time, distance, homeostatic share and the 64 connection strengths beta sin(w), sample by sample', () => {
    // The same life stepped here with ExtSim: 3 sources of 100 time units, the sensors swapped at the second,
    // recorded every 5 time units (50 steps).
    const cfg = { ...defaultExt, T: 100 }, r = robotFrom(5);
    const l = runLife(r, 'extended', 3, { sources: 3, swapAt: 1, recordEvery: 5, cfg });
    expect(l.n).toBe(3);
    expect(l.t).toHaveLength(60);
    expect(l.strengths).toHaveLength(N * N);
    const sim = new ExtSim(r, 'extended', 3, cfg);
    let i = 0;
    for (let s = 0; s < 3; s++) {
      sim.nextSource();
      if (s === 1) sim.swapped = true;
      let near = 0, homeo = 0;
      for (let k = 0; k < 1000; k++) {
        sim.step();
        const d = Math.hypot(sim.sx - sim.x, sim.sy - sim.yPos), above = Array.from(sim.z).filter((z) => z > r.gamma).length;
        if (d < 30) near++;
        homeo += above;
        if (sim.steps % 50) continue;
        expect(l.t[i]).toBeCloseTo(0.1 * sim.steps, 9);
        expect(l.dist[i]).toBeCloseTo(d, 12);
        expect(l.h[i]).toBe(above / N);
        for (let q = 0; q < N * N; q++) {
          expect(l.strengths[q][i]).toBeCloseTo(0.5 * Math.sin(sim.w[q]), 9);
          expect(strength(sim, Math.floor(q / N), q % N)).toBe(l.strengths[q][i]);
        }
        i++;
      }
      expect(l.approached[s]).toBe(Math.hypot(sim.sx - sim.x, sim.sy - sim.yPos) < 30 ? 1 : 0);
      expect(l.near[s]).toBeCloseTo(near / 1000, 6);
      expect(l.homeo[s]).toBeCloseTo(homeo / (N * 1000), 6);
    }
    expect(i).toBe(60);
    // The weights are plastic in this life: some strength moves by more than 0.1 between the first and last sample
    expect(Math.max(...l.strengths.map((a) => Math.abs(a[59] - a[0])))).toBeGreaterThan(0.1);
    expect(Math.max(...l.strengths.flat().map(Math.abs))).toBeLessThanOrEqual(0.5);
  });

  it('the swap test (Figure 3): adapt, swap at the next light, recover within 300 lights of the swap', () => {
    // The evolved extended robot from initial weights 16 and 2, against the protocol run here step by step with
    // runLife: "adapted" at the end of the first ten approached lights in a row (within 100), the sensors swapped
    // from the next light on, "recovered" at the end of the first ten in a row after the swap (within 300 lights).
    const ext = evolved('extended');
    const tenInARow = (a: Uint8Array, from: number, n: number) => {
      for (let e = from + 9; e < n; e++) if (Array.from(a.slice(e - 9, e + 1)).every((v) => v === 1)) return e;
      return -1;
    };
    for (const [seed, recovers] of [[16, true], [2, false]] as const) {
      const plain = runLife(ext, 'extended', seed, { sources: 100 });
      const adapted = tenInARow(plain.approached, 0, 100);
      expect(adapted).toBeGreaterThanOrEqual(9);
      const swapped = runLife(ext, 'extended', seed, { sources: adapted + 1 + 300, swapAt: adapted + 1 });
      // Until the swap the two lives are the same life
      expect(Array.from(swapped.approached.slice(0, adapted + 1))).toEqual(Array.from(plain.approached.slice(0, adapted + 1)));
      const recovered = tenInARow(swapped.approached, adapted + 1, swapped.n);
      expect(recovered >= 0).toBe(recovers);
      const t = swapTrial(ext, 'extended', seed);
      expect(t).toEqual({ adapted, swapAt: adapted + 1, recovered });
      if (!recovers) continue;
      // The limits count lights: `after` lights from the swap on, and `adaptWithin` lights to adapt in
      const lights = recovered - t.swapAt + 1;
      expect(swapTrial(ext, 'extended', seed, 100, lights)).toEqual(t);
      expect(swapTrial(ext, 'extended', seed, 100, lights - 1)).toEqual({ ...t, recovered: -1 });
      expect(swapTrial(ext, 'extended', seed, adapted + 1, lights)).toEqual(t);
      expect(swapTrial(ext, 'extended', seed, adapted, lights)).toEqual({ adapted: -1, swapAt: -1, recovered: -1 });
    }
  }, 30000);
});
