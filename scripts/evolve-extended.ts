// Evolution for extended homeostatic adaptation (Iizuka & Di Paolo 2008) with TSearch (rank-based, elitist, crossover
// and vector mutation, as in the paper's reference [9]), evaluations spread over worker threads:
//   npx tsx scripts/evolve-extended.ts --condition extended|basic|basicDark --seed 1 --gens 2000 --pop 60 --workers 24 --out run.json
// Options: --intensity 1 (source intensity) --xprob 0.5 --mutvar 0.05 --elitism 0.02 --rho 0.5 --light 1 --dark 1 (trials per evaluation) --every 50 (checkpoint)
// Results do not depend on the number of workers. Writes the best individual so far, its fitness parts, and the history.
// At every checkpoint it also writes the whole search to --state (default: the --out name with .state.json). Started
// again with the same options, it carries on from there and gives the same run as one that never stopped; a larger
// --gens extends a run.

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { CONDITIONS, decode, defaultExt, defaultFitness, fitness, GENOME_SIZE, type Condition, type FitnessConfig } from '../src/sim/agents/extended/model';
import { RandomState, type RandomStateSnapshot } from '../src/sim/core/random';
import { defaultSearchConfig, TSearch, type EvalJob, type EvalResult, type SearchConfig, type TSearchState } from '../src/sim/core/tsearch';

interface Job { id: number; genome: number[]; rs: RandomStateSnapshot; condition: Condition; fc: FitnessConfig }

