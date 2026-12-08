// An RL-CTRNN learning in (scaled) real time, for "Learning a rhythm by trial and error". It keeps the last few
// seconds of neuron outputs and fluctuating weights, and a coarse record of the whole run (running performance,
// fluctuation amplitude, weight centers, and the 10 s fitness of the centers). It pauses off screen and starts
// paused for readers who prefer reduced motion.

import { useCallback, useEffect, useRef, useState } from 'react';
import { NpRandom } from '../../../sim/core/npRandom';
import { outputChange, RlCtrnn, type Circuit, type RlParams } from '../../../sim/agents/rlctrnn/model';
import { OscillatorTask, type TaskParams } from '../../../sim/agents/rlctrnn/task';
import { CODE_NET, CODE_TASK } from '../../../sim/agents/rlctrnn/explore';
import { HotColdGame, SingleLearner } from '../../../sim/agents/rlctrnn/single';
import { useVisible } from '../useLive';

export interface LearnerConfig {
  start: Circuit;
  /** Seeds the fluctuation periods. */
  seed: number;
  net?: Partial<RlParams>;
  task?: Partial<TaskParams>;
  /** Stop after this much simulated time. */
  duration: number;
}

export interface LearnerHistory {
  /** Recent: every 5 steps over the last `window` time units. */
  t: number[]; o: number[][]; wf: number[][]; w: number[][]; perf: number[]; avg: number[];
  /** Whole run: every second. */
  T: number[]; A: number[]; AVG: number[]; W: number[][]; WF: number[][]; B: number[][];
  /** 10 s fitness of the weight centers, every 10 s. */
  FT: number[]; FIT: number[];
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function make(cfg: LearnerConfig) {
  const net = new RlCtrnn(cfg.start.n, { ...CODE_NET, ...cfg.net }, new NpRandom(cfg.seed));
  net.setCircuit(cfg.start);
  const task = new OscillatorTask(net, { ...CODE_TASK, ...cfg.task, duration: cfg.duration });
  const n = net.n, n2 = n * n;
  const hist: LearnerHistory = {
    t: [], o: Array.from({ length: n }, () => []), wf: Array.from({ length: n2 }, () => []), w: Array.from({ length: n2 }, () => []), perf: [], avg: [],
    T: [0], A: [net.amp], AVG: [0], W: [Array.from(net.weights)], WF: [Array.from(net.weights)], B: [Array.from(net.biases)],
    FT: [0], FIT: [outputChange(cfg.start)],
  };
  return { net, task, hist };
}

export function useLiveLearner(cfg: LearnerConfig, opts: { speed?: number; window?: number; box?: React.RefObject<HTMLElement | null> } = {}) {
  const { speed = 20, window: win = 20 } = opts;
  const fallback = useRef<HTMLElement>(null);
  const visible = useVisible(opts.box ?? fallback);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const [sim] = useState(() => ({ cur: make(cfg), speed }));
  const key = JSON.stringify(cfg);
  const restart = useCallback(() => { sim.cur = make(cfg); setFrame((f) => f + 1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [sim, key]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { restart(); }, [key]);
  useEffect(() => { sim.speed = speed; }, [sim, speed]);

  const advance = useCallback((steps: number) => {
    const { net, task, hist: h } = sim.cur, n = net.n, n2 = n * n;
    for (let s = 0; s < steps && !task.done; s++) {
      task.step();
      const k = task.k, t = k * task.p.dt;
      if (k % 5 === 0) {
        h.t.push(t); h.perf.push(task.perf); h.avg.push(task.avg);
        for (let i = 0; i < n; i++) h.o[i].push(net.outputs[i]);
        for (let q = 0; q < n2; q++) { h.wf[q].push(net.effectiveWeight(q)); h.w[q].push(net.weights[q]); }
      }
      if (k % 100 === 0) {
        h.T.push(t); h.A.push(net.amp); h.AVG.push(task.avg); h.W.push(Array.from(net.weights)); h.B.push(Array.from(net.biases));
        h.WF.push(Array.from({ length: n2 }, (_, q) => net.effectiveWeight(q)));
      }
      if (k % 1000 === 0) { h.FT.push(t); h.FIT.push(outputChange(net.circuit())); }
    }
    // Trim the recent window
    let drop = 0;
    const tNow = task.k * task.p.dt;
    while (drop < h.t.length && h.t[drop] < tNow - win) drop++;
    if (drop > 200) { for (const a of [h.t, h.perf, h.avg, ...h.o, ...h.wf, ...h.w]) a.splice(0, drop); }
  }, [sim, win]);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (now: number) => {
      const dt = sim.cur.task.p.dt;
      acc += Math.min(0.05, (now - last) / 1000) * sim.speed; last = now;
      const steps = Math.floor(acc / dt);
      if (steps > 0 && !sim.cur.task.done) { acc -= steps * dt; advance(steps); setFrame((f) => f + 1); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, advance, sim]);

  const { net, task, hist } = sim.cur;
  return {
    playing, setPlaying, restart, hist, n: net.n,
    time: task.k * task.p.dt, done: task.done, converged: task.done && task.k < task.totalSteps,
    amp: net.amp, avg: task.avg, perf: task.perf, reward: task.rewardNow,
    weights: Array.from(net.weights), biases: Array.from(net.biases), outputs: Array.from(net.outputs),
    effective: Array.from({ length: net.n * net.n }, (_, q) => net.effectiveWeight(q)),
    /** Jump ahead without drawing every frame. */
    skip: (T: number) => { advance(Math.round(T / task.p.dt)); setFrame((f) => f + 1); },
  };
}

export type LiveLearner = ReturnType<typeof useLiveLearner>;

/** One wobbling weight looking for a target (Wei & Webb's rule on a single parameter), in real time at 4× speed. */
function makeSingle(target: number, seed: number) {
  return { s: new SingleLearner(target, 0, seed), hist: { t: [] as number[], c: [] as number[], v: [] as number[], a: [] as number[], r: [] as number[], g: [] as number[] } };
}

export function useLiveSingle(target: number, box: React.RefObject<HTMLElement | null>) {
  const visible = useVisible(box);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const [sim] = useState(() => ({ cur: makeSingle(target, 1), runs: 1 }));
  // A new run starts from 0 with the current target and new fluctuation periods
  const reset = useCallback(() => { sim.runs++; sim.cur = makeSingle(target, sim.runs); setFrame((f) => f + 1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [sim, target]);
  useEffect(() => { sim.cur.s.target = target; }, [sim, target]);
  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000) * 4; last = now;
      const { s, hist: h } = sim.cur;
      while (acc >= 0.01) {
        acc -= 0.01; s.step();
        if (Math.round(s.t * 100) % 3 === 0) { h.t.push(s.t); h.c.push(s.center); h.v.push(s.value); h.a.push(s.amp); h.r.push(s.reward); h.g.push(s.target); }
      }
      const drop = h.t.findIndex((t) => t >= s.t - 30);
      if (drop > 100) for (const k of Object.keys(h) as (keyof typeof h)[]) h[k].splice(0, drop);
      setFrame((f) => f + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, sim]);
  return { learner: sim.cur.s, hist: sim.cur.hist, playing, setPlaying, reset };
}

/**
 * The hot-or-cold game; the reader holds a button to widen or narrow the wobble. `speed` is simulated seconds per real
 * second; the buttons change the wobble at a fixed rate in real time, so slowing time gives the reader longer to react.
 */
export function useHotCold(box: React.RefObject<HTMLElement | null>, speed = 1) {
  const visible = useVisible(box);
  const [, setFrame] = useState(0);
  const [sim] = useState(() => ({ g: new HotColdGame(6, 1), amp: 1, dir: 0, games: 1, trail: [] as number[], speed, acc: 0 }));
  const [won, setWon] = useState(false);
  const restart = useCallback(() => {
    sim.games++;
    // A new hidden peak, 5 or 6 from the start on either side (its decoy lies beyond it)
    const t = [6, -5, 5, -6][sim.games % 4];
    sim.g = new HotColdGame(t, sim.games); sim.amp = 1; sim.trail = [];
    setWon(false); setFrame((f) => f + 1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim]);
  const setDir = useCallback((d: number) => { sim.dir = d; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [sim]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { sim.speed = speed; }, [sim, speed]);
  useEffect(() => {
    if (!visible || won) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const real = Math.min(0.05, (now - last) / 1000); last = now;
      sim.amp = Math.max(0, Math.min(4, sim.amp + sim.dir * 1.2 * real));
      // Simulated time accumulates so that slow speeds still advance smoothly
      sim.acc += sim.speed * real;
      for (; sim.acc >= 0.01; sim.acc -= 0.01) sim.g.step(sim.amp);
      sim.trail.push(sim.g.learner.value); if (sim.trail.length > 90) sim.trail.shift();
      if (sim.g.won) setWon(true);
      setFrame((f) => f + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [visible, won, sim]);
  const l = sim.g.learner;
  return { won, restart, setDir, amp: sim.amp, center: l.center, value: l.value, signal: sim.g.signal, target: sim.g.target, landscape: l.landscape, time: l.t, held: sim.g.held, trail: sim.trail };
}
