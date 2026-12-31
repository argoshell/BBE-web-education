import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leggedAgent, type WalkerEvoConfig } from '../src/sim/agents/legged';
import evolvedPresets from '../src/sim/agents/legged/evolvedPresets.json';
import { decodeGenome, defaultRanges, defaultRun, encodeGenome, evaluateWalker, genomeSize, type WalkerParams } from '../src/sim/agents/legged/walker';
import { defaultBody, type LegBodyParams } from '../src/sim/agents/legged/body';
import { changedBody, NORMAL_BODY, WALKER_IDS, WALKERS, type BodyChange } from '../src/ui/explore/walker/walkers';
import { RandomState } from '../src/sim/core/random';

// Traces from Beer's C++ (see reference.test.ts)
const ref = JSON.parse(readFileSync(new URL('./fixtures/reference.json', import.meta.url), 'utf8')) as { walkerCpg: { steps: number; avgVelocity: number } };

describe('walker module', () => {
  it('evolved presets reproduce their recorded fitness', () => {
    for (const p of evolvedPresets) {
      const preset = leggedAgent.presets.find((q) => q.name.startsWith(p.name))!;
      const rec = leggedAgent.simulate(preset.params());
      expect(rec.summary.avgVelocity).toBeCloseTo(p.fitness, 12);
    }
  });

  it('decode(encode(p)) is the identity for every controller', () => {
    for (const controller of ['cpg', 'sensor', 'two', 'one'] as const) {
      const spec = { controller, size: 3, ranges: { ...defaultRanges, gain: [0.5, 2] as [number, number] } };
      const rs = new RandomState(5);
      const g = Float64Array.from({ length: genomeSize(spec) }, () => rs.uniformRandom(-1, 1));
      const back = encodeGenome(decodeGenome(g, spec), spec);
      for (let k = 0; k < g.length; k++) expect(back[k]).toBeCloseTo(g[k], 12);
    }
  });

  it('simulate records the initial state plus one sample per step', () => {
    const s = leggedAgent.defaultParams();
    const rec = leggedAgent.simulate(s);
    // the default walker is Beer's cpg.ns over 200 time units, the run of the C++ fixture walkerCpg: 2001 steps
    expect(ref.walkerCpg.steps).toBe(2001);
    expect(rec.t.length).toBe(2002);
    expect(rec.channels.o1.length).toBe(2002);
    // its average velocity is the C++ program's, to rounding (Math.exp may differ from libm by 1 ulp per step)
    expect(Math.abs(rec.summary.avgVelocity / ref.walkerCpg.avgVelocity - 1)).toBeLessThan(1e-9);
  });

  it('every gene has a label, and the label names the parameter that gene sets', () => {
    const evo = (controller: 'cpg' | 'sensor' | 'two' | 'one', size: number, gain?: [number, number]): WalkerEvoConfig =>
      ({ spec: { controller, size, ranges: { ...defaultRanges, gain } }, run: defaultRun, body: defaultBody });
    for (const e of [evo('sensor', 3, [0.5, 2]), evo('sensor', 5), evo('cpg', 3), evo('two', 2, [1, 3]), evo('one', 1)]) {
      const labels = leggedAgent.genomeLabels(e), n = e.spec.size, size = leggedAgent.genomeSize(e);
      expect(labels).toHaveLength(size);
      expect(new Set(labels).size).toBe(size);
      // the names of a walker's parameters, in the labels' notation (weights from neuron i to neuron j)
      // and with the motor neurons' names after their numbers, in the controllers that have the three of them
      const called = (i: number) => `${i + 1}${e.spec.controller === 'cpg' || e.spec.controller === 'sensor' ? ['', ' (FT)', ' (BS)', ' (FS)'][i + 1] ?? '' : ''}`;
      const named = (g: Float64Array) => {
        const s = leggedAgent.decode(g, e), out: Record<string, number> = {};
        for (let i = 0; i < n; i++) {
          out[`τ${called(i)}`] = s.circuit.taus[i]; out[`θ${called(i)}`] = s.circuit.biases[i]; out[`g${called(i)}`] = s.circuit.gains[i]; out[`s${called(i)}`] = s.sensorWeights[i];
          for (let j = 0; j < n; j++) out[`w${called(i)}→${called(j)}`] = s.circuit.weights[i * n + j];
        }
        return out;
      };
      const base = named(new Float64Array(size));
      for (let k = 0; k < size; k++) {
        const g = new Float64Array(size); g[k] = 0.5;
        const changed = Object.entries(named(g)).filter(([name, v]) => v !== base[name]).map(([name]) => name);
        expect(changed, `gene ${k} of a ${n}-neuron '${e.spec.controller}' walker`).toEqual([labels[k]]);
      }
    }
  });
});