if (!isMainThread) {
  parentPort!.on('message', (j: Job) => {
    const rs = RandomState.fromSnapshot(j.rs);
    const f = fitness(decode(j.genome), j.condition, rs, j.fc);
    parentPort!.postMessage({ id: j.id, f, rs: rs.snapshot() });
  });
} else {
  const args = Object.fromEntries(process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
  const KNOWN = ['condition', 'seed', 'gens', 'pop', 'workers', 'out', 'xprob', 'mutvar', 'elitism', 'rho', 'light', 'dark', 'every', 'intensity', 'state'];
  const unknown = Object.keys(args).filter((k) => !KNOWN.includes(k));
  if (unknown.length) { console.error(`Unknown options: ${unknown.join(', ')}`); process.exit(1); }
  const condition = (args.condition ?? 'extended') as Condition;
  if (!CONDITIONS[condition]) throw new Error(`Unknown condition ${condition}`);
  const fc: FitnessConfig = { ...defaultFitness, rho: Number(args.rho ?? defaultFitness.rho), lightTrials: Number(args.light ?? 1), darkTrials: Number(args.dark ?? 1),
    ...(args.intensity ? { cfg: { ...defaultExt, intensity: Number(args.intensity) } } : {}) };
  const gens = Number(args.gens ?? 2000), every = Number(args.every ?? 50);
  const nWorkers = Number(args.workers ?? Math.max(1, availableParallelism() - 2));
  const workers = Array.from({ length: nWorkers }, () => new Worker(new URL(import.meta.url), { execArgv: ['--import', 'tsx'] }));
  const pending = new Map<number, (r: { f: ReturnType<typeof fitness>; rs: RandomStateSnapshot }) => void>();
  const queue: Job[] = [];
  const idle = [...workers];
  let nextId = 0;
  const pump = () => { while (idle.length && queue.length) idle.pop()!.postMessage(queue.shift()!); };
  for (const w of workers) {
    w.on('message', (m: { id: number; f: ReturnType<typeof fitness>; rs: RandomStateSnapshot }) => { idle.push(w); pending.get(m.id)!(m); pending.delete(m.id); pump(); });
    w.on('error', (e) => { console.error('worker failed:', e); process.exit(1); });
  }
  const parts = new Map<string, ReturnType<typeof fitness>>();
  const evaluate = (jobs: EvalJob[]): Promise<EvalResult[]> => Promise.all(jobs.map((j) => new Promise<EvalResult>((resolve) => {
    const id = nextId++;
    pending.set(id, (m) => { parts.set(Array.from(j.genome).join(','), m.f); resolve({ perf: m.f.F, rs: m.rs }); });
    queue.push({ id, genome: Array.from(j.genome), rs: j.rs, condition, fc });
    pump();
  })));
  const config: SearchConfig = {
    ...defaultSearchConfig, vectorSize: GENOME_SIZE, populationSize: Number(args.pop ?? 60), maxGenerations: gens, seed: Number(args.seed ?? 1),
    crossover: 'uniform', crossoverProbability: Number(args.xprob ?? 0.5), mutationVariance: Number(args.mutvar ?? 0.05),
    elitistFraction: Number(args.elitism ?? 0.02), reEvaluate: true,
  };
  type History = { gen: number; best: number; avg: number; fs: number; fh: number; fNh: number }[];
  interface Saved { condition: Condition; fc: FitnessConfig; search: TSearchState; history: History }
  const statePath = args.state ?? (args.out ? args.out.replace(/\.json$/, '') + '.state.json' : undefined);
  // Key order does not matter when comparing configurations; maxGenerations may differ
  const canon = (x: unknown): string => JSON.stringify(x, (_k, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) : v));
  let search: TSearch, history: History = [];
  if (statePath && existsSync(statePath)) {
    const saved = JSON.parse(readFileSync(statePath, 'utf8')) as Saved;
    if (saved.condition !== condition || canon(saved.fc) !== canon(fc) || canon({ ...saved.search.config, maxGenerations: 0 }) !== canon({ ...config, maxGenerations: 0 })) {
      console.error(`${statePath} was saved with other options; delete it to start afresh`);
      process.exit(1);
    }
    search = TSearch.fromState(saved.search, evaluate, { maxGenerations: gens });
    history = saved.history.filter((h) => h.gen <= search.gen);
    console.error(`resuming from generation ${search.gen} (${statePath})`);
  } else search = new TSearch(config, evaluate);
  const t0 = Date.now();
  // Write to a temporary file and rename it, so that a crash while writing never leaves half a file
  const writeAtomic = (path: string, text: string) => { writeFileSync(path + '.tmp', text); renameSync(path + '.tmp', path); };
  const save = () => {
    if (!args.out) return;
    const best = Array.from(search.population[search.perf.indexOf(Math.max(...search.perf))]);
    const p = parts.get(best.join(',')) ?? null;
    writeAtomic(args.out, JSON.stringify({ condition, seed: Number(args.seed ?? 1), fc, gens: search.gen, best: { genome: best, fitness: p, robot: decode(best) }, history }));
    if (statePath) writeAtomic(statePath, JSON.stringify({ condition, fc, search: search.saveState(), history } satisfies Saved));
  };
  if (search.done && history.length) {
    console.error(`already finished at generation ${search.gen}`);
    await Promise.all(workers.map((w) => w.terminate()));
    process.exit(0);
  }
  await search.run((g) => {
    const bestG = Array.from(search.population[Array.from(g.perfs).indexOf(g.best)]);
    const p = parts.get(bestG.join(',')) ?? { fs: 0, fh: 0, fNh: 0 };
    history.push({ gen: g.gen, best: g.best, avg: g.avg, fs: p.fs, fh: p.fh, fNh: p.fNh });
    if (g.gen % 10 === 0) console.error(`gen ${g.gen} best ${g.best.toFixed(4)} (fs ${p.fs.toFixed(3)} fh ${p.fh.toFixed(3)} fNh ${p.fNh.toFixed(3)}) avg ${g.avg.toFixed(4)} (${Math.round((Date.now() - t0) / 1000)}s)`);
    if (g.gen % every === 0) save();
    if (parts.size > 20000) parts.clear();
  });
  save();
  console.error(`done: generation ${search.gen}, ${Math.round((Date.now() - t0) / 1000)}s`);
  await Promise.all(workers.map((w) => w.terminate()));
}
