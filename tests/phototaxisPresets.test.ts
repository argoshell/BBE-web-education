// What the committed phototaxis presets do (src/sim/agents/phototaxis/presets.json). Each preset carries the
// measurements made with scripts/phototaxis-experiments.ts; the tests replay the first trial of each experiment from
// the genotype (same seeds, same protocol) and check that it gives the recorded outcome, then check what the
// recorded outcomes say about each robot.
import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import {
  defaultEval, disruptionTest, frozenInversionTest, GAIN_DISRUPTIONS, heldFraction, inversionTest, longTermStability, NEURONS, photoPresets, phototaxisAgent,
  presetRobot, presetWorld, robotFitness, runLifetime, type DisruptionResult, type PhotoPreset,
} from '../src/sim/agents/phototaxis';

interface Outcome { atTime: number; early: number; adapted: boolean; timeToAdaptation: number | null; heldAfter: number | null; weightChange: number; looseTime: number | null }
interface Measured {
  seeds: { stability: number; inversion: number; fig5: number; gains: number };
  protocol: { stabilitySources: number; inversionAt: number; sourcesAfter: number; gainAt: number; gainSourcesAfter: number };
  stability: { sources: number; held: number; quarters: number[]; stable: boolean; homeo: number; weightDrift: number }[];
  inversion: Outcome[];
  frozenInversion: Outcome[];
  fig5: { requested: number; time: number; adapted: number; runs: number; mean: number | null; std: number | null; times: (number | null)[] }[];
  gains: { name: string; results: Outcome[] }[];
}
const measured = (p: PhotoPreset) => p.measured as unknown as Measured;
/** Trials in which phototaxis was lost and then regained. */
const recovered = (o: Outcome[]) => o.filter((x) => x.adapted && (x.timeToAdaptation ?? 0) > 0);

/** A replayed trial gives the recorded outcome (the record is rounded: times to 0.1, fractions to 2 or 3 places). */
function expectSame(r: DisruptionResult, rec: Outcome): void {
  expect(r.adapted).toBe(rec.adapted);
  expect(r.atTime).toBeCloseTo(rec.atTime, 0);
  expect(r.early).toBeCloseTo(rec.early, 2);
  expect(r.weightChange).toBeCloseTo(rec.weightChange, 2);
  if (rec.adapted) {
    expect(r.timeToAdaptation).toBeCloseTo(rec.timeToAdaptation!, 0);
    expect(r.after).toBeCloseTo(rec.heldAfter!, 2);
  } else expect(Number.isNaN(r.timeToAdaptation)).toBe(true);
  if (rec.looseTime === null) expect(r.looseSource).toBe(-1);
  else expect(r.looseTime).toBeCloseTo(rec.looseTime, 0);
}
/** Trials in which phototaxis was lost and then regained under the looser reading. */
const looseRecovered = (o: Outcome[]) => o.filter((x) => x.looseTime !== null && x.looseTime > 0);

