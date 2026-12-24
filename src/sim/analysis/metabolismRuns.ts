// Whole trials of the cells in metabolism.ts, summed up as maps and distances: the runs behind metabolismData.json
// (scripts/metabolism-runs.ts), and what tests/metabolism.test.ts recomputes.

import { Colony, HALF, meanSd, TRIAL, WORLDS, type Steering, type WorldName } from './metabolism';

export interface Case { world: WorldName; steering: Steering; /** Places distances are measured from. */ from: [number, number][] }
export const CASES: Case[] = [
  { world: 'food', steering: 'metabolism', from: [[100, 0]] },
  { world: 'food', steering: 'sensor', from: [[100, 0]] },
  { world: 'food', steering: 'memory', from: [[100, 0]] },
  { world: 'plenty', steering: 'metabolism', from: [[100, 0]] },
  { world: 'two', steering: 'metabolism', from: [[100, 100], [100, -100]] },
  { world: 'poison', steering: 'metabolism', from: [[100, 0]] },
  { world: 'history', steering: 'metabolism', from: [[100, 0]] },
  { world: 'mixture', steering: 'metabolism', from: [[75, 75]] },
];

/** Positions at the start, just before the middle (when anything new is added), and at the end; and which cells carry M then. */
export interface TrialEnd { at: [number, number][][]; carrying: boolean[][] }
export function runTrial(c: Case, seed: number): TrialEnd {
  const co = new Colony(WORLDS[c.world], seed, c.steering), at: [number, number][][] = [], carrying: boolean[][] = [];
  const note = () => {
    at.push(Array.from(co.x, (x, i) => [+x.toFixed(1), +co.y[i].toFixed(1)]));
    carrying.push(Array.from(co.inside.M, (m) => m >= 0.5));
  };
  note(); co.run(TRIAL / 2); note(); co.run(TRIAL / 2); note();
  return { at, carrying };
}

/** Side of a map, in squares of 10 units. Row 0 is the bottom. */
export const MAP_N = 20;
export function mapOf(points: [number, number][]): number[] {
  const m = new Array<number>(MAP_N * MAP_N).fill(0), k = (v: number) => Math.min(MAP_N - 1, Math.floor(((v + HALF) / (2 * HALF)) * MAP_N));
  for (const [x, y] of points) m[k(y) * MAP_N + k(x)]++;
  return m;
}
export interface Summary { maps: number[][]; /** [place][moment] */ distance: { mean: number; sd: number }[][]; carrying?: { share: number; maps: number[][] } }
export function summarize(c: Case, ends: TrialEnd[]): Summary {
  const moments = [0, 1, 2], all = moments.map((k) => ends.flatMap((e) => e.at[k]));
  const r1 = (v: number) => +v.toFixed(1);
  const out: Summary = {
    maps: all.map(mapOf),
    distance: c.from.map(([x, y]) => all.map((p) => { const m = meanSd(p.map(([a, b]) => Math.hypot(a - x, b - y))); return { mean: r1(m.mean), sd: r1(m.sd) }; })),
  };
  if (c.world === 'history') {
    const with_ = moments.map((k) => ends.flatMap((e) => e.at[k].filter((_, i) => e.carrying[k][i])));
    out.carrying = { share: +(with_[2].length / all[2].length).toFixed(3), maps: with_.map(mapOf) };
  }
  return out;
}
