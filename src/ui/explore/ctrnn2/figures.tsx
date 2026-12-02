// Figures for "The map of all two-neuron circuits": the plane of the two biases (each point a circuit),
// bifurcation diagrams along lines through it, and samples of random circuits.

import { useMemo, useRef, useState } from 'react';
import { activeBiasRange, centerCrossingBiases, circuitAt, classifyTwoNeuron, defaultBox, type BiasPlaneSpec, type LineDiagram } from '../../../sim/analysis/biasMap';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha } from '../../theme';
import { classInfo } from './classes';
import { dot, PAD, polyline } from '../ctrnn/draw';
import { PhasePlane } from '../ctrnn/plane';
import { useLiveCircuit } from '../useLive';
import { CircuitDiagram, LiveControls, SignKey } from '../views';
import { Figure } from '../widgets';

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

/** The plane of the two biases: each point is a circuit; drag or click to choose one. */
function MapCanvas({ spec, codes, done, point, setPoint, classes = true, curves = false, saturation = false, lines = [] }: MapCanvasProps) {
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
      for (let b = 0; b < RES; b++) for (let k = 0; k < RES; k++) {
        const code = codes[b * RES + k];
        if (code < 0) continue;
        const col = classInfo(theme, code).color;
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
      <canvas ref={canvasRef} style={{ cursor: 'ew-resize', touchAction: 'none' }} role="img" aria-label={`Bifurcation diagram along ${line.param}`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }}
        onPointerMove={(e) => { if (e.buttons) pick(e); }} />
    </div>
  );
}

export function LineFigure({ weights, line, s, setS, caption, lineControls }: { weights: Weights; line: LineSpec; s: number; setS: (s: number) => void; caption?: React.ReactNode; lineControls?: React.ReactNode }) {
  const args = useMemo(() => ({ weights: weights.w, taus: weights.taus, from: line.from, to: line.to }), [weights, line]);
  const job = useJob('map.line', args);
  const data = job.args === args ? job.value : undefined;
  const point: Point = [line.from[0] + s * (line.to[0] - line.from[0]), line.from[1] + s * (line.to[1] - line.from[1])];
  const spec = useMemo(() => ({ weights: weights.w, taus: weights.taus }), [weights]);
  return (
    <Figure wide caption={caption}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Along the line</h3>
          <LineCanvas data={data} s={s} setS={setS} line={line} />
          <div className="xp-panel-caption">
            <span>Top: neuron 1's output at each equilibrium (solid stable, dashed unstable); the green band is the range it swings through when the circuit oscillates. Bottom: the rhythm's period.</span>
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
  const n = req?.n ?? 0;
  const keys = counts ? Object.keys(counts).sort((a, b) => parseInt(a) - parseInt(b) || a.length - b.length) : [];
  const codeOf = (k: string) => 2 * parseInt(k) + (k.endsWith('lc') ? 1 : 0);
  return (
    <Figure caption={<>Draw 1000 random two-neuron circuits, with all four weights uniform in [−16, 16] and either uniform biases in [−16, 16] or biases within ±1 of center-crossing, and count their phase portraits.
      {' '}<button className="btn small" onClick={() => setReq({ n: 1000, mode: 'uniform', range: 16, seed: Math.floor(Math.random() * 1e9) })}>Random biases</button>
      {' '}<button className="btn small" onClick={() => setReq({ n: 1000, mode: 'centered', range: 16, seed: Math.floor(Math.random() * 1e9) })}>Biases near center-crossing</button></>}>
      {!counts && <p className="xp-readout">{job.pending ? 'Sampling…' : 'Choose how to draw the biases.'}</p>}
      {counts && (
        <div className="xp-bars" aria-live="polite">
          <div className="xp-readout" style={{ marginBottom: 6 }}>{req?.mode === 'uniform' ? 'Random biases' : 'Biases near center-crossing'}: {n} circuits{job.pending ? ' (updating…)' : ''}</div>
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

