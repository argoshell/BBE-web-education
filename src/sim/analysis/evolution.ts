// How a search finds a walker, for the explorable "Evolved, not designed": random circuits, the landscape of one-neuron
// walkers, a population climbing it, and what lies between two good circuits. Walkers and the search are the site's ports
// of Beer's leg and TSearch; the many-run results are stored in src/sim/agents/legged/searchRuns.json, made by
// scripts/evolution-search.ts. Checked in tests/evolution.test.ts.

import { RandomState } from '../core/random';
import { defaultSearchConfig, localEvaluator, TSearch } from '../core/tsearch';
import { defaultBody } from '../agents/legged/body';
import { decodeGenome, defaultRanges, defaultRun, evaluateWalker, genomeSize, type WalkerGenomeSpec, type WalkerParams } from '../agents/legged/walker';
import runs from '../agents/legged/searchRuns.json';

/** A walker that makes one long push and then stands still covers this much ground per time unit. */
export const ONE_PUSH = 0.125;
/** Faster than this, a walker has taken a second step: the search has "broken through". */
export const BREAKTHROUGH = 0.2;

export const speed = (p: WalkerParams): number => Math.max(0, evaluateWalker(p, defaultRun, new RandomState(1)));

// ---- three-neuron walkers with no sensor (15 numbers each)
export const SPEC3: WalkerGenomeSpec = { controller: 'cpg', size: 3, ranges: defaultRanges };
export const GENES3 = genomeSize(SPEC3);
export const walker3 = (genome: ArrayLike<number>): WalkerParams => decodeGenome(genome, SPEC3, defaultBody);

/** Speeds of `count` random three-neuron circuits, numbered from `from`, and the best of them. */
export function randomTries(from: number, count: number): { speeds: number[]; best: { speed: number; genome: number[] } } {
  const speeds: number[] = [];
  let best = { speed: -1, genome: [] as number[] };
  for (let k = 0; k < count; k++) {
    const rs = new RandomState(1 + from + k), genome = Array.from({ length: GENES3 }, () => rs.uniformRandom(-1, 1)), v = speed(walker3(genome));
    speeds.push(v);
    if (v > best.speed) best = { speed: v, genome };
  }
  return { speeds, best };
}

// ---- one-neuron walkers: every self-weight and bias, at one time constant
export const SLICE_TAU = 5;
export const RANGE = 16;
export const sliceWalker = (w: number, b: number): WalkerParams => ({ controller: 'one', circuit: { size: 1, taus: [SLICE_TAU], biases: [b], gains: [1], weights: [w] }, sensorWeights: [0], body: defaultBody });

/** Speeds on an n x n grid of cell centers: row j is bias (lowest first), column i self-weight. */
export function sliceMap(n: number): Float32Array {
  const out = new Float32Array(n * n), at = (k: number) => -RANGE + ((k + 0.5) * 2 * RANGE) / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out[j * n + i] = speed(sliceWalker(at(i), at(j)));
  return out;
}

export interface ClimbSettings { w: number; b: number; variance: number; seed: number }
export interface Climb { /** Each generation's population, as self-weight and bias. */ gens: [number, number][][]; best: number[]; avg: number[] }
export const CLIMB_POP = 40;

/** A population started in a small cluster and evolved by TSearch on the self-weight and the bias alone. */
export async function climb(s: ClimbSettings, gens: number): Promise<Climb> {
  const ev = localEvaluator((g) => speed(sliceWalker(g[0] * RANGE, g[1] * RANGE)));
  const search = new TSearch({ ...defaultSearchConfig, vectorSize: 2, populationSize: CLIMB_POP, maxGenerations: gens, seed: s.seed, mutationVariance: s.variance }, ev);
  await search.initialize();
  // Replace the random population TSearch starts with by the cluster, scored
  const st = search.saveState(), rs = new RandomState(s.seed), clip = (v: number) => Math.max(-1, Math.min(1, v));
  const population = st.population.map(() => [clip(s.w / RANGE + rs.gaussianRandom(0, 0.0015)), clip(s.b / RANGE + rs.gaussianRandom(0, 0.0015))]);
  const perf = population.map((g) => speed(sliceWalker(g[0] * RANGE, g[1] * RANGE)));
  const max = Math.max(...perf), mean = perf.reduce((a, v) => a + v, 0) / perf.length;
  const run = TSearch.fromState({
    ...st, population, perf, bestPerf: max, bestVector: population[perf.indexOf(max)], minPerf: Math.min(...perf), maxPerf: max, avgPerf: mean,
    perfVar: perf.reduce((a, v) => a + (v - mean) ** 2, 0) / (perf.length - 1),
  }, ev);
  const points = (p: ArrayLike<number>[]) => p.map((g): [number, number] => [g[0] * RANGE, g[1] * RANGE]);
  const out: Climb = { gens: [points(population)], best: [max], avg: [mean] };
  await run.run((g) => { out.gens.push(points(run.population)); out.best.push(g.best); out.avg.push(g.avg); });
  return out;
}

// ---- many searches, and the ten best walkers they found
interface SearchRuns {
  command: string; pop: number; runs: number; gens: number;
  /** For each mutation variance, the generation at which each run broke through (-1: not within `gens`). */
  wait: { variance: number; at: number[] }[];
  /** The same at variance 0.05, starting from center-crossing circuits. */
  centered: { variance: number; at: number[] };
  /** From the same populations at the moment they broke through, the median best speed in each later generation. */
  climb: { variance: number; median: number[] }[];
  /** The ten fastest of the runs, each from another search. */
  top: { seed: number; speed: number; genome: number[] }[];
  /** Best final speed of every run that broke through. */
  finals: number[];
}
export const RUNS = runs as SearchRuns;
export const TOP = RUNS.top;

/** The share of runs that have broken through by each generation 0..gens. */
export const brokenBy = (at: number[], gens: number): number[] =>
  Array.from({ length: gens + 1 }, (_, g) => at.filter((x) => x >= 0 && x <= g).length / at.length);

const mix = (a: number[], b: number[], t: number) => a.map((v, k) => v * (1 - t) + b[k] * t);
export const blended = (i: number, j: number, t: number): number[] => mix(TOP[i].genome, TOP[j].genome, t);
/** Speeds of the circuits along the straight line from top walker i to top walker j. */
export const blendLine = (i: number, j: number, steps: number): number[] => Array.from({ length: steps + 1 }, (_, k) => speed(walker3(blended(i, j, k / steps))));
export const averageOfTop = (): number[] => TOP[0].genome.map((_, k) => TOP.reduce((a, t) => a + t.genome[k], 0) / TOP.length);
/** The leg's own controller, which always knows where the leg is: the fastest this body can be driven. */
export const bestPossible = (): number => speed({ controller: 'perfect', circuit: { size: 0, taus: [], biases: [], gains: [], weights: [] }, sensorWeights: [], body: defaultBody });
