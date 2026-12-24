// Data for the explorable "Rhythms that homeostasis makes and mends" (after Stolting, Beer & Izquierdo 2023 and Stolting &
// Beer 2026): how often random circuits of each size oscillate with homeostatic plasticity on, switched off, or never there,
// and 100 evolved three-neuron circuits with a pyloric rhythm, each sorted by whether average-activity targets can bring
// its rhythm back. Writes src/sim/analysis/homeorhythmData.json and
// homeorhythmPlanes.json. Usage: npx tsx scripts/homeorhythm-search.ts [--workers 40] [--targets-only]
// (--targets-only keeps the stored counts and circuits and searches their targets again)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { packPlane, planeOf, PlasticCircuit, PYLORIC, randomCircuit, recover, rhythmOf, timingError, type Trio } from '../src/sim/analysis/homeorhythm';
import { RandomState } from '../src/sim/core/random';
import { defaultSearchConfig, localEvaluator, TSearch } from '../src/sim/core/tsearch';

/** The circuits the page shows: one whose targets can work, one whose averages don't tell, and one that regulation pushes away. */
const SHOWN = [207, 73, 339], PLANE_N = 81;
const OUT = 'src/sim/analysis/homeorhythmData.json';
const SIZES = [1, 2, 3, 4, 5, 6, 8, 10], CIRCUITS = 2000, TRIES = 5, TRIOS = 100;
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };

// ---- how common
interface Count { n: number; never: number; off: number; offAlways: number; on: number; onAlways: number }
function countSize(n: number, i: number, of: number): Count {
  const out: Count = { n, never: 0, off: 0, offAlways: 0, on: 0, onAlways: 0 }, dt = 0.1, all = { tauBias: 20, tauWeight: 40, regulates: 'all' as const };
  for (let k = i; k < CIRCUITS; k += of) {
    const rs = new RandomState(1 + k + n * 100000), c = randomCircuit(n, rs);
    let never = 0, on = 0, off = 0;
    for (let q = 0; q < TRIES; q++) {
      const y = Array.from({ length: n }, () => rs.uniformRandom(-16, 16));
      const a = new PlasticCircuit(c, all); a.setStates(y); a.run(500, dt, false); if (a.oscillates(50, dt, false)) never++;
      const b = new PlasticCircuit(c, all); b.setStates(y); b.run(500, dt, true); if (b.oscillates(50, dt, true)) on++;
      b.run(500, dt, false); if (b.oscillates(50, dt, false)) off++;
    }
    if (never) out.never++;
    if (on) out.on++; if (on === TRIES) out.onAlways++;
    if (off) out.off++; if (off === TRIES) out.offAlways++;
  }
  return out;
}

// ---- pyloric circuits
const decode = (g: ArrayLike<number>): Trio => ({ taus: [0, 1, 2].map((k) => 0.1 + ((g[k] + 1) / 2) * 1.9), biases: [3, 4, 5].map((k) => g[k] * 16), weights: Array.from({ length: 9 }, (_, k) => g[6 + k] * 16) });
/** All-or-nothing points for each rule, then a bonus for timing like the lobster's. */
function fitness(c: Trio): number {
  const r = rhythmOf(c, 50, 50);
  if (!r.rules) return 0.05 * r.kind;
  const base = 0.15 + 0.05 * r.rules.filter(Boolean).length;
  return r.kind === PYLORIC ? base + 5 / (5 * Math.max(1e-6, timingError(r))) : base;
}
async function evolveTrio(seed: number): Promise<Trio | null> {
  const ev = localEvaluator((g) => fitness(decode(g)));
  const s = new TSearch({ ...defaultSearchConfig, vectorSize: 15, populationSize: 100, maxGenerations: 200, seed, mutationVariance: 0.05 }, ev);
  await s.run((g) => g.bestSoFar < 2.3);
  if (s.bestPerf < 2) return null;
  const c = decode(s.bestVector), r2 = (a: number[]) => a.map((v) => +v.toFixed(2)), rounded: Trio = { taus: r2(c.taus), biases: r2(c.biases), weights: r2(c.weights) };
  return fitness(rounded) >= 2 ? rounded : null;
}

