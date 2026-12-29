// Parts of TSearch that the C++ search fixtures do not reach, checked against values worked out by hand from
// TSearch.cpp and random.cpp (EvolutionaryAgents 1.2): the second branch of Goldberg's fitness scaling, the seeds
// of the individuals' random states, which of several tied individuals is the best, and uniform crossover with
// two modules. The only numbers taken from elsewhere are ran1 draws of the C++ (tests/fixtures/reference.json).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import { TSearch, type BatchEvaluator, type SearchConfig } from '../src/sim/core/tsearch';

const ref = JSON.parse(readFileSync(new URL('./fixtures/reference.json', import.meta.url), 'utf8')) as {
  random: { seed: number; ran1: number[] }[];
};

const base: SearchConfig = {
  vectorSize: 1, populationSize: 8, maxGenerations: 1, seed: 1, selection: 'fitprop', reproduction: 'ga',
  crossover: 'twopoint', elitistFraction: 0, maxExpectedOffspring: 1.1, mutationVariance: 0.01,
  crossoverProbability: 0, constrain: true, reEvaluate: false,
};

/** The first batch (the initial population, in order) gets the given performances; every later individual gets `later`. */
function scripted(first: number[], later: number): BatchEvaluator {
  let calls = 0;
  return async (jobs) => jobs.map((j, i) => ({ perf: calls++ < first.length ? first[i] : later, rs: j.rs }));
}

/** Number of individuals born in generation `gen` that have `id` as their only parent. */
function childrenOf(s: TSearch, id: number, gen = 1): number {
  let k = 0;
  for (const r of s.archive.values()) if (r.born === gen && r.parents.length === 1 && r.parents[0] === id) k++;
  return k;
}

