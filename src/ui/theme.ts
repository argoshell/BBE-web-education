// Read design tokens from CSS so canvas drawing follows light/dark mode.

import { useSyncExternalStore } from 'react';

export interface Theme {
  surface: string;
  surface2: string;
  text: string;
  text2: string;
  muted: string;
  grid: string;
  axis: string;
  accent: string;
  stance: string;
  mutedMark: string;
  series: string[];
  divNeg: string;
  divMid: string;
  divPos: string;
  /** Far end of the sequential ramp (it starts at the surface color). */
  seqHi: string;
}

function readTheme(): Theme {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return {
    surface: v('--surface-1'),
    surface2: v('--surface-2'),
    text: v('--text-primary'),
    text2: v('--text-secondary'),
    muted: v('--text-muted'),
    grid: v('--grid'),
    axis: v('--axis'),
    accent: v('--accent'),
    stance: v('--stance'),
    mutedMark: v('--muted-mark'),
    series: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => v(`--series-${i}`)),
    divNeg: v('--div-neg'),
    divMid: v('--div-mid'),
    divPos: v('--div-pos'),
    seqHi: v('--seq-hi'),
  };
}

// One theme for the whole page: read once, and again when the color scheme changes
let current: Theme | null = null;
const listeners = new Set<() => void>();

function getTheme(): Theme {
  if (!current) {
    current = readTheme();
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      current = readTheme();
      listeners.forEach((f) => f());
    });
  }
  return current;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Theme that updates when the color scheme changes. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme);
}

/** Fixed color per neuron (1-based), following the categorical order. Beyond 8 neurons, muted. */
export function neuronColor(theme: Theme, i: number): string {
  return theme.series[i - 1] ?? theme.mutedMark;
}

function hexToRgb(h: string): [number, number, number] {
  const s = h.replace('#', '');
  const n = parseInt(s.length === 3 ? s.split('').map((c) => c + c).join('') : s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(from: [number, number, number], to: [number, number, number], a: number): string {
  const c = from.map((m, k) => Math.round(m + (to[k] - m) * a));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** Diverging color for t in [-1, 1]: negative pole, neutral midpoint, positive pole. */
export function divergingColor(theme: Theme, t: number): string {
  return mix(hexToRgb(theme.divMid), hexToRgb(t < 0 ? theme.divNeg : theme.divPos), Math.min(1, Math.abs(t)));
}

/** Sequential color for t in [0, 1]: from the surface color to a deep (light mode) or pale (dark mode) blue. NaN counts as 0. */
export function sequentialColor(theme: Theme, t: number): string {
  return mix(hexToRgb(theme.surface), hexToRgb(theme.seqHi), t > 0 ? Math.min(1, t) : 0);
}

const rampCache = new WeakMap<Theme, string[]>();

/** The sequential ramp in 256 steps, for heatmaps that color thousands of cells per redraw. */
export function sequentialRamp(theme: Theme): (t: number) => string {
  let lut = rampCache.get(theme);
  if (!lut) {
    lut = Array.from({ length: 256 }, (_, i) => sequentialColor(theme, i / 255));
    rampCache.set(theme, lut);
  }
  const table = lut;
  return (t) => table[t > 0 ? Math.min(255, Math.round(t * 255)) : 0];
}

export function withAlpha(color: string, alpha: number): string {
  if (color.startsWith('#')) {
    const [r, g, b] = hexToRgb(color);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return color;
}
