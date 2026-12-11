// A pool of evaluation workers exposed as a TSearch BatchEvaluator. Results do not
// depend on the number of workers because each individual carries its own RandomState.
// Workers start on first use and can be released (`terminate`) while no run needs them;
// the next batch starts them again.

import type { BatchEvaluator, EvalJob, EvalResult } from './core/tsearch';
import type { EvalRequest, EvalResponse } from '../workers/evaluate.worker';

interface Pending { worker: Worker; resolve: (r: EvalResult[]) => void; reject: (e: Error) => void }

export class WorkerPool {
  private workers: Worker[] = [];
  private nextId = 0;
  private pending = new Map<number, Pending>();
  private readonly size: number;

  constructor(size = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1))) {
    this.size = size;
  }

  private spawn(): Worker {
    const w = new Worker(new URL('../workers/evaluate.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent<EvalResponse>) => {
      const p = this.pending.get(ev.data.id);
      if (!p) return;
      this.pending.delete(ev.data.id);
      if (ev.data.error) p.reject(new Error(ev.data.error));
      else p.resolve(ev.data.results!);
    };
    // A worker that fails to load or crashes would otherwise leave its batch waiting forever
    w.onerror = (ev) => {
      ev.preventDefault();
      this.drop(w, new Error(ev.message || 'An evaluation worker failed'));
    };
    w.onmessageerror = () => this.drop(w, new Error('An evaluation worker sent an unreadable result'));
    return w;
  }

  /** Stop a failed worker and reject the batches it was given; a new one replaces it on the next batch. */
  private drop(w: Worker, err: Error): void {
    w.terminate();
    this.workers = this.workers.filter((x) => x !== w);
    for (const [id, p] of this.pending) if (p.worker === w) { this.pending.delete(id); p.reject(err); }
  }

  evaluator(agentId: string, config: unknown): BatchEvaluator {
    return async (jobs: EvalJob[]) => {
      while (this.workers.length < this.size) this.workers.push(this.spawn());
      const k = this.workers.length;
      const chunk = Math.ceil(jobs.length / k);
      const parts: Promise<EvalResult[]>[] = [];
      for (let w = 0; w < k && w * chunk < jobs.length; w++) {
        const slice = jobs.slice(w * chunk, (w + 1) * chunk);
        const id = this.nextId++;
        const worker = this.workers[w];
        parts.push(
          new Promise((resolve, reject) => {
            this.pending.set(id, { worker, resolve, reject });
            worker.postMessage({ id, agentId, config, jobs: slice } satisfies EvalRequest);
          }),
        );
      }
      return (await Promise.all(parts)).flat();
    };
  }

  /** Stop every worker and reject the batches in flight. The pool can be used again afterwards. */
  terminate(): void {
    for (const w of this.workers) w.terminate();
    this.workers = [];
    const waiting = [...this.pending.values()];
    this.pending.clear();
    for (const p of waiting) p.reject(new Error('Worker pool terminated'));
  }
}
