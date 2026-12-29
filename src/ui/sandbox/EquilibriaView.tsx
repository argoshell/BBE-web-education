// The sandbox's table of resting states (fixed points, for a map): where each is, whether nearby states are drawn
// to it, its eigenvalues, and for the one chosen the linearization there.

import { useMemo, useState } from 'react';
import type { Complex } from '../../sim/analysis/linalg';
import type { Equilibrium } from '../../sim/sandbox/equilibria';
import { Busy, Stale } from '../components/Busy';
import { useCanvas } from '../hooks/useCanvas';
import { fmt } from '../plot';
import { fmtComplex, type Sb } from './state';

/** What a resting state is, in words: a saddle is not called a “saddle node”, which names a bifurcation. */
const wordsFor = (e: Equilibrium): string => (e.stability === 'nonhyperbolic' ? 'on the edge'
  : e.stability === 'saddle' ? (e.type === 'node' ? 'saddle' : 'saddle with a spiral')
    : e.type === 'mixed' ? `${e.stability}, spiraling in part` : `${e.stability} ${e.type}`);

/** A coordinate that is zero but for rounding, against the size of that coordinate elsewhere, reads as 0. */
const tidy = (v: number, scale: number) => (Math.abs(v) < 1e-9 * (1 + scale) ? 0 : v);

/** For a flow stepped by Euler: stable for the equation, yet the steps overshoot and grow (|1 + h·λ| > 1). */
const eulerUnstable = (sb: Sb, e: Equilibrium) => sb.model.kind === 'flow' && sb.model.settings.method === 'euler' && e.stability === 'stable'
  && e.eigenvalues.some((l) => Math.hypot(1 + sb.model.settings.step * l.re, sb.model.settings.step * l.im) > 1 + 1e-9);

