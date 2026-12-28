// "One network, three jobs": which hidden units of a multifunctional feed-forward network each task needs, after Benson,
// Candadai & Izquierdo (2020). The networks are ones this site evolved (src/sim/agents/minimal/reusePresets.json, written
// from scripts/evolve-reuse.ts runs). Claims checked in tests/reuse.test.ts.

import presets from '../agents/minimal/reusePresets.json';
import { decodeReuse, N_HIDDEN, REUSE_TASKS, reuseStarts, runReuse, taskScore, type Lesion, type ReuseNet, type ReuseStart, type ReuseTask, LegBody, PendulumBody, PoleBody } from '../agents/minimal/reuse';

export const REUSE_PRESETS: { seed: number; fitness: number; scores: number[]; genes: number[] }[] = presets;
export const reuseNet = (k: number): ReuseNet => decodeReuse(REUSE_PRESETS[k].genes);

/** The starts used for every score on the page: 3 angles by 3 rates a task. */
const STARTS: Record<ReuseTask, ReuseStart[]> = { pendulum: reuseStarts('pendulum', 3), pole: reuseStarts('pole', 3), leg: reuseStarts('leg', 3) };
/** A unit counts as needed for a task when clamping it leaves less than this share of the task's score. */
export const NEEDED = 0.85;
/** Clamp values tried: this many, evenly from 0 to the unit's greatest activity in any task. */
export const SWEEP = 11;
const BINS = 8;

export interface ReuseTable {
  /** Score on each task, unharmed. */
  base: number[];
  /** Each unit's greatest and mean activity over the three tasks' trials, and its mean within each task. */
  top: number[];
  mean: number[][];
  /** share[unit][value][task]: the task's score with the unit clamped at value k of SWEEP, as a share of the unharmed score. */
  share: number[][][];
  /** The same with the unit clamped at its mean activity in that task. */
  atMean: number[][];
  /** variance[unit][task] and entropy[unit][task] (bits, 8 bins over the unit's range) of the unit's activity during the task. */
  variance: number[][];
  entropy: number[][];
}

export function reuseTable(net: ReuseNet): ReuseTable {
  const base = REUSE_TASKS.map((t) => taskScore(net, t, STARTS[t]));
  // Activity statistics from the unharmed trials
  const samples: number[][][] = Array.from({ length: N_HIDDEN }, () => [[], [], []]);
  REUSE_TASKS.forEach((t, ti) => { for (const s of STARTS[t]) runReuse(net, t, s, null, (b) => { for (let u = 0; u < N_HIDDEN; u++) samples[u][ti].push(b.hidden[u]); }); });
  const top = samples.map((u) => Math.max(1e-9, ...u.map((x) => x.reduce((a, b) => Math.max(a, b), 0))));
  const avg = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
  const mean = samples.map((u) => u.map(avg));
  const variance = samples.map((u, k) => u.map((x, ti) => avg(x.map((v) => (v - mean[k][ti]) ** 2))));
  const entropy = samples.map((u, k) => u.map((x) => {
    const n = new Array<number>(BINS).fill(0);
    for (const v of x) n[Math.min(BINS - 1, Math.floor((v / top[k]) * BINS))]++;
    return -n.reduce((h, c) => (c ? h + (c / x.length) * Math.log2(c / x.length) : h), 0);
  }));
  const score = (l: Lesion, ti: number) => (base[ti] > 0 ? taskScore(net, REUSE_TASKS[ti], STARTS[REUSE_TASKS[ti]], l) / base[ti] : 0);
  const share = Array.from({ length: N_HIDDEN }, (_, unit) => Array.from({ length: SWEEP }, (_v, k) => [0, 1, 2].map((ti) => score({ unit, value: (top[unit] * k) / (SWEEP - 1) }, ti))));
  const atMean = Array.from({ length: N_HIDDEN }, (_, unit) => [0, 1, 2].map((ti) => score({ unit, value: mean[unit][ti] }, ti)));
  return { base, top, mean, share, atMean, variance, entropy };
}

/** How a unit is clamped: at zero, at its mean activity in the task, or at the value in the sweep that hurts the task least or most. */
export type Clamp = 'zero' | 'mean' | 'kindest' | 'harshest';
export const CLAMPS: readonly Clamp[] = ['zero', 'mean', 'kindest', 'harshest'];

