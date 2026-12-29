// The sandbox's phase portrait. Two or more states: any two quantities against each other, with the nullclines,
// the direction of change, the resting states and the curves through each saddle when both axes are states. One
// state: its rate of change against its value (a flow), or its next value against its value with the run as a
// cobweb (a map).

import { useMemo, useState } from 'react';
import type { Run } from '../../sim/sandbox/run';
import { Busy } from '../components/Busy';
import { DraftNumberInput } from '../components/controls';
import { useCanvas } from '../hooks/useCanvas';
import { useJob } from '../hooks/useJob';
import { fmt } from '../plot';
import { clipped, drawFrame, drawPoint, frameOf, pointerIn, polyline } from './frame';
import { seriesOf, spanOf, type Sb } from './state';

const HEIGHT = (w: number) => Math.max(260, Math.min(460, Math.round(w * 0.8)));

export function PortraitView({ sb }: { sb: Sb }) {
  return sb.model.states.length === 1 ? <OneState sb={sb} /> : <Plane sb={sb} />;
}

function RangeBoxes({ label, value, onChange }: { label: string; value: [number, number]; onChange: (r: [number, number]) => void }) {
  return (
    <span className="chip nowrap">{label} from
      <DraftNumberInput aria-label={`${label}: from`} value={Number(value[0].toPrecision(4))} style={{ width: '5.2em' }} accept={(v) => v < value[1]} onChange={(v) => onChange([v, value[1]])} />
      to
      <DraftNumberInput aria-label={`${label}: to`} value={Number(value[1].toPrecision(4))} style={{ width: '5.2em' }} accept={(v) => v > value[0]} onChange={(v) => onChange([value[0], v])} />
    </span>
  );
}

const Legend = ({ sb }: { sb: Sb }) => (
  <span className="muted">Resting states: filled where nearby states are drawn in, open where they are pushed away, half filled at a saddle{sb.model.kind === 'flow' ? '' : ' (for a map these are the fixed points)'}.</span>
);

// ------------------------------------------------------------------ one state