describe('the mixed walker (walking explorable, "Two ways to walk" and "Change the body")', () => {
  const speed = (p: WalkerParams, cut: boolean, body: Partial<LegBodyParams> = {}, seed = 0) =>
    evaluateWalker({ ...p, body: { ...defaultBody, ...body }, sensorCut: cut }, { ...defaultRun, randomize: seed > 0 }, new RandomState(seed || 1));
  const mixed = WALKERS.mixed.params(), cpg = WALKERS.beer.params(), reflex = WALKERS.reflex1.params();
  const force = (f: number) => ({ maxLegForce: defaultBody.maxLegForce * f });

  it('walks with its sensor cut, about as fast as the CPG, and faster with the sensor', () => {
    expect(speed(mixed, true)).toBeCloseTo(0.611, 3);
    expect(speed(mixed, false)).toBeCloseTo(0.627, 3);
    expect(speed(cpg, false)).toBeCloseTo(0.618, 3);
  });

  it('is faster with its sensor at muscle strengths from 50% to 150% in steps of 10%, except at 110%, where the two are within 0.001', () => {
    // Speed with the sensor minus speed with it cut, as measured: 0.090, 0.057, 0.027, 0.017, 0.023, 0.017 from 50%
    // to 100%; -0.0004 at 110% (the sensor then costs a little); 0.018, 0.055, 0.101, 0.124 from 120% to 150%.
    // The bound 0.015 is just under the smallest of the positive ones (0.0166 at 80% and at 100%).
    for (let k = 5; k <= 15; k++) {
      const f = k / 10, gain = speed(mixed, false, force(f)) - speed(mixed, true, force(f));
      if (k === 11) { expect(Math.abs(gain)).toBeLessThan(0.001); expect(gain).toBeLessThan(0); }
      else expect(gain, `at ${k * 10}%`).toBeGreaterThan(0.015);
    }
  });

  it('at every 1% of muscle strength: the sensor costs it only from 104% to 110%, and never more than 0.002 (the page says so)', () => {
    const costs: number[] = [];
    for (let k = 50; k <= 150; k++) {
      const gain = speed(mixed, false, force(k / 100)) - speed(mixed, true, force(k / 100));
      if (gain < 0) { costs.push(k); expect(gain, `at ${k}%`).toBeGreaterThan(-0.002); }
    }
    expect(costs).toEqual([104, 105, 106, 107, 108, 109, 110]);
  });

  it('is faster with its sensor from every one of 50 random starts', () => {
    for (let s = 1; s <= 50; s++) expect(speed(mixed, false, {}, s)).toBeGreaterThan(speed(mixed, true, {}, s));
  });

  it('weak muscles (60%): keeps about 70% of its speed with the sensor, drops to about the CPG level without', () => {
    expect(speed(mixed, false, force(0.6)) / speed(mixed, false)).toBeCloseTo(0.73, 1);
    expect(speed(reflex, false, force(0.6)) / speed(reflex, false)).toBeCloseTo(0.72, 1);
    expect(speed(cpg, false, force(0.6)) / speed(cpg, false)).toBeCloseTo(0.62, 1);
    expect(Math.abs(speed(mixed, true, force(0.6)) - speed(cpg, false, force(0.6)))).toBeLessThan(0.03);
  });

  it('strong muscles (140%): 0.73 with its sensor, faster than the CPG (0.63) and the reflexive walker', () => {
    expect(speed(mixed, false, force(1.4))).toBeCloseTo(0.73, 2);
    expect(speed(cpg, false, force(1.4))).toBeCloseTo(0.63, 2);
    expect(speed(reflex, false, force(1.4))).toBeLessThan(speed(mixed, false, force(1.4)));
  });

  it('wide swing range (about ±37°): the sensor misleads it (0.58 vs 0.63 cut), but it does not collapse like the reflexive walker', () => {
    const wide = { forwardAngleLimit: 0.65, backwardAngleLimit: -0.65 };
    expect(speed(mixed, false, wide)).toBeCloseTo(0.58, 2);
    expect(speed(mixed, true, wide)).toBeCloseTo(0.635, 2);
    expect(speed(reflex, false, wide)).toBeLessThan(0.2);
  });
});

