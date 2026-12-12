// The paper's incremental evolution with this site's port of Beer's TSearch (the "real-valued genetic algorithm"
// of the Beer lab's papers): a population seeded with center-crossing networks is evolved on the fixed cycle of
// environments (stage 1) and, once successful, on random sequences (stage 2). Worker-safe; the command-line
// driver is scripts/evolve-ultrastable.ts.
//
// Gap: the paper gives the population size (100) and nothing else about the search. Everything in
// `defaultUltrastableSearch` is our choice.

import { RandomState } from '../../core/random';
import { defaultSearchConfig, TSearch, type BatchEvaluator, type SearchConfig } from '../../core/tsearch';
import {
  decodeUltrastable, evaluateUltrastable, seedCenterCrossing, ultrastableGenomeSize, type UltrastableEvoConfig,
} from './index';
import { stableEquilibria } from './analysis';
import { defaultTrial, stage1Fitness, stage2Fitness, transitionTable, type TrialOptions, type UltrastableCircuit } from './model';

export interface UltrastableSearch {
  seed: number;
  populationSize: number;
  /** Most generations spent on stage 1, and generations of stage 2 (only for populations that pass stage 1). */
  stage1Generations: number;
  stage2Generations: number;
  /**
   * "Populations that are successful in this stage, move on to a second stage": a population moves on in the
   * generation its best stage-1 fitness first exceeds this. Gap: the paper gives no criterion for this step; 0.98
   * is its criterion for a successful three-neuron run.
   */
  stage1Success: number;
  mutationVariance: number;
  crossoverProbability: number;
  crossover: SearchConfig['crossover'];
  elitistFraction: number;
  maxExpectedOffspring: number;
  /** Seed the initial population with center-crossing networks (the paper does). */
  centerCrossing: boolean;
}

export const defaultUltrastableSearch: UltrastableSearch = {
  seed: 1,
  populationSize: 100,
  stage1Generations: 1000,
  stage2Generations: 300,
  stage1Success: 0.98,
  mutationVariance: 0.1,
  crossoverProbability: 0.5,
  crossover: 'uniform',
  elitistFraction: 0.04,
  maxExpectedOffspring: 1.1,
  centerCrossing: true,
};

/** A fixed test of a finished circuit, the same for every run: used to pick and to report the result. */
export interface UltrastableTest {
  /** Eq. 2 on the cycle 1, 2, ..., 2^C, 1. */
  stage1: number;
  /** Eq. 2 averaged over 20 seeded random sequences of 12 changes. */
  stage2: number;
  /** The worst eq.-2 score over every ordered pair of environments (each met 4 times in seeded random sequences). */
  worstTransition: number;
  /** Stage 1 again at half the integration step. */
  stage1HalfStep: number;
  /**
   * Stage 1 again with every environment lasting five times longer. A circuit that holds each adapted state on
   * an attractor keeps its score; one that only lingers there (a slow transient that outlasts 200 time units) loses it.
   */
  stage1Long: number;
  /** How many environments have a stable equilibrium inside their region with the proxy at 0. */
  attractorRegions: number;
}

export function testCircuit(c: UltrastableCircuit, trial: TrialOptions = defaultTrial): UltrastableTest {
  const table = transitionTable(c, new RandomState(7), trial);
  return {
    stage1: stage1Fitness(c, trial),
    stage2: stage2Fitness(c, new RandomState(11), 20, 12, trial),
    worstTransition: Math.min(...table.map((r) => r.score)),
    stage1HalfStep: stage1Fitness(c, { ...trial, dt: trial.dt / 2 }),
    stage1Long: stage1Fitness(c, { ...trial, envDuration: 5 * trial.envDuration }),
    attractorRegions: new Set(stableEquilibria(c, 0).map((e) => e.region).filter((r) => r >= 0)).size,
  };
}

export interface UltrastableRun {
  seed: number;
  /** Generation at which stage 1 ended, and the best stage-1 fitness then. */
  stage1Generations: number;
  stage1Best: number;
  /** Whether the population moved on to stage 2, and for how many generations. */
  passedStage1: boolean;
  stage2Generations: number;
  genome: number[];
  circuit: UltrastableCircuit;
  test: UltrastableTest;
  /** For runs that went on to stage 2: the circuit that passed stage 1, and its test. */
  stage1Circuit?: UltrastableCircuit;
  stage1Test?: UltrastableTest;
  /** Best fitness per generation (stage 1, then stage 2). */
  history: number[];
}

