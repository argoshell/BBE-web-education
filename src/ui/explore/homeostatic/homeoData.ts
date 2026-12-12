// Data for the homeostatic-adaptation explorable: which seed a trial uses, the measurements stored with the
// presets, and the paper's Figure 5 as read off its plot.

import { photoPresets } from '../../../sim/agents/phototaxis';

const SEEDS = (photoPresets[0].measured as { seeds: { inversion: number; gains: number } }).seeds;
/** Trial k (1-based) of a preset's measured inversion experiment uses this seed. */
export const trialSeed = (k: number) => SEEDS.inversion + k - 1;
/** Trial k (1-based) of a preset's measured gain experiments. */
export const gainSeed = (k: number) => SEEDS.gains + k - 1;
/** Time at or after which the experiments swap the sensors, or change a gain (at the next change of source). */
export const SWAP_AT = 1000;
export const GAIN_AT = 2000;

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

