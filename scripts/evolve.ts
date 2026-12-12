// Command-line evolution for any agent, e.g. for generating presets:
//   npx tsx scripts/evolve.ts --agent walker --controller cpg --size 5 --pop 96 --gens 250 --seed 1 [--out file.json]
//   npx tsx scripts/evolve.ts --agent visual --pop 96 --gens 1000 --seed 1 --out visual.json
//   npx tsx scripts/evolve.ts --agent oscillator --size 3 --cc true --fitness period --period 10
//   npx tsx scripts/evolve.ts --agent guided --task size|aperture|both --xmode uniform --xprob 0.5 --gens 1000
//   npx tsx scripts/evolve.ts --agent orientation --kind reactive|dynamical --pop 50 --gens 200
//   npx tsx scripts/evolve.ts --agent chemotaxis --gens 100 --xprob 0.5 --xmode uniform --elitism 0.1 (main.cpp's settings)
//   npx tsx scripts/evolve.ts --agent ultrastable --size 3 --constrained 2 --target input|gain --ranges figures|text --stage 1
//     (one stage, no center-crossing seeding; the paper's two-stage runs are scripts/evolve-ultrastable.ts)
// Prints progress to stderr and the best individual's parameters as JSON.

import { readFileSync, writeFileSync } from 'node:fs';
import type { AnyAgentModule } from '../src/sim/agent';
import { agentModules } from '../src/sim/agents/registry';
import type { ControllerKind } from '../src/sim/agents/legged/body';
import { defaultUltrastableEvo, type RangeReading } from '../src/sim/agents/ultrastable';
import { defaultSearchConfig, localEvaluator, TSearch } from '../src/sim/core/tsearch';

