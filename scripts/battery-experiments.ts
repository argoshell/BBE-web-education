// The experiments of Di Paolo (2003) §6 on the light-powered robot (src/sim/agents/battery/model.ts), over many robots.
//
//   npx tsx scripts/battery-experiments.ts swap [--seeds 1-10] [--sources 20000] [--workers 10] [--out file.json]
//       Figure 6: a long run with the sensors swapped halfway.
//   npx tsx scripts/battery-experiments.ts alternate [--seeds 1-10] [--sources 200000] [--workers 10] [--out file.json]
//       Figure 8: the sensors swapped at every new light, from the start (Taylor's goggles on and off).
//   --config '{"sigma":0.0005}'   override settings of defaultBattery
//
// A robot has SETTLED at the first light from which the mean battery level per light stays above the lower bound
// for SETTLE lights in a row. The output lists, per robot, when it settled before and after the swap, whether the
// swap took the battery out of bounds, and the share of lights approached; with --out, also the battery level
// averaged over blocks of lights, for the page.

import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { defaultBattery, runBattery, SETTLE, settledAt, type BatteryConfig } from '../src/sim/agents/battery/model';

interface Job { kind: 'swap' | 'alternate'; seed: number; sources: number; cfg: BatteryConfig }

function share(a: ArrayLike<number>, from: number, to: number): number {
  let x = 0;
  for (let s = from; s < to; s++) x += a[s];
  return x / Math.max(1, to - from);
}

function work(j: Job) {
  const half = Math.floor(j.sources / 2);
  const r = runBattery(j.cfg, j.seed, j.kind === 'swap' ? { sources: j.sources, swapAt: half } : { sources: j.sources, alternateFrom: 0 });
  const block = j.kind === 'swap' ? 10 : 100, blocks: number[] = [];
  for (let b = 0; b * block < j.sources; b++) blocks.push(Number(share(r.meanE, b * block, Math.min(j.sources, (b + 1) * block)).toFixed(2)));
  const Emin = j.cfg.Emin;
  if (j.kind === 'swap') {
    // Out of bounds after the swap: the mean level of some light in the next 300 falls below Emin
    let lost = false;
    for (let s = half; s < half + 300; s++) if (r.meanE[s] < Emin) { lost = true; break; }
    return {
      seed: j.seed, settled: settledAt(r.meanE, 0, half, Emin), lost, resettled: lost ? settledAt(r.meanE, half, j.sources, Emin) : 0,
      approachedBefore: Number(share(r.approached, half - 1000, half).toFixed(3)), approachedAfter: Number(share(r.approached, j.sources - 1000, j.sources).toFixed(3)),
      changing: Number(r.changing.toFixed(3)), block, blocks,
    };
  }
  const settled = settledAt(r.meanE, 0, j.sources, Emin);
  return {
    seed: j.seed, settled, approachedEnd: Number(share(r.approached, j.sources - 1000, j.sources).toFixed(3)),
    // after settling, the share of lights with the battery in bounds
    inBoundsAfter: settled < 0 ? null : Number(share(Array.from(r.meanE, (e) => (e > Emin ? 1 : 0)), settled, j.sources).toFixed(3)),
    changing: Number(r.changing.toFixed(3)), block, blocks,
  };
}

if (!isMainThread) {
  parentPort!.postMessage(work(workerData as Job));
} else {
  const [kind, ...rest] = process.argv.slice(2);
  if (kind !== 'swap' && kind !== 'alternate') { console.error('usage: battery-experiments.ts swap|alternate [--seeds 1-10] [--sources N] [--workers N] [--config JSON] [--out file]'); process.exit(1); }
  const args = Object.fromEntries(rest.reduce<[string, string][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
  const [s0, s1] = (args.seeds ?? '1-10').split('-').map(Number);
  const seeds = Array.from({ length: (s1 ?? s0) - s0 + 1 }, (_, k) => s0 + k);
  const sources = Number(args.sources ?? (kind === 'swap' ? 20000 : 200000));
  const cfg: BatteryConfig = { ...defaultBattery, ...JSON.parse(args.config ?? '{}') };
  const workers = Number(args.workers ?? 10);
  const t0 = Date.now();
  const results: ReturnType<typeof work>[] = new Array(seeds.length);
  let next = 0;
  const runOne = (): Promise<void> => {
    if (next >= seeds.length) return Promise.resolve();
    const k = next++;
    return new Promise<void>((resolve, reject) => {
      const w = new Worker(new URL(import.meta.url), { execArgv: ['--import', 'tsx'], workerData: { kind, seed: seeds[k], sources, cfg } satisfies Job });
      w.once('message', (m) => { results[k] = m; w.terminate(); resolve(); });
      w.once('error', reject);
    }).then(runOne);
  };
  await Promise.all(Array.from({ length: Math.min(workers, seeds.length) }, runOne));
  for (const r of results) {
    const { blocks: _b, block: _k, ...rest2 } = r;
    console.log(JSON.stringify(rest2));
  }
  console.log(`${kind}: ${seeds.length} robots, ${sources} lights each, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (args.out) writeFileSync(args.out, JSON.stringify({ kind, sources, settle: SETTLE, config: cfg, results }) + '\n');
}
