// Data for the explorable "Behavior from metabolism" (after Egbert, Barandiaran & Di Paolo 2010): where 5,000 cells are at
// the start, the middle and the end of a trial in each of the paper's worlds, how far from the food, and one cell's catalyst as it
// crosses the food. Writes
// src/sim/analysis/metabolismData.json. Usage: npx tsx scripts/metabolism-runs.ts [--workers 40]
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { crossing } from '../src/sim/analysis/metabolism';
import { CASES, runTrial, summarize, type TrialEnd } from '../src/sim/analysis/metabolismRuns';

const TRIALS = 50, OUT = 'src/sim/analysis/metabolismData.json';
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const jobs = CASES.flatMap((c, k) => Array.from({ length: TRIALS }, (_, t) => ({ k, seed: t + 1, c })));

if (process.argv.includes('--worker')) {
  const i = +arg('--worker', '0'), of = +arg('--of', '1');
  for (let j = i; j < jobs.length; j += of) console.log(JSON.stringify({ k: jobs[j].k, seed: jobs[j].seed, end: runTrial(jobs[j].c, jobs[j].seed) }));
} else {
  const of = +arg('--workers', '40'), got: { k: number; seed: number; end: TrialEnd }[] = [];
  await Promise.all(Array.from({ length: of }, (_, i) => new Promise<void>((done, fail) => {
    const p = spawn(process.execPath, ['--import', 'tsx', process.argv[1], '--worker', String(i), '--of', String(of)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = ''; p.stdout.on('data', (d) => (text += d));
    p.on('exit', (code) => { if (code) fail(new Error(`worker ${i} exited with ${code}`)); else { for (const l of text.split('\n')) if (l) got.push(JSON.parse(l)); done(); } });
  })));
  got.sort((a, b) => a.k - b.k || a.seed - b.seed);
  const cases = CASES.map((c, k) => ({ ...c, ...summarize(c, got.filter((g) => g.k === k).map((g) => g.end)) }));
  const r3 = (v: number) => +v.toFixed(3), cross = crossing(), pass = { x: cross.map((p) => p.x), c: cross.map((p) => r3(p.c)), settled: cross.map((p) => r3(p.settled)) };
  writeFileSync(OUT, JSON.stringify({ command: 'npx tsx scripts/metabolism-runs.ts', trials: TRIALS, cells: TRIALS * 100, crossing: pass, cases }) + '\n');
  for (const c of cases) console.log(c.world, c.steering, JSON.stringify(c.distance));
}
