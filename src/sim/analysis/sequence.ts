// Sequential behaviour and learning in small CTRNNs (Yamauchi & Beer 1994). A fully interconnected circuit gets a binary
// trigger (on for 10 steps at intervals of 10 to 40 steps) and, in the learning task, a reinforcement signal; neuron 1's
// output during each trigger is the circuit's decision. Euler steps of 1, time constants in [1, 70], biases in [−1, 1],
// weights in [−5, 5], as in the paper. The evolved circuits are this site's own (seqPresets.json).

import { CTRNN, type CTRNNParams } from '../core/ctrnn';
import { RandomState } from '../core/random';
import { mapSearchParameter } from '../core/tsearch';
import presets from './seqPresets.json';

export const TRIGGER_LEN = 10;
export const GAP: [number, number] = [10, 40];
export const SEQ_TAU: [number, number] = [1, 70];
export const SEQ_BIAS: [number, number] = [-1, 1];
export const SEQ_WEIGHT: [number, number] = [-5, 5];

export interface SeqNet {
  circuit: CTRNNParams;
  /** sensor[k][i]: weight from sensor k (0 trigger, 1 reinforcement) to neuron i. */
  sensor: number[][];
}

/** Genes per neuron: time constant, bias, one weight per sensor, then its incoming weights (the paper's module). */
export function seqGenomeSize(n: number, sensors: number): number {
  return n * (2 + sensors + n);
}

export function decodeSeq(g: ArrayLike<number>, n: number, sensors: number): SeqNet {
  const taus: number[] = [], biases: number[] = [], weights = new Array(n * n).fill(0);
  const sensor = Array.from({ length: sensors }, () => new Array(n).fill(0));
  let k = 0;
  for (let i = 0; i < n; i++) {
    taus.push(mapSearchParameter(g[k++], SEQ_TAU[0], SEQ_TAU[1]));
    biases.push(mapSearchParameter(g[k++], SEQ_BIAS[0], SEQ_BIAS[1]));
    for (let s = 0; s < sensors; s++) sensor[s][i] = mapSearchParameter(g[k++], SEQ_WEIGHT[0], SEQ_WEIGHT[1]);
    for (let j = 0; j < n; j++) weights[j * n + i] = mapSearchParameter(g[k++], SEQ_WEIGHT[0], SEQ_WEIGHT[1]);
  }
  return { circuit: { size: n, taus, biases, gains: new Array(n).fill(1), weights }, sensor };
}

/** A trial's timeline: each trigger's start, the bit wanted, and (learning) when its reinforcement starts. */
export interface Schedule {
  triggers: { start: number; bit: number; reinforceAt: number }[];
  end: number;
}

/** `bits` gives the wanted bit for each trigger. With `learning`, each trigger is followed after 10–40 steps by 10 steps of
 *  reinforcement, and the next trigger comes 10–40 steps after that. */
export function makeSchedule(bits: number[], rs: RandomState, learning = false): Schedule {
  const triggers: Schedule['triggers'] = [];
  let t = Math.round(rs.uniformRandom(GAP[0], GAP[1]));
  for (const bit of bits) {
    const start = t;
    t += TRIGGER_LEN;
    let reinforceAt = -1;
    if (learning) {
      reinforceAt = t + Math.round(rs.uniformRandom(GAP[0], GAP[1]));
      t = reinforceAt + TRIGGER_LEN;
    }
    triggers.push({ start, bit, reinforceAt });
    t += Math.round(rs.uniformRandom(GAP[0], GAP[1]));
  }
  return { triggers, end: t };
}

export interface SeqRun {
  /** Per step: trigger input, reinforcement input, neuron outputs. */
  trigger: number[];
  reward: number[];
  outputs: number[][];
  /** Mean |bit − output| match per trigger (1 = right throughout). */
  scores: number[];
  performance: number;
}

/** Runs a circuit through a schedule. The reinforcement after a trigger is 1 − the mean error during that trigger
 *  (this site's reading of the paper's formula), held for its 10 steps. */
