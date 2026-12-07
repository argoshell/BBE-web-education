// Claims made on the neuromodulation explorable (src/ui/explore/neuromod), checked numerically. The model is the
// paper's equation (1) (form 'state', the default) unless a test names a form.
import { describe, expect, it } from 'vitest';
import { constantCurve, modulationAt, nmSpeed, NM_WALKERS, robustness, runModulated, switchWindow, type NmKind } from '../src/sim/agents/legged/neuromod';
import { WALKERS } from '../src/ui/explore/walker/walkers';

const p = (id: keyof typeof WALKERS) => WALKERS[id].params();
const group = (kind: NmKind, withMod: boolean) => NM_WALKERS.filter((w) => w.kind === kind && w.withMod === withMod);
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

describe('the model of modulation', () => {
  it('M = 1 is the unmodulated walker and the sine has one period per 2200 time units', () => {
    expect(modulationAt({ kind: 'sine', amplitude: 0.5 }, 550)).toBeCloseTo(1.5, 12);
    expect(modulationAt({ kind: 'sine', amplitude: 0.5 }, 1650)).toBeCloseTo(0.5, 12);
    const a = runModulated(p('beer'), { kind: 'constant', m: 1 }).speed, b = runModulated(p('beer'), { kind: 'sine', amplitude: 0 }).speed;
    expect(a).toBe(b);
  });
});

describe('a walker that breaks', () => {
  it('walkers with a sensor cope with amplifying modulation; under dampening the 3-neuron RPG breaks like the CPGs', () => {
    const at = (id: keyof typeof WALKERS, m: number) => nmSpeed(p(id), { kind: 'constant', m });
    expect(at('cpg2', 1)).toBeGreaterThan(0.55);
    expect(at('cpg2', 0.9)).toBeLessThan(0.02);
    expect(at('cpg2', 1.3)).toBeLessThan(0.01);
    expect(at('beer', 0.7)).toBeLessThan(0.02);
    expect(at('beer', 1.5)).toBeGreaterThan(0.35);
    expect(at('beer', 0.75)).toBeLessThan(0.02);
    expect(at('beer', 0.8)).toBeGreaterThan(0.25);
    expect(at('mixed', 0.55)).toBeGreaterThan(0.45);
    expect(at('mixed', 1.5)).toBeGreaterThan(0.5);
    expect(at('reflex3', 1.5)).toBeGreaterThan(0.5);
    expect(at('reflex3', 0.75)).toBeLessThan(0.05);
    expect(at('reflex3', 0.8)).toBeGreaterThan(0.4);
    expect(at('reflex1', 0.55)).toBeGreaterThan(0.4);
    expect(at('reflex1', 0.5)).toBeLessThan(0.02);
    expect(at('reflex1', 1.5)).toBeGreaterThan(0.45);
  });
  it('through a day with A = 0.4 the 5-neuron CPG loses about half its speed, the MPG little', () => {
    const day = (id: keyof typeof WALKERS) => nmSpeed(p(id), { kind: 'sine', amplitude: 0.4 }) / nmSpeed(p(id), { kind: 'constant', m: 1 });
    expect(day('beer')).toBeLessThan(0.55);
    expect(day('mixed')).toBeGreaterThan(0.85);
  });
});

describe('why the 2-neuron CPG breaks', () => {
  const c = p('cpg2').circuit;
  it('neuron 1 drives neuron 2 (at most 8.13), which excites itself and has a strongly negative bias (threshold 11.24 / M)', () => {
    expect(c.weights[1]).toBeGreaterThan(8); expect(c.weights[3]).toBeGreaterThan(12); expect(c.biases[1]).toBeLessThan(-11); expect(c.weights[2]).toBeLessThan(-13);
  });
  it('below M ≈ 0.97 neuron 1 cannot push neuron 2 past its upper fold; above M ≈ 1.24 the lower fold falls below 0', () => {
    const w = (m: number) => switchWindow(c, m)!;
    expect(w(0.9).drive).toBe(w(1.2).drive);
    expect(w(0.96).drive).toBeLessThan(w(0.96).on);
    expect(w(0.98).drive).toBeGreaterThan(w(0.98).on);
    expect(w(1.23).off).toBeGreaterThan(0);
    expect(w(1.25).off).toBeLessThan(0);
    expect(w(1).on).toBeCloseTo(7.85, 2); expect(w(1).drive).toBeCloseTo(8.13, 2); expect(w(1).off).toBeCloseTo(2.61, 2);
  });
  it('the simulation agrees: stuck at 0.96, walking at 0.98, slower at 1.1, stopped by 1.3', () => {
    const s = constantCurve(p('cpg2'), [0.96, 0.98, 1.1, 1.3]);
    expect(s[0]).toBeLessThan(0.02); expect(s[1]).toBeGreaterThan(0.3); expect(s[2]).toBeLessThan(0.25); expect(s[3]).toBeLessThan(0.01);
  });
});