describe('fitness-proportionate selection: Goldberg scaling, by hand', () => {
  // Performances of the initial population, sorted (the search sorts them itself; below they are given by id):
  //   2.1875  2.1796875  2.171875  2.15625  2.140625  2.125  2.0390625  1
  // n = 8, sum 16, avg = 2, max = 2.1875, min = 1, FMultiple (maximum expected offspring) = 1.5: most of the
  // population near the best and one individual far below, as late in a run.
  // LinearScaleFactor (TSearch.cpp): the full scaling (the best gets FMultiple times the average) is used only if
  //   min > (FMultiple avg - max) / (FMultiple - 1) = (3 - 2.1875) / 0.5 = 1.625,
  // and 1 > 1.625 is false, so the second branch applies: m = avg / (avg - min) = 2 / 1 = 2, which sends the worst
  // individual to fitness 0 and leaves the average where it is:
  //   scaled = m (perf - avg) + avg = 2 perf - 2     (sum 16)
  //   expected offspring = n scaled / sum = perf - 1 = 1.1875  1.1796875  1.171875  1.15625  1.140625  1.125  1.0390625  0
  // (all exact in binary, so the running sums are exact too). The full scaling would have given
  // m = (FMultiple - 1) avg / (max - avg) = 5.33 and the worst a fitness of -3.33.
  // Baker's stochastic universal sampling then puts pointers at r0, r0 + 1, ... on the running sum
  //   1.1875  2.3671875  3.5390625  4.6953125  5.8359375  6.9609375  8  8
  // and an individual gets one child per pointer in its interval. r0 is the first draw after the n seeds and the
  // n genes of the initial population: draw number 2n + 1 of the search's random state.
  // Multiplying every performance by a constant changes none of this (m is a ratio of differences), so the same
  // offspring are expected with all performances times 4: avg - min = 4 instead of 1, m = 8 / 4.
  const squeezed = [1.1875, 1.1796875, 1.171875, 1.15625, 1.140625, 1.125, 1.0390625, 0];
  // The first branch, with differences below 1 (the C++ fixture searchQuadGAFitProp covers this branch, but only
  // with max - avg far above 1). Sorted performances
  //   2.5  2.25  2.125  2.0625  1.9375  1.875  1.75  1.5      sum 16, avg = 2, max = 2.5, min = 1.5, FMultiple = 1.5
  // min > (3 - 2.5) / 0.5 = 1 holds, so m = (FMultiple - 1) avg / (max - avg) = 0.5 * 2 / 0.5 = 2: scaled = 2 perf - 2
  // again, and expected offspring = perf - 1: the best gets FMultiple = 1.5, the worst 0.5.
  const full = [1.5, 1.25, 1.125, 1.0625, 0.9375, 0.875, 0.75, 0.5];

  const rankIds = [1, 5, 3, 7, 6, 0, 4, 2];
  /** Performances by individual id whose expected offspring, best first, are `expected` (performance = offspring + 1). */
  const byId = (expected: number[], scale = 1) => {
    const out = new Array<number>(8);
    rankIds.forEach((id, rank) => { out[id] = scale * (expected[rank] + 1); });
    return out;
  };
  const fit = { ...base, maxExpectedOffspring: 1.5 };
  /** Children of each individual, best first, when pointers r0, r0 + 1, ... run over the sum of `shares`. */
  const sample = (shares: number[], r0: number) => {
    let lo = 0;
    return shares.map((e) => {
      const k = Math.max(0, Math.ceil(lo + e - r0)) - Math.max(0, Math.ceil(lo - r0));
      lo += e;
      return k;
    });
  };

  const cases = [
    ['second branch', 'ga', squeezed, 1], ['second branch', 'ga', squeezed, 4], ['second branch', 'hill', squeezed, 1],
    ['full scaling', 'ga', full, 1],
  ] as const;
  for (const [name, reproduction, expected, scale] of cases)
    for (const r of ref.random) {
      it(`gives each parent the offspring worked out by hand (${name}, ${reproduction}, performances x ${scale}, seed ${r.seed})`, async () => {
        // (in hill climbing a child replaces its parent only if it is at least as good: 100 keeps every child)
        const perfs = byId([...expected], scale);
        const s = new TSearch({ ...fit, reproduction, seed: r.seed }, scripted(perfs, 100));
        await s.initialize();
        expect(Array.from(s.generations[0].perfs)).toEqual(perfs);
        await s.step();
        const got = rankIds.map((id) => childrenOf(s, id));
        expect(got).toEqual(sample([...expected], r.ran1[2 * 8]));
        if (expected === squeezed) {
          // What holds whatever r0 is: the worst has no child, and of the other seven one has two and the rest one
          expect(got[7]).toBe(0);
          expect(got.slice(0, 7).sort((a, b) => a - b)).toEqual([1, 1, 1, 1, 1, 1, 2]);
        } else expect(got.reduce((a, b) => a + b, 0)).toBe(8);
      });
    }

  it('keeps the elite and shares the other places in the same proportions', async () => {
    // Elitist fraction 0.25: floor(0.25 * 8 + 0.5) = 2 individuals are copied, and the pointers run over the
    // running sum of (n - 2) * fitness, 6/8 of the expected offspring above: each of the seven now expects less
    // than one child, so exactly one of them misses out (which one depends on r0) and the worst still has none.
    const r = ref.random[1];
    const s = new TSearch({ ...fit, elitistFraction: 0.25, seed: r.seed }, scripted(byId(squeezed), 0));
    await s.initialize();
    await s.step();
    const got = rankIds.map((id) => childrenOf(s, id));
    expect(got).toEqual(sample(squeezed.map((e) => 0.75 * e), r.ran1[2 * 8]));
    expect(got.slice().sort((a, b) => a - b)).toEqual([0, 0, 1, 1, 1, 1, 1, 1]);
    expect(got[7]).toBe(0);
    // The two best of generation 0 are still there, unchanged, in the first two places
    expect(Array.from(s.generations[1].ids.slice(0, 2))).toEqual([1, 5]);
    expect(Array.from(s.generations[1].perfs.slice(0, 2))).toEqual([2.1875, 2.1796875]);
  });
});

