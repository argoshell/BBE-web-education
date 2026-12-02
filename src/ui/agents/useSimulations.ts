// Simulate trials in a background worker (the `agent.simulateMany` job), so changing a parameter never
// waits for a simulation on the main thread. The first render simulates synchronously so the page
// never starts empty; after that the latest worker result is shown (latest wins while busy).

import { useMemo, useState } from 'react';
import type { AgentModule } from '../../sim/agent';
import type { Recording } from '../../sim/core/recording';
import { useJob } from '../hooks/useJob';

export interface Simulations<P> {
  /** Recordings for `states` (or, while pending, for the states they were computed for). */
  recs: Recording[] | undefined;
  /** The states `recs` were computed for. */
  forStates: P[] | undefined;
  /** Keys passed with the states `recs` were computed for. */
  forKeys: unknown[] | undefined;
  pending: boolean;
}

/** `states` (and `keys`) must keep their identity while unchanged (memoize them); null skips. */
export function useSimulations<P>(agent: AgentModule<P, unknown>, states: P[] | null, keys?: unknown[]): Simulations<P> {
  const args = useMemo(() => (states ? { agent: agent.id, states, keys } : null), [agent.id, states, keys]);
  const job = useJob('agent.simulateMany', args);
  const [initial] = useState(() => (states ? { recs: states.map((s) => agent.simulate(s)), states, keys } : undefined));
  const done = job.args as { states: P[]; keys?: unknown[] } | undefined;
  if (job.value && done) return { recs: job.value, forStates: done.states, forKeys: done.keys, pending: job.pending };
  return { recs: initial?.recs, forStates: initial?.states, forKeys: initial?.keys, pending: job.pending };
}

/** Recordings of the pinned agents (with `patch` applied, e.g. the trial shown), aligned with `pins`. */
export function usePinRecordings<P>(agent: AgentModule<P, unknown>, pins: { id: number; params: P }[], patch: Partial<P>): (Recording | undefined)[] {
  const ids = useMemo(() => pins.map((p) => p.id), [pins]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const states = useMemo(() => (pins.length ? pins.map((p) => ({ ...p.params, ...patch })) : null), [pins, ...Object.values(patch)]);
  const sims = useSimulations(agent, states, ids);
  if (!pins.length || !sims.recs || !sims.forKeys) return pins.map(() => undefined);
  const byId = new Map(sims.forKeys.map((id, k) => [id, sims.recs![k]]));
  return pins.map((p) => byId.get(p.id));
}