describe('phototaxis presets', () => {
  it('there are presets with distinct ids, each offered by the agent with and without an inversion', () => {
    expect(photoPresets.length).toBeGreaterThan(0);
    expect(new Set(photoPresets.map((p) => p.id)).size).toBe(photoPresets.length);
    const names = (phototaxisAgent.presets ?? []).map((x) => x.name);
    for (const p of photoPresets) expect(names.filter((n) => n.startsWith(p.name)).length).toBe(2);
  });

  for (const p of photoPresets) {
    describe(`${p.id}: ${p.name}`, () => {
      const robot = presetRobot(p.id), world = presetWorld(p.id), m = measured(p);

      it('decodes to an 8-neuron robot in the world it was evolved in', () => {
        expect(robot.net.size).toBe(NEURONS);
        expect(robot.net.weights.length).toBe(NEURONS * NEURONS);
        expect(world.T).toBe(p.evolved.T);
        expect(p.genotype.real.length).toBe(146);
        expect(p.genotype.rules.length).toBe(64);
      });

      it('scores close to its recorded fitness on fresh evaluations', () => {
        const r = robotFitness(robot, { ...defaultEval, world, weights: p.evolved.weights, evaluations: 20 }, new RandomState(4242));
        expect(Math.abs(r.fitness - p.fitness.re)).toBeLessThan(0.08);
        expect(Math.abs(r.fh - p.fitness.fh)).toBeLessThan(0.1);
      });

      it('approaches and stays near the first sources of a new life', () => {
        for (const seed of [11, 12, 13]) {
          const life = runLifetime(robot, { world, seed, sources: 8 });
          expect(heldFraction(life.sources)).toBeGreaterThanOrEqual(0.75);
          // it ends most presentations much closer than it started
          expect(life.sources.filter((s) => s.df < 0.5 * s.di).length).toBeGreaterThanOrEqual(6);
        }
      });

      it('long-term stability: the recorded run is reproduced', () => {
        const rec = m.stability[0], s = longTermStability(robot, world, m.seeds.stability, rec.sources);
        expect(s.stable).toBe(rec.stable);
        expect(s.held).toBeCloseTo(rec.held, 2);
        s.quarters.forEach((q, i) => expect(q).toBeCloseTo(rec.quarters[i], 2));
      });

      it('inversion of the sensors: the recorded trial is reproduced, and plasticity changed the weights', () => {
        const r = inversionTest(robot, world, m.seeds.inversion, m.protocol.inversionAt, m.protocol.sourcesAfter);
        expectSame(r, m.inversion[0]);
        expect(r.atTime).toBeGreaterThanOrEqual(m.protocol.inversionAt);
        expect(r.weightChange).toBeGreaterThan(0);
      });

      it('the same inversion with plasticity frozen: the recorded trial is reproduced, and no weight moves', () => {
        const r = frozenInversionTest(robot, world, m.seeds.inversion, m.protocol.inversionAt, m.protocol.sourcesAfter);
        expectSame(r, m.frozenInversion[0]);
        expect(r.weightChange).toBe(0);
      });

      it('a gain disruption (right motor -50%): the recorded trial is reproduced', () => {
        const g = GAIN_DISRUPTIONS[0], rec = m.gains.find((x) => x.name === g.name)!.results[0];
        expectSame(disruptionTest(robot, { world, seed: m.seeds.gains, atTime: m.protocol.gainAt, sourcesAfter: m.protocol.gainSourcesAfter, disruption: g.disruption }), rec);
      });

      const ok = recovered(m.inversion);
      if (ok.length >= 2) {
        const times = ok.map((x) => x.timeToAdaptation!), k = m.inversion.findIndex((x) => x.adapted && (x.timeToAdaptation ?? 0) > 0);
        it('a trial that recovers: phototaxis before, a long maladaptive period, recovery within the measured range, phototaxis afterwards; none of it with plasticity frozen', () => {
          const r = inversionTest(robot, world, m.seeds.inversion + k, m.protocol.inversionAt, m.protocol.sourcesAfter);
          expect(r.before).toBeGreaterThanOrEqual(0.6);
          // Lost within the first ten sources after the swap: at once for the 2000 rule's robots (checked for each
          // below), after a few sources at most for the one with directional damping.
          expect(r.early).toBeLessThanOrEqual(0.5);
          expect(r.adapted).toBe(true);
          expect(r.timeToAdaptation).toBeGreaterThanOrEqual(Math.min(...times) - 1);
          expect(r.timeToAdaptation).toBeLessThanOrEqual(Math.max(...times) + 1);
          // the maladaptive period lasts many presentations, far from the sources
          expect(r.timeToAdaptation).toBeGreaterThan(10 * world.T);
          expect(r.maladaptiveDistance).toBeGreaterThan(4 * 4);
          expect(r.after).toBeGreaterThanOrEqual(0.5);
          const f = frozenInversionTest(robot, world, m.seeds.inversion + k, m.protocol.inversionAt, m.protocol.sourcesAfter);
          expect(f.adapted).toBe(false);
        });
      }
    });
  }
});

