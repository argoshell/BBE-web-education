// A pool of worker threads (scripts/phototaxis-worker.ts) for the phototaxis scripts. Every job goes to the next
// free worker; results do not depend on the number of workers because every job carries its own seed.

import { Worker } from 'node:worker_threads';
import type { Genotype } from '../src/sim/agents/phototaxis/genome';
import type { EvalConfig, FitnessResult, GainMode } from '../src/sim/agents/phototaxis/model';
import type { WorkerRequest, WorkerResponse } from './phototaxis-worker';

type Message = { kind: 'fitness'; jobs: (Genotype & { seed: number })[]; evalCfg: EvalConfig; gainMode: GainMode } | { kind: 'call'; fn: string; args: unknown[] };
interface Task { message: Message; resolve: (r: WorkerResponse) => void; reject: (e: Error) => void }

export interface PhotoPool {
  /** The paper's fitness of each genotype (robotFitness with a RandomState seeded by the job's seed). */
  fitness(jobs: (Genotype & { seed: number })[], evalCfg: EvalConfig, gainMode: GainMode): Promise<FitnessResult[]>;
  /** Call an exported function of src/sim/agents/phototaxis/experiments.ts by name. */
  call<T>(fn: string, ...args: unknown[]): Promise<T>;
  close(): Promise<void>;
}

export function createPool(size: number): PhotoPool {
  const workers = Array.from({ length: Math.max(1, size) }, () => new Worker(new URL('./phototaxis-worker.ts', import.meta.url), { execArgv: ['--import', 'tsx'] }));
  const queue: Task[] = [];
  const busy = new Map<Worker, Task>();
  let nextId = 0;
  const pump = () => {
    for (const w of workers) {
      if (busy.has(w) || !queue.length) continue;
      const task = queue.shift()!;
      busy.set(w, task);
      w.postMessage({ id: nextId++, ...task.message } as WorkerRequest);
    }
  };
  for (const w of workers) {
    w.on('message', (m: WorkerResponse) => {
      const task = busy.get(w)!;
      busy.delete(w);
      if (m.error) task.reject(new Error(m.error));
      else task.resolve(m);
      pump();
    });
    w.on('error', (e) => { console.error('worker failed:', e); process.exit(1); });
  }
  const send = (message: Message) => new Promise<WorkerResponse>((resolve, reject) => { queue.push({ message, resolve, reject }); pump(); });
  return {
    fitness: (jobs, evalCfg, gainMode) => Promise.all(jobs.map(async (job) => (await send({ kind: 'fitness', jobs: [job], evalCfg, gainMode })).results![0])),
    call: async <T>(fn: string, ...args: unknown[]) => (await send({ kind: 'call', fn, args })).result as T,
    close: async () => { await Promise.all(workers.map((w) => w.terminate())); },
  };
}