export function EquilibriaView({ sb }: { sb: Sb }) {
  const { model, theme } = sb, n = model.states.length, isMap = model.kind === 'map', eq = sb.eq;
  const [sel, setSel] = useState(0);
  const k = eq && eq.length ? Math.min(sel, eq.length - 1) : -1, chosen = k >= 0 ? eq![k] : null;
  const wide = n <= 6;
  const J = useMemo(() => (chosen && n <= 8 ? Array.from(model.jacobian(chosen.x, sb.p, sb.tNow, new Float64Array(n * n))) : null), [chosen, model, sb.p, sb.tNow, n]);
  const noun = isMap ? 'fixed point' : 'resting state';
  const scales = useMemo(() => model.states.map((_, i) => Math.max(0, ...(eq ?? []).map((e) => Math.abs(e.x[i])))), [model, eq]);

  return (
    <div className="card">
      <div className="card-head"><h2>{isMap ? 'Fixed points' : 'Resting states'}</h2><Busy pending={sb.eqPending} /></div>
      {!eq ? <p className="small muted">Looking…</p> : eq.length === 0 ? (
        <p className="small secondary">No {noun} was found. The search starts from points along the run and from random points with{' '}
          {model.states.slice(0, 4).map((s, i) => `${s} in ${fmt(sb.box[i][0], 2)} to ${fmt(sb.box[i][1], 2)}`).join(', ')}{n > 4 ? ', …' : ''}.</p>
      ) : (
        <Stale pending={sb.eqPending}>
          <div style={{ overflowX: 'auto' }}>
            <table className="data num">
              <thead><tr><th></th>{wide ? model.states.map((s) => <th key={s}>{s}</th>) : <th>where</th>}<th>what</th><th>eigenvalues</th></tr></thead>
              <tbody>
                {eq.map((e, r) => (
                  <tr key={r} className={r === k ? 'clickable sel' : 'clickable'} onClick={() => setSel(r)} aria-selected={r === k}>
                    <td><button className="btn small" aria-label={`Choose ${noun} ${r + 1}`} aria-pressed={r === k} onClick={() => setSel(r)}>{r + 1}</button></td>
                    {wide ? Array.from(e.x, (v, c) => <td key={c}>{fmt(tidy(v, scales[c]), 4)}</td>) : <td>{Array.from(e.x.slice(0, 4), (v, c) => fmt(tidy(v, scales[c]), 3)).join(', ')}, …</td>}
                    <td style={{ whiteSpace: 'nowrap' }}>{wordsFor(e)}{e.jumps && ' (an event fires here)'}{eulerUnstable(sb, e) && ' (but not as stepped)'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{eigenText(e.eigenvalues)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small secondary sb-caption">
            {isMap
              ? <>A fixed point is stable when every eigenvalue of the map’s linearization there is inside the unit circle (size below 1): each step then shrinks a small displacement.</>
              : <>A resting state is stable when every eigenvalue of the linearization there has a negative real part: a small displacement then dies away. Eigenvalues in a ± pair mean the state spirals; one positive real part among negative ones makes a saddle.</>}
            {!model.autonomous && <> The equations depend on time itself, so these are the resting states of the equations frozen at the time marker; they move as it moves.</>}
            {model.events.length > 0 && <> Events are left out: these are the resting states of the equations between jumps.</>}
            {eq.some((e) => eulerUnstable(sb, e)) && <> “Not as stepped”: the equation is stable there, but the run uses Euler steps of {model.settings.step}, which overshoot and grow (1 + step × eigenvalue lies outside the unit circle). A smaller step, or <code>method rk4</code>, cures it.</>}
          </p>
          {chosen && (
            <div className="sb-detail">
              <div>
                <h3 className="sb-panel-title">{isMap ? 'Fixed point' : 'Resting state'} {k + 1}: its eigenvalues</h3>
                <EigenPlane ev={chosen.eigenvalues} isMap={isMap} sb={sb} />
                <p className="small secondary sb-caption">{isMap ? 'Inside the circle: shrinking. Outside: growing.' : 'To the left of the vertical line: dying away. To the right: growing. Off the horizontal line: turning.'}</p>
              </div>
              <div style={{ minWidth: 0 }}>
                <h3 className="sb-panel-title">The linearization there</h3>
                {J ? (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="data num sb-matrix">
                      <thead><tr><th>{isMap ? 'next' : 'rate of'} ↓ per unit of →</th>{model.states.map((s) => <th key={s}>{s}</th>)}</tr></thead>
                      <tbody>{model.states.map((s, r) => <tr key={s}><th>{s}</th>{model.states.map((c, q) => <td key={c} style={{ color: J[r * n + q] === 0 ? theme.muted : undefined }}>{fmt(J[r * n + q], 4)}</td>)}</tr>)}</tbody>
                    </table>
                  </div>
                ) : <p className="small muted">Too large to show ({n} by {n}).</p>}
                {model.aux.length > 0 && <p className="small secondary" style={{ margin: '6px 0' }}>There: {model.aux.slice(0, 12).map((a, q) => `${a} = ${fmt(chosen.aux[q], 4)}`).join(', ')}{model.aux.length > 12 ? ', …' : ''}</p>}
                <div className="inline">
                  <button className="btn small" onClick={() => sb.setStart(Object.fromEntries(model.states.map((s, q) => [s, chosen.x[q] + 1e-3 * (1 + Math.abs(chosen.x[q])) * (q % 2 ? -1 : 1)])))}>Start a run beside it</button>
                  <button className="btn small" onClick={() => sb.show('series')}>See the run</button>
                </div>
              </div>
            </div>
          )}
        </Stale>
      )}
    </div>
  );
}

function eigenText(ev: Complex[]): string {
  // A conjugate pair is written once, with ±
  const out: string[] = [];
  for (let i = 0; i < ev.length && out.length < 6; i++) {
    const e = ev[i], pair = ev[i + 1] && Math.abs(e.im) > 1e-9 * (1 + Math.abs(e.re)) && Math.abs(ev[i + 1].re - e.re) < 1e-9 * (1 + Math.abs(e.re)) && Math.abs(ev[i + 1].im + e.im) < 1e-9 * (1 + Math.abs(e.im));
    if (pair) { out.push(`${fmt(e.re, 4)} ± ${fmt(Math.abs(e.im), 4)}i`); i++; } else out.push(fmtComplex(e.re, e.im, (v) => fmt(v, 4)));
  }
  return out.join(',  ') + (ev.length > 8 ? ', …' : '');
}

function EigenPlane({ ev, isMap, sb }: { ev: Complex[]; isMap: boolean; sb: Sb }) {
  const theme = sb.theme;
  const { boxRef, canvasRef } = useCanvas(190, (ctx, w, h) => {
    const size = Math.max(isMap ? 1.2 : 0.1, ...ev.map((e) => Math.max(Math.abs(e.re), Math.abs(e.im)))) * 1.2;
    const s = Math.min(w, h) / 2 / size, cx = w / 2, cy = h / 2;
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, cy + 0.5); ctx.lineTo(w, cy + 0.5); ctx.moveTo(cx + 0.5, 0); ctx.lineTo(cx + 0.5, h); ctx.stroke();
    if (isMap) { ctx.strokeStyle = theme.text2; ctx.beginPath(); ctx.arc(cx, cy, s, 0, 2 * Math.PI); ctx.stroke(); }
    else { ctx.strokeStyle = theme.text2; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx + 0.5, 0); ctx.lineTo(cx + 0.5, h); ctx.stroke(); }
    for (const e of ev) {
      const grows = isMap ? Math.hypot(e.re, e.im) > 1 : e.re > 0;
      ctx.fillStyle = grows ? theme.surface : theme.text; ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx + e.re * s, cy - e.im * s, 4.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText(`real part → (${fmt(size, 2)} at the edge)`, w - 4, cy - 3);
  }, [ev, isMap, theme]);
  return <div ref={boxRef} className="canvas-box" style={{ height: 190, maxWidth: 260 }}><canvas ref={canvasRef} role="img" aria-label="The eigenvalues in the complex plane" /></div>;
}
