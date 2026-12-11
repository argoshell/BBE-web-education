// Drawing helpers shared by the Ashby pages: arrow-heads and variables against time.

import { linear } from '../../plot';
import type { Theme } from '../../theme';
import { frame, PAD, polyline } from '../ctrnn/draw';

type Ctx = CanvasRenderingContext2D;
export type Scale = ReturnType<typeof linear>;

export function arrowHead(ctx: Ctx, ax: number, ay: number, bx: number, by: number, color: string, size = 8) {
  const g = Math.atan2(by - ay, bx - ax);
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(bx, by);
  ctx.lineTo(bx - size * Math.cos(g - 0.4), by - size * Math.sin(g - 0.4)); ctx.lineTo(bx - size * Math.cos(g + 0.4), by - size * Math.sin(g + 0.4)); ctx.closePath(); ctx.fill();
}

export interface Trace { t: number[]; v: number[]; color: string; width?: number; dash?: number[]; scale?: number }
export interface TraceOptions {
  yLabel: string;
  xLabel?: string;
  /** Shaded ranges of the vertical axis, for limits. */
  bands?: { from: number; to: number; color: string }[];
  /** Horizontal reference lines. */
  marks?: { at: number; color: string; dash?: number[] }[];
}

/** Variables against time over [t0, t1], oldest on the left. */
export function drawTraces(ctx: Ctx, theme: Theme, w: number, h: number, tr: [number, number], yr: [number, number], traces: Trace[], o: TraceOptions) {
  const x = linear(tr[0], tr[1], PAD.l, w - PAD.r), y = linear(yr[0], yr[1], h - PAD.b, PAD.t);
  frame(ctx, theme, w, h, x, y, [Math.ceil(tr[0]), Math.floor(tr[1])], yr, o.xLabel ?? 'time', o.yLabel);
  ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
  for (const b of o.bands ?? []) { ctx.fillStyle = b.color; ctx.fillRect(PAD.l, y(b.to), w - PAD.l - PAD.r, y(b.from) - y(b.to)); }
  for (const m of o.marks ?? []) { ctx.strokeStyle = m.color; ctx.lineWidth = 1; ctx.setLineDash(m.dash ?? []); ctx.beginPath(); ctx.moveTo(PAD.l, y(m.at)); ctx.lineTo(w - PAD.r, y(m.at)); ctx.stroke(); ctx.setLineDash([]); }
  for (const s of traces) {
    ctx.strokeStyle = s.color; ctx.lineWidth = s.width ?? 2; ctx.setLineDash(s.dash ?? []);
    polyline(ctx, s.t.map((t, k): [number, number] => [x(t), y(s.v[k] * (s.scale ?? 1))])); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}