describe('"Change the body": every walker in a changed body (walking explorable, step 9)', () => {
  const run = (id: keyof typeof WALKERS, ch: Partial<BodyChange>, cut = false) =>
    evaluateWalker({ ...WALKERS[id].params(changedBody({ ...NORMAL_BODY, ...ch })), sensorCut: cut }, defaultRun, new RandomState(1));
  const rel = (id: keyof typeof WALKERS, ch: Partial<BodyChange>) => run(id, ch) / run(id, {});

  it('the roster is in order of size: 1-neuron RPG, 2-neuron CPG, 3-neuron RPG, 5-neuron CPG, 5-neuron MPG', () => {
    expect(WALKER_IDS.map((k) => `${WALKERS[k].neurons} ${WALKERS[k].kind}`)).toEqual(['1 RPG', '2 CPG', '3 RPG', '5 CPG', '5 MPG']);
  });

  it('long legs, weak muscles: the CPGs drop to just over half, the RPGs barely notice, the MPG keeps 92% (0.34 with its sensor cut)', () => {
    const ch = { force: 0.5, legs: 2 };
    expect(rel('beer', ch)).toBeCloseTo(0.54, 2);
    expect(rel('cpg2', ch)).toBeCloseTo(0.57, 2);
    expect(rel('reflex3', ch)).toBeCloseTo(0.97, 2);
    expect(rel('reflex1', ch)).toBeCloseTo(1.02, 2);
    expect(rel('mixed', ch)).toBeCloseTo(0.92, 2);
    expect(run('mixed', ch, true)).toBeCloseTo(0.34, 2);
  });

  it('legs twice as long: RPGs and MPG +44%, CPGs +7% and +14%', () => {
    for (const id of ['reflex1', 'reflex3', 'mixed'] as const) expect(rel(id, { legs: 2 })).toBeCloseTo(1.44, 2);
    expect(rel('beer', { legs: 2 })).toBeCloseTo(1.07, 2);
    expect(rel('cpg2', { legs: 2 })).toBeCloseTo(1.14, 2);
  });

  it('swing range about ±37 degrees: the 1-neuron RPG collapses to 22%, the CPGs barely notice', () => {
    expect(rel('reflex1', { range: 0.65 })).toBeCloseTo(0.22, 2);
    expect(rel('beer', { range: 0.65 })).toBeGreaterThan(0.95);
    expect(rel('cpg2', { range: 0.65 })).toBeGreaterThan(0.95);
  });

  it('three ways to walk: sensor cut leaves the 1-neuron RPG at 0 and the 3-neuron RPG at about a fifth', () => {
    expect(run('reflex1', {}, true)).toBeCloseTo(0, 3);
    expect(run('reflex3', {}, true) / run('reflex3', {})).toBeCloseTo(0.2, 1);
  });
});
