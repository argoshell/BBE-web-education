// The sandbox's time series: any of the model's states and auxiliary quantities against time, in one plot or a
// row each, with what each does over the second half of the run in a table.

import { useState } from 'react';
import { useCanvas } from '../hooks/useCanvas';
import { fmt } from '../plot';
import { Busy } from '../components/Busy';
import { clipped, drawFrame, frameOf, polyline } from './frame';
import { seriesOf, spanOf, tidy, type Sb } from './state';

type Window = 'all' | 'half' | 'tenth';
const ROW = 74;

export function SeriesView({ sb }: { sb: Sb }) {
  const { model, run, theme, names } = sb, n = model.states.length;
  const [picked, setPicked] = useState<string[] | null>(null);
  const [rows, setRows] = useState(false);
  const [win, setWin] = useState<Window>('all');
  const fromEntry = sb.entry?.open?.series?.filter((s) => names.includes(s));
  const shown = (picked ?? (fromEntry?.length ? fromEntry : model.states.slice(0, 8))).filter((s) => names.includes(s));
  const idx = shown.map((s) => names.indexOf(s));
  const len = run?.t.length ?? 0, from = win === 'all' ? 0 : Math.floor(len * (win === 'half' ? 0.5 : 0.9));
  const tr: [number, number] = run && len > 1 ? [run.t[from], Math.max(run.t[len - 1], run.t[from] + 1e-9)] : [0, 1];
  const height = rows ? Math.max(1, idx.length) * ROW + 40 : 300;
  const dots = model.kind === 'map' && len - from <= 400;

  const { boxRef, canvasRef, width } = useCanvas(height, (ctx, w, h) => {
    if (!run || !idx.length) return;
    const draw = (i: number, f: ReturnType<typeof frameOf>) => {
      const s = seriesOf(run, n, i);
      ctx.strokeStyle = ctx.fillStyle = sb.color(i);
      ctx.lineWidth = 1.5;
      polyline(ctx, f, run.t, s, from, len);
      if (dots) for (let k = from; k < len; k++) { ctx.beginPath(); ctx.arc(f.x(run.t[k]), f.y(s[k]), 2, 0, 2 * Math.PI); ctx.fill(); }
    };
    const marks = (f: ReturnType<typeof frameOf>) => {
      ctx.strokeStyle = theme.muted;
      ctx.lineWidth = 1;
      for (const e of run.events) { if (e.t < tr[0]) continue; const x = Math.round(f.x(e.t)) + 0.5; ctx.beginPath(); ctx.moveTo(x, f.top); ctx.lineTo(x, f.top + 5); ctx.stroke(); }
      const x = Math.round(f.x(run.t[sb.cur])) + 0.5;
      ctx.strokeStyle = theme.text2;
      ctx.beginPath(); ctx.moveTo(x, f.top); ctx.lineTo(x, f.bottom); ctx.stroke();
    };
    if (!rows) {
      const f = frameOf(w, h, tr, spanOf(idx.map((i) => seriesOf(run, n, i)), 0.06, from));
      drawFrame(ctx, f, theme, { xLabel: model.kind === 'map' ? 'step' : 'time' });
      clipped(ctx, f, () => { for (const i of idx) draw(i, f); marks(f); });
      return;
    }
    idx.forEach((i, r) => {
      const top = r * ROW + 6, f = frameOf(w, top + ROW - 12, tr, spanOf([seriesOf(run, n, i)], 0.1, from), { t: top, b: 0 });
      if (r === idx.length - 1) drawFrame(ctx, f, theme, { xLabel: model.kind === 'map' ? 'step' : 'time', yTicks: 2 });
      else {
        ctx.strokeStyle = theme.grid; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(f.left, f.bottom + 0.5); ctx.lineTo(f.right, f.bottom + 0.5); ctx.stroke();
        ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        for (const v of [f.y.invert(f.bottom - 4), f.y.invert(f.top + 4)]) ctx.fillText(fmt(v, 2), f.left - 6, f.y(v));
      }
      ctx.fillStyle = sb.color(i); ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(names[i], f.left + 4, f.top + 1);
      clipped(ctx, f, () => { draw(i, f); marks(f); });
    });
  }, [run, idx.join(), rows, win, sb.cur, theme]);

  const seek = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!run || len < 2 || (e.type === 'pointermove' && !e.buttons)) return;
    const f = frameOf(width, height, tr, [0, 1]);
    const r = e.currentTarget.getBoundingClientRect(), t = f.x.invert(e.clientX - r.left);
    sb.setCur(Math.max(0, Math.min(len - 1, Math.round((t - run.t[0]) / (run.t[1] - run.t[0])))));
  };
  const toggle = (name: string) => setPicked(shown.includes(name) ? shown.filter((s) => s !== name) : names.filter((s) => s === name || shown.includes(s)));
  const unit = model.kind === 'map' ? 'step' : 't';

  return (
    <div className="card">
      <div className="card-head"><h2>Over time</h2><Busy pending={sb.pending} /></div>
      <div className="inline sb-pick" role="group" aria-label="Quantities shown">
        {names.map((s, i) => (
          <label key={s} className="chip"><input type="checkbox" checked={shown.includes(s)} onChange={() => toggle(s)} />
            <span className="swatch" style={{ background: sb.color(i) }} />{s}{i >= n && <span className="muted"> (aux)</span>}</label>
        ))}
      </div>
      <div ref={boxRef} className="canvas-box" style={{ height }}>
        <canvas ref={canvasRef} role="img" aria-label={`${shown.join(', ')} against time`} style={{ touchAction: 'pan-y', cursor: 'crosshair' }} onPointerDown={seek} onPointerMove={seek} />
      </div>
      <p className="small secondary sb-caption">
        <label className="chip nowrap">show
          <select value={win} onChange={(e) => setWin(e.target.value as Window)}>
            <option value="all">the whole run</option><option value="half">its second half</option><option value="tenth">its last tenth</option>
          </select></label>{' '}
        <label className="chip nowrap">as
          <select value={rows ? 'rows' : 'one'} onChange={(e) => setRows(e.target.value === 'rows')}>
            <option value="one">one plot</option><option value="rows">a row each</option>
          </select></label>{' '}
        Click or drag in the plot to move the time marker.{run && run.events.length > 0 && ' Ticks along the top mark the jumps made by events.'}
      </p>
      {run && <RunEnd sb={sb} />}
      {run && idx.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table className="data num">
            <thead><tr><th></th><th>at {unit} = {fmt(run.t[sb.cur], 3)}</th><th>lowest</th><th>highest</th><th>period</th></tr></thead>
            <tbody>
              {idx.map((i) => (
                <tr key={names[i]}>
                  <td><span className="swatch" style={{ background: sb.color(i), marginRight: 5 }} />{names[i]}</td>
                  <td>{fmt(tidy(seriesOf(run, n, i)[sb.cur], sb.scale[i] ?? 0), 4)}</td><td>{fmt(tidy(run.stats.min[i], sb.scale[i] ?? 0), 4)}</td><td>{fmt(tidy(run.stats.max[i], sb.scale[i] ?? 0), 4)}</td>
                  <td>{Number.isNaN(run.stats.period[i]) ? <span className="muted">none</span> : fmt(run.stats.period[i], 4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ margin: '4px 0 0' }}>Lowest, highest and period are over the second half of the run, once it has had time to settle. A period is reported only where the quantity keeps crossing the middle of its swing at regular intervals and the swing is not dying away.</p>
        </div>
      )}
    </div>
  );
}

/** How the run ended, when it did not simply reach its duration. */
export function RunEnd({ sb }: { sb: Sb }) {
  const run = sb.run;
  if (!run || run.end === 'end') return null;
  const unit = sb.model.kind === 'map' ? 'step' : 't';
  return (
    <p className="note" style={{ margin: '0 0 8px' }}>
      {run.end === 'diverged' ? <>A state grew without bound or stopped being a number: the run was cut off at {unit} = {fmt(run.tFinal, 4)}.{sb.model.kind === 'flow' && <> That can be the system itself, or the step: if a smaller <code>step</code> changes where this happens, it was the step.</>}</>
        : <>The run stopped at {unit} = {fmt(run.tFinal, 4)}: the <code>stop when</code> condition on line {run.stopLine} held.</>}
    </p>
  );
}
