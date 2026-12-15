// Views for the Beer & Williams (2015) lab: the agent and the falling circle, and maps over time and object size
// (specific information, its gain and transfer) with the moments each pair of rays first meets the object.

import { useRef, useState } from 'react';
import type { Recording } from '../../../sim/core/recording';
import { AGENT_TOP, RAYS } from '../../../sim/agents/infodyn/model';
import { MaxRayLength, VisualAngle } from '../../../sim/agents/visual/body';
import { useCanvas } from '../../hooks/useCanvas';
import { drawXAxis, drawYTicks, fmt, linear, niceTicks } from '../../plot';
import { sequentialRamp, useTheme, withAlpha } from '../../theme';

const R = AGENT_TOP;

export function InfoArena({ rec, idx, cue }: { rec: Recording; idx: number; cue: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas((w) => Math.min(320, Math.round(w * 0.62)), (ctx, w, h) => {
    const ch = rec.channels, i = Math.min(idx, rec.t.length - 1);
    // world: x in [-110, 110] around the drop line, y from below the agent to above the start
    const top = R + MaxRayLength + 2 * 50 + 6, bottom = -R - 6, W = 300, H = top - bottom;
    const s = Math.min(w / W, h / H), ox = w / 2, oy = (h - H * s) / 2;
    const X = (x: number) => ox + x * s, Y = (y: number) => oy + (top - y) * s;
    ctx.fillStyle = theme.surface2;
    ctx.fillRect(0, 0, w, h);
    // the drop line
    ctx.strokeStyle = theme.grid;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(X(0) + 0.5, Y(top)); ctx.lineTo(X(0) + 0.5, Y(bottom)); ctx.stroke();
    ctx.setLineDash([]);
    const ax = ch.x[i], z = ch.objSize[i], stage = ch.stage[i], low = ch.gap[i] + R;
    for (let j = 0; j < RAYS; j++) {
      const th = -VisualAngle / 2 + (j * VisualAngle) / (RAYS - 1), act = ch[`s${j + 1}`][i];
      const len = MaxRayLength * (1 - act);
      const x1 = ax + R * Math.sin(th), y1 = R * Math.cos(th);
      ctx.strokeStyle = act > 0 ? theme.text : withAlpha(theme.muted, 0.45);
      ctx.lineWidth = act > 0 ? 1.4 : 0.8;
      ctx.beginPath(); ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x1 + len * Math.sin(th)), Y(y1 + len * Math.cos(th))); ctx.stroke();
    }
    const color = stage === 0 ? theme.series[0] : theme.series[1];
    ctx.beginPath();
    ctx.arc(X(0), Y(low + z), z * s, 0, 2 * Math.PI);
    ctx.fillStyle = withAlpha(color, 0.25);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(X(ax), Y(0), R * s, 0, 2 * Math.PI);
    ctx.fillStyle = theme.text2;
    ctx.fill();
    ctx.fillStyle = theme.text2;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(stage === 0 ? `Cue: radius ${fmt(z, 1)}` : `Probe: radius ${fmt(z, 1)}`, 8, 8);
    if (stage === 1) {
      ctx.fillText('cue was', 8, 26);
      ctx.beginPath();
      ctx.arc(8 + 58 + cue * s, 26 + cue * s, cue * s, 0, 2 * Math.PI);
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = theme.series[0];
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [rec, idx, cue, theme]);
  return <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label="The agent, its seven rays and the falling circle" /></div>;
}

export interface MapCurve { label: string; t: number[]; size: number[]; color: string }

interface MapProps {
  /** values[k][m]: sample k (time t[k]), size m (sizes[m]); in [0, 1]. */
  values: ArrayLike<number>[];
  t: ArrayLike<number>;
  sizes: number[];
  sizeLabel: string;
  valueLabel: string;
  curves?: MapCurve[];
  marker?: number;
  height?: number;
  onClickTime?: (t: number) => void;
}

const L = 46, RT = 10, TOP = 8, AX = 32;

/** A map over time (across) and object size (up) of a quantity in [0, 1], with curves of events drawn over it. */
export function TimeSizeMap({ values, t, sizes, sizeLabel, valueLabel, curves = [], marker, height = 230, onClickTime }: MapProps) {
  const theme = useTheme();
  const [hover, setHover] = useState<{ k: number; m: number; px: number; py: number } | null>(null);
  const geom = useRef({ w: 0 });
  const T = t.length, M = sizes.length;
  const scales = (w: number) => ({
    x: linear(t[0], t[T - 1], L, w - RT),
    y: linear(sizes[0], sizes[M - 1], height - AX, TOP),
  });
  const { boxRef, canvasRef, width } = useCanvas(height, (ctx, w) => {
    geom.current.w = w;
    const { x, y } = scales(w), color = sequentialRamp(theme);
    const cw = (w - L - RT) / Math.max(1, T - 1), chh = (height - AX - TOP) / Math.max(1, M - 1);
    for (let k = 0; k < T; k++)
      for (let m = 0; m < M; m++) {
        ctx.fillStyle = color(values[k][m]);
        ctx.fillRect(Math.floor(x(t[k]) - cw / 2), Math.floor(y(sizes[m]) - chh / 2), Math.ceil(cw) + 1, Math.ceil(chh) + 1);
      }
    ctx.clearRect(0, 0, L, height);
    ctx.clearRect(w - RT, 0, RT, height);
    ctx.clearRect(0, height - AX, w, AX);
    ctx.clearRect(0, 0, w, TOP);
    drawXAxis(ctx, x, height - AX, L, w - RT, niceTicks(t[0], t[T - 1], 7), theme.axis, theme.muted, 'time');
    drawYTicks(ctx, y, L - 4, niceTicks(sizes[0], sizes[M - 1], 4), 'transparent', theme.muted, L, L);
    ctx.save();
    ctx.translate(10, (height - AX) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = theme.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(sizeLabel, 0, 0);
    ctx.restore();
    for (const c of curves) {
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      c.t.forEach((tt, i) => { const px = x(tt), py = y(c.size[i]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      ctx.stroke();
    }
    if (marker !== undefined && marker >= t[0] && marker <= t[T - 1]) {
      ctx.strokeStyle = theme.text;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(Math.round(x(marker)) + 0.5, TOP); ctx.lineTo(Math.round(x(marker)) + 0.5, height - AX); ctx.stroke();
    }
  }, [values, t, sizes, curves, marker, theme, height, sizeLabel]);

  const at = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), { x, y } = scales(geom.current.w);
    const tv = x.invert(e.clientX - r.left), sv = y.invert(e.clientY - r.top);
    let k = 0, m = 0;
    for (let i = 1; i < T; i++) if (Math.abs(t[i] - tv) < Math.abs(t[k] - tv)) k = i;
    for (let i = 1; i < M; i++) if (Math.abs(sizes[i] - sv) < Math.abs(sizes[m] - sv)) m = i;
    return { k, m, px: e.clientX - r.left, py: e.clientY - r.top };
  };

  return (
    <div>
      {curves.length > 0 && (
        <div className="legend" style={{ marginBottom: 4 }}>
          {curves.map((c) => (
            <span key={c.label} className="chip">
              <svg width="18" height="8" aria-hidden><line x1="1" y1="4" x2="17" y2="4" stroke={c.color} strokeWidth={2} /></svg>{c.label}
            </span>
          ))}
        </div>
      )}
      <div ref={boxRef} className="canvas-box">
        <canvas ref={canvasRef} role="img" aria-label={`${valueLabel} by time and ${sizeLabel}`} style={{ cursor: onClickTime ? 'pointer' : 'crosshair' }}
          onMouseMove={(e) => setHover(at(e))} onMouseLeave={() => setHover(null)} onClick={(e) => onClickTime?.(t[at(e).k])} />
        {hover && (
          <div className="tooltip num" style={{ left: Math.min(hover.px + 12, width - 170), top: 8 }}>
            <div>time {fmt(t[hover.k], 1)}, {sizeLabel} {fmt(sizes[hover.m], 1)}</div>
            <div>{valueLabel}: {fmt(values[hover.k][hover.m], 3)}</div>
          </div>
        )}
      </div>
    </div>
  );
}

interface JointProps {
  /** Stimulus values (across) and each one's observed value (up, in [0, 1]). */
  xs: number[];
  ys: number[];
  /** density[cell][x]: p(x, cell) on a fine grid of cells over [0, 1] (row 0 at the bottom). */
  density: Float64Array[];
  xLabel: string;
  yLabel: string;
  height?: number;
}

/** A joint distribution of a stimulus and an observable as shading, with the observed values as a curve (paper Figure 8C). */
export function JointView({ xs, ys, density, xLabel, yLabel, height = 230 }: JointProps) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w) => {
    const F = density.length, N = xs.length, color = sequentialRamp(theme), dx = (xs[N - 1] - xs[0]) / Math.max(1, N - 1);
    const x = linear(xs[0] - dx / 2, xs[N - 1] + dx / 2, L, w - RT), y = linear(0, 1, height - AX, TOP);
    let max = 0;
    for (const row of density) for (const v of row) max = Math.max(max, v);
    const cw = (w - L - RT) / N, chh = (height - AX - TOP) / F;
    for (let f = 0; f < F; f++)
      for (let i = 0; i < N; i++) {
        const v = density[f][i];
        if (!(v > 0)) continue;
        ctx.fillStyle = color(Math.sqrt(v / max));
        ctx.fillRect(Math.floor(x(xs[i]) - cw / 2), Math.floor(height - AX - (f + 1) * chh), Math.ceil(cw) + 1, Math.ceil(chh) + 1);
      }
    drawXAxis(ctx, x, height - AX, L, w - RT, niceTicks(xs[0], xs[xs.length - 1], 5), theme.axis, theme.muted, xLabel);
    drawYTicks(ctx, y, L - 4, niceTicks(0, 1, 5), theme.grid, theme.muted, L, w - RT);
    ctx.save();
    ctx.translate(10, (height - AX) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = theme.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(yLabel, 0, 0);
    ctx.restore();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    xs.forEach((xv, i) => { const px = x(xv), py = y(ys[i]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.stroke();
  }, [xs, ys, density, theme, height, xLabel, yLabel]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`${yLabel} against ${xLabel}, with the estimated joint distribution shaded`} /></div>;
}