export function runSeq(net: SeqNet, sched: Schedule, record = false): SeqRun {
  const n = net.circuit.size;
  const ns = CTRNN.fromParams(net.circuit);
  for (let i = 0; i < n; i++) ns.setNeuronState(i, 0);
  const trig = new Uint8Array(sched.end), rew = new Float64Array(sched.end), owner = new Int32Array(sched.end).fill(-1);
  for (let k = 0; k < sched.triggers.length; k++) {
    const tr = sched.triggers[k];
    for (let t = tr.start; t < tr.start + TRIGGER_LEN && t < sched.end; t++) { trig[t] = 1; owner[t] = k; }
  }
  const err = new Float64Array(sched.triggers.length);
  const run: SeqRun = { trigger: [], reward: [], outputs: [], scores: [], performance: 0 };
  const hasReward = net.sensor.length > 1;
  for (let t = 0; t < sched.end; t++) {
    for (let i = 0; i < n; i++) ns.externalInputs[i] = net.sensor[0][i] * trig[t] + (hasReward ? net.sensor[1][i] * rew[t] : 0);
    ns.eulerStep(1);
    const k = owner[t];
    if (k >= 0) {
      err[k] += Math.abs(sched.triggers[k].bit - ns.outputs[0]) / TRIGGER_LEN;
      const tr = sched.triggers[k];
      if (t === tr.start + TRIGGER_LEN - 1 && tr.reinforceAt >= 0) {
        for (let u = tr.reinforceAt; u < tr.reinforceAt + TRIGGER_LEN && u < sched.end; u++) rew[u] = 1 - err[k];
      }
    }
    if (record) { run.trigger.push(trig[t]); run.reward.push(rew[t]); run.outputs.push(Array.from(ns.outputs)); }
  }
  run.scores = Array.from(err, (e) => 1 - e);
  run.performance = run.scores.reduce((a, b) => a + b, 0) / Math.max(1, run.scores.length);
  return run;
}

export function repeatKernel(kernel: number[], reps: number): number[] {
  return Array.from({ length: kernel.length * reps }, (_, i) => kernel[i % kernel.length]);
}

// ------------------------------------------------------------------ the site's evolved circuits and what the page shows

export type SeqKey = 'toggle' | 'once' | 'plastic';

export function seqNet(key: SeqKey): SeqNet {
  const p = presets[key];
  return decodeSeq(p.genome, p.n, p.sensors);
}

/** Triggers `gap` steps apart (after a lead of 20). With `delay` ≥ 0, each trigger's reinforcement comes `delay` steps after
 *  it ends, and the next trigger `gap` steps after the reinforcement ends. */
export function evenSchedule(bits: number[], gap: number, delay = -1, lead = 20): Schedule {
  const triggers: Schedule['triggers'] = [];
  let t = lead;
  for (const bit of bits) {
    const start = t;
    t += TRIGGER_LEN;
    let reinforceAt = -1;
    if (delay >= 0) { reinforceAt = t + delay; t = reinforceAt + TRIGGER_LEN; }
    triggers.push({ start, bit, reinforceAt });
    t += gap;
  }
  return { triggers, end: t };
}

/** The wanted bit pattern for 16 triggers in the learning figure. */
export type RewardPattern = 'zeros' | 'ones' | 'onesThenZeros' | 'zerosThenOnes';
export function patternBits(p: RewardPattern, n = 16): number[] {
  const half = n / 2;
  return Array.from({ length: n }, (_, i) => (p === 'ones' ? 1 : p === 'zeros' ? 0 : p === 'onesThenZeros' ? (i < half ? 1 : 0) : i < half ? 0 : 1));
}

function settle(ns: CTRNN, net: SeqNet, steps: number, trig: number, out?: number[][]): void {
  const n = net.circuit.size;
  for (let k = 0; k < steps; k++) {
    for (let i = 0; i < n; i++) ns.externalInputs[i] = net.sensor[0][i] * trig;
    ns.eulerStep(1);
    if (out) out.push(Array.from(ns.outputs));
  }
}

