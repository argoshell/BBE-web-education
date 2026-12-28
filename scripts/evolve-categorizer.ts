// Evolves circle/diamond discriminators for the visual agent, following the protocol of Beer (1996, 2003): one seed per
// call, printing one JSON line.
//   npx tsx scripts/evolve-categorizer.ts <seed> [generations = 300] [population = 200] [sensor bias range, e.g. -10,0]
// Bilaterally symmetric, 47 parameters; 24 starting offsets over ±50 for each shape, objects falling at 3; score 1 − d for
// circles and d for diamonds, d the final horizontal distance clipped to 45 and scaled to 1. The winner is scored again on
// 10,000 random offsets (5,000 a shape), the paper's test of generalization.

import { CTRNN } from '../src/sim/core/ctrnn';
import { RandomState } from '../src/sim/core/random';
import { defaultSearchConfig, localEvaluator, TSearch } from '../src/sim/core/tsearch';
import { decodeVisual, defaultVisualRanges, runTrial, trialScore, visualAgent, type VisualEvoConfig } from '../src/sim/agents/visual';

const seed = Number(process.argv[2]), gens = Number(process.argv[3] ?? 300), pop = Number(process.argv[4] ?? 200);
const sensorBias = process.argv[5] ? (process.argv[5].split(',').map(Number) as [number, number]) : undefined;
const evo: VisualEvoConfig = {
  symmetric: true, ranges: { ...defaultVisualRanges, ...(sensorBias ? { sensorBias } : {}) },
  trials: { count: 24, range: 50, vy: -3, size: 30, other: 'diamond' }, dt: 0.1, maxDistance: 45,
};
const search = { ...defaultSearchConfig, vectorSize: visualAgent.genomeSize(evo), populationSize: pop, maxGenerations: gens, seed };
const s = new TSearch(search, localEvaluator((g, rs) => visualAgent.evaluate(g, evo, rs)));
const t0 = Date.now();
await s.run((g) => { if (g.gen % 50 === 0) console.error(`seed ${seed} gen ${g.gen} best ${g.bestSoFar.toFixed(4)} (${((Date.now() - t0) / 1000).toFixed(0)}s)`); });
const genome = Array.from(s.bestVector, (v) => Number(v.toFixed(6))), circuit = decodeVisual(genome, true, evo.ranges);
let general: number[] | null = null;
if (s.bestPerf > 0.97) {
  const rs = new RandomState(1000 + seed), ns = CTRNN.fromParams(circuit), sum = [0, 0];
  for (let k = 0; k < 5000; k++) (['circle', 'diamond'] as const).forEach((shape, i) => { sum[i] += trialScore(shape, runTrial(ns, { shape, offset: rs.uniformRandom(-50, 50), vy: -3, size: 30 }, 0.1), 45); });
  general = sum.map((v) => Number((v / 5000).toFixed(4)));
}
console.log(JSON.stringify({ seed, gens, pop, sensorBias: sensorBias ?? null, fitness: Number(s.bestPerf.toFixed(5)), general, seconds: Math.round((Date.now() - t0) / 1000), genome }));
