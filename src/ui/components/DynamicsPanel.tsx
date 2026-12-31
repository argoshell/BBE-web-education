// Dynamica-style analysis of a CTRNN with its inputs frozen at the current moment:
// equilibria (stability, type, eigenvalues), the limit cycle reached from the current state
// (period, Floquet multipliers), and a one-parameter bifurcation diagram with fold and Hopf points.

import { useDeferredValue, useMemo, useRef, useState } from 'react';
import {
  equilibriumBranches, findLimitCycle, type Branch, type ParamFamily,
} from '../../sim/analysis/dynamics';
import { cycleBranches, type CycleBranch } from '../../sim/analysis/cycles';
import type { FamilySpec } from '../../sim/jobs';
import { useJob } from '../hooks/useJob';
import { Busy, Stale } from './Busy';
import type { Complex } from '../../sim/analysis/linalg';
import type { CTRNNParams } from '../../sim/core/ctrnn';
import { useCanvas } from '../hooks/useCanvas';
import { DraftNumberInput } from './controls';
import { drawXAxis, drawYTicks, fmt, linear, niceTicks } from '../plot';
import { circuitText } from '../../sim/sandbox/circuit';
import { hashFor } from '../urlState';
import { useTheme } from '../theme';

export interface FamilyOption {
  key: string;
  label: string;
  /** Current value of the parameter. */
  value: number;
  /** Default range to scan. */
  range: [number, number];
  /** Smallest value the scan may start from (time constants must stay positive). */
  min?: number;
  family: ParamFamily;
  /** The same family as plain data (vary one parameter, inputs fixed), so it can be analyzed in a worker. */
  spec?: FamilySpec;
  /** Apply a value (clicking the diagram). Omit for parameters the user cannot set directly. */
  apply?: (v: number) => void;
}

interface Props {
  circuit: CTRNNParams;
  inputs: ArrayLike<number>;
  /** Current neural state, used as the starting point for the limit cycle search. */
  state: ArrayLike<number>;
  neuronName: (i: number) => string;
  neuronColor: (i: number) => string;
  families: FamilyOption[];
  /** Note shown above the analysis (e.g. what is frozen). */
  note?: string;
}

// Stable empty results, so that a job that has not answered yet does not redraw the diagram on every render
const NO_BRANCHES: Branch[] = [];
const NO_CYCLES: CycleBranch[] = [];
const NO_ENVELOPE: { l: number; lo: number; hi: number }[] = [];

const fmtC = (c: Complex, d = 3) => (Math.abs(c.im) < 1e-9 ? fmt(c.re, d) : `${fmt(c.re, d)} ${c.im < 0 ? '−' : '+'} ${fmt(Math.abs(c.im), d)}i`);

