// A CTRNN running in (scaled) real time for explorable widgets. It uses the ported CTRNN class with
// Euler steps, keeps the last `window` time units of states, outputs and inputs, pauses while the
// widget is off screen, and starts paused for readers who prefer reduced motion.

import { useCallback, useEffect, useRef, useState } from 'react';
import { CTRNN, type CTRNNParams } from '../../sim/core/ctrnn';

export interface LiveHistory {
  t: number[];
  y: number[][];
  o: number[][];
  I: number[][];
}

export interface LiveOptions {
  /** Simulated time units per real second. */
  speed?: number;
  /** Euler step. */
  dt?: number;
  /** Time units of history kept for traces. */
  window?: number;
  /** Initial neuron states. */
  y0?: number[];
  /** The widget's container: the simulation pauses while it is off screen. */
  box?: React.RefObject<HTMLElement | null>;
}

interface Pulse { i: number; amount: number; start: number; until: number; smooth: boolean }

/** True when the reader asked for reduced motion: live figures then start paused. */
export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** True while the element is (at least partly) on screen. */
export function useVisible(ref: React.RefObject<HTMLElement | null>): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '100px' });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return visible;
}

/**
 * Calls `advance` with a whole number of `step`s of simulated time each frame, `speed` time units per real second, while
 * `running`. What doesn't fill a step is carried over, so the pace is the same at any refresh rate. A frame counts for at
 * most 50 ms, so a page that was asleep doesn't try to catch up.
 */
export function useFrameLoop(running: boolean, speed: number, step: number, advance: (T: number) => void): void {
  const fn = useRef(advance);
  useEffect(() => { fn.current = advance; });
  useEffect(() => {
    if (!running) return;
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000) * speed; last = now;
      const n = Math.floor(acc / step + 1e-9);
      if (n > 0) { acc -= n * step; fn.current(n * step); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, speed, step]);
}

export function useLiveCircuit(params: CTRNNParams, opts: LiveOptions = {}) {
  const { speed = 4, dt = 0.01, window: win = 20 } = opts;
  const fallbackBox = useRef<HTMLElement>(null);
  const visible = useVisible(opts.box ?? fallbackBox);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const n = params.size;

  const make = () => {
    const net = CTRNN.fromParams(params);
    for (let i = 0; i < n; i++) net.setNeuronState(i, opts.y0?.[i] ?? 0);
    return net;
  };
  const emptyHist = (): LiveHistory => ({ t: [], y: Array.from({ length: n }, () => []), o: Array.from({ length: n }, () => []), I: Array.from({ length: n }, () => []) });
  // The running simulation: one mutable object for the widget's lifetime; a frame counter re-renders after each change
  // base: the constant input now; target/rate: where a gliding input is heading and how fast (per time unit)
  const [sim] = useState<{ net: CTRNN; t: number; hist: LiveHistory; base: Float64Array; target: Float64Array; rate: Float64Array; pulses: Pulse[] }>(
    () => ({ net: make(), t: 0, hist: emptyHist(), base: new Float64Array(n), target: new Float64Array(n), rate: new Float64Array(n).fill(Infinity), pulses: [] }));

  // New parameters take effect immediately; the state carries on
  useEffect(() => {
    const s = sim;
    if (s.net.size !== params.size) {
      s.net = make(); s.hist = emptyHist(); s.pulses = [];
      s.base = new Float64Array(params.size); s.target = new Float64Array(params.size); s.rate = new Float64Array(params.size).fill(Infinity);
    }
    else {
      const y = Array.from(s.net.states);
      s.net.setParams(params);
      y.forEach((v, i) => s.net.setNeuronState(i, v));
    }
    setFrame((f) => f + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const record = useCallback(() => {
    const s = sim, h = s.hist;
    h.t.push(s.t);
    for (let i = 0; i < s.net.size; i++) { h.y[i].push(s.net.states[i]); h.o[i].push(s.net.outputs[i]); h.I[i].push(s.net.externalInputs[i]); }
    // Drop samples older than the window
    let drop = 0;
    while (drop < h.t.length && h.t[drop] < s.t - win) drop++;
    if (drop > 64) { h.t.splice(0, drop); for (const a of [h.y, h.o, h.I]) for (const r of a) r.splice(0, drop); }
  }, [win, sim]);

  const advance = useCallback((T: number) => {
    const s = sim, net = s.net;
    const steps = Math.max(1, Math.round(T / dt));
    for (let k = 0; k < steps; k++) {
      for (let i = 0; i < net.size; i++) {
        // Glide the constant input toward its target at a limited rate
        const gap = s.target[i] - s.base[i], maxStep = s.rate[i] * dt;
        s.base[i] = Math.abs(gap) <= maxStep ? s.target[i] : s.base[i] + Math.sign(gap) * maxStep;
        let I = s.base[i];
        for (const p of s.pulses) {
          if (p.i !== i || s.t < p.start || s.t >= p.until) continue;
          // Smooth pulses rise and fall as sin^2 over their duration
          I += p.smooth ? p.amount * Math.sin((Math.PI * (s.t - p.start)) / (p.until - p.start)) ** 2 : p.amount;
        }
        net.externalInputs[i] = I;
      }
      net.eulerStep(dt);
      s.t += dt;
      if (k % 5 === 4 || k === steps - 1) record();
    }
    s.pulses = s.pulses.filter((p) => s.t < p.until);
  }, [dt, record, sim]);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const real = Math.min(0.05, (now - last) / 1000);
      last = now;
      advance(real * speed);
      setFrame((f) => f + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, speed, advance]);

  const s = sim;
  return {
    playing, setPlaying, visible,
    time: s.t, hist: s.hist, window: win,
    /** Current states, outputs and external inputs (copies). */
    y: Array.from(s.net.states), o: Array.from(s.net.outputs), I: Array.from(s.net.externalInputs),
    /** Constant external input to neuron i. */
    setInput: useCallback((i: number, v: number) => { sim.base[i] = v; sim.target[i] = v; sim.rate[i] = Infinity; }, [sim]),
    /** Move neuron i's constant input toward v at `rate` per time unit. */
    glideInput: useCallback((i: number, v: number, rate: number) => { sim.target[i] = v; sim.rate[i] = rate; }, [sim]),
    /** Add `amount` to neuron i's input for `duration` time units. */
    pulse: useCallback((i: number, amount: number, duration: number, smooth = false) => { const s = sim; s.pulses.push({ i, amount, start: s.t, until: s.t + duration, smooth }); }, [sim]),
    setState: useCallback((i: number, y: number) => { sim.net.setNeuronState(i, y); setFrame((f) => f + 1); }, [sim]),
    setOutput: useCallback((i: number, o: number) => { sim.net.setNeuronOutput(i, Math.min(1 - 1e-6, Math.max(1e-6, o))); setFrame((f) => f + 1); }, [sim]),
    /** Forget the drawn history (e.g. after the reader moves the state). */
    clearHistory: useCallback(() => { sim.hist = emptyHist(); setFrame((f) => f + 1); // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
    /** Step forward while paused. */
    step: useCallback((T: number) => { advance(T); setFrame((f) => f + 1); }, [advance]),
    reset: useCallback(() => {
      const s = sim;
      for (let i = 0; i < s.net.size; i++) s.net.setNeuronState(i, opts.y0?.[i] ?? 0);
      s.t = 0; s.hist = emptyHist(); s.pulses = [];
      setFrame((f) => f + 1);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  };
}

export type Live = ReturnType<typeof useLiveCircuit>;
