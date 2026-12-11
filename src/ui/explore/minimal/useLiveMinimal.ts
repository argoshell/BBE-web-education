// The minimally cognitive agents (orientation, short-term memory, selective attention) running in scaled real time.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Fall } from '../../../sim/agents/minimal/body';
import { MinimalRun, type PageAgent } from '../../../sim/agents/minimal/explore';
import { reducedMotion, useVisible } from '../useLive';

export function useLiveMinimal(agent: PageAgent, falls: Fall[], opts: { speed?: number; box?: React.RefObject<HTMLElement | null>; onEnd?: (dx: number[], falls: Fall[]) => void; autoNext?: () => Fall[] } = {}) {
  const { speed = 20, onEnd, autoNext } = opts;
  const fallback = useRef<HTMLElement>(null);
  const visible = useVisible(opts.box ?? fallback);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const make = useCallback((f: Fall[]) => ({ run: new MinimalRun(agent.ctl.circuit, agent.eye, agent.velGain, f, agent.opts), falls: f, pause: 0, ended: false }), [agent]);
  const [sim] = useState(() => ({ cur: make(falls) }));
  const restart = useCallback((f?: Fall[]) => { sim.cur = make(f ?? sim.cur.falls); setFrame((x) => x + 1); }, [sim, make]);
  const key = JSON.stringify(falls);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { restart(falls); }, [key, agent]);

  // Callbacks live in a ref: inline ones change every render and must not restart the animation loop
  const cb = useRef({ onEnd, autoNext });
  useEffect(() => { cb.current = { onEnd, autoNext }; });
  /** Returns whether anything changed (a finished trial with nothing queued needs no redraw). */
  const advance = useCallback((T: number): boolean => {
    const s = sim.cur;
    if (s.run.done) {
      const ended = !s.ended;
      if (ended) { s.ended = true; cb.current.onEnd?.(s.run.dx, s.falls); }
      const next = cb.current.autoNext;
      s.pause += T;
      if (s.pause > 25 && next) { restart(next()); return true; }
      return ended;
    }
    const steps = Math.max(1, Math.round(T / 0.1));
    for (let k = 0; k < steps && !s.run.done; k++) s.run.step();
    return true;
  }, [sim, restart]);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => { const changed = advance(Math.min(0.05, (now - last) / 1000) * speed); last = now; if (changed) setFrame((x) => x + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, speed, advance]);

  const s = sim.cur, r = s.run, a = r.agent;
  const objs = r.objects.map((o, k) => ({ x: o.cx, y: o.cy, r: o.size / 2, active: r.active[k], seen: r.sees(k) }));
  return {
    playing, setPlaying, restart, falls: s.falls, done: r.done, t: r.t, dx: r.dx, blind: a.blind,
    agentX: a.cx, objects: objs, eye: agent.eye,
    rays: a.rayLengths(r.objects.filter((_, k) => r.active[k])),
  };
}

export type LiveMinimal = ReturnType<typeof useLiveMinimal>;
