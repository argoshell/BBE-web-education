// Figures for "Two-neuron parameter space": the plane of the two biases (each point a circuit),
// bifurcation diagrams along lines through it, and samples of random circuits.

import { useEffect, useMemo, useRef, useState } from 'react';
import { activeBiasRange, centerCrossingBiases, circuitAt, classifyTwoNeuron, defaultBox, inputSpaceCurves, type BiasPlaneSpec, type LineDiagram } from '../../../sim/analysis/biasMap';
import { PlaneSlice } from '../../../sim/analysis/phasePlane';
import { centerOutlook, foldEnds, reach, equilibriumTests, type PushTest } from '../../../sim/analysis/twoNeuron';
import type { CTRNNParams } from '../../../sim/core/ctrnn';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha } from '../../theme';
import { classInfo } from './classes';
import { circuitPlace, fmt, neuronRow, sub, type PlanePoint } from '../ctrnn/circuitEq';
import { dot, PAD, polyline } from '../ctrnn/draw';
import { PhasePlane } from '../ctrnn/plane';
import { Balance, EqFrame, LiveEquation, type EqTerm, type Place } from '../Equation';
import { useLiveCircuit, type Live } from '../useLive';
import { CircuitDiagram, LiveControls, SignKey } from '../views';
import { Figure, Scrub, Sym } from '../widgets';

export type Point = [number, number];
export interface Weights { w: number[]; taus: number[] }

const PANEL_Y0 = [0.3, -0.2];

const classLabel = (eq: number, rhythm: boolean) => (rhythm ? (eq === 1 ? 'a rhythm around one unstable equilibrium' : `a rhythm and ${eq} equilibria`) : eq === 1 ? '1 equilibrium' : `${eq} equilibria`);

// ------------------------------------------------------------------ the map, computed progressively in a worker

const RES = 64, SLICE = 8;

/** Class codes over the box (row 0 at the bottom), filled in a few rows at a time; -1 where not yet computed. */
function useBiasMap(spec: BiasPlaneSpec | null): { codes: Int8Array | null; done: number } {
  const basis = spec ? JSON.stringify(spec) : '';
  const [prog, setProg] = useState<{ basis: string; row: number; codes: Int8Array }>({ basis: '', row: 0, codes: new Int8Array(0) });
  const cur = prog.basis === basis ? prog : { basis, row: 0, codes: new Int8Array(RES * RES).fill(-1) };
  const args = useMemo(() => (spec && cur.row < RES ? { spec, res: RES, row0: cur.row, row1: Math.min(RES, cur.row + SLICE) } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [basis, cur.row]);
  useJob('map.rows', args, { onResult: (rows, a) => setProg((p) => {
    const b = JSON.stringify(a.spec);
    const base = p.basis === b ? p : { basis: b, row: 0, codes: new Int8Array(RES * RES).fill(-1) };
    if (base.row !== a.row0) return base;
    const next = base.codes.slice();
    next.set(rows, a.row0 * RES);
    return { basis: b, row: a.row1, codes: next };
  }) });
  return { codes: spec ? cur.codes : null, done: cur.row / RES };
}

export interface MapLine { from: Point; to: Point; label: string }

interface MapCanvasProps {
  spec: BiasPlaneSpec;
  codes: Int8Array | null;
  done: number;
  point: Point;
  setPoint: (p: Point) => void;
  classes?: boolean;
  curves?: boolean;
  saturation?: boolean;
  lines?: MapLine[];
  /** The bias being read in the equation (0 or 1): a line runs from the dot to that bias's axis. */
  guide?: 0 | 1 | null;
  /** Filled with a function that says where the dot's value of a bias is on its axis. */
  placeRef?: React.RefObject<((k: 0 | 1) => Place) | null>;
}

// One shared empty list: a new array per render would redraw the whole map every time the article re-renders
const NO_LINES: MapLine[] = [];

/** The plane of the two biases: each point is a circuit; drag or click to choose one. */
function MapCanvas({ spec, codes, done, point, setPoint, classes = true, curves = false, saturation = false, lines = NO_LINES, guide = null, placeRef }: MapCanvasProps) {
  const theme = useTheme();
  const curvesJob = useJob('map.curves', curves ? spec : null);
  const curveData = curves && curvesJob.args === spec ? curvesJob.value : undefined;
  const { t1, t2 } = spec.box;
  const cc = centerCrossingBiases(spec.weights);
  const scales = useRef<{ x: ReturnType<typeof linear>; y: ReturnType<typeof linear> } | null>(null);
  const { boxRef, canvasRef } = useCanvas((wd) => Math.min(wd, 400), (ctx, W, H) => {
    const S = Math.min(W, H);
    const x = linear(t1[0], t1[1], PAD.l, S - PAD.r), y = linear(t2[0], t2[1], H - PAD.b, H - PAD.b - (S - PAD.l - PAD.r));
    scales.current = { x, y };
    ctx.fillStyle = theme.surface2; ctx.fillRect(x(t1[0]), y(t2[1]), x(t1[1]) - x(t1[0]), y(t2[0]) - y(t2[1]));
    drawYTicks(ctx, y, PAD.l - 4, niceTicks(t2[0], t2[1], 5), theme.grid, theme.muted, x(t1[0]), x(t1[1]));
    drawXAxis(ctx, x, H - PAD.b, x(t1[0]), x(t1[1]), niceTicks(t1[0], t1[1], 5), theme.axis, theme.muted, 'bias θ₁ of neuron 1');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (y(t2[0]) + y(t2[1])) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('bias θ₂ of neuron 2', 0, 0); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(x(t1[0]), y(t2[1]), x(t1[1]) - x(t1[0]), y(t2[0]) - y(t2[1])); ctx.clip();
    if (codes) {
      const cw = (x(t1[1]) - x(t1[0])) / RES, ch = (y(t2[0]) - y(t2[1])) / RES;
      const colors = new Map<number, string | null>();
      for (let b = 0; b < RES; b++) for (let k = 0; k < RES; k++) {
        const code = codes[b * RES + k];
        if (code < 0) continue;
        let col = colors.get(code);
        if (col === undefined) { col = classInfo(theme, code).color ?? null; colors.set(code, col); }
        if (!col) continue;
        const xa = Math.round(x(t1[0]) + k * cw), xb = Math.round(x(t1[0]) + (k + 1) * cw);
        const ya = Math.round(y(t2[0]) - (b + 1) * ch), yb = Math.round(y(t2[0]) - b * ch);
        ctx.fillStyle = col; ctx.fillRect(xa, ya, xb - xa, yb - ya);
      }
    }
    if (saturation) {
      // Beer (2006): outside these bias ranges a neuron is saturated off or on, whatever the other neuron does
      const r1 = activeBiasRange(spec.weights[0], spec.weights[2]), r2 = activeBiasRange(spec.weights[3], spec.weights[1]);
      ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]);
      for (const v of r1) { ctx.beginPath(); ctx.moveTo(x(v), y(t2[0])); ctx.lineTo(x(v), y(t2[1])); ctx.stroke(); }
      for (const v of r2) { ctx.beginPath(); ctx.moveTo(x(t1[0]), y(v)); ctx.lineTo(x(t1[1]), y(v)); ctx.stroke(); }
      ctx.setLineDash([]);
      ctx.fillStyle = theme.text2; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
      const mid1 = (r1[0] + r1[1]) / 2, mid2 = (r2[0] + r2[1]) / 2;
      ctx.fillText('1 off', x((t1[0] + r1[0]) / 2), y(mid2) + 4); ctx.fillText('1 on', x((r1[1] + t1[1]) / 2), y(mid2) + 4);
      ctx.fillText('2 off', x(mid1), y((t2[0] + r2[0]) / 2) + 4); ctx.fillText('2 on', x(mid1), y((r2[1] + t2[1]) / 2) + 4);
      ctx.textAlign = 'left';
    }
    if (curveData) {
      ctx.lineWidth = 1.6;
      for (const c of curveData.fold) { ctx.strokeStyle = withAlpha(theme.text, 0.75); polyline(ctx, c.map(([a, b]): [number, number] => [x(a), y(b)])); ctx.stroke(); }
      ctx.setLineDash([3, 3]);
      for (const c of curveData.hopf) { ctx.strokeStyle = theme.text; polyline(ctx, c.map(([a, b]): [number, number] => [x(a), y(b)])); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    for (const l of lines) {
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x(l.from[0]), y(l.from[1])); ctx.lineTo(x(l.to[0]), y(l.to[1])); ctx.stroke();
      ctx.fillStyle = theme.accent; ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(l.label, x(l.to[0]) - 4 - ctx.measureText(l.label).width, y(l.to[1]) - 6);
    }
    // Center-crossing circuit
    ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x(cc[0]) - 5, y(cc[1])); ctx.lineTo(x(cc[0]) + 5, y(cc[1])); ctx.moveTo(x(cc[0]), y(cc[1]) - 5); ctx.lineTo(x(cc[0]), y(cc[1]) + 5); ctx.stroke();
    ctx.restore();
    // The bias being read: from the dot to its value on that bias's axis
    if (guide !== null) {
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(x(point[0]), y(point[1]));
      if (guide === 0) ctx.lineTo(x(point[0]), y(t2[0])); else ctx.lineTo(x(t1[0]), y(point[1]));
      ctx.stroke(); ctx.setLineDash([]);
    }
    // The chosen circuit
    dot(ctx, x(point[0]), y(point[1]), 7, theme.accent, theme.surface);
    if (classes && done < 1) { ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.fillText(`mapping… ${Math.round(done * 100)}%`, x(t1[0]) + 6, y(t2[1]) + 14); }
  }, [codes, done, curveData, saturation, lines, point, spec, theme, guide]);
  useEffect(() => {
    if (!placeRef) return;
    placeRef.current = (k) => { const sc = scales.current; return sc ? { el: canvasRef.current, x: k === 0 ? sc.x(point[0]) : sc.x(t1[0]), y: k === 0 ? sc.y(t2[0]) : sc.y(point[1]) } : null; };
  });
  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = scales.current; if (!s) return;
    const r = e.currentTarget.getBoundingClientRect();
    const a = Math.max(t1[0], Math.min(t1[1], s.x.invert(e.clientX - r.left))), b = Math.max(t2[0], Math.min(t2[1], s.y.invert(e.clientY - r.top)));
    setPoint([Math.round(a * 20) / 20, Math.round(b * 20) / 20]);
  };
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} style={{ cursor: 'crosshair', touchAction: 'none' }} role="img"
        aria-label={`Bias plane; chosen circuit at theta1 ${point[0].toFixed(2)}, theta2 ${point[1].toFixed(2)}`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }}
        onPointerMove={(e) => { if (e.buttons) pick(e); }} />
    </div>
  );
}

