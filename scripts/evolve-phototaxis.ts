// Evolve phototaxis robots with the genetic algorithm of Di Paolo (2000) (src/sim/agents/phototaxis/ga.ts).
// Evaluation runs in worker threads; the population is checkpointed to --out and a run can be resumed.
//
//   npx tsx scripts/evolve-phototaxis.ts --out <dir>/run1.json --seed 1 --gens 2000 --T 400 --fh 0.15 --fp 0.64 --workers 5
//
//   --out file.json      checkpoint and result (population, history, settings); written every --checkpoint generations
//   --resume true        continue from --out if it exists (same settings; --gens may be raised)
//   --seed 1             seed of the genetic algorithm
//   --gens 2000          generations (one generation = 60 births)
//   --T 400              nominal presentation time of a source (400 or 800 in the paper)
//   --fh 0.15 --fp 0.64  fitness weights of homeostasis and of permanence near the source (F_D gets the rest)
//   --evals 5 --sources 6    evaluations per robot and sources per evaluation
//   --carry true         do not reset the weights between an individual's evaluations (not the default reading)
//   --gain genetic|regulated|regulated-linear  sensor gain from the genotype, or set by neuron 5's firing rate (0.01 * 1000^z, or 0.01 + 9.99 z)
//   --alleles 4          4: rules R0-R3; 3: R0-R2 only
//   --sigma 0.5 --pmut 0.1633 --prule 0.00278 --xprob 0.5 --bias 2 --elite 1 --batch 5 --pop 60   (see ga.ts)
//   --reeval 0          existing individuals re-evaluated with each batch of births (fitness becomes the running mean)
//   --knee 0             damping knee (see network.ts)
//   --directional true   directional damping of Di Paolo (2003)
//   --srange 0.25 --mrange 0.25   half-widths of the sensor and motor noise
//   --workers 5          worker threads
//   --minutes 0          stop (with a checkpoint) after this many minutes; 0 = no limit
//   --checkpoint 20      generations between checkpoints
// Progress goes to stderr.

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { defaultGA, PhotoGA, type GAConfig, type GAEvaluator, type GASnapshot } from '../src/sim/agents/phototaxis/ga';
import { defaultWorld, type EvalConfig, type GainMode } from '../src/sim/agents/phototaxis/model';
import { createPool } from './phototaxis-pool';

const args = Object.fromEntries(
  process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const KNOWN = ['out', 'resume', 'seed', 'gens', 'T', 'fh', 'fp', 'evals', 'sources', 'gain', 'alleles', 'sigma', 'pmut', 'prule', 'xprob', 'bias', 'elite', 'batch', 'pop', 'reeval',
  'knee', 'directional', 'srange', 'mrange', 'carry', 'workers', 'minutes', 'checkpoint'];
const unknown = Object.keys(args).filter((k) => !KNOWN.includes(k));
if (unknown.length || !args.out) {
  const head = readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((_l, i, all) => all.slice(0, i + 1).every((x) => x.startsWith('//'))).join('\n');
  console.error((unknown.length && !unknown.includes('help') ? `Unknown option${unknown.length > 1 ? 's' : ''}: ${unknown.map((k) => '--' + k).join(', ')}\n` : !args.out ? '--out is required\n' : '') + head);
  process.exit(unknown.includes('help') ? 0 : 1);
}
const num = (k: string, d: number) => (args[k] !== undefined ? Number(args[k]) : d);

/** What a run file holds. */
export interface RunFile {
  settings: { evalCfg: EvalConfig; gainMode: GainMode; gens: number };
  ga: GASnapshot;
  done: boolean;
  seconds: number;
}

const out = args.out;
const prior: RunFile | null = args.resume === 'true' && existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null;
const gens = num('gens', 2000);
const fh = num('fh', 0.15), fp = num('fp', 0.64);
const evalCfg: EvalConfig = prior?.settings.evalCfg ?? {
  world: { ...defaultWorld, T: num('T', 400), dampingKnee: num('knee', 0), ...(args.directional === 'true' ? { dampingDirectional: true } : {}), sensorNoiseRange: num('srange', defaultWorld.sensorNoiseRange), motorNoiseRange: num('mrange', defaultWorld.motorNoiseRange) },
  sources: num('sources', 6),
  evaluations: num('evals', 5),
  weights: { fd: Math.round((1 - fh - fp) * 1e6) / 1e6, fp, fh },
  stdPenalty: 0.2,
  ...(args.carry === 'true' ? { carryWeights: true } : {}),
};
const gainMode: GainMode = prior?.settings.gainMode ?? (args.gain === 'regulated' || args.gain === 'regulated-linear' ? args.gain : 'genetic');
const config: GAConfig = prior?.ga.config ?? {
  populationSize: num('pop', defaultGA.populationSize),
  batch: num('batch', defaultGA.batch),
  selectionBias: num('bias', defaultGA.selectionBias),
  crossoverProbability: num('xprob', defaultGA.crossoverProbability),
  vectorMutationProbability: num('pmut', defaultGA.vectorMutationProbability),
  mutationSigma: num('sigma', defaultGA.mutationSigma),
  ruleMutationRate: num('prule', defaultGA.ruleMutationRate),
  alleles: num('alleles', defaultGA.alleles),
  elite: num('elite', defaultGA.elite),
  ...(num('reeval', 0) > 0 ? { reevaluate: num('reeval', 0) } : {}),
  seed: num('seed', 1),
};

const pool = createPool(num('workers', 5));
const evaluator: GAEvaluator = (jobs) => pool.fitness(jobs, evalCfg, gainMode);

// ---- run
const t0 = Date.now(), before = prior?.seconds ?? 0;
const save = (ga: PhotoGA, done: boolean) => {
  const file: RunFile = { settings: { evalCfg, gainMode, gens }, ga: ga.snapshot(), done, seconds: before + (Date.now() - t0) / 1000 };
  writeFileSync(out + '.tmp', JSON.stringify(file));
  renameSync(out + '.tmp', out);
};
const ga = prior ? PhotoGA.restore(prior.ga, evaluator) : await PhotoGA.create(config, evaluator);
console.error(`${prior ? 'resumed' : 'started'} ${out}: seed ${config.seed}, T ${evalCfg.world.T}, weights ${JSON.stringify(evalCfg.weights)}, gain ${gainMode}, generation ${ga.generation}/${gens}`);
const limit = num('minutes', 0) * 60000, every = Math.max(1, num('checkpoint', 20));
let stopped = false;
while (ga.generation < gens) {
  const g = await ga.runGeneration();
  if (g.gen % every === 0 || g.gen === gens) {
    save(ga, g.gen >= gens);
    console.error(`gen ${g.gen} best ${g.best.toFixed(4)} (FD ${g.fd.toFixed(3)} FP ${g.fp.toFixed(3)} FH ${g.fh.toFixed(3)}) mean ${g.mean.toFixed(4)} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  if (limit && Date.now() - t0 > limit) { stopped = true; break; }
}
save(ga, ga.generation >= gens);
console.error(`${stopped ? 'stopped at the time limit' : 'done'}: generation ${ga.generation}, best ${ga.ranked()[0].fit.fitness.toFixed(4)}, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
await pool.close();
