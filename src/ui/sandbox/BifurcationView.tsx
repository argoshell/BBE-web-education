// The sandbox's bifurcation diagram: one quantity against one parameter. Either the resting states followed as
// curves (with the points where they change named, and the rhythms between their highest and lowest values), or what
// a run settles to at each value of the parameter, which also shows period doubling, chaos and hysteresis.

import { useMemo, useState } from 'react';
import type { NamedKind } from '../../sim/sandbox/equilibria';
import { Busy, Stale } from '../components/Busy';
import { DraftNumberInput } from '../components/controls';
import { useCanvas } from '../hooks/useCanvas';
import { useJob } from '../hooks/useJob';
import { fmt } from '../plot';
import { clipped, drawFrame, frameOf, pointerIn } from './frame';
import { spanOf, type Sb } from './state';
import { useDebounced } from './useDebounced';

const KIND: Record<NamedKind, { mark: string; name: string; what: string }> = {
  fold: { mark: 'F', name: 'Fold (saddle-node)', what: 'two resting states meet and vanish' },
  hopf: { mark: 'H', name: 'Hopf', what: 'a resting state changes between spiraling in and spiraling out, and a rhythm is born or dies' },
  pitchfork: { mark: 'P', name: 'Pitchfork', what: 'one resting state becomes three' },
  transcritical: { mark: 'T', name: 'Transcritical', what: 'two resting states pass through each other and exchange stability' },
  branch: { mark: 'B', name: 'Branch point', what: 'curves of resting states meet' },
  flip: { mark: 'D', name: 'Period doubling (flip)', what: 'a fixed point gives way to an orbit that takes two steps to repeat' },
  torus: { mark: 'N', name: 'Neimark–Sacker', what: 'a fixed point gives way to a rotation around it' },
};

const pow2 = (v: number) => 2 ** Math.ceil(Math.log2(Math.max(v, 1e-6)));
type Mode = 'curves' | 'runs';
type Sweep = 'fresh' | 'up' | 'both';