/**
 * One evolutionary run. For the mechanistic fitness functions (config.fitness other than 'behavior') there is a
 * single stage of `stage1Generations`.
 */
export async function evolveUltrastable(config: UltrastableEvoConfig, search: UltrastableSearch = defaultUltrastableSearch,
  onGeneration?: (stage: 1 | 2, gen: number, best: number, avg: number) => boolean | void): Promise<UltrastableRun> {
  const behavior = config.fitness === 'behavior';
  let stage: 1 | 2 = 1, seeded = !search.centerCrossing, cfg: UltrastableEvoConfig = { ...config, stage: 1 };
  // TSearch hands the evaluator its own genome arrays, so the first batch (the random initial population) can be
  // rewritten in place: that is how the population is seeded without touching the search itself.
  const evaluator: BatchEvaluator = async (jobs) => {
    if (!seeded) {
      for (const j of jobs) seedCenterCrossing(j.genome, cfg);
      seeded = true;
    }
    return jobs.map((j) => {
      const rs = RandomState.fromSnapshot(j.rs);
      const perf = evaluateUltrastable(j.genome, cfg, rs);
      return { perf, rs: rs.snapshot() };
    });
  };
  const s = new TSearch({
    ...defaultSearchConfig,
    vectorSize: ultrastableGenomeSize(config),
    populationSize: search.populationSize,
    maxGenerations: search.stage1Generations,
    seed: search.seed,
    mutationVariance: search.mutationVariance,
    crossoverProbability: search.crossoverProbability,
    crossover: search.crossover,
    elitistFraction: search.elitistFraction,
    maxExpectedOffspring: search.maxExpectedOffspring,
    // The mechanistic coverage fitness starts from a random point: re-evaluate the elite every generation
    reEvaluate: config.fitness === 'coverage' || config.fitness === 'combined',
  }, evaluator);
  const history: number[] = [];
  let stop = false;
  await s.run((g) => {
    history.push(g.best);
    if (onGeneration?.(1, g.gen, g.bestSoFar, g.avg) === false) stop = true;
    return !(stop || (behavior && g.bestSoFar > search.stage1Success));
  });
  const stage1Generations = s.gen, stage1Best = s.bestPerf;
  const passedStage1 = behavior && stage1Best > search.stage1Success;
  let best = s.bestVector.slice(), stage2Generations = 0;
  const stage1Circuit = passedStage1 ? decodeUltrastable(best, config) : undefined;
  if (passedStage1 && search.stage2Generations > 0 && !stop) {
    // Stage 2: same population, random sequences. Fitness is now a random variable, so everyone (the elite too)
    // is evaluated afresh each generation.
    stage = 2;
    cfg = { ...config, stage };
    s.config.reEvaluate = true;
    s.config.maxGenerations = stage1Generations + search.stage2Generations;
    while (!s.done) {
      const g = await s.step();
      history.push(g.best);
      stage2Generations++;
      if (onGeneration?.(2, g.gen, g.best, g.avg) === false) break;
    }
    // The best of the final population on a fixed test (not on its own lucky draw): the ten fittest are compared
    const order = s.perf.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]).slice(0, 10);
    let top = -1;
    for (const [, i] of order) {
      const c = decodeUltrastable(s.population[i], config);
      const score = stage2Fitness(c, new RandomState(11), 20, 12, config.trial);
      if (score > top) { top = score; best = s.population[i].slice(); }
    }
  }
  const circuit = decodeUltrastable(best, config);
  const run: UltrastableRun = { seed: search.seed, stage1Generations, stage1Best, passedStage1, stage2Generations, genome: Array.from(best), circuit, test: testCircuit(circuit, config.trial), history };
  if (stage1Circuit && stage2Generations > 0) {
    run.stage1Circuit = stage1Circuit;
    run.stage1Test = testCircuit(stage1Circuit, config.trial);
  }
  return run;
}
