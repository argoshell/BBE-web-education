// Lagged mutual information within one run: how much each channel tells about a target
// variable at a time offset. A peak at a positive lag means the channel anticipates the
// target (its present predicts the target's future); a negative lag means it echoes it.

import { useMemo, useRef, useState } from 'react';
import { Busy } from '../components/Busy';
import { useJob } from '../hooks/useJob';
import type { Recording } from '../../sim/core/recording';
import { LineChart } from '../components/LineChart';
import { useCanvas } from '../hooks/useCanvas';
import { drawXAxis, fmt, linear, niceTicks } from '../plot';
import { sequentialColor, sequentialRamp, useTheme } from '../theme';

export interface LagChannel {
  key: string;
  label: string;
  color?: string;
}

interface Props {
  rec: Recording;
  channels: LagChannel[];
  targets: LagChannel[];
  /** Samples before this time are ignored (transient). */
  fromTime: number;
}

const LEFT = 92, RIGHT = 12, AXIS = 30, ROW = 18;

export function LaggedInfoPanel({ rec, channels, targets, fromTime }: Props) {
  const theme = useTheme();
  const [targetSel, setTarget] = useState(targets[0].key);
  // The page can swap in other targets (another architecture): fall back to the first
  const target = targets.some((t) => t.key === targetSel) ? targetSel : targets[0].key;
  const [maxLag, setMaxLag] = useState(20);
  const [bins, setBins] = useState(8);
  const [sel, setSel] = useState(channels[0]?.key);
  const [hover, setHover] = useState<{ r: number; c: number; px: number; py: number } | null>(null);
  const geom = useRef({ w: 0 });
  const dt = rec.t.length > 1 ? rec.t[1] - rec.t[0] : 1;
  const from = Math.max(0, Math.round(fromTime / dt));

  // Lags are cheap to list; the information itself is computed in a background worker
  const lags = useMemo(() => {
    const steps = Math.max(1, Math.round(maxLag / dt));
    const stride = Math.max(1, Math.round((2 * steps) / 80));
    // Multiples of the stride on both sides, so that lag 0 is always one of them
    const k = Math.floor(steps / stride);
    return Array.from({ length: 2 * k + 1 }, (_, i) => (i - k) * stride);
  }, [maxLag, dt]);
  const lagTimes = useMemo(() => Float64Array.from(lags, (l) => l * dt), [lags, dt]);
  // Keyed on the channel keys: pages pass a new channels array on every render
  const keyList = channels.map((c) => c.key).join('\n');
  // Labels and colors too, for the redraw
  const rowList = channels.map((c) => `${c.key}|${c.label}|${c.color}`).join('\n');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const keys = useMemo(() => channels.map((c) => c.key), [keyList]);
  const job = useJob('info.lagged', useMemo(() => ({ keys, target, lags, bins, from }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rec, keys, target, lags, bins, from]), { context: rec.channels });
  // A result for other channels or lags (still held while the new one computes) would not match the rows drawn
  const fits = job.value !== undefined && job.value.rows.length === channels.length
    && job.value.rows.every((row) => row.length === lagTimes.length);
  const blank = useMemo(() => keys.map(() => new Float64Array(lagTimes.length)), [keys, lagTimes]);
  const rows = fits ? job.value!.rows : blank;
  const hT = fits ? job.value!.hT : NaN;

  const H = channels.length * ROW + AXIS;
  const { boxRef, canvasRef, width } = useCanvas(H, (ctx, w) => {
    geom.current.w = w;
    const cols = lagTimes.length, cw = (w - LEFT - RIGHT) / cols;
    const ramp = sequentialRamp(theme);
    rows.forEach((row, r) => {
      const ch = channels[r];
      if (!ch) return;
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = ramp(hT > 0 ? row[c] / hT : 0);
        ctx.fillRect(LEFT + c * cw, r * ROW, cw + 0.6, ROW - 1);
      }
      // Mark the peak
      let best = 0;
      for (let c = 1; c < cols; c++) if (row[c] > row[best]) best = c;
      // Ink on a surface-colored halo: visible on both ends of the ramp, and not a neuron color
      if (fits) {
        const bx = LEFT + best * cw + cw / 2;
        ctx.fillStyle = theme.surface;
        ctx.fillRect(bx - 2.5, r * ROW + 2, 5, ROW - 5);
        ctx.fillStyle = theme.text;
        ctx.fillRect(bx - 1.5, r * ROW + 3, 3, ROW - 7);
      }
      ctx.fillStyle = ch.color ?? theme.text2;
      ctx.fillRect(4, r * ROW + 5, 8, 8);
      ctx.fillStyle = ch.key === sel ? theme.text : theme.text2;
      ctx.font = `${ch.key === sel ? '600 ' : ''}11px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch.label, 16, r * ROW + ROW / 2);
    });
    const x = linear(lagTimes[0], lagTimes[cols - 1], LEFT, w - RIGHT);
    ctx.strokeStyle = theme.axis;
    ctx.beginPath();
    ctx.moveTo(Math.round(x(0)) + 0.5, 0);
    ctx.lineTo(Math.round(x(0)) + 0.5, H - AXIS);
    ctx.stroke();
    drawXAxis(ctx, x, H - AXIS + 2, LEFT, w - RIGHT, niceTicks(lagTimes[0], lagTimes[cols - 1], 8), theme.axis, theme.muted, 'lag (time units; + = channel leads target)');
  }, [rows, lagTimes, hT, theme, rowList, sel]);

  const cellAt = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rct = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rct.left, py = e.clientY - rct.top;
    const r = Math.floor(py / ROW), c = Math.floor(((px - LEFT) / (geom.current.w - LEFT - RIGHT)) * lagTimes.length);
    return r >= 0 && r < channels.length && c >= 0 && c < lagTimes.length ? { r, c, px, py } : null;
  };
  const si = Math.max(0, channels.findIndex((c) => c.key === sel));
  const peak = (row: Float64Array) => { let b = 0; for (let c = 1; c < row.length; c++) if (row[c] > row[b]) b = c; return b; };
  const targetLabel = targets.find((t) => t.key === target)?.label ?? target;

  return (
    <div>
      <div className="inline small" style={{ marginBottom: 8 }}>
        <span className="muted">information about</span>
        <select aria-label="Target variable" value={target} onChange={(e) => setTarget(e.target.value)}>{targets.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
        <span className="muted">lags ±</span>
        <select aria-label="Largest lag" value={maxLag} onChange={(e) => setMaxLag(Number(e.target.value))}>{[5, 10, 20, 40, 80].map((v) => <option key={v} value={v}>{v}</option>)}</select>
        <span className="muted">bins</span>
        <select aria-label="Number of bins" value={bins} onChange={(e) => setBins(Number(e.target.value))}>{[2, 4, 8, 16].map((v) => <option key={v} value={v}>{v}</option>)}</select>
        <span className="muted">equal-count bins · samples after t = {fmt(fromTime, 0)} · H(target) = {fmt(hT, 2)} bits</span>
        <Busy pending={job.pending} label={job.value ? 'updating…' : 'computing…'} />
      </div>
      <div className="legend" style={{ marginBottom: 4 }}>
        <span className="chip"><span className="swatch" style={{ width: 40, background: `linear-gradient(90deg, ${sequentialColor(theme, 0)}, ${sequentialColor(theme, 1)})`, border: `1px solid ${theme.axis}` }} />I(channel(t); target(t + lag)) from 0 to H(target)</span>
        <span className="chip"><span className="swatch" style={{ width: 3, background: theme.text }} />peak lag</span>
        <span className="muted small">click a row for detail</span>
      </div>
      <div ref={boxRef} className="canvas-box" style={{ opacity: job.pending ? 0.55 : 1, transition: 'opacity 0.2s' }}>
        <canvas ref={canvasRef} style={{ cursor: 'pointer' }} role="img"
          aria-label={`Information each channel carries about ${targetLabel}, by lag`}
          onMouseMove={(e) => setHover(cellAt(e))} onMouseLeave={() => setHover(null)}
          onClick={(e) => { const c = cellAt(e); if (c) setSel(channels[c.r].key); }} />
        {hover && channels[hover.r] && rows[hover.r] && hover.c < lagTimes.length && (
          <div className="tooltip num" style={{ left: Math.min(hover.px + 12, width - 240), top: hover.py + 12 }}>
            {channels[hover.r].label} → {targetLabel}, lag {fmt(lagTimes[hover.c], 2)}<br />
            {fmt(rows[hover.r][hover.c], 3)} bits · peak {fmt(rows[hover.r][peak(rows[hover.r])], 3)} at lag {fmt(lagTimes[peak(rows[hover.r])], 2)}
          </div>
        )}
      </div>
      {channels[si] && (
        <div style={{ marginTop: 10 }}>
          <LineChart x={lagTimes} xLabel="lag" yLabel="bits" marker={0} height={170} yRange={[0, Math.max(Number.isFinite(hT) ? hT : 0, 0.05) * 1.05]}
            series={[{ label: `${channels[si].label} about ${targetLabel}`, values: rows[si], color: channels[si].color ?? theme.text }]} />
        </div>
      )}
      <p className="small muted" style={{ marginTop: 6 }}>
        Pooled over time within one run (the run is treated as samples from its attractor), with equal-count bins.
        On a periodic attractor everything is eventually predictable from everything, so look at where the peaks are and how sharp they are.
      </p>
    </div>
  );
}

/** Collapsible card that computes the lagged-information view only when opened. */
export function LaggedInfoCard({ startOpen = false, ...props }: Props & { description: string; /** Open from the start (a lab view of its own). */ startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className="card">
      <div className="card-head">
        <h2>Information</h2>
        <span className="muted small">which neurons carry information about the body or each other, and with what lead or lag</span>
        <div className="spacer" />
        <button className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Analyze'}</button>
      </div>
      {open ? <LaggedInfoPanel {...props} /> : <p className="small muted">{props.description}</p>}
    </div>
  );
}
