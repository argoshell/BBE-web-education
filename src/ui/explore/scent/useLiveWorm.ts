// The klinotaxis worm (the ported WormAgent from Izquierdo's CE_orientation) running in scaled real time for the
// "Following a scent" explorable. The concentration at the head is computed here and fed to the sensors, so the
// same worm can live in the cone-shaped gradient or in a flat dish where the reader sets the concentration.

import { useCallback, useEffect, useRef, useState } from 'react';
import { placeWorm } from '../../../sim/agents/chemotaxis/explore';
import { HSP, StepSize, type WormAgent, type WormParams } from '../../../sim/agents/chemotaxis/body';
import { RandomState } from '../../../sim/core/random';
import { reducedMotion, useVisible } from '../useLive';

export interface WormHistory { t: number[]; x: number[]; y: number[]; c: number[]; on: number[]; off: number[]; turn: number[] }

interface LiveWormOptions {
  /** Simulated seconds per real second. */
  speed?: number;
  window?: number;
  box?: React.RefObject<HTMLElement | null>;
  start?: { x: number; y: number; orient: number };
  gradSteep?: number;
  /** Flat dish: the concentration at the head is this ref's value instead of the gradient. */
  flat?: React.RefObject<number>;
  /** Restart when the head comes this close to the peak (cm). */
  arrive?: number;
  /** Called whenever the worm starts again (by the reader or at the end of its lifetime). */
  onRestart?: () => void;
}

const LIFETIME = 900; // seconds of history the agent can hold before it is restarted

export function useLiveWorm(params: WormParams, opts: LiveWormOptions = {}) {
  const { speed = 20, window: win = 60, gradSteep = 0.5, start = { x: -4.5, y: 0, orient: Math.PI / 2 }, arrive = 0.15 } = opts;
  const fallbackBox = useRef<HTMLElement>(null);
  const visible = useVisible(opts.box ?? fallbackBox);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const make = (p: WormParams) => placeWorm(p, start.x, start.y, start.orient, LIFETIME + 20, gradSteep);
  const emptyHist = (): WormHistory => ({ t: [], x: [], y: [], c: [], on: [], off: [], turn: [] });
  const [sim] = useState(() => ({ agent: make(params), t: 0, hist: emptyHist(), path: [] as [number, number][], rs: new RandomState(1) }));
  const onRestart = useRef(opts.onRestart);
  useEffect(() => { onRestart.current = opts.onRestart; });
  const flat = opts.flat;

  const restart = useCallback((p: WormParams) => {
    // A new worm's sensor history is filled with 0, so a flat dish starts again from 0 (no unrequested step)
    if (flat) flat.current = 0;
    onRestart.current?.();
    sim.agent = make(p); sim.t = 0; sim.hist = emptyHist(); sim.path = []; sim.rs = new RandomState(1);
    setFrame((f) => f + 1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, gradSteep, start.x, start.y, start.orient]);
  const key = JSON.stringify(params);
  useEffect(() => { restart(params); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [key]);

  const advance = useCallback((T: number) => {
    const steps = Math.max(1, Math.round(T / StepSize));
    for (let k = 0; k < steps; k++) {
      const a: WormAgent = sim.agent;
      sim.t += StepSize;
      a.updateSensors();
      a.step(StepSize, sim.rs, sim.t, 'taxis');
      const c = flat ? (flat.current ?? 0) : -gradSteep * Math.hypot(a.px, a.py);
      a.pushConcentration(c);
      if (k % 10 === 0) {
        const h = sim.hist;
        h.t.push(sim.t); h.x.push(a.px); h.y.push(a.py); h.c.push(c); h.on.push(a.oASEL); h.off.push(a.oASER); h.turn.push(a.theta);
        let drop = 0; while (drop < h.t.length && h.t[drop] < sim.t - win) drop++;
        if (drop > 64) for (const arr of Object.values(h)) arr.splice(0, drop);
        if (sim.path.length === 0 || Math.hypot(a.px - sim.path[sim.path.length - 1][0], a.py - sim.path[sim.path.length - 1][1]) > 0.01) sim.path.push([a.px, a.py]);
      }
      if ((!flat && Math.hypot(a.px, a.py) < arrive) || sim.t > LIFETIME) { restart(params); return; }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, gradSteep, flat, key, win, arrive]);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      advance(Math.min(0.05, (now - last) / 1000) * speed); last = now;
      setFrame((f) => f + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, speed, advance]);

  const a = sim.agent;
  return {
    playing, setPlaying, time: sim.t, hist: sim.hist, window: win, path: sim.path,
    head: { x: a.px, y: a.py, orient: a.orient },
    /** Phase of the head-sweep oscillator, in [0, 2 pi). */
    phase: ((HSP * sim.t) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI),
    reset: useCallback(() => restart(params), [restart, params]),
  };
}

export type LiveWorm = ReturnType<typeof useLiveWorm>;
