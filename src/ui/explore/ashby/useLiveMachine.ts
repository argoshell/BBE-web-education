// A machine that steps itself (the Homeostat, a system that changes its own field) running in scaled real time for
// the Ashby pages. Like useLiveFlow, but the thing stepped is an object with its own rules for what happens at a
// step, so that step-mechanisms can change inside it. Pauses off screen; starts paused for reduced motion.

import { useCallback, useEffect, useRef, useState } from 'react';
import { reducedMotion, useVisible } from '../useLive';
import type { FlowHistory } from './useLiveFlow';

export interface Machine { t: number; step(dt: number): void }

export interface LiveMachineOptions<M extends Machine, V> {
  /** Builds the machine. Called twice at the start (once for the first picture), so it must give the same machine each time. */
  make: () => M;
  /** What the figure draws from: plain values copied out of the machine. */
  view: (m: M) => V;
  /** The variables recorded against time. */
  channels: (m: M) => number[];
  /** The figure's container: the simulation pauses while it is off screen. */
  box: React.RefObject<HTMLElement | null>;
  /** Simulated seconds per real second, or a pace read from the machine at every frame. */
  speed?: number | ((m: M) => number);
  dt?: number;
  /** Seconds of history kept. */
  window?: number;
}

interface Sim<M> { m: M; hist: FlowHistory; acc: number }
interface Shown<V> { view: V; time: number; hist: FlowHistory }

const startHist = (t: number, v: number[]): FlowHistory => ({ t: [t], s: v.map((x) => [x]) });

export function useLiveMachine<M extends Machine, V>(opts: LiveMachineOptions<M, V>) {
  const { speed = 1, dt = 0.01, window: win = 40 } = opts;
  const visible = useVisible(opts.box);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [shown, setShown] = useState<Shown<V>>(() => { const m = opts.make(); return { view: opts.view(m), time: m.t, hist: startHist(m.t, opts.channels(m)) }; });
  // The running machine: one mutable object, touched only in effects and handlers
  const sim = useRef<Sim<M> | null>(null);
  if (sim.current === null) { const m = opts.make(); sim.current = { m, hist: startHist(m.t, opts.channels(m)), acc: 0 }; }
  const latest = useRef({ view: opts.view, channels: opts.channels, speed });
  useEffect(() => { latest.current = { view: opts.view, channels: opts.channels, speed }; });

  const publish = useCallback(() => {
    const s = sim.current!;
    setShown({ view: latest.current.view(s.m), time: s.m.t, hist: s.hist });
  }, []);
  const record = useCallback(() => {
    const s = sim.current!, h = s.hist, v = latest.current.channels(s.m);
    h.t.push(s.m.t);
    for (let i = 0; i < v.length; i++) h.s[i].push(v[i]);
    let drop = 0;
    while (drop < h.t.length && h.t[drop] < s.m.t - win) drop++;
    if (drop > 64) { h.t.splice(0, drop); for (const r of h.s) r.splice(0, drop); }
  }, [win]);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const s = sim.current!, real = Math.min(0.05, (now - last) / 1000);
      last = now;
      const sp = latest.current.speed;
      s.acc += real * (typeof sp === 'function' ? sp(s.m) : sp);
      let k = 0;
      // At most ~12 ms of stepping a frame: on a slow device a high speed runs slower rather than freezing the page
      for (; s.acc >= dt; s.acc -= dt, k++) {
        s.m.step(dt); if (k % 3 === 2) record();
        if ((k & 15) === 15 && performance.now() - now > 12) { s.acc = 0; k++; break; }
      }
      if (k % 3) record();
      if (k) publish();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, dt, record, publish]);

  /** Do something to the machine from outside, as the operator would. */
  const act = useCallback((fn: (m: M) => void) => { fn(sim.current!.m); record(); publish(); }, [record, publish]);
  /** Replace the machine by another and start its record afresh. */
  const reset = useCallback((m: M) => { sim.current = { m, hist: startHist(m.t, latest.current.channels(m)), acc: 0 }; publish(); }, [publish]);

  return { view: shown.view, time: shown.time, hist: shown.hist, playing, setPlaying, act, reset, window: win };
}