/** Legend for the classes present on a map. */
function ClassLegend({ codes }: { codes: number[] }) {
  const theme = useTheme();
  return (
    <div className="legend">
      {codes.map((c) => { const k = classInfo(theme, c); return <span key={c} className="chip"><span className="swatch" style={{ background: k.color ?? theme.surface2, border: `1px solid ${theme.grid}` }} />{k.label}</span>; })}
    </div>
  );
}

// ------------------------------------------------------------------ the circuit at the chosen point

/** The circuit at a point of the bias plane, running, and where its phase plane and circuit diagram are on the page. */
interface CircuitAt {
  circuit: CTRNNParams;
  live: Live;
  point: Point;
  /** The figure's frame: the simulation pauses while it is off screen, and the circuit diagram is looked up inside it. */
  boxRef: React.RefObject<HTMLDivElement | null>;
  planeRef: React.RefObject<PlanePoint>;
}

function useCircuitAt(spec: Pick<BiasPlaneSpec, 'weights' | 'taus'>, point: Point): CircuitAt {
  const circuit = useMemo(() => circuitAt(spec, point[0], point[1]), [spec, point]);
  const boxRef = useRef<HTMLDivElement>(null), planeRef = useRef<PlanePoint>(null);
  const live = useLiveCircuit(circuit, { speed: 10, window: 60, y0: PANEL_Y0, box: boxRef });
  return { circuit, live, point, boxRef, planeRef };
}

/** The circuit's equilibria with their two numbers, and the one being read (the nearest to the one last chosen). */
interface EquilibriumChoice { rests: PushTest[]; k: number; choose: (i: number) => void }

function useEquilibria(circuit: CTRNNParams): EquilibriumChoice {
  const rests = useMemo(() => equilibriumTests(circuit), [circuit]);
  const [want, setWant] = useState<[number, number] | null>(null);
  const k = useMemo(() => {
    let best = 0, d = Infinity;
    if (want) rests.forEach((r, i) => { const e = Math.hypot(r.o[0] - want[0], r.o[1] - want[1]); if (e < d) { d = e; best = i; } });
    return best;
  }, [rests, want]);
  return { rests, k, choose: (i) => setWant(rests[i].o) };
}

const GLYPH = { stable: '●', unstable: '○', saddle: '⊖' } as const;

/** What a small push does at one equilibrium: T and D from each neuron's own rate and the loop through both, with the verdict. */
function PushEquation({ circuit, rest, planeRef }: { circuit: CTRNNParams; rest: EquilibriumChoice; planeRef: React.RefObject<PlanePoint> }) {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);
  const [pick, setPick] = useState<string | null>(null);
  const { rests, k } = rest, r = rests[k];
  if (!r) return null;
  const w = circuit.weights, tau = circuit.taus, lone = rests.length === 1;
  const place = (id: string): Place => { const p = planeRef.current; return !p ? null : id === 'a1' ? p(r.o[0], 0) : id === 'a2' ? p(0, r.o[1]) : p(r.o[0], r.o[1]); };
  const own = (i: 0 | 1) => {
    const me = i + 1, ww = w[i * 3], back = ww * r.slope[i];
    return <>Neuron {me} by itself. A push to it comes back through its own loop as w<sub>{me}{me}</sub> s<sub>{me}</sub> = {fmt(ww)} × {r.slope[i].toFixed(2)} = {fmt(back)} of itself, against the leak’s 1{tau[i] === 1 ? '' : <>, all divided by τ<sub>{me}</sub> = {fmt(tau[i])}</>}.
      {' '}{r.a[i] < 0 ? `The leak wins: left to itself, a push to neuron ${me} would die away.` : `The loop wins: left to itself, a push to neuron ${me} would grow.`} The slope s<sub>{me}</sub> is
      at most one quarter, where the output is one half; this equilibrium is at {r.o[i].toFixed(2)} on neuron {me}’s axis.</>;
  };
  const items: (EqTerm | string)[] = [
    { id: 'T', sym: <Sym>T</Sym>, say: 'T', value: r.T, about: <>The two growth rates of a small push from this equilibrium, added together. It is simply the two neurons’ own rates, summed. Where it is 0 with <Sym>D</Sym> positive, a push neither grows nor dies away: a Hopf point.</> },
    '=',
    { id: 'a1', sym: sub('a', 1, c1), say: 'a 1', value: r.a[0], color: c1, about: own(0) },
    '+',
    { id: 'a2', sym: sub('a', 2, c2), say: 'a 2', value: r.a[1], color: c2, about: own(1) },
    '\n',
    { id: 'D', sym: <Sym>D</Sym>, say: 'D', value: r.D, about: <>The two growth rates multiplied{r.turn > 0 ? <>, plus the square of the turning rate, since pushes turn here: {fmt(r.growth[0])}² + {fmt(r.turn)}²</> : <>: {fmt(r.growth[0])} × {fmt(r.growth[1])}</>}. Negative means one rate is positive and the other negative. It is 0 exactly where this equilibrium merges with a neighbor: a fold.</> },
    '=',
    { id: 'aa', sym: <>{sub('a', 1, c1)} {sub('a', 2, c2)}</>, say: 'a 1 times a 2', value: r.a[0] * r.a[1], about: <>The two neurons’ own rates multiplied: {fmt(r.a[0])} × {fmt(r.a[1])}.</> },
    '−',
    { id: 'L', sym: <Sym>L</Sym>, say: 'L', value: r.loop, about: <>Once round the loop through both neurons. A push to neuron 1 reaches neuron 2 as w<sub>12</sub> s<sub>1</sub> of itself, and comes back as w<sub>21</sub> s<sub>2</sub> of that:
      {' '}{fmt(w[1])} × {r.slope[0].toFixed(2)} × {fmt(w[2])} × {r.slope[1].toFixed(2)}. {r.loop < 0 ? 'Negative, because one connection excites and the other inhibits: what comes back opposes the push. That is what makes pushes turn.' : r.loop > 0 ? 'Positive: what comes back adds to the push.' : 'Zero: nothing comes back.'}</> },
    // Two pieces to a line of definitions, so that a narrow panel breaks the line between them and not inside one
    '\n', 'where a₁ = (w₁₁ s₁ − 1) / τ₁', '\u00a0and a₂ = (w₂₂ s₂ − 1) / τ₂',
    '\n', 'where L = w₁₂ s₁ · w₂₁ s₂ / (τ₁ τ₂)', '\u00a0and sᵢ = oᵢ (1 − oᵢ)',
  ];
  const rates = r.turn > 0 ? <>growth rate {fmt(r.growth[0])}, turning once in {((2 * Math.PI) / r.turn).toFixed(1)}</> : <>growth rates {fmt(r.growth[0])} and {fmt(r.growth[1])}</>;
  return (
    <div className="xp-equil">
      <div className="xp-equil-pick" role="group" aria-label="Equilibria of the circuit at the dot">
        <span>A small push from the equilibrium at</span>
        {rests.map((q, i) => <button key={i} className="btn small" aria-pressed={i === k} onClick={() => rest.choose(i)}
          aria-label={`outputs ${q.o[0].toFixed(2)} and ${q.o[1].toFixed(2)}, ${q.fate === 'saddle' ? 'a saddle' : q.fate}`}>{GLYPH[q.fate]} ({q.o[0].toFixed(2)}, {q.o[1].toFixed(2)})</button>)}
      </div>
      <LiveEquation label="T equals a1 plus a2; D equals a1 times a2 minus L" pick={pick} onPick={setPick} place={place} items={items} />
      <p className="xp-readout xp-verdict">
        {Math.abs(r.D) < 0.005 ? <><Sym>D</Sym> is 0 to two decimals, so one of the two growth rates is 0: along one direction a push neither grows nor dies away. That is a <b>fold</b>, where this equilibrium is merging with a neighbor.</>
          : r.D > 0 && Math.abs(r.T) < 0.005 ? <><Sym>T</Sym> is 0 to two decimals with <Sym>D</Sym> positive: a push neither grows nor dies away. It circles, once in 2π / √<Sym>D</Sym> = {((2 * Math.PI) / Math.sqrt(r.D)).toFixed(1)}. That is a <b>Hopf point</b>.</>
            : r.D < 0 ? <><Sym>D</Sym> is negative, so one growth rate is positive and the other negative ({rates}): a push grows in one direction and dies away in the other. A <b>saddle</b>: the circuit can’t stay here.</>
              : r.T < 0 ? <><Sym>D</Sym> is positive, so the two growth rates have the same sign, and <Sym>T</Sym> is negative, so both are negative ({rates}): every push dies away. <b>Stable</b>: a resting state.</>
                : <><Sym>D</Sym> is positive, so the two growth rates have the same sign, and <Sym>T</Sym> is positive, so both are positive ({rates}): every push grows. <b>Unstable</b>{lone ? ': it is the only equilibrium, so the circuit has nowhere to rest and has to cycle.' : '.'}</>}
      </p>
    </div>
  );
}