describe('what each preset is for', () => {
  const get = (id: string) => measured(photoPresets.find((p) => p.id === id)!);

  it('adapts: phototaxis for at least 100 sources; after an inversion it is lost at once and returns in some trials, never with plasticity frozen', () => {
    const m = get('adapts');
    for (const s of m.stability) expect(s.quarters[0]).toBeGreaterThanOrEqual(0.9);
    for (const x of m.inversion) expect(x.early).toBeLessThanOrEqual(0.2);
    const ok = recovered(m.inversion);
    expect(ok.length).toBeGreaterThanOrEqual(2);
    expect(ok.length).toBeLessThan(m.inversion.length);
    // tens of thousands of time units, as in the paper's Figures 3 and 5
    for (const x of ok) expect(x.timeToAdaptation!).toBeGreaterThan(10000);
    expect(m.frozenInversion.filter((x) => x.adapted).length).toBe(0);
    // the looser reading counts more recoveries, sooner, and still none frozen
    const loose = looseRecovered(m.inversion);
    expect(loose.length).toBeGreaterThan(ok.length);
    for (const x of loose) expect(x.looseTime!).toBeGreaterThan(10000);
    expect(looseRecovered(m.frozenInversion).length).toBe(0);
  });

  it('alleles3: evolved with three alleles and half the noise; recovers from the inversion in most trials, never frozen, but loses phototaxis by itself in normal life', () => {
    const p = photoPresets.find((x) => x.id === 'alleles3')!, m = measured(p), w = presetWorld('alleles3');
    expect(Math.max(...p.genotype.rules)).toBeLessThanOrEqual(2);
    expect(p.evolved.command).toContain('--alleles 3');
    expect([w.sensorNoiseRange, w.motorNoiseRange]).toEqual([0.125, 0.125]);
    for (const x of m.inversion) expect(x.early).toBeLessThanOrEqual(0.3);
    expect(recovered(m.inversion).length).toBeGreaterThanOrEqual(7);
    expect(looseRecovered(m.inversion).length).toBeGreaterThanOrEqual(7);
    expect(m.frozenInversion.filter((x) => x.adapted).length).toBe(0);
    expect(looseRecovered(m.frozenInversion).length).toBe(0);
    // with nothing changed it holds the early sources and then loses them: not long-term stable
    for (const s of m.stability) { expect(s.stable).toBe(false); expect(s.quarters[1]).toBeLessThanOrEqual(0.1); }
  });

  it('stable: phototaxis for 200 sources, and never again after an inversion', () => {
    const m = get('stable');
    for (const s of m.stability) expect(Math.min(s.quarters[0], s.quarters[1])).toBeGreaterThanOrEqual(0.9);
    expect(m.inversion.filter((x) => x.adapted).length).toBe(0);
    expect(m.frozenInversion.filter((x) => x.adapted).length).toBe(0);
  });

  it('t800: with plasticity frozen it holds every source after the inversion; with plasticity on it holds the first ones and then loses them', () => {
    const m = get('t800');
    expect(presetWorld('t800').T).toBe(800);
    for (const x of m.frozenInversion) {
      expect(x.adapted).toBe(true);
      expect(x.timeToAdaptation).toBe(0);
      expect(x.heldAfter!).toBeGreaterThanOrEqual(0.99);
    }
    for (const x of m.inversion) {
      expect(x.early).toBeGreaterThanOrEqual(0.8);
      if (x.adapted) expect(x.heldAfter!).toBeLessThanOrEqual(0.25);
    }
    expect(recovered(m.inversion).length).toBe(0);
  });

  it('nofh: evolved with no weight on F_H, few neurons stay in bounds; phototaxis for 100 sources, and never again after an inversion', () => {
    const p = photoPresets.find((x) => x.id === 'nofh')!, m = measured(p);
    expect(p.evolved.weights.fh).toBe(0);
    expect(p.fitness.fh).toBeLessThan(0.35);
    for (const s of m.stability) expect(s.quarters[0]).toBeGreaterThanOrEqual(0.9);
    expect(m.inversion.filter((x) => x.adapted).length).toBe(0);
    expect(m.frozenInversion.filter((x) => x.adapted).length).toBe(0);
  });

  it('quiet: evolved with noise of half the width, stable over 400 sources in every trial, and never again after an inversion', () => {
    const m = get('quiet'), w = presetWorld('quiet');
    expect([w.sensorNoiseRange, w.motorNoiseRange]).toEqual([0.125, 0.125]);
    for (const s of m.stability) {
      expect(s.sources).toBe(400);
      expect(s.stable).toBe(true);
    }
    expect(m.inversion.filter((x) => x.adapted).length).toBe(0);
    expect(m.frozenInversion.filter((x) => x.adapted).length).toBe(0);
  });
});
