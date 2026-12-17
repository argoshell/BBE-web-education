// One running copy of the 1974 chemistry for a figure: stepped and edited in place, redrawn by a version count.

import { useReducer, useState } from 'react';
import { stepScl, type Scl } from '../../../sim/analysis/scl';

export function useScl(init: () => Scl) {
  const [s, setS] = useState(init);
  const [version, bump] = useReducer((x: number) => x + 1, 0);
  return {
    s, version,
    /** Run n steps, calling after(s) after each. */
    step: (n: number, after?: (s: Scl) => void) => { for (let k = 0; k < n; k++) { stepScl(s); after?.(s); } bump(); },
    /** Change the grid or its parameters from outside. */
    edit: (fn: (s: Scl) => void) => { fn(s); bump(); },
    reset: (next: Scl) => { setS(next); bump(); },
  };
}
