// Helpers for job arguments built from a page's state.

import { useMemo } from 'react';

/** Shared empty list, so a result that has not arrived yet does not look like new data at every render. */
export const EMPTY: never[] = [];

/**
 * `state` with `patch` applied, keeping its identity until a field outside the patch (or the patch) changes.
 * For job arguments that do not depend on, say, the trial shown: the job is then not run again when only that changes.
 */
export function useStateWith<P extends object>(state: P, patch: Partial<P>): P {
  const rest = Object.keys(state).filter((k) => !(k in patch)).sort();
  const deps = [...rest.map((k) => (state as Record<string, unknown>)[k]), ...Object.keys(patch).sort().map((k) => (patch as Record<string, unknown>)[k])];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => ({ ...state, ...patch }), [rest.join(), ...deps]);
}