/** left[unit][task]: the share of the task's score left under this way of clamping. */
export function shareLeft(t: ReuseTable, clamp: Clamp): number[][] {
  return t.share.map((byValue, u) => [0, 1, 2].map((ti) => {
    if (clamp === 'zero') return byValue[0][ti];
    if (clamp === 'mean') return t.atMean[u][ti];
    const all = byValue.map((v) => v[ti]);
    return clamp === 'kindest' ? Math.max(...all) : Math.min(...all);
  }));
}

/** For each unit, how many tasks need it, given the share left. */
export const tasksNeeding = (left: number[][], needed = NEEDED): number[] => left.map((u) => u.filter((s) => s < needed).length);
/** Units needed by no task, by one, and by two or three. */
export function reuseCounts(left: number[][], needed = NEEDED): { idle: number; special: number; reused: number } {
  const n = tasksNeeding(left, needed);
  return { idle: n.filter((k) => k === 0).length, special: n.filter((k) => k === 1).length, reused: n.filter((k) => k >= 2).length };
}

/**
 * A guess at which tasks need a unit from its activity alone: the measure, scaled by the unit's largest over the tasks (or by
 * the largest of any unit in the network), is over 0.15.
 */
export function guessFrom(measure: number[][], by: 'unit' | 'network' = 'unit', cut = 0.15): boolean[][] {
  const all = Math.max(...measure.flat());
  return measure.map((u) => { const m = by === 'unit' ? Math.max(...u) : all; return u.map((x) => m > 0 && x / m > cut); });
}
/** How many of the 30 cells a guess that no task needs any unit gets right. */
export const noneNeeded = (left: number[][], needed = NEEDED): number => left.flat().filter((s) => s >= needed).length;
/** Of the 30 unit-and-task pairs, how many the guess gets right. */
export const agreement = (guess: boolean[][], left: number[][], needed = NEEDED): number => guess.reduce((n, u, k) => n + u.filter((g, ti) => g === (left[k][ti] < needed)).length, 0);

export interface ReuseTrial {
  task: ReuseTask;
  dt: number;
  /** What the figure draws: the pendulum's or pole's or leg's angle, the cart's or body's place, and whether the foot is down. */
  angle: number[];
  x: number[];
  foot: number[];
  /** The leg's length from hip to foot (a planted leg stretches as the body moves over it). */
  reach: number[];
  /** hidden[step][unit], every `every` steps. */
  hidden: number[][];
  score: number;
}

/** One trial recorded for playing back, every `every` steps. */
export function reuseTrial(net: ReuseNet, task: ReuseTask, start: ReuseStart, lesion: Lesion | null = null): ReuseTrial {
  const every = task === 'leg' ? 4 : 1, r: ReuseTrial = { task, dt: (task === 'leg' ? 0.1 : 0.05) * every, angle: [], x: [], foot: [], reach: [], hidden: [], score: 0 };
  r.score = runReuse(net, task, start, lesion, (b, body, k) => {
    if (k % every) return;
    if (body instanceof PendulumBody) { r.angle.push(body.angle); r.x.push(0); r.foot.push(0); }
    else if (body instanceof PoleBody) {
      // Once the pole has fallen the picture stays where it fell
      const n = r.foot.length, fell = n > 0 && r.foot[n - 1] === 1;
      r.angle.push(fell ? r.angle[n - 1] : body.angle); r.x.push(fell ? r.x[n - 1] : body.x); r.foot.push(fell || body.fallen() ? 1 : 0);
    }
    else if (body instanceof LegBody) { r.angle.push(body.angle); r.x.push(body.x); r.foot.push(body.foot); r.reach.push(body.foot ? Math.hypot(body.footX - body.x, body.footY - 12.5) : 15); }
    r.hidden.push(Array.from(b.hidden));
  });
  return r;
}

/** The start each task's trial is played from in the figures. */
export const SHOW_START: Record<ReuseTask, ReuseStart> = { pendulum: [Math.PI, 0], pole: [0.05, 0.05], leg: [0, 0] };
