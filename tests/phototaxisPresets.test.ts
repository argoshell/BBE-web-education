// What the committed phototaxis presets do (src/sim/agents/phototaxis/presets.json). Each preset carries the
// measurements made with scripts/phototaxis-experiments.ts; the tests replay trials of each experiment from the
// genotype (same seeds, same protocol) and check that they give the recorded outcomes, then check what the recorded
// outcomes say about each robot. Replayed per preset: the re-evaluated fitness, the first stability run, the first
// inversion trial plastic and frozen, the first trial of all nine gain disruptions, and one point of Figure 5; for
// the six robots of "what each preset is for", also the other two stability runs and inversion trials 2 and 3,
// plastic and frozen (3 of 10; all ten take about 7 s per robot and kind).
import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import {
  adaptationVsInversionTime, BIAS_RANGE, decodeGenotype, defaultEval, defaultWorld, ETA_RANGE, frozenInversionTest, GAIN_DISRUPTIONS, GAIN_RANGE, gainDisruptionTests, heldFraction, inversionTest,
  longTermStability, NEURONS, photoPresets, phototaxisAgent, presetRobot, presetWorld, robotFitness, runLifetime, TAU_RANGE, WEIGHT_RANGE, type DisruptionResult, type PhotoPreset, type PhotoRecording,
  type StabilityResult,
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
/** A replayed stability run gives the recorded one (rounded to 3 places). */
function expectSameStability(s: StabilityResult, rec: Measured['stability'][number]): void {
  expect(s.sources).toBe(rec.sources);
  expect(s.stable).toBe(rec.stable);
  expect(Math.abs(s.held - rec.held)).toBeLessThan(6e-4);
  s.quarters.forEach((q, i) => expect(Math.abs(q - rec.quarters[i])).toBeLessThan(6e-4));
  expect(Math.abs(s.homeo - rec.homeo)).toBeLessThan(6e-4);
  expect(Math.abs(s.weightDrift - rec.weightDrift)).toBeLessThan(6e-4);
}
/**
 * Replays, beyond the first trial of each experiment (replayed for every preset below): the second and third
 * stability runs and the second and third inversion trials, plastic and frozen.
 */
function replayMore(id: string): void {
  const p = photoPresets.find((x) => x.id === id)!, m = measured(p), robot = presetRobot(id), world = presetWorld(id);
  expect(m.stability).toHaveLength(3); expect(m.inversion).toHaveLength(10); expect(m.frozenInversion).toHaveLength(10);
  for (const k of [1, 2]) {
    expectSameStability(longTermStability(robot, world, m.seeds.stability + k, m.protocol.stabilitySources), m.stability[k]);
    expectSame(inversionTest(robot, world, m.seeds.inversion + k, m.protocol.inversionAt, m.protocol.sourcesAfter), m.inversion[k]);
    expectSame(frozenInversionTest(robot, world, m.seeds.inversion + k, m.protocol.inversionAt, m.protocol.sourcesAfter), m.frozenInversion[k]);
  }
}

describe('phototaxis presets', () => {
  it('the agent offers each preset as its robot in its world, with and without an inversion at the third source; the first is the default', () => {
    expect(photoPresets.length).toBeGreaterThan(0);
    expect(new Set(photoPresets.map((p) => p.id)).size).toBe(photoPresets.length);
    const offered = phototaxisAgent.presets;
    expect(offered).toHaveLength(2 * photoPresets.length + 1);
    for (const p of photoPresets) {
      const mine = offered.filter((x) => x.name.startsWith(p.name));
      expect(mine.map((x) => x.name)).toEqual([`${p.name} (${p.fitness.re.toFixed(3)})`, `${p.name}: sensors swapped at the third source`]);
      const [plain, swapped] = mine.map((x) => x.params());
      for (const s of [plain, swapped]) {
        expect(s.robot).toEqual(presetRobot(p.id));
        expect(s.world).toEqual(presetWorld(p.id));
        expect(s.weights).toEqual(p.evolved.weights);
      }
      expect(plain.run).toMatchObject({ sources: 6, events: [] });
      expect(swapped.run).toMatchObject({ sources: 8, events: [{ atSource: 2, swap: true }] });
    }
    expect(phototaxisAgent.defaultParams()).toEqual(offered[0].params());
    // The inversion variant, simulated: the sensors are exchanged from the third source on
    const rec = phototaxisAgent.simulate(offered[photoPresets.length].params()) as PhotoRecording;
    expect(rec.sources).toHaveLength(8);
    rec.t.forEach((_, k) => expect(rec.channels.swapped[k]).toBe(rec.channels.source[k] >= 2 ? 1 : 0));
    expect(rec.channels.source[rec.t.length - 1]).toBe(7);
    // The last one is no evolved robot: the middle of every range and no plastic rule
    const mid = offered[offered.length - 1].params().robot;
    expect(mid.net.rules.every((r) => r === 3)).toBe(true);
    expect([mid.net.weights[9], mid.net.taus[3], mid.net.biases[3]]).toEqual([0, 2.2, 0]);
  });

  for (const p of photoPresets) {
    describe(`${p.id}: ${p.name}`, () => {
      const robot = presetRobot(p.id), world = presetWorld(p.id), m = measured(p);

      it('is the robot its genotype decodes to, within the paper\'s ranges, in the world its run\'s command names', () => {
        expect(robot).toEqual(decodeGenotype(p.genotype, p.gainMode));
        expect(robot.net.size).toBe(NEURONS);
        expect(p.genotype.real.length).toBe(146);
        expect(p.genotype.rules.length).toBe(64);
        const within = (xs: number[], [lo, hi]: [number, number], n: number) => { expect(xs).toHaveLength(n); for (const x of xs) { expect(x).toBeGreaterThanOrEqual(lo); expect(x).toBeLessThanOrEqual(hi); } };
        within(robot.net.weights, WEIGHT_RANGE, 64); within(robot.net.etas, ETA_RANGE, 64); within(robot.net.taus, TAU_RANGE, 8); within(robot.net.biases, BIAS_RANGE, 8);
        within([robot.motorGain, robot.sensorGain], GAIN_RANGE, 2);
        // The world: the defaults, but for the settings named in the command that reproduces the run
        const flag = (name: string) => { const f = new RegExp(`--${name} (\\S+)`).exec(p.evolved.command); return f ? f[1] : null; };
        const expected = {
          ...defaultWorld, T: Number(flag('T')),
          sensorNoiseRange: Number(flag('srange') ?? defaultWorld.sensorNoiseRange), motorNoiseRange: Number(flag('mrange') ?? defaultWorld.motorNoiseRange),
          ...(flag('directional') === 'true' ? { dampingDirectional: true } : {}),
        };
        expect(world).toEqual(expected);
        expect(world.T).toBe(p.evolved.T);
        // a copy: changing it does not change the preset
        world.distance[0] = -1;
        expect(presetWorld(p.id).distance).toEqual([50, 100]);
        world.distance[0] = 50;
      });

      it('its re-evaluated fitness is reproduced: mean minus 0.2 standard deviations over 50 evaluations of 6 sources (seed of scripts/phototaxis-experiments.ts)', () => {
        const r = robotFitness(robot, { ...defaultEval, world, weights: p.evolved.weights, evaluations: 50 }, new RandomState(990001));
        expect(r.fitness).toBeCloseTo(p.fitness.re, 12);
        expect(r.fd).toBeCloseTo(p.fitness.fd, 12);
        expect(r.fp).toBeCloseTo(p.fitness.fp, 12);
        expect(r.fh).toBeCloseTo(p.fitness.fh, 12);
        expect(r.fitness).toBeCloseTo(r.mean - 0.2 * r.std, 12);
        expect(r.std).toBeGreaterThan(0);
      }, 20000);

      it('approaches and stays near the first sources of a new life', () => {
        for (const seed of [11, 12, 13]) {
          const life = runLifetime(robot, { world, seed, sources: 8 });
          expect(heldFraction(life.sources)).toBeGreaterThanOrEqual(0.75);
          // it ends most presentations much closer than it started
          expect(life.sources.filter((s) => s.df < 0.5 * s.di).length).toBeGreaterThanOrEqual(6);
        }
      });

      it('long-term stability: the recorded run is reproduced', () => {
        expect(m.protocol.stabilitySources).toBe(400);
        expectSameStability(longTermStability(robot, world, m.seeds.stability, m.protocol.stabilitySources), m.stability[0]);
      }, 20000);

      it('inversion of the sensors: the recorded trial is reproduced, and plasticity changed the weights', () => {
        const r = inversionTest(robot, world, m.seeds.inversion, m.protocol.inversionAt, m.protocol.sourcesAfter);
        expectSame(r, m.inversion[0]);
        expect(r.atTime).toBeGreaterThanOrEqual(m.protocol.inversionAt);
        expect(r.weightChange).toBeGreaterThan(0);
      }, 20000);

      it('the same inversion with plasticity frozen: the recorded trial is reproduced, and no weight moves', () => {
        const r = frozenInversionTest(robot, world, m.seeds.inversion, m.protocol.inversionAt, m.protocol.sourcesAfter);
        expectSame(r, m.frozenInversion[0]);
        expect(r.weightChange).toBe(0);
      }, 20000);

      it('the nine gain disruptions of section 5.3: the first recorded trial of each is reproduced', () => {
        const all = gainDisruptionTests(robot, world, m.seeds.gains, m.protocol.gainAt, m.protocol.gainSourcesAfter);
        expect(m.gains.map((g) => g.name)).toEqual(GAIN_DISRUPTIONS.map((g) => g.name));
        expect(all.map((g) => g.name)).toEqual(m.gains.map((g) => g.name));
        all.forEach((g, i) => {
          expectSame(g.result, m.gains[i].results[0]);
          expect(g.result.atTime).toBeGreaterThanOrEqual(m.protocol.gainAt);
        });
        // every disruption of a trial comes at the same change of source
        expect(new Set(all.map((g) => g.result.atSource)).size).toBe(1);
      }, 30000);

      it('Figure 5: the recorded point with the most trials that adapt is reproduced (5 trials)', () => {
        const rec = m.fig5.reduce((a, b) => (b.adapted > a.adapted ? b : a));
        const [pt] = adaptationVsInversionTime(robot, world, [rec.requested], [0, 1, 2, 3, 4].map((k) => m.seeds.fig5 + k), m.protocol.sourcesAfter);
        // the record is rounded to whole time units
        const same = (got: number, want: number | null) => { if (want === null) expect(got).toBeNaN(); else expect(Math.abs(got - want)).toBeLessThanOrEqual(0.5); };
        expect(pt.requested).toBe(rec.requested);
        expect(pt.runs).toBe(5);
        expect(rec.runs).toBe(5);
        expect(pt.adapted).toBe(rec.adapted);
        same(pt.time, rec.time);
        same(pt.mean, rec.mean);
        same(pt.std, rec.std);
        pt.times.forEach((t, k) => same(t, rec.times[k]));
        expect(pt.time).toBeGreaterThanOrEqual(rec.requested);
      }, 30000);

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
        }, 20000);
      }
    });
  }
});

