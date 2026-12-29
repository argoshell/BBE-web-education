// Which neurons are making a transition, moment by moment, and which make theirs together.
//
// Chiel, Beer and Gallagher (1999) read an evolved walking CPG this way: outputs sit saturated near 0 or 1 for most of
// the cycle (a quasistable state), transitions show as peaks in the rate of change of each output, and neurons whose
// peaks overlap form a dynamical module: a group whose transition runs on its own while its inputs from the rest of the
// circuit stay nearly constant.

import type { CTRNNParams } from '../core/ctrnn';
import { equilibriumPoints } from './dynamics';

/** Bit i of each sample is set while output i changes faster than `frac` of its own fastest change in the window.
 *  Outputs that move by less than `minRange` over the window never count. At most 16 outputs. */
export function transitionMask(outputs: ArrayLike<number>[], i0: number, i1: number, frac = 0.2, minRange = 0.05): Uint16Array {
  const len = Math.max(0, i1 - i0 + 1), mask = new Uint16Array(len);
  if (len < 3) return mask;
  outputs.slice(0, 16).forEach((o, i) => {
    const rate = new Float64Array(len);
    let peak = 0, lo = Infinity, hi = -Infinity;
    for (let k = 0; k < len; k++) {
      const a = o[i0 + Math.max(0, k - 1)], b = o[i0 + Math.min(len - 1, k + 1)], v = o[i0 + k];
      rate[k] = Math.abs(b - a);
      if (rate[k] > peak) peak = rate[k];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (!(hi - lo >= minRange) || !(peak > 0)) return;
    for (let k = 0; k < len; k++) if (rate[k] > frac * peak) mask[k] |= 1 << i;
  });
  return mask;
}

/** The neurons named by a mask, lowest first. */
export function maskMembers(m: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 16; i++) if (m & (1 << i)) out.push(i);
  return out;
}

/** Share of the samples in which neuron a and neuron b are both in transition, out of those of the one that is in
 *  transition less often: 1 when one's transitions always fall inside the other's, 0 when they never coincide. */
export function transitionOverlap(mask: Uint16Array, a: number, b: number): number {
  let na = 0, nb = 0, both = 0;
  for (let k = 0; k < mask.length; k++) {
    const x = (mask[k] >> a) & 1, y = (mask[k] >> b) & 1;
    na += x; nb += y; both += x & y;
  }
  const least = Math.min(na, nb);
  return least > 0 ? both / least : 0;
}

/** Groups of neurons whose transitions overlap (by more than `share`), joined through any chain of overlaps. Neurons
 *  that never make a transition are left out. Groups are ordered by their lowest neuron. */
export function transitionGroups(mask: Uint16Array, n: number, share = 0.5): number[][] {
  let any = 0;
  for (let k = 0; k < mask.length; k++) any |= mask[k];
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      if (any & (1 << a) && any & (1 << b) && transitionOverlap(mask, a, b) > share) parent[find(b)] = find(a);
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) if (any & (1 << i)) { const r = find(i); groups.set(r, [...(groups.get(r) ?? []), i]); }
  return [...groups.values()].sort((p, q) => p[0] - q[0]);
}

/** Share of the samples in which no neuron is in transition: the time spent in quasistable states. */
export function shareAtRest(mask: Uint16Array): number {
  if (mask.length === 0) return 0;
  let n = 0;
  for (let k = 0; k < mask.length; k++) if (mask[k] === 0) n++;
  return n / mask.length;
}

// ------------------------------------------------------------------ a module on its own
//
// The paper's next step: take a module by itself, with what it receives from the rest of the circuit (and from the
// body) treated as a fixed input, and ask what steady states it has for that input. A module whose output sits on a
// steady state is stable; when the rest of the circuit moves the input so that this steady state no longer exists,
// the module is left to travel to another one. The walking pattern is "a closed chain of successive destabilizations
// of each module by the other" (Chiel, Beer and Gallagher 1999).

/** The module's neurons as a circuit of their own (their time constants, biases, gains and the weights among them). */
export function subCircuit(c: CTRNNParams, members: number[]): CTRNNParams {
  const m = members.length, weights = new Array<number>(m * m);
  members.forEach((a, p) => members.forEach((b, q) => { weights[p * m + q] = c.weights[a * c.size + b]; }));
  return { size: m, taus: members.map((i) => c.taus[i]), biases: members.map((i) => c.biases[i]), gains: members.map((i) => c.gains[i]), weights };
}

/** What neuron i receives from outside the module: its external input plus the synaptic input from every neuron not in `members`. */
export function outsideInput(c: CTRNNParams, members: number[], outputs: ArrayLike<number>, external: ArrayLike<number>, i: number): number {
  let sum = external[i] ?? 0;
  for (let j = 0; j < c.size; j++) if (!members.includes(j)) sum += c.weights[j * c.size + i] * outputs[j];
  return sum;
}

export interface SteadyPoint { outputs: number[]; stable: boolean }

const logistic = (x: number) => 1 / (1 + Math.exp(-x));

