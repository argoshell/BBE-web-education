// Evolve a "mixed" walker (Beer 1995, AI 72: sensors sometimes available, sometimes not): a sensor-equipped
// controller scored on its mean speed with the leg-angle sensor working and with it cut.
//   npx tsx scripts/dev/walker-mixed.ts --size 5 --seed 1 --gens 300 --out mixed.json

import { writeFileSync } from 'node:fs';
import { defaultBody } from '../../src/sim/agents/legged/body';
import { decodeGenome, defaultRanges, defaultRun, evaluateWalker, genomeSize } from '../../src/sim/agents/legged/walker';
import { RandomState } from '../../src/sim/core/random';
import { defaultSearchConfig, localEvaluator, TSearch } from '../../src/sim/core/tsearch';

const args = Object.fromEntries(process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
const spec = { controller: 'sensor' as const, size: Number(args.size ?? 5), ranges: defaultRanges };
const search = { ...defaultSearchConfig, vectorSize: genomeSize(spec), populationSize: 96, maxGenerations: Number(args.gens ?? 300), seed: Number(args.seed ?? 1) };
const fitness = (g: ArrayLike<number>) => {
  const p = decodeGenome(g, spec, defaultBody);
  const run = { ...defaultRun };
  const intact = evaluateWalker(p, run, new RandomState(1)), cut = evaluateWalker({ ...p, sensorCut: true }, run, new RandomState(1));
  return (intact + cut) / 2;
};
const s = new TSearch(search, localEvaluator((g) => fitness(g)));
await s.run((g) => { if (g.gen % 50 === 0) console.error(`gen ${g.gen} best ${g.bestSoFar.toFixed(4)}`); });
const p = decodeGenome(s.bestVector, spec, defaultBody);
const intact = evaluateWalker(p, defaultRun, new RandomState(1)), cut = evaluateWalker({ ...p, sensorCut: true }, defaultRun, new RandomState(1));
console.error(`seed ${search.seed}: intact ${intact.toFixed(4)} cut ${cut.toFixed(4)}`);
if (args.out) writeFileSync(args.out, JSON.stringify({ seed: search.seed, intact, cut, params: p }, null, 1));
