// The pool of evaluation workers (src/sim/workerPool.ts), with a stand-in for the browser's Worker class.
// The stand-in passes each message through structuredClone, as a real worker does, and hands requests to the real
// worker script (src/workers/evaluate.worker.ts), loaded here with a stand-in for its global scope. Expected values
// are the same evaluations made in this thread (localEvaluator), which is the pool's stated promise: results do not
// depend on the number of workers.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { leggedAgent } from '../src/sim/agents/legged';
import { RandomState } from '../src/sim/core/random';
import { defaultSearchConfig, localEvaluator, TSearch, type EvalJob } from '../src/sim/core/tsearch';
import { WorkerPool } from '../src/sim/workerPool';
import type { EvalRequest, EvalResponse } from '../src/workers/evaluate.worker';

/** The worker script's global scope: it sets onmessage when it loads and answers through postMessage. */
const scope: { onmessage: ((ev: { data: EvalRequest }) => void) | null; postMessage: (r: EvalResponse) => void } = { onmessage: null, postMessage: () => {} };

class FakeWorker {
  static made: FakeWorker[] = [];
  /** false: requests are kept in `received` and not answered. */
  static answers = true;
  onmessage: ((ev: { data: EvalResponse }) => void) | null = null;
  onerror: ((ev: { message: string; preventDefault: () => void }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  terminated = false;
  received: EvalRequest[] = [];
  readonly url: URL;
  readonly options: { type?: string };
  constructor(url: URL, options: { type?: string }) {
    this.url = url; this.options = options;
    FakeWorker.made.push(this);
  }
  postMessage(message: EvalRequest): void {
    const request = structuredClone(message);
    this.received.push(request);
    if (FakeWorker.answers) queueMicrotask(() => this.serve(request));
  }
  /** Run the worker script on a request and deliver its answer (nothing arrives from a terminated worker). */
  serve(request: EvalRequest): void {
    scope.postMessage = (response) => this.deliver(response);
    scope.onmessage!({ data: request });
  }
  deliver(response: EvalResponse): void {
    if (!this.terminated) this.onmessage?.({ data: structuredClone(response) });
  }
  terminate(): void { this.terminated = true; }
}

// A walker evaluation that draws from the individual's random state (randomized initial leg and circuit state)
const config = (() => {
  const e = leggedAgent.defaultEvoConfig(leggedAgent.defaultParams());
  return { ...e, run: { ...e.run, duration: 20, randomize: true } };
})();
const size = leggedAgent.genomeSize(config);
const inThisThread = localEvaluator((g, rs) => leggedAgent.evaluate(g, config, rs));

function makeJobs(n: number, seed = 1): EvalJob[] {
  const rs = new RandomState(seed);
  return Array.from({ length: n }, (_, k) => ({ genome: Float64Array.from({ length: size }, () => rs.uniformRandom(-1, 1)), rs: new RandomState(100 + k).snapshot() }));
}

beforeAll(async () => {
  vi.stubGlobal('self', scope);
  vi.stubGlobal('Worker', FakeWorker);
  await import('../src/workers/evaluate.worker');
  expect(scope.onmessage).not.toBeNull();
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => { FakeWorker.made = []; FakeWorker.answers = true; });

describe('WorkerPool as a batch evaluator', () => {
  it('returns what the same evaluations give in this thread, in the order of the jobs, for any number of workers', async () => {
    const jobs = makeJobs(7), want = await inThisThread(jobs);
    // No two results are alike (some of these random walkers stand still, but each leaves its own random state), and
    // every evaluation moves the random state, so a result out of place or a state not passed on would show
    expect(new Set(want.map((r) => JSON.stringify(r))).size).toBe(7);
    expect(new Set(want.map((r) => r.perf)).size).toBeGreaterThan(3);
    want.forEach((r, k) => expect(r.rs).not.toEqual(jobs[k].rs));
    for (const workers of [1, 2, 3, 8]) {
      FakeWorker.made = [];
      const got = await new WorkerPool(workers).evaluator('walker', config)(jobs);
      expect(got, `${workers} workers`).toEqual(want);
      expect(FakeWorker.made).toHaveLength(workers);
    }
  });

  it('gives each worker one run of consecutive jobs, as even as the count allows, with the agent and its configuration', async () => {
    const jobs = makeJobs(7);
    const sizes = async (workers: number) => {
      FakeWorker.made = [];
      await new WorkerPool(workers).evaluator('walker', config)(jobs);
      // Put back together in the order of the workers, the requests hold the jobs in order
      expect(FakeWorker.made.flatMap((w) => w.received.flatMap((r) => r.jobs))).toEqual(jobs);
      for (const w of FakeWorker.made) for (const r of w.received) expect([r.agentId, r.config]).toEqual(['walker', config]);
      const ids = FakeWorker.made.flatMap((w) => w.received.map((r) => r.id));
      expect(new Set(ids).size).toBe(ids.length);
      return FakeWorker.made.map((w) => w.received.map((r) => r.jobs.length));
    };
    // ceil(7 / workers) jobs each until none are left: 7; 4 + 3; 3 + 3 + 1; with six workers 2 + 2 + 2 + 1 and
    // nothing (no empty request either) for the last two; one each for seven of eight workers
    expect(await sizes(1)).toEqual([[7]]);
    expect(await sizes(2)).toEqual([[4], [3]]);
    expect(await sizes(3)).toEqual([[3], [3], [1]]);
    expect(await sizes(6)).toEqual([[2], [2], [2], [1], [], []]);
    expect(await sizes(8)).toEqual([[1], [1], [1], [1], [1], [1], [1], []]);
  });

  it('starts its workers at the first batch, as module workers running the evaluation script, and keeps them', async () => {
    const pool = new WorkerPool(3), evaluate = pool.evaluator('walker', config);
    expect(FakeWorker.made).toHaveLength(0);
    expect(await evaluate([])).toEqual([]);
    expect(FakeWorker.made).toHaveLength(3);
    for (const w of FakeWorker.made) {
      expect(w.url.href.endsWith('/src/workers/evaluate.worker.ts')).toBe(true);
      expect(w.options).toEqual({ type: 'module' });
    }
    const jobs = makeJobs(5);
    expect(await evaluate(jobs)).toEqual(await inThisThread(jobs));
    expect(await evaluate(jobs.slice(1))).toEqual(await inThisThread(jobs.slice(1)));
    expect(FakeWorker.made).toHaveLength(3);
    // Two batches at once are kept apart by their ids
    const [a, b] = await Promise.all([evaluate(jobs.slice(0, 2)), evaluate(jobs.slice(2))]);
    expect([...a, ...b]).toEqual(await inThisThread(jobs));
  });

  it('uses one worker fewer than the processor has threads, at least 1 and at most 8', async () => {
    const started = async (threads: number | undefined) => {
      vi.stubGlobal('navigator', { hardwareConcurrency: threads });
      FakeWorker.made = [];
      try { await new WorkerPool().evaluator('walker', config)([]); } finally { vi.stubGlobal('navigator', undefined); }
      return FakeWorker.made.length;
    };
    expect(await started(1)).toBe(1);
    expect(await started(2)).toBe(1);
    expect(await started(4)).toBe(3);
    expect(await started(9)).toBe(8);
    expect(await started(64)).toBe(8);
    // (a browser that does not say counts as 4 threads)
    expect(await started(undefined)).toBe(3);
  });

  it('gives a search the same run as evaluation in this thread', async () => {
    const search = { ...defaultSearchConfig, vectorSize: size, populationSize: 6, maxGenerations: 3, seed: 5, reEvaluate: true };
    const run = async (evaluator: ConstructorParameters<typeof TSearch>[1]) => {
      const s = new TSearch(search, evaluator);
      await s.run();
      return { best: s.bestPerf, vector: Array.from(s.bestVector), history: s.generations.map((g) => g.perfs) };
    };
    const want = await run(inThisThread);
    expect(want.history).toHaveLength(4);
    expect(await run(new WorkerPool(4).evaluator('walker', config))).toEqual(want);
  });
});

describe('WorkerPool when something goes wrong', () => {
  it('rejects a batch with the error the worker reports', async () => {
    await expect(new WorkerPool(2).evaluator('no such agent', {})(makeJobs(2))).rejects.toThrow('Unknown agent no such agent');
  });

  it('rejects the batches of a worker that crashes, stops it, and replaces it at the next batch', async () => {
    FakeWorker.answers = false;
    const pool = new WorkerPool(2), evaluate = pool.evaluator('walker', config), jobs = makeJobs(4);
    const batch = evaluate(jobs);
    const [first, second] = FakeWorker.made;
    expect([first.received.length, second.received.length]).toEqual([1, 1]);
    const preventDefault = vi.fn();
    second.onerror!({ message: 'the worker script did not load', preventDefault });
    await expect(batch).rejects.toThrow('the worker script did not load');
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect([first.terminated, second.terminated]).toEqual([false, true]);
    // The next batch starts one new worker beside the one that is left, and comes back whole
    FakeWorker.answers = true;
    expect(await evaluate(jobs)).toEqual(await inThisThread(jobs));
    expect(FakeWorker.made).toHaveLength(3);
    expect(FakeWorker.made[2].received).toHaveLength(1);
    expect(second.received).toHaveLength(1);
  });

  it('leaves the batches of the other workers waiting, and ignores an answer nobody waits for', async () => {
    FakeWorker.answers = false;
    const pool = new WorkerPool(2), evaluate = pool.evaluator('walker', config), jobs = makeJobs(1);
    // One job goes to the first worker only
    const batch = evaluate(jobs);
    const [first, second] = FakeWorker.made;
    expect([first.received.length, second.received.length]).toEqual([1, 0]);
    let settled = false;
    batch.then(() => { settled = true; }, () => { settled = true; });
    second.onerror!({ message: '', preventDefault: () => {} });
    first.deliver({ id: first.received[0].id + 1000, results: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(settled).toBe(false);
    first.serve(first.received[0]);
    expect(await batch).toEqual(await inThisThread(jobs));
  });

  it('names the failure when the worker gives no message, or sends something unreadable', async () => {
    FakeWorker.answers = false;
    const evaluate = new WorkerPool(1).evaluator('walker', config);
    const silent = evaluate(makeJobs(1));
    FakeWorker.made[0].onerror!({ message: '', preventDefault: () => {} });
    await expect(silent).rejects.toThrow('An evaluation worker failed');
    const unreadable = evaluate(makeJobs(1));
    expect(FakeWorker.made).toHaveLength(2);
    FakeWorker.made[1].onmessageerror!();
    await expect(unreadable).rejects.toThrow('An evaluation worker sent an unreadable result');
    expect(FakeWorker.made.map((w) => w.terminated)).toEqual([true, true]);
  });

  it('terminate stops every worker and rejects the batches in flight; the pool starts new workers when used again', async () => {
    FakeWorker.answers = false;
    const pool = new WorkerPool(2), evaluate = pool.evaluator('walker', config), jobs = makeJobs(3);
    const batch = evaluate(jobs);
    pool.terminate();
    await expect(batch).rejects.toThrow('Worker pool terminated');
    expect(FakeWorker.made.map((w) => w.terminated)).toEqual([true, true]);
    FakeWorker.answers = true;
    expect(await evaluate(jobs)).toEqual(await inThisThread(jobs));
    expect(FakeWorker.made.map((w) => w.terminated)).toEqual([true, true, false, false]);
  });
});