/** Steady outputs of one self-connected neuron for a fixed input: the roots of w o + I + theta = logit(o) / gain. */
export function steadyOutputs1(w: number, theta: number, gain: number, input: number): SteadyPoint[] {
  // In x = gain (y + theta), where the roots near 0 and 1 are well separated
  const h = (x: number) => w * logistic(x) + input + theta - x / gain;
  const out: SteadyPoint[] = [], lo = -40, hi = 40, steps = 800;
  let xa = lo, ha = h(lo);
  for (let s = 1; s <= steps; s++) {
    const xb = lo + ((hi - lo) * s) / steps, hb = h(xb);
    if (ha === 0 || ha * hb < 0) {
      let a = xa, b = xb, fa = ha;
      for (let it = 0; it < 60; it++) { const mid = (a + b) / 2, fm = h(mid); if (fa * fm <= 0) b = mid; else { a = mid; fa = fm; } }
      const o = logistic((a + b) / 2);
      out.push({ outputs: [o], stable: w * gain * o * (1 - o) < 1 });
    }
    xa = xb; ha = hb;
  }
  return out;
}

/** One neuron's steady-state input/output curve: for each output, the input that holds it there (folded when w > 4 / gain). */
export function ssioCurve(c: CTRNNParams, i: number, n = 400): { input: number; output: number; stable: boolean }[] {
  const w = c.weights[i * c.size + i], g = c.gains[i], theta = c.biases[i];
  return Array.from({ length: n + 1 }, (_, k) => {
    const x = -14 + (28 * k) / n, o = logistic(x);
    return { input: x / g - theta - w * o, output: o, stable: w * g * o * (1 - o) < 1 };
  });
}

export interface ModuleSteady {
  members: number[];
  /** Sample indexes of the recording at which the steady states were found. */
  samples: number[];
  /** The module's steady states at each of those samples, with the rest of the circuit held where it was. */
  points: SteadyPoint[][];
  /** For each member, its input from outside the module at each of those samples. */
  net: number[][];
}

/** The module's steady states through time: at `count` samples between i0 and i1, the equilibria of the module alone
 *  with its input from the rest of the circuit (`outs`) and from outside (`ins`) held at that moment's values. */
export function moduleSteady(c: CTRNNParams, members: number[], outs: ArrayLike<number>[], ins: (ArrayLike<number> | undefined)[],
  i0: number, i1: number, count = 300): ModuleSteady {
  const sub = subCircuit(c, members), m = members.length;
  const n = Math.max(2, Math.min(count, i1 - i0 + 1));
  const samples = Array.from({ length: n }, (_, s) => i0 + Math.round(((i1 - i0) * s) / (n - 1)));
  const net: number[][] = members.map(() => []), points: SteadyPoint[][] = [];
  let starts: Float64Array[] = [];
  const o = new Array<number>(c.size), ext = new Array<number>(c.size);
  for (const k of samples) {
    for (let j = 0; j < c.size; j++) { o[j] = outs[j][k]; ext[j] = ins[j]?.[k] ?? 0; }
    const I = members.map((i) => outsideInput(c, members, o, ext, i));
    I.forEach((v, p) => net[p].push(v));
    if (m === 1) points.push(steadyOutputs1(sub.weights[0], sub.biases[0], sub.gains[0], I[0]));
    else {
      // The last sample's equilibria are good first guesses for this one's
      const eps = equilibriumPoints(sub, I, starts, 14);
      starts = eps.map((e) => e.y);
      points.push(eps.map((e) => ({ outputs: Array.from(e.outputs), stable: e.stability === 'stable' })));
    }
  }
  return { members, samples, points, net };
}

export interface TransitionEvent {
  /** Which group (index into the groups) makes this transition. */
  group: number;
  /** First and last sample of the recording in which a neuron of the group is in transition. */
  start: number;
  end: number;
  /** The group's neurons that end the transition at a clearly higher output, or a lower one. */
  on: number[];
  off: number[];
}

/** Each group's transitions in the window, in order of time. Stretches in transition separated by fewer than `gap`
 *  samples count as one; transitions cut by either end of the window are left out. */
export function transitionEvents(mask: Uint16Array, from: number, groups: number[][], outs: ArrayLike<number>[], gap = 5): TransitionEvent[] {
  const events: TransitionEvent[] = [];
  groups.forEach((members, g) => {
    const bits = members.reduce((b, i) => b | (1 << i), 0);
    let a = -1, last = -1;
    const close = () => {
      if (a > 0 && last < mask.length - 1) {
        const start = from + a, end = from + last, on: number[] = [], off: number[] = [];
        for (const i of members) { const d = outs[i][end] - outs[i][start]; if (d > 0.25) on.push(i); else if (d < -0.25) off.push(i); }
        if (on.length + off.length > 0) events.push({ group: g, start, end, on, off });
      }
      a = -1;
    };
    for (let k = 0; k < mask.length; k++) {
      if (mask[k] & bits) { if (a < 0) a = k; last = k; }
      else if (a >= 0 && k - last >= gap) close();
    }
    close();
  });
  return events.sort((p, q) => p.start - q.start);
}

