import { describe, expect, it } from 'vitest';
import { leggedAgent } from '../src/sim/agents/legged';
import evolvedPresets from '../src/sim/agents/legged/evolvedPresets.json';
import { decodeGenome, defaultRanges, defaultRun, encodeGenome, evaluateWalker, genomeSize, type WalkerParams } from '../src/sim/agents/legged/walker';
import { defaultBody, type LegBodyParams } from '../src/sim/agents/legged/body';
import { changedBody, NORMAL_BODY, WALKER_IDS, WALKERS, type BodyChange } from '../src/ui/explore/walker/walkers';
import { RandomState } from '../src/sim/core/random';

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
    expect(rec.t.length).toBe(2002);
    expect(rec.channels.o1.length).toBe(2002);
    expect(rec.summary.avgVelocity).toBeCloseTo(0.6148865077875117, 15);
  });

  it('genome labels match genome size', () => {
    const e = leggedAgent.defaultEvoConfig({ ...leggedAgent.defaultParams(), controller: 'sensor' });
    expect(leggedAgent.genomeLabels(e).length).toBe(leggedAgent.genomeSize(e));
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

  it('is faster with its sensor at every muscle strength from 50% to 150% (within 0.001 at 110%)', () => {
    for (let f = 0.5; f <= 1.501; f += 0.1) expect(speed(mixed, false, force(f))).toBeGreaterThan(speed(mixed, true, force(f)) - 0.0015);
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
