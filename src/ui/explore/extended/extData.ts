// Data of the extended homeostatic adaptation explorable: the evolved robots (scripts/evolve-extended.ts), one per
// condition, and the tests run on them (scripts/extended-experiments.ts), assembled in measured.json.

import presets from '../../../sim/agents/extended/presets.json';
import measured from '../../../sim/agents/extended/measured.json';
import type { Condition, Robot } from '../../../sim/agents/extended/model';

export interface Preset { source: string; condition: Condition; robot: Robot; genome: number[] }
export const PRESETS = presets as unknown as Record<Condition, Preset>;
export const presetRobot = (c: Condition): Robot => PRESETS[c].robot;

/** The initial weights the live figures start from (any can be chosen in their captions). From 37 the preset extended
 *  robot misses a few lights while its weights drift, then settles; from 16 it adapts quickly, recovers from a swap
 *  made at any of the ten lights after it adapts, and from most swaps back (tests/extendedExplore.test.ts, docs/PLAN.md). */
export const START = { life: 37, swap: 16 };

export const CONDITION_ORDER: Condition[] = ['extended', 'basic', 'basicDark'];
export const CONDITION_TITLES: Record<Condition, string> = { extended: 'Extended', basic: 'Basic', basicDark: 'Basic, with dark trials' };

/** One evolved run: its best robot evaluated afresh, its init test summary and its swap test. */
export interface RunResult {
  name: string; condition: Condition;
  /** Mean fitness over `evals` new evaluations, and the stored best fitness of the last generation. */
  fresh: number; stored: number;
  /** The parts of the fresh fitness: time near the light, homeostasis in the light, and its absence in the dark. */
  freshParts: { fs: number; fh: number; fNh: number };
  initGood: number; initTrials: number; initHomeo: number; initCorr: number;
  seeds: number; adapted: number; recovered: number;
}
export interface Measured {
  gens: number;
  fitnessEvery: number;
  evals: number;
  /** Mean over runs of the best fitness, every fitnessEvery generations. */
  fitness: Record<Condition, number[]>;
  /** The preset robot of each condition: 100 trials from random initial weights. */
  init: Record<Condition, { run: string; near: number[]; homeo: number[] }>;
  runs: RunResult[];
}
export const MEASURED = measured as unknown as Measured;

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const range = (xs: number[], f: (v: number) => string) => {
  const lo = Math.min(...xs), hi = Math.max(...xs);
  return f(lo) === f(hi) ? f(lo) : `${f(lo)} to ${f(hi)}`;
};
const pct = (v: number) => `${Math.round(100 * v)}%`;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** A count in words up to ten, in figures beyond. */
export const inWords = (n: number) => WORDS[n] ?? String(n);

export function summary() {
  const m = MEASURED;
  const of = (c: Condition) => m.runs.filter((r) => r.condition === c);
  const per = <T,>(f: (c: Condition) => T) => Object.fromEntries(CONDITION_ORDER.map((c) => [c, f(c)])) as Record<Condition, T>;
  const runs = per((c) => of(c).length);
  const fitnessEnd = per((c) => m.fitness[c][m.fitness[c].length - 1]);
  const fresh = per((c) => range(of(c).map((r) => r.fresh), (v) => v.toFixed(2)));
  const init = per((c) => ({ good: m.init[c].near.filter((v) => v > 0.5).length, n: m.init[c].near.length, homeo: mean(m.init[c].homeo) }));
  const initRange = per((c) => range(of(c).map((r) => r.initGood), String));
  const recovery = per((c) => {
    const rs = of(c).filter((r) => r.adapted > 0);
    return rs.length ? range(rs.map((r) => r.recovered / r.adapted), pct) : '';
  });
  const corr = of('extended').map((r) => r.initCorr);
  /** The runs whose robot's homeostasis went with its success across trials (as in the paper's Figure 2), and the others. */
  const corrWith = corr.filter((v) => v > 0.3), corrWithout = corr.filter((v) => v <= 0.3);
  const darkMin = Math.min(...of('extended').map((r) => r.freshParts.fNh));
  const basicHomeoMin = Math.min(...m.runs.filter((r) => r.condition !== 'extended').map((r) => r.initHomeo));
  return { runs, fitnessEnd, fresh, init, initRange, recovery, corr, corrWith, corrWithout, darkMin, basicHomeoMin };
}
