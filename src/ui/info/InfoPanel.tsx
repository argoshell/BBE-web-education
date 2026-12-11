// Information lens over a trial ensemble (Williams & Beer 2010; Beer & Williams 2015):
//  - heatmap: how much each channel (neuron, or a body-environment variable) tells about a
//    stimulus variable at each moment, I(S; X(t)), as a fraction of H(S)
//  - detail for two channels: I(S; A) and I(S; B) against a shuffle (chance) level,
//    specific information for each stimulus value, and the partial information decomposition
//    of I(S; A, B) into redundant, unique and synergistic parts.

import { useMemo, useRef, useState } from 'react';
import type { Binning, Ensemble } from '../../sim/analysis/information';
import { Busy, Stale } from '../components/Busy';
import { useJob } from '../hooks/useJob';
import { LineChart } from '../components/LineChart';
import { useCanvas } from '../hooks/useCanvas';
import { drawXAxis, fmt, linear, niceTicks } from '../plot';
import { sequentialColor, sequentialRamp, useTheme } from '../theme';

const LEFT = 92, RIGHT = 12, AXIS = 30;
const emptyOver = { t: new Float64Array(0), mi: [] as Float64Array[], hS: 0 };

interface Props {
  ensemble: Ensemble;
  /** Color of a channel's identity (neuron color), or undefined for ink. */
  colorOf: (key: string) => string | undefined;
  /** Current time of the single-trial explorer, drawn as a marker. */
  time?: number;
  onSeekTime?: (t: number) => void;
  /** Initial channels for the detail charts. */
  defaultPair?: [string, string];
}

