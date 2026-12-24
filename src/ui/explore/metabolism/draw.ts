// Canvas drawings for the figures of "Behavior from metabolism": a dish with what is in it, and maps of many cells.

import { HALF, level, tumbleRate, worth, SPEED, type Colony, type World } from '../../../sim/analysis/metabolism';
import { MAP_N } from '../../../sim/analysis/metabolismRuns';
import { fillCell } from '../../plot';
import { sequentialRamp, type Theme } from '../../theme';

type Spreads = World['spreads'];
/** What to shade a dish by: what lies in it, or what each place is worth to a cell that stays there. */
export type Shade = 'chemicals' | 'worth';

/** Colors by meaning: food, a second kind of food, M where it lies apart from E, and poison. */
export const CHEMICAL_COLOR = { food: 3, second: 2, apart: 4, poison: 7, worth: 6 } as const;

const N = 50;
const LAYERS: { slot: number; of: (w: Spreads, x: number, y: number) => number }[] = [
  { slot: CHEMICAL_COLOR.food, of: (w, x, y) => level(w.E, x, y) },
  { slot: CHEMICAL_COLOR.apart, of: (w, x, y) => (apart(w) ? level(w.M, x, y) : 0) },
  { slot: CHEMICAL_COLOR.second, of: (w, x, y) => level(w.N, x, y) },
  { slot: CHEMICAL_COLOR.poison, of: (w, x, y) => 0.6 * Math.min(1, level(w.S, x, y)) },
];
/** Whether M and E lie in different places. */
export const apart = (w: Spreads): boolean => !!w.M && !!w.E && w.M.kind !== w.E.kind;

/** Shading for a dish, drawn once and copied into each frame. */
export function shadeDish(w: Spreads, shade: Shade, theme: Theme): HTMLCanvasElement {
  const c = document.createElement('canvas'), K = 4; c.width = c.height = N * K;
  const ctx = c.getContext('2d')!, put = (slot: number, of: (x: number, y: number) => number) => {
    ctx.fillStyle = theme.series[slot];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const v = of(-HALF + (2 * HALF * (i + 0.5)) / N, HALF - (2 * HALF * (j + 0.5)) / N);
      if (v > 0.004) { ctx.globalAlpha = 0.62 * Math.min(1, v); ctx.fillRect(i * K, j * K, K, K); }
    }
  };
  if (shade === 'worth') put(CHEMICAL_COLOR.worth, (x, y) => worth(w, x, y));
  else for (const l of LAYERS) put(l.slot, (x, y) => l.of(w, x, y));
  ctx.globalAlpha = 1;
  return c;
}

export const dishScale = (size: number) => ({
  x: (v: number) => ((v + HALF) / (2 * HALF)) * size, y: (v: number) => ((HALF - v) / (2 * HALF)) * size,
  back: (px: number, py: number): [number, number] => [(px / size) * 2 * HALF - HALF, HALF - (py / size) * 2 * HALF],
});

function frame(ctx: CanvasRenderingContext2D, size: number, theme: Theme) { ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, size - 1, size - 1); }

/** Whether a cell gets anywhere: its runs average more than 5 units. */
export const swims = (co: Colony, i: number): boolean => SPEED / tumbleRate(co.drive[i]) > 5;

/** The dish and its cells. A swimming cell has a tail. Filled or open is up to the figure. */
export function drawDish(ctx: CanvasRenderingContext2D, size: number, theme: Theme, shading: HTMLCanvasElement, co: Colony, filled: (i: number) => boolean) {
  ctx.fillStyle = theme.surface; ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(shading, 0, 0, size, size);
  const s = dishScale(size), r = size < 300 ? 2.6 : 3;
  ctx.strokeStyle = theme.text; ctx.lineWidth = 1.2;
  for (let i = 0; i < co.n; i++) {
    const px = s.x(co.x[i]), py = s.y(co.y[i]);
    if (swims(co, i)) { ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 9 * Math.cos(co.angle[i]), py + 9 * Math.sin(co.angle[i])); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.beginPath(); ctx.arc(px, py, r, 0, 2 * Math.PI); ctx.fillStyle = filled(i) ? theme.text : theme.surface; ctx.fill(); ctx.stroke();
  }
  frame(ctx, size, theme);
}

/** How many of many cells are in each square of 10 units; `top` gets the darkest shade. */
export function drawMap(ctx: CanvasRenderingContext2D, size: number, theme: Theme, map: number[], top: number) {
  const ramp = sequentialRamp(theme), at = (k: number) => (k * size) / MAP_N;
  for (let j = 0; j < MAP_N; j++) for (let i = 0; i < MAP_N; i++) { ctx.fillStyle = ramp(map[j * MAP_N + i] / top); fillCell(ctx, at(i), at(MAP_N - 1 - j), at(i + 1), at(MAP_N - j)); }
  frame(ctx, size, theme);
}