export function BifurcationView({ sb }: { sb: Sb }) {
  const { model, theme, names } = sb, n = model.states.length, isMap = model.kind === 'map', open = sb.entry?.open;
  const free = useMemo(() => model.params.filter((q) => !q.structural), [model]);
  const [param, setParam] = useState<string | null>(null);
  const [rng, setRng] = useState<{ param: string; r: [number, number] } | null>(null);
  const [ofName, setOf] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('curves');
  const [sweep, setSweep] = useState<Sweep>('fresh');
  const [withCycles, setWithCycles] = useState(true);
  const info = free.find((q) => q.name === param) ?? free.find((q) => q.name === open?.param) ?? free[0];
  const k = info ? model.indexOfParam(info.name) : -1;
  const range: [number, number] = info ? (rng?.param === info.name ? rng.r : open?.range && open.param === info.name ? open.range : [info.min, info.max]) : [0, 1];
  const of = ofName && names.includes(ofName) ? ofName : open?.of && names.includes(open.of) ? open.of : names[0], oi = names.indexOf(of);

  // The diagram does not depend on the swept parameter's own value, nor on small changes in where the run goes
  const pKey = sb.p.map((v, q) => (q === k ? 0 : v)).join(), boxKey = sb.box.map(([a, b]) => `${-pow2(-a)},${pow2(b)}`).join(';'), startKey = Array.from(sb.start).join();
  const live = useMemo(() => {
    if (k < 0) return null;
    const p = sb.p.map((v, q) => (q === k ? model.p0[k] : v)), box = boxKey.split(';').map((s) => s.split(',').map(Number) as [number, number]), x0 = startKey.split(',').map(Number);
    return { text: sb.ref.text, p, k, range: [range[0], range[1]] as [number, number], box, x0, t: sb.tNow };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sb.ref.text, pKey, boxKey, startKey, k, range[0], range[1], sb.tNow, model]);
  const calm = useDebounced(live, 350);
  const curveArgs = useMemo(() => (calm && mode === 'curves' ? { text: calm.text, p: calm.p, k: calm.k, range: calm.range, box: calm.box, starts: [calm.x0], x0: calm.x0, cycles: withCycles, t: calm.t } : null), [calm, mode, withCycles]);
  const runArgs = useMemo(() => (calm && mode === 'runs' ? {
    text: calm.text, p: calm.p, both: sweep === 'both',
    spec: { k: calm.k, lo: calm.range[0], hi: calm.range[1], n: 240, of: { kind: oi < n ? 'state' as const : 'aux' as const, index: oi < n ? oi : oi - n }, x0: calm.x0, carry: sweep !== 'fresh', seed: sb.seed },
  } : null), [calm, mode, sweep, oi, n, sb.seed]);
  const curves = useJob('sandbox.branches', curveArgs), runs = useJob('sandbox.orbit', runArgs);
  const cv = mode === 'curves' && curves.value && curves.args && (curves.args as typeof curveArgs)?.text === sb.ref.text ? curves.value : null;
  const rv = mode === 'runs' && runs.value && runs.args && (runs.args as typeof runArgs)?.text === sb.ref.text ? runs.value : null;
  const pending = mode === 'curves' ? curves.pending || calm !== live : runs.pending || calm !== live;

  // The plotted quantity along each curve of resting states
  const lines = useMemo(() => {
    if (!cv || k < 0) return [];
    const q = Float64Array.from(sb.p), aux = new Float64Array(model.aux.length);
    return cv.branches.map((b) => b.points.filter((pt) => pt.x.length === n).map((pt) => {
      if (oi < n) return pt.x[oi];
      q[k] = pt.lambda;
      return model.auxAt(pt.x, q, sb.tNow, aux)[oi - n];
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cv, oi, model, pKey, k, n]);
  const value = (x: Float64Array, lambda: number) => {
    if (oi < n) return x[oi];
    const q = Float64Array.from(sb.p); q[k] = lambda;
    return model.auxAt(x, q, sb.tNow, new Float64Array(model.aux.length))[oi - n];
  };
  const cyc = (pt: { min: Float64Array; max: Float64Array; auxMin: Float64Array; auxMax: Float64Array }): [number, number] => (oi < n ? [pt.min[oi], pt.max[oi]] : [pt.auxMin[oi - n], pt.auxMax[oi - n]]);
  const yr = useMemo<[number, number]>(() => {
    const vals: number[][] = [];
    // A curve of resting states may run off to enormous values: the window follows the region searched
    const lim = oi < n && live ? live.box[oi] : [-Infinity, Infinity];
    for (const l of lines) vals.push(l.filter((v) => v >= lim[0] && v <= lim[1]));
    for (const c of cv?.cycles ?? []) for (const pt of c.points) vals.push(cyc(pt));
    for (const d of rv ?? []) vals.push(Array.from(d.value));
    return spanOf(vals, 0.08);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, cv, rv, oi, n]);
  const now = k >= 0 ? sb.p[k] : 0;

  const { boxRef, canvasRef, width, height } = useCanvas((w) => Math.max(260, Math.min(420, Math.round(w * 0.62))), (ctx, w, h) => {
    if (k < 0) return;
    const f = frameOf(w, h, range, yr);
    drawFrame(ctx, f, theme, { xLabel: info!.name, yLabel: of });
    clipped(ctx, f, () => {
      if (cv) {
        cv.branches.forEach((b, bi) => {
          const l = lines[bi];
          if (!l) return;
          // One stroke for each stretch of the same stability, so that the dashes run on
          const seg = (s: number) => b.points[s - 1].stability === 'stable' && b.points[s].stability === 'stable';
          for (let s = 1; s < b.points.length && s < l.length;) {
            const stable = seg(s);
            ctx.strokeStyle = stable ? theme.text : theme.text2; ctx.lineWidth = stable ? 2.25 : 1.25; ctx.setLineDash(stable ? [] : [5, 4]);
            ctx.beginPath(); ctx.moveTo(f.x(b.points[s - 1].lambda), f.y(l[s - 1]));
            for (; s < b.points.length && s < l.length && seg(s) === stable; s++) ctx.lineTo(f.x(b.points[s].lambda), f.y(l[s]));
            ctx.stroke();
          }
        });
        for (const c of cv.cycles) for (const side of [0, 1] as const) {
          const seg = (s: number) => c.points[s - 1].stable && c.points[s].stable;
          for (let s = 1; s < c.points.length;) {
            const stable = seg(s);
            ctx.strokeStyle = theme.accent; ctx.lineWidth = stable ? 2.25 : 1.25; ctx.setLineDash(stable ? [] : [5, 4]);
            ctx.beginPath(); ctx.moveTo(f.x(c.points[s - 1].lambda), f.y(cyc(c.points[s - 1])[side]));
            for (; s < c.points.length && seg(s) === stable; s++) ctx.lineTo(f.x(c.points[s].lambda), f.y(cyc(c.points[s])[side]));
            ctx.stroke();
          }
        }
        ctx.setLineDash([]);
        ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const b of cv.bifurcations) {
          if (b.x.length !== n) continue;
          const x = f.x(b.lambda), y = f.y(value(b.x, b.lambda));
          ctx.fillStyle = theme.surface; ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(x, y, 8, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
          ctx.fillStyle = theme.text; ctx.fillText(KIND[b.kind].mark, x, y + 0.5);
        }
      }
      if (rv) rv.forEach((d, di) => {
        ctx.fillStyle = rv.length > 1 ? theme.series[di] : theme.text;
        for (let q = 0; q < d.lambda.length; q++) ctx.fillRect(f.x(d.lambda[q]) - 0.75, f.y(d.value[q]) - 0.75, 1.5, 1.5);
      });
      const x = Math.round(f.x(now)) + 0.5;
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, f.top); ctx.lineTo(x, f.bottom); ctx.stroke(); ctx.setLineDash([]);
    });
  }, [cv, rv, lines, yr, range[0], range[1], now, k, of, theme]);

  if (!info) return <div className="card"><h2>Across a parameter</h2><p className="small secondary">This model has no parameter to vary. A parameter is a name given a plain number, such as <code>r = 2.5 in 0..4</code>.</p></div>;

  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const f = frameOf(width, height, range, yr), q = pointerIn(e, f);
    if (!q) return;
    // A click near a marked point lands on it exactly
    const near = cv?.bifurcations.map((b) => ({ b, d: Math.abs(f.x(b.lambda) - q.px) })).sort((a, b) => a.d - b.d)[0];
    // Elsewhere, on a round value: no finer than a pixel of the plot can point
    const unit = 10 ** Math.ceil(Math.log10((range[1] - range[0]) / Math.max(50, f.right - f.left))), round = Number((Math.round(q.x / unit) * unit).toPrecision(12));
    sb.setParam(info.name, near && near.d < 9 ? near.b.lambda : Math.max(range[0], Math.min(range[1], round)));
  };
  const unit = isMap ? 'steps' : 'time units';

  return (
    <div className="card">
      <div className="card-head"><h2>Across a parameter</h2><Busy pending={pending} label={pending && mode === 'curves' ? 'following the curves…' : 'updating…'} /></div>
      <Stale pending={pending && !cv && !rv}>
        <div ref={boxRef} className="canvas-box" style={{ height }}>
          <canvas ref={canvasRef} role="img" aria-label={`${of} against ${info.name}`} style={{ cursor: 'crosshair' }} onPointerDown={pick} />
        </div>
      </Stale>
      <p className="small secondary sb-caption">
        <label className="chip nowrap">vary
          <select value={info.name} onChange={(e) => setParam(e.target.value)}>{free.map((q) => <option key={q.name} value={q.name}>{q.name}</option>)}</select></label>
        <span className="chip nowrap">from
          <DraftNumberInput aria-label="Parameter range: from" value={Number(range[0].toPrecision(5))} style={{ width: '5.2em' }} accept={(v) => v < range[1]} onChange={(v) => setRng({ param: info.name, r: [v, range[1]] })} />
          to
          <DraftNumberInput aria-label="Parameter range: to" value={Number(range[1].toPrecision(5))} style={{ width: '5.2em' }} accept={(v) => v > range[0]} onChange={(v) => setRng({ param: info.name, r: [range[0], v] })} /></span>{' '}
        <label className="chip nowrap">plot
          <select value={of} onChange={(e) => setOf(e.target.value)}>{names.map((s, q) => <option key={s} value={s}>{s}{q >= n ? ' (aux)' : ''}</option>)}</select></label>{' '}
        <label className="chip nowrap">draw
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="curves">{isMap ? 'the fixed points, followed as curves' : 'the resting states and rhythms, followed as curves'}</option>
            <option value="runs">what a run settles to at each value</option>
          </select></label>{' '}
        {mode === 'curves' && !isMap && model.autonomous && <label className="chip"><input type="checkbox" checked={withCycles} onChange={(e) => setWithCycles(e.target.checked)} />rhythms too</label>}
        {mode === 'runs' && (
          <label className="chip nowrap">each run starts
            <select value={sweep} onChange={(e) => setSweep(e.target.value as Sweep)}>
              <option value="fresh">from the model’s start</option>
              <option value="up">where the last one ended (sweeping up)</option>
              <option value="both">where the last ended: up, then down</option>
            </select></label>
        )}
      </p>
      <p className="small secondary sb-caption">
        The dashed vertical line is {info.name} now (<b className="num">{fmt(now, 4)}</b>): click in the diagram to move it{mode === 'curves' && cv && cv.bifurcations.length > 0 ? '; a click near a lettered point lands on it exactly' : ''}.{' '}
        {mode === 'curves' ? <>
          Heavy solid curves are stable {isMap ? 'fixed points' : 'resting states'}; thin dashed ones are unstable.
          {!isMap && withCycles && model.autonomous && <> Curves in the accent color are the highest and lowest values of {of} around a rhythm (solid where the rhythm is stable).</>}
          {cv?.partial && <> The search for rhythms ran out of time; some may be missing.</>}
          {!model.autonomous && <> The equations depend on time itself: these are the resting states with time frozen at the marker.</>}
          {model.events.length > 0 && <> Events are left out of this drawing; the other one (“what a run settles to”) includes them.</>}
        </> : <>
          At each of 240 values of {info.name} the model is run as on the page ({fmt(model.settings.duration, 0)} {unit} to settle, as many again watched) and what {of} does afterward is plotted: {isMap ? 'its successive values' : 'one point where it rests, its peaks and troughs where it swings'}. One point above each value is a rest{isMap ? '' : ' or a simple rhythm'}; a few are a longer rhythm; a smear is chaos.
          {sweep === 'both' && rv && rv.length > 1 && <> <span className="chip"><span className="swatch" style={{ background: theme.series[0] }} />sweeping up</span> <span className="chip"><span className="swatch" style={{ background: theme.series[1] }} />sweeping down</span>: where the two disagree, the system has two ways to behave at the same value, and which it shows depends on where it came from (hysteresis).</>}
        </>}
      </p>
      {mode === 'curves' && cv && (cv.bifurcations.length === 0 ? <p className="small muted" style={{ margin: 0 }}>Nothing changes kind in this range.</p> : (
        <div style={{ overflowX: 'auto' }}>
          <table className="data">
            <thead><tr><th></th><th>what</th><th className="num">at {info.name} =</th><th>meaning</th></tr></thead>
            <tbody>
              {cv.bifurcations.map((b, r) => (
                <tr key={r} className="clickable" onClick={() => sb.setParam(info.name, b.lambda)}>
                  <td><b>{KIND[b.kind].mark}</b></td><td style={{ whiteSpace: 'nowrap' }}>{KIND[b.kind].name}</td><td className="num">{fmt(b.lambda, 5)}</td>
                  <td>{KIND[b.kind].what}{b.kind === 'hopf' && b.period ? ` (period about ${fmt(b.period, 3)} there)` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ margin: '4px 0 0' }}>Click a row to set {info.name} to that value.</p>
        </div>
      ))}
    </div>
  );
}
