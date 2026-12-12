// The experiments of Di Paolo (2000) §5 on robots evolved with scripts/evolve-phototaxis.ts. Prints tables.
//
//   npx tsx scripts/phototaxis-experiments.ts survey --runs a.json,b.json [--top 10] [--sources 400] [--after 250] [--at 1000] [--seeds 3] [--json out.json]
//       Per run: best and mean fitness (at birth and re-evaluated on fresh seeds), how many of the 60 individuals are
//       long-term stable over the first quarter, the first half and all of --sources sources, and, for the --top
//       individuals that stay stable longest, how many adapt to an inversion at time --at within --after sources
//       (--seeds trials each), with the times, and the same inversion with plasticity frozen.
//   npx tsx scripts/phototaxis-experiments.ts robot --run a.json --id 1234 [--after 250] [--seeds 10] [--json out.json]
//   npx tsx scripts/phototaxis-experiments.ts robot --preset <id> ...
//       One robot: stability over 400 sources, inversion (--seeds trials), time to adaptation against time of
//       inversion (Figure 5: 1000, 2000, 4000, 6000; 5 trials each), the gain disruptions of §5.3 (3 trials each),
//       and the frozen-plasticity control.
//   npx tsx scripts/phototaxis-experiments.ts presets --pick "a.json:1234:adapts:Name|Note;b.json:77:stable:Other name|Its note" --out src/sim/agents/phototaxis/presets.json
//       Measure the picked robots (run file : individual id : preset id : name | note) and write them as presets.
//   --workers 5   worker threads (all subcommands)
//
// "Held", "stable", "adapted" and "time to adaptation" are defined at the top of src/sim/agents/phototaxis/experiments.ts.

import { readFileSync, writeFileSync } from 'node:fs';
import { decodeGenotype, type Genotype } from '../src/sim/agents/phototaxis/genome';
import { defaultGA, type Individual } from '../src/sim/agents/phototaxis/ga';
import { defaultEval, defaultWorld, FIG3_WEIGHTS, type EvalConfig, type FitnessResult, type GainMode, type RobotParams, type WorldConfig } from '../src/sim/agents/phototaxis/model';
import { GAIN_DISRUPTIONS, STABLE_SHARE, type AdaptationPoint, type DisruptionResult, type StabilityResult } from '../src/sim/agents/phototaxis/experiments';
import { photoPresets, presetWorld, type PhotoPreset } from '../src/sim/agents/phototaxis';
import { createPool } from './phototaxis-pool';
import type { RunFile } from './evolve-phototaxis';

