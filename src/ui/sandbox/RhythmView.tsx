// The sandbox's rhythms: the limit cycle a flow settles onto (its period, how firmly it is held, one turn of it),
// the periodic orbit of a map, and the spectrum of any recorded quantity.

import { useMemo, useState } from 'react';
import type { Complex } from '../../sim/analysis/linalg';
import { Busy, Stale } from '../components/Busy';
import { useJob } from '../hooks/useJob';
import { fmt } from '../plot';
import { clipped, drawFrame, frameOf, polyline } from './frame';
import { Plot, type PlotSpec } from './Plot';
import { fmtComplex, seriesOf, spanOf, type Sb } from './state';

const size = (c: Complex) => Math.hypot(c.re, c.im);

export function RhythmView({ sb }: { sb: Sb }) {
  const { model, run, theme, names } = sb, n = model.states.length, isMap = model.kind === 'map';
  const [reverse, setReverse] = useState(false);
  const [which, setWhich] = useState<string | null>(null);
  // From where the run has got to (a run that stopped or escaped gives nothing to start from)
  const from = run && run.end === 'end' && run.states.length === n ? run.final : null;
  const args = useMemo(() => (from ? { ...sb.ref, x0: Array.from(from), reverse: reverse && !isMap } : null), [sb.ref, from, reverse, isMap]);
  const job = useJob('sandbox.cycle', args);
  const res = job.value, cycle = res?.kind === 'cycle' ? res.cycle : null, orbit = res?.kind === 'orbit' ? res.orbit : null;
  const ok = cycle ? cycle.x.length === n : orbit ? orbit.points[0].length === n : true;

  const turn: PlotSpec = { height: 220, draw: (ctx, w, h) => {
    if (!cycle || !ok) return;
    const m = cycle.orbit.length, ts = Float64Array.from({ length: m }, (_, k) => (cycle.period * k) / (m - 1));
    const cols = Array.from({ length: Math.min(n, 8) }, (_, i) => Float64Array.from(cycle.orbit, (x) => x[i]));
    const f = frameOf(w, h, [0, cycle.period], spanOf(cols, 0.08));
    drawFrame(ctx, f, theme, { xLabel: 'time, over one period' });
    clipped(ctx, f, () => cols.forEach((c, i) => { ctx.strokeStyle = sb.color(i); ctx.lineWidth = 1.75; polyline(ctx, f, ts, c); }));
  }, deps: [cycle, ok, theme] };

  const pick = which && names.includes(which) ? which : names[0], pi = names.indexOf(pick);
  const specArgs = useMemo(() => {
    if (!run || run.t.length < 64 || run.states.length !== n) return null;
    const s = seriesOf(run, n, pi), half = Math.floor(s.length / 2);
    return { x: s.slice(half), dt: run.t[1] - run.t[0] };
  }, [run, n, pi]);
  const spec = useJob('sandbox.spectrum', specArgs);
  const sp = spec.value;
  const top = useMemo(() => {
    if (!sp) return null;
    let peak = 0, last = 1;
    for (let k = 1; k < sp.mag.length; k++) if (sp.mag[k] > peak) peak = sp.mag[k];
    for (let k = 1; k < sp.mag.length; k++) if (sp.mag[k] > 0.01 * peak) last = k;
    return { peak, fmax: sp.freq[Math.min(sp.freq.length - 1, Math.max(8, Math.ceil(last * 1.3)))] };
  }, [sp]);
  const spectrum: PlotSpec = { height: 190, draw: (ctx, w, h) => {
    if (!sp || !top || !(top.peak > 0)) return;
    const f = frameOf(w, h, [0, top.fmax], [0, top.peak * 1.08]);
    drawFrame(ctx, f, theme, { xLabel: isMap ? 'cycles per step' : 'cycles per unit of time', yLabel: 'size of the swing at each frequency' });
    clipped(ctx, f, () => { ctx.strokeStyle = sb.color(pi); ctx.lineWidth = 1.5; polyline(ctx, f, sp.freq, sp.mag, 1); });
  }, deps: [sp, top, pi, theme] };
  const rhythmic = top && top.peak > 1e-7 * (1 + Math.abs(run?.stats.max[pi] ?? 0));
  // A model with events: the run can repeat though the search for a cycle of the equations finds nothing
  const jumpy = sb.model.events.length > 0, seenPeriod = run?.stats.period.find((v) => Number.isFinite(v)) ?? NaN;
  // Whether the run itself repeats (its crossings come at regular intervals): only then is the peak a period
  const regular = Number.isFinite(run?.stats.period[pi] ?? NaN);

  return (
    <>
      <div className="card">
        <div className="card-head"><h2>{isMap ? 'Periodic orbit' : 'Limit cycle'}</h2><Busy pending={job.pending} /></div>
        {!from ? <p className="small secondary">{run ? 'The run did not reach its end, so there is no settled state to search from.' : 'Waiting for the run…'}</p>
          : !res ? <p className="small muted">Searching…</p> : (
            <Stale pending={job.pending}>
              {res.kind === 'none' && (jumpy && Number.isFinite(seenPeriod)
                ? <p className="small secondary">The run repeats every <b className="num">{fmt(seenPeriod, 4)}</b> {isMap ? 'steps' : 'time units'}, measured from the run itself. This model has events (its <code>when</code> lines), and the search for an exact cycle with its multipliers follows the equations between jumps only, so it finds none here. To see whether the rhythm attracts, start runs nearby and watch whether they join it.</p>
                : <p className="small secondary">{res.why}</p>)}
              {cycle && ok && <>
                <div className="stats" style={{ marginBottom: 8 }}>
                  <div className="stat"><span className="v num">{fmt(cycle.period, 5)}</span><span className="l">period</span></div>
                  <div className="stat"><span className="v">{cycle.neutral ? 'neutral' : cycle.stable ? 'stable' : 'unstable'}</span><span className="l">{cycle.neutral ? 'one of a family of closed orbits' : cycle.stable ? 'nearby states are drawn onto it' : 'nearby states leave it'}</span></div>
                </div>
                <h3 className="sb-panel-title">One turn of the cycle</h3>
                <Plot {...turn} label="Each state over one period of the cycle" />
                <p className="small secondary sb-caption">
                  {model.states.slice(0, 8).map((s, i) => <span key={s} className="chip" style={{ marginRight: 8 }}><span className="swatch" style={{ background: sb.color(i) }} />{s}: {fmt(cycle.min[i], 3)} to {fmt(cycle.max[i], 3)}</span>)}
                </p>
                {cycle.approximate ? <p className="small secondary sb-caption">This rhythm was read off the run (it comes back to the same place, at the same interval, turn after turn) and not solved for: the equations jump, as at an <code>if</code>, so there is no linearization round the cycle and no multipliers. The period is good to about one step.</p> : <p className="small secondary sb-caption">
                  Multipliers: <span className="num">{cycle.multipliers.slice(0, 8).map((c) => `${fmtComplex(c.re, c.im, (v) => fmt(v, 4))}${Math.abs(c.im) > 1e-9 ? ` (size ${fmt(size(c), 4)})` : ''}`).join(',  ')}</span>.
                  After one turn, a small displacement from the cycle is multiplied by these. One of them is always 1 (a displacement along the cycle neither grows nor shrinks); the cycle is stable when all the others are smaller than 1 in size
                  {cycle.neutral && ', and here another one is 1 too: the orbit is one of a continuous family, like the swings of a frictionless pendulum, and no single rhythm attracts'}.
                  {cycle.multipliers.some((c) => size(c) < 1e-9) && ' (A multiplier shown as 0 is too small to measure: that displacement is gone within one turn.)'}
                </p>}
              </>}
              {orbit && ok && <>
                <div className="stats" style={{ marginBottom: 8 }}>
                  <div className="stat"><span className="v num">{orbit.period}</span><span className="l">{orbit.period === 1 ? 'step: a fixed point' : 'steps to repeat'}</span></div>
                  <div className="stat"><span className="v">{orbit.stable ? 'stable' : 'unstable'}</span><span className="l">{orbit.stable ? 'nearby states are drawn onto it' : 'nearby states leave it'}</span></div>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table className="data num"><thead><tr><th>step</th>{model.states.slice(0, 6).map((s) => <th key={s}>{s}</th>)}</tr></thead>
                    <tbody>{orbit.points.slice(0, 16).map((x, k) => <tr key={k}><td>{k + 1}</td>{Array.from(x.slice(0, 6), (v, c) => <td key={c}>{fmt(v, 5)}</td>)}</tr>)}</tbody></table>
                </div>
                <p className="small secondary sb-caption">Multipliers: <span className="num">{orbit.multipliers.slice(0, 8).map((c) => fmtComplex(c.re, c.im, (v) => fmt(v, 4))).join(',  ')}</span>. Once round the orbit, a small displacement is multiplied by these; it is stable when all are smaller than 1 in size.</p>
              </>}
            </Stale>
          )}
        {!isMap && model.autonomous && (
          <p className="small secondary sb-caption">
            <label className="chip"><input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} />search backward in time</label>{' '}
            The search starts where the run ends. Backward in time, a cycle that repels becomes one that attracts (in a plane), which is how the unstable cycle around a resting state can be found.
          </p>
        )}
      </div>
      <div className="card">
        <div className="card-head"><h2>Spectrum</h2><Busy pending={spec.pending} /></div>
        {!specArgs ? <p className="small muted">The run is too short for a spectrum.</p> : (
          <>
            {rhythmic && <Plot {...spectrum} label={`The spectrum of ${pick}`} />}
            <p className="small secondary sb-caption">
              <label className="chip nowrap">of
                <select value={pick} onChange={(e) => setWhich(e.target.value)}>{names.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>{' '}
              over the second half of the run.{' '}
              {sp && rhythmic && Number.isFinite(sp.peakFreq) && sp.peakFreq > 0
                ? regular
                  ? <>The tallest peak is at <b className="num">{fmt(sp.peakFreq, 4)}</b> cycles per {isMap ? 'step' : 'unit of time'}: a period of <b className="num">{fmt(1 / sp.peakFreq, 4)}</b>, as closely as a run of this length can resolve it. One sharp peak with its multiples is a rhythm; several unrelated peaks are rhythms mixed.</>
                  : <>The tallest peak is at <b className="num">{fmt(sp.peakFreq, 4)}</b> cycles per {isMap ? 'step' : 'unit of time'}, but {pick} does not repeat at regular intervals in this run, so that is a time scale (about {fmt(1 / sp.peakFreq, 3)}) and not a period. A swing that is dying away, or an irregular one, spreads over many frequencies.</>
                : 'Nothing in it swings.'}
            </p>
          </>
        )}
      </div>
    </>
  );
}