const args = Object.fromEntries(
  process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
// A mistyped flag would otherwise be ignored and start a long default run
const KNOWN = ['agent', 'controller', 'size', 'duration', 'randomize', 'cc', 'fitness', 'period', 'task', 'posstep', 'sizestep', 'dt', 'mode', 'blind',
  'inter', 'trials', 'trialseed', 'kind', 'sequences', 'stage', 'symmetric', 'pop', 'gens', 'seed', 'mutvar', 'repro', 'crossover', 'xprob', 'xmode',
  'elitism', 'init', 'radius', 'out', 'constrained', 'target', 'ranges'];
const unknown = Object.keys(args).filter((k) => !KNOWN.includes(k));
if (unknown.length) {
  const head = readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((_l, i, all) => all.slice(0, i + 1).every((x) => x.startsWith('//'))).join('\n');
  console.error((unknown.includes('help') ? '' : `Unknown option${unknown.length > 1 ? 's' : ''}: ${unknown.map((k) => '--' + k).join(', ')}\n`) + head);
  process.exit(unknown.includes('help') ? 0 : 1);
}
const agent: AnyAgentModule = agentModules[args.agent ?? 'walker'];
if (!agent) throw new Error(`Unknown agent ${args.agent}`);

const base = agent.defaultParams();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let evo: any = agent.defaultEvoConfig(base);
if (agent.id === 'walker') {
  evo = {
    ...evo,
    spec: { ...evo.spec, controller: (args.controller ?? 'cpg') as ControllerKind, size: Number(args.size ?? 5) },
    run: { ...evo.run, duration: Number(args.duration ?? 220), randomize: args.randomize === 'true' },
  };
}
if (agent.id === 'oscillator') {
  evo = {
    ...evo,
    size: Number(args.size ?? 2),
    centerCrossing: args.cc === 'true',
    fitness: { kind: args.fitness ?? 'change', targetPeriod: Number(args.period ?? 10) },
  };
}
if (agent.id === 'guided') {
  // main.cpp evolves on 'both'; reduce the grid with --posstep/--sizestep for quicker runs
  evo = {
    ...evo,
    task: args.task ?? 'both',
    grid: { ...evo.grid, posStep: Number(args.posstep ?? evo.grid.posStep), sizeStep: Number(args.sizestep ?? evo.grid.sizeStep) },
  };
}
if (agent.id === 'chemotaxis') {
  evo = { ...evo, size: Number(args.size ?? evo.size), mode: args.mode === 'kinesis' ? 'kinesis' : 'taxis', run: { ...evo.run, dt: Number(args.dt ?? evo.run.dt) } };
}
function isNumeric(v: string | undefined): v is string {
  return v !== undefined && v.trim() !== '' && Number.isFinite(Number(v));
}

if (agent.id === 'memory') evo = { ...evo, task: args.task ?? 'vertical', blindAfter: Number(args.blind ?? evo.blindAfter) };
if (agent.id === 'attention') evo = { ...evo, inter: Number(args.inter ?? evo.inter), trials: Number(args.trials ?? evo.trials), seed: Number(args.trialseed ?? evo.seed) };
if (agent.id === 'orientation') evo = { ...evo, kind: args.kind ?? 'dynamical' };
if (agent.id === 'learning') evo = { ...evo, mode: args.mode ?? evo.mode, size: Number(args.size ?? evo.size), stage: Number(args.stage ?? evo.stage), sequences: Number(args.sequences ?? evo.sequences) };
if (agent.id === 'relcat') evo = { ...evo, symmetric: args.symmetric === 'true' };
if (agent.id === 'ultrastable') {
  evo = {
    ...defaultUltrastableEvo(Number(args.size ?? 2), Number(args.constrained ?? 2), args.target === 'gain' ? 'gain' : 'input', (args.ranges ?? 'figures') as RangeReading),
    stage: Number(args.stage ?? 1),
    trials: Number(args.trials ?? 4),
  };
}
const search = {
  ...defaultSearchConfig,
  vectorSize: agent.genomeSize(evo),
  populationSize: Number(args.pop ?? 96),
  maxGenerations: Number(args.gens ?? 250),
  seed: Number(args.seed ?? 1),
  mutationVariance: Number(args.mutvar ?? defaultSearchConfig.mutationVariance),
  reproduction: (args.repro ?? (args.mode === 'hill' ? 'hill' : 'ga')) as 'ga' | 'hill',
  // Crossover: --xprob <probability> --xmode uniform|twopoint. For compatibility, --crossover accepts either.
  crossoverProbability: Number(args.xprob ?? (isNumeric(args.crossover) ? args.crossover : defaultSearchConfig.crossoverProbability)),
  crossover: (args.xmode ?? (args.crossover && !isNumeric(args.crossover) ? args.crossover : defaultSearchConfig.crossover)) as 'uniform' | 'twopoint',
  elitistFraction: Number(args.elitism ?? defaultSearchConfig.elitistFraction),
};

// --init run.json [--radius r]: search a neighbourhood of an earlier result's genome (search vector g in [-1, 1]
// maps to init + r·g, clipped to [-1, 1]), e.g. to continue evolution on a larger trial set.
const init: number[] | null = args.init ? JSON.parse(readFileSync(args.init, 'utf8')).genome : null;
const radius = Number(args.radius ?? 0.3);
const toGenome = (g: ArrayLike<number>) => (init ? Float64Array.from(init, (v, k) => Math.max(-1, Math.min(1, v + radius * g[k]))) : Float64Array.from(g));
const s = new TSearch(search, localEvaluator((g, rs) => agent.evaluate(toGenome(g), evo, rs)));
const t0 = Date.now();
const every = Math.max(1, Math.round(search.maxGenerations / 20));
await s.run((g) => {
  if (g.gen % every === 0 || g.gen === search.maxGenerations)
    console.error(`gen ${g.gen} best ${g.bestSoFar.toFixed(4)} avg ${g.avg.toFixed(4)} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
});
const bestGenome = toGenome(s.bestVector);
const best = agent.decode(bestGenome, evo);
console.error(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s; best ${s.bestPerf.toFixed(4)}`);
const out = { agent: agent.id, seed: search.seed, fitness: s.bestPerf, evo, genome: Array.from(bestGenome), params: best };
if (args.out) writeFileSync(args.out, JSON.stringify(out, null, 1));
else console.log(JSON.stringify(out));
