// The sandbox's basins: a grid of starts in a plane of two states, each colored by where its run ends.

import { useMemo, useState } from 'react';
import { Busy, Stale } from '../components/Busy';
import { DraftNumberInput } from '../components/controls';
import { useCanvas } from '../hooks/useCanvas';
import { useJob } from '../hooks/useJob';
import { drawXAxis, fillCell, fmt, niceTicks } from '../plot';
import { clipped, drawFrame, frameOf, pointerIn, polyline } from './frame';
import { spanOf, tidy, type Sb } from './state';
import { useDebounced } from './useDebounced';

export function BasinsView({ sb }: { sb: Sb }) {
  const { model, run, theme } = sb, n = model.states.length, one = n === 1, open = sb.entry?.open;
  const [axes, setAxes] = useState<[string, string] | null>(null);
  const [rng, setRng] = useState<{ x: string; y: string; xr: [number, number]; yr: [number, number] } | null>(null);
  const [res, setRes] = useState(48);
  const S = model.states;
  const pickX = axes && S.includes(axes[0]) ? axes[0] : open?.x && S.includes(open.x) ? open.x : S[0];
  const pickY = one ? S[0] : axes && S.includes(axes[1]) && axes[1] !== pickX ? axes[1] : open?.y && S.includes(open.y) && open.y !== pickX ? open.y : S.find((s) => s !== pickX)!;
  const i = S.indexOf(pickX), j = S.indexOf(pickY);
  const auto = useMemo(() => {
    const of = (k: number, given: [number, number] | undefined, nameGiven: string | undefined): [number, number] =>
      (given && nameGiven === S[k] ? given : spanOf(run ? [run.states[k]] : [[sb.start[k]]], 0.5));
    return { xr: of(i, open?.xr, open?.x), yr: of(j, open?.yr, open?.y) };
  }, [run, i, j, open, S, sb.start]);
  const mine = rng && rng.x === pickX && rng.y === pickY ? rng : null;
  const xr = mine?.xr ?? auto.xr, yr = one ? xr : mine?.yr ?? auto.yr;
  // The other states start where the model starts them
  const startKey = Array.from(sb.start).join();
  // The stable resting states already found let a run that has all but arrived at one be cut short
  const restKey = (sb.eq ?? []).filter((e) => e.stability === 'stable' && !e.jumps).map((e) => Array.from(e.x).join()).join(';');
  const live = useMemo(() => ({ ...sb.ref, spec: { i, j, at: startKey.split(',').map(Number), xr: [xr[0], xr[1]] as [number, number], yr: [yr[0], yr[1]] as [number, number], res, seed: sb.seed, t: 0, rests: restKey ? restKey.split(';').map((r) => r.split(',').map(Number)) : [] } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sb.ref, i, j, startKey, xr[0], xr[1], yr[0], yr[1], res, sb.seed, restKey]);
  const args = useDebounced(live, 450);
  const job = useJob('sandbox.basins', args);
  const b = job.value && (job.args as typeof args | undefined)?.text === sb.ref.text ? job.value : null;
  const drawn = b ? (job.args as typeof args).spec : null;
  const pending = job.pending || args !== live;
  const colorOf = (c: number) => (c < 0 ? theme.surface2 : theme.series[c] ?? theme.mutedMark);

  const stripH = 120;
  const { boxRef, canvasRef, width, height } = useCanvas((w) => (one ? stripH : Math.max(260, Math.min(460, Math.round(w * 0.8)))), (ctx, w, h) => {
    const f = frameOf(w, h, xr, one ? [0, 1] : yr, one ? { l: 16 } : {});
    if (one) drawXAxis(ctx, f.x, f.bottom, f.left, f.right, niceTicks(xr[0], xr[1], 6), theme.axis, theme.muted, pickX);
    else drawFrame(ctx, f, theme, { xLabel: pickX, yLabel: pickY });
    clipped(ctx, f, () => {
      if (b && drawn) {
        const R = b.res, dx = (drawn.xr[1] - drawn.xr[0]) / R, dy = (drawn.yr[1] - drawn.yr[0]) / R;
        ctx.globalAlpha = 0.6;
        if (one) for (let r = 0; r < R; r++) {
          // With one state the grid's rows are the starts (both of its axes are that state)
          ctx.fillStyle = colorOf(b.cls[r * R]);
          fillCell(ctx, f.x(drawn.yr[0] + r * dy), f.top, f.x(drawn.yr[0] + (r + 1) * dy), f.bottom);
        } else for (let r = 0; r < R; r++) for (let c = 0; c < R; c++) {
          ctx.fillStyle = colorOf(b.cls[r * R + c]);
          fillCell(ctx, f.x(drawn.xr[0] + c * dx), f.y(drawn.yr[0] + r * dy), f.x(drawn.xr[0] + (c + 1) * dx), f.y(drawn.yr[0] + (r + 1) * dy));
        }
        ctx.globalAlpha = 1;
      }
      if (one) {
        const x = f.x(sb.start[0]);
        ctx.strokeStyle = theme.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, f.top); ctx.lineTo(x, f.bottom); ctx.stroke();
        for (const e of sb.eq ?? []) { ctx.fillStyle = e.stability === 'stable' ? theme.text : theme.surface; ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(f.x(e.x[0]), (f.top + f.bottom) / 2, 4.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
      } else if (run) {
        ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5;
        if (model.kind === 'flow') polyline(ctx, f, run.states[i], run.states[j]);
        ctx.fillStyle = theme.text; ctx.fillRect(f.x(run.states[i][0]) - 3.5, f.y(run.states[j][0]) - 3.5, 7, 7);
      }
    });
  }, [b, drawn, run, i, j, xr[0], xr[1], yr[0], yr[1], sb.start, sb.eq, theme, one]);

  const share = (count: number) => count / (b!.res * b!.res);
  const box = (label: string, value: [number, number], which: 'xr' | 'yr') => (
    <span className="chip nowrap">{label} from
      <DraftNumberInput aria-label={`${label}: from`} value={Number(value[0].toPrecision(4))} style={{ width: '5.2em' }} accept={(v) => v < value[1]} onChange={(v) => setRng({ x: pickX, y: pickY, xr, yr, [which]: [v, value[1]] })} />
      to
      <DraftNumberInput aria-label={`${label}: to`} value={Number(value[1].toPrecision(4))} style={{ width: '5.2em' }} accept={(v) => v > value[0]} onChange={(v) => setRng({ x: pickX, y: pickY, xr, yr, [which]: [value[0], v] })} />
    </span>
  );
  const pickAxis = (value: string, other: string, set: (s: string) => void, label: string) => (
    <label className="chip nowrap">{label}
      <select value={value} onChange={(e) => set(e.target.value)}>{S.map((s) => <option key={s} value={s} disabled={s === other}>{s}</option>)}</select></label>
  );

  return (
    <div className="card">
      <div className="card-head"><h2>Which starts end where</h2><Busy pending={pending} label={pending ? `running ${one ? res : res * res} starts…` : ''} /></div>
      <Stale pending={pending && !b}>
        <div ref={boxRef} className="canvas-box" style={{ height }}>
          <canvas ref={canvasRef} role="img" aria-label={one ? `Starts of ${pickX}, colored by where the run ends` : `Starts in the plane of ${pickX} and ${pickY}, colored by where the run ends`} style={{ cursor: 'crosshair' }}
            onPointerDown={(e) => { const q = pointerIn(e, frameOf(width, height, xr, one ? [0, 1] : yr, one ? { l: 16 } : {})); if (q) sb.setStart(one ? { [pickX]: q.x } : { [pickX]: q.x, [pickY]: q.y }); }} />
        </div>
      </Stale>
      <p className="small secondary sb-caption">
        {!one && <>{pickAxis(pickX, pickY, (s) => setAxes([s, pickY]), 'across')} {pickAxis(pickY, pickX, (s) => setAxes([pickX, s]), 'up')} </>}
        {box(pickX, xr, 'xr')} {!one && box(pickY, yr, 'yr')}{' '}
        {mine && <button className="btn small" onClick={() => setRng(null)}>Fit to the run</button>}{' '}
        <label className="chip nowrap">grid
          <select value={res} onChange={(e) => setRes(Number(e.target.value))}>{[24, 48, 72, 96].map((r) => <option key={r} value={r}>{one ? r : `${r} × ${r}`}</option>)}</select></label>{' '}
        Each cell is a start; its color says where the run from it ends. {one ? 'The line is the run’s start, and the circles are the resting states.' : 'The line is the run on the page, from the square.'} Click to start the run there.
        {n > 2 && <> The other states start where the model starts them.</>}
      </p>
      {b && (
        <div style={{ overflowX: 'auto' }}>
          <table className="data">
            <thead><tr><th></th><th>where runs end</th><th className="num">share of starts</th></tr></thead>
            <tbody>
              {b.attractors.map((a, c) => (
                <tr key={c}>
                  <td><span className="swatch" style={{ background: colorOf(c), opacity: 0.75 }} /></td>
                  <td>{a.kind === 'point' ? 'at rest: ' : 'still moving: '}
                    <span className="num">{S.slice(0, 5).map((s, q) => (a.kind === 'point' || a.hi[q] - a.lo[q] < 1e-6 * (1 + Math.abs(a.hi[q])) ? `${s} = ${fmt(tidy((a.lo[q] + a.hi[q]) / 2, sb.scale[q] ?? 0), 3)}` : `${s} from ${fmt(a.lo[q], 3)} to ${fmt(a.hi[q], 3)}`)).join(', ')}{n > 5 ? ', …' : ''}</span></td>
                  <td className="num">{fmt(100 * share(a.count), 1)}%</td>
                </tr>
              ))}
              {b.escaped > 0 && <tr><td><span className="swatch" style={{ background: theme.surface2, border: `1px solid ${theme.axis}` }} /></td><td>escaped, or stopped by a <code>stop when</code></td><td className="num">{fmt(100 * share(b.escaped), 1)}%</td></tr>}
            </tbody>
          </table>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            Every start is run as the model is run on the page ({fmt(model.settings.duration, 0)} {model.kind === 'map' ? 'steps' : 'time units'} to settle), and runs are grouped by the ranges their states move over afterward. Two rhythms over the same ranges count as one; a run that has not yet settled can make a group of its own (lengthen <code>duration</code>).
          </p>
        </div>
      )}
    </div>
  );
}
