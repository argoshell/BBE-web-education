// Claims made on the neuromodulation explorable (src/ui/explore/neuromod), checked numerically. The model is the
// paper's equation (1) (form 'state', the default) unless a test names a form.
import { describe, expect, it } from 'vitest';
import { applyModulation, constantCurve, modulationAt, nmBase, nmSpeed, NM_DT, NM_WALKERS, robustness, runModulated, switchWindow, type NmKind } from '../src/sim/agents/legged/neuromod';
import { CTRNN } from '../src/sim/core/ctrnn';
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

  it('a recorded run holds the time, M, the position, the foot and every neuron output of each sampled step', () => {
    // every = 1 samples each step, at the time and M the step was taken with
    const mod = { kind: 'sine', amplitude: 0.3 } as const;
    const r = runModulated(p('cpg2'), mod, { every: 1 });
    expect(r.t.length).toBe(22001);
    for (const series of [r.m, r.x, r.foot, ...r.outputs]) expect(series.length).toBe(r.t.length);
    expect(r.outputs).toHaveLength(2);
    let down = 0;
    for (let k = 0; k < r.t.length; k += 5) {
      expect(Math.abs(r.t[k] - k * NM_DT)).toBeLessThan(1e-6);
      expect(r.m[k]).toBe(modulationAt(mod, r.t[k]));
      // Step2: the foot is down exactly when neuron 1's output is above 0.5
      expect(r.foot[k]).toBe(r.outputs[0][k] > 0.5 ? 1 : 0);
      down += r.foot[k];
    }
    expect(down).toBeGreaterThan(200);
    expect(r.speed).toBe(r.x[r.x.length - 1] / 2200);
    // sampling every 10th step keeps every 10th of those samples
    const coarse = runModulated(p('cpg2'), mod, { every: 10 });
    expect(coarse.t.length).toBe(2201);
    for (const k of [0, 1, 700, 2200]) { expect(coarse.x[k]).toBe(r.x[10 * k]); expect(coarse.outputs[1][k]).toBe(r.outputs[1][10 * k]); }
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
    // In a walk the drive neuron 2 gets from neuron 1, w12 o1, sweeps nearly all of 0 to 8.13 and never passes it
    const drive = runModulated(p('cpg2'), { kind: 'constant', m: 1 }, { every: 1 }).outputs[0].map((o) => c.weights[1] * o);
    expect(Math.max(...drive)).toBeGreaterThan(8.1);
    expect(Math.max(...drive)).toBeLessThan(8.13);
    expect(Math.min(...drive)).toBeLessThan(0.01);
    // The threshold: at modulation M, neuron 2's output is one half where its state is 11.24 / M
    const ns = CTRNN.fromParams(c), base = nmBase(ns);
    for (const m of [0.8, 1, 1.25]) {
      applyModulation(ns, base, m);
      ns.setNeuronState(1, 11.24 / m);
      expect(ns.outputs[1]).toBeCloseTo(0.5, 2);
      ns.setNeuronState(1, -c.biases[1] / m);
      expect(ns.outputs[1]).toBeCloseTo(0.5, 12);
    }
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
  it('group sizes, robustness and biases, from stored speeds and robustness that the model reproduces', () => {
    // neuromodWalkers.json keeps each walker's unmodulated speed (to 6 decimals for some) and its robustness, the
    // share of 50 sine modulations under which it keeps 90% of that speed. The group statistics below rest on them,
    // so first: every stored speed, and the robustness of a third of the walkers (some from every group), recomputed.
    for (const w of NM_WALKERS) expect(Math.abs(nmSpeed(w.params, { kind: 'constant', m: 1 }) - w.speed), `${w.kind} ${w.withMod} seed ${w.seed}`).toBeLessThan(1e-6);
    const groups = new Set<string>();
    NM_WALKERS.forEach((w, k) => {
      if (k % 3 !== 0) return;
      groups.add(`${w.kind} ${w.withMod}`);
      expect(robustness(w.params), `${w.kind} ${w.withMod} seed ${w.seed}`).toBe(w.robustness);
    });
    expect(groups.size).toBe(6);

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
  }, 60000);
  it('every RPG has an excitatory sensor connection to BS (neuron 2) and an inhibitory one to FS (neuron 3), and all but stops with its sensor cut', () => {
    const rpgs = NM_WALKERS.filter((w) => w.kind === 'rpg');
    expect(rpgs).toHaveLength(24);
    for (const w of rpgs) { expect(w.params.sensorWeights[1]).toBeGreaterThan(0); expect(w.params.sensorWeights[2]).toBeLessThan(0); }
    // reflexive in what they do, not only in name: cut the sensor and the fastest still moving manages 0.013 (from
    // about 0.6); a CPG has no sensor, so cutting it changes nothing
    for (const w of NM_WALKERS) {
      const cut = nmSpeed(w.params, { kind: 'constant', m: 1 }, true);
      if (w.kind === 'rpg') expect(cut, `rpg seed ${w.seed}`).toBeLessThan(0.02);
      if (w.kind === 'cpg') { expect(w.params.controller).toBe('cpg'); expect(cut).toBe(nmSpeed(w.params, { kind: 'constant', m: 1 })); }
    }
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