export function InfoPanel({ ensemble, colorOf, time, onSeekTime, defaultPair }: Props) {
  const theme = useTheme();
  const [stimSel, setStim] = useState(0);
  // The ensemble can change to one with fewer stimulus variables or channels
  const stim = Math.min(stimSel, ensemble.stimuli.length - 1);
  const [bins, setBins] = useState(8);
  const [binning, setBinning] = useState<Binning>('width');
  const keys = ensemble.channels.map((c) => c.key);
  const [aKey, setA] = useState(defaultPair?.[0] ?? keys[1] ?? keys[0]);
  const [bKey, setB] = useState(defaultPair?.[1] ?? keys[2] ?? keys[0]);
  const a = Math.max(0, keys.indexOf(aKey)), b = Math.max(0, keys.indexOf(bKey));
  const stride = Math.max(1, Math.round(ensemble.t.length / 300));
  const opts = useMemo(() => ({ bins, binning, stride }), [bins, binning, stride]);
  const st = ensemble.stimuli[stim];

  // Computed in background workers; the ensemble is posted to each worker once (job context)
  const overJob = useJob('info.over', useMemo(() => ({ stim, opts }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ensemble, stim, opts]), { context: ensemble });
  const detailJob = useJob('info.detail', useMemo(() => ({ stim, a, b, opts }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ensemble, stim, a, b, opts]), { context: ensemble });
  // A result for an ensemble with other channels (still shown while the new one computes) would not match the rows
  const over = overJob.value && overJob.value.mi.length === ensemble.channels.length ? overJob.value : emptyOver;
  const detail = detailJob.value;
  // Label the detail charts with the stimulus and channels they were computed for (they lag while updating)
  const dArgs = detailJob.args as { stim: number; a: number; b: number } | undefined;
  const dst = ensemble.stimuli[Math.min(dArgs?.stim ?? stim, ensemble.stimuli.length - 1)];
  const [hover, setHover] = useState<{ row: number; col: number; px: number; py: number } | null>(null);
  const geom = useRef({ w: 0 });
  const rowH = 16;
  const H = ensemble.channels.length * rowH + AXIS;

  const { boxRef, canvasRef, width } = useCanvas(H, (ctx, w) => {
    geom.current.w = w;
    const cols = over.t.length;
    if (cols < 2) return;
    const cw = (w - LEFT - RIGHT) / cols;
    const ramp = sequentialRamp(theme);
    over.mi.forEach((row, r) => {
      const top = r * rowH;
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = ramp(over.hS > 0 ? row[c] / over.hS : 0);
        ctx.fillRect(LEFT + c * cw, top, cw + 0.6, rowH - 1);
      }
      const ch = ensemble.channels[r];
      const color = colorOf(ch.key);
      ctx.fillStyle = color ?? theme.text2;
      ctx.fillRect(4, top + 4, 8, 8);
      ctx.fillStyle = r === a || r === b ? theme.text : theme.text2;
      ctx.font = `${r === a || r === b ? '600 ' : ''}11px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch.label, 16, top + rowH / 2);
    });
    const x = linear(over.t[0], over.t[cols - 1], LEFT, w - RIGHT);
    drawXAxis(ctx, x, H - AXIS + 2, LEFT, w - RIGHT, niceTicks(over.t[0], over.t[cols - 1], 8), theme.axis, theme.muted, 'time');
    if (time !== undefined) {
      // Ink on a surface-colored halo: visible on both ends of the ramp, and not a neuron color
      const mx = Math.round(x(time)) + 0.5;
      for (const [color, lw] of [[theme.surface, 3.5], [theme.text, 1.5]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(mx, 0);
        ctx.lineTo(mx, H - AXIS);
        ctx.stroke();
      }
    }
  }, [over, theme, time, a, b, ensemble, colorOf]);

  const cellAt = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const row = Math.floor(py / rowH);
    const col = Math.floor(((px - LEFT) / (geom.current.w - LEFT - RIGHT)) * over.t.length);
    return row >= 0 && row < ensemble.channels.length && col >= 0 && col < over.t.length ? { row, col, px, py } : null;
  };

  const colorA = colorOf(keys[a]) ?? theme.text, colorB0 = colorOf(keys[b]) ?? theme.text;
  // Ink-colored channels get dash patterns so they never look like the (solid ink) redundancy line
  const dashA = colorA === theme.text ? [8, 3] : undefined;
  const dashB = colorB0 === theme.text || colorB0 === colorA ? [3, 3] : undefined;
  const catStyles = [{ c: theme.text }, { c: theme.text, d: [5, 3] }, { c: theme.muted }, { c: theme.muted, d: [5, 3] }];
  const chanSelect = (label: string, v: string, on: (k: string) => void) => (
    <select aria-label={label} value={v} onChange={(e) => on(e.target.value)}>{ensemble.channels.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
  );
  const hm = hover ? over.mi[hover.row]?.[hover.col] ?? 0 : 0;

  return (
    <div>
      <div className="inline small" style={{ marginBottom: 8 }}>
        <span className="muted">information about</span>
        <select aria-label="Stimulus variable" value={stim} onChange={(e) => setStim(Number(e.target.value))}>
          {ensemble.stimuli.map((s, i) => <option key={s.key} value={i}>{s.label}</option>)}
        </select>
        <span className="muted">bins</span>
        <select aria-label="Number of bins" value={bins} onChange={(e) => setBins(Number(e.target.value))}>{[2, 4, 8, 16].map((v) => <option key={v} value={v}>{v}</option>)}</select>
        <select aria-label="Binning" value={binning} onChange={(e) => setBinning(e.target.value as Binning)}>
          <option value="width">equal-width bins</option>
          <option value="quantile">equal-count bins</option>
        </select>
        <span className="muted">{ensemble.trials} trials · H(S) = {fmt(over.hS, 3)} bits</span>
        <Busy pending={overJob.pending || detailJob.pending} label={overJob.value ? 'updating…' : 'computing…'} />
      </div>

      <div className="legend" style={{ marginBottom: 4 }}>
        <span className="chip"><span className="swatch" style={{ width: 40, background: `linear-gradient(90deg, ${sequentialColor(theme, 0)}, ${sequentialColor(theme, 1)})`, border: `1px solid ${theme.axis}` }} />
          I(S; X(t)) from 0 to H(S) = all there is to know</span>
        {time !== undefined && <span className="chip"><span className="swatch" style={{ width: 3, background: theme.text }} />current time</span>}
        <span className="muted small">click a row to select it as A (shift-click: B)</span>
      </div>
      <div ref={boxRef} className="canvas-box">
        <canvas ref={canvasRef} style={{ cursor: 'pointer' }} role="img"
          aria-label={`Information about ${st.label} in each channel over time`}
          onMouseMove={(e) => setHover(cellAt(e))} onMouseLeave={() => setHover(null)}
          onClick={(e) => {
            const c = cellAt(e);
            if (!c) return;
            if (e.shiftKey) setB(keys[c.row]); else setA(keys[c.row]);
            onSeekTime?.(over.t[c.col]);
          }} />
        {hover && ensemble.channels[hover.row] && hover.col < over.t.length && (
          <div className="tooltip num" style={{ left: Math.min(hover.px + 12, width - 220), top: hover.py + 12 }}>
            {ensemble.channels[hover.row].label} at t = {fmt(over.t[hover.col], 1)}<br />
            I(S; X) = {fmt(hm, 3)} bits ({fmt((100 * hm) / Math.max(over.hS, 1e-12), 0)}% of H(S))
          </div>
        )}
      </div>

      <div className="inline small" style={{ margin: '12px 0 6px' }}>
        <span className="muted">A</span>{chanSelect('Channel A', keys[a], setA)}
        <span className="muted">B</span>{chanSelect('Channel B', keys[b], setB)}
      </div>
      {!detail || overJob.value === undefined ? <p className="small muted">Computing…</p> : (
      <Stale pending={overJob.pending || detailJob.pending}>
      <div className="row-2" style={{ gap: 16 }}>
        <div>
          <h3 style={{ marginBottom: 4 }}>Information about {st.key} in A and B</h3>
          <LineChart x={detail.t} xLabel="time" yLabel="bits" marker={time} onClickX={onSeekTime}
            yRange={[0, Math.max(over.hS, 0.05) * 1.05]}
            series={[
              { label: `A: ${ensemble.channels[a].label}`, values: over.mi[a] ?? detail.t.map(() => NaN), color: colorA, dash: dashA },
              { label: `B: ${ensemble.channels[b].label}`, values: over.mi[b] ?? detail.t.map(() => NaN), color: colorB0, dash: dashB },
            ]}
            band={{ label: 'chance level for A (95% of shuffles)', values: detail.baseline }} />
        </div>
        <div>
          <h3 style={{ marginBottom: 4 }}>Specific information in A, per {st.key}</h3>
          <LineChart x={detail.t} xLabel="time" yLabel="bits" marker={time} onClickX={onSeekTime}
            series={dst.categories.slice(0, detail.specific.length).map((cat, k) => ({ label: `I(S = ${cat}; A)`, values: detail.specific[k], color: catStyles[k % 4].c, dash: catStyles[k % 4].d }))} />
        </div>
      </div>
      <h3 style={{ margin: '12px 0 4px' }}>How A and B share information about {st.key} (partial information decomposition)</h3>
      <LineChart x={detail.t} xLabel="time" yLabel="bits" marker={time} onClickX={onSeekTime} height={180}
        series={[
          { label: 'redundant (both carry it)', values: detail.pid.redundancy, color: theme.text, width: 2.5 },
          { label: `unique to A`, values: detail.pid.uniqueA, color: colorA, dash: dashA },
          { label: `unique to B`, values: detail.pid.uniqueB, color: colorB0, dash: dashB },
          { label: 'synergistic (only together)', values: detail.pid.synergy, color: theme.muted, dash: [2, 3] },
        ]} />
      </Stale>
      )}
      <p className="small muted" style={{ marginTop: 6 }}>
        Estimates use plug-in probabilities from {ensemble.trials} trials, so small values are inflated by sampling bias. Compare against the
        shaded chance level, and try fewer bins or more trials. Specific information I(S = s; A) says how much observing A
        tells about one stimulus value; the decomposition uses Williams &amp; Beer&apos;s (2010) I<sub>min</sub> redundancy.
      </p>
    </div>
  );
}
