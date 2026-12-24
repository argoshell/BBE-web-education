// A small circuit with homeostatic plasticity on neuron 1's bias, running live: its recent outputs and biases, and a
// switch that turns the plasticity off and on while it runs.

// The running simulation is one mutable object for the figure's lifetime; a frame counter re-renders after each change
/* oxlint-disable react/immutability */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CTRNNParams } from '../../../sim/core/ctrnn';
import { PlasticCircuit, UB } from '../../../sim/analysis/homeorhythm';
import { reducedMotion, useFrameLoop, useVisible } from '../useLive';

const DT = 0.02, EVERY = 5;
const plastic = (c: CTRNNParams, tauBias: number) => new PlasticCircuit(c, { tauBias, tauWeight: 40, regulates: [0] });

export interface PlasticHistory { t: number[]; o: number[][]; bias: number[] }
/** How a circuit did since its plasticity was last switched off: time since, and how much neuron 1's output moved over the last stretch. */
export interface AfterOff { time: number; moving: boolean }

/** `watch`: how long to wait after switching off before saying whether the rhythm went on. */
export function usePlastic(circuit: CTRNNParams, tauBias: number, opts: { box: React.RefObject<HTMLElement | null>; speed: number; window: number; watch?: number; onVerdict?: (goesOn: boolean) => void }) {
  const { speed, window: win, watch = 60 } = opts;
  const visible = useVisible(opts.box);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [on, setOnState] = useState(true);
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const [rises, setRises] = useState(0);
  const [, setFrame] = useState(0);
  const empty = (n: number): PlasticHistory => ({ t: [], o: Array.from({ length: n }, () => []), bias: [] });
  const [sim] = useState(() => ({ net: plastic(circuit, tauBias), circuit, t: 0, k: 0, on: true, hist: empty(circuit.size), switches: [] as { t: number; on: boolean }[], judged: true, rises: [] as number[] }));
  const onVerdict = useRef(opts.onVerdict);
  useEffect(() => { onVerdict.current = opts.onVerdict; });

  // New weights take effect at once, and the state and the bias carry on; another circuit starts afresh
  useEffect(() => {
    const s = sim;
    s.net.hp = { ...s.net.hp, tauBias };
    if (s.circuit === circuit) return;
    s.circuit = circuit;
    if (circuit.size === 1 && s.net.n === 1) s.net.w[0] = circuit.weights[0];
  }, [sim, circuit, tauBias]);

  const advance = useCallback((T: number) => {
    const s = sim, { net, hist } = s, steps = Math.round(T / DT);
    for (let q = 0; q < steps; q++) {
      const was = net.o[0];
      net.step(DT, s.on); s.t += DT; s.k++;
      if (s.on && was <= UB && net.o[0] > UB) s.rises.push(s.t);
      if (s.k % EVERY === 0) { hist.t.push(s.t); for (let i = 0; i < net.n; i++) hist.o[i].push(net.o[i]); hist.bias.push(net.bias[0]); }
    }
    const old = hist.t.findIndex((t) => t >= s.t - win);
    if (old > 200) { hist.t.splice(0, old); hist.bias.splice(0, old); for (const o of hist.o) o.splice(0, old); }
    s.rises = s.rises.filter((t) => t >= s.t - 1.5 * win); setRises(s.rises.length);
    // Some time after switching off, see whether neuron 1's output still moves
    const off = s.switches[s.switches.length - 1];
    if (!s.judged && off && !off.on && s.t - off.t >= watch) {
      s.judged = true;
      const from = hist.t.findIndex((t) => t >= s.t - Math.min(watch / 2, 40)), late = hist.o[0].slice(from);
      const goesOn = Math.max(...late) - Math.min(...late) > 0.1;
      setVerdict(goesOn); onVerdict.current?.(goesOn);
    }
    setFrame((f) => f + 1);
  }, [sim, win, watch]);
  useFrameLoop(playing && visible, speed, DT, advance);

  const setOn = useCallback((v: boolean) => {
    const s = sim;
    if (s.on === v) return;
    s.on = v; s.switches = [...s.switches.filter((q) => q.t > s.t - 2 * win), { t: s.t, on: v }]; s.judged = v;
    setOnState(v); setVerdict(null);
  }, [sim, win]);
  const restart = useCallback((c?: CTRNNParams) => {
    const next = c ?? sim.circuit;
    Object.assign(sim, { net: plastic(next, sim.net.hp.tauBias), circuit: next, t: 0, k: 0, on: true, hist: empty(next.size), switches: [], judged: true, rises: [] });
    setOnState(true); setRises(0); setVerdict(null); setFrame((f) => f + 1);
  }, [sim]);
  return { playing, setPlaying, on, setOn, verdict, restart, advance, time: sim.t, hist: sim.hist, switches: sim.switches, bias: sim.net.bias[0], o: sim.net.o[0], /** Times neuron 1's output rose out of the target range lately, with its plasticity on. */ rises };
}

export type Plastic = ReturnType<typeof usePlastic>;