describe('random states of the individuals', () => {
  // TSearch::SetPopulationSize seeds individual i with rs.UniformRandomInteger(1, LONG_MAX), drawn in order from
  // the search's random state right after SetRandomSeed. UniformRandomInteger(min, max) is
  // (int) floor(0.5 + UniformRandom(min - 0.5, max + 0.5)) and UniformRandom(a, b) is (b - a) ran1() + a, so with
  // LONG_MAX = 2147483647 (a 32-bit long, as in the reference build) the i-th seed is
  //   floor(0.5 + (2147483647 * ran1_i + 0.5)),
  // where ran1_i is the i-th draw for that seed: those come from the C++ (the fixture holds the first 50).
  for (const r of ref.random) {
    it(`are seeded from the search's first draws as in the C++ (seed ${r.seed})`, async () => {
      const seen: number[] = [], firstDraw: number[] = [];
      const record: BatchEvaluator = async (jobs) => jobs.map((j) => {
        const rs = RandomState.fromSnapshot(j.rs);
        seen.push(j.rs.seed);
        firstDraw.push(rs.ran1());
        return { perf: 1, rs: rs.snapshot() };
      });
      const s = new TSearch({ ...base, selection: 'rank', populationSize: 50, seed: r.seed }, record);
      await s.initialize();
      const want = r.ran1.map((u) => Math.floor(0.5 + (2147483647 * u + 0.5)));
      expect(seen).toEqual(want);
      for (const v of seen) { expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(2147483647); }
      // The state handed to an evaluation is the one that seed gives, so a stochastic evaluation draws from it
      expect(firstDraw).toEqual(want.map((v) => new RandomState(v).ran1()));
    });
  }

  it('carry on from where the last evaluation left them', async () => {
    // EvaluateVector gets RandomStates[i] by reference: the second evaluation of a place continues its stream.
    // Hill climbing evaluates every place in every generation, so place i's second batch entry must be draw 2.
    const draws: number[][] = [];
    const record: BatchEvaluator = async (jobs) => {
      const batch: number[] = [];
      const out = jobs.map((j) => { const rs = RandomState.fromSnapshot(j.rs); batch.push(rs.ran1()); return { perf: 1, rs: rs.snapshot() }; });
      draws.push(batch);
      return out;
    };
    const r = ref.random[2];
    const s = new TSearch({ ...base, selection: 'rank', reproduction: 'hill', populationSize: 6, seed: r.seed }, record);
    await s.initialize();
    await s.step();
    const seeds = r.ran1.slice(0, 6).map((u) => Math.floor(0.5 + (2147483647 * u + 0.5)));
    const twice = seeds.map((v) => { const rs = new RandomState(v); return [rs.ran1(), rs.ran1()]; });
    expect(draws).toEqual([twice.map((d) => d[0]), twice.map((d) => d[1])]);
  });
});

describe('the best of several equal individuals', () => {
  it('is the first one, as in UpdatePopulationStatistics (perf > MaxPerf, strictly)', async () => {
    const s = new TSearch({ ...base, selection: 'rank', vectorSize: 3, populationSize: 5 }, scripted([2, 7, 7, 1, 7], 0));
    await s.initialize();
    expect(s.bestPerf).toBe(7);
    expect(s.bestId).toBe(1);
    expect(Array.from(s.bestVector)).toEqual(Array.from(s.archive.get(1)!.genome));
    // ...and with every performance equal it is the first individual of all
    const flat = new TSearch({ ...base, selection: 'rank', vectorSize: 3, populationSize: 5 }, scripted([3, 3, 3, 3, 3], 0));
    await flat.initialize();
    expect(flat.bestId).toBe(0);
    expect(Array.from(flat.bestVector)).toEqual(Array.from(flat.archive.get(0)!.genome));
  });
});

describe('uniform crossover with a crossover template', () => {
  it('exchanges whole modules, each with its own coin, when there are exactly two', async () => {
    // Template (1, 1, 2, 2): crossPoints = (1, 3), so UniformCrossover swaps genes 1-2 on one coin and genes 3-4
    // on another (TSearch.cpp returns early only when there are fewer than two cross points).
    const cfg: SearchConfig = {
      ...base, selection: 'rank', vectorSize: 4, populationSize: 40, crossover: 'uniform',
      crossoverProbability: 1, crossoverTemplate: [1, 1, 2, 2],
    };
    const s = new TSearch(cfg, scripted([], 1));
    await s.initialize();
    await s.step();
    const from = (child: Float64Array, parent: Float64Array, a: number) => child[a] === parent[a] && child[a + 1] === parent[a + 1];
    let mixed = 0, whole = 0;
    for (const rec of s.archive.values()) {
      if (rec.born !== 1 || rec.parents.length !== 2) continue;
      const p1 = s.archive.get(rec.parents[0])!.genome, p2 = s.archive.get(rec.parents[1])!.genome;
      // A child of two parents was not mutated: each module is one parent's, and at least one is the second parent's
      const a = from(rec.genome, p2, 0), b = from(rec.genome, p2, 2);
      expect(a || from(rec.genome, p1, 0)).toBe(true);
      expect(b || from(rec.genome, p1, 2)).toBe(true);
      expect(a || b).toBe(true);
      if (a && b) whole++; else mixed++;
    }
    // Each coin is fair, so of the children that took anything from the second parent a third took both modules
    expect(mixed).toBeGreaterThan(5);
    expect(whole).toBeGreaterThan(2);
  });
});
