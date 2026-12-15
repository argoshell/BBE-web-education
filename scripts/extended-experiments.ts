// The tests of Iizuka & Di Paolo (2008) on evolved robots (files written by scripts/evolve-extended.ts):
//   npx tsx scripts/extended-experiments.ts init --runs a.json,b.json [--trials 100] [--workers 46] [--out init.json]
//     Figure 2: 100 trials of 50 sources from random initial weights (time within 30, mean homeostasis).
//   npx tsx scripts/extended-experiments.ts swap --runs a.json,b.json [--trials 100] [--adapt 100] [--after 300] [--out swap.json]
//     Figure 3: of the trials that adapt to their initial weights within --adapt sources, the fraction that approach 10
//     sources in a row within --after sources of the diagonal swap. Trial seeds 1, 2, 3, ... in batches of --trials
//     until --trials trials have adapted (at most 3 batches).
//   npx tsx scripts/extended-experiments.ts page --runs a.json,b.json,...
//     Both tests on every run; writes src/sim/agents/extended/presets.json (per condition, the run whose robot is near
//     the light most in the init test) and measured.json (fitness curves, the presets' init trials, and for every run its
//     best robot's fitness evaluated afresh [--evals 50], its init summary and its swap test).
// Trials are spread over worker threads; results do not depend on their number.

import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { randomInitTrial, swapTrial } from '../src/sim/agents/extended/experiments';
import { fitness, type Condition, type FitnessConfig, type Robot } from '../src/sim/agents/extended/model';
import { RandomState } from '../src/sim/core/random';

interface Job { id: number; kind: 'init' | 'swap' | 'fitness'; robot: Robot; condition: Condition; seed: number; adapt: number; after: number; fc?: FitnessConfig }
interface Run { condition: Condition; seed: number; gens: number; fc: FitnessConfig; best: { robot: Robot; genome: number[]; fitness: unknown }; history: { gen: number; best: number }[] }
interface SwapResult { seed: number; adapted: number; swapAt: number; recovered: number }