function DynamicsPanel({ circuit, inputs, state, neuronName, neuronColor, families, note }: Props) {
  const n = circuit.size;
  // Equilibria and the limit cycle run in a worker: they follow the time cursor without blocking it
  const pointArgs = useMemo(() => ({ circuit, inputs: Array.from(inputs), state: Array.from(state) }), [circuit, inputs, state]);
  const point = useJob('dynamics.point', pointArgs);
  const eps = point.value?.eps ?? [];
  const lc = point.value?.lc ?? null;

  const count = (k: string) => eps.filter((e) => e.stability === k).length;
  const stable = count('stable'), others = eps.length - stable;
  return (
    <div>
      {note && <p className="small muted" style={{ marginBottom: 6 }}>{note}</p>}
      <h3 style={{ marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8, minHeight: 24 }}>Equilibrium points <Busy pending={point.pending} ms={point.ms} /></h3>
      {/* Everything here keeps its height while the results change with the time cursor, so the page below does not jump */}
      <p className="small" style={{ minHeight: '2.9em' }} aria-live="polite">
        {point.value
          ? <><b className="num">{eps.length}</b> found: <b className="num">{stable}</b> stable, <b className="num">{others}</b> not stable · {lc ? <><b>{lc.stable ? 'stable' : 'unstable'} limit cycle</b>, period <b className="num">{fmt(lc.period, 2)}</b></> : 'no limit cycle from the current state'}</>
          : <span className="muted">Computing…</span>}
      </p>
      <Stale pending={point.pending}>
        <EquilibriumStrip eps={eps} circuit={circuit} state={state} neuronName={neuronName} neuronColor={neuronColor} />
      </Stale>
      <div className="legend" style={{ margin: '4px 0' }}>
        <span className="chip"><svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" stroke="currentColor" strokeWidth="2.2" /><circle cx="11" cy="4" r="3" fill="currentColor" /></svg>stable equilibrium</span>
        <span className="chip"><svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" stroke="currentColor" strokeWidth="1.4" strokeDasharray="4 3" opacity="0.6" /><circle cx="11" cy="4" r="2.6" fill="none" stroke="currentColor" opacity="0.6" /></svg>saddle or unstable</span>
        <span className="chip"><svg width="18" height="8"><line x1="2" y1="4" x2="16" y2="4" stroke="currentColor" strokeWidth="3" /></svg>the circuit now (in each neuron’s color)</span>
      </div>
      <p className="small muted">Each line is one equilibrium: the output every neuron would hold there, read across the neurons. Where the circuit sits now is marked on each neuron.</p>
      <details style={{ marginTop: 4 }}>
        <summary className="small">Numbers: outputs, eigenvalues and Floquet multipliers</summary>
        <div style={{ overflow: 'auto', height: 220 }}>
          <table className="data">
            <thead>
              <tr>
                <th>#</th>
                {Array.from({ length: n }, (_, i) => <th key={i} className="num"><span className="swatch" style={{ background: neuronColor(i), marginRight: 4 }} />{neuronName(i)}</th>)}
                <th>stability</th><th>type</th><th>eigenvalues</th>
              </tr>
            </thead>
            <tbody>
              {eps.map((e, k) => (
                <tr key={k}>
                  <td className="num">{k + 1}</td>
                  {Array.from(e.outputs, (o, i) => <td key={i} className="num">{fmt(o, 3)}</td>)}
                  <td>{e.stability}</td>
                  <td>{e.type}</td>
                  <td className="num small">{e.eigenvalues.map((v) => fmtC(v)).join(',  ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ marginTop: 4 }}>Neuron outputs at each equilibrium. Classification as in Dynamica: stable / unstable / saddle / nonhyperbolic from the real parts of the eigenvalues; node / spiral / mixed from their imaginary parts.</p>
          {lc && (
            <p className="small" style={{ marginTop: 4 }}>
              Limit cycle from the current state: period <b className="num">{fmt(lc.period, 4)}</b>. Floquet multipliers: <span className="num">{lc.multipliers.map((m) => fmtC(m, 4)).join(',  ')}</span>
              <span className="muted"> (one is always ≈ 1, along the cycle; the cycle is stable when the others lie inside the unit circle).</span>
            </p>
          )}
        </div>
      </details>

      <h3 style={{ margin: '10px 0 4px' }}>Bifurcation diagram</h3>
      {families.length > 0 ? <BifurcationDiagram families={families} neuronName={neuronName} neuronColor={neuronColor} state={state} n={n} key={families.map((f) => f.key).join()} /> : <p className="small muted">No parameters to vary.</p>}
      <p className="small muted" style={{ marginTop: 4 }}>
        Analyses reimplemented after the capabilities of Beer&apos;s Dynamica package for Mathematica: Newton&apos;s method for equilibria, Newton shooting
        for limit cycles, pseudo-arclength continuation for branches. Each input to the circuit is treated as a constant, at its value at the current time.
      </p>
    </div>
  );
}

/**
 * Every equilibrium as one line across the neurons (its output in each), with where the circuit is now marked on each
 * neuron. A fixed height: the picture changes as the time cursor moves, the layout does not.
 */
function EquilibriumStrip({ eps, circuit, state, neuronName, neuronColor }: {
  eps: { outputs: ArrayLike<number>; stability: string }[]; circuit: CTRNNParams; state: ArrayLike<number>; neuronName: (i: number) => string; neuronColor: (i: number) => string;
}) {
  const theme = useTheme();
  const n = circuit.size;
  const { boxRef, canvasRef } = useCanvas(190, (ctx, w, h) => {
    const l = 34, r = 8, t = 8, b = 22;
    const col = (w - l - r) / n, X = (i: number) => l + (i + 0.5) * col, y = linear(0, 1, h - b, t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(l, t, w - l - r, h - t - b);
    drawYTicks(ctx, y, l - 5, [0, 0.5, 1], theme.grid, theme.muted, l, w - r);
    ctx.font = `${col < 26 ? 9 : 11}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = theme.muted;
    for (let i = 0; i < n; i++) ctx.fillText(neuronName(i), X(i), h - b + 5);
    // Unstable ones first, so that the stable ones are drawn over them
    const order = [...eps].sort((a, c) => Number(a.stability === 'stable') - Number(c.stability === 'stable'));
    for (const e of order) {
      const stable = e.stability === 'stable';
      ctx.strokeStyle = stable ? theme.text : theme.muted; ctx.lineWidth = stable ? 2 : 1.3; ctx.setLineDash(stable ? [] : [4, 3]);
      ctx.beginPath();
      for (let i = 0; i < n; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), y(e.outputs[i]));
      ctx.stroke(); ctx.setLineDash([]);
      for (let i = 0; i < n; i++) {
        ctx.beginPath(); ctx.arc(X(i), y(e.outputs[i]), stable ? 3.2 : 2.8, 0, 2 * Math.PI);
        ctx.fillStyle = stable ? theme.text : theme.surface2; ctx.fill();
        if (!stable) { ctx.lineWidth = 1.3; ctx.stroke(); }
      }
    }
    // The circuit now
    for (let i = 0; i < n; i++) {
      const o = 1 / (1 + Math.exp(-circuit.gains[i] * (state[i] + circuit.biases[i])));
      ctx.strokeStyle = neuronColor(i); ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(X(i) - col * 0.32, y(o)); ctx.lineTo(X(i) + col * 0.32, y(o)); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }, [eps, circuit, state, theme, neuronName, neuronColor, n]);
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label={`Outputs of the ${n} neurons at each of ${eps.length} equilibrium points, and at the current state`} />
    </div>
  );
}

const PAD = { l: 46, r: 12, t: 10, b: 34 };

function BifurcationDiagram({ families, neuronName, neuronColor, state, n }: {
  families: FamilyOption[]; neuronName: (i: number) => string; neuronColor: (i: number) => string; state: ArrayLike<number>; n: number;
}) {
  const theme = useTheme();
  const [fk, setFk] = useState(families[0].key);
  const fam = families.find((f) => f.key === fk) ?? families[0];
  const [range, setRange] = useState<[number, number]>(fam.range);
  const [neuron, setNeuron] = useState(0);
  const [showCycles, setShowCycles] = useState(false);
  const [hover, setHover] = useState<{ px: number; py: number; l: number } | null>(null);
  const geom = useRef({ w: 0, h: 0 });
  const k = Math.min(neuron, n - 1);

  // Families given as plain data are analyzed in a worker (latest request wins); others synchronously
  const spec = fam.spec ?? null;
  const branchJob = useJob('dynamics.branches', useMemo(() => (spec ? { family: spec, range } : null), [spec, range]));
  const deferredFam = useDeferredValue(fam);
  const syncBranches: Branch[] = useMemo(() => {
    if (spec) return [];
    try { return equilibriumBranches(deferredFam.family, range[0], range[1]); } catch { return []; }
  }, [spec, deferredFam, range]);
  const branches = spec ? branchJob.value ?? NO_BRANCHES : syncBranches;
  // Limit-cycle branches by continuation (on request: slower)
  const stateArr = useMemo(() => Array.from(state), [state]);
  const cycleJob = useJob('dynamics.cycles', useMemo(() => (spec && showCycles && branchJob.value ? { family: spec, range, branches: branchJob.value, state: stateArr } : null),
    [spec, showCycles, branchJob.value, range, stateArr]));
  const syncCycles: CycleBranch[] = useMemo(() => {
    if (spec || !showCycles) return [];
    try { return cycleBranches(deferredFam.family, range[0], range[1], syncBranches, state); } catch { return []; }
  }, [spec, showCycles, deferredFam, range, syncBranches, state]);
  const cycles = spec ? (showCycles ? cycleJob.value ?? NO_CYCLES : NO_CYCLES) : syncCycles;
  // Simulated attractor envelope: min / max of the output after a transient, from the current state
  const envJob = useJob('dynamics.envelope', useMemo(() => (spec && !showCycles ? { family: spec, range, state: stateArr, neuron: k } : null), [spec, showCycles, range, stateArr, k]));
  const syncEnvelope = useMemo(() => {
    if (spec || showCycles) return [];
    const out: { l: number; lo: number; hi: number }[] = [];
    const S = 40;
    for (let s = 0; s <= S; s++) {
      const l = range[0] + ((range[1] - range[0]) * s) / S;
      const c = deferredFam.family.circuit(l), I = deferredFam.family.inputs(l);
      const lc = findLimitCycle(c, I, state, { settle: 100, maxPeriod: 200, h: Math.min(0.05, Math.min(...c.taus) / 20) });
      if (lc) {
        let lo = 1, hi = 0;
        for (const y of lc.trajectory) {
          const o = 1 / (1 + Math.exp(-c.gains[k] * (y[k] + c.biases[k])));
          lo = Math.min(lo, o); hi = Math.max(hi, o);
        }
        if (hi - lo > 1e-3) out.push({ l, lo, hi });
      }
    }
    return out;
  }, [spec, deferredFam, range, state, k, showCycles]);
  const envelope = spec ? (showCycles ? NO_ENVELOPE : envJob.value ?? NO_ENVELOPE) : syncEnvelope;
  const diagramPending = spec ? branchJob.pending || (showCycles ? cycleJob.pending : envJob.pending) : false;

  const H = 300;
  const { boxRef, canvasRef, width } = useCanvas(H, (ctx, w, h) => {
    geom.current = { w, h };
    const x = linear(range[0], range[1], PAD.l, w - PAD.r), y = linear(-0.03, 1.03, h - PAD.b, PAD.t);
    drawYTicks(ctx, y, PAD.l - 6, [0, 0.25, 0.5, 0.75, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(range[0], range[1], 7), theme.axis, theme.muted, fam.label);
    // Oscillation envelope
    ctx.fillStyle = neuronColor(k);
    for (const e of envelope) for (const v of [e.lo, e.hi]) { ctx.beginPath(); ctx.arc(x(e.l), y(v), 2.5, 0, Math.PI * 2); ctx.fill(); }
    // Limit-cycle branches: max and min of the output around the cycle
    for (const cb of cycles) {
      for (const which of ['max', 'min'] as const) {
        let i = 1;
        while (i < cb.points.length) {
          const stable = cb.points[i - 1].stable && cb.points[i].stable;
          ctx.strokeStyle = neuronColor(k);
          ctx.lineWidth = stable ? 2.2 : 1.4;
          ctx.setLineDash(stable ? [] : [5, 4]);
          ctx.beginPath();
          ctx.moveTo(x(cb.points[i - 1].lambda), y(cb.points[i - 1][which][k]));
          while (i < cb.points.length && (cb.points[i - 1].stable && cb.points[i].stable) === stable) {
            ctx.lineTo(x(cb.points[i].lambda), y(cb.points[i][which][k]));
            i++;
          }
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      for (const bp of cb.bifurcations) {
        const p = cb.points.reduce((m, q) => (Math.abs(q.lambda - bp.lambda) < Math.abs(m.lambda - bp.lambda) ? q : m));
        for (const v of [p.max[k], p.min[k]]) {
          ctx.beginPath();
          ctx.moveTo(x(bp.lambda), y(v) - 6); ctx.lineTo(x(bp.lambda) + 6, y(v) + 5); ctx.lineTo(x(bp.lambda) - 6, y(v) + 5); ctx.closePath();
          ctx.fillStyle = theme.surface; ctx.fill();
          ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.stroke();
        }
      }
    }
    // Equilibrium branches
    // Draw each run of equal stability as one path so dash patterns stay continuous
    for (const b of branches) {
      let i = 1;
      while (i < b.points.length) {
        const stable = b.points[i - 1].stability === 'stable' && b.points[i].stability === 'stable';
        ctx.strokeStyle = stable ? theme.text : theme.muted;
        ctx.lineWidth = stable ? 2.2 : 1.4;
        ctx.setLineDash(stable ? [] : [5, 4]);
        ctx.beginPath();
        ctx.moveTo(x(b.points[i - 1].lambda), y(b.points[i - 1].outputs[k]));
        while (i < b.points.length && (b.points[i - 1].stability === 'stable' && b.points[i].stability === 'stable') === stable) {
          ctx.lineTo(x(b.points[i].lambda), y(b.points[i].outputs[k]));
          i++;
        }
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    // Bifurcation points
    for (const b of branches)
      for (const bp of b.bifurcations) {
        const px = x(bp.lambda), py = y(bp.outputs[k]);
        ctx.fillStyle = theme.surface;
        ctx.strokeStyle = theme.text;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (bp.kind === 'fold') ctx.rect(px - 4.5, py - 4.5, 9, 9);
        else { ctx.moveTo(px, py - 6); ctx.lineTo(px + 6, py); ctx.lineTo(px, py + 6); ctx.lineTo(px - 6, py); ctx.closePath(); }
        ctx.fill();
        ctx.stroke();
      }
    // Current value
    if (fam.value >= range[0] && fam.value <= range[1]) {
      // Secondary ink, not a neuron color
      ctx.strokeStyle = theme.text2;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.round(x(fam.value)) + 0.5, PAD.t);
      ctx.lineTo(Math.round(x(fam.value)) + 0.5, h - PAD.b);
      ctx.stroke();
    }
    if (hover) {
      ctx.strokeStyle = theme.muted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(hover.px) + 0.5, PAD.t);
      ctx.lineTo(Math.round(hover.px) + 0.5, h - PAD.b);
      ctx.stroke();
    }
  }, [branches, cycles, envelope, range, k, theme, fam.value, fam.label, hover, neuronColor]);

  const valueAt = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const { w, h } = geom.current;
    // Only inside the plot area: a click on the axis labels must not set a value outside the range
    if (px < PAD.l || px > w - PAD.r || py < PAD.t || py > h - PAD.b) return null;
    return { px, py, l: linear(range[0], range[1], PAD.l, w - PAD.r).invert(px) };
  };
  const bifs = branches.flatMap((b) => b.bifurcations).sort((a, b) => a.lambda - b.lambda);
  const cycleBifs = cycles.flatMap((c) => c.bifurcations);
  const cycleName = { lpc: 'fold of cycles', pd: 'period doubling', ns: 'torus (Neimark–Sacker)' };

  return (
    <div>
      <div className="inline small" style={{ marginBottom: 6 }}>
        <span className="muted">vary</span>
        <select aria-label="Parameter to vary" value={fam.key} onChange={(e) => { const f = families.find((q) => q.key === e.target.value)!; setFk(f.key); setRange(f.range); }}>
          {families.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
        </select>
        <DraftNumberInput aria-label="Range from" style={{ width: 64 }} value={range[0]} step={0.5}
          accept={(v) => v < range[1] && v >= (fam.min ?? -Infinity)} onChange={(v) => setRange([v, range[1]])} />
        <DraftNumberInput aria-label="Range to" style={{ width: 64 }} value={range[1]} step={0.5}
          accept={(v) => v > range[0]} onChange={(v) => setRange([range[0], v])} />
        <span className="muted">show</span>
        <select aria-label="Neuron output shown" value={k} onChange={(e) => setNeuron(Number(e.target.value))}>{Array.from({ length: n }, (_, i) => <option key={i} value={i}>{neuronName(i)} output</option>)}</select>
        <label className="chip"><input type="checkbox" checked={showCycles} onChange={(e) => setShowCycles(e.target.checked)} />follow limit-cycle branches (slower)</label>
      </div>
      <div className="legend" style={{ marginBottom: 4 }}>
        <span className="chip"><svg width="18" height="8"><line x1="1" y1="4" x2="17" y2="4" stroke={theme.text} strokeWidth="2.2" /></svg>stable equilibria</span>
        <span className="chip"><svg width="18" height="8"><line x1="1" y1="4" x2="17" y2="4" stroke={theme.muted} strokeWidth="1.4" strokeDasharray="5 4" /></svg>unstable</span>
        <span className="chip">□ fold (saddle-node) · ◇ Hopf</span>
        {showCycles
          ? <span className="chip"><svg width="18" height="8"><line x1="1" y1="4" x2="17" y2="4" stroke={neuronColor(k)} strokeWidth="2.2" /></svg>limit cycle max / min (dashed: unstable) · △ cycle bifurcation</span>
          : <span className="chip"><span className="swatch" style={{ background: neuronColor(k), borderRadius: 5 }} />simulated limit-cycle min / max</span>}
        <span className="chip"><span className="swatch" style={{ width: 2, background: theme.text2 }} />current value</span>
      </div>
      <div ref={boxRef} className="canvas-box" style={{ opacity: diagramPending ? 0.6 : 1, transition: 'opacity 0.2s' }}>
        <canvas ref={canvasRef} style={{ cursor: fam.apply ? 'pointer' : 'crosshair' }} role="img"
          aria-label={`Bifurcation diagram: ${neuronName(k)} output against ${fam.label}`}
          onMouseMove={(e) => setHover(valueAt(e))} onMouseLeave={() => setHover(null)}
          onClick={(e) => { const v = valueAt(e); if (v) fam.apply?.(Number(v.l.toFixed(3))); }} />
        {/* Over the plot's corner, so that it takes no room of its own when it comes and goes */}
        <span style={{ position: 'absolute', top: 2, right: 6, pointerEvents: 'none' }}><Busy pending={diagramPending} /></span>
        {hover && (
          <div className="tooltip num" style={{ left: Math.min(hover.px + 12, width - 160), top: 8 }}>
            {fam.label} = {fmt(hover.l, 3)}{fam.apply ? <><br /><span className="muted">click to set</span></> : null}
          </div>
        )}
      </div>
      {(
        <p className="small" style={{ marginTop: 4, minHeight: '2.9em' }}>
          {!diagramPending && bifs.length + cycleBifs.length === 0 && <span className="muted">No bifurcations in this range.</span>}
          {bifs.map((b, i) => <span key={i} className="num" style={{ marginRight: 12 }}>{b.kind === 'fold' ? '□ fold' : '◇ Hopf'} at {fmt(b.lambda, 3)}</span>)}
          {cycleBifs.map((b, i) => <span key={'c' + i} className="num" style={{ marginRight: 12 }}>△ {cycleName[b.kind]} at {fmt(b.lambda, 3)} (period {fmt(b.period, 2)})</span>)}
        </p>
      )}
    </div>
  );
}

/** Collapsible card that runs the analysis only when opened. */
export function DynamicsCard({ startOpen = false, ...props }: Props & { /** Open from the start (a lab view of its own). */ startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  // The circuit written out as a model for the sandbox: its inputs held at their present values, starting from the
  // present state (the body and the world are left behind)
  const toSandbox = () => {
    const text = circuitText(props.circuit, {
      title: `A circuit of ${props.circuit.size} neuron${props.circuit.size === 1 ? '' : 's'}, from a lab`,
      notes: ['The circuit alone: its inputs I are held at the values they had when it was sent here,', 'and it starts from the state it was in. The body and the world are left out.'],
      inputs: Array.from(props.inputs), start: Array.from(props.state),
    });
    window.location.hash = hashFor('sandbox', { text });
  };
  return (
    <div className="card">
      <div className="card-head">
        <h2>Dynamics</h2>
        <span className="muted small">equilibria, limit cycles and bifurcations, in the spirit of Beer&apos;s Dynamica</span>
        <div className="spacer" />
        <button className="btn small" title="The circuit alone, as equations to analyze and change, with its inputs held as they are now" onClick={toSandbox}>Open in the sandbox</button>
        <button className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Analyze'}</button>
      </div>
      {open ? <DynamicsPanel {...props} /> : (
        <p className="small muted">
          Finds every equilibrium of the circuit with its eigenvalues, stability and type; the limit cycle reached from the current state with its
          period and Floquet multipliers; and a bifurcation diagram over any parameter, marking folds and Hopf bifurcations.
        </p>
      )}
    </div>
  );
}

