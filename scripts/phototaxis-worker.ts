// Worker thread for scripts/evolve-phototaxis.ts and scripts/phototaxis-experiments.ts: evaluates batches of
// genotypes with the paper's fitness, or runs one of the experiment functions by name.

import { parentPort } from 'node:worker_threads';
import { RandomState } from '../src/sim/core/random';
import { decodeGenotype, type Genotype } from '../src/sim/agents/phototaxis/genome';
import { robotFitness, type EvalConfig, type FitnessResult, type GainMode } from '../src/sim/agents/phototaxis/model';
import * as experiments from '../src/sim/agents/phototaxis/experiments';

export type WorkerRequest =
  | { id: number; kind: 'fitness'; jobs: (Genotype & { seed: number })[]; evalCfg: EvalConfig; gainMode: GainMode }
  | { id: number; kind: 'call'; fn: string; args: unknown[] };
export type WorkerResponse = { id: number; results?: FitnessResult[]; result?: unknown; error?: string };

parentPort!.on('message', (m: WorkerRequest) => {
  try {
    if (m.kind === 'fitness') {
      const results = m.jobs.map((j) => robotFitness(decodeGenotype(j, m.gainMode), m.evalCfg, new RandomState(j.seed)));
      parentPort!.postMessage({ id: m.id, results } satisfies WorkerResponse);
    } else {
      const fn = (experiments as unknown as Record<string, (...a: unknown[]) => unknown>)[m.fn];
      if (typeof fn !== 'function') throw new Error(`Unknown experiment ${m.fn}`);
      parentPort!.postMessage({ id: m.id, result: fn(...m.args) } satisfies WorkerResponse);
    }
  } catch (e) {
    parentPort!.postMessage({ id: m.id, error: String(e) } satisfies WorkerResponse);
  }
});
