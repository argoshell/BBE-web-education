// Analyses for "Several behaviours, one circuit" (Williams & Beer 2013): the evolved agents of
// src/sim/agents/minimal/multieffector.ts in their three motor conditions, with the paper's experiments: behaviour in
// each condition, the same circle in all three, playing one condition's motor commands back in another, removing the
// circle part way, and switching condition part way. Checked in tests/onecircuit.test.ts.

import presets from '../agents/minimal/multiPresets.json';
import {
  decodeMulti, MULTI_CONDITIONS, MULTI_FALL_TIME, MULTI_MAX_OFFSET, runMulti, type MultiCondition, type MultiController,
} from '../agents/minimal/multieffector';

export const MULTI_SEEDS: number[] = presets.agents.map((a) => a.seed);
export const BEST_MULTI: number = presets.best;

const cache = new Map<number, MultiController>();
export function multiAgent(seed = BEST_MULTI): MultiController {
  let c = cache.get(seed);
  if (!c) {
    const a = presets.agents.find((p) => p.seed === seed);
    if (!a) throw new Error(`No evolved agent with seed ${seed}`);
    c = decodeMulti(a.genome);
    cache.set(seed, c);
  }
  return c;
}

export const CONDITION_NAME: Record<MultiCondition, string> = { wheels: 'wheels only', walking: 'walking only', both: 'walking and wheels' };

/** n offsets evenly spaced over [−150, 150]. */
export function offsetGrid(n: number): number[] {
  return Array.from({ length: n }, (_, i) => -MULTI_MAX_OFFSET + (i * 2 * MULTI_MAX_OFFSET) / (n - 1));
}

const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

/** Score at each offset of the grid, per condition (the paper's Figure 3). */
export function generalization(n: number, seed = BEST_MULTI): { offsets: number[]; perf: Record<MultiCondition, number[]>; mean: Record<MultiCondition, number> } {
  const c = multiAgent(seed), offsets = offsetGrid(n);
  const perf = {} as Record<MultiCondition, number[]>, m = {} as Record<MultiCondition, number>;
  for (const cond of MULTI_CONDITIONS) {
    perf[cond] = offsets.map((o) => runMulti(c, o, cond).perf);
    m[cond] = mean(perf[cond]);
  }
  return { offsets, perf, mean: m };
}

/** The agent's position relative to the circle over time, for several offsets (the paper's Figure 2). */
export function objectCentred(cond: MultiCondition, offsets: number[], seed = BEST_MULTI): { t: number[]; paths: number[][]; perf: number[] } {
  const c = multiAgent(seed);
  let t: number[] = [];
  const paths: number[][] = [], perf: number[] = [];
  for (const o of offsets) {
    const r = runMulti(c, o, cond, {}, true, 5);
    t = r.t;
    paths.push(r.x.map((x) => x - o));
    perf.push(r.perf);
  }
  return { t, paths, perf };
}

export interface Playback {
  offsets: number[];
  /** normal[cond][k]: the agent's own score in cond at offset k. */
  normal: Record<MultiCondition, number[]>;
  /** played[from][to][k]: motor outputs recorded in `from`, played into the body in `to`. */
  played: Record<MultiCondition, Partial<Record<MultiCondition, number[]>>>;
}

/** Record the motor outputs in each condition and play them back in the other two (the paper's Figure 5). */
export function playback(n: number, seed = BEST_MULTI): Playback {
  const c = multiAgent(seed), offsets = offsetGrid(n);
  const out: Playback = { offsets, normal: {} as Playback['normal'], played: {} as Playback['played'] };
  for (const from of MULTI_CONDITIONS) {
    out.normal[from] = [];
    out.played[from] = {};
    for (const to of MULTI_CONDITIONS) if (to !== from) out.played[from][to] = [];
    for (const o of offsets) {
      const r = runMulti(c, o, from);
      out.normal[from].push(r.perf);
      for (const to of MULTI_CONDITIONS) if (to !== from) out.played[from][to]!.push(runMulti(null, o, to, { playback: r.motors }).perf);
    }
  }
  return out;
}

export function playbackMeans(p: Playback): { normal: Record<MultiCondition, number>; played: Record<MultiCondition, Partial<Record<MultiCondition, number>>> } {
  const normal = {} as Record<MultiCondition, number>, played = {} as Record<MultiCondition, Partial<Record<MultiCondition, number>>>;
  for (const from of MULTI_CONDITIONS) {
    normal[from] = mean(p.normal[from]);
    played[from] = {};
    for (const to of MULTI_CONDITIONS) if (to !== from) played[from][to] = mean(p.played[from][to]!);
  }
  return { normal, played };
}

/** Times from 0 to the end of the fall, every `step`. */
export function timeGrid(step: number): number[] {
  const out: number[] = [];
  for (let t = 0; t <= MULTI_FALL_TIME + 1e-9; t += step) out.push(t);
  return out;
}

/** Mean score when the circle disappears at each time (the paper's Figure 6, top row). */
export function removal(cond: MultiCondition, times: number[], n: number, seed = BEST_MULTI): { times: number[]; perf: number[]; normal: number } {
  const c = multiAgent(seed), offsets = offsetGrid(n);
  const perf = times.map((t) => mean(offsets.map((o) => runMulti(c, o, cond, { removeAt: t }).perf)));
  return { times, perf, normal: mean(offsets.map((o) => runMulti(c, o, cond).perf)) };
}

/** Mean score when the condition changes from `from` to each other condition at each time (the paper's Figure 7). */
export function switching(from: MultiCondition, times: number[], n: number, seed = BEST_MULTI): { times: number[]; perf: Partial<Record<MultiCondition, number[]>> } {
  const c = multiAgent(seed), offsets = offsetGrid(n);
  const perf: Partial<Record<MultiCondition, number[]>> = {};
  for (const to of MULTI_CONDITIONS) if (to !== from)
    perf[to] = times.map((t) => mean(offsets.map((o) => runMulti(c, o, from, { switchTo: to, switchAt: t }).perf)));
  return { times, perf };
}

/** Every evolved agent's mean score per condition over n offsets. */
export function agentTable(n: number): { seed: number; perf: Record<MultiCondition, number> }[] {
  return MULTI_SEEDS.map((seed) => ({ seed, perf: generalization(n, seed).mean }));
}