function startAt(net: SeqNet): CTRNN {
  const ns = CTRNN.fromParams(net.circuit);
  for (let i = 0; i < net.circuit.size; i++) ns.setNeuronState(i, 0);
  return ns;
}

function cloneOf(net: SeqNet, from: CTRNN): CTRNN {
  const ns = CTRNN.fromParams(net.circuit);
  ns.states.set(from.states);
  ns.outputs.set(from.outputs);
  return ns;
}

/** The toggle's resting state with neuron 1's output at `bit` (inputs off): from rest, plus one standard trigger if needed. */
export function restingState(net: SeqNet, bit: number): CTRNN {
  const ns = startAt(net);
  settle(ns, net, 400, 0);
  if ((ns.outputs[0] > 0.5 ? 1 : 0) !== bit) { settle(ns, net, TRIGGER_LEN, 1); settle(ns, net, 400, 0); }
  return ns;
}

export interface Pulse {
  /** Outputs at each step: `lead` steps at rest, then the trigger's steps, then steps with it off. */
  outputs: number[][];
  /** The answer it settles on afterwards. */
  final: number;
}

/** A trigger of `dur` steps from the resting state with answer `fromBit`, preceded by `lead` steps at rest; `total` steps in all. */
export function pulse(net: SeqNet, fromBit: number, dur: number, total = 80, lead = 0): Pulse {
  const outputs: number[][] = [];
  const r = restingState(net, fromBit);
  settle(r, net, lead, 0, outputs);
  settle(r, net, dur, 1, outputs);
  settle(r, net, Math.max(0, total - lead - dur), 0, outputs);
  settle(r, net, 400, 0);
  return { outputs, final: r.outputs[0] > 0.5 ? 1 : 0 };
}

/** Trigger lengths (1..maxDur) after which the toggle flips from each resting state. */
export function flipWindow(net: SeqNet, maxDur = 60): { from1: boolean[]; from0: boolean[] } {
  const go = (from: number) => {
    const ns = restingState(net, from), out: boolean[] = [];
    for (let d = 1; d <= maxDur; d++) {
      settle(ns, net, 1, 1);
      const c = cloneOf(net, ns);
      settle(c, net, 400, 0);
      out.push((c.outputs[0] > 0.5 ? 1 : 0) !== from);
    }
    return out;
  };
  return { from1: go(1), from0: go(0) };
}

/** Four rewarded triggers wanting `bit`, then `silence` steps with no input, then one more trigger. */
export function silenceRun(net: SeqNet, bit: number, silence: number): SeqRun & { sched: Schedule; testAt: number } {
  const sched = evenSchedule([bit, bit, bit, bit], 20, 20);
  const testAt = sched.end - 20 + silence;
  sched.triggers.push({ start: testAt, bit, reinforceAt: -1 });
  sched.end = testAt + TRIGGER_LEN + 20;
  return { ...runSeq(net, sched, true), sched, testAt };
}

/** Steps between upward crossings of neuron 1's output through 0.5 once the inputs stop (NaN if it settles). */
export function quietPeriod(net: SeqNet): number {
  const r = runSeq(net, { triggers: [{ start: 20, bit: 0, reinforceAt: 50 }], end: 2400 }, true);
  const ups: number[] = [];
  for (let t = 600; t < r.outputs.length; t++) if (r.outputs[t - 1][0] < 0.5 && r.outputs[t][0] >= 0.5) ups.push(t);
  return ups.length < 3 ? NaN : (ups[ups.length - 1] - ups[0]) / (ups.length - 1);
}

/** Right (true) or wrong for each of `n` triggers all wanting `bit`, the reinforcement `delay` steps after each. */
export function delayRow(net: SeqNet, bit: number, delay: number, n = 10): boolean[] {
  return runSeq(net, evenSchedule(new Array(n).fill(bit), 20, delay)).scores.map((s) => s > 0.5);
}