describe('what each preset is for', () => {
  const get = (id: string) => measured(photoPresets.find((p) => p.id === id)!);

  it('adapts: phototaxis for at least 100 sources; after an inversion it is lost at once and returns in some trials, never with plasticity frozen', () => {
    const m = get('adapts');
    replayMore('adapts');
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
  }, 30000);

  it('alleles3: evolved with three alleles and half the noise; recovers from the inversion in most trials, never frozen, but loses phototaxis by itself in normal life', () => {
    const p = photoPresets.find((x) => x.id === 'alleles3')!, m = measured(p), w = presetWorld('alleles3');
    replayMore('alleles3');
    expect(Math.max(...p.genotype.rules)).toBeLessThanOrEqual(2);
    expect(presetRobot('alleles3').net.rules.includes(3)).toBe(false);
    expect(p.evolved.command).toContain('--alleles 3');
    expect([w.sensorNoiseRange, w.motorNoiseRange]).toEqual([0.125, 0.125]);
    for (const x of m.inversion) expect(x.early).toBeLessThanOrEqual(0.3);
    expect(recovered(m.inversion).length).toBeGreaterThanOrEqual(7);
    expect(looseRecovered(m.inversion).length).toBeGreaterThanOrEqual(7);
    expect(m.frozenInversion.filter((x) => x.adapted).length).toBe(0);
    expect(looseRecovered(m.frozenInversion).length).toBe(0);
    // with nothing changed it holds the early sources and then loses them: not long-term stable
    for (const s of m.stability) { expect(s.stable).toBe(false); expect(s.quarters[1]).toBeLessThanOrEqual(0.1); }
  }, 30000);

  it('stable: phototaxis for 200 sources, and never again after an inversion', () => {
    const m = get('stable');
    replayMore('stable');
    for (const s of m.stability) expect(Math.min(s.quarters[0], s.quarters[1])).toBeGreaterThanOrEqual(0.9);
    expect(m.inversion.filter((x) => x.adapted).length).toBe(0);
    expect(m.frozenInversion.filter((x) => x.adapted).length).toBe(0);
  }, 30000);

  it('t800: with plasticity frozen it holds every source after the inversion; with plasticity on it holds the first ones and then loses them', () => {
    const m = get('t800');
    replayMore('t800');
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
  }, 30000);

  it('nofh: evolved with no weight on F_H, few neurons stay in bounds; phototaxis for 100 sources, and never again after an inversion', () => {
    const p = photoPresets.find((x) => x.id === 'nofh')!, m = measured(p);
    replayMore('nofh');
    expect(p.evolved.weights.fh).toBe(0);
    expect(p.fitness.fh).toBeLessThan(0.35);
    for (const s of m.stability) expect(s.quarters[0]).toBeGreaterThanOrEqual(0.9);
    expect(m.inversion.filter((x) => x.adapted).length).toBe(0);
    expect(m.frozenInversion.filter((x) => x.adapted).length).toBe(0);
  }, 30000);

  it('quiet: evolved with noise of half the width, stable over 400 sources in every trial, and never again after an inversion', () => {
    const m = get('quiet'), w = presetWorld('quiet');
    replayMore('quiet');
    expect([w.sensorNoiseRange, w.motorNoiseRange]).toEqual([0.125, 0.125]);
    for (const s of m.stability) {
      expect(s.sources).toBe(400);
      expect(s.stable).toBe(true);
    }
    expect(m.inversion.filter((x) => x.adapted).length).toBe(0);
    expect(m.frozenInversion.filter((x) => x.adapted).length).toBe(0);
  }, 30000);
});
