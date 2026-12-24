// Cells swimming live in a dish, for the figures of "Behavior from metabolism".

// The running simulation is one mutable object for the figure's lifetime; a frame counter re-renders after each change
/* oxlint-disable react/immutability */

import { useCallback, useState } from 'react';
import { Colony, DT, TRIAL, type Steering, type World } from '../../../sim/analysis/metabolism';
import { reducedMotion, useFrameLoop, useVisible } from '../useLive';

/** Time units per second: a whole trial in 25 seconds. */
const SPEED = 1000;

export function useColony(world: World, steering: Steering, box: React.RefObject<HTMLElement | null>, opts: { /** Run on past the end of a trial. */ endless?: boolean; onTick?: (co: Colony) => void } = {}) {
  const { endless = false, onTick } = opts;
  const visible = useVisible(box);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const [sim] = useState(() => ({ co: new Colony(world, 1, steering), seed: 1 }));
  // Kept as state, since the colony changes it in place
  const [spreads, setSpreads] = useState(world.spreads as World['spreads']);
  const [added, setAdded] = useState(false);
  const refresh = useCallback(() => { setSpreads(sim.co.now()); setAdded(sim.co.added); setFrame((f) => f + 1); }, [sim]);
  const over = !endless && sim.co.t >= TRIAL - DT / 2;

  const advance = useCallback((T: number) => {
    const was = sim.co.added;
    sim.co.run(endless ? T : Math.min(T, TRIAL - sim.co.t));
    onTick?.(sim.co);
    if (sim.co.added !== was) refresh(); else setFrame((f) => f + 1);
  }, [sim, endless, onTick, refresh]);
  useFrameLoop(playing && visible && !over, SPEED, DT, advance);

  /** Start again, with other cells, in this world or another. */
  const restart = useCallback((w: World, s: Steering) => {
    sim.seed++; sim.co = new Colony(w, sim.seed, s);
    onTick?.(sim.co);
    refresh();
  }, [sim, onTick, refresh]);
  const setWorld = useCallback((w: World) => { sim.co.setWorld(w); refresh(); }, [sim, refresh]);
  const addNow = useCallback(() => { sim.co.addNow(); refresh(); }, [sim, refresh]);
  return { co: sim.co, time: sim.co.t, spreads, added, playing, setPlaying, over, restart, setWorld, addNow };
}
export type LiveColony = ReturnType<typeof useColony>;
