import { describe, expect, it } from 'vitest';
import { CONDITIONS, decode, defaultExt, DIAGONAL, ExtSim, fitness, GENOME_SIZE, N, polySin, SENSOR_ANGLES, trial, TWO_PI, type Robot } from '../src/sim/agents/extended/model';
import { runEnd, runLife, swapTrial } from '../src/sim/agents/extended/experiments';
import { RandomState } from '../src/sim/core/random';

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

  it('in the dark the extended network falls to its resting potential and below gamma; fitness parts are in range and deterministic', () => {
    const r = { ...robotFrom(4), gamma: 0.1 };
    const d = trial(r, 'extended', 5, 2, { dark: true });
    expect(d.homeo).toBeLessThan(0.05);
    const f1 = fitness(r, 'extended', new RandomState(9)), f2 = fitness(r, 'extended', new RandomState(9));
    expect(f1).toEqual(f2);
    for (const v of [f1.fs, f1.fh, f1.fNh]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    expect(f1.F).toBeCloseTo(0.5 * f1.fs * f1.fh + 0.5 * f1.fs * f1.fNh, 12);
    const b = fitness(r, 'basic', new RandomState(9));
    expect(b.F).toBeCloseTo(b.fs * b.fh, 12);
  }, 30000);

  it('runs of approached sources, and the swap trial on a robot that never approaches', () => {
    expect(runEnd([1, 1, 0, 1, 1, 1], 0, 6, 3)).toBe(5);
    expect(runEnd([1, 1, 1, 0], 1, 4, 3)).toBe(-1);
    const r = robotFrom(5), l = runLife(r, 'basic', 1, { sources: 3, recordEvery: 10 });
    expect(l.n).toBe(3);
    expect(l.t.length).toBe(300);
    expect(swapTrial({ ...r, sensorGain: 1, motorGain: 1 }, 'basic', 1, 12, 5).adapted).toBe(-1);
  }, 30000);
});
