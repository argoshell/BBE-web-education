// Shared views for explorables: a scrolling trace of a live circuit, play/pause controls and a small
// circuit diagram whose neurons glow with their output.

import type { ReactNode } from 'react';
import { useCanvas } from '../hooks/useCanvas';
import { drawYTicks, linear, niceTicks } from '../plot';
import { useTheme, withAlpha } from '../theme';
import { TRACE } from './trace';
import type { Live, LiveHistory } from './useLive';

export interface TraceSeries<H = LiveHistory> {
  label: string;
  color: string;
  get: (h: H) => number[];
  dashed?: boolean;
  /** Draw as a filled step (for inputs). */
  fill?: boolean;
}

/** The last `window` time units of a live circuit; "now" is at the right edge. `span` marks a stretch of time that ends now. */
export function LiveTrace<H extends { t: number[] } = LiveHistory>({ live, series, range, height = 160, yLabel, span }: { span?: number; live: { hist: H; time: number; window: number }; series: TraceSeries<H>[]; range: [number, number]; height?: number; yLabel?: string }) {
  const theme = useTheme();
  const { hist, time, window: win } = live;
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const { L, R, T, B } = TRACE;
    const x = linear(time - win, time, L, w - R), y = linear(range[0], range[1], h - B, T);
    ctx.fillStyle = theme.surface2;
    ctx.fillRect(L, T, w - L - R, h - T - B);
    drawYTicks(ctx, y, L - 4, niceTicks(range[0], range[1], 4), theme.grid, theme.muted, L, w - R);
    // Time ticks relative to now
    ctx.fillStyle = theme.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let k = 0; k <= 4; k++) {
      const tt = time - win + (win * k) / 4;
      ctx.fillText(k === 4 ? 'now' : `${(tt - time).toFixed(0)}`, x(tt), h - 6);
    }
    if (yLabel) { ctx.save(); ctx.translate(10, (T + h - B) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(yLabel, 0, 0); ctx.restore(); }
    ctx.save();
    ctx.beginPath(); ctx.rect(L, T, w - L - R, h - T - B); ctx.clip();
    for (const s of series) {
      const d = s.get(hist);
      // A series can be briefly missing while a live view switches to a circuit of a different size
      if (!d) continue;
      ctx.beginPath();
      let started = false;
      for (let k = 0; k < hist.t.length; k++) {
        if (hist.t[k] < time - win - 0.5) continue;
        const px = x(hist.t[k]), py = y(Math.max(range[0] - 1, Math.min(range[1] + 1, d[k])));
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      if (s.fill && started) {
        ctx.lineTo(x(time), y(0)); ctx.lineTo(x(Math.max(time - win, hist.t[0] ?? 0)), y(0)); ctx.closePath();
        ctx.fillStyle = withAlpha(s.color, 0.18); ctx.fill();
      } else {
        ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.setLineDash(s.dashed ? [5, 4] : []); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (span !== undefined) {
      const a = x(time - Math.min(span, win)), b = x(time), m = T + 8;
      ctx.fillStyle = withAlpha(theme.text, 0.1); ctx.fillRect(a, T, b - a, h - T - B);
      ctx.strokeStyle = theme.text; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(a, m); ctx.lineTo(b, m); ctx.moveTo(a, m - 5); ctx.lineTo(a, m + 5); ctx.moveTo(b, m - 5); ctx.lineTo(b, m + 5); ctx.stroke();
    }
    ctx.restore();
  }, [hist, time, theme, range, series, span]);
  return (
    <div>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} data-trace aria-label={`Trace of ${series.map((s) => s.label).join(', ')} over the last ${win} time units`} role="img" /></div>
      <div className="legend" style={{ marginTop: 4 }}>
        {series.map((s) => <span key={s.label} className="chip"><span className="swatch" style={{ background: s.color, opacity: s.fill ? 0.5 : 1 }} />{s.label}</span>)}
      </div>
    </div>
  );
}

export function LiveControls({ live, children }: { live: Live; children?: ReactNode }) {
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => live.setPlaying(!live.playing)} aria-label={live.playing ? 'Pause' : 'Play'}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={live.reset}>Reset</button>
      {children}
      <span className="muted small num" style={{ marginLeft: 'auto' }}>t = {live.time.toFixed(1)}</span>
    </div>
  );
}

export interface DiagramEdge { from: number; to: number; w: number }

/**
 * A circuit of up to two neurons: circles filled by their output (0..1). Each connection is drawn in the color of
 * the neuron that sends it, width by |w|. The sign is shown twice: a ⊕ or ⊖ badge on the connection, and the end
 * shape, as Chiel, Beer and Gallagher (1999) draw it: a short bar for excitatory, a filled circle for inhibitory. External inputs draw as gray arrows from the
 * left/right edge.
 */
