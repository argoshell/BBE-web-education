// The relational categorization agent running in scaled real time, for "Relational categorization": a first circle falls
// while the agent is held still, then a second; the agent should catch the second only if it is smaller.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RelcatNet } from '../../../sim/agents/relcat/body';
import { RelRun, type RelTrialOptions } from '../../../sim/agents/relcat/explore';
import { reducedMotion, useVisible } from '../useLive';

export interface RelPair { first: number; second: number }

export function useLiveRelcat(net: RelcatNet, pair: RelPair, opts: { setStates?: RelTrialOptions['setStates']; speed?: number; box?: React.RefObject<HTMLElement | null>; onEnd?: (caught: boolean, pair: RelPair) => void; autoNext?: () => RelPair } = {}) {
  const { speed = 25, setStates, onEnd, autoNext } = opts;
  const fallback = useRef<HTMLElement>(null);
  const visible = useVisible(opts.box ?? fallback);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const make = useCallback((pr: RelPair) => ({ run: new RelRun(net, pr.first, pr.second, { setStates }), pair: pr, trace: [] as number[][], pause: 0, ended: false }), [net, setStates]);
  const [sim] = useState(() => ({ cur: make(pair) }));
  const restart = useCallback((pr?: RelPair) => { sim.cur = make(pr ?? sim.cur.pair); setFrame((f) => f + 1); }, [sim, make]);
  const key = JSON.stringify([pair, setStates]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { restart(pair); }, [key, net]);

  // Callbacks live in a ref: inline ones change every render and must not restart the animation loop
  const cb = useRef({ onEnd, autoNext });
  useEffect(() => { cb.current = { onEnd, autoNext }; });
  /** Returns whether anything changed (a finished trial with nothing queued needs no redraw). */
  const advance = useCallback((T: number): boolean => {
    const s = sim.cur;
    if (s.run.done) {
      const ended = !s.ended;
      if (ended) { s.ended = true; cb.current.onEnd?.(s.run.caught, s.pair); }
      const next = cb.current.autoNext;
      s.pause += T;
      if (s.pause > 25 && next) { restart(next()); return true; }
      return ended;
    }
    const steps = Math.max(1, Math.round(T / 0.1));
    for (let k = 0; k < steps && !s.run.done; k++) { s.run.step(); if (k % 3 === 0) s.trace.push(Array.from(s.run.agent.ns.outputs)); }
    return true;
  }, [sim, restart]);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => { const changed = advance(Math.min(0.05, (now - last) / 1000) * speed); last = now; if (changed) setFrame((f) => f + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, speed, advance]);

  const s = sim.cur, r = s.run, a = r.agent;
  return {
    playing, setPlaying, restart, pair: s.pair, phase: r.phase, done: r.done, caught: r.caught,
    agentX: a.x, agentY: a.y, agentR: a.radius, ballX: r.ball.cx, ballY: r.ball.cy, ballR: r.ball.size,
    trace: s.trace,
  };
}

export type LiveRelcat = ReturnType<typeof useLiveRelcat>;