/** Try targets over the averages found in the circuit's own pyloric region, and count how many of 25 starts each brings back. */
function regulate(c: Trio): { best: number; targets: [number, number]; share: number } {
  const N = 65, p = planeOf(c, N), seen = new Map<string, { good: number; all: number }>();
  for (let k = 0; k < N * N; k++) { const key = `${Math.round(p.lp[k] * 50)},${Math.round(p.pd[k] * 50)}`, e = seen.get(key) ?? { good: 0, all: 0 }; e.all++; if (p.kind[k] === PYLORIC) e.good++; seen.set(key, e); }
  const cand = [...seen].filter(([, e]) => e.good > 0).sort((a, b) => b[1].good / b[1].all - a[1].good / a[1].all || b[1].good - a[1].good).slice(0, 150);
  let best = { best: -1, targets: [0, 0] as [number, number], share: 0 };
  for (const [key, e] of cand) {
    const [lp, pd] = key.split(',').map((v) => Number(v) / 50); let ok = 0;
    for (const a of [-10, -5, 0, 5, 10]) for (const b of [-10, -5, 0, 5, 10]) if (recover(c, [a, b], { lp, pd }, 20000, 20000).end.kind === PYLORIC) ok++;
    if (ok > best.best) best = { best: ok, targets: [lp, pd], share: e.good / e.all };
    if (ok === 25) break;
  }
  return best;
}

const part = arg('--part', '');
if (part) {
  const [i, of] = part.split('/').map(Number), trios: { seed: number; c: Trio; reg: ReturnType<typeof regulate> }[] = [];
  const old = process.argv.includes('--targets-only') ? JSON.parse(readFileSync(OUT, 'utf8')) as { trios: (Trio & { seed: number })[] } : null;
  const counts = old ? [] : SIZES.map((n) => countSize(n, i, of));
  if (old) for (let k = i; k < old.trios.length; k += of) { const { seed, taus, biases, weights } = old.trios[k], c = { taus, biases, weights }; trios.push({ seed, c, reg: regulate(c) }); }
  else for (let seed = 1 + i; seed <= 400; seed += of) { const c = await evolveTrio(seed); if (c) trios.push({ seed, c, reg: regulate(c) }); }
  writeFileSync(arg('--out', 'part.json'), JSON.stringify({ counts, trios }));
} else {
  const again = process.argv.includes('--targets-only'), stored = again ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
  const workers = Number(arg('--workers', '40')), dir = mkdtempSync(join(tmpdir(), 'homeorhythm-'));
  await Promise.all(Array.from({ length: workers }, (_, i) => new Promise<void>((ok, bad) => {
    spawn(process.execPath, [...process.execArgv, process.argv[1], ...(again ? ['--targets-only'] : []), '--part', `${i}/${workers}`, '--out', join(dir, `${i}.json`)], { stdio: 'inherit' }).on('exit', (c) => (c ? bad(new Error(`part ${i} failed`)) : ok()));
  })));
  const parts = Array.from({ length: workers }, (_, i) => JSON.parse(readFileSync(join(dir, `${i}.json`), 'utf8')) as { counts: Count[]; trios: { seed: number; c: Trio; reg: ReturnType<typeof regulate> }[] });
  const sum = (k: number, f: keyof Count) => parts.reduce((a, p) => a + p.counts[k][f], 0);
  const trios = parts.flatMap((p) => p.trios).sort((a, b) => a.seed - b.seed).slice(0, TRIOS);
  writeFileSync(OUT, JSON.stringify({
    command: 'npx tsx scripts/homeorhythm-search.ts', circuits: CIRCUITS, tries: TRIES,
    sizes: stored?.sizes ?? SIZES.map((n, k) => ({ n, never: sum(k, 'never'), off: sum(k, 'off'), offAlways: sum(k, 'offAlways'), on: sum(k, 'on'), onAlways: sum(k, 'onAlways') })),
    trios: trios.map((t) => ({ seed: t.seed, ...t.c, back: t.reg.best, targets: t.reg.targets })),
  }) + '\n');
  writeFileSync(OUT.replace('Data', 'Planes'), JSON.stringify(SHOWN.map((seed) => ({ seed, ...packPlane(planeOf(trios.find((t) => t.seed === seed)!.c, PLANE_N)) }))) + '\n');
  console.log(parts.flatMap((p) => p.trios).length, 'evolved; brought back from all 25 starts:', trios.filter((t) => t.reg.best === 25).length, 'of', trios.length);
}
