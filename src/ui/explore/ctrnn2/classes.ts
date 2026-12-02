// Colors and labels for two-neuron phase-portrait classes on the bias maps.

import { withAlpha, type Theme } from '../../theme';

/** Phase-portrait classes, by map code (2 x equilibria + rhythm). Neuron colors (slots 1, 2) are never used here. */
export function classInfo(theme: Theme, code: number): { label: string; color: string | null } {
  const eq = code >> 1, lc = code & 1;
  if (lc) return eq === 1 ? { label: 'rhythm', color: withAlpha(theme.series[2], 0.6) } : { label: `rhythm + ${eq} equilibria`, color: withAlpha(theme.series[2], 0.3) };
  const by: Record<number, string | null> = { 1: null, 3: withAlpha(theme.series[3], 0.45), 5: withAlpha(theme.series[4], 0.5), 7: withAlpha(theme.series[6], 0.5), 9: withAlpha(theme.series[7], 0.6) };
  // One equilibrium is left uncolored (the plain background): the quiet default
  return { label: eq === 1 ? '1 equilibrium' : `${eq} equilibria`, color: eq in by ? by[eq] : withAlpha(theme.muted, 0.4) };
}
