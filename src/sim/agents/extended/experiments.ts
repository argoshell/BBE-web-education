// The tests of Iizuka & Di Paolo (2008): random initial weights (Figure 2), the diagonal sensor swap (Figure 3), and
// the swap and swap back (Figure 5).
//
// Choices: a source counts as approached when the robot is within 30 of it at the end of its presentation; "approaching
// at least 10 lights in sequence" is 10 approached sources in a row; a robot has adapted to its initial weights at the
// end of its first such run, and the swap comes with the next source.

import { ExtSim, N, type Condition, type ExtConfig, type Robot, defaultExt } from './model';

export const NEAR_TEST = 30;
export const RUN = 10;

export interface LifeOptions {
  sources: number;
  /** Source indices (0-based) at whose appearance the sensors are swapped, and swapped back. */
  swapAt?: number;
  swapBackAt?: number;
  /** Stop early: a function of the per-source record so far, checked after each source. */
  stop?: (approached: Uint8Array, n: number) => boolean;
  /** Record distance, mean homeostasis and the strengths every `recordEvery` time units. */
  recordEvery?: number;
  cfg?: ExtConfig;
}

export interface Life {
  /** Sources presented. */
  n: number;
  /** Per source: approached (within 30 at the end), fraction of time within 30, mean fraction of homeostatic neurons. */
  approached: Uint8Array;
  near: Float32Array;
  homeo: Float32Array;
  /** Recorded series (when recordEvery is given): time, distance, homeostatic fraction, plastic, strengths [k][i]. */
  t: number[];
  dist: number[];
  h: number[];
  strengths: number[][];
}

export function runLife(robot: Robot, condition: Condition, seed: number, o: LifeOptions): Life {
  const cfg = o.cfg ?? defaultExt;
  const sim = new ExtSim(robot, condition, seed, cfg);
  const stepsPer = Math.round(cfg.T / cfg.dt), every = o.recordEvery ? Math.max(1, Math.round(o.recordEvery / cfg.dt)) : 0;
  const approached = new Uint8Array(o.sources), near = new Float32Array(o.sources), homeo = new Float32Array(o.sources);
  const life: Life = { n: 0, approached, near, homeo, t: [], dist: [], h: [], strengths: Array.from({ length: N * N }, () => []) };
  for (let s = 0; s < o.sources; s++) {
    sim.nextSource();
    if (s === o.swapAt) sim.swapped = true;
    if (s === o.swapBackAt) sim.swapped = false;
    let inNear = 0, h = 0;
    for (let k = 0; k < stepsPer; k++) {
      sim.step();
      const d = sim.distance();
      if (d < NEAR_TEST) inNear++;
      h += sim.homeostatic;
      if (every && sim.steps % every === 0) {
        life.t.push(sim.time); life.dist.push(d); life.h.push(sim.homeostatic / N);
        for (let q = 0; q < N * N; q++) life.strengths[q].push(sim.spec.beta * sim.s[q]);
      }
    }
    approached[s] = sim.distance() < NEAR_TEST ? 1 : 0;
    near[s] = inNear / stepsPer;
    homeo[s] = h / (N * stepsPer);
    life.n = s + 1;
    if (o.stop?.(approached, s + 1)) break;
  }
  return life;
}

/** Index of the last source of the first run of RUN approached sources starting at or after `from`, or -1. */
export function runEnd(approached: ArrayLike<number>, from: number, n: number, run = RUN): number {
  let c = 0;
  for (let s = from; s < n; s++) { c = approached[s] ? c + 1 : 0; if (c >= run) return s; }
  return -1;
}

/** Figure 2: one trial of 50 sources from random initial weights: time within 30 and mean homeostasis. */
export function randomInitTrial(robot: Robot, condition: Condition, seed: number, sources = 50) {
  const l = runLife(robot, condition, seed, { sources });
  let near = 0, homeo = 0;
  for (let s = 0; s < l.n; s++) { near += l.near[s]; homeo += l.homeo[s]; }
  return { near: near / l.n, homeo: homeo / l.n };
}

export interface SwapTrial {
  /** Source at which the robot had adapted to its initial weights (-1: not within `adaptWithin`). */
  adapted: number;
  /** Source at which the sensors were swapped. */
  swapAt: number;
  /** Source at the end of the first run of 10 after the swap (-1: none by `after` sources). */
  recovered: number;
}

/**
 * Figure 3: adapt to the initial weights (a run of 10 within `adaptWithin` sources), swap the diagonal sensors with the
 * next source, and see whether a run of 10 approached sources is complete by the `after`-th source after the swap.
 */
export function swapTrial(robot: Robot, condition: Condition, seed: number, adaptWithin = 100, after = 300): SwapTrial {
  // First find where the robot adapts, then rerun with the swap at the next source (the run is deterministic).
  const first = runLife(robot, condition, seed, { sources: adaptWithin, stop: (a, n) => runEnd(a, 0, n) >= 0 });
  const adapted = runEnd(first.approached, 0, first.n);
  if (adapted < 0) return { adapted: -1, swapAt: -1, recovered: -1 };
  const swapAt = adapted + 1;
  const l = runLife(robot, condition, seed, { sources: swapAt + after, swapAt, stop: (a, n) => n > swapAt && runEnd(a, swapAt, n) >= 0 });
  return { adapted, swapAt, recovered: runEnd(l.approached, swapAt, l.n) };
}
