// The Beer & Williams (2015) agent running in scaled real time, for "Two lenses on one agent": a cue circle falls,
// then a probe; the agent should catch the probe only if it is smaller.

import { useCallback, useEffect, useRef, useState } from 'react';
import { InfoRun, type InfoNet } from '../../../sim/agents/infodyn/model';
import { reducedMotion, useVisible } from '../useLive';

export interface InfoPair { cue: number; probe: number }

export function useLiveInfo(net: InfoNet, pair: InfoPair, opts: { speed?: number; box?: React.RefObject<HTMLElement | null>; autoNext?: () => InfoPair; onEnd?: (caught: boolean, pair: InfoPair) => void } = {}) {
  const { speed = 25 } = opts;
  const fallback = useRef<HTMLElement>(null);
  const visible = useVisible(opts.box ?? fallback);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const make = useCallback((p: InfoPair) => ({ run: new InfoRun(net, p.cue, p.probe), pair: p, pause: 0, ended: false, outputs: [] as number[][] }), [net]);
  const [sim] = useState(() => ({ cur: make(pair) }));
  const restart = useCallback((p?: InfoPair) => { sim.cur = make(p ?? sim.cur.pair); setFrame((f) => f + 1); }, [sim, make]);
  const key = `${pair.cue},${pair.probe}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { restart(pair); }, [key, net]);

  const cb = useRef({ onEnd: opts.onEnd, autoNext: opts.autoNext });
  useEffect(() => { cb.current = { onEnd: opts.onEnd, autoNext: opts.autoNext }; });
  const advance = useCallback((T: number): boolean => {
    const s = sim.cur;
    if (s.run.done) {
      const ended = !s.ended;
      if (ended) { s.ended = true; cb.current.onEnd?.(s.run.caught, s.pair); }
      s.pause += T;
      const next = cb.current.autoNext;
      if (s.pause > 25 && next) { restart(next()); return true; }
      return ended;
    }
    const steps = Math.max(1, Math.round(T / 0.1));
    for (let k = 0; k < steps && !s.run.done; k++) {
      s.run.step();
      if (s.run.k % 4 === 0) s.outputs.push(Array.from(s.run.agent.o));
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
  return {
    playing, setPlaying, restart, pair: s.pair, stage: r.stage, done: r.done, caught: r.caught, t: r.t,
    x: r.agent.x, objLow: r.obj.cy - r.obj.size / 2, objR: r.obj.size / 2, sensors: Array.from(r.agent.s), outputs: s.outputs,
  };
}

export type LiveInfo = ReturnType<typeof useLiveInfo>;
