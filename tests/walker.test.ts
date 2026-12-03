import { describe, expect, it } from 'vitest';
import { leggedAgent } from '../src/sim/agents/legged';
import evolvedPresets from '../src/sim/agents/legged/evolvedPresets.json';
import { decodeGenome, defaultRanges, defaultRun, encodeGenome, evaluateWalker, genomeSize, type WalkerParams } from '../src/sim/agents/legged/walker';
import { defaultBody, type LegBodyParams } from '../src/sim/agents/legged/body';
import { WALKERS } from '../src/ui/explore/walker/walkers';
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