describe('the sensor as a stabilizer', () => {
  it('the 5-neuron MPG walks at M = 0.6 with its sensor, and not without it', () => {
    const m = p('mixed');
    expect(nmSpeed(m, { kind: 'constant', m: 0.6 })).toBeGreaterThan(0.5);
    expect(nmSpeed({ ...m, sensorCut: true }, { kind: 'constant', m: 0.6 })).toBeLessThan(0);
    expect(nmSpeed({ ...m, sensorCut: true }, { kind: 'constant', m: 0.8 })).toBeLessThan(0.05);
    expect(nmSpeed({ ...m, sensorCut: true }, { kind: 'constant', m: 1 })).toBeGreaterThan(0.55);
    expect(robustness(m)).toBe(1);
    expect(robustness(m, true)).toBeLessThan(0.3);
  });
});

describe('evolving with and without modulation', () => {
  it('group sizes, robustness and biases', () => {
    expect(group('cpg', false)).toHaveLength(7); expect(group('cpg', true)).toHaveLength(5);
    for (const k of ['rpg', 'mpg'] as const) for (const m of [false, true]) expect(group(k, m)).toHaveLength(12);
    const rob = (k: NmKind, m: boolean) => mean(group(k, m).map((w) => w.robustness));
    expect(rob('cpg', false)).toBeLessThan(0.1); expect(rob('cpg', true)).toBeGreaterThan(0.6);
    expect(group('cpg', true).some((w) => w.robustness === 1)).toBe(false);
    expect(rob('rpg', false)).toBeCloseTo(0.37, 2);
    expect(rob('mpg', false)).toBeCloseTo(0.47, 2);
    for (const k of ['rpg', 'mpg'] as const) expect(group(k, true).every((w) => w.robustness === 1)).toBe(true);
    const bias = (k: NmKind, m: boolean) => mean(group(k, m).flatMap((w) => w.params.circuit.biases.map(Math.abs)));
    for (const k of ['cpg', 'rpg', 'mpg'] as const) expect(bias(k, true)).toBeLessThan(bias(k, false));
    expect(bias('rpg', false)).toBeCloseTo(7.5, 1); expect(bias('rpg', true)).toBeCloseTo(3.6, 1);
    const posBS = group('cpg', true).filter((w) => w.params.circuit.biases[1] > 0).length;
    expect(posBS).toBe(2);
    const speed = (k: NmKind, m: boolean) => mean(group(k, m).map((w) => w.speed));
    expect(speed('cpg', true)).toBeLessThan(speed('cpg', false) - 0.08);
  });
  it('every RPG has an excitatory sensor connection to BS (neuron 2) and an inhibitory one to FS (neuron 3)', () => {
    const rpgs = NM_WALKERS.filter((w) => w.kind === 'rpg');
    expect(rpgs).toHaveLength(24);
    for (const w of rpgs) { expect(w.params.sensorWeights[1]).toBeGreaterThan(0); expect(w.params.sensorWeights[2]).toBeLessThan(0); }
  });
});

import { CHIEL_CPG3, footfalls } from '../src/sim/agents/legged/neuromod';

describe("the paper's brittle walker and the two readings of its equation (1)", () => {
  const run = (m: number, form: 'weights' | 'state') => runModulated(CHIEL_CPG3, { kind: 'constant', m }, { every: 1, form });
  it('breaks where the paper says: no step at M ≤ 0.56, none after the first at M ≥ 1.1 (both readings)', () => {
    for (const form of ['weights', 'state'] as const) {
      expect(footfalls(run(1, form))).toBeGreaterThan(40);
      expect(footfalls(run(0.56, form))).toBe(0);
      expect(footfalls(run(0.57, form))).toBeGreaterThan(60);
      expect(footfalls(run(1.1, form))).toBeLessThanOrEqual(1);
    }
  });
  it('without a sensor the two readings are the same system (z = M y), so a CPG walks identically', () => {
    for (const m of [0.7, 1.05, 1.3]) {
      const a = run(m, 'weights'), b = run(m, 'state');
      expect(b.speed).toBeCloseTo(a.speed, 9);
    }
    const s = (form: 'weights' | 'state') => nmSpeed(p('beer'), { kind: 'sine', amplitude: 0.4 }, undefined, form);
    expect(Math.abs(s('state') - s('weights'))).toBeLessThan(0.01);
  });
  it('with a sensor they differ: equation (1) scales the sensor signal by M² in those coordinates', () => {
    const r = (form: 'weights' | 'state') => nmSpeed(p('reflex3'), { kind: 'constant', m: 0.75 }, undefined, form);
    expect(r('weights')).toBeGreaterThan(0.45);
    expect(r('state')).toBeLessThan(0.05);
  });
});
