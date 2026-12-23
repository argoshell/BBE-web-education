// Many searches for a three-neuron walker with no sensor, for the explorable "Evolved, not designed": how long each waits
// for its first real walker and how fast it climbs after that, by mutation variance and starting population.
// Writes src/sim/agents/legged/searchRuns.json. Usage: npx tsx scripts/evolution-search.ts [--workers 40]
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultBody } from '../src/sim/agents/legged/body';
import { decodeGenome, defaultRanges, defaultRun, evaluateWalker, genomeSize } from '../src/sim/agents/legged/walker';
import { RandomState } from '../src/sim/core/random';
import { defaultSearchConfig, localEvaluator, TSearch, type TSearchState } from '../src/sim/core/tsearch';

const VARIANCES = [0.003, 0.01, 0.05, 0.1, 0.3, 1], RUNS = 80, POP = 100, GENS = 300, AFTER = 100, BREAK = 0.2, POLISH = 300;
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const spec = { controller: 'cpg' as const, size: 3, ranges: defaultRanges }, N = genomeSize(spec), n = spec.size;
const ev = localEvaluator((g) => evaluateWalker(decodeGenome(g, spec, defaultBody), defaultRun, new RandomState(1)));
const make = (seed: number, mutationVariance: number, maxGenerations: number) => new TSearch({ ...defaultSearchConfig, vectorSize: N, populationSize: POP, maxGenerations, seed, mutationVariance }, ev);
const round = (v: number) => +v.toFixed(4);

/** Give every circuit of a fresh population center-crossing biases, minus half the weights into each neuron, and score it. */
async function centered(st: TSearchState): Promise<TSearchState> {
  const population = st.population.map((g) => {
    const h = g.slice();
    // weights and biases share a range, so the genes scale alike
    for (let k = 0; k < n; k++) { let sum = 0; for (let from = 0; from < n; from++) sum += h[2 * n + from * n + k]; h[n + k] = Math.max(-1, Math.min(1, -sum / 2)); }
    return h;
  });
  const perf = (await ev(population.map((g, k) => ({ genome: Float64Array.from(g), rs: st.randomStates[k] })))).map((r) => Math.max(0, r.perf));
  const max = Math.max(...perf), mean = perf.reduce((a, v) => a + v, 0) / POP;
  return { ...st, population, perf, maxPerf: max, bestPerf: max, bestVector: population[perf.indexOf(max)], minPerf: Math.min(...perf), avgPerf: mean, perfVar: perf.reduce((a, v) => a + (v - mean) ** 2, 0) / (POP - 1) };
}

async function one(seed: number) {
  const wait: number[] = [];
  let atBreak: TSearchState | null = null;
  for (const v of VARIANCES) {
    const s = make(seed, v, GENS);
    await s.run((g) => g.bestSoFar <= BREAK);
    wait.push(s.bestPerf > BREAK ? s.gen : -1);
    if (v === 0.3 && s.bestPerf > BREAK) atBreak = s.saveState();
  }
  const c0 = make(seed, 0.05, GENS); await c0.initialize();
  const c = TSearch.fromState(await centered(c0.saveState()), ev);
  if (c.bestPerf <= BREAK) await c.run((g) => g.bestSoFar <= BREAK);
  const center = c.bestPerf > BREAK ? c.gen : -1;
  const climb: number[][] = [];
  let final: { speed: number; genome: number[] } | null = null;
  if (atBreak) for (const v of VARIANCES) {
    const b = TSearch.fromState({ ...atBreak, config: { ...atBreak.config, mutationVariance: v } }, ev, { maxGenerations: atBreak.gen + (v === 0.05 ? POLISH : AFTER) });
    const best = [atBreak.bestPerf];
    await b.run((g) => { best.push(g.bestSoFar); });
    climb.push(best.slice(0, AFTER + 1));
    if (v === 0.05) final = { speed: b.bestPerf, genome: Array.from(b.bestVector) };
  }
  return { seed, wait, center, climb, final };
}
type One = Awaited<ReturnType<typeof one>>;

const part = arg('--part', '');
if (part) {
  const [i, of] = part.split('/').map(Number), out: One[] = [];
  for (let seed = 1; seed <= RUNS; seed++) if (seed % of === i) out.push(await one(seed));
  writeFileSync(arg('--out', 'part.json'), JSON.stringify(out));
} else {
  const workers = Number(arg('--workers', '40')), dir = mkdtempSync(join(tmpdir(), 'evolution-'));
  await Promise.all(Array.from({ length: workers }, (_, i) => new Promise<void>((ok, bad) => {
    spawn(process.execPath, [...process.execArgv, process.argv[1], '--part', `${i}/${workers}`, '--out', join(dir, `${i}.json`)], { stdio: 'inherit' }).on('exit', (c) => (c ? bad(new Error(`part ${i} failed`)) : ok()));
  })));
  const all = Array.from({ length: workers }, (_, i) => JSON.parse(readFileSync(join(dir, `${i}.json`), 'utf8')) as One[]).flat().sort((a, b) => a.seed - b.seed);
  const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  const broke = all.filter((r) => r.final);
  writeFileSync('src/sim/agents/legged/searchRuns.json', JSON.stringify({
    command: 'npx tsx scripts/evolution-search.ts', pop: POP, runs: RUNS, gens: GENS,
    wait: VARIANCES.map((variance, k) => ({ variance, at: all.map((r) => r.wait[k]) })),
    centered: { variance: 0.05, at: all.map((r) => r.center) },
    climb: VARIANCES.map((variance, k) => ({ variance, median: Array.from({ length: AFTER + 1 }, (_, g) => round(median(broke.map((r) => r.climb[k][g])))) })),
    top: [...broke].sort((a, b) => b.final!.speed - a.final!.speed).slice(0, 10).map((r) => ({ seed: r.seed, speed: round(r.final!.speed), genome: r.final!.genome })),
    finals: broke.map((r) => round(r.final!.speed)),
  }) + '\n');
  console.log('broke through', broke.length, 'of', RUNS);
}
