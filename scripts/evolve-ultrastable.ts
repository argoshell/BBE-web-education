// Evolution runs for the ultrastability task (Izquierdo, Aguilera & Beer 2013), with the paper's two stages:
// a population seeded with center-crossing networks evolves on the fixed cycle of environments and, once its best
// fitness exceeds --success, on random sequences. scripts/evolve.ts can evolve the agent too, but only one stage
// at a time and without the seeding.
//
//   npx tsx scripts/evolve-ultrastable.ts --size 2 --constrained 2 --seeds 1-20 --out runs.jsonl
//   npx tsx scripts/evolve-ultrastable.ts --size 3 --constrained 2 --seeds 1-20 --out runs.jsonl
//   npx tsx scripts/evolve-ultrastable.ts --size 2 --constrained 2 --target gain --seeds 1-10 --out runs.jsonl
//   npx tsx scripts/evolve-ultrastable.ts --summary runs.jsonl          (counts of runs at the paper's levels)
//   npx tsx scripts/evolve-ultrastable.ts --entry runs.jsonl --seed 8 --id 2c2n-gain --name "..." --description "..."
//     (prints that run as an entry for src/sim/agents/ultrastable/evolved.json, with the command that reproduces it)
//
// Options: --size N --constrained C --target input|gain --ranges figures|text (which range the proxy weights get,
// see rangesFor) --taue <value> (fix the proxy's time constant instead of evolving it) --fitness
// behavior|attractors|coverage|combined (the last three use the paper's wider ranges) --seeds a-b | --seed s
// --pop 100 --gens1 1000 --gens2 300 --success 0.98 --mutvar 0.1 --xprob 0.5 --xmode uniform|twopoint
// --elitism 0.04 --cc true|false (center-crossing seeding) --trials 4 --transitions 12 (stage-2 evaluation)
// --dt 0.1 --hold h (not the paper's: also require the score with environments h times longer, see holdFactor)
// --out file.jsonl (one JSON line per run, appended).

import { appendFileSync, readFileSync } from 'node:fs';
import { defaultUltrastableSearch, evolveUltrastable, type UltrastableRun, type UltrastableSearch } from '../src/sim/agents/ultrastable/evolve';
import { defaultUltrastableEvo, mechanisticRanges, type FitnessKind, type RangeReading, type UltrastableEvoConfig } from '../src/sim/agents/ultrastable';

