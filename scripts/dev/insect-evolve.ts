// Evolve the six-legged insect's 50 parameters (src/sim/agents/hexapod), starting around the one-legged mixed
// walker's circuit with no coupling between legs, or around a saved insect.
//   npx tsx scripts/dev/insect-evolve.ts --seed 1 --gens 200 --out insect.json [--from insect.json | --scratch] [--robust]
// Fitness: mean speed over random starting states (3); with --robust also over growth (x0.8, x1.25), slopes
// (+-10 degrees) and with the sensors cut (Beer's mixed condition).

import { readFileSync, writeFileSync } from 'node:fs';
import mixed from '../../src/sim/agents/legged/mixedWalker.json';
import { grownBody, type InsectController } from '../../src/sim/agents/hexapod/body';
import { decodeInsect, defaultInsectRun, encodeInsect, evaluateInsect, INSECT_GENOME_SIZE, type InsectRun } from '../../src/sim/agents/hexapod/insect';
import { RandomState } from '../../src/sim/core/random';
import { defaultSearchConfig, localEvaluator, TSearch } from '../../src/sim/core/tsearch';

const args = Object.fromEntries(process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]?.startsWith('--') ? '1' : all[i + 1] ?? '1']] : acc), []));
const search = { ...defaultSearchConfig, vectorSize: INSECT_GENOME_SIZE, populationSize: Number(args.pop ?? 64), maxGenerations: Number(args.gens ?? 200), seed: Number(args.seed ?? 1), mutationVariance: Number(args.mut ?? 0.02) };
const deg = Math.PI / 180;
const conditions: Partial<InsectRun>[] = args.robust
  ? [{}, { body: grownBody(0.8) }, { body: grownBody(1.25) }, { slope: 10 * deg }, { slope: -10 * deg }, { sensorCut: true }]
  : [{}];
const starts = [11, 12, 13];

function score(c: InsectController) {
  let s = 0, n = 0;
  for (const cond of conditions) for (const seed of starts) { s += evaluateInsect(c, { ...defaultInsectRun, ...cond, seed }).speed; n++; }
  return s / n;
}

const start: InsectController = args.from ? JSON.parse(readFileSync(args.from, 'utf8')).controller
  : { leg: mixed.circuit, sensorWeights: mixed.sensorWeights, cross: [0, 0, 0, 0, 0], inter: [0, 0, 0, 0, 0] };
const base = encodeInsect(start);
// --scratch: start from random circuits, as Beer did (no seeding)
const ts = new TSearch(search, localEvaluator((g) => score(decodeInsect(g))));
await ts.initialize();
if (!args.scratch) {
const rs = new RandomState(search.seed + 1000);
ts.population.forEach((v, i) => {
  for (let k = 0; k < v.length; k++) v[k] = Math.max(-1, Math.min(1, base[k] + (i === 0 ? 0 : rs.gaussianRandom(0, k >= 40 ? 0.04 : 0.0025))));
  ts.perf[i] = score(decodeInsect(v));
});
}
await ts.run((g) => { if (g.gen % 20 === 0) console.error(`[${search.seed}] gen ${g.gen} best ${g.bestSoFar.toFixed(4)}`); });
const best = decodeInsect(ts.bestVector);
const r = evaluateInsect(best, { ...defaultInsectRun, seed: 1 });
console.error(`[${search.seed}${args.robust ? ' robust' : ''}] fitness ${score(best).toFixed(4)} | seed 1: speed ${r.speed.toFixed(3)} unsupported ${r.fallen.toFixed(2)}`);
if (args.out) writeFileSync(args.out, JSON.stringify({ seed: search.seed, robust: !!args.robust, fitness: score(best), controller: best }, null, 1));
