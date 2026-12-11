// Any small dynamic system running in (scaled) real time for the Ashby pages: a state that follows a flow, the recent
// line of behaviour, and ways to set the state (Ashby's primary operation) or disturb it. Pauses off screen and starts
// paused for readers who prefer reduced motion.

import { useCallback, useEffect, useRef, useState } from 'react';
import { rk4Step, rk4Work, type Flow } from '../../../sim/analysis/ashby';
import { reducedMotion, useVisible } from '../useLive';

export interface FlowHistory { t: number[]; s: number[][] }

export interface LiveFlowOptions {
  /** Simulated seconds per real second. */
  speed?: number;
  dt?: number;
  /** Seconds of history kept. */
  window?: number;
  /** The figure's container: the simulation pauses while it is off screen. */
  box: React.RefObject<HTMLElement | null>;
  /** Stop stepping once this holds (for example when a limit is passed). */
  halt?: (s: Float64Array) => boolean;
  /** Start running without waiting for the reader (still paused for reduced motion). */
  autoplay?: boolean;
}

interface Sim { s: Float64Array; t: number; hist: FlowHistory; work: Float64Array[]; halted: boolean; acc: number }
/** What a figure draws from: the state, the time, the recent line of behaviour and whether the run has halted. */
interface Shown { s: number[]; time: number; hist: FlowHistory; halted: boolean }

const startHist = (s: ArrayLike<number>): FlowHistory => ({ t: [0], s: Array.from(s, (v) => [v]) });

export function useLiveFlow(flow: Flow, s0: number[], opts: LiveFlowOptions) {
  const { speed = 1, dt = 0.004, window: win = 12, halt, autoplay = true } = opts;
  const visible = useVisible(opts.box);
  const [playing, setPlaying] = useState(() => autoplay && !reducedMotion());
  const [shown, setShown] = useState<Shown>(() => ({ s: [...s0], time: 0, hist: startHist(s0), halted: false }));
  // The running simulation: one mutable object for the figure's lifetime, touched only in effects and handlers
  const sim = useRef<Sim | null>(null);
  if (sim.current === null) sim.current = { s: Float64Array.from(s0), t: 0, hist: startHist(s0), work: rk4Work(s0.length), halted: false, acc: 0 };
  const latest = useRef({ flow, halt, speed });
  useEffect(() => { latest.current = { flow, halt, speed }; });

  const publish = useCallback(() => {
    const m = sim.current!;
    setShown({ s: Array.from(m.s), time: m.t, hist: m.hist, halted: m.halted });
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    const m = sim.current!;
    const record = () => {
      const h = m.hist;
      h.t.push(m.t);
      for (let i = 0; i < m.s.length; i++) h.s[i].push(m.s[i]);
      let drop = 0;
      while (drop < h.t.length && h.t[drop] < m.t - win) drop++;
      if (drop > 64) { h.t.splice(0, drop); for (const r of h.s) r.splice(0, drop); }
    };
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const real = Math.min(0.05, (now - last) / 1000), L = latest.current;
      last = now;
      m.acc += real * L.speed;
      let k = 0;
      for (; m.acc >= dt && !m.halted; m.acc -= dt, k++) {
        rk4Step(L.flow, m.s, dt, m.work);
        m.t += dt;
        if (L.halt?.(m.s)) m.halted = true;
        if (k % 3 === 2) record();
      }
      if (k % 3) record();
      if (m.halted) m.acc = 0;
      if (k) publish();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, dt, win, publish]);

  /** Put the system in a state and let it go: a new line of behaviour starts here. */
  const set = useCallback((s: number[], keepHistory = false) => {
    const m = sim.current!;
    m.s.set(s); m.halted = false; m.acc = 0;
    if (!keepHistory) { m.t = 0; m.hist = startHist(s); }
    publish();
  }, [publish]);
  /** Add to one variable, as a push from outside would. */
  const kick = useCallback((i: number, amount: number) => { const m = sim.current!; m.s[i] += amount; m.halted = false; publish(); }, [publish]);

  return { s: shown.s, time: shown.time, hist: shown.hist, halted: shown.halted, playing, setPlaying, set, kick, window: win };
}

export type LiveFlow = ReturnType<typeof useLiveFlow>;
