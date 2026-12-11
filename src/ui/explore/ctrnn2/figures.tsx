// Figures for "The map of all two-neuron circuits": the plane of the two biases (each point a circuit),
// bifurcation diagrams along lines through it, and samples of random circuits.

import { useEffect, useMemo, useRef, useState } from 'react';
import { activeBiasRange, centerCrossingBiases, circuitAt, classifyTwoNeuron, defaultBox, foldWidth, inputSpaceCurves, type BiasPlaneSpec, type LineDiagram } from '../../../sim/analysis/biasMap';
import { PlaneSlice } from '../../../sim/analysis/phasePlane';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha } from '../../theme';
import { classInfo } from './classes';
import { dot, PAD, polyline } from '../ctrnn/draw';
import { PhasePlane } from '../ctrnn/plane';
import { useLiveCircuit } from '../useLive';
import { CircuitDiagram, LiveControls, SignKey } from '../views';
import { Figure, Scrub } from '../widgets';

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
}

// One shared empty list: a new array per render would redraw the whole map every time the article re-renders
const NO_LINES: MapLine[] = [];

/** The plane of the two biases: each point is a circuit; drag or click to choose one. */
function MapCanvas({ spec, codes, done, point, setPoint, classes = true, curves = false, saturation = false, lines = NO_LINES }: MapCanvasProps) {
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
    // The chosen circuit
    dot(ctx, x(point[0]), y(point[1]), 7, theme.accent, theme.surface);
    if (classes && done < 1) { ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.fillText(`mapping… ${Math.round(done * 100)}%`, x(t1[0]) + 6, y(t2[1]) + 14); }
  }, [codes, done, curveData, saturation, lines, point, spec, theme]);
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

