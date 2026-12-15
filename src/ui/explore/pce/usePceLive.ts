// The perceptual crossing simulation running in real time, for "Perceptual crossing". Optionally the second agent is
// a "ghost" replaying a recording of an earlier live trial, with the first agent started elsewhere.

import { useCallback, useEffect, useRef, useState } from 'react';
import { PceWorld, RING, runPce, STEPS, type PceAgentParams, type Touch } from '../../../sim/agents/pce/body';
import { reducedMotion, useVisible } from '../useLive';

export interface PceTrial { pos: [number, number]; obj: [number, number] }

export function usePceLive(params: [PceAgentParams, PceAgentParams], trial: PceTrial, opts: { stepsPerSecond?: number; box?: React.RefObject<HTMLElement | null>; noShadow?: boolean; ghostShift?: number | null; onEnd?: () => void } = {}) {
  const { stepsPerSecond = 90, noShadow = false, ghostShift = null, onEnd } = opts;
  const fallback = useRef<HTMLElement>(null);
  const visible = useVisible(opts.box ?? fallback);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const make = useCallback(() => {
    let pos = trial.pos;
    let ghost: { index: number; positions: Float64Array } | undefined;
    if (ghostShift !== null) {
      // Record agent 2 in a live trial, then start agent 1 elsewhere and replay agent 2
      ghost = { index: 1, positions: runPce(params, trial.pos, trial.obj).p1 };
      pos = [((trial.pos[0] + ghostShift) % RING + RING) % RING, trial.pos[1]];
    }
    return { w: new PceWorld(params, pos, trial.obj, { noShadow, ghost }), hist: [] as [number, number, Touch, Touch][], ended: false };
  }, [params, trial, noShadow, ghostShift]);
  const [sim] = useState(() => ({ cur: make() }));
  const restart = useCallback(() => { sim.cur = make(); setFrame((f) => f + 1); }, [sim, make]);
  const key = JSON.stringify([trial, noShadow, ghostShift]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { restart(); }, [key, params]);

  // The callback lives in a ref: an inline one changes every render and must not restart the animation loop
  const endRef = useRef(onEnd);
  useEffect(() => { endRef.current = onEnd; });
  /** Returns whether anything changed. */
  const advance = useCallback((n: number): boolean => {
    const s = sim.cur;
    let changed = false;
    for (let k = 0; k < n; k++) {
      if (s.w.step_ >= STEPS) { if (!s.ended) { s.ended = true; endRef.current?.(); } return changed; }
      const [a, b] = s.w.step();
      s.hist.push([a, b, s.w.touch[0], s.w.touch[1]]);
      changed = true;
    }
    return changed;
  }, [sim]);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000) * stepsPerSecond; last = now;
      const n = Math.floor(acc); acc -= n;
      if (n && advance(n)) setFrame((f) => f + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, stepsPerSecond, advance]);

  const w = sim.cur.w;
  return {
    playing, setPlaying, restart, step: w.step_,
    pos: [...w.pos] as [number, number], objects: [...w.objects] as [number, number], shadows: [w.shadow(0), w.shadow(1)] as [number, number],
    noShadow, ghost: ghostShift !== null, touch: [...w.touch] as [Touch, Touch], hist: sim.cur.hist,
  };
}

export type LivePce = ReturnType<typeof usePceLive>;
