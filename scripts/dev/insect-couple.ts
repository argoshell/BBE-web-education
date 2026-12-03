// Put six copies of a one-legged walker's circuit into the insect and evolve only the connections between them
// (cross-body and along each side, one weight per neuron), keeping the leg circuit fixed.
//   npx tsx scripts/dev/insect-couple.ts --walker beer --seed 1 --gens 120 --out beer.json
import { writeFileSync } from 'node:fs';
import { defaultInsectRun, evaluateInsect, insectFromWalker } from '../../src/sim/agents/hexapod/insect';
import { mapSearchParameter } from '../../src/sim/core/tsearch';
import { defaultSearchConfig, localEvaluator, TSearch } from '../../src/sim/core/tsearch';
import { WALKERS, type WalkerId } from '../../src/ui/explore/walker/walkers';

const args = Object.fromEntries(process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
const id = (args.walker ?? 'beer') as WalkerId;
const p = WALKERS[id].params(), n = p.circuit.size;
const decode = (g: ArrayLike<number>) => {
  const w = Array.from(g, (x) => mapSearchParameter(x, -16, 16));
  return insectFromWalker(p, w.slice(0, n), w.slice(n, 2 * n));
};
const score = (g: ArrayLike<number>) => { let s = 0; for (const seed of [11, 12, 13]) s += evaluateInsect(decode(g), { ...defaultInsectRun, seed }).speed; return s / 3; };
const search = { ...defaultSearchConfig, vectorSize: 2 * n, populationSize: Number(args.pop ?? 60), maxGenerations: Number(args.gens ?? 120), seed: Number(args.seed ?? 1), mutationVariance: 0.1 };
const ts = new TSearch(search, localEvaluator((g) => score(g)));
await ts.run();
const c = decode(ts.bestVector);
const r = evaluateInsect(c, { ...defaultInsectRun, seed: 1 });
console.error(`[${id} ${search.seed}] fitness ${score(ts.bestVector).toFixed(4)} | seed 1 speed ${r.speed.toFixed(3)} unsupported ${r.fallen.toFixed(2)} | uncoupled ${score(new Array(2 * n).fill(0)).toFixed(3)}`);
if (args.out) writeFileSync(args.out, JSON.stringify({ walker: id, seed: search.seed, fitness: score(ts.bestVector), cross: c.cross, inter: c.inter }, null, 1));