export function CircuitDiagram({ outputs, edges, inputs = [], labels, colors, size = 220 }: {
  outputs: number[]; edges: DiagramEdge[]; inputs?: number[]; labels: string[]; colors: string[]; size?: number;
}) {
  const theme = useTheme();
  // Leave room above the neurons only when there are self-loops to draw there
  const loops = edges.some((e) => e.from === e.to && e.w !== 0);
  const top = loops ? 0 : 34;
  const n = outputs.length, H = (n === 1 ? 120 : 130) - top, W = size;
  const pos = n === 1 ? [[W / 2, 70 - top]] : [[W * 0.3, 75 - top], [W * 0.7, 75 - top]];
  const R = 22;
  const stroke = (w: number) => Math.min(5, 1 + Math.abs(w) * 0.45);
  const ink = theme.text2;
  // Connection ends: a short bar for excitatory, a filled circle for inhibitory
  const head = (x: number, y: number, ang: number, w: number, c: string) => w < 0
    ? <circle cx={x} cy={y} r={4.5} fill={c} />
    : <path d={`M${x + 7 * Math.sin(ang)},${y - 7 * Math.cos(ang)} L${x - 7 * Math.sin(ang)},${y + 7 * Math.cos(ang)}`} stroke={c} strokeWidth={4.5} strokeLinecap="butt" />;
  // External inputs are not connections between neurons: plain arrowheads
  const arrow = (x: number, y: number, ang: number) =>
    <path d={`M${x},${y} l${-9 * Math.cos(ang - 0.45)},${-9 * Math.sin(ang - 0.45)} M${x},${y} l${-9 * Math.cos(ang + 0.45)},${-9 * Math.sin(ang + 0.45)}`} stroke={ink} strokeWidth={2} fill="none" />;
  const badge = (x: number, y: number, w: number, c: string) => (
    <g data-badge>
      <circle cx={x} cy={y} r={6.5} fill={theme.surface} stroke={c} strokeWidth={1.3} />
      <path d={w >= 0 ? `M${x - 3.5},${y} h7 M${x},${y - 3.5} v7` : `M${x - 3.5},${y} h7`} stroke={c} strokeWidth={1.6} />
    </g>
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W, display: 'block', margin: '0 auto' }} role="img"
      aria-label={`Circuit: ${edges.filter((e) => e.w !== 0).map((e) => `${labels[e.from]} ${e.w > 0 ? 'excites' : 'inhibits'} ${e.from === e.to ? 'itself' : labels[e.to]} (weight ${e.w.toFixed(1)})`).join('; ') || 'no connections'}`}>
      {edges.filter((e) => e.w !== 0).map((e, k) => {
        const [x1, y1] = pos[e.from], [x2, y2] = pos[e.to];
        const col = colors[e.from];
        if (e.from === e.to) {
          // Self-loop above the neuron; it starts and ends just outside the circle so the end symbol stays visible
          const at = (deg: number, r: number): [number, number] => [x1 + r * Math.cos((deg * Math.PI) / 180), y1 + r * Math.sin((deg * Math.PI) / 180)];
          const [sx, sy] = at(-115, R + 1), [ex, ey] = at(-65, R + 6);
          const c1x = x1 - 36, c1y = y1 - 72, c2x = x1 + 36, c2y = y1 - 72;
          // Midpoint of the cubic Bezier for the badge
          const bx = 0.125 * sx + 0.375 * c1x + 0.375 * c2x + 0.125 * ex, by = 0.125 * sy + 0.375 * c1y + 0.375 * c2y + 0.125 * ey;
          return <g key={k} data-edge={`${e.from}-${e.to}`}><path d={`M${sx},${sy} C${c1x},${c1y} ${c2x},${c2y} ${ex},${ey}`} fill="none" stroke={col} strokeWidth={stroke(e.w)} opacity={0.85} />{head(ex, ey, Math.atan2(ey - c2y, ex - c2x), e.w, col)}{badge(bx, by, e.w, col)}</g>;
        }
        // Curved connections between the two neurons: 1->2 above, 2->1 below. Both ends sit just outside the circles.
        const up = e.from < e.to ? -1 : 1;
        const mx = (x1 + x2) / 2, my = y1 + up * 34;
        const onCircle = (cx: number, cy: number, r: number): [number, number] => { const d = Math.hypot(mx - cx, my - cy); return [cx + (r * (mx - cx)) / d, cy + (r * (my - cy)) / d]; };
        const [sx, sy] = onCircle(x1, y1, R + 1), [ex, ey] = onCircle(x2, y2, R + 6);
        const ang = Math.atan2(ey - my, ex - mx);
        const bx = 0.25 * sx + 0.5 * mx + 0.25 * ex, by = 0.25 * sy + 0.5 * my + 0.25 * ey;
        return <g key={k} data-edge={`${e.from}-${e.to}`}><path d={`M${sx},${sy} Q${mx},${my} ${ex},${ey}`} fill="none" stroke={col} strokeWidth={stroke(e.w)} opacity={0.85} />{head(ex, ey, ang, e.w, col)}{badge(bx, by, e.w, col)}</g>;
      })}
      {inputs.map((I, i) => (I === 0 ? null : (
        <g key={`in${i}`}>
          <line x1={i === 0 ? 4 : W - 4} y1={pos[i][1]} x2={pos[i][0] + (i === 0 ? -R - 2 : R + 2)} y2={pos[i][1]} stroke={theme.text2} strokeWidth={stroke(I)} />
          {arrow(pos[i][0] + (i === 0 ? -R - 2 : R + 2), pos[i][1], i === 0 ? 0 : Math.PI)}
        </g>
      )))}
      {outputs.map((o, i) => (
        <g key={i}>
          <circle cx={pos[i][0]} cy={pos[i][1]} r={R} fill={withAlpha(colors[i], 0.08 + 0.92 * Math.max(0, Math.min(1, o)))} stroke={colors[i]} strokeWidth={2} />
          <text x={pos[i][0]} y={pos[i][1] + R + 16} textAnchor="middle" fontSize={12} fill={theme.text2}>{labels[i]}</text>
          <text x={pos[i][0]} y={pos[i][1] + 4} textAnchor="middle" fontSize={11} fill={o > 0.55 ? theme.surface : theme.text} className="num">{o.toFixed(2)}</text>
        </g>
      ))}
    </svg>
  );
}

/** Key for the connection symbols used by CircuitDiagram. */
export function SignKey() {
  return <span className="xp-signkey"><span>⊕ ▮ excitatory</span><span>⊖ ● inhibitory</span><span>thicker = stronger</span><span>colored by the sending neuron</span></span>;
}