export interface StoryStep extends TransitionEvent {
  /** The sample at which the steady state the group had been sitting on was gone; null when it never was: the group
   *  followed a steady state that moved. */
  lost: number | null;
  /** The transition (an index into the story) of another group during or just after which that steady state was
   *  lost; null when no other group was switching then. */
  cause: number | null;
}

const NEAR = 0.25;

/** The events from `from` on, each with when its group lost the steady state it sat on and which other group's
 *  transition was under way then. Causes are indices into the result (negative: an event before `from`). */
function explain(events: TransitionEvent[], from: number, steady: ModuleSteady[], outs: ArrayLike<number>[]): StoryStep[] {
  const near = (st: ModuleSteady, s: number) => st.points[s].some((p) => p.stable && st.members.every((i, q) => Math.abs(p.outputs[q] - outs[i][st.samples[s]]) < NEAR));
  const story: StoryStep[] = events.slice(from).map((e) => ({ ...e, lost: null, cause: null }));
  story.forEach((e, k) => {
    const st = steady[e.group];
    if (!st) return;
    // This group's previous transition (earlier in the window) bounds the search
    let prevEnd = st.samples[0];
    for (let j = from + k - 1; j >= 0; j--) if (events[j].group === e.group) { prevEnd = events[j].end; break; }
    // Back from the end of the transition: past the arrival at the new steady state, then through the stretch with no
    // steady state near the output, to where one last was
    let s = st.samples.length - 1;
    while (s > 0 && st.samples[s] > e.end) s--;
    while (s > 0 && st.samples[s] >= e.start && near(st, s)) s--;
    if (near(st, s)) return;
    while (s > 0 && st.samples[s - 1] > prevEnd && !near(st, s - 1)) s--;
    e.lost = Math.min(st.samples[s], e.start);
    // Another group's transition under way, or only just over, when the steady state went. With none, the group's
    // input changed by itself: a sensor's reading as the body moved, or a neuron drifting too slowly to count.
    const step = st.samples[1] - st.samples[0];
    for (let j = from + k - 1; j >= 0; j--) {
      const c = events[j];
      if (c.group === e.group || c.end + 3 * step < e.lost) break;
      if (c.start <= e.lost + step) { e.cause = j - from; break; }
    }
  });
  return story;
}

/** One full cycle of transitions, each with when its group lost the steady state it sat on and which other group's
 *  transition came just before. Empty when the pattern does not repeat within the window. */
export function cycleStory(events: TransitionEvent[], steady: ModuleSteady[], outs: ArrayLike<number>[]): StoryStep[] {
  if (events.length < 2) return [];
  const sig = (e: TransitionEvent) => `${e.group}|${e.on.join()}|${e.off.join()}`;
  const lastIdx = events.length - 1;
  let first = -1;
  for (let k = lastIdx - 1; k >= 0; k--) if (sig(events[k]) === sig(events[lastIdx])) { first = k; break; }
  if (first < 0) return [];
  const story = explain(events, first + 1, steady, outs);
  // A cause before the cycle shown is the same transition one cycle on
  for (const e of story) if (e.cause !== null && e.cause < 0) e.cause += story.length;
  return story;
}

/** Every transition in the window in order, explained the same way: for a run that does not repeat, such as one
 *  trial of an agent that is driven by what it senses. */
export function trialStory(events: TransitionEvent[], steady: ModuleSteady[], outs: ArrayLike<number>[]): StoryStep[] {
  return explain(events, 0, steady, outs);
}

/** The mask with only the listed neurons' bits kept: the others are then no part of any group. */
export function keepNeurons(mask: Uint16Array, neurons: number[]): Uint16Array {
  const bits = neurons.reduce((b, i) => b | (1 << i), 0);
  return mask.map((m) => m & bits);
}

export interface ModuleReading {
  groups: number[][];
  steady: ModuleSteady[];
  events: TransitionEvent[];
  story: StoryStep[];
}

export interface ModuleOptions {
  /** Read only these neurons; the rest of the circuit (sensory neurons, say) counts as outside every group. */
  neurons?: number[];
  /** Take them all as one group, whichever make their transitions together. */
  whole?: boolean;
  /** Explain every transition of a run that does not repeat, in place of one cycle. */
  once?: boolean;
}

/** Everything the lab draws about modules, for one recording: groups, each group's steady states through time, the
 *  transitions, and one cycle of them (or, with `once`, all of them) explained. */
export function readModules(c: CTRNNParams, outs: ArrayLike<number>[], ins: (ArrayLike<number> | undefined)[], i0: number, i1: number, frac = 0.2,
  { neurons, whole = false, once = false }: ModuleOptions = {}): ModuleReading {
  const all = transitionMask(outs, i0, i1, frac), mask = neurons ? keepNeurons(all, neurons) : all;
  const groups = whole ? [neurons ?? Array.from({ length: c.size }, (_, i) => i)] : transitionGroups(mask, c.size);
  const steady = groups.map((g) => moduleSteady(c, g, outs, ins, i0, i1));
  const events = transitionEvents(mask, i0, groups, outs);
  return { groups, steady, events, story: (once ? trialStory : cycleStory)(events, steady, outs) };
}
