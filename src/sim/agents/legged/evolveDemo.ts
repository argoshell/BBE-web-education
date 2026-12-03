// A short evolutionary run for the walker explorable: Beer's TSearch evolving a small CPG walker for average
// speed, with snapshots of the best walker so far at a few generations. Runs in a worker job.

import { RandomState } from '../../core/random';
import { defaultSearchConfig, localEvaluator, TSearch } from '../../core/tsearch';
import { defaultBody, type ControllerKind } from './body';
import { decodeGenome, defaultRanges, defaultRun, evaluateWalker, genomeSize, type WalkerParams } from './walker';

export interface EvolveDemoResult {
  /** Best-so-far and population-average fitness (average speed) per generation. */
  best: number[];
  avg: number[];
  /** The best walker so far at selected generations. */
  snapshots: { gen: number; fitness: number; params: WalkerParams }[];
}

const SNAPSHOT_GENS = [0, 1, 2, 3, 5, 8, 12, 20, 30, 45, 60, 80, 100, 150, 200];

export async function evolveWalkerDemo(a: { seed: number; gens: number; pop: number; size: number; controller?: ControllerKind; mutationVariance?: number }): Promise<EvolveDemoResult> {
  const spec = { controller: a.controller ?? 'cpg', size: a.size, ranges: defaultRanges };
  const search = { ...defaultSearchConfig, vectorSize: genomeSize(spec), populationSize: a.pop, maxGenerations: a.gens, seed: a.seed, mutationVariance: a.mutationVariance ?? defaultSearchConfig.mutationVariance };
  const fitness = (g: ArrayLike<number>) => evaluateWalker(decodeGenome(g, spec, defaultBody), defaultRun, new RandomState(1));
  const s = new TSearch(search, localEvaluator((g) => fitness(g)));
  const out: EvolveDemoResult = { best: [], avg: [], snapshots: [] };
  await s.run((g) => {
    out.best.push(Math.max(0, g.bestSoFar));
    out.avg.push(g.avg);
    if (SNAPSHOT_GENS.includes(g.gen) || g.gen === a.gens) out.snapshots.push({ gen: g.gen, fitness: Math.max(0, g.bestSoFar), params: decodeGenome(s.bestVector, spec, defaultBody) });
  });
  return out;
}
