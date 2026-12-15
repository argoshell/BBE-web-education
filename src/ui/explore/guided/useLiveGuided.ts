// The visually guided agent (Izquierdo, Beer & Setzler) running in scaled real time, for "Perceiving affordances".
// A trial is a falling circle (size task) or a falling wall with a gap (aperture task).

import { useCallback, useEffect, useRef, useState } from 'react';
import type { GuidedController, GuidedTask } from '../../../sim/agents/visual/guided';
import { APPROACH_DISTANCE, GuidedRun, rayView, type TrialOptions } from '../../../sim/agents/visual/guidedExplore';
import { reducedMotion, useVisible } from '../useLive';

export interface GuidedTrialSpec { task: GuidedTask; pos: number; size: number }

export function useLiveGuided(ctl: GuidedController, trial: GuidedTrialSpec, opts: TrialOptions & {
  speed?: number; box?: React.RefObject<HTMLElement | null>;
  onEnd?: (approached: boolean, trial: GuidedTrialSpec) => void; autoNext?: () => GuidedTrialSpec;
} = {}) {
  const { speed = 20, hold = 0, bodySize, onEnd, autoNext } = opts;
  const fallback = useRef<HTMLElement>(null);
  const visible = useVisible(opts.box ?? fallback);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const make = useCallback((tr: GuidedTrialSpec) => ({ run: new GuidedRun(ctl, tr.task, tr.pos, tr.size, { hold, bodySize }), trial: tr, path: [] as [number, number][], pause: 0, ended: false }), [ctl, hold, bodySize]);
  const [sim] = useState(() => ({ cur: make(trial) }));
  const restart = useCallback((tr?: GuidedTrialSpec) => { sim.cur = make(tr ?? sim.cur.trial); setFrame((f) => f + 1); }, [sim, make]);
  const key = JSON.stringify([trial, hold, bodySize]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { restart(trial); }, [key, ctl]);

  // Callbacks live in a ref: inline ones change every render and must not restart the animation loop
  const cb = useRef({ onEnd, autoNext });
  useEffect(() => { cb.current = { onEnd, autoNext }; });
  /** Returns whether anything changed (a finished trial with nothing queued needs no redraw). */
  const advance = useCallback((T: number): boolean => {
    const s = sim.cur;
    if (s.run.done) {
      const ended = !s.ended;
      if (ended) { s.ended = true; cb.current.onEnd?.(Math.abs(s.run.offset) < APPROACH_DISTANCE, s.trial); }
      const next = cb.current.autoNext;
      s.pause += T;
      if (s.pause > 25 && next) { restart(next()); return true; }
      return ended;
    }
    const steps = Math.max(1, Math.round(T / 0.1));
    for (let k = 0; k < steps && !s.run.done; k++) {
      s.run.step(0.1);
      if (k % 2 === 0) s.path.push([s.run.agent.cx, s.run.height]);
    }
    return true;
  }, [sim, restart]);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => { const changed = advance(Math.min(0.05, (now - last) / 1000) * speed); last = now; if (changed) setFrame((f) => f + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, speed, advance]);

  const s = sim.cur, r = s.run;
  const view = rayView(r.agent, r.objects);
  return {
    playing, setPlaying, restart, trial: s.trial, done: r.done,
    agentX: r.agent.cx, height: r.height, path: s.path, rays: view,
    approached: r.done && Math.abs(r.offset) < APPROACH_DISTANCE,
  };
}

export type LiveGuided = ReturnType<typeof useLiveGuided>;