function CircuitPanel({ spec, point, showDiagram = true }: { spec: Pick<BiasPlaneSpec, 'weights' | 'taus'>; point: Point; showDiagram?: boolean }) {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);
  const circuit = useMemo(() => circuitAt(spec, point[0], point[1]), [spec, point]);
  const box = useRef<HTMLDivElement>(null);
  const live = useLiveCircuit(circuit, { speed: 10, window: 60, y0: PANEL_Y0, box });
  const k = useMemo(() => classifyTwoNeuron(circuit), [circuit]);
  const w = spec.weights;
  return (
    <div ref={box}>
      <h3 className="xp-panel-title">The circuit at the dot</h3>
      <PhasePlane circuit={circuit} live={live} maxSize={340} />
      <p className="xp-readout" style={{ marginTop: 6 }}>
        θ₁ = <b>{point[0].toFixed(2)}</b>, θ₂ = <b>{point[1].toFixed(2)}</b>: {classLabel(k.equilibria, k.rhythm)}
        {k.rhythm && <>, period <b>{k.period.toFixed(1)}</b></>}
      </p>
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

// ------------------------------------------------------------------ map figure

export interface MapFigureProps extends Omit<MapCanvasProps, 'spec' | 'codes' | 'done'> {
  weights: Weights;
  /** Controls that change only the map: shown in the map's own caption. */
  mapControls?: React.ReactNode;
  caption?: React.ReactNode;
  legend?: boolean;
}

export function MapFigure({ weights, point, setPoint, classes = true, curves, saturation, lines, mapControls, caption, legend = true }: MapFigureProps) {
  const spec = useMemo<BiasPlaneSpec>(() => ({ weights: weights.w, taus: weights.taus, box: defaultBox(weights.w) }), [weights]);
  const { codes, done } = useBiasMap(classes ? spec : null);
  const present = useMemo(() => (codes ? [...new Set(Array.from(codes).filter((c) => c >= 0))].sort((a, b) => (a & 1) - (b & 1) || a - b) : []), [codes]);
  return (
    <Figure wide caption={caption}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Every circuit with these weights</h3>
          <MapCanvas spec={spec} codes={codes} done={done} point={point} setPoint={setPoint} classes={classes} curves={curves} saturation={saturation} lines={lines} />
          <div className="xp-panel-caption">
            {classes && legend && <ClassLegend codes={present} />}
            {curves && <span>Solid lines: folds (saddle-node bifurcations). Dotted: Hopf bifurcations. +: the center-crossing circuit.</span>}
            {mapControls && <div className="xp-panel-controls">{mapControls}</div>}
            <span className="xp-canvas-hint">Drag or click in the map to choose a circuit.</span>
          </div>
        </div>
        <CircuitPanel spec={spec} point={point} />
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ bifurcation diagram along a line

export interface LineSpec { from: Point; to: Point; param: string; range: [number, number] }

function LineCanvas({ data, s, setS, line }: { data: LineDiagram | undefined; s: number; setS: (s: number) => void; line: LineSpec }) {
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
  }, [data, s, line, theme, c1]);
  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const x = scales.current; if (!x) return;
    const r = e.currentTarget.getBoundingClientRect();
    const v = x.invert(e.clientX - r.left);
    setS(Math.max(0, Math.min(1, (v - line.range[0]) / (line.range[1] - line.range[0]))));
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
  return (
    <Figure wide caption={caption}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Along the line</h3>
          <LineCanvas data={data} s={s} setS={setS} line={line} />
          <div className="xp-panel-caption">
            <span>The <i>neuron 1 output</i> plot shows that output at each equilibrium (solid stable, dashed unstable); the green band is the range it swings through when the circuit oscillates. The <i>period</i> plot shows the rhythm's period.</span>
            {lineControls && <div className="xp-panel-controls">{lineControls}</div>}
            <span className="xp-canvas-hint">Drag along the diagram to move the circuit along the line.</span>
          </div>
        </div>
        <CircuitPanel spec={spec} point={point} showDiagram={false} />
      </div>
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
  const { boxRef, canvasRef } = useCanvas((wd) => Math.min(wd, 400), (ctx, W, H) => {
    const S = Math.min(W, H);
    const x = linear(xr[0], xr[1], PAD.l, S - PAD.r), y = linear(yr[0], yr[1], H - PAD.b, H - PAD.b - (S - PAD.l - PAD.r));
    ctx.fillStyle = theme.surface2; ctx.fillRect(x(xr[0]), y(yr[1]), x(xr[1]) - x(xr[0]), y(yr[0]) - y(yr[1]));
    drawYTicks(ctx, y, PAD.l - 4, niceTicks(yr[0], yr[1], 5), theme.grid, theme.muted, x(xr[0]), x(xr[1]));
    drawXAxis(ctx, x, H - PAD.b, x(xr[0]), x(xr[1]), niceTicks(xr[0], xr[1], 5), theme.axis, theme.muted, 'J₁: input to neuron 1 from neuron 2');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (y(yr[0]) + y(yr[1])) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('J₂: input to neuron 2 from neuron 1', 0, 0); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(x(xr[0]), y(yr[1]), x(xr[1]) - x(xr[0]), y(yr[0]) - y(yr[1])); ctx.clip();
    // The range each input can take: between 0 and w21 for J1, between 0 and w12 for J2
    ctx.strokeStyle = withAlpha(theme.text, 0.3); ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    ctx.strokeRect(x(Math.min(0, w[2])), y(Math.max(0, w[1])), x(Math.max(0, w[2])) - x(Math.min(0, w[2])), y(Math.min(0, w[1])) - y(Math.max(0, w[1])));
    ctx.setLineDash([]);
    for (const [pts, col] of [[curves.n1, c1], [curves.n2, c2]] as const) { ctx.strokeStyle = col; ctx.lineWidth = 2.5; polyline(ctx, pts.map(([a, b]): [number, number] => [x(a), y(b)])); ctx.stroke(); }
    for (const f of fixed) {
      const px = x(w[2] * f.y), py = y(w[1] * f.x);
      if (f.kind === 'saddle') { dot(ctx, px, py, 5, theme.surface, theme.text); ctx.beginPath(); ctx.moveTo(px - 3, py); ctx.lineTo(px + 3, py); ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.stroke(); }
      else dot(ctx, px, py, 5, f.stable ? theme.text : theme.surface, theme.text);
    }
    ctx.restore();
  }, [curves, fixed, w, theme, c1, c2, xr, yr]);
  const d1 = foldWidth(w[0]), d2 = foldWidth(w[3]);
  const verdict = d1 > Math.abs(w[2]) && d2 > Math.abs(w[1])
    ? 'Both folds are wider than the ranges they must span, so with the right biases the curves can cross nine times.'
    : d1 > 0 && d2 > 0 ? 'At least one fold is narrower than the range it must span, so nine crossings are impossible.' : 'A self-weight of 4 or less gives no fold at all.';
  return (
    <Figure wide caption={<>Bias θ₁ = <Scrub label="theta 1" value={theta[0]} onChange={(v) => setTheta([v, theta[1]])} min={-14} max={6} step={0.05} digits={2} color={c1} />{' '}
      slides the blue curve sideways; θ₂ = <Scrub label="theta 2" value={theta[1]} onChange={(v) => setTheta([theta[0], v])} min={-14} max={6} step={0.05} digits={2} color={c2} /> slides the orange curve up and down. {controls}</>}>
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
            <span>The dashed box is the range of inputs each neuron can actually receive.</span>
          </div>
        </div>
        <div className="xp-readout" style={{ alignSelf: 'center' }}>
          <h3 className="xp-panel-title">What the geometry says</h3>
          <p>The curves cross <b>{fixed.length}</b> time{fixed.length === 1 ? '' : 's'}: {fixed.length} equilibri{fixed.length === 1 ? 'um' : 'a'}, {fixed.filter((f) => f.stable).length} stable.</p>
          <p>Neuron 1's curve folds over a width of <b>{d1.toFixed(2)}</b> (self-weight {w[0]}); the input it receives spans <b>{Math.abs(w[2]).toFixed(2)}</b> (the weight from neuron 2).</p>
          <p>Neuron 2's curve folds over <b>{d2.toFixed(2)}</b> (self-weight {w[3]}); its input spans <b>{Math.abs(w[1]).toFixed(2)}</b>.</p>
          <p>{verdict}</p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ analysis: exact answers at the center

const CENTER_WS = Array.from({ length: 57 }, (_, k) => 2 + k * 0.25);

export function CenterFigure({ c, controls }: { c: number; controls?: React.ReactNode }) {
  const theme = useTheme();
  const ws = CENTER_WS;
  // Simulation (plus the analytical guarantee for a lone unstable equilibrium) at each center-crossing circuit,
  // in a worker: 57 classifications take 20 to 40 ms
  const args = useMemo(() => ({ c, ws: CENTER_WS }), [c]);
  const job = useJob('map.center', args);
  const sim = job.args === args ? job.value : undefined;
  const wFold = useMemo(() => { let w = 4; while (foldWidth(w) < c && w < 40) w += 0.01; return w; }, [c]);
  const { boxRef, canvasRef } = useCanvas(250, (ctx, W, H) => {
    const top = PAD.t + 26;
    const xr: [number, number] = [2, 16], yr: [number, number] = [-0.6, 3.2];
    const x = linear(xr[0], xr[1], PAD.l, W - PAD.r), y = linear(yr[0], yr[1], H - PAD.b, top);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, top, W - PAD.l - PAD.r, H - PAD.b - top);
    drawYTicks(ctx, y, PAD.l - 4, [0, 1, 2, 3], theme.grid, theme.muted, PAD.l, W - PAD.r);
    drawXAxis(ctx, x, H - PAD.b, PAD.l, W - PAD.r, niceTicks(2, 16, 7), theme.axis, theme.muted, 'self-weights w₁₁ = w₂₂');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (y(yr[0]) + y(yr[1])) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('growth rate at center', 0, 0); ctx.restore();
    // Simulation strip along the top
    const cw = (x(16) - x(2)) / (ws.length - 1);
    sim?.forEach((k, i) => {
      ctx.fillStyle = k.rhythm ? withAlpha(theme.series[2], 0.75) : k.equilibria > 1 ? withAlpha(theme.series[7], 0.55) : theme.grid;
      ctx.fillRect(x(ws[i]) - cw / 2, PAD.t, cw + 0.5, 16);
    });
    // Analysis: the real part of the central eigenvalues, -1 + w/4
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; polyline(ctx, [[x(2), y(0)], [x(16), y(0)]]); ctx.stroke();
    ctx.strokeStyle = theme.text; ctx.lineWidth = 2; polyline(ctx, [[x(2), y(-0.5)], [x(16), y(3)]]); ctx.stroke();
    ctx.font = '11px system-ui, sans-serif';
    const marks: [number, string, number][] = [[4, 'Hopf at w = 4 (formula)', 2.55], [wFold, 'folds as wide as the cross-weights (geometry)', 2.95]];
    for (const [v, label, at] of marks) {
      ctx.strokeStyle = theme.accent; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x(v), PAD.t + 18); ctx.lineTo(x(v), H - PAD.b); ctx.stroke(); ctx.setLineDash([]);
      // Put the label on whichever side of its line it fits; on narrow screens fall back to a short label
      ctx.fillStyle = theme.accent;
      const short = label.includes('formula') ? 'formula' : 'geometry';
      const fitsRight = (t: string) => x(v) + 5 + ctx.measureText(t).width <= W - PAD.r;
      const fitsLeft = (t: string) => x(v) - 5 - ctx.measureText(t).width >= PAD.l;
      const text = fitsRight(label) || fitsLeft(label) ? label : short;
      const onRight = fitsRight(text) || !fitsLeft(text);
      ctx.textAlign = onRight ? 'left' : 'right';
      ctx.fillText(text, x(v) + (onRight ? 5 : -5), y(at));
    }
    ctx.textAlign = 'left';
  }, [sim, ws, wFold, theme]);
  return (
    <Figure wide caption={<>Center-crossing circuits with equal self-weights and cross-weights −{c.toFixed(1)} (1 → 2) and +{c.toFixed(1)} (2 → 1). Black line: the real part of the central equilibrium's eigenvalues, from the formula; above zero the equilibrium repels. Top strip, from simulation: <span style={{ color: theme.series[2] }}>■</span> rhythm, <span style={{ color: theme.series[7] }}>■</span> nine equilibria, gray: rest. {controls}</>}>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Center-crossing analysis: Hopf at self-weight 4; folds as wide as the cross-weights at ${wFold.toFixed(2)}`} /></div>
    </Figure>
  );
}
