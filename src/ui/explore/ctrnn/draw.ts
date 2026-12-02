// Canvas helpers shared by the CTRNN explorables' figures.

import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import type { Theme } from '../../theme';

export const BASIN_SLOTS = [2, 3, 4, 6, 7];
export const PAD = { l: 50, r: 12, t: 10, b: 34 };

export function frame(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, x: ReturnType<typeof linear>, y: ReturnType<typeof linear>, xr: [number, number], yr: [number, number], xLabel: string, yLabel: string) {
  ctx.fillStyle = theme.surface2;
  ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
  drawYTicks(ctx, y, PAD.l - 4, niceTicks(yr[0], yr[1], 5), theme.grid, theme.muted, PAD.l, w - PAD.r);
  drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(xr[0], xr[1], 6), theme.axis, theme.muted, xLabel);
  ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.translate(11, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(yLabel, 0, 0); ctx.restore();
}

export function polyline(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  ctx.beginPath();
  pts.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
}

export function dot(ctx: CanvasRenderingContext2D, px: number, py: number, r: number, fill: string | null, stroke: string) {
  ctx.beginPath(); ctx.arc(px, py, r, 0, 2 * Math.PI);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();
}