function CircuitPanel({ circuit, live, point, planeRef, weights: w, showDiagram = true, focus = null, children }: Pick<CircuitAt, 'circuit' | 'live' | 'point' | 'planeRef'> & { weights: number[]; showDiagram?: boolean; focus?: 0 | 1 | null; children?: React.ReactNode }) {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);
  const k = useMemo(() => classifyTwoNeuron(circuit), [circuit]);
  return (
    <div>
      <h3 className="xp-panel-title">The circuit at the dot</h3>
      <PhasePlane circuit={circuit} live={live} maxSize={340} focus={focus} pointRef={planeRef} />
      <p className="xp-readout" style={{ marginTop: 6 }}>
        θ₁ = <b>{point[0].toFixed(2)}</b>, θ₂ = <b>{point[1].toFixed(2)}</b>: {classLabel(k.equilibria, k.rhythm)}
        {k.rhythm && (Number.isFinite(k.period) ? <>, period <b>{k.period.toFixed(1)}</b></> : <>, too slow to time here</>)}
      </p>
      {children}
      {showDiagram && (
        <>
          <CircuitDiagram outputs={live.o} labels={['neuron 1', 'neuron 2']} colors={[c1, c2]} size={200}
            edges={[{ from: 0, to: 0, w: w[0] }, { from: 1, to: 1, w: w[3] }, { from: 0, to: 1, w: w[1] }, { from: 1, to: 0, w: w[2] }]} />
          <div style={{ textAlign: 'center' }}><SignKey /></div>
        </>
      )}
      <LiveControls live={live} />
    </div>
  );
}

// ------------------------------------------------------------------ what each neuron can receive, against its fold

