// Run a named analysis job (src/sim/jobs.ts) in a background worker, so slow analyses never freeze
// the page. Each hook owns one worker, started on first use and released after a while without requests.
// While it is busy, newer requests replace any queued one (latest wins), so dragging a slider produces a
// stream of updates instead of a backlog. The last result stays visible, marked pending, until the result
// for the current inputs arrives.

import { useEffect, useRef, useState } from 'react';
import type { JobArgs, JobContext, JobName, JobResult } from '../../sim/jobs';
import type { JobRequest, JobResponse } from '../../workers/analysis.worker';
import { checkForNewBuild } from '../staleBuild';

export interface JobState<T> {
  /** Latest result (possibly for older inputs); undefined until the first one arrives. */
  value: T | undefined;
  /** True while the value shown was computed for other inputs than the current ones. */
  pending: boolean;
  /** Why the latest request failed (the value shown is then an older one). */
  error?: string;
  /** Duration of the last computation, ms. */
  ms?: number;
  /** The arguments `value` was computed for (they may differ from the current ones while pending or after an error). */
  args?: unknown;
}

interface Done<T> {
  value: T | undefined;
  /** What `value` was computed for. */
  forArgs: unknown;
  /** What the last finished request (successful or not) was for. */
  lastArgs: unknown;
  lastContext: unknown;
  error?: string;
  ms?: number;
}

interface Sent { args: unknown; context: unknown }

export interface JobOptions<K extends JobName> {
  /** Called with each result and the arguments it was computed for. */
  onResult?: (result: JobResult<K>, args: JobArgs<K>) => void;
  /** Large data the job reads (an ensemble, a recording): posted to the worker only when its identity changes. */
  context?: JobContext<K>;
}

/** An idle worker is released after this long; the next request starts a new one. */
const IDLE_MS = 30_000;

/** `args` (and `context`) must keep their identity while unchanged (memoize them); pass null args to skip. */
export function useJob<K extends JobName>(job: K, args: JobArgs<K> | null, opts: JobOptions<K> = {}): JobState<JobResult<K>> {
  const { onResult, context } = opts;
  const [done, setDone] = useState<Done<JobResult<K>>>({ value: undefined, forArgs: undefined, lastArgs: undefined, lastContext: undefined });
  const ref = useRef({
    worker: null as Worker | null, busy: false, queued: null as JobArgs<K> | null, nextId: 0, idle: 0,
    sent: new Map<number, Sent>(), contextSent: undefined as unknown, context: undefined as unknown,
  });
  // Always post the latest context with the next request
  useEffect(() => { ref.current.context = context; });
  const onResultRef = useRef(onResult);
  useEffect(() => { onResultRef.current = onResult; });

  useEffect(() => () => {
    const r = ref.current;
    clearTimeout(r.idle);
    r.worker?.terminate();
    Object.assign(r, { worker: null, busy: false, queued: null, contextSent: undefined });
    r.sent.clear();
  }, []);

  useEffect(() => {
    if (args === null) return;
    const r = ref.current;
    const release = () => { r.worker?.terminate(); r.worker = null; r.contextSent = undefined; };
    const next = () => {
      r.busy = false;
      if (r.queued !== null) { const q = r.queued; r.queued = null; send(q); }
      else r.idle = window.setTimeout(release, IDLE_MS);
    };
    const send = (a: JobArgs<K>) => {
      clearTimeout(r.idle);
      if (!r.worker) {
        r.worker = new Worker(new URL('../../workers/analysis.worker.ts', import.meta.url), { type: 'module' });
        r.worker.onmessage = (ev: MessageEvent<JobResponse>) => {
          const { id, result, error, ms } = ev.data;
          const sent = r.sent.get(id);
          r.sent.delete(id);
          if (error) console.error(`Job ${job} failed: ${error}`);
          // After an error the older value stays, still labeled with the arguments it was computed for
          setDone((d) => ({
            value: error ? d.value : (result as JobResult<K>), forArgs: error ? d.forArgs : sent?.args,
            lastArgs: sent?.args, lastContext: sent?.context, error, ms,
          }));
          if (!error) onResultRef.current?.(result as JobResult<K>, sent?.args as JobArgs<K>);
          next();
        };
        // The worker failed to load or crashed: report it for the request in flight and start afresh
        r.worker.onerror = (ev) => {
          ev.preventDefault();
          const sent = [...r.sent.values()].pop();
          r.sent.clear();
          release();
          const error = ev.message || 'The analysis worker failed';
          console.error(`Job ${job} failed: ${error}`);
          // Its file may be gone because the site was deployed again since the page was opened
          checkForNewBuild();
          setDone((d) => (sent ? { ...d, lastArgs: sent.args, lastContext: sent.context, error } : { ...d, error }));
          next();
        };
      }
      r.busy = true;
      const id = r.nextId++;
      r.sent.set(id, { args: a, context: r.context });
      const hasContext = r.context !== r.contextSent;
      r.worker.postMessage({ id, job, args: a, ...(hasContext ? { context: r.context, hasContext: true } : {}) } satisfies JobRequest);
      r.contextSent = r.context;
    };
    r.context = context;
    if (r.busy) r.queued = args; else send(args);
  }, [job, args, context]);

  const pending = args !== null && (done.lastArgs !== args || done.lastContext !== context);
  return { value: done.value, pending, error: done.error, ms: done.ms, args: done.forArgs };
}
