// Precompute the RL-CTRNN explorable's ensemble experiments (src/sim/agents/rlctrnn/precomputed.json), after the
// experiments of Yoder et al. (2022). Parts run in parallel and are merged:
//   npx tsx scripts/rlctrnn-precompute.ts <job> <part> <parts> <outdir>     job = grid | sizes | compare | meta
//   npx tsx scripts/rlctrnn-precompute.ts merge <outdir>
// grid:    (regime explore|settle as a 5th argument) the paper's Fig. 5, every combination of the 4 weights in -16..16 by 4 (6561 starts) with the evolved
//          biases, learning for 10,000 s with the published code's settings; final fitness and distance.
// sizes:   Fig. 10, 100 random starts for networks of 2 to 10 neurons, weights and biases fluctuating, 10,000 s.
// compare: Fig. 3, 100 runs each of the RL rule, a hill climber and a random walk (steps ±8) from one start, 2000 s.
// meta:    Figs. 6-9, 10 runs per value of the initial amplitude, convergence rate, fluctuation period and running
//          average, from the same start, 2000 s.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { NpRandom } from '../src/sim/core/npRandom';
import { outputChange, RlCtrnn } from '../src/sim/agents/rlctrnn/model';
import { OscillatorTask } from '../src/sim/agents/rlctrnn/task';
import { distance, meanCurve, perturbed, REGIMES, rlCurve, SCRATCH_NET, SCRATCH_TASK, searchCurve, START2, withWeights, type Regime, type RlCurve } from '../src/sim/agents/rlctrnn/explore';

const [job, a1, a2, a3, a4] = process.argv.slice(2);
const regime = (a4 ?? 'explore') as Regime;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const FAR = { seed: 2, jump: 2 };
// Swept around the settling regime (the paper's Figs. 6-9 vary one metaparameter at a time from a common setting)
export const META: Record<string, { label: string; values: number[]; apply: (v: number) => { net?: object; task?: object } }> = {
  initAmp: { label: 'initial fluctuation amplitude', values: [1, 2, 4, 8], apply: (v) => ({ net: { initAmp: v } }) },
  convRate: { label: 'convergence rate', values: [0.03, 0.1, 0.3, 1], apply: (v) => ({ net: { convRate: v } }) },
  periodMin: { label: 'shortest fluctuation period', values: [0.5, 1, 2, 4], apply: (v) => ({ net: { periodMin: v, periodMax: 2 * v } }) },
  window: { label: 'running-average window (steps)', values: [100, 300, 1000, 3000], apply: (v) => ({ task: { updateRate: 1 / v } }) },
};

function part<T>(items: T[], k: number, of: number) { return items.filter((_, i) => i % of === k); }

function grid(k: number, of: number) {
  const vals = [-16, -12, -8, -4, 0, 4, 8, 12, 16];
  const starts: number[][] = [];
  for (const a of vals) for (const b of vals) for (const c of vals) for (const d of vals) starts.push([a, b, c, d]);
  const orig = outputChange(START2);
  return part(starts.map((w, i) => ({ w, i })), k, of).map(({ w, i }) => {
    const start = withWeights(START2, w), net = new RlCtrnn(2, REGIMES[regime].net, new NpRandom(i));
    net.setCircuit(start);
    const task = new OscillatorTask(net, { ...REGIMES[regime].task, duration: 10000 });
    while (!task.done) task.step();
    return { i, w, d: r3(distance(w, START2.weights)), f0: r3(outputChange(start) / orig), f: r3(outputChange(net.circuit()) / orig), end: Math.round(task.k * 0.01) };
  });
}

function sizes(k: number, of: number) {
  const jobs: { n: number; seed: number }[] = [];
  for (let n = 2; n <= 10; n++) for (let seed = 0; seed < 100; seed++) jobs.push({ n, seed });
  return part(jobs, k, of).map(({ n, seed }) => {
    const rng = new NpRandom(seed), net = new RlCtrnn(n, SCRATCH_NET, rng);
    rng.seed(seed); net.randomize();
    const f0 = outputChange(net.circuit());
    const task = new OscillatorTask(net, { ...SCRATCH_TASK, duration: 10000 });
    const avg: number[] = [];
    while (!task.done) { task.step(); if (task.k % 20000 === 0) avg.push(r3(task.avg)); }
    return { n, seed, f0: r3(f0), f: r3(outputChange(net.circuit())), avg };
  });
}

const curveOut = (c: { t: number[]; fit: number[] }) => c.fit.map(r3);