/** One strip per neuron: the inputs for which it has a choice of resting states, and what it can receive at the dot. */
function ReachBars({ spec, point }: { spec: BiasPlaneSpec; point: Point }) {
  const theme = useTheme();
  const cs = [neuronColor(theme, 1), neuronColor(theme, 2)], w = spec.weights;
  return (
    <div className="xp-reach">
      <h3 className="xp-panel-title">What each neuron can receive</h3>
      {([0, 1] as const).map((i) => {
        const me = i + 1, you = 2 - i, wIn = w[i === 0 ? 2 : 1], r = reach(w, point, i), box = i === 0 ? spec.box.t1 : spec.box.t2;
        const lo = Math.min(box[0] + Math.min(0, wIn), r.fold?.[0] ?? Infinity) - 0.5, hi = Math.max(box[1] + Math.max(0, wIn), r.fold?.[1] ?? -Infinity) + 0.5;
        const pct = (v: number) => `${(100 * (v - lo)) / (hi - lo)}%`, wide = (a: number, b: number) => `${(100 * (b - a)) / (hi - lo)}%`;
        const from = <>its bias plus {wIn < 0 ? <>{fmt(wIn)} to 0</> : <>0 to {fmt(wIn)}</>} from neuron {you}</>;
        return (
          <div key={i} className="xp-reach-row">
            <div className="xp-reach-track" role="img" aria-label={`Neuron ${me} can receive between ${r.range[0].toFixed(2)} and ${r.range[1].toFixed(2)}${r.fold ? `; its fold runs from ${r.fold[0].toFixed(2)} to ${r.fold[1].toFixed(2)}` : ''}`}>
              {r.fold && <span className="fold" style={{ left: pct(r.fold[0]), width: wide(r.fold[0], r.fold[1]), background: withAlpha(cs[i], 0.45), borderColor: cs[i] }} />}
              <span className="range" style={{ left: pct(r.range[0]), width: wide(r.range[0], r.range[1]), borderColor: theme.text }} />
            </div>
            <div className="xp-reach-axis" aria-hidden="true"><span>{fmt(lo)}</span><span>what neuron {me} receives, bias included</span><span>{fmt(hi)}</span></div>
            <p className="xp-readout">
              <b style={{ color: cs[i] }}>Neuron {me}</b> can receive between <b>{fmt(r.range[0])}</b> and <b>{fmt(r.range[1])}</b> ({from}).{' '}
              {!r.fold ? <>With a self-weight of 4 or less it has no fold; it is {r.state === 'active' ? 'able to take part' : `${r.state} whatever neuron ${you} does`}.</>
                : r.state === 'off' ? <>All of that is below {fmt(r.fold[0])}, where its fold begins: it is <b>off</b> whatever neuron {you} does.</>
                  : r.state === 'on' ? <>All of that is above {fmt(r.fold[1])}, where its fold ends: it is <b>on</b> whatever neuron {you} does.</>
                    : <>That overlaps its fold ({fmt(r.fold[0])} to {fmt(r.fold[1])}), so neuron {me} is not pinned: what it does depends on neuron {you}, and it can <b>take part</b>.</>}
            </p>
          </div>
        );
      })}
      <div className="legend">
        <span className="chip"><span className="swatch" style={{ background: withAlpha(theme.muted, 0.45), border: `1px solid ${theme.muted}` }} />the fold: inputs that give the neuron three equilibria</span>
        <span className="chip"><span className="swatch xp-reach-key" style={{ borderColor: theme.text }} />what the neuron can receive</span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ what step 5's formula says about the chosen weights

function CenterNote({ weights: w }: { weights: number[] }) {
  const look = useMemo(() => centerOutlook(w), [w]);
  const k = useMemo(() => { const [t1, t2] = centerCrossingBiases(w); return classifyTwoNeuron(circuitAt({ weights: w, taus: [1, 1] }, t1, t2)); }, [w]);
  const equal = w[0] === w[3] && Math.abs(w[1]) === Math.abs(w[2]), c = Math.abs(w[2]);
  const numbers = look.turn > 0
    ? <>a small push grows at {equal && <>−1 + w/4 = </>}<b>{fmt(look.growth[0])}</b> and turns at {equal && <>c/4 = </>}<b>{fmt(look.turn)}</b></>
    : <>a small push grows at {equal && w[1] === w[2] && <>−1 + w/4 ± c/4 = </>}<b>{fmt(look.growth[0])}</b> and <b>{fmt(look.growth[1])}</b></>;
  const folds = look.fold > 0 ? <>each fold is <b>{look.fold.toFixed(2)}</b> wide against a cross-weight of {fmt(c)}</> : <>there are no folds</>;
  return (
    <span>
      At the center-crossing circuit (+), by step 5’s formula, {numbers}.{' '}
      {look.says === 'edge' ? <>A rate of exactly 0: the center is on the edge between two kinds of behavior, and the smallest change of weight tips it.</>
        : look.says === 'attracts' ? <>Negative, so every push dies away: the center circuit rests at its one resting state.</>
          : look.says === 'watershed' ? <>One rate is positive and one negative, so the center is a saddle, the watershed between two resting states.</>
            : look.turn > 0 ? (k.equilibria === 1 ? <>Positive, so pushes spiral outward. And {folds}, too narrow to hook round the other curve and make another place to rest: the center circuit cycles.</>
              : <>Positive, so pushes spiral outward, but {folds}, wide enough to hook round the other curve: the curves cross {k.equilibria} times, and the circuit {k.rhythm ? <>can come to rest at one of {k.stable} stable states or cycle</> : <>comes to rest at one of {k.stable} stable states</>}.</>)
              : <>Both positive, so every push grows, and the circuit ends at one of {k.stable} stable states away from the center ({k.equilibria} equilibria in all; {folds}).</>}
    </span>
  );
}

// ------------------------------------------------------------------ map figure

export interface MapFigureProps extends Omit<MapCanvasProps, 'spec' | 'codes' | 'done' | 'guide' | 'placeRef'> {
  weights: Weights;
  /** Controls that change only the map: shown in the map's own caption. */
  mapControls?: React.ReactNode;
  caption?: React.ReactNode;
  legend?: boolean;
  /** The circuit's two equations, after the panels: 'biases' underlines the two numbers the dot sets. */
  equations?: 'biases' | 'all';
  /** With the phase plane, what a small push does at each equilibrium. */
  tests?: boolean;
  /** With the map, what each neuron can receive against its fold. */
  reachBars?: boolean;
  /** In the map's caption, what step 5's formula says about the center-crossing circuit. */
  centerNote?: boolean;
}

export function MapFigure({ weights, point, setPoint, classes = true, curves, saturation, lines, mapControls, caption, legend = true, equations, tests, reachBars, centerNote }: MapFigureProps) {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);
  const spec = useMemo<BiasPlaneSpec>(() => ({ weights: weights.w, taus: weights.taus, box: defaultBox(weights.w) }), [weights]);
  const { codes, done } = useBiasMap(classes ? spec : null);
  const present = useMemo(() => (codes ? [...new Set(Array.from(codes).filter((c) => c >= 0))].sort((a, b) => (a & 1) - (b & 1) || a - b) : []), [codes]);
  const { circuit, live, boxRef, planeRef } = useCircuitAt(spec, point), rest = useEquilibria(circuit);
  const [pick, setPick] = useState<string | null>(null);
  const onMap = useRef<((k: 0 | 1) => Place) | null>(null);
  // The time constants are the one thing here with no place in a plot: where they can be set, they are at their control
  const tauAt = (): Place => { const el = boxRef.current?.querySelector<HTMLElement>('[role="slider"][aria-label="time constant ratio"]'); return el ? { el, x: el.offsetWidth / 2, y: el.offsetHeight - 8, bare: true } : null; };
  const place = (id: string): Place => (id.startsWith('theta') ? onMap.current?.(id === 'theta1' ? 0 : 1) ?? null : circuitPlace(id, { box: boxRef.current, point: planeRef.current, o: live.o, tau: tauAt }));
  const bias = (i: 0 | 1): EqTerm => ({
    id: `theta${i + 1}`, sym: sub('θ', i + 1), say: `theta ${i + 1}`, value: point[i], isNew: equations === 'biases',
    about: <>Neuron {i + 1}’s bias, which shifts its threshold: the dot’s place along the map’s {i === 0 ? 'horizontal' : 'vertical'} axis. Drag the dot {i === 0 ? 'sideways' : 'up or down'} and this is the only number in the equations that you change.</>,
  });
  const eq = { circuit, y: live.y, colors: [c1, c2] as [string, string], tauWhere: equations === 'all' ? 'set by the control for τ₂ / τ₁ in the map’s caption, with neuron 1’s kept at 1. Every circuit on the map shares them' : 'the same for every circuit on this map, so it has no place in the picture (part 1 marked it as a stretch of time on a trace)' };
  return (
    <Figure wide caption={caption}>
      <EqFrame>
        <div className="xp-fig-grid" ref={boxRef}>
          <div>
            <h3 className="xp-panel-title">Every circuit with these weights</h3>
            <MapCanvas spec={spec} codes={codes} done={done} point={point} setPoint={setPoint} classes={classes} curves={curves} saturation={saturation} lines={lines}
              guide={pick === 'theta1' ? 0 : pick === 'theta2' ? 1 : null} placeRef={onMap} />
            <div className="xp-panel-caption">
              {classes && legend && <ClassLegend codes={present} />}
              {curves && <span>Solid lines: folds (saddle-node bifurcations), where <Sym>D</Sym> = 0 at an equilibrium. Dotted: Hopf bifurcations, where <Sym>T</Sym> = 0. +: the center-crossing circuit.</span>}
              {mapControls && <div className="xp-panel-controls">{mapControls}</div>}
              {centerNote && <CenterNote weights={weights.w} />}
              <span className="xp-canvas-hint">Drag or click in the map to choose a circuit.</span>
            </div>
            {reachBars && <ReachBars spec={spec} point={point} />}
          </div>
          <CircuitPanel circuit={circuit} live={live} point={point} planeRef={planeRef} weights={weights.w} focus={pick?.startsWith('rate') ? (pick.endsWith('2') ? 1 : 0) : null}>
            {tests && <PushEquation circuit={circuit} rest={rest} planeRef={planeRef} />}
          </CircuitPanel>
        </div>
        {equations && <LiveEquation label="tau 1 times dy1/dt equals minus y1 plus w11 o1 plus w21 o2; tau 2 times dy2/dt equals minus y2 plus w22 o2 plus w12 o1; where o1 equals sigma of y1 plus theta 1, and o2 equals sigma of y2 plus theta 2"
          pick={pick} onPick={setPick} place={place} marked="set by the dot; every other number is held constant"
          items={[...neuronRow(0, eq), '\n', ...neuronRow(1, eq), '\n', 'where o₁ = σ( y₁ +', bias(0), ')', 'and o₂ = σ( y₂ +', bias(1), ')']} />}
      </EqFrame>
    </Figure>
  );
}

// ------------------------------------------------------------------ bifurcation diagram along a line

export interface LineSpec { from: Point; to: Point; param: string; range: [number, number] }

/** A place the drag catches on: within a few pixels of `s` it goes to `to`. */
interface Snap { s: number; to: number }

function LineCanvas({ data, s, setS, line, mark = null, snaps }: { data: LineDiagram | undefined; s: number; setS: (s: number) => void; line: LineSpec; mark?: number | null; snaps: Snap[] }) {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1);
  const pv = (u: number) => line.range[0] + u * (line.range[1] - line.range[0]);
  const scales = useRef<ReturnType<typeof linear> | null>(null);
  const { boxRef, canvasRef } = useCanvas(330, (ctx, W, H) => {
    const top = { y0: PAD.t, y1: 200 }, bot = { y0: 228, y1: H - PAD.b };
    const x = linear(line.range[0], line.range[1], PAD.l, W - PAD.r);
    scales.current = x;
    const y = linear(0, 1, top.y1, top.y0);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, top.y0, W - PAD.l - PAD.r, top.y1 - top.y0);
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.5, 1], theme.grid, theme.muted, PAD.l, W - PAD.r);
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (top.y0 + top.y1) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('neuron 1 output', 0, 0); ctx.restore();
    const maxP = 60;
    const yp = linear(0, maxP, bot.y1, bot.y0);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, bot.y0, W - PAD.l - PAD.r, bot.y1 - bot.y0);
    drawYTicks(ctx, yp, PAD.l - 4, [0, 30, 60], theme.grid, theme.muted, PAD.l, W - PAD.r);
    drawXAxis(ctx, x, H - PAD.b, PAD.l, W - PAD.r, niceTicks(line.range[0], line.range[1], 6), theme.axis, theme.muted, line.param);
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (bot.y0 + bot.y1) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('period', 0, 0); ctx.restore();
    if (data) {
      // Rhythm: shaded band between neuron 1's lowest and highest output, and the period below
      ctx.fillStyle = withAlpha(theme.series[2], 0.3);
      for (let k = 1; k < data.rhythm.length; k++) {
        const a = data.rhythm[k - 1], b = data.rhythm[k];
        if (b.s - a.s > 0.02) continue;
        ctx.beginPath(); ctx.moveTo(x(pv(a.s)), y(a.hi)); ctx.lineTo(x(pv(b.s)), y(b.hi)); ctx.lineTo(x(pv(b.s)), y(b.lo)); ctx.lineTo(x(pv(a.s)), y(a.lo)); ctx.closePath(); ctx.fill();
      }
      ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, bot.y0, W - PAD.l - PAD.r, bot.y1 - bot.y0); ctx.clip();
      ctx.strokeStyle = theme.series[2]; ctx.lineWidth = 2;
      for (let k = 1; k < data.rhythm.length; k++) {
        const a = data.rhythm[k - 1], b = data.rhythm[k];
        if (b.s - a.s > 0.02) continue;
        ctx.beginPath(); ctx.moveTo(x(pv(a.s)), yp(Math.min(maxP * 1.2, a.period))); ctx.lineTo(x(pv(b.s)), yp(Math.min(maxP * 1.2, b.period))); ctx.stroke();
      }
      ctx.restore();
      // Equilibrium branches: stable solid, unstable dashed
      ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, top.y0, W - PAD.l - PAD.r, top.y1 - top.y0); ctx.clip();
      for (const br of data.branches) {
        let k = 0;
        while (k < br.length - 1) {
          const st = br[k].stable; let j = k;
          while (j < br.length - 1 && br[j + 1].stable === st) j++;
          ctx.strokeStyle = st ? c1 : theme.muted; ctx.lineWidth = st ? 2.5 : 1.5; ctx.setLineDash(st ? [] : [5, 4]);
          polyline(ctx, br.slice(k, j + 2).map((p): [number, number] => [x(pv(p.s)), y(p.o1)])); ctx.stroke();
          k = j + 1;
        }
      }
      ctx.setLineDash([]);
      ctx.restore();
      ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
      // Bifurcation markers; labels drop a line when they would collide with the previous one
      const marks = [...data.folds.map((f) => ({ f, name: 'fold' })), ...data.hopfs.map((f) => ({ f, name: 'Hopf' }))].sort((a, b) => a.f - b.f);
      let lastX = -Infinity, lastRow = 1;
      for (const { f, name } of marks) {
        const px = x(pv(f));
        ctx.strokeStyle = withAlpha(theme.text, 0.5); ctx.setLineDash([2, 3]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(px, top.y0); ctx.lineTo(px, bot.y1); ctx.stroke(); ctx.setLineDash([]);
        const row = px - lastX < 34 ? (lastRow === 0 ? 1 : 0) : 0;
        ctx.fillStyle = theme.text2; ctx.fillText(name, px, top.y0 + 12 + 13 * row);
        lastX = px; lastRow = row;
      }
      ctx.textAlign = 'left';
    } else { ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.fillText('computing…', PAD.l + 8, top.y0 + 16); }
    // The chosen circuit
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x(pv(s)), top.y0); ctx.lineTo(x(pv(s)), bot.y1); ctx.stroke();
    // The equilibrium whose two numbers are being read
    if (mark !== null) { ctx.beginPath(); ctx.arc(x(pv(s)), y(mark), 6, 0, 2 * Math.PI); ctx.lineWidth = 2.5; ctx.strokeStyle = theme.accent; ctx.stroke(); }
  }, [data, s, line, theme, c1, mark]);
  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const x = scales.current; if (!x) return;
    const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left;
    const near = snaps.find((q) => Math.abs(x(pv(q.s)) - px) < 6);
    setS(near ? near.to : Math.max(0, Math.min(1, (x.invert(px) - line.range[0]) / (line.range[1] - line.range[0]))));
  };
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} style={{ cursor: 'ew-resize', touchAction: 'pan-y' }} role="img" aria-label={`Bifurcation diagram along ${line.param}`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }}
        onPointerMove={(e) => { if (e.buttons) pick(e); }} />
    </div>
  );
}

