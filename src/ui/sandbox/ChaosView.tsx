// The sandbox's test for sensitive dependence: the Lyapunov exponents along the run, and the distance between two
// runs that start a hundred-millionth apart.

import { useMemo } from 'react';
import { Busy, Stale } from '../components/Busy';
import { useCanvas } from '../hooks/useCanvas';
import { useJob } from '../hooks/useJob';
import { fmt } from '../plot';
import { clipped, drawFrame, frameOf, polyline } from './frame';
import { spanOf, type Sb } from './state';
import { useDebounced } from './useDebounced';

export function ChaosView({ sb }: { sb: Sb }) {
  const { model, theme } = sb, n = model.states.length, isMap = model.kind === 'map', unit = isMap ? 'step' : 'unit of time';
  const live = useMemo(() => ({ ...sb.ref, x0: sb.x0, seed: sb.seed }), [sb.ref, sb.x0, sb.seed]);
  const args = useDebounced(live, 450);
  const job = useJob('sandbox.lyapunov', args);
  const v = job.value && (job.args as typeof args | undefined)?.text === sb.ref.text && job.value.start.length === n ? job.value : null;
  const pending = job.pending || args !== live;
  const ex = v?.lyap.exponents ?? [], top = ex[0] ?? NaN;
  // What counts as zero: the estimate of a zero exponent over a run of this length is of the order of 1 / time
  const span = v ? v.lyap.t[v.lyap.t.length - 1] - v.lyap.t[0] : 1, eps = Math.max(5 / Math.max(span, 1), 1e-3);
  const verdict = !v ? '' : !v.lyap.ok ? 'The run left all bounds before the measurement ended.'
    : top > eps ? 'The largest exponent is positive: nearby starts separate at an exponential rate, so the long run is unpredictable in detail. This is chaos (if the state stays bounded).'
      : top > -eps ? `The largest exponent is zero to within what a run of this length can tell: nearby starts neither separate nor come together along one direction. ${isMap ? 'For a map that means an orbit that never repeats but is not chaotic (a rotation), or one on the edge of a change.' : 'That is the signature of a rhythm (the neutral direction is along the cycle), or of a family of closed orbits.'}`
        : 'Every exponent is negative: nearby starts come together. The run settles to rest.';

  const logd = useMemo(() => (v ? Float64Array.from(v.apart.d, (d) => (d > 0 ? Math.log10(d) : NaN)) : null), [v]);
  const { boxRef: apartBox, canvasRef: apartCanvas } = useCanvas(210, (ctx, w, h) => {
    if (!v || !logd) return;
    const t = v.apart.t, yr = spanOf([logd, [-8]], 0.08), f = frameOf(w, h, [t[0], t[t.length - 1] || 1], yr);
    drawFrame(ctx, f, theme, { xLabel: isMap ? 'step' : 'time', yLabel: 'distance between the two runs (powers of ten)' });
    clipped(ctx, f, () => {
      if (Number.isFinite(top) && Number.isFinite(logd[0])) {
        // What the largest exponent predicts: the distance multiplies by e^exponent per unit of time
        ctx.strokeStyle = theme.text2; ctx.lineWidth = 1.25; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(f.x(t[0]), f.y(logd[0])); ctx.lineTo(f.x(t[t.length - 1]), f.y(logd[0] + (top * (t[t.length - 1] - t[0])) / Math.LN10)); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.5;
      polyline(ctx, f, t, logd);
    });
  }, [v, logd, top, theme]);
  const { boxRef: estBox, canvasRef: estCanvas } = useCanvas(170, (ctx, w, h) => {
    if (!v || v.lyap.t.length < 2) return;
    const t = v.lyap.t, from = Math.floor(t.length / 10), f = frameOf(w, h, [t[0], t[t.length - 1]], spanOf([v.lyap.largest, [0]], 0.1, from));
    drawFrame(ctx, f, theme, { xLabel: isMap ? 'steps measured' : 'time measured', yLabel: `estimate, per ${unit}` });
    clipped(ctx, f, () => {
      ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(f.left, f.y(0)); ctx.lineTo(f.right, f.y(0)); ctx.stroke();
      ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; polyline(ctx, f, t, v.lyap.largest);
    });
  }, [v, theme]);

  return (
    <div className="card">
      <div className="card-head"><h2>Do nearby starts stay together?</h2><Busy pending={pending} label={pending ? 'measuring…' : ''} /></div>
      {!v ? <p className="small muted">Measuring…</p> : (
        <Stale pending={pending}>
          <div className="stats" style={{ marginBottom: 6 }}>
            {ex.slice(0, 6).map((e, q) => <div key={q} className="stat"><span className="v num">{fmt(e, 4)}</span><span className="l">{q === 0 ? 'largest exponent' : `exponent ${q + 1}`}</span></div>)}
            {n > 1 && Number.isFinite(v.lyap.dimension) && top > eps && <div className="stat"><span className="v num">{fmt(v.lyap.dimension, 3)}</span><span className="l">dimension of the attractor (Kaplan–Yorke)</span></div>}
          </div>
          <p className="small secondary sb-caption">
            {verdict} An exponent is the average rate, per {unit}, at which a small displacement grows (positive) or shrinks (negative) along one direction; their sum, <span className="num">{fmt(ex.reduce((a, c) => a + c, 0), 4)}</span>, is the rate at which a small volume of states grows or shrinks.
            {model.events.length > 0 && <> The exponents are those of the equations between jumps: events are left out of them (the two runs compared in “Two runs, a hair apart” include them).</>}
          </p>
          <h3 className="sb-panel-title">Two runs, a hair apart</h3>
          <div ref={apartBox} className="canvas-box" style={{ height: 210 }}><canvas ref={apartCanvas} role="img" aria-label="The distance between two runs that start a hundred-millionth apart, over time" /></div>
          <p className="small secondary sb-caption">
            The second run starts with {model.states[0]} moved by one part in a hundred million. The dashed line is what the largest exponent predicts. In chaos the distance climbs along it until it is as large as the attractor itself, and then can grow no more.
          </p>
          <h3 className="sb-panel-title">The largest exponent, as the measurement goes on</h3>
          <div ref={estBox} className="canvas-box" style={{ height: 170 }}><canvas ref={estCanvas} role="img" aria-label="The running estimate of the largest exponent" /></div>
          <p className="small secondary sb-caption">An exponent is a long-run average, so its estimate wanders before it settles. If this curve is still drifting at its end, the figures above are not to be trusted to their last digits.</p>
        </Stale>
      )}
    </div>
  );
}
