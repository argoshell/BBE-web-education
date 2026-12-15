// Evolve the relational categorization agent of Beer & Williams (2015) (src/sim/agents/infodyn/model.ts).
//   npx tsx scripts/evolve-infodyn.ts --seed 1 [--gens 1000] [--pop 200] [--mutvar 0.05] [--still 5] [--out run.json]
// --still selects for passive agents: fitness is divided by 1 + (largest movement during a cue / still)^2.
// Williams, Beer & Gasser (2008) evolved populations of 200 for 1,000 generations; this uses the site's TSearch
// (rank-based selection, elitism, mutation only). The result records the fitness, the share of 1,000 random pairs
// categorized correctly, and how far the agent moves during the cue stage (passive agents hardly move).

import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { defaultSearchConfig, localEvaluator, TSearch } from '../src/sim/core/tsearch';
import { decode, EVAL_SIZES, fitness, generalization, GENOME_SIZE, randomPairs, runCue } from '../src/sim/agents/infodyn/model';

const { values: args } = parseArgs({ options: { seed: { type: 'string' }, gens: { type: 'string' }, pop: { type: 'string' }, mutvar: { type: 'string' }, still: { type: 'string' }, out: { type: 'string' } } });
const search = {
  ...defaultSearchConfig,
  vectorSize: GENOME_SIZE,
  populationSize: Number(args.pop ?? 200),
  maxGenerations: Number(args.gens ?? 1000),
  seed: Number(args.seed ?? 1),
  mutationVariance: Number(args.mutvar ?? defaultSearchConfig.mutationVariance),
};

const still = args.still ? Number(args.still) : undefined;
const s = new TSearch(search, localEvaluator((g) => fitness(decode(g), EVAL_SIZES, { still })));
const t0 = Date.now();
await s.run((g) => {
  if (g.gen % 100 === 0 || g.gen === search.maxGenerations)
    console.error(`seed ${search.seed} gen ${g.gen} best ${g.bestSoFar.toFixed(4)} avg ${g.avg.toFixed(4)} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
});
const genome = Array.from(s.bestVector), net = decode(genome);
const gen = generalization(net, randomPairs());
const cueMove = Math.max(...EVAL_SIZES.map((z) => runCue(net, z).maxDx));
const out = { seed: search.seed, still, fitness: s.bestPerf, task: fitness(net), random: gen, cueMove, search, genome };
console.error(`seed ${search.seed}: fitness ${s.bestPerf.toFixed(4)}, random mean ${gen.mean.toFixed(4)} correct ${gen.correct.toFixed(3)}, cue move ${cueMove.toFixed(2)}`);
if (args.out) writeFileSync(args.out, JSON.stringify(out));
else console.log(JSON.stringify(out));
