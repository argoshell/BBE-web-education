// The plot frame the sandbox's canvases share: margins, scales, axes with ticks, and clipping to the plot.

import { drawXAxis, drawYTicks, linear, niceTicks, type Scale } from '../plot';
import type { Theme } from '../theme';

export interface Frame { x: Scale; y: Scale; left: number; right: number; top: number; bottom: number }

export interface Margins { l?: number; r?: number; t?: number; b?: number }

/** Scales for a plot of the given size and ranges (the same call gives a pointer handler the scales that were drawn). */
export function frameOf(w: number, h: number, xr: [number, number], yr: [number, number], m: Margins = {}): Frame {
  const left = m.l ?? 46, right = w - (m.r ?? 10), top = m.t ?? 18, bottom = h - (m.b ?? 34);
  return { x: linear(xr[0], xr[1], left, right), y: linear(yr[0], yr[1], bottom, top), left, right, top, bottom };
}

export function drawFrame(ctx: CanvasRenderingContext2D, f: Frame, theme: Theme, o: { xLabel?: string; yLabel?: string; xTicks?: number; yTicks?: number } = {}): void {
  const xr: [number, number] = [f.x.invert(f.left), f.x.invert(f.right)], yr: [number, number] = [f.y.invert(f.bottom), f.y.invert(f.top)];
  const inside = (r: [number, number]) => (v: number) => v >= Math.min(r[0], r[1]) - 1e-9 * Math.abs(r[1] - r[0]) && v <= Math.max(r[0], r[1]) + 1e-9 * Math.abs(r[1] - r[0]);
  drawYTicks(ctx, f.y, f.left - 6, niceTicks(yr[0], yr[1], o.yTicks ?? Math.max(2, Math.round((f.bottom - f.top) / 45))).filter(inside(yr)), theme.grid, theme.muted, f.left, f.right);
  drawXAxis(ctx, f.x, f.bottom, f.left, f.right, niceTicks(xr[0], xr[1], o.xTicks ?? Math.max(2, Math.round((f.right - f.left) / 80))).filter(inside(xr)), theme.axis, theme.muted, o.xLabel);
  if (o.yLabel) {
    ctx.fillStyle = theme.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(o.yLabel, 4, f.top - 6);
  }
}

/** Draw inside the plot only. */
export function clipped(ctx: CanvasRenderingContext2D, f: Frame, draw: () => void): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(f.left, f.top, f.right - f.left, f.bottom - f.top);
  ctx.clip();
  draw();
  ctx.restore();
}

/** A polyline through (xs[k], ys[k]) for k in [from, to), broken where a value is not finite. */
export function polyline(ctx: CanvasRenderingContext2D, f: Frame, xs: ArrayLike<number>, ys: ArrayLike<number>, from = 0, to = xs.length): void {
  ctx.beginPath();
  let pen = false;
  for (let k = from; k < to; k++) {
    const x = xs[k], y = ys[k];
    if (!(Math.abs(x) < 1e12 && Math.abs(y) < 1e12)) { pen = false; continue; }
    if (pen) ctx.lineTo(f.x(x), f.y(y)); else { ctx.moveTo(f.x(x), f.y(y)); pen = true; }
  }
  ctx.stroke();
}

/** Where a pointer is in the plot's own numbers, or null outside it. */
export function pointerIn(e: { clientX: number; clientY: number; currentTarget: Element }, f: Frame, slack = 4): { x: number; y: number; px: number; py: number } | null {
  const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  if (px < f.left - slack || px > f.right + slack || py < f.top - slack || py > f.bottom + slack) return null;
  return { x: f.x.invert(px), y: f.y.invert(py), px, py };
}

/** A mark for an equilibrium: filled where it attracts, open where it repels, half and half for a saddle. */
export function drawPoint(ctx: CanvasRenderingContext2D, x: number, y: number, kind: 'stable' | 'unstable' | 'saddle' | 'nonhyperbolic', theme: Theme, r = 4.5): void {
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = theme.text;
  ctx.fillStyle = kind === 'stable' ? theme.text : theme.surface;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  if (kind === 'saddle' || kind === 'nonhyperbolic') {
    ctx.fillStyle = kind === 'saddle' ? theme.text : theme.muted;
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI / 2, (3 * Math.PI) / 2);
    ctx.fill();
  }
}