function OneState({ sb }: { sb: Sb }) {
  const { model, run, theme } = sb, isMap = model.kind === 'map', name = model.states[0], open = sb.entry?.open;
  const [rng, setRng] = useState<[number, number] | null>(null);
  const auto = useMemo<[number, number]>(() => (open?.xr && (open.x ?? name) === name ? open.xr : spanOf([run ? run.states[0] : sb.start], 0.5)), [open, name, run, sb.start]);
  const xr = rng ?? auto;
  const curve = useMemo(() => {
    const N = 400, xs = new Float64Array(N + 1), ys = new Float64Array(N + 1), out = new Float64Array(1), x = new Float64Array(1);
    for (let k = 0; k <= N; k++) { x[0] = xs[k] = xr[0] + ((xr[1] - xr[0]) * k) / N; ys[k] = model.rhs(x, sb.p, sb.tNow, out)[0]; }
    return { xs, ys };
  }, [model, sb.p, sb.tNow, xr]);
  const yr = useMemo(() => spanOf([curve.ys, isMap ? xr : [0]], 0.08), [curve, isMap, xr]);
  const at = (x: number) => model.rhs([x], sb.p, sb.tNow, new Float64Array(1))[0];

  const { boxRef, canvasRef, width, height } = useCanvas(300, (ctx, w, h) => {
    const f = frameOf(w, h, xr, yr);
    drawFrame(ctx, f, theme, { xLabel: name, yLabel: isMap ? `next ${name}` : `rate of change of ${name}` });
    clipped(ctx, f, () => {
      ctx.lineWidth = 1;
      ctx.strokeStyle = theme.axis;
      ctx.setLineDash(isMap ? [4, 4] : []);
      ctx.beginPath();
      if (isMap) { ctx.moveTo(f.x(xr[0]), f.y(xr[0])); ctx.lineTo(f.x(xr[1]), f.y(xr[1])); } else { ctx.moveTo(f.left, f.y(0)); ctx.lineTo(f.right, f.y(0)); }
      ctx.stroke();
      ctx.setLineDash([]);
      if (!isMap) {
        // Which way the state moves, along the line of no change
        ctx.fillStyle = theme.muted;
        for (let px = f.left + 24; px < f.right - 8; px += 48) {
          const v = at(f.x.invert(px)), y = f.y(0);
          if (!Number.isFinite(v) || v === 0) continue;
          const d = v > 0 ? 6 : -6;
          ctx.beginPath(); ctx.moveTo(px + d, y); ctx.lineTo(px - d, y - 4.5); ctx.lineTo(px - d, y + 4.5); ctx.closePath(); ctx.fill();
        }
      } else if (run) {
        ctx.strokeStyle = theme.text2;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        const s = run.states[0], last = Math.min(s.length - 1, 300);
        ctx.moveTo(f.x(s[0]), f.y(s[0]));
        for (let k = 0; k < last; k++) { ctx.lineTo(f.x(s[k]), f.y(s[k + 1])); ctx.lineTo(f.x(s[k + 1]), f.y(s[k + 1])); }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = sb.color(0);
      ctx.lineWidth = 2;
      polyline(ctx, f, curve.xs, curve.ys);
      for (const e of sb.eq ?? []) drawPoint(ctx, f.x(e.x[0]), f.y(isMap ? e.x[0] : 0), e.stability, theme);
      const x = sb.xNow[0], y = at(x);
      if (Number.isFinite(y)) { ctx.fillStyle = theme.accent; ctx.beginPath(); ctx.arc(f.x(x), f.y(y), 4, 0, 2 * Math.PI); ctx.fill(); }
    });
  }, [curve, yr, run, sb.eq, sb.xNow, theme]);

  return (
    <div className="card">
      <div className="card-head"><h2>{isMap ? 'One step against the last' : 'Rate of change against the state'}</h2><Busy pending={sb.pending || sb.eqPending} /></div>
      <div ref={boxRef} className="canvas-box" style={{ height }}>
        <canvas ref={canvasRef} role="img" aria-label={isMap ? `The next value of ${name} against its value` : `The rate of change of ${name} against its value`} style={{ cursor: 'crosshair' }}
          onPointerDown={(e) => { const q = pointerIn(e, frameOf(width, height, xr, yr)); if (q) sb.setStart({ [name]: q.x }); }} />
      </div>
      <p className="small secondary sb-caption">
        <RangeBoxes label={name} value={xr} onChange={setRng} />{' '}
        {rng && <button className="btn small" onClick={() => setRng(null)}>Fit</button>}{' '}
        {isMap
          ? <>The curve gives the next value; where it crosses the dashed diagonal, the value repeats. The thin line is the run so far (its first {Math.min((run?.t.length ?? 1) - 1, 300)} steps): up or down to the curve, across to the diagonal, and again.</>
          : <>Where the curve is above the line the state grows (arrows to the right), below it shrinks. It rests where the curve crosses.</>}
        {' '}The dot is the state at the time marker. Click to start a run from there. <Legend sb={sb} />
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ two or more states

const ZERO2 = [0, 0];
const quantity = (r: Run, n: number, i: number) => (i < n ? r.states[i] : r.aux[i - n]);

function Plane({ sb }: { sb: Sb }) {
  const { model, run, theme, names } = sb, n = model.states.length, open = sb.entry?.open;
  const [axes, setAxes] = useState<[string, string] | null>(null);
  const [rng, setRng] = useState<{ x: string; y: string; xr: [number, number]; yr: [number, number] } | null>(null);
  const [extra, setExtra] = useState<number[][]>([]);
  const [click, setClick] = useState<'add' | 'start'>('add');
  const [arrows, setArrows] = useState(true);
  const [nulls, setNulls] = useState(true);
  const pickX = axes && names.includes(axes[0]) ? axes[0] : open?.x && names.includes(open.x) ? open.x : names[0];
  const pickY = axes && names.includes(axes[1]) ? axes[1] : open?.y && names.includes(open.y) ? open.y : names.find((s) => s !== pickX) ?? names[0];
  const i = names.indexOf(pickX), j = names.indexOf(pickY), states = i < n && j < n && i !== j;
  const starts = useMemo(() => extra.filter((x) => x.length === n), [extra, n]);
  const runsArgs = useMemo(() => (starts.length ? { ...sb.ref, starts, seed: sb.seed } : null), [sb.ref, starts, sb.seed]);
  const runs = useJob('sandbox.runs', runsArgs);
  const others = starts.length && runs.value && runs.value.every((r) => r.states.length === n && r.aux.length === model.aux.length) ? runs.value : [];

  const auto = useMemo(() => {
    const of = (k: number, given: [number, number] | undefined, nameGiven: string | undefined, nm: string): [number, number] =>
      (given && nameGiven === nm ? given : spanOf(run ? [seriesOf(run, n, k)] : [[k < n ? sb.start[k] : 0]], 0.2));
    return { xr: of(i, open?.xr, open?.x, pickX), yr: of(j, open?.yr, open?.y, pickY) };
  }, [run, n, i, j, open, pickX, pickY, sb.start]);
  const mine = rng && rng.x === pickX && rng.y === pickY ? rng : null;
  const xr = mine?.xr ?? auto.xr, yr = mine?.yr ?? auto.yr;
  const setRange = (which: 'xr' | 'yr', r: [number, number]) => setRng({ x: pickX, y: pickY, xr, yr, [which]: r });

  // The other states are held where the time marker is (with two states there are none)
  const held = n === 2 ? ZERO2 : sb.xNow;
  const heldKey = Array.from(held).join();
  const planeArgs = useMemo(() => (states ? {
    ...sb.ref, spec: { i, j, at: Array.from(held), xr, yr, res: 110, arrows: 17, t: sb.tNow }, equilibria: n === 2 ? sb.eq ?? [] : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
  } : null), [sb.ref, states, i, j, heldKey, xr[0], xr[1], yr[0], yr[1], sb.tNow, sb.eq, n]);
  const plane = useJob('sandbox.plane', planeArgs);
  const pd = states ? plane.value : undefined;

  const { boxRef, canvasRef, width, height } = useCanvas(HEIGHT, (ctx, w, h) => {
    const f = frameOf(w, h, xr, yr);
    drawFrame(ctx, f, theme, { xLabel: pickX, yLabel: pickY });
    clipped(ctx, f, () => {
      if (states && pd) {
        const a = pd.plane.arrows;
        if (arrows && a > 0) {
          const cw = (f.right - f.left) / a, ch = (f.bottom - f.top) / a, L = 0.36 * Math.min(cw, ch);
          const sx = (f.right - f.left) / (xr[1] - xr[0]), sy = (f.bottom - f.top) / (yr[1] - yr[0]);
          ctx.strokeStyle = ctx.fillStyle = theme.mutedMark;
          ctx.lineWidth = 1;
          for (let r = 0; r < a; r++) for (let c = 0; c < a; c++) {
            const u = pd.plane.u[r * a + c] * sx, v = -pd.plane.v[r * a + c] * sy, len = Math.hypot(u, v);
            if (!(len > 0) || !Number.isFinite(len)) continue;
            const cx = f.left + (c + 0.5) * cw, cy = f.bottom - (r + 0.5) * ch, ux = (u / len) * L, uy = (v / len) * L;
            ctx.beginPath(); ctx.moveTo(cx - ux, cy - uy); ctx.lineTo(cx + ux, cy + uy); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(cx + ux, cy + uy); ctx.lineTo(cx + ux * 0.2 - uy * 0.45, cy + uy * 0.2 + ux * 0.45); ctx.lineTo(cx + ux * 0.2 + uy * 0.45, cy + uy * 0.2 - ux * 0.45); ctx.closePath(); ctx.fill();
          }
        }
        if (nulls) {
          const segs = (s: Float32Array, color: string) => {
            ctx.strokeStyle = color; ctx.lineWidth = 2;
            ctx.beginPath();
            for (let k = 0; k + 3 < s.length; k += 4) { ctx.moveTo(f.x(s[k]), f.y(s[k + 1])); ctx.lineTo(f.x(s[k + 2]), f.y(s[k + 3])); }
            ctx.stroke();
          };
          segs(pd.plane.nullX, sb.color(i));
          segs(pd.plane.nullY, sb.color(j));
        }
        for (const m of pd.manifolds) {
          ctx.strokeStyle = theme.text2; ctx.lineWidth = 1.25; ctx.setLineDash(m.kind === 'stable' ? [2, 3] : []);
          ctx.beginPath();
          for (let k = 0; k + 1 < m.points.length; k += 2) { if (k === 0) ctx.moveTo(f.x(m.points[0]), f.y(m.points[1])); else ctx.lineTo(f.x(m.points[k]), f.y(m.points[k + 1])); }
          ctx.stroke(); ctx.setLineDash([]);
        }
      }
      const path = (r: Run, color: string, lw: number) => {
        const xs = quantity(r, n, i), ys = quantity(r, n, j);
        ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = lw;
        if (model.kind === 'map') { for (let k = 0; k < xs.length; k++) ctx.fillRect(f.x(xs[k]) - 1, f.y(ys[k]) - 1, 2, 2); } else polyline(ctx, f, xs, ys);
        ctx.fillRect(f.x(xs[0]) - 3, f.y(ys[0]) - 3, 6, 6);
      };
      for (const r of others) path(r, theme.text2, 1);
      if (run) {
        path(run, theme.text, 1.75);
        const x = seriesOf(run, n, i)[sb.cur], y = seriesOf(run, n, j)[sb.cur];
        ctx.fillStyle = theme.accent; ctx.strokeStyle = theme.surface; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(f.x(x), f.y(y), 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      }
      if (states) for (const e of sb.eq ?? []) drawPoint(ctx, f.x(e.x[i]), f.y(e.x[j]), e.stability, theme);
    });
  }, [run, others, pd, i, j, states, xr[0], xr[1], yr[0], yr[1], arrows, nulls, sb.cur, sb.eq, theme]);

  const onClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const q = pointerIn(e, frameOf(width, height, xr, yr));
    if (!q || !states) return;
    if (click === 'start') { sb.setStart({ ...Object.fromEntries(model.states.map((s, k) => [s, sb.xNow[k]])), [pickX]: q.x, [pickY]: q.y }); return; }
    const x = Array.from(n === 2 ? sb.start : sb.xNow);
    x[i] = q.x; x[j] = q.y;
    setExtra([...starts.slice(-7), x]);
  };
  const axis = (value: string, other: string, set: (s: string) => void, label: string) => (
    <label className="chip nowrap">{label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {names.map((s, k) => <option key={s} value={s} disabled={s === other}>{s}{k >= n ? ' (aux)' : ''}</option>)}
      </select></label>
  );

  return (
    <div className="card">
      <div className="card-head"><h2>Phase portrait</h2><Busy pending={sb.pending || plane.pending || runs.pending} /></div>
      <div ref={boxRef} className="canvas-box" style={{ height }}>
        <canvas ref={canvasRef} role="img" aria-label={`${pickY} against ${pickX}`} style={{ cursor: states ? 'crosshair' : 'default' }} onPointerDown={onClick} />
      </div>
      <p className="small secondary sb-caption">
        {axis(pickX, pickY, (s) => setAxes([s, pickY]), 'across')} {axis(pickY, pickX, (s) => setAxes([pickX, s]), 'up')}{' '}
        <RangeBoxes label={pickX} value={xr} onChange={(r) => setRange('xr', r)} /> <RangeBoxes label={pickY} value={yr} onChange={(r) => setRange('yr', r)} />{' '}
        {mine && <button className="btn small" onClick={() => setRng(null)}>Fit to the run</button>}{' '}
        {states && <>
          <label className="chip"><input type="checkbox" checked={nulls} onChange={(e) => setNulls(e.target.checked)} />nullclines</label>{' '}
          <label className="chip"><input type="checkbox" checked={arrows} onChange={(e) => setArrows(e.target.checked)} />arrows</label>{' '}
          <label className="chip nowrap">a click
            <select value={click} onChange={(e) => setClick(e.target.value as 'add' | 'start')}>
              <option value="add">adds a run from there</option><option value="start">moves the start there</option>
            </select></label>{' '}
          {starts.length > 0 && <button className="btn small" onClick={() => setExtra([])}>Clear added runs</button>}
        </>}
      </p>
      <p className="small secondary sb-caption">
        The heavy uncolored line is the run, from the square to where it ends; the colored dot is the time marker.{' '}
        {states ? <>
          The colored curves are the nullclines: along the one in <b style={{ color: sb.color(i) }}>{pickX}</b>’s color, {pickX} is not changing; along the one in <b style={{ color: sb.color(j) }}>{pickY}</b>’s color, {pickY} is not. Where they cross, nothing changes. <Legend sb={sb} />
          {n === 2 && model.kind === 'flow' && (pd?.manifolds.length ?? 0) > 0 && ' The thin curves run through each saddle: dotted, the two that lead into it (they divide the plane between the places a run can end); solid, the two that lead out.'}
          {n > 2 && <> The arrows and nullclines are for a slice: the other states are held at their values at the time marker ({model.kind === 'map' ? 'step' : 't'} = {fmt(run?.t[sb.cur] ?? 0, 3)}), so they change as the marker moves. The resting states shown are those of the whole system.</>}
        </> : 'Nullclines, arrows and clicking need both axes to be states.'}
      </p>
    </div>
  );
}
