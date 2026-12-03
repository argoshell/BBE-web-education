// Evolve a "mixed" walker (Beer 1995: sensors sometimes available, sometimes not): a sensor-equipped controller
// that walks with its leg-angle sensor cut, and walks better with it.
//   npx tsx scripts/dev/walker-mixed.ts --fit bodies --size 5 --seed 1 --gens 400 --out mixed.json
// Fitness (--fit):
//   avg     mean speed with the sensor working and cut, standard body
//   bodies  the same mean over legs of different strength (maxLegForce x 0.6, 1, 1.4): a fixed rhythm can't suit all
//   gap     avg, plus a bonus for walking faster with the sensor than without (only once the cut walker walks)
// --seedCpg starts the population around Beer's 5-neuron CPG (sensor weights near zero); --from <json> around a
// walker saved by an earlier run.

import { readFileSync, writeFileSync } from 'node:fs';
import { beerCpg } from '../../src/sim/agents/legged';
import { defaultBody, type LegBodyParams } from '../../src/sim/agents/legged/body';
import { decodeGenome, defaultRanges, defaultRun, encodeGenome, evaluateWalker, genomeSize, type WalkerParams } from '../../src/sim/agents/legged/walker';
import { RandomState } from '../../src/sim/core/random';
import { defaultSearchConfig, localEvaluator, TSearch } from '../../src/sim/core/tsearch';

const args = Object.fromEntries(process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]?.startsWith('--') ? '1' : all[i + 1] ?? '1']] : acc), []));
const fit = args.fit ?? 'bodies';
const spec = { controller: 'sensor' as const, size: Number(args.size ?? 5), ranges: defaultRanges };
const search = { ...defaultSearchConfig, vectorSize: genomeSize(spec), populationSize: Number(args.pop ?? 96), maxGenerations: Number(args.gens ?? 400), seed: Number(args.seed ?? 1), mutationVariance: Number(args.mut ?? 0.05) };

export const forceScales = [0.6, 1, 1.4];
const bodyAt = (s: number): LegBodyParams => ({ ...defaultBody, maxLegForce: defaultBody.maxLegForce * s });
// --starts k: also score k randomized starting states (fixed seeds, so every genome sees the same ones)
const starts = Number(args.starts ?? 0);
const speedFrom = (p: WalkerParams, cut: boolean, body: LegBodyParams, seed: number) => evaluateWalker({ ...p, body, sensorCut: cut }, { ...defaultRun, randomize: seed > 0 }, new RandomState(seed || 1));
const speed = (p: WalkerParams, cut: boolean, body = defaultBody) => {
  let t = 0;
  for (let k = 0; k <= starts; k++) t += speedFrom(p, cut, body, k === 0 ? 0 : 100 + k);
  return t / (starts + 1);
};

function score(p: WalkerParams) {
  if (fit === 'bodies') {
    let intact = 0, cut = 0;
    for (const s of forceScales) { intact += speed(p, false, bodyAt(s)); cut += speed(p, true, bodyAt(s)); }
    intact /= forceScales.length; cut /= forceScales.length;
    return { intact, cut, f: (intact + cut) / 2 };
  }
  const intact = speed(p, false), cut = speed(p, true);
  const f = fit === 'gap' ? (intact + cut) / 2 + (cut > 0.3 ? 3 * Math.max(0, intact - cut) : 0) : (intact + cut) / 2;
  return { intact, cut, f };
}

const s = new TSearch(search, localEvaluator((g) => score(decodeGenome(g, spec, defaultBody)).f));
await s.initialize();
if (args.seedCpg || args.from) {
  const start: WalkerParams = args.from ? JSON.parse(readFileSync(args.from, 'utf8')).params : { controller: 'sensor', circuit: beerCpg, sensorWeights: [0, 0, 0, 0, 0], body: defaultBody };
  const base = encodeGenome(start, spec);
  const rs = new RandomState(search.seed + 1000);
  s.population.forEach((v, i) => { for (let k = 0; k < v.length; k++) v[k] = Math.max(-1, Math.min(1, base[k] + (i === 0 ? 0 : rs.gaussianRandom(0, 0.0025)))); s.perf[i] = score(decodeGenome(v, spec, defaultBody)).f; });
}
await s.run((g) => { if (g.gen % 50 === 0) console.error(`[${fit} ${search.seed}] gen ${g.gen} best ${g.bestSoFar.toFixed(4)}`); });
const p = decodeGenome(s.bestVector, spec, defaultBody);
const r = score(p);
const perBody = forceScales.map((f) => ({ force: f, intact: speed(p, false, bodyAt(f)), cut: speed(p, true, bodyAt(f)) }));
console.error(`[${fit} ${search.seed}${args.seedCpg ? ' seeded' : ''}] intact ${r.intact.toFixed(4)} cut ${r.cut.toFixed(4)} | ${perBody.map((b) => `${b.force}: ${b.intact.toFixed(3)}/${b.cut.toFixed(3)}`).join('  ')}`);
if (args.out) writeFileSync(args.out, JSON.stringify({ fit, seed: search.seed, seeded: !!args.seedCpg, intact: r.intact, cut: r.cut, perBody, params: p }, null, 1));