export function LineFigure({ weights, line, s, setS, caption, lineControls }: { weights: Weights; line: LineSpec; s: number; setS: (s: number) => void; caption?: React.ReactNode; lineControls?: React.ReactNode }) {
  const args = useMemo(() => ({ weights: weights.w, taus: weights.taus, from: line.from, to: line.to }), [weights, line]);
  const job = useJob('map.line', args);
  const data = job.args === args ? job.value : undefined;
  const point = useMemo<Point>(() => [line.from[0] + s * (line.to[0] - line.from[0]), line.from[1] + s * (line.to[1] - line.from[1])], [line, s]);
  const spec = useMemo(() => ({ weights: weights.w, taus: weights.taus }), [weights]);
  const { circuit, live, boxRef, planeRef } = useCircuitAt(spec, point), rest = useEquilibria(circuit);
  // The drag catches on a Hopf point exactly, and on a fold a hair to the side where the two merging equilibria still exist
  const snaps = useMemo<Snap[]>(() => (!data ? [] : [
    ...data.hopfs.map((f) => ({ s: f, to: f })),
    ...data.folds.map((f) => {
      let side = 0;
      for (const br of data.branches) for (const p of br) if (Math.abs(p.s - f) < 0.01) side += Math.sign(p.s - f);
      return { s: f, to: Math.max(0, Math.min(1, f + (side >= 0 ? 2e-7 : -2e-7))) };
    }),
  ]), [data]);
  return (
    <Figure wide caption={caption}>
      <EqFrame>
        <div className="xp-fig-grid" ref={boxRef}>
          <div>
            <h3 className="xp-panel-title">Along the line</h3>
            <LineCanvas data={data} s={s} setS={setS} line={line} mark={rest.rests[rest.k]?.o[0] ?? null} snaps={snaps} />
            <div className="xp-panel-caption">
              <span>The <i>neuron 1 output</i> plot shows that output at each equilibrium (solid stable, dashed unstable); the green band is the range it swings through when the circuit oscillates. The <i>period</i> plot shows the rhythm’s period. The ring marks the equilibrium whose two numbers are read in <i>The circuit at the dot</i>.</span>
              {lineControls && <div className="xp-panel-controls">{lineControls}</div>}
              <span className="xp-canvas-hint">Drag along the diagram to move the circuit along the line. The drag catches on the dotted fold and Hopf lines.</span>
            </div>
          </div>
          <CircuitPanel circuit={circuit} live={live} point={point} planeRef={planeRef} weights={weights.w} showDiagram={false}>
            <PushEquation circuit={circuit} rest={rest} planeRef={planeRef} />
          </CircuitPanel>
        </div>
      </EqFrame>
    </Figure>
  );
}

// ------------------------------------------------------------------ random circuits

export function SampleFigure() {
  const theme = useTheme();
  const [req, setReq] = useState<{ n: number; mode: 'uniform' | 'centered'; range: number; seed: number } | null>(null);
  const job = useJob('map.sample', req);
  const counts = job.value;
  // Label the bars with the request they were computed for (a new request may still be running)
  const shown = (job.args ?? req) as typeof req;
  const n = shown?.n ?? 0;
  const keys = counts ? Object.keys(counts).sort((a, b) => parseInt(a) - parseInt(b) || a.length - b.length) : [];
  const codeOf = (k: string) => 2 * parseInt(k) + (k.endsWith('lc') ? 1 : 0);
  return (
    <Figure caption={<>Draw 1000 random two-neuron circuits, with all four weights uniform in [−16, 16] and either uniform biases in [−16, 16] or biases within ±1 of center-crossing, and count their phase portraits.
      {' '}<button className="btn small" onClick={() => setReq({ n: 1000, mode: 'uniform', range: 16, seed: Math.floor(Math.random() * 1e9) })}>Random biases</button>
      {' '}<button className="btn small" onClick={() => setReq({ n: 1000, mode: 'centered', range: 16, seed: Math.floor(Math.random() * 1e9) })}>Biases near center-crossing</button></>}>
      {!counts && <p className="xp-readout">{job.pending ? 'Sampling…' : 'Choose how to draw the biases.'}</p>}
      {counts && (
        <div className="xp-bars" aria-live="polite">
          <div className="xp-readout" style={{ marginBottom: 6 }}>{shown?.mode === 'uniform' ? 'Random biases' : 'Biases near center-crossing'}: {n} circuits{job.pending ? ' (updating…)' : ''}</div>
          {keys.map((k) => {
            const v = counts[k], frac = v / n, col = classInfo(theme, codeOf(k)).color ?? theme.surface2;
            return (
              <div key={k} className="xp-bar-row">
                <span className="xp-bar-label">{classInfo(theme, codeOf(k)).label}</span>
                <span className="xp-bar-track"><span className="xp-bar" style={{ width: `${Math.max(0.5, frac * 100)}%`, background: col, borderColor: theme.grid }} /></span>
                <span className="num xp-bar-val">{(frac * 100).toFixed(1)}%</span>
              </div>
            );
          })}
        </div>
      )}
    </Figure>
  );
}

