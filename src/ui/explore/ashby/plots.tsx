// A field in a plane that the reader fills by clicking, shared by the Ashby pages.

import { useRef } from 'react';
import { useCanvas } from '../../hooks/useCanvas';
import { linear } from '../../plot';
import { useTheme, withAlpha, type Theme } from '../../theme';
import { dot, frame, PAD, polyline } from '../ctrnn/draw';
import { arrowHead, type Scale } from './plotDraw';

type Ctx = CanvasRenderingContext2D;

export interface PlaneLine { line: number[][]; kind: 'stay' | 'leave' | 'plain' }

/**
 * A field in a plane. Lines of behaviour are drawn with an arrow-head a little way along; `faint` lines fill in the
 * field behind the reader's own. Clicking reports the state under the pointer, in the units of the axes.
 */
export function FieldPlane({ lines, faint = [], starts = [], marker, xr, yr, xLabel, yLabel, unit = [1, 1], onPick, overlay, label, height }: {
  lines: PlaneLine[]; faint?: PlaneLine[]; starts?: [number, number][]; marker?: [number, number] | null;
  xr: [number, number]; yr: [number, number]; xLabel: string; yLabel: string;
  /** Multiplies each state variable to give the axis units (for example radians to degrees). */
  unit?: [number, number];
  /** A click inside the plot, in axis units, with the plot's scales (for snapping to things drawn in it). */
  onPick?: (x: number, y: number, scale: { x: Scale; y: Scale }) => void;
  /** Drawn under the lines, inside the plot: limits, guide lines. */
  overlay?: (ctx: Ctx, x: Scale, y: Scale, theme: Theme) => void;
  label: string; height?: number | ((w: number) => number);
}) {
  const theme = useTheme();
  const scale = useRef<{ x: Scale; y: Scale } | null>(null);
  const { boxRef, canvasRef } = useCanvas(height ?? ((w) => Math.min(360, Math.max(250, w * 0.7))), (ctx, w, h) => {
    const x = linear(xr[0], xr[1], PAD.l, w - PAD.r), y = linear(yr[0], yr[1], h - PAD.b, PAD.t);
    scale.current = { x, y };
    frame(ctx, theme, w, h, x, y, xr, yr, xLabel, yLabel);
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1;
    if (xr[0] < 0 && xr[1] > 0) { ctx.beginPath(); ctx.moveTo(x(0), PAD.t); ctx.lineTo(x(0), h - PAD.b); ctx.stroke(); }
    if (yr[0] < 0 && yr[1] > 0) { ctx.beginPath(); ctx.moveTo(PAD.l, y(0)); ctx.lineTo(w - PAD.r, y(0)); ctx.stroke(); }
    overlay?.(ctx, x, y, theme);
    const color = (l: PlaneLine) => (l.kind === 'stay' ? theme.series[2] : l.kind === 'leave' ? theme.series[7] : theme.text);
    const draw = (l: PlaneLine, alpha: number, width: number) => {
      const pts = l.line.map((s): [number, number] => [x(s[0] * unit[0]), y(s[1] * unit[1])]), c = withAlpha(color(l), alpha);
      ctx.strokeStyle = c; ctx.lineWidth = width; polyline(ctx, pts); ctx.stroke();
      // The arrow-head goes where the point has moved about 30 px from its start
      let k = 1, far = 0;
      for (; k < pts.length - 1 && far < 30; k++) far += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      if (pts.length > 2 && far >= 8) arrowHead(ctx, pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], c);
    };
    for (const l of faint) draw(l, 0.4, 1.2);
    for (const l of lines) draw(l, 1, 2);
    for (const s of starts) dot(ctx, x(s[0]), y(s[1]), 4, theme.accent, theme.surface);
    ctx.restore();
    if (marker) dot(ctx, x(marker[0]), y(marker[1]), 6, theme.accent, theme.surface);
  }, [lines, faint, starts, marker?.[0], marker?.[1], xr[0], xr[1], yr[0], yr[1], overlay, theme]);
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label={label} style={onPick ? { cursor: 'crosshair' } : undefined}
        onClick={(e) => {
          const sc = scale.current; if (!sc || !onPick) return;
          const r = e.currentTarget.getBoundingClientRect(), px = sc.x.invert(e.clientX - r.left), py = sc.y.invert(e.clientY - r.top);
          if (px < xr[0] || px > xr[1] || py < yr[0] || py > yr[1]) return;
          onPick(px, py, sc);
        }} />
    </div>
  );
}
