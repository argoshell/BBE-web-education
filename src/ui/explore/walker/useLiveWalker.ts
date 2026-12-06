// The one-legged walker running in (scaled) real time for the walking explorable. It uses the ported
// LeggedAgent (Beer's LeggedAgent.cpp) with dt = 0.1, as the lab and the evolutionary runs do. A walker can also
// be driven by hand: the reader sets the foot and pushes the leg.

import { useCallback, useEffect, useRef, useState } from 'react';
import { RandomState } from '../../../sim/core/random';
import { makeAgent, type WalkerParams } from '../../../sim/agents/legged/walker';
import { defaultBody, type LeggedAgent } from '../../../sim/agents/legged/body';
import { CTRNN } from '../../../sim/core/ctrnn';
import { useVisible } from '../useLive';
import { modulationAt, NM_DURATION, type Modulation } from '../../../sim/agents/legged/neuromod';

export interface WalkerHistory {
  t: number[];
  cx: number[];
  angle: number[];
  foot: number[];
  /** Neuron outputs and external inputs, one array per neuron. */
  o: number[][];
  I: number[][];
  /** Where the foot was planted (x positions). */
  plants: number[];
}

export interface ManualControls { footDown: boolean; legBack: number; legForward: number }

export interface LiveWalkerOptions {
  /** Simulated time units per real second. */
  speed?: number;
  /** Time units of history kept. */
  window?: number;
  box?: React.RefObject<HTMLElement | null>;
  /** When set, the leg is driven by hand instead of by the walker's nervous system. */
  manual?: React.RefObject<ManualControls>;
  /** Neuromodulation (Yoder & Izquierdo 2018): M(t) multiplies every weight and the sensor input; a sine repeats every NM_DURATION time units. */
  modulation?: Modulation;
}

const DT = 0.1;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function freshAgent(p: WalkerParams | null): LeggedAgent {
  const a = p ? makeAgent(p) : makeAgent({ controller: 'perfect', circuit: { size: 0, taus: [], biases: [], gains: [], weights: [] }, sensorWeights: [], body: defaultBody });
  if (!p) a.nervousSystem = new CTRNN(0);
  a.reset(0, 0, false, new RandomState(1));
  return a;
}

export function useLiveWalker(params: WalkerParams | null, opts: LiveWalkerOptions = {}) {
  const { speed = 25, window: win = 60 } = opts;
  const fallbackBox = useRef<HTMLElement>(null);
  const visible = useVisible(opts.box ?? fallbackBox);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const n = params?.circuit.size ?? 0;
  const emptyHist = (): WalkerHistory => ({ t: [], cx: [], angle: [], foot: [], o: Array.from({ length: n }, () => []), I: Array.from({ length: n }, () => []), plants: [] });
  const [sim] = useState(() => { const agent = freshAgent(params); return { agent, t: 0, hist: emptyHist(), w0: Float64Array.from(agent.nervousSystem.weights), m: 1 }; });

  const record = useCallback(() => {
    const a = sim.agent, h = sim.hist, ns = a.nervousSystem;
    const prevFoot = h.foot.length ? h.foot[h.foot.length - 1] : 0;
    h.t.push(sim.t); h.cx.push(a.cx); h.angle.push(a.leg.angle); h.foot.push(a.leg.footState);
    if (a.leg.footState === 1 && prevFoot !== 1) h.plants.push(a.leg.footX);
    for (let i = 0; i < ns.size && i < h.o.length; i++) { h.o[i].push(ns.outputs[i]); h.I[i].push(ns.externalInputs[i]); }
    let drop = 0;
    while (drop < h.t.length && h.t[drop] < sim.t - win) drop++;
    if (drop > 64) { for (const arr of [h.t, h.cx, h.angle, h.foot]) arr.splice(0, drop); for (const r of [...h.o, ...h.I]) r.splice(0, drop); }
    if (h.plants.length > 200) h.plants.splice(0, h.plants.length - 200);
  }, [sim, win]);

  const restart = useCallback((p: WalkerParams | null) => {
    sim.agent = freshAgent(p); sim.t = 0; sim.w0 = Float64Array.from(sim.agent.nervousSystem.weights); sim.m = 1;
    const m = p?.circuit.size ?? 0;
    sim.hist = { t: [], cx: [], angle: [], foot: [], o: Array.from({ length: m }, () => []), I: Array.from({ length: m }, () => []), plants: [] };
    record();
    setFrame((f) => f + 1);
  }, [sim, record]);

  // A new walker (or body) starts over from the standard starting position
  const key = JSON.stringify(params);
  useEffect(() => { restart(params); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [key]);

  const manual = opts.manual, mod = opts.modulation;
  const advance = useCallback((T: number) => {
    const steps = Math.max(1, Math.round(T / DT));
    for (let k = 0; k < steps; k++) {
      if (manual?.current) sim.agent.stepManual(manual.current.footDown, manual.current.legBack, manual.current.legForward, DT);
      else if (params) {
        if (mod) {
          const m = modulationAt(mod, sim.t % NM_DURATION), ns = sim.agent.nervousSystem;
          for (let i = 0; i < sim.w0.length; i++) ns.weights[i] = sim.w0[i] * m;
          sim.agent.sensorScale = params.sensorCut ? 0 : m;
          sim.m = m;
        }
        sim.agent.step(params.controller, DT);
      }
      sim.t += DT;
      record();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, record, key, manual, JSON.stringify(mod)]);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000) * speed; last = now;
      if (acc >= DT) { const T = Math.floor(acc / DT) * DT; acc -= T; advance(T); setFrame((f) => f + 1); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, speed, advance]);

  const a = sim.agent;
  return {
    playing, setPlaying, time: sim.t, hist: sim.hist, window: win, modulation: sim.m,
    snapshot: {
      cx: a.cx, vx: a.vx, angle: a.leg.angle, down: a.leg.footState === 1, jx: a.leg.jointX, jy: a.leg.jointY, fx: a.leg.footX, fy: a.leg.footY,
      /** Leg forces as fractions of the maximum: push = moves the leg back (the body forward when the foot is down), swing = moves it forward. */
      push: a.leg.forwardForce / a.body.maxLegForce, swing: a.leg.backwardForce / a.body.maxLegForce,
    },
    outputs: Array.from(a.nervousSystem.outputs), inputs: Array.from(a.nervousSystem.externalInputs),
    reset: useCallback(() => restart(params), [restart, params]),
  };
}

export type LiveWalker = ReturnType<typeof useLiveWalker>;