// ------------------------------------------------------------------ analysis: nullclines in synaptic input space

export function InputSpaceFigure({ w, theta, setTheta, controls, onCount }: { w: number[]; theta: Point; setTheta: (p: Point) => void; controls?: React.ReactNode; onCount?: (n: number) => void }) {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);
  const curves = useMemo(() => inputSpaceCurves(w, theta), [w, theta]);
  const fixed = useMemo(() => new PlaneSlice({ circuit: circuitAt({ weights: w, taus: [1, 1] }, theta[0], theta[1]), i: 0, j: 1, space: 'output', outputs: [0, 0], inputs: [0, 0], xRange: [0, 1], yRange: [0, 1] }).fixedPoints(10), [w, theta]);
  useEffect(() => { onCount?.(fixed.length); }, [fixed.length, onCount]);
  const [xr, yr] = useMemo(() => {
    const pad = (a: number): [number, number] => { const lo = Math.min(0, a), hi = Math.max(0, a), m = 0.35 * Math.max(0.5, hi - lo); return [lo - m, hi + m]; };
    return [pad(w[2]), pad(w[1])];
  }, [w]);
  const [pick, setPick] = useState<string | null>(null);
  // Each neuron's fold as a stretch of the input it is plotted against: its ends with bias 0, slid by the bias
  const f1 = useMemo(() => foldEnds(w[0]), [w]), f2 = useMemo(() => foldEnds(w[3]), [w]);
  const scales = useRef<{ x: ReturnType<typeof linear>; y: ReturnType<typeof linear> } | null>(null);
  const { boxRef, canvasRef } = useCanvas((wd) => Math.min(wd, 400), (ctx, W, H) => {
    const S = Math.min(W, H);
    const x = linear(xr[0], xr[1], PAD.l, S - PAD.r), y = linear(yr[0], yr[1], H - PAD.b, H - PAD.b - (S - PAD.l - PAD.r));
    scales.current = { x, y };
    ctx.fillStyle = theme.surface2; ctx.fillRect(x(xr[0]), y(yr[1]), x(xr[1]) - x(xr[0]), y(yr[0]) - y(yr[1]));
    drawYTicks(ctx, y, PAD.l - 4, niceTicks(yr[0], yr[1], 5), theme.grid, theme.muted, x(xr[0]), x(xr[1]));
    drawXAxis(ctx, x, H - PAD.b, x(xr[0]), x(xr[1]), niceTicks(xr[0], xr[1], 5), theme.axis, theme.muted, 'J₁: input to neuron 1 from neuron 2');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (y(yr[0]) + y(yr[1])) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('J₂: input to neuron 2 from neuron 1', 0, 0); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(x(xr[0]), y(yr[1]), x(xr[1]) - x(xr[0]), y(yr[0]) - y(yr[1])); ctx.clip();
    // The range each input can take: between 0 and w21 for J1, between 0 and w12 for J2
    ctx.strokeStyle = withAlpha(theme.text, pick?.startsWith('span') ? 0.8 : 0.3); ctx.setLineDash([3, 3]); ctx.lineWidth = pick?.startsWith('span') ? 1.75 : 1;
    ctx.strokeRect(x(Math.min(0, w[2])), y(Math.max(0, w[1])), x(Math.max(0, w[2])) - x(Math.min(0, w[2])), y(Math.min(0, w[1])) - y(Math.max(0, w[1])));
    ctx.setLineDash([]);
    for (const [pts, col] of [[curves.n1, c1], [curves.n2, c2]] as const) { ctx.strokeStyle = col; ctx.lineWidth = 2.5; polyline(ctx, pts.map(([a, b]): [number, number] => [x(a), y(b)])); ctx.stroke(); }
    // The folds: the stretch of J1 over which neuron 1's curve doubles back, along the bottom edge, and of J2 for neuron 2, along the side
    if (f1) { ctx.strokeStyle = c1; ctx.lineWidth = pick === 'd1' ? 8 : 5; ctx.beginPath(); ctx.moveTo(x(f1.lo - theta[0]), y(yr[0]) - 3); ctx.lineTo(x(f1.hi - theta[0]), y(yr[0]) - 3); ctx.stroke(); }
    if (f2) { ctx.strokeStyle = c2; ctx.lineWidth = pick === 'd2' ? 8 : 5; ctx.beginPath(); ctx.moveTo(x(xr[0]) + 3, y(f2.lo - theta[1])); ctx.lineTo(x(xr[0]) + 3, y(f2.hi - theta[1])); ctx.stroke(); }
    for (const f of fixed) {
      const px = x(w[2] * f.y), py = y(w[1] * f.x);
      if (f.kind === 'saddle') { dot(ctx, px, py, 5, theme.surface, theme.text); ctx.beginPath(); ctx.moveTo(px - 3, py); ctx.lineTo(px + 3, py); ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.stroke(); }
      else dot(ctx, px, py, 5, f.stable ? theme.text : theme.surface, theme.text);
    }
    ctx.restore();
  }, [curves, fixed, w, theta, theme, c1, c2, xr, yr, pick, f1, f2]);
  const d1 = f1?.width ?? 0, d2 = f2?.width ?? 0, span1 = Math.abs(w[2]), span2 = Math.abs(w[1]);
  const place = (id: string): Place => {
    const sc = scales.current, el = canvasRef.current;
    if (!sc || !el) return null;
    const within = (v: number, r: [number, number]) => Math.max(r[0], Math.min(r[1], v));
    if (id === 'd1') return f1 ? { el, x: sc.x(within((f1.lo + f1.hi) / 2 - theta[0], xr)), y: sc.y(yr[0]) - 3, bare: true } : null;
    if (id === 'd2') return f2 ? { el, x: sc.x(xr[0]) + 3, y: sc.y(within((f2.lo + f2.hi) / 2 - theta[1], yr)), bare: true } : null;
    return id === 'span1' ? { el, x: sc.x(w[2] / 2), y: sc.y(Math.min(0, w[1])), bare: true } : { el, x: sc.x(Math.min(0, w[2])), y: sc.y(w[1] / 2), bare: true };
  };
  const width = (i: 0 | 1): EqTerm => {
    const me = i + 1, ww = w[i * 3], f = i === 0 ? f1 : f2, col = i === 0 ? c1 : c2;
    return { id: `d${me}`, sym: sub('d', me, col), say: `d ${me}`, value: f?.width ?? 0, color: col, about: f
      ? <>How wide neuron {me}’s fold is: the stretch of its input, marked along the {i === 0 ? 'bottom' : 'side'} of the plot, over which its curve doubles back and it has three equilibria. It comes from the self-weight alone: w = {fmt(ww)} gives r = {f.r.toFixed(2)} and d = {fmt(ww)} × {f.r.toFixed(2)} − 2 ln({(1 + f.r).toFixed(2)} / {(1 - f.r).toFixed(2)}) = {f.width.toFixed(2)}. The bias slides the stretch along without changing its width.</>
      : <>Neuron {me}’s self-weight is {fmt(ww)}, not more than 4, so its curve never doubles back: there is no fold, and its width counts as 0.</> };
  };
  const span = (i: 0 | 1): EqTerm => {
    const me = i + 1, you = 2 - i, wIn = w[i === 0 ? 2 : 1];
    return { id: `span${me}`, sym: <>|{sub('w', `${you}${me}`)}|</>, say: `the size of w${you}${me}`, value: Math.abs(wIn), about: <>The range of what neuron {you} can send neuron {me}: its output runs from 0 to 1, so the input runs from 0 to {fmt(wIn)}. It is the {i === 0 ? 'width' : 'height'} of the dashed box.</> };
  };
  const sign = (a: number, b: number) => (a > b ? '>' : a < b ? '<' : '=');
  const verdict = d1 > span1 && d2 > span2
    ? <>Both folds are wider than the ranges they must span. Slide each fold right across its range and each curve crosses the dashed box three times, one from side to side and the other from bottom to top, so they meet <b>nine</b> times.</>
    : d1 > 0 && d2 > 0 ? <>A fold is narrower than the range it must span, so it can’t reach right across the dashed box, and nine crossings are no longer guaranteed.</> : <>A self-weight of 4 or less gives no fold at all.</>;
  return (
    <Figure wide caption={<>Bias θ₁ = <Scrub label="theta 1" value={theta[0]} onChange={(v) => setTheta([v, theta[1]])} min={-14} max={6} step={0.05} digits={2} color={c1} />{' '}
      slides the blue curve sideways; θ₂ = <Scrub label="theta 2" value={theta[1]} onChange={(v) => setTheta([theta[0], v])} min={-14} max={6} step={0.05} digits={2} color={c2} /> slides the orange curve up and down. {controls}</>}>
      <EqFrame>
        <div className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">Synaptic input space</h3>
            <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Nullclines in input space crossing ${fixed.length} times`} /></div>
            <div className="xp-panel-caption">
              <div className="legend">
                <span className="chip"><span className="swatch" style={{ background: c1 }} />neuron 1 at rest</span>
                <span className="chip"><span className="swatch" style={{ background: c2 }} />neuron 2 at rest</span>
                <span className="chip">● stable · ○ unstable · ⊖ saddle</span>
              </div>
              <span>The dashed box is the range of inputs each neuron can actually receive. The thick stretch along the bottom is neuron 1’s fold, and the one along the side neuron 2’s.</span>
            </div>
          </div>
          <div style={{ alignSelf: 'center' }}>
            <h3 className="xp-panel-title">What the geometry says</h3>
            <p className="xp-readout">The curves cross <b>{fixed.length}</b> time{fixed.length === 1 ? '' : 's'}: {fixed.length} equilibri{fixed.length === 1 ? 'um' : 'a'}, {fixed.filter((f) => f.stable).length} stable.</p>
            <LiveEquation label="is d1 more than the size of w21, and d2 more than the size of w12, where d equals w r minus 2 ln of 1 plus r over 1 minus r, and r is the square root of 1 minus 4 over w" pick={pick} onPick={setPick} place={place}
              items={[width(0), sign(d1, span1), span(0), '\n', width(1), sign(d2, span2), span(1), '\n', 'where d = w r − 2 ln((1 + r) / (1 − r))', '\n', 'where r = √(1 − 4 / w), with each neuron’s own self-weight w']} />
            <p className="xp-readout xp-verdict">{verdict}</p>
          </div>
        </div>
      </EqFrame>
    </Figure>
  );
}

// ------------------------------------------------------------------ analysis: exact answers at the center

const CENTER_WS = Array.from({ length: 57 }, (_, k) => 2 + k * 0.25);

export function CenterFigure({ c, w, setW, controls }: { c: number; w: number; setW: (w: number) => void; controls?: React.ReactNode }) {
  const theme = useTheme();
  const ws = CENTER_WS;
  // Simulation (plus the analytical guarantee for a lone unstable equilibrium) at each center-crossing circuit,
  // in a worker: 57 classifications take 20 to 40 ms
  const args = useMemo(() => ({ c, ws: CENTER_WS }), [c]);
  const job = useJob('map.center', args);
  const sim = job.args === args ? job.value : undefined;
  const wFold = useMemo(() => { let v = 4; while ((foldEnds(v)?.width ?? 0) < c && v < 40) v += 0.01; return v; }, [c]);
  const look = useMemo(() => centerOutlook([w, -c, c, w]), [w, c]);
  const here = useMemo(() => { const ww = [w, -c, c, w], [t1, t2] = centerCrossingBiases(ww); return classifyTwoNeuron(circuitAt({ weights: ww, taus: [1, 1] }, t1, t2)); }, [w, c]);
  const grow = look.growth[0], turn = look.turn;
  const [pick, setPick] = useState<string | null>(null);
  const xr: [number, number] = [0, 16], yr: [number, number] = [-1.2, 3.2];
  const scale = useRef<{ x: ReturnType<typeof linear>; y: ReturnType<typeof linear>; bottom: number } | null>(null);
  const { boxRef, canvasRef } = useCanvas(250, (ctx, W, H) => {
    const top = PAD.t + 26;
    const x = linear(xr[0], xr[1], PAD.l, W - PAD.r), y = linear(yr[0], yr[1], H - PAD.b, top);
    scale.current = { x, y, bottom: H - PAD.b };
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, top, W - PAD.l - PAD.r, H - PAD.b - top);
    drawYTicks(ctx, y, PAD.l - 4, [-1, 0, 1, 2, 3], theme.grid, theme.muted, PAD.l, W - PAD.r);
    drawXAxis(ctx, x, H - PAD.b, PAD.l, W - PAD.r, niceTicks(0, 16, 8), theme.axis, theme.muted, 'self-weights w₁₁ = w₂₂');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (y(yr[0]) + y(yr[1])) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('growth rate at center', 0, 0); ctx.restore();
    // Simulation strip along the top
    const cw = (x(16) - x(2)) / (ws.length - 1);
    sim?.forEach((k, i) => {
      ctx.fillStyle = k.rhythm ? withAlpha(theme.series[2], 0.75) : k.equilibria > 1 ? withAlpha(theme.series[7], 0.55) : theme.grid;
      ctx.fillRect(x(ws[i]) - cw / 2, PAD.t, cw + 0.5, 16);
    });
    // Analysis: the growth rate of a push from the center, -1 + w/4. With no self-weight it is the leak alone, -1
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; polyline(ctx, [[x(0), y(0)], [x(16), y(0)]]); ctx.stroke();
    ctx.strokeStyle = theme.text; ctx.lineWidth = 2; polyline(ctx, [[x(0), y(-1)], [x(16), y(3)]]); ctx.stroke();
    // The chosen self-weight
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x(w), PAD.t); ctx.lineTo(x(w), H - PAD.b); ctx.stroke();
    ctx.font = '11px system-ui, sans-serif';
    const marks: [number, string, number][] = [[4, 'Hopf at w = 4 (formula)', 2.55], [wFold, 'folds as wide as the cross-weights (geometry)', 2.95]];
    for (const [v, label, at] of marks) {
      ctx.strokeStyle = theme.muted; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x(v), PAD.t + 18); ctx.lineTo(x(v), H - PAD.b); ctx.stroke(); ctx.setLineDash([]);
      // Put the label on whichever side of its line it fits; on narrow screens fall back to a short label
      ctx.fillStyle = theme.text2;
      const short = label.includes('formula') ? 'formula' : 'geometry';
      const fitsRight = (t: string) => x(v) + 5 + ctx.measureText(t).width <= W - PAD.r;
      const fitsLeft = (t: string) => x(v) - 5 - ctx.measureText(t).width >= PAD.l;
      const text = fitsRight(label) || fitsLeft(label) ? label : short;
      const onRight = fitsRight(text) || !fitsLeft(text);
      ctx.textAlign = onRight ? 'left' : 'right';
      const tw = ctx.measureText(text).width, tx = x(v) + (onRight ? 5 : -5);
      ctx.fillStyle = withAlpha(theme.surface2, 0.85); ctx.fillRect(onRight ? tx - 2 : tx - tw - 2, y(at) - 11, tw + 4, 15);
      ctx.fillStyle = theme.text2; ctx.fillText(text, tx, y(at));
    }
    ctx.textAlign = 'left';
    dot(ctx, x(w), y(-1 + w / 4), 6, theme.accent, theme.surface);
  }, [sim, ws, wFold, theme, w]);
  const choose = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sc = scale.current; if (!sc) return;
    setW(Math.max(2, Math.min(16, Math.round(sc.x.invert(e.clientX - e.currentTarget.getBoundingClientRect().left) * 4) / 4)));
  };
  // A small push by the formula: its size changes as e^(growth t) while it turns at the turning rate. Up to three turns,
  // or as much as changes its size fifty-fold
  const { boxRef: spiralBox, canvasRef: spiralCanvas } = useCanvas((wd) => Math.min(wd, 230), (ctx, W, H) => {
    const S = Math.min(W, H), cx = W / 2, cy = S / 2, R = S / 2 - 14;
    ctx.fillStyle = theme.surface2; ctx.fillRect(cx - S / 2 + 2, 2, S - 4, S - 4);
    ctx.strokeStyle = theme.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    // The axes' names go in the corners, which the spiral never reaches
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.fillText('push to neuron 1 →', cx + S / 2 - 8, S - 7);
    ctx.textAlign = 'left'; ctx.fillText('↑ push to neuron 2', cx - S / 2 + 8, 14);
    const T = Math.min((6 * Math.PI) / turn, Math.abs(grow) > 1e-9 ? Math.log(50) / Math.abs(grow) : Infinity), n = 240;
    const at = (t: number): [number, number] => { const r = R * Math.exp(grow >= 0 ? grow * (t - T) : grow * t); return [cx + r * Math.cos(turn * t), cy + r * Math.sin(turn * t)]; };
    ctx.strokeStyle = theme.text; ctx.lineWidth = 2; polyline(ctx, Array.from({ length: n + 1 }, (_, k) => at((T * k) / n))); ctx.stroke();
    const [ex, ey] = at(T), [bx, by] = at(T * (1 - 1 / n)), ang = Math.atan2(ey - by, ex - bx);
    ctx.beginPath(); for (const q of [2.6, -2.6]) { ctx.moveTo(ex, ey); ctx.lineTo(ex + 8 * Math.cos(ang + q), ey + 8 * Math.sin(ang + q)); } ctx.stroke();
    const [sx, sy] = at(0); dot(ctx, sx, sy, 4, theme.accent, theme.surface);
    dot(ctx, cx, cy, 3, theme.text, theme.surface);
  }, [grow, turn, theme]);
  const place = (id: string): Place => {
    const sc = scale.current, el = canvasRef.current;
    if (id === 'turn' || id === 'cross') { const s = spiralCanvas.current; return s ? { el: s, x: s.clientWidth / 2, y: Math.min(s.clientWidth, s.clientHeight) / 2, bare: true } : null; }
    if (!sc || !el) return null;
    return id === 'grow' ? { el, x: sc.x(w), y: sc.y(grow) } : id === 'leak' ? { el, x: sc.x(0), y: sc.y(-1) } : { el, x: sc.x(w), y: sc.bottom, bare: true };
  };
  const once = (2 * Math.PI) / turn;
  return (
    <Figure wide caption={<>Center-crossing circuits with equal self-weights w = <Scrub label="self-weights" value={w} onChange={setW} min={2} max={16} step={0.25} digits={2} /> and cross-weights −{c.toFixed(1)} (1 → 2) and +{c.toFixed(1)} (2 → 1). {controls}</>}>
      <EqFrame>
        <div className="xp-fig-grid wide-side">
          <div>
            <h3 className="xp-panel-title">Growth rate at the center</h3>
            <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} style={{ cursor: 'ew-resize', touchAction: 'pan-y' }} role="img" aria-label={`Center-crossing analysis: Hopf at self-weight 4; folds as wide as the cross-weights at ${wFold.toFixed(2)}; chosen self-weight ${w.toFixed(2)}`}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); choose(e); }} onPointerMove={(e) => { if (e.buttons) choose(e); }} /></div>
            <div className="xp-panel-caption">
              <span>Black line: the growth rate of a small push from the center, by the formula; above zero the center repels. Top strip, from simulation: <span style={{ color: theme.series[2] }}>■</span> rhythm, <span style={{ color: theme.series[7] }}>■</span> nine equilibria, gray: rest.</span>
              <span className="xp-canvas-hint">Drag in the plot to choose the self-weights.</span>
            </div>
          </div>
          <div>
            <h3 className="xp-panel-title">A small push, by the formula</h3>
            <div ref={spiralBox} className="canvas-box"><canvas ref={spiralCanvas} role="img" aria-label={`A small push from the center ${grow > 0 ? 'spirals outward' : grow < 0 ? 'spirals inward' : 'circles'}, turning once in ${once.toFixed(1)} time units`} /></div>
            <div className="xp-panel-caption"><span>From the dot, a push {grow > 0 ? 'grows' : grow < 0 ? 'shrinks' : 'keeps its size'} as it turns, once round in {once.toFixed(1)}. Drawn from the figure’s two numbers, growth and turning, not simulated.</span></div>
          </div>
        </div>
        <LiveEquation label="growth equals minus 1 plus w over 4; turning equals c over 4" pick={pick} onPick={setPick} place={place} items={[
          { id: 'grow', sym: <Sym>growth</Sym>, say: 'the growth rate', value: grow, about: <>How fast a small push from the center grows: the black line at the chosen self-weight. Negative means the push dies away. It is the T of step 2 halved, since here the two neurons’ own rates are equal.</> },
          '=',
          { id: 'leak', sym: <>−1</>, say: 'minus 1', value: -1, about: <>The leak. With no self-weight at all a push would die away at this rate, where the black line starts: the decay of part 1’s step 1, 63% in one time constant.</> },
          '+',
          { id: 'self', sym: <><Sym>w</Sym> / 4</>, say: 'w over 4', value: w / 4, about: <>What a neuron’s push gets back through its own loop: the self-weight, {fmt(w)}, times the slope of its output, which at the center is exactly one quarter.</> },
          '\n',
          { id: 'turn', sym: <Sym>turning</Sym>, say: 'the turning rate', value: turn, about: <>How fast the push turns as it grows or shrinks: once round in 2π / {fmt(turn)} = {once.toFixed(1)}. It is what the spiral shows.</> },
          '=',
          { id: 'cross', sym: <><Sym>c</Sym> / 4</>, say: 'c over 4', value: c / 4, about: <>What a push to one neuron does to the other: the cross-weight’s size, {fmt(c)}, times the same slope of one quarter. One neuron raises the other while that one lowers it, which is why a push goes round instead of straight out.</> },
        ]} />
      </EqFrame>
      <Balance max={4} rows={[{ label: <>−1</>, value: -1, color: theme.muted }, { label: <><Sym>w</Sym> / 4</>, value: w / 4, color: theme.text2 }]} total={{ label: <Sym>growth</Sym>, value: grow, color: theme.text }} />
      <p className="xp-readout xp-verdict" style={{ textAlign: 'center' }}>
        {look.says === 'edge' ? <>The leak and the loop balance exactly: a push neither grows nor dies away. This is the Hopf point.</>
          : grow < 0 ? <>The leak wins: a push spirals back in, and the center is stable: a resting state.</>
            : here.equilibria === 1 ? <>The loop wins: a push spirals outward. With nowhere else to rest, the growth ends in a rhythm{Number.isFinite(here.period) ? <>, of period {here.period.toFixed(1)} at full size</> : <>, here a very slow one</>}.</>
              : here.rhythm ? <>The loop wins: a push spirals outward. Here a rhythm and {here.stable} resting states exist side by side, and where the circuit ends up depends on where it starts.</>
                : <>The loop wins: a push spirals outward. But the folds, each {look.fold.toFixed(2)} wide against cross-weights of {c.toFixed(1)}, now hook round each other: the curves cross {here.equilibria} times, and the circuit comes to rest at one of {here.stable} stable states.</>}
      </p>
    </Figure>
  );
}

// ------------------------------------------------------------------ the ten numbers

const P = ({ children }: { children: React.ReactNode }) => <mark>{children}</mark>;

/** The two equations with every parameter boxed, to be counted. */
export function TenNumbers() {
  return (
    <Figure caption={<>The two equations of part 1, with their ten numbers boxed: two time constants τ, four weights w, two gains g and two biases θ. The states y and the outputs o are not among them: they change by themselves as time passes. The gains stay at 1 on this page, as they did in part 1, and are not written again.</>}>
      <div className="xp-ten" role="math" aria-label="tau 1 times dy1/dt equals minus y1 plus w11 o1 plus w21 o2; tau 2 times dy2/dt equals minus y2 plus w22 o2 plus w12 o1; where o1 equals sigma of g1 times y1 plus theta 1, and o2 equals sigma of g2 times y2 plus theta 2">
        <div><P>τ<sub>1</sub></P> ẏ<sub>1</sub> = −y<sub>1</sub> + <P>w<sub>11</sub></P> o<sub>1</sub> + <P>w<sub>21</sub></P> o<sub>2</sub></div>
        <div><P>τ<sub>2</sub></P> ẏ<sub>2</sub> = −y<sub>2</sub> + <P>w<sub>22</sub></P> o<sub>2</sub> + <P>w<sub>12</sub></P> o<sub>1</sub></div>
        <div className="def"><span>where o<sub>1</sub> = σ( <P>g<sub>1</sub></P> (y<sub>1</sub> + <P>θ<sub>1</sub></P>) )</span> <span>and o<sub>2</sub> = σ( <P>g<sub>2</sub></P> (y<sub>2</sub> + <P>θ<sub>2</sub></P>) )</span></div>
      </div>
    </Figure>
  );
}
