// Shared helpers for the Beer & Williams (2015) lab's figures.

import type { CueAnalysis, ProbeAnalysis } from '../../../sim/agents/infodyn/analysis';
import { sequentialColor, type Theme } from '../../theme';
import type { MapCurve } from './InfodynViews';

export const INTER_NAMES = ['N1', 'N2', 'N3'];
export const PAIR_LABELS = ['S3/S5', 'S2/S6', 'S1/S7'];

/** Ray pairs keep one color across the page (slots after the five neurons'). */
export function pairColor(theme: Theme, pair: number): string {
  return pair === 0 ? theme.text2 : theme.series[4 + pair];
}

/** Color for a size in [lo, hi]: the sequential ramp, starting a quarter of the way so small sizes still show. */
export function sizeColor(theme: Theme, z: number, lo: number, hi: number): string {
  return sequentialColor(theme, 0.25 + (0.75 * (z - lo)) / (hi - lo));
}

/** The moments each ray pair first meets each cue size, as curves over time and size. */
export function crossingCurves(theme: Theme, a: CueAnalysis): MapCurve[] {
  return [1, 2, 3].map((p) => {
    const c = a.crossings.filter((x) => x.pair === p).sort((u, v) => u.size - v.size);
    return { label: `${PAIR_LABELS[p - 1]} first meets the cue`, t: c.map((x) => x.t), size: c.map((x) => x.size), color: pairColor(theme, p) };
  });
}

/** The interneuron whose output keeps the most information about the cue at the end of the cue stage. */
export function storingNeuron(a: CueAnalysis): number {
  const end = a.t.length - 1;
  let best = 0;
  for (let i = 1; i < 3; i++) if (a.inter[i][end] > a.inter[best][end]) best = i;
  return best;
}


/** The interneuron whose output carries the most information about the relation at any moment of the probe stage. */
export function decidingNeuron(p: ProbeAnalysis): number {
  let best = 0, bv = -1;
  for (let i = 0; i < 3; i++) { const v = Math.max(...p.relation[i]); if (v > bv) { bv = v; best = i; } }
  return best;
}