function compare() {
  const start = perturbed(START2, FAR.seed, FAR.jump), D = 2000, R = 100, orig = outputChange(START2);
  const rel = (c: { t: number[]; fit: number[] }) => ({ t: c.t, fit: c.fit.map((f) => f / orig) });
  const rls = Array.from({ length: R }, (_, s) => rlCurve(start, 1000 + s, { duration: D, every: 20, ...REGIMES.explore }));
  const settle = Array.from({ length: R }, (_, s) => rlCurve(start, 1000 + s, { duration: D, every: 20, ...REGIMES.settle }));
  const hc = Array.from({ length: R }, (_, s) => searchCurve('hill', start, 1000 + s, { mutation: 8, duration: D }));
  const rw = Array.from({ length: R }, (_, s) => searchCurve('walk', start, 1000 + s, { mutation: 8, duration: D }));
  return {
    start: start.weights.map(r3), startFit: r3(outputChange(start) / orig),
    rl: { t: rls[0].t, fit: curveOut(meanCurve(rls.map(rel))) }, settle: { t: settle[0].t, fit: curveOut(meanCurve(settle.map(rel))) },
    settleFinal: settle.map((r) => r3(r.fit[r.fit.length - 1] / orig)), settleConverged: settle.filter((r) => r.converged).length, hill: { t: hc[0].t, fit: curveOut(meanCurve(hc.map(rel))) }, walk: { t: rw[0].t, fit: curveOut(meanCurve(rw.map(rel))) },
    rlFinal: rls.map((r) => r3(r.fit[r.fit.length - 1] / orig)), hillFinal: hc.map((r) => r3(r.fit[r.fit.length - 1] / orig)), walkFinal: rw.map((r) => r3(r.fit[r.fit.length - 1] / orig)),
  };
}

function meta(k: number, of: number) {
  const start = perturbed(START2, FAR.seed, FAR.jump), orig = outputChange(START2);
  const jobs: { key: string; v: number }[] = [];
  for (const key of Object.keys(META)) for (const v of META[key].values) jobs.push({ key, v });
  return part(jobs, k, of).map(({ key, v }) => {
    const m = META[key].apply(v) as { net?: object; task?: object };
    const runs: RlCurve[] = Array.from({ length: 10 }, (_, s) => rlCurve(start, 2000 + s, { duration: 2000, every: 20, net: { ...REGIMES.settle.net, ...m.net }, task: { ...REGIMES.settle.task, ...m.task } }));
    const mean = (f: (r: RlCurve) => number[]) => runs[0].t.map((_, j) => r3(runs.reduce((s, r) => s + f(r)[j], 0) / runs.length));
    return { key, v, t: runs[0].t, amp: mean((r) => r.amp), fit: mean((r) => r.fit.map((f) => f / orig)),
      converged: runs.filter((r) => r.converged).length, finalFit: runs.map((r) => r3(r.fit[r.fit.length - 1] / orig)) };
  });
}

if (job === 'merge') {
  const dir = a1, files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  const load = (prefix: string) => files.filter((f) => f.startsWith(prefix)).flatMap((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
  const gridRows = load('grid-explore-').sort((x, y) => x.i - y.i);
  const gridSettle = load('grid-settle-').sort((x, y) => x.i - y.i);
  const sizeRows = load('sizes-').sort((x, y) => x.n - y.n || x.seed - y.seed);
  const out = {
    note: 'Precomputed by scripts/rlctrnn-precompute.ts from the RL-CTRNN port (src/sim/agents/rlctrnn), after Yoder et al. (2022). Fitness is the 10 s average output change, relative to the evolved 2-neuron solution where noted.',
    far: FAR,
    grid: gridRows.map((g) => [g.d, g.f0, g.f]),
    gridSettle: gridSettle.map((g) => [g.d, g.f0, g.f]),
    gridWeights: [-16, -12, -8, -4, 0, 4, 8, 12, 16],
    sizes: sizeRows.map((s) => ({ n: s.n, f0: s.f0, f: s.f })),
    compare: load('compare-')[0],
    meta: Object.fromEntries(Object.keys(META).map((key) => [key, { label: META[key].label, runs: load('meta-').filter((m) => m.key === key).sort((x, y) => x.v - y.v) }])),
  };
  writeFileSync('src/sim/agents/rlctrnn/precomputed.json', JSON.stringify(out));
  console.log('grid', out.grid.length, 'sizes', out.sizes.length, 'meta', Object.values(out.meta).map((m) => m.runs.length).join(','));
} else {
  const k = Number(a1), of = Number(a2), dir = a3;
  mkdirSync(dir, { recursive: true });
  const res = job === 'grid' ? grid(k, of) : job === 'sizes' ? sizes(k, of) : job === 'compare' ? [compare()] : meta(k, of);
  writeFileSync(`${dir}/${job}${job === 'grid' ? '-' + regime : ''}-${k}.json`, JSON.stringify(res));
  console.error(job, k, 'done', res.length);
}
