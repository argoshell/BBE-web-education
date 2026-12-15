// Data for the homeostatic-adaptation explorable: which seed a trial uses, the measurements stored with the
// presets, and the paper's Figure 5 as read off its plot.

import { photoPresets } from '../../../sim/agents/phototaxis';
import { defaultBattery, SETTLE } from '../../../sim/agents/battery/model';
import batteryRuns from '../../../sim/agents/battery/measured.json';
import { fmtTime } from './homeoDraw';

const SEEDS = (photoPresets[0].measured as { seeds: { inversion: number; gains: number } }).seeds;
/** Trial k (1-based) of a preset's measured inversion experiment uses this seed. */
export const trialSeed = (k: number) => SEEDS.inversion + k - 1;
/** Trial k (1-based) of a preset's measured gain experiments. */
export const gainSeed = (k: number) => SEEDS.gains + k - 1;
/** Time at or after which the experiments swap the sensors, or change a gain (at the next change of source). */
export const SWAP_AT = 1000;
export const GAIN_AT = 2000;

/**
 * A pace for watching one measured inversion trial: slow enough to follow the robot through phototaxis and the swap,
 * fast through the long stretch without phototaxis, and slow again a little before the trial's recovery. Time units
 * per second against the robot's time, changing smoothly (log-linear) between the keyframes.
 */
export function storyPace(o: Outcome, slow = 250, fast = 5000, after = 400): (t: number) => number {
  const rec = o.adapted && o.timeToAdaptation ? o.atTime + o.timeToAdaptation : Infinity;
  const keys: [number, number][] = [[0, slow], [o.atTime + 2000, slow], [o.atTime + 3000, fast]];
  if (rec < Infinity) keys.push([rec - 3000, fast], [rec - 1000, after]);
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, s1] = keys[i];
      if (t < t1) { const [t0, s0] = keys[i - 1], f = (t - t0) / (t1 - t0); return s0 * Math.pow(s1 / s0, f); }
    }
    return keys[keys.length - 1][1];
  };
}

export interface Outcome {
  atTime: number; early: number; adapted: boolean; timeToAdaptation: number | null; heldAfter: number | null;
  /** Time to recovery under the looser reading (8 of 10 sources ended close; null: never). */
  looseTime: number | null;
}
/** How a trial's recovery is judged: 10 held sources in a row, or 8 of 10 sources ended close (src/sim/agents/phototaxis/experiments.ts). */
export type Reading = 'strict' | 'loose';

/** A measured trial under a reading: phototaxis kept through the swap, back after a time, or never back. */
export function trialKind(o: Outcome, reading: Reading): { kind: 'kept' | 'time' | 'never'; time: number } {
  const t = reading === 'strict' ? (o.adapted ? o.timeToAdaptation : null) : o.looseTime;
  return t === null ? { kind: 'never', time: NaN } : t === 0 ? { kind: 'kept', time: 0 } : { kind: 'time', time: t };
}

export interface Measured { inversion: Outcome[]; frozenInversion: Outcome[]; fig5: { requested: number; time: number; adapted: number; runs: number; mean: number | null; std: number | null; times: (number | null)[] }[] }
export const measured = (preset: string) => photoPresets.find((p) => p.id === preset)!.measured as unknown as Measured;

/** Figure 5 of the paper (read off its plot) against the same experiment on the robot evolved here. */
export const PAPER_FIG5 = [
  { at: 900, mean: 16000, sd: 1800 },
  { at: 2000, mean: 26000, sd: 2800 },
  { at: 4150, mean: 41800, sd: 6500 },
  { at: 6000, mean: 54000, sd: 11000 },
];


/** The light-powered robot of Di Paolo (2003), measured by scripts/battery-experiments.ts (blocks: mean battery per 100 lights). */
export interface SwapRun { seed: number; settled: number; lost: boolean; resettled: number; approachedBefore: number; approachedAfter: number; changing: number; blocks: number[] }
export interface AlternateRun { seed: number; settled: number; approachedEnd: number; inBoundsAfter: number | null; changing: number }
export const BATTERY_RUNS = batteryRuns as unknown as { settle: number; swap: { sources: number; block: number; results: SwapRun[] }; alternate: { sources: number; results: AlternateRun[] } };

export const batterySummary = () => {
  const s = BATTERY_RUNS.swap.results, a = BATTERY_RUNS.alternate.results;
  const med = (xs: number[]) => { const q = [...xs].sort((p, r) => p - r); return q.length % 2 ? q[(q.length - 1) / 2] : (q[q.length / 2 - 1] + q[q.length / 2]) / 2; };
  const settled = s.filter((r) => r.settled >= 0), lost = s.filter((r) => r.lost), back = lost.filter((r) => r.resettled >= 0);
  return {
    robots: s.length, settled: settled.length, medianSettle: med(settled.map((r) => r.settled)),
    lost: lost.length, back: back.length, medianBack: med(back.map((r) => r.resettled)),
    alt: a.length, altSettled: a.filter((r) => r.settled >= 0).length, altMax: Math.max(...a.map((r) => r.settled)), altMin: Math.min(...a.map((r) => r.settled)),
    settle: SETTLE, timeUnit: (lights: number) => fmtTime(lights * defaultBattery.T),
  };
};
