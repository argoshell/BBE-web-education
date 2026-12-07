// Evolve 3-neuron walkers for the neuromodulation explorable (Yoder & Izquierdo 2018): CPG (no sensor), RPG
// (sensor) or MPG (sensor, scored with and without it), with or without sinusoidal modulation (A = 0.5) during
// evolution, over 2200 time units.
//   npx tsx scripts/dev/nm-evolve.ts --kind cpg|rpg|mpg --mod 0|1 --seed 1 --gens 150 [--form weights|state] --out f.json
// --form picks where M acts (see ModForm in neuromod.ts); the default is weight scaling.
import { writeFileSync } from 'node:fs';
import { defaultBody } from '../../src/sim/agents/legged/body';
import { decodeGenome, defaultRanges, genomeSize } from '../../src/sim/agents/legged/walker';
import { nmSpeed, robustness, type ModForm, type Modulation } from '../../src/sim/agents/legged/neuromod';
import { defaultSearchConfig, localEvaluator, TSearch } from '../../src/sim/core/tsearch';
const args = Object.fromEntries(process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
const kind = args.kind ?? 'cpg', withMod = args.mod === '1', form = (args.form ?? 'weights') as ModForm;
const spec = { controller: kind === 'cpg' ? 'cpg' as const : 'sensor' as const, size: 3, ranges: { ...defaultRanges, tau: [0.5, 10] as [number, number] } };
const mod: Modulation = withMod ? { kind: 'sine', amplitude: 0.5 } : { kind: 'constant', m: 1 };
const fit = (g: ArrayLike<number>) => {
  const p = decodeGenome(g, spec, defaultBody);
  const s = Math.max(0, nmSpeed(p, mod, undefined, form));
  return kind === 'mpg' ? (s + Math.max(0, nmSpeed(p, mod, true, form))) / 2 : s;
};
const search = { ...defaultSearchConfig, vectorSize: genomeSize(spec), populationSize: Number(args.pop ?? 96), maxGenerations: Number(args.gens ?? 150), seed: Number(args.seed ?? 1) };
const ts = new TSearch(search, localEvaluator((g) => fit(g)));
await ts.run();
const p = decodeGenome(ts.bestVector, spec, defaultBody);
const res = { kind, withMod, seed: search.seed, fitness: fit(ts.bestVector), form, speed: nmSpeed(p, { kind: 'constant', m: 1 }, undefined, form), robustness: robustness(p, undefined, 50, form), robustnessWeights: robustness(p), robustnessCut: kind === 'mpg' ? robustness(p, true, 50, form) : undefined, params: p };
console.error(`[${form} ${kind} mod=${withMod ? 1 : 0} ${search.seed}] fitness ${res.fitness.toFixed(3)} speed ${res.speed.toFixed(3)} robust ${res.robustness.toFixed(2)}`);
if (args.out) writeFileSync(args.out, JSON.stringify(res));