if (!isMainThread) {
  parentPort!.on('message', (j: Job) => {
    const r = j.kind === 'init' ? randomInitTrial(j.robot, j.condition, j.seed)
      : j.kind === 'fitness' ? fitness(j.robot, j.condition, new RandomState(j.seed), j.fc)
      : swapTrial(j.robot, j.condition, j.seed, j.adapt, j.after);
    parentPort!.postMessage({ id: j.id, r });
  });
} else {
  const [kind, ...rest] = process.argv.slice(2);
  const args = Object.fromEntries(rest.reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
  if (!['init', 'swap', 'page'].includes(kind)) { console.error('usage: extended-experiments.ts init|swap|page --runs a.json,b.json'); process.exit(1); }
  const trials = Number(args.trials ?? 100), adapt = Number(args.adapt ?? 100), after = Number(args.after ?? 300);
  const workers = Array.from({ length: Number(args.workers ?? Math.max(1, availableParallelism() - 2)) }, () => new Worker(new URL(import.meta.url), { execArgv: ['--import', 'tsx'] }));
  const pending = new Map<number, (r: unknown) => void>(), queue: Job[] = [], idle = [...workers];
  let nextId = 0;
  const pump = () => { while (idle.length && queue.length) idle.pop()!.postMessage(queue.shift()!); };
  for (const w of workers) {
    w.on('message', (m: { id: number; r: unknown }) => { idle.push(w); pending.get(m.id)!(m.r); pending.delete(m.id); pump(); });
    w.on('error', (e) => { console.error('worker failed:', e); process.exit(1); });
  }
  const call = <T>(j: Omit<Job, 'id'>) => new Promise<T>((resolve) => { const id = nextId++; pending.set(id, resolve as (r: unknown) => void); queue.push({ ...j, id }); pump(); });
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const round = (v: number, d = 4) => Math.round(v * 10 ** d) / 10 ** d;

  const initTest = async (run: Run) => {
    const rs = await Promise.all(Array.from({ length: trials }, (_, s) => call<{ near: number; homeo: number }>({ kind: 'init', robot: run.best.robot, condition: run.condition, adapt, after, seed: s + 1 })));
    return { near: rs.map((r) => r.near), homeo: rs.map((r) => r.homeo) };
  };
  // The run's best robot evaluated afresh as in evolution (the stored best fitness is the best of a population of noisy
  // evaluations, so it overstates): the mean of `evals` evaluations with new seeds.
  const evals = Number(args.evals ?? 50);
  const freshFitness = async (run: Run) => {
    const rs = await Promise.all(Array.from({ length: evals }, (_, s) => call<{ F: number; fs: number; fh: number; fNh: number }>({ kind: 'fitness', robot: run.best.robot, condition: run.condition, adapt, after, seed: 1000 + s, fc: run.fc })));
    return { F: mean(rs.map((r) => r.F)), fs: mean(rs.map((r) => r.fs)), fh: mean(rs.map((r) => r.fh)), fNh: mean(rs.map((r) => r.fNh)) };
  };
  const swapTest = async (run: Run) => {
    const results: SwapResult[] = [];
    for (let seed = 1; results.filter((r) => r.adapted >= 0).length < trials && seed <= 3 * trials; seed += trials) {
      results.push(...await Promise.all(Array.from({ length: trials }, (_, s) => call<Omit<SwapResult, 'seed'>>({ kind: 'swap', robot: run.best.robot, condition: run.condition, adapt, after, seed: seed + s }).then((r) => ({ seed: seed + s, ...r })))));
    }
    const adapted = results.filter((r) => r.adapted >= 0);
    const counted = adapted.slice(0, trials);
    return { results, seeds: results.length, adaptedAll: adapted.length, adapted: counted.length, recovered: counted.filter((r) => r.recovered >= 0).length };
  };

  const out: Record<string, unknown> = {};
  const page: { name: string; run: Run; init: { near: number[]; homeo: number[]; corr: number }; swap: Awaited<ReturnType<typeof swapTest>>; fresh: Awaited<ReturnType<typeof freshFitness>> }[] = [];
  const t0 = Date.now();
  for (const path of (args.runs ?? '').split(',').filter(Boolean)) {
    const run = JSON.parse(readFileSync(path, 'utf8')) as Run;
    const name = path.split(/[\\/]/).pop()!.replace(/\.json$/, '');
    let init: { near: number[]; homeo: number[]; corr: number } | null = null, swap: Awaited<ReturnType<typeof swapTest>> | null = null;
    if (kind !== 'swap') {
      const it = await initTest(run);
      const corr = (() => { const x = it.near, y = it.homeo, mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0; x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2; }); return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0; })();
      init = { ...it, corr };
      console.log(`${name} (${run.condition}) init: near ${mean(init.near).toFixed(3)} (above 0.5 in ${init.near.filter((v) => v > 0.5).length}/${trials}), homeo ${mean(init.homeo).toFixed(3)}, correlation ${corr.toFixed(2)}`);
    }
    if (kind !== 'init') {
      swap = await swapTest(run);
      console.log(`${name} (${run.condition}) swap: adapted to initial weights ${swap.adaptedAll}/${swap.seeds}, recovered after the swap ${swap.recovered}/${swap.adapted}${swap.adapted ? ` (${((100 * swap.recovered) / swap.adapted).toFixed(0)}%)` : ''}`);
    }
    out[name] = { condition: run.condition, init, swap };
    if (kind === 'page') {
      const fresh = await freshFitness(run);
      console.log(`${name} (${run.condition}) fitness afresh: ${fresh.F.toFixed(3)} (fs ${fresh.fs.toFixed(3)}, fh ${fresh.fh.toFixed(3)}, fNh ${fresh.fNh.toFixed(3)}); stored best ${(run.best.fitness as { F: number }).F.toFixed(3)}`);
      page.push({ name, run, init: init!, swap: swap!, fresh });
    }
  }
  console.log(`${kind}: ${Math.round((Date.now() - t0) / 1000)} s`);
  if (args.out) writeFileSync(args.out, JSON.stringify({ kind, trials, adapt, after, runs: out }));
  if (kind === 'page') {
    const conditions: Condition[] = ['extended', 'basic', 'basicDark'];
    const every = 10, gens = Math.max(...page.map((p) => p.run.gens));
    const presets: Record<string, unknown> = {}, fitness: Record<string, number[]> = {}, init: Record<string, unknown> = {};
    for (const c of conditions) {
      const ps = page.filter((p) => p.run.condition === c);
      if (!ps.length) continue;
      const best = ps.reduce((a, b) => (mean(b.init.near) > mean(a.init.near) ? b : a));
      presets[c] = { source: `${best.name} (seed ${best.run.seed}, generation ${best.run.gens})`, condition: c, robot: best.run.best.robot, genome: best.run.best.genome };
      init[c] = { run: best.name, near: best.init.near.map((v) => round(v)), homeo: best.init.homeo.map((v) => round(v)) };
      const curve: number[] = [];
      for (let g = 0; g <= gens; g += every) curve.push(round(mean(ps.map((p) => p.run.history.find((h) => h.gen === g)?.best ?? p.run.history[p.run.history.length - 1].best))));
      fitness[c] = curve;
    }
    const runs = page.map((p) => ({
      name: p.name, condition: p.run.condition,
      fresh: round(p.fresh.F), freshParts: { fs: round(p.fresh.fs), fh: round(p.fresh.fh), fNh: round(p.fresh.fNh) }, stored: round((p.run.best.fitness as { F: number }).F),
      initGood: p.init.near.filter((v) => v > 0.5).length, initTrials: p.init.near.length, initHomeo: round(mean(p.init.homeo)), initCorr: round(p.init.corr, 2),
      seeds: p.swap.seeds, adapted: p.swap.adapted, recovered: p.swap.recovered,
    }));
    writeFileSync('src/sim/agents/extended/presets.json', JSON.stringify(presets, null, 1) + '\n');
    writeFileSync('src/sim/agents/extended/measured.json', JSON.stringify({ command: `scripts/extended-experiments.ts page --runs ${args.runs}`, gens, fitnessEvery: every, evals, fitness, init, runs }) + '\n');
    console.log('wrote presets.json and measured.json');
  }
  await Promise.all(workers.map((w) => w.terminate()));
}
