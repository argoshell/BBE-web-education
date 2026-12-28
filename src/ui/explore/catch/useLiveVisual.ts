// The visual categorizer (ported VisualAgent) running in scaled real time for the "Active categorical perception" explorable.
// The object can fall (a normal trial) or be held still where the reader puts it.

import { useCallback, useEffect, useRef, useState } from 'react';
import { BodySize, VisualAgent, VisualObject, type ObjectShape } from '../../../sim/agents/visual/body';
import { FALL_SPEED, settledVelocity, START_Y } from '../../../sim/agents/visual/explore';
import { CTRNN, type CTRNNParams } from '../../../sim/core/ctrnn';
import { RandomState } from '../../../sim/core/random';
import { reducedMotion, useFrameLoop, useVisible } from '../useLive';

/** Stands in for the object once it is hidden: too far away for any ray. */
const NOTHING = new VisualObject('line', 1e6, START_Y, 0, 30);

export interface VisualTrial { shape: ObjectShape; offset: number; size?: number; frozenY?: number }

export function useLiveVisual(circuit: CTRNNParams, trial: VisualTrial, opts: { speed?: number; box?: React.RefObject<HTMLElement | null>; onEnd?: (caught: boolean, trial: VisualTrial) => void; autoNext?: () => VisualTrial } = {}) {
  const { speed = 20 } = opts;
  const fallback = useRef<HTMLElement>(null);
  const visible = useVisible(opts.box ?? fallback);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const make = (tr: VisualTrial) => {
    const a = new VisualAgent(CTRNN.fromParams(circuit));
    a.reset(new RandomState(1), 0, 0, false);
    const o = new VisualObject(tr.shape, tr.offset, tr.frozenY ?? START_Y, tr.frozenY !== undefined ? 0 : -FALL_SPEED, tr.size ?? 30);
    return { a, o, t: 0, path: [] as [number, number][], done: false, caught: false, trial: tr, pause: 0, hidden: false };
  };
  const [sim] = useState(() => ({ cur: make(trial) }));
  const key = JSON.stringify([circuit, trial]);
  const restart = useCallback((tr: VisualTrial) => { sim.cur = make(tr); setFrame((f) => f + 1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [sim, circuit]);
  useEffect(() => { restart(trial); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [key]);

  const { onEnd, autoNext } = opts;
  // Callbacks live in a ref: inline ones change every render and must not restart the animation loop
  const cb = useRef({ onEnd, autoNext });
  useEffect(() => { cb.current = { onEnd, autoNext }; });
  /** Returns whether anything changed (a finished trial with nothing queued needs no redraw). */
  const advance = useCallback((T: number): boolean => {
    const s = sim.cur;
    if (s.done) { const next = cb.current.autoNext; s.pause += T; if (s.pause > 25 && next) restart(next()); return false; }
    const frozen = s.trial.frozenY !== undefined;
    const steps = Math.max(1, Math.round(T / 0.1));
    for (let k = 0; k < steps; k++) {
      s.a.step(0.1, s.hidden ? NOTHING : s.o); s.o.step(0.1); s.t += 0.1;
      if (k % 2 === 0) { if (frozen) s.path.length = 0; s.path.push([s.a.cx, s.o.cy]); }
      if (s.o.cy <= BodySize / 2) { s.done = true; s.caught = Math.abs(s.a.cx - s.o.cx) < BodySize / 2; cb.current.onEnd?.(s.caught, s.trial); break; }
      // A held object never lands, so only a falling trial can time out
      if (s.t > 400 && !frozen) { s.done = true; break; }
    }
    return true;
  }, [sim, restart]);

  useFrameLoop(playing && visible, speed, 0.1, (T) => { if (advance(T)) setFrame((f) => f + 1); });

  const s = sim.cur;
  return {
    playing, setPlaying, time: s.t, done: s.done, caught: s.caught, trial: s.trial, hidden: s.hidden,
    agentX: s.a.cx, object: { shape: s.o.shape, x: s.o.cx, y: s.o.cy, size: s.o.size }, path: s.path,
    /** Move a held object (frozen trials). */
    moveObject: useCallback((x: number, y: number) => { sim.cur.o.cx = x; sim.cur.o.cy = y; setFrame((f) => f + 1); }, [sim]),
    /** Take the object out of the agent's view for the rest of the trial; returns which way the agent will now drift. */
    hide: useCallback(() => {
      const q = sim.cur;
      q.hidden = true; setFrame((f) => f + 1);
      return { drift: settledVelocity(circuit, q.a.nervousSystem.states, null), x: q.o.cx - q.a.cx, y: q.o.cy, t: q.t };
    }, [sim, circuit]),
    /** Change the object's shape mid-trial (Beer's switch experiment). */
    switchShape: useCallback(() => { const o = sim.cur.o; o.shape = o.shape === 'circle' ? 'line' : 'circle'; setFrame((f) => f + 1); }, [sim]),
    restart: useCallback((tr?: VisualTrial) => restart(tr ?? sim.cur.trial), [restart, sim]),
  };
}

export type LiveVisual = ReturnType<typeof useLiveVisual>;