const [command, ...rest] = process.argv.slice(2);
const args = Object.fromEntries(rest.reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
const num = (k: string, d: number) => (args[k] !== undefined ? Number(args[k]) : d);
if (!['survey', 'robot', 'presets'].includes(command)) {
  console.error(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((_l, i, all) => all.slice(0, i + 1).every((x) => x.startsWith('//'))).join('\n'));
  process.exit(command === '--help' ? 0 : 1);
}
const pool = createPool(num('workers', 5));

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const sd = (a: number[]) => (a.length ? Math.sqrt(mean(a.map((x) => (x - mean(a)) ** 2))) : NaN);
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const f = (x: number, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : '-');
const loadRun = (path: string): RunFile => JSON.parse(readFileSync(path, 'utf8'));

/** Seeds used throughout, so tables can be regenerated. */
const RE_SEED = 990001, STABILITY_SEED = 101, INVERSION_SEED = 200, FIG5_SEED = 300, GAIN_SEED = 400;
const RE_EVALS = 50;

const reEvaluate = (inds: Genotype[], cfg: EvalConfig, gainMode: GainMode): Promise<FitnessResult[]> =>
  pool.fitness(inds.map((g, k) => ({ real: g.real, rules: g.rules, seed: RE_SEED + k })), { ...cfg, evaluations: RE_EVALS }, gainMode);

// ------------------------------------------------------------------ survey

interface SurveyRobot {
  id: number;
  birth: number;
  re: FitnessResult;
  stability: StabilityResult;
  inversion?: DisruptionResult[];
  frozen?: DisruptionResult[];
}

async function survey(): Promise<void> {
  const top = num('top', 10), sources = num('sources', 400), after = num('after', 250), at = num('at', 1000), seeds = num('seeds', 3);
  const all: Record<string, unknown> = {};
  console.log(`Long-term stability over ${sources} sources (stable over the first quarter / first half / all of them: at least 90% of the sources held in each quarter so far); inversion at t >= ${at}, ${after} sources after, ${seeds} trials per robot; re-evaluated fitness over ${RE_EVALS} evaluations.`);
  console.log(`run | gens | birth best / mean | re-evaluated best / mean | stable of 60 over ${sources / 4} / ${sources / 2} / ${sources} sources | tested | robots adapting (>= half of trials) | trials adapted | time to adaptation: median (min-max) | frozen control adapted`);
  for (const path of (args.runs ?? '').split(',').filter(Boolean)) {
    const run = loadRun(path), cfg = run.settings.evalCfg, world = cfg.world, gm = run.settings.gainMode;
    const pop = run.ga.population;
    const re = await reEvaluate(pop, cfg, gm);
    const robots = pop.map((ind) => decodeGenotype(ind, gm));
    const stab = await Promise.all(robots.map((r) => pool.call<StabilityResult>('longTermStability', r, world, STABILITY_SEED, sources)));
    const rows: SurveyRobot[] = pop.map((ind, k) => ({ id: ind.id, birth: ind.fit.fitness, re: re[k], stability: stab[k] }));
    // How many quarters in a row, from the first, have at least 90% of their sources held
    const span = (k: number) => { const i = stab[k].quarters.findIndex((q) => q < STABLE_SHARE); return i < 0 ? 4 : i; };
    const order = rows.map((_, k) => k).sort((a, b) => span(b) - span(a) || re[b].fitness - re[a].fitness);
    const counts = [1, 2, 4].map((n) => order.filter((k) => span(k) >= n).length);
    // Test the individuals that stay stable longest (the fitter first)
    const tested = order.slice(0, top);
    await Promise.all(tested.map(async (k) => {
      rows[k].inversion = await Promise.all(Array.from({ length: seeds }, (_, s) => pool.call<DisruptionResult>('inversionTest', robots[k], world, INVERSION_SEED + s, at, after)));
      rows[k].frozen = await Promise.all(Array.from({ length: seeds }, (_, s) => pool.call<DisruptionResult>('frozenInversionTest', robots[k], world, INVERSION_SEED + s, at, after)));
    }));
    const trials = tested.flatMap((k) => rows[k].inversion!);
    // A trial counts as adaptation only if phototaxis was first lost (time to adaptation > 0)
    const adaptedTrials = trials.filter((r) => r.adapted && r.timeToAdaptation > 0);
    const unaffected = trials.filter((r) => r.adapted && r.timeToAdaptation === 0).length;
    const times = adaptedTrials.map((r) => r.timeToAdaptation);
    const adapting = tested.filter((k) => rows[k].inversion!.filter((r) => r.adapted && r.timeToAdaptation > 0).length * 2 >= seeds).length;
    const frozen = tested.flatMap((k) => rows[k].frozen!).filter((r) => r.adapted).length;
    // The looser reading (see firstMostlyApproached), and whether the same trial frozen at the inversion also gets back
    const lost = (r: DisruptionResult) => r.looseSource > r.atSource;
    const loosePairs = tested.flatMap((k) => rows[k].inversion!.map((r, s) => [r, rows[k].frozen![s]] as const));
    const looseAdapted = loosePairs.filter(([r]) => lost(r));
    const looseNeedPlastic = looseAdapted.filter(([, fz]) => fz.looseSource < 0);
    const looseTimes = looseNeedPlastic.map(([r]) => r.looseTime);
    const hist = run.ga.history[run.ga.history.length - 1];
    console.log(`${path.split(/[\\/]/).pop()} | ${hist.gen} | ${f(hist.best)} / ${f(hist.mean)} | ${f(Math.max(...re.map((r) => r.fitness)))} / ${f(mean(re.map((r) => r.fitness)))} | ${counts.join(' / ')}`
      + ` | ${tested.length} (${tested.filter((k) => stab[k].stable).length} of them stable throughout) | ${adapting} | ${adaptedTrials.length}/${trials.length}${unaffected ? ` (+${unaffected} unaffected)` : ''}`
      + ` | ${f(median(times), 0)} (${f(Math.min(...times), 0)}-${f(Math.max(...times), 0)}) | ${frozen}/${trials.length}`
      + ` | loose: ${looseAdapted.length} lost and back, ${looseNeedPlastic.length} of them not back when frozen, median ${f(median(looseTimes), 0)}`);
    for (const k of tested) {
      const r = rows[k];
      console.log(`    #${r.id} re ${f(r.re.fitness)} (FD ${f(r.re.fd, 2)} FP ${f(r.re.fp, 2)} FH ${f(r.re.fh, 2)}) held ${f(r.stability.held, 2)} quarters ${r.stability.quarters.map((q) => f(q, 2)).join(' ')} drift ${f(r.stability.weightDrift, 2)}`
        + ` | inversion: ${r.inversion!.map((x) => (x.adapted ? `${f(x.timeToAdaptation, 0)} (then ${f(x.after, 2)})` : `no (early ${f(x.early, 1)})`)).join(', ')}`
        + ` | homeo ${f(mean(r.inversion!.map((x) => x.homeoBefore)), 2)} > ${f(mean(r.inversion!.map((x) => x.homeoDuring)), 2)} | dw ${f(mean(r.inversion!.map((x) => x.weightChange)), 2)}`
        + ` | frozen: ${r.frozen!.map((x) => (x.adapted ? f(x.timeToAdaptation, 0) : 'no')).join(', ')}`
        + ` | loose: ${r.inversion!.map((x) => (x.looseSource < 0 ? 'no' : f(x.looseTime, 0))).join(', ')}; frozen ${r.frozen!.map((x) => (x.looseSource < 0 ? 'no' : f(x.looseTime, 0))).join(', ')}`);
    }
    all[path] = { settings: run.settings, config: run.ga.config, history: hist, rows };
  }
  if (args.json) writeFileSync(args.json, JSON.stringify(all));
}

// ------------------------------------------------------------------ one robot

interface Battery {
  stability: StabilityResult[];
  inversion: DisruptionResult[];
  frozen: DisruptionResult[];
  fig5: AdaptationPoint[];
  gains: { name: string; results: DisruptionResult[] }[];
}

const FIG5_TIMES = [1000, 2000, 4000, 6000];

async function battery(robot: RobotParams, world: WorldConfig, after: number, seeds: number): Promise<Battery> {
  const range = (n: number) => Array.from({ length: n }, (_, k) => k);
  const [stability, inversion, frozen, fig5, gains] = await Promise.all([
    Promise.all(range(3).map((s) => pool.call<StabilityResult>('longTermStability', robot, world, STABILITY_SEED + s, 400))),
    Promise.all(range(seeds).map((s) => pool.call<DisruptionResult>('inversionTest', robot, world, INVERSION_SEED + s, 1000, after))),
    Promise.all(range(seeds).map((s) => pool.call<DisruptionResult>('frozenInversionTest', robot, world, INVERSION_SEED + s, 1000, after))),
    Promise.all(FIG5_TIMES.map(async (t) => (await pool.call<AdaptationPoint[]>('adaptationVsInversionTime', robot, world, [t], range(5).map((s) => FIG5_SEED + s), after))[0])),
    Promise.all(GAIN_DISRUPTIONS.map(async (g) => ({
      name: g.name,
      results: await Promise.all(range(3).map((s) => pool.call<DisruptionResult>('disruptionTest', robot, { world, seed: GAIN_SEED + s, atTime: 2000, sourcesAfter: Math.min(after, 100), disruption: g.disruption }))),
    }))),
  ]);
  return { stability, inversion, frozen, fig5, gains };
}

function printBattery(b: Battery, world: WorldConfig, after: number): void {
  console.log(`Long-term stability (400 sources, T = ${world.T}):`);
  for (const s of b.stability) console.log(`  held ${f(s.held, 3)}, quarters ${s.quarters.map((q) => f(q, 2)).join(' ')}, stable ${s.stable}, time near ${f(s.near, 2)}, homeostatic ${f(s.homeo, 2)}, weight drift ${f(s.weightDrift, 3)}`);
  const line = (r: DisruptionResult) => `before ${f(r.before, 2)} | first 10 after ${f(r.early, 1)} | ${r.adapted ? `adapted after ${f(r.timeToAdaptation, 0)}, then held ${f(r.after, 2)} (near ${f(r.nearBefore, 2)} -> ${f(r.nearAfter, 2)})` : 'not adapted'}`
    + ` | distance while maladapted ${f(r.maladaptiveDistance, 0)} | homeostatic ${f(r.homeoBefore, 2)} / ${f(r.homeoDuring, 2)} / ${f(r.homeoAfter, 2)} | weight change ${f(r.weightChange, 2)}`;
  console.log(`Inversion at the first change of source after t = 1000, ${after} sources after (before | early | outcome | distance | homeostatic before/during/after | mean |dw|):`);
  for (const r of b.inversion) console.log('  ' + line(r));
  const ok = b.inversion.filter((r) => r.adapted && r.timeToAdaptation > 0).map((r) => r.timeToAdaptation);
  console.log(`  adapted in ${ok.length}/${b.inversion.length} trials; time to adaptation mean ${f(mean(ok), 0)}, sd ${f(sd(ok), 0)}, median ${f(median(ok), 0)}, range ${f(Math.min(...ok), 0)}-${f(Math.max(...ok), 0)}`);
  console.log('The same inversions with plasticity frozen at the inversion:');
  for (const r of b.frozen) console.log('  ' + line(r));
  console.log('Time to adaptation against time of inversion (Figure 5; 5 trials per point):');
  console.log('  requested | actual mean (sd) | adapted | time to adaptation mean (sd) | each');
  for (const p of b.fig5) console.log(`  ${p.requested} | ${f(p.time, 0)} (${f(p.timeStd, 0)}) | ${p.adapted}/${p.runs} | ${f(p.mean, 0)} (${f(p.std, 0)}) | ${p.times.map((t) => f(t, 0)).join(', ')}`);
  console.log('Gain disruptions at the first change of source after t = 2000 (3 trials each):');
  for (const g of b.gains) for (const r of g.results) console.log(`  ${g.name.padEnd(26)} ${line(r)}`);
}

function robotFromArgs(): { robot: RobotParams; world: WorldConfig; label: string } {
  if (args.preset) {
    const p = photoPresets.find((x) => x.id === args.preset);
    if (!p) throw new Error(`Unknown preset ${args.preset}`);
    return { robot: decodeGenotype(p.genotype, p.gainMode), world: presetWorld(p.id), label: `preset ${p.id}` };
  }
  const run = loadRun(args.run), ind = run.ga.population.find((x) => x.id === num('id', -1));
  if (!ind) throw new Error(`No individual ${args.id} in ${args.run}`);
  return { robot: decodeGenotype(ind, run.settings.gainMode), world: run.settings.evalCfg.world, label: `${args.run} #${ind.id}` };
}

async function robotCommand(): Promise<void> {
  const { robot, world, label } = robotFromArgs(), after = num('after', 250);
  console.log(`Robot ${label}`);
  const b = await battery(robot, world, after, num('seeds', 10));
  printBattery(b, world, after);
  if (args.json) writeFileSync(args.json, JSON.stringify(b));
}

// ------------------------------------------------------------------ presets

/** The command that reproduces a run: every setting that differs from the script's defaults. */
function evolveCommand(run: RunFile): string {
  const cfg = run.settings.evalCfg, world = cfg.world, c = run.ga.config, w = cfg.weights;
  const flags: string[] = [`--seed ${c.seed}`, `--gens ${run.settings.gens}`, `--T ${world.T}`];
  if (JSON.stringify(w) !== JSON.stringify(FIG3_WEIGHTS)) flags.push(`--fh ${w.fh}`, `--fp ${w.fp}`);
  if (run.settings.gainMode !== 'genetic') flags.push(`--gain ${run.settings.gainMode}`);
  if (cfg.evaluations !== defaultEval.evaluations) flags.push(`--evals ${cfg.evaluations}`);
  if (cfg.sources !== defaultEval.sources) flags.push(`--sources ${cfg.sources}`);
  if (cfg.carryWeights) flags.push('--carry true');
  if (world.dampingKnee !== defaultWorld.dampingKnee) flags.push(`--knee ${world.dampingKnee}`);
  if (world.dampingDirectional) flags.push('--directional true');
  if (world.sensorNoiseRange !== defaultWorld.sensorNoiseRange) flags.push(`--srange ${world.sensorNoiseRange}`);
  if (world.motorNoiseRange !== defaultWorld.motorNoiseRange) flags.push(`--mrange ${world.motorNoiseRange}`);
  const names: [keyof typeof defaultGA, string][] = [['alleles', 'alleles'], ['mutationSigma', 'sigma'], ['vectorMutationProbability', 'pmut'], ['ruleMutationRate', 'prule'],
    ['crossoverProbability', 'xprob'], ['selectionBias', 'bias'], ['elite', 'elite'], ['batch', 'batch'], ['populationSize', 'pop']];
  for (const [key, flag] of names) if (c[key] !== defaultGA[key]) flags.push(`--${flag} ${c[key]}`);
  return `npx tsx scripts/evolve-phototaxis.ts --out run.json ${flags.join(' ')}`;
}

function summarize(b: Battery, after: number) {
  const round = (x: number, d = 0) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
  const outcome = (r: DisruptionResult) => ({ atTime: round(r.atTime, 1), early: round(r.early, 2), adapted: r.adapted, timeToAdaptation: round(r.timeToAdaptation, 1), heldAfter: round(r.after, 3), weightChange: round(r.weightChange, 3), looseTime: round(r.looseTime, 1) });
  return {
    // Trial k of each experiment uses seed + k; disruptions happen at the first change of source after the given time
    seeds: { stability: STABILITY_SEED, inversion: INVERSION_SEED, fig5: FIG5_SEED, gains: GAIN_SEED },
    protocol: { stabilitySources: 400, inversionAt: 1000, sourcesAfter: after, gainAt: 2000, gainSourcesAfter: Math.min(after, 100) },
    stability: b.stability.map((s) => ({ sources: s.sources, held: round(s.held, 3), quarters: s.quarters.map((q) => round(q, 3)), stable: s.stable, homeo: round(s.homeo, 3), weightDrift: round(s.weightDrift, 3) })),
    inversion: b.inversion.map(outcome),
    frozenInversion: b.frozen.map(outcome),
    fig5: b.fig5.map((p) => ({ requested: p.requested, time: round(p.time), adapted: p.adapted, runs: p.runs, mean: round(p.mean), std: round(p.std), times: p.times.map((t) => round(t)) })),
    gains: b.gains.map((g) => ({ name: g.name, results: g.results.map(outcome) })),
  };
}

async function presetsCommand(): Promise<void> {
  const after = num('after', 250), seeds = num('seeds', 10), out: PhotoPreset[] = [];
  for (const pick of (args.pick ?? '').split(';').filter(Boolean)) {
    // The run path may contain a drive colon: split from the right
    const parts = pick.split(':'), [name, note = args.note ?? ''] = parts.pop()!.split('|'), id = parts.pop()!, indId = Number(parts.pop()), path = parts.join(':');
    const run = loadRun(path), cfg = run.settings.evalCfg, gm = run.settings.gainMode;
    const ranked = [...run.ga.population].sort((a: Individual, b: Individual) => b.fit.fitness - a.fit.fitness);
    const ind = ranked.find((x) => x.id === indId);
    if (!ind) throw new Error(`No individual ${indId} in ${path}`);
    const robot = decodeGenotype(ind, gm);
    const [re] = await reEvaluate([ind], cfg, gm);
    const b = await battery(robot, cfg.world, after, seeds);
    console.log(`\n== ${id}: ${name} (${path} #${indId}), re-evaluated fitness ${f(re.fitness)}`);
    printBattery(b, cfg.world, after);
    const c = run.ga.config, w = cfg.weights;
    out.push({
      id, name,
      note,
      genotype: { real: ind.real, rules: ind.rules },
      gainMode: gm,
      evolved: {
        seed: c.seed, generations: run.ga.history[run.ga.history.length - 1].gen, T: cfg.world.T, weights: w, rank: ranked.indexOf(ind),
        command: `${evolveCommand(run)} (individual #${indId} of the final population)`,
        world: cfg.world,
      },
      fitness: { birth: ind.fit.fitness, re: re.fitness, fd: re.fd, fp: re.fp, fh: re.fh },
      measured: summarize(b, after),
    });
  }
  if (args.out) writeFileSync(args.out, JSON.stringify(out, null, 1) + '\n');
}

if (command === 'survey') await survey();
else if (command === 'robot') await robotCommand();
else await presetsCommand();
await pool.close();
