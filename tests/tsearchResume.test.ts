// A search saved between generations and restored (through JSON, as the evolution scripts store it) carries on
// exactly as one that never stopped.

import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import { mapSearchParameter, TSearch, type BatchEvaluator, type GenerationRecord, type SearchConfig } from '../src/sim/core/tsearch';

// A noisy evaluation, so the individuals' random states matter too
const noisy: BatchEvaluator = async (jobs) => jobs.map((j) => {
  const rs = RandomState.fromSnapshot(j.rs);
  let s = 0;
  for (let i = 0; i < j.genome.length; i++) s += (mapSearchParameter(j.genome[i], -10, 10) - i) ** 2;
  const perf = 1000 - s + rs.gaussianRandom(0, 20);
  return { perf, rs: rs.snapshot() };
});

const base: SearchConfig = {
  vectorSize: 5, populationSize: 24, maxGenerations: 14, seed: 11, selection: 'rank', reproduction: 'ga',
  crossover: 'twopoint', elitistFraction: 0.1, maxExpectedOffspring: 1.1, mutationVariance: 0.1,
  crossoverProbability: 0.5, constrain: true, reEvaluate: false,
};

const summary = (g: GenerationRecord) => ({ gen: g.gen, perfs: Array.from(g.perfs), best: g.best, avg: g.avg, bestSoFar: g.bestSoFar });

describe('TSearch save and restore', () => {
  const configs: SearchConfig[] = [
    base,
    { ...base, crossover: 'uniform', reEvaluate: true },
    { ...base, reproduction: 'hill' },
    { ...base, selection: 'fitprop', crossoverProbability: 0 },
  ];
  for (const cfg of configs) {
    it(`gives the same generations for ${cfg.reproduction}/${cfg.selection}/${cfg.crossover}${cfg.reEvaluate ? '/reeval' : ''}`, async () => {
      const whole = new TSearch(cfg, noisy);
      const all: ReturnType<typeof summary>[] = [];
      await whole.run((g) => { all.push(summary(g)); });

      // Stop after generation 5, keep only the JSON, and carry on to the end
      const first = new TSearch({ ...cfg, maxGenerations: 5 }, noisy);
      const parts: ReturnType<typeof summary>[] = [];
      await first.run((g) => { parts.push(summary(g)); });
      const saved = JSON.parse(JSON.stringify(first.saveState())) as ReturnType<TSearch['saveState']>;
      const rest = TSearch.fromState(saved, noisy, { maxGenerations: cfg.maxGenerations });
      expect(rest.gen).toBe(5);
      await rest.run((g) => { parts.push(summary(g)); });

      expect(parts).toEqual(all);
      const a = whole.saveState(), b = rest.saveState();
      expect({ ...b, config: undefined, nextId: undefined }).toEqual({ ...a, config: undefined, nextId: undefined });
      expect(b.nextId).toBe(a.nextId);
      expect(rest.bestPerf).toBe(whole.bestPerf);
    });
  }

  it('reports nothing and changes nothing when restored at the end', async () => {
    const s = new TSearch(base, noisy);
    await s.run();
    const state = s.saveState();
    const again = TSearch.fromState(state, noisy);
    let calls = 0;
    await again.run(() => { calls++; });
    expect(calls).toBe(0);
    expect(again.saveState()).toEqual(state);
  });

  it('refuses to save before the search starts, and a state that does not fit its configuration', async () => {
    const s = new TSearch(base, noisy);
    expect(() => s.saveState()).toThrow();
    await s.initialize();
    const state = s.saveState();
    expect(() => TSearch.fromState({ ...state, population: state.population.slice(1) }, noisy)).toThrow();
  });
});