const args = Object.fromEntries(
  process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const KNOWN = ['size', 'constrained', 'target', 'ranges', 'taue', 'fitness', 'seeds', 'seed', 'pop', 'gens1', 'gens2', 'success', 'mutvar', 'xprob', 'xmode',
  'elitism', 'cc', 'trials', 'transitions', 'dt', 'out', 'summary', 'entry', 'id', 'name', 'description', 'hold'];
const unknown = Object.keys(args).filter((k) => !KNOWN.includes(k));
if (unknown.length) {
  const head = readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((_l, i, all) => all.slice(0, i + 1).every((x) => x.startsWith('//'))).join('\n');
  console.error((unknown.includes('help') ? '' : `Unknown option${unknown.length > 1 ? 's' : ''}: ${unknown.map((k) => '--' + k).join(', ')}\n`) + head);
  process.exit(unknown.includes('help') ? 0 : 1);
}

interface Line { condition: string; settings: { config: UltrastableEvoConfig; search: UltrastableSearch }; seconds: number; run: UltrastableRun }

/** The command that repeats a run, with every search setting spelled out (so it survives a change of defaults). */
function commandFor(config: UltrastableEvoConfig, search: UltrastableSearch): string {
  const reading: RangeReading = (config.target === 'input') === (config.ranges.proxy[1] > 1) ? 'figures' : 'text';
  return [
    `npx tsx scripts/evolve-ultrastable.ts --size ${config.size} --constrained ${config.constrained} --target ${config.target} --ranges ${reading}`,
    config.evolveTauE ? '' : `--taue ${config.tauE}`,
    `--fitness ${config.fitness} --pop ${search.populationSize} --gens1 ${search.stage1Generations} --gens2 ${search.stage2Generations} --success ${search.stage1Success}`,
    `--mutvar ${search.mutationVariance} --xprob ${search.crossoverProbability} --xmode ${search.crossover} --elitism ${search.elitistFraction} --cc ${search.centerCrossing}`,
    `--trials ${config.trials} --transitions ${config.transitions} --dt ${config.trial.dt}`,
    config.holdFactor > 1 ? `--hold ${config.holdFactor}` : '',
    `--seed ${search.seed}`,
  ].filter((x) => x).join(' ');
}

if (args.entry) {
  const lines: Line[] = readFileSync(args.entry, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  const l = lines.find((x) => x.run.seed === Number(args.seed ?? x.run.seed));
  if (!l) throw new Error(`No run with seed ${args.seed} in ${args.entry}`);
  const t = l.run.test;
  console.log(JSON.stringify({
    id: args.id ?? `${l.settings.config.constrained}c${l.settings.config.size}n`,
    name: args.name ?? l.condition,
    description: args.description ?? '',
    circuit: l.run.circuit,
    seed: l.run.seed,
    command: commandFor(l.settings.config, l.settings.search),
    fitness: { stage1: t.stage1, stage2: t.stage2, worstTransition: t.worstTransition },
  }));
  process.exit(0);
}

if (args.summary) {
  const lines: Line[] = readFileSync(args.summary, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  const groups = new Map<string, Line[]>();
  for (const l of lines) groups.set(l.condition, [...(groups.get(l.condition) ?? []), l]);
  const count = (ls: Line[], f: (l: Line) => boolean) => ls.filter(f).length;
  for (const [cond, ls] of groups) {
    const s1 = ls.map((l) => l.run.test.stage1).sort((a, b) => b - a);
    console.log(`${cond}: ${ls.length} runs`);
    console.log(`  final circuit, stage-1 fitness: best ${s1[0].toFixed(4)}, median ${s1[Math.floor(s1.length / 2)].toFixed(4)}, worst ${s1[s1.length - 1].toFixed(4)}`);
    // What evolution on the fixed cycle reached: the best of stage 1 (runs that went on to stage 2 report the stage-2 pick in `test`)
    const s1best = ls.map((l) => l.run.stage1Best).sort((a, b) => b - a);
    console.log(`  best of stage 1 (the fixed cycle): best ${s1best[0].toFixed(4)}, median ${s1best[Math.floor(s1best.length / 2)].toFixed(4)}, worst ${s1best[s1best.length - 1].toFixed(4)}`);
    console.log(`  runs whose stage 1 exceeded 0.98: ${count(ls, (l) => l.run.stage1Best > 0.98)}; in [0.70, 0.98]: ${count(ls, (l) => l.run.stage1Best >= 0.7 && l.run.stage1Best <= 0.98)}; below 0.70: ${count(ls, (l) => l.run.stage1Best < 0.7)}`);
    const passed = ls.filter((l) => l.run.stage1Test);
    if (passed.length) console.log(`  the circuits that passed stage 1 (seed:long/worst-transition/attractors): ${passed.map((l) => `${l.run.seed}:${l.run.stage1Test!.stage1Long.toFixed(2)}/${l.run.stage1Test!.worstTransition.toFixed(2)}/${l.run.stage1Test!.attractorRegions}`).join(' ')}`);
    console.log(`  final circuit: stage-1 fitness > 0.98: ${count(ls, (l) => l.run.test.stage1 > 0.98)}; random-sequence fitness > 0.98: ${count(ls, (l) => l.run.test.stage2 > 0.98)}; every ordered transition > 0.9: ${count(ls, (l) => l.run.test.worstTransition > 0.9)}`);
    console.log(`  final circuit: attractor in every region at E = 0 and every ordered transition > 0.9 and holds with environments five times longer: ${count(ls, (l) => l.run.test.worstTransition > 0.9 && l.run.test.attractorRegions === 1 << l.settings.config.constrained && l.run.test.stage1Long > 0.98)}`);
    console.log(`  stage 1 at half the step still within 0.02: ${count(ls, (l) => Math.abs(l.run.test.stage1HalfStep - l.run.test.stage1) < 0.02)}`);
    console.log(`  stage 1 with environments five times longer still within 0.05 (holds on attractors): ${count(ls, (l) => l.run.test.stage1Long > l.run.test.stage1 - 0.05)}`);
    console.log(`  environments with an attractor at E = 0 (count: runs): ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => [k, count(ls, (l) => l.run.test.attractorRegions === k)]).filter(([, v]) => v > 0).map(([k, v]) => `${k}: ${v}`).join(', ')}`);
    console.log(`  seed:stage1/long/worst-transition/attractors: ${ls.slice().sort((a, b) => b.run.test.stage1 - a.run.test.stage1).map((l) => `${l.run.seed}:${l.run.test.stage1.toFixed(3)}/${l.run.test.stage1Long.toFixed(2)}/${l.run.test.worstTransition.toFixed(2)}/${l.run.test.attractorRegions}`).join(' ')}`);
  }
  process.exit(0);
}

const size = Number(args.size ?? 2), constrained = Number(args.constrained ?? 2);
const target = args.target === 'gain' ? 'gain' : 'input', reading = (args.ranges ?? 'figures') as RangeReading;
const fitness = (args.fitness ?? 'behavior') as FitnessKind;
let config: UltrastableEvoConfig = defaultUltrastableEvo(size, constrained, target, reading);
config = {
  ...config,
  fitness,
  ranges: fitness === 'behavior' ? config.ranges : mechanisticRanges(reading),
  evolveTauE: args.taue === undefined,
  tauE: Number(args.taue ?? config.tauE),
  trials: Number(args.trials ?? config.trials),
  transitions: Number(args.transitions ?? config.transitions),
  trial: { ...config.trial, dt: Number(args.dt ?? config.trial.dt) },
  holdFactor: Number(args.hold ?? 1),
};
const base = {
  ...defaultUltrastableSearch,
  populationSize: Number(args.pop ?? defaultUltrastableSearch.populationSize),
  stage1Generations: Number(args.gens1 ?? defaultUltrastableSearch.stage1Generations),
  stage2Generations: Number(args.gens2 ?? defaultUltrastableSearch.stage2Generations),
  stage1Success: Number(args.success ?? defaultUltrastableSearch.stage1Success),
  mutationVariance: Number(args.mutvar ?? defaultUltrastableSearch.mutationVariance),
  crossoverProbability: Number(args.xprob ?? defaultUltrastableSearch.crossoverProbability),
  crossover: (args.xmode ?? defaultUltrastableSearch.crossover) as 'uniform' | 'twopoint',
  elitistFraction: Number(args.elitism ?? defaultUltrastableSearch.elitistFraction),
  centerCrossing: args.cc !== 'false',
};
const [from, to] = args.seeds ? args.seeds.split('-').map(Number) : [Number(args.seed ?? 1), Number(args.seed ?? 1)];
const condition = `${constrained}C${size}N ${target} ${fitness} ranges=${reading}${args.taue === undefined ? '' : ` tauE=${args.taue}`}${base.centerCrossing ? '' : ' no-cc'}${config.holdFactor > 1 ? ` hold=${config.holdFactor}` : ''}`;

for (let seed = from; seed <= (to ?? from); seed++) {
  const t0 = Date.now();
  const run = await evolveUltrastable(config, { ...base, seed });
  const seconds = (Date.now() - t0) / 1000;
  console.error(`${condition} seed ${seed}: stage 1 ${run.stage1Best.toFixed(4)} after ${run.stage1Generations} gens${run.passedStage1 ? `, stage 2 for ${run.stage2Generations}` : ''}; `
    + `test stage1 ${run.test.stage1.toFixed(4)} stage2 ${run.test.stage2.toFixed(4)} worst transition ${run.test.worstTransition.toFixed(3)} (${seconds.toFixed(0)}s)`);
  const line: Line = { condition, settings: { config, search: { ...base, seed } }, seconds, run: { ...run, history: run.history.filter((_v, i) => i % 10 === 0) } };
  if (args.out) appendFileSync(args.out, JSON.stringify(line) + '\n');
  else console.log(JSON.stringify(line));
}
