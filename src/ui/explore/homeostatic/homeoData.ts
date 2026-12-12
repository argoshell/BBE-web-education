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

export interface Outcome { atTime: number; early: number; adapted: boolean; timeToAdaptation: number | null; heldAfter: number | null }
export interface Measured { inversion: Outcome[]; frozenInversion: Outcome[]; fig5: { requested: number; time: number; adapted: number; runs: number; mean: number | null; std: number | null; times: (number | null)[] }[] }
export const measured = (preset: string) => photoPresets.find((p) => p.id === preset)!.measured as unknown as Measured;

/** Figure 5 of the paper (read off its plot) against the same experiment on the robot evolved here. */
export const PAPER_FIG5 = [
  { at: 900, mean: 16000, sd: 1800 },
  { at: 2000, mean: 26000, sd: 2800 },
  { at: 4150, mean: 41800, sd: 6500 },
  { at: 6000, mean: 54000, sd: 11000 },
];

