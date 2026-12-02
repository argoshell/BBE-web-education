// Interactive figures for the CTRNN explorable. Each one isolates one idea; the prose owns the
// parameters that the text and figure share, so scrubbing a number in a sentence updates the figure.

import { useEffect, useMemo, useRef, useState } from 'react';
import { PlaneSlice } from '../../../sim/analysis/phasePlane';
import { circuitPeriod, drive, equilibria1D, equilibriumCurve, flipStep, foldInputs, steppedOutputs } from '../../../sim/analysis/neuron1d';
import { sigmoid, type CTRNNParams } from '../../../sim/core/ctrnn';
import { useCanvas } from '../../hooks/useCanvas';
import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha, type Theme } from '../../theme';
import { useJob } from '../../hooks/useJob';
import { useLiveCircuit } from '../useLive';
import { CircuitDiagram, LiveControls, LiveTrace, SignKey, type TraceSeries } from '../views';
import { Figure, HoldButton, Scrub } from '../widgets';
import { DRIVEN_OSCILLATOR } from './circuits';

const single = (tau: number, w: number, theta: number): CTRNNParams => ({ size: 1, taus: [tau], biases: [theta], gains: [1], weights: [w] });

const BASIN_SLOTS = [2, 3, 4, 6, 7];
const PAD = { l: 50, r: 12, t: 10, b: 34 };

function frame(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, x: ReturnType<typeof linear>, y: ReturnType<typeof linear>, xr: [number, number], yr: [number, number], xLabel: string, yLabel: string) {
  ctx.fillStyle = theme.surface2;
  ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
  drawYTicks(ctx, y, PAD.l - 4, niceTicks(yr[0], yr[1], 5), theme.grid, theme.muted, PAD.l, w - PAD.r);
  drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(xr[0], xr[1], 6), theme.axis, theme.muted, xLabel);
  ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.translate(11, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(yLabel, 0, 0); ctx.restore();
}

function polyline(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  ctx.beginPath();
  pts.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
}

function dot(ctx: CanvasRenderingContext2D, px: number, py: number, r: number, fill: string | null, stroke: string) {
  ctx.beginPath(); ctx.arc(px, py, r, 0, 2 * Math.PI);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();
}

// ---------------------------------------------------------------- 0. Hook


interface FeedForward { w12: number; b1: number; b2: number }
const ffOut = (f: FeedForward, I: number): [number, number] => { const o1 = sigmoid(I + f.b1); return [o1, sigmoid(I + f.w12 * o1 + f.b2)]; };

/**
 * One steady drive into two networks: a feedforward network (output a function of the present input) and a
 * CTRNN. The feedforward traces are computed from the same input history, so both share a time axis.
 */
export function HookFigure({ drive, setDrive }: { drive: number; setDrive: (v: number) => void }) {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);
  const box = useRef<HTMLDivElement>(null);
  const live = useLiveCircuit(DRIVEN_OSCILLATOR, { speed: 6, window: 60, box });
  const { setInput } = live;
  useEffect(() => { setInput(0, drive); setInput(1, drive); }, [drive, setInput]);
  const [ff, setFf] = useState<FeedForward>({ w12: 3, b1: -1, b2: -2.5 });
  const shuffle = () => setFf({ w12: Math.round((Math.random() * 12 - 6) * 4) / 4, b1: Math.round((Math.random() * 8 - 4) * 4) / 4, b2: Math.round((Math.random() * 8 - 4) * 4) / 4 });
  const ffSeries: TraceSeries[] = useMemo(() => [
    { label: 'neuron 1 output', color: c1, get: (h) => h.I[0].map((I) => ffOut(ff, I)[0]) },
    { label: 'neuron 2 output', color: c2, get: (h) => h.I[0].map((I) => ffOut(ff, I)[1]) },
  ], [c1, c2, ff]);
  const rnnSeries: TraceSeries[] = useMemo(() => [
    { label: 'neuron 1 output', color: c1, get: (h) => h.o[0] },
    { label: 'neuron 2 output', color: c2, get: (h) => h.o[1] },
  ], [c1, c2]);
  // A steady input shifts each neuron's effective bias, so the period at this drive is the period with shifted biases
  const period = useMemo(() => circuitPeriod({ ...DRIVEN_OSCILLATOR, biases: DRIVEN_OSCILLATOR.biases.map((b) => b + drive) }, { T: 400, transient: 200 }), [drive]);
  const ffNow = ffOut(ff, drive);
  return (
    <Figure wide caption={<>One steady drive goes into two networks of two neurons each. Each circle's brightness is that neuron's output; traces show the last 60 time units. <SignKey /></>}>
      <div ref={box}>
        <div className="xp-drive">
          <label htmlFor="xp-drive-slider"><b>Steady drive</b></label>
          <input id="xp-drive-slider" type="range" min={0} max={2.5} step={0.05} value={drive} onChange={(e) => setDrive(Number(e.target.value))} />
          <span className="num"><b>{drive.toFixed(2)}</b></span>
        </div>
        <div className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">Feedforward network</h3>
            <CircuitDiagram outputs={ffNow} labels={['neuron 1', 'neuron 2']} colors={[c1, c2]} inputs={[drive, drive]}
              edges={[{ from: 0, to: 1, w: ff.w12 }]} />
            <LiveTrace live={live} series={ffSeries} range={[0, 1]} height={120} />
            <div className="xp-controls">
              <span className="xp-readout">Output: <b>steady</b> at every drive</span>
              <button className="btn small" onClick={shuffle} style={{ marginLeft: 'auto' }}>Shuffle its weights</button>
            </div>
          </div>
          <div>
            <h3 className="xp-panel-title">Recurrent network (CTRNN)</h3>
            <CircuitDiagram outputs={live.o} labels={['neuron 1', 'neuron 2']} colors={[c1, c2]} inputs={[drive, drive]}
              edges={[{ from: 0, to: 0, w: 7 }, { from: 1, to: 1, w: 7 }, { from: 0, to: 1, w: -5 }, { from: 1, to: 0, w: 5 }]} />
            <LiveTrace live={live} series={rnnSeries} range={[0, 1]} height={120} />
            <div className="xp-controls">
              <span className="xp-readout">{Number.isFinite(period) ? <>Output: <b>rhythm</b>, period {period.toFixed(1)}</> : <>Output: <b>resting</b>, the drive is too weak</>}</span>
            </div>
          </div>
        </div>
      </div>
      <LiveControls live={live} />
    </Figure>
  );
}

// ---------------------------------------------------------------- 1. Leaky integration

/** A container that fills toward the input level and leaks in proportion to its level. */
function Tank({ y, target, held, color }: { y: number; target: number; held: boolean; color: string }) {
  const theme = useTheme();
  const H = 150, top = 10, bottom = 140, lo = -0.5, hi = 5;
  const py = (v: number) => bottom - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (bottom - top);
  const zero = py(0);
  return (
    <svg viewBox={`0 0 120 ${H}`} width="100%" style={{ maxWidth: 140, display: 'block', margin: '0 auto' }} role="img" aria-label={`State y = ${y.toFixed(2)}${held ? `, heading toward ${target.toFixed(1)}` : ''}`}>
      <rect x={30} y={top} width={60} height={bottom - top} fill={theme.surface2} stroke={theme.axis} />
      <rect x={30} y={Math.min(py(y), zero)} width={60} height={Math.abs(zero - py(y))} fill={withAlpha(color, 0.55)} />
      <line x1={26} x2={94} y1={zero} y2={zero} stroke={theme.muted} strokeWidth={1} />
      <text x={22} y={zero + 4} fontSize={10} textAnchor="end" fill={theme.muted}>0</text>
      {held && <>
        <line x1={24} x2={96} y1={py(target)} y2={py(target)} stroke={theme.text2} strokeDasharray="4 3" strokeWidth={1.5} />
        <text x={98} y={py(target) + 4} fontSize={10} fill={theme.text2}>I</text>
      </>}
      <text x={60} y={py(y) - 5} fontSize={11} textAnchor="middle" fill={theme.text} className="num">y = {y.toFixed(2)}</text>
    </svg>
  );
}

export function LeakyFigure({ tau, setTau, input, setInput }: { tau: number; setTau: (v: number) => void; input: number; setInput: (v: number) => void }) {
  const theme = useTheme();
  const params = useMemo(() => single(tau, 0, 0), [tau]);
  const box = useRef<HTMLDivElement>(null);
  const live = useLiveCircuit(params, { speed: 3, window: 20, box });
  const [held, setHeld] = useState(false);
  const { setInput: setLiveInput } = live;
  useEffect(() => { setLiveInput(0, held ? input : 0); }, [held, input, setLiveInput]);
  const c = neuronColor(theme, 1);
  const series: TraceSeries[] = useMemo(() => [
    { label: 'input I', color: theme.text2, get: (h) => h.I[0], fill: true },
    { label: 'state y', color: c, get: (h) => h.y[0] },
  ], [theme, c]);
  return (
    <Figure caption={<>Hold the button to pour in an input of <Scrub label="input strength" value={input} onChange={setInput} min={0.5} max={4.5} step={0.5} />. Release it and watch the state drain away. Time constant τ = <Scrub label="time constant" value={tau} onChange={setTau} min={0.2} max={5} step={0.1} />.</>}>
      <div ref={box} className="xp-fig-grid side">
        <Tank y={live.y[0]} target={input} held={held} color={c} />
        <LiveTrace live={live} series={series} range={[-0.5, 5]} height={150} />
      </div>
      <LiveControls live={live}>
        <HoldButton onHold={setHeld}>Hold to apply input</HoldButton>
      </LiveControls>
    </Figure>
  );
}

/** Victor's "abstract over time": the whole response at once, for the current tau and its half and double. */
export function StepResponseFigure({ tau, setTau }: { tau: number; setTau: (v: number) => void }) {
  const theme = useTheme();
  const c = neuronColor(theme, 1);
  const { boxRef, canvasRef } = useCanvas(220, (ctx, w, h) => {
    const xr: [number, number] = [0, 10], yr: [number, number] = [0, 1.05];
    const x = linear(xr[0], xr[1], PAD.l, w - PAD.r), y = linear(yr[0], yr[1], h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, xr, yr, 'time since the input was switched on', 'fraction of the way to I');
    const curve = (T: number) => Array.from({ length: 201 }, (_, k): [number, number] => { const t = (10 * k) / 200; return [x(t), y(1 - Math.exp(-t / T))]; });
    for (const [T, label] of [[tau / 2, 'τ/2'], [tau * 2, '2τ']] as const) {
      ctx.strokeStyle = withAlpha(c, 0.35); ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
      polyline(ctx, curve(T)); ctx.stroke(); ctx.setLineDash([]);
      const lx = Math.min(9.3, T * 1.6);
      ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(label, x(lx) + 3, y(1 - Math.exp(-lx / T)) + 12);
    }
    ctx.strokeStyle = c; ctx.lineWidth = 2.5; polyline(ctx, curve(tau)); ctx.stroke();
    // 63% marker
    const f = 1 - Math.exp(-1);
    ctx.strokeStyle = theme.text2; ctx.setLineDash([2, 3]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x(0), y(f)); ctx.lineTo(x(tau), y(f)); ctx.lineTo(x(tau), y(0)); ctx.stroke(); ctx.setLineDash([]);
    dot(ctx, x(tau), y(f), 4, c, c);
    ctx.fillStyle = theme.text; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`63% at t = τ = ${tau.toFixed(1)}`, x(tau) + 10, y(f) + 18);
  }, [tau, theme, c]);
  return (
    <Figure caption={<>The response to switching on an input, drawn all at once. Drag <Scrub label="time constant" value={tau} onChange={setTau} min={0.2} max={5} step={0.1} /> (the solid curve); dashed curves show half and double that time constant.</>}>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Step response with time constant ${tau.toFixed(1)}`} /></div>
    </Figure>
  );
}

/** How the simulation steps through time: exact solution vs. Euler steps of size dt. */
export function EulerFigure({ tau }: { tau: number }) {
  const theme = useTheme();
  const [dt, setDt] = useState(0.5);
  const c = neuronColor(theme, 1);
  const r = dt / tau;
  const { boxRef, canvasRef } = useCanvas(200, (ctx, w, h) => {
    const xr: [number, number] = [0, 8], yr: [number, number] = [-0.6, 1.8];
    const x = linear(xr[0], xr[1], PAD.l, w - PAD.r), y = linear(yr[0], yr[1], h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, xr, yr, 'time', 'state y (input I = 1)');
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    ctx.strokeStyle = withAlpha(c, 0.5); ctx.lineWidth = 2;
    polyline(ctx, Array.from({ length: 161 }, (_, k): [number, number] => { const t = (8 * k) / 160; return [x(t), y(1 - Math.exp(-t / tau))]; })); ctx.stroke();
    const pts: [number, number][] = [];
    let v = 0;
    for (let t = 0; t <= 8 + 1e-9; t += dt) { pts.push([x(t), y(v)]); v += (dt / tau) * (1 - v); }
    ctx.strokeStyle = theme.text; ctx.lineWidth = 1.2; polyline(ctx, pts); ctx.stroke();
    for (const [px, py] of pts) dot(ctx, px, py, 3, theme.text, theme.text);
    ctx.restore();
  }, [tau, dt, theme, c]);
  return (
    <div>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Euler steps of size ${dt} against the exact curve`} /></div>
      <p className="xp-readout" style={{ marginTop: 8 }}>
        Step size dt = <Scrub label="step size" value={dt} onChange={setDt} min={0.05} max={3} step={0.05} /> with τ = {tau.toFixed(1)}:{' '}
        {r < 0.2 ? 'the dots sit on the exact curve.' : r < 1 ? 'the dots lag a little behind the exact curve.' : r < 2 ? 'each step overshoots, so the dots zig-zag around I.' : 'the steps overshoot more each time: the simulation blows up.'}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- 2. Output

export function SigmoidFigure({ theta, setTheta }: { theta: number; setTheta: (v: number) => void }) {
  const theme = useTheme();
  const [yPos, setYPos] = useState(1);
  const c = neuronColor(theme, 1);
  const xr: [number, number] = [-8, 8], yr: [number, number] = [-0.02, 1.02];
  const o = sigmoid(yPos + theta);
  const scales = useRef<{ x: ReturnType<typeof linear> } | null>(null);
  const { boxRef, canvasRef } = useCanvas(230, (ctx, w, h) => {
    const x = linear(xr[0], xr[1], PAD.l, w - PAD.r), y = linear(yr[0], yr[1], h - PAD.b, PAD.t);
    scales.current = { x };
    frame(ctx, theme, w, h, x, y, xr, yr, 'state y (drag along the curve)', 'output o');
    const curve = (th: number) => Array.from({ length: 241 }, (_, k): [number, number] => { const v = xr[0] + ((xr[1] - xr[0]) * k) / 240; return [x(v), y(sigmoid(v + th))]; });
    if (theta !== 0) { ctx.strokeStyle = withAlpha(theme.muted, 0.6); ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; polyline(ctx, curve(0)); ctx.stroke(); ctx.setLineDash([]); }
    // Threshold
    if (-theta >= xr[0] && -theta <= xr[1]) {
      ctx.strokeStyle = theme.text2; ctx.setLineDash([2, 3]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x(-theta), y(0)); ctx.lineTo(x(-theta), y(1)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = theme.text2; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = -theta > 4 ? 'right' : 'left';
      ctx.fillText(`threshold y = −θ = ${(-theta).toFixed(1)}`, x(-theta) + (-theta > 4 ? -6 : 6), y(0.93)); ctx.textAlign = 'left';
    }
    ctx.strokeStyle = c; ctx.lineWidth = 2.5; polyline(ctx, curve(theta)); ctx.stroke();
    // The current point
    ctx.strokeStyle = withAlpha(theme.text, 0.4); ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x(yPos), y(0)); ctx.lineTo(x(yPos), y(o)); ctx.lineTo(x(xr[0]), y(o)); ctx.stroke(); ctx.setLineDash([]);
    dot(ctx, x(yPos), y(o), 6, c, theme.surface);
  }, [theta, yPos, theme, c]);
  const setFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = scales.current; if (!s) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setYPos(Math.max(xr[0], Math.min(xr[1], Math.round(s.x.invert(e.clientX - rect.left) * 10) / 10)));
  };
  return (
    <Figure caption={<>The output o = σ(y + θ) with bias θ = <Scrub label="bias" value={theta} onChange={setTheta} min={-6} max={6} step={0.25} digits={2} />. The dashed curve is θ = 0. Drag on the plot to move the state.</>}>
      <div className="xp-fig-grid side">
        <div>
          <CircuitDiagram outputs={[o]} labels={['']} colors={[c]} edges={[]} size={160} />
          <p className="xp-readout" style={{ textAlign: 'center' }}>state <b>y = {yPos.toFixed(1)}</b><br />output <b>o = {o.toFixed(3)}</b></p>
        </div>
        <div ref={boxRef} className="canvas-box">
          <canvas ref={canvasRef} style={{ cursor: 'ew-resize', touchAction: 'none' }} role="img" aria-label={`Sigmoid with bias ${theta}; state ${yPos}, output ${o.toFixed(3)}`}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setFromPointer(e); }}
            onPointerMove={(e) => { if (e.buttons) setFromPointer(e); }} />
        </div>
      </div>
    </Figure>
  );
}

// ---------------------------------------------------------------- 3. Self-connection

export function SelfLoopFigure({ w, theta, I, setW, setTheta, onEquilibria }: {
  w: number; theta: number; I: number; setW: (v: number) => void; setTheta: (v: number) => void; onEquilibria?: (n: number) => void;
}) {
  const theme = useTheme();
  const c = neuronColor(theme, 1);
  const p = useMemo(() => ({ tau: 1, w, theta, I }), [w, theta, I]);
  const eq = useMemo(() => equilibria1D(p), [p]);
  useEffect(() => { onEquilibria?.(eq.length); }, [eq.length, onEquilibria]);
  const xr: [number, number] = [-4, 10];
  // A ball dropped by the reader flows along the line
  const [ball, setBall] = useState<number | null>(null);
  const pRef = useRef(p);
  useEffect(() => { pRef.current = p; }, [p]);
  const moving = ball !== null && Math.abs(drive(p, ball)) > 1e-3;
  useEffect(() => {
    if (!moving) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const T = Math.min(0.05, (now - last) / 1000) * 2; last = now;
      setBall((b) => { if (b === null) return b; let v = b; for (let k = 0; k < 20; k++) v += (T / 20) * drive(pRef.current, v); return v; });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [moving]);
  const scales = useRef<ReturnType<typeof linear> | null>(null);
  const { boxRef, canvasRef } = useCanvas(300, (ctx, W, h) => {
    const yr: [number, number] = [-4, 10];
    const x = linear(xr[0], xr[1], PAD.l, W - PAD.r), y = linear(yr[0], yr[1], h - PAD.b, PAD.t);
    scales.current = x;
    frame(ctx, theme, W, h, x, y, xr, yr, 'state y (click to drop the state here)', 'input to the neuron');
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, W - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    // Leak: the diagonal y
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x(xr[0]), y(xr[0])); ctx.lineTo(x(xr[1]), y(xr[1])); ctx.stroke();
    // Total input w sigma(y + theta) + I
    ctx.strokeStyle = c; ctx.lineWidth = 2.5;
    polyline(ctx, Array.from({ length: 281 }, (_, k): [number, number] => { const v = xr[0] + ((xr[1] - xr[0]) * k) / 280; return [x(v), y(w * sigmoid(v + theta) + I)]; })); ctx.stroke();
    // Flow arrows along the bottom
    const ay = h - PAD.b - 10;
    for (let k = 0; k < 28; k++) {
      const v = xr[0] + ((xr[1] - xr[0]) * (k + 0.5)) / 28, f = drive(p, v);
      if (Math.abs(f) < 0.05) continue;
      const dir = f > 0 ? 1 : -1, px = x(v), s = Math.min(1, 0.4 + Math.abs(f) / 3);
      ctx.fillStyle = withAlpha(theme.text2, 0.3 + 0.5 * s);
      ctx.beginPath(); ctx.moveTo(px + dir * 6, ay); ctx.lineTo(px - dir * 4, ay - 4.5); ctx.lineTo(px - dir * 4, ay + 4.5); ctx.closePath(); ctx.fill();
    }
    // Equilibria
    for (const e of eq) {
      ctx.strokeStyle = withAlpha(theme.text, 0.25); ctx.setLineDash([2, 3]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x(e.y), y(e.y)); ctx.lineTo(x(e.y), ay); ctx.stroke(); ctx.setLineDash([]);
      dot(ctx, x(e.y), y(e.y), 6, e.stable ? theme.text : theme.surface, theme.text);
      dot(ctx, x(e.y), ay, 5, e.stable ? theme.text : theme.surface, theme.text);
    }
    if (ball !== null) {
      dot(ctx, x(ball), ay, 7, c, theme.surface);
      ctx.strokeStyle = withAlpha(c, 0.6); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x(ball), ay); ctx.lineTo(x(ball), y(ball)); ctx.stroke();
    }
    ctx.restore();
    ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = theme.text2; ctx.textAlign = 'left';
    ctx.fillText('leak: y', x(8.4), y(8.4) + 18);
    ctx.fillStyle = c; ctx.fillText('w σ(y + θ) + I', PAD.l + 8, PAD.t + 16);
  }, [p, eq, ball, theme, c]);
  return (
    <Figure wide caption={<>Equilibria are where the curve meets the line: filled dots are stable, hollow ones unstable. Self-weight w = <Scrub label="self-weight" value={w} onChange={setW} min={-6} max={10} step={0.5} />, bias θ = <Scrub label="bias" value={theta} onChange={setTheta} min={-8} max={4} step={0.25} digits={2} />. The arrows show which way the state moves.</>}>
      <div ref={boxRef} className="canvas-box">
        <canvas ref={canvasRef} style={{ cursor: 'pointer' }} role="img"
          aria-label={`Self-connected neuron with w ${w} and bias ${theta}: ${eq.length} equilibria (${eq.map((e) => `${e.y.toFixed(2)} ${e.stable ? 'stable' : 'unstable'}`).join(', ')})`}
          onPointerDown={(e) => { const x = scales.current; if (!x) return; const r = e.currentTarget.getBoundingClientRect(); setBall(Math.max(xr[0], Math.min(xr[1], x.invert(e.clientX - r.left)))); }} />
      </div>
      <p className="xp-readout" style={{ marginTop: 6 }}>
        <b>{eq.length}</b> equilibri{eq.length === 1 ? 'um' : 'a'}: {eq.map((e) => `${e.y.toFixed(2)} (${e.stable ? 'stable' : 'unstable'})`).join(', ')}
        {ball !== null && <> · state now <b>{ball.toFixed(2)}</b></>}
      </p>
    </Figure>
  );
}

// ---------------------------------------------------------------- 4. Memory and hysteresis

const MEM_Y: [number, number] = [-4, 10], MEM_I: [number, number] = [-6, 6];
/** Rate (per time unit) at which the steady input glides to a new setting, and the trail length in time units. */
const MEM_GLIDE = 1.5, MEM_TRAIL = 12;

export function MemoryFigure({ w, theta }: { w: number; theta: number }) {
  const theme = useTheme();
  const c = neuronColor(theme, 1);
  const params = useMemo(() => single(1, w, theta), [w, theta]);
  const y0 = useMemo(() => equilibria1D({ tau: 1, w, theta, I: 0 })[0]?.y ?? 0, [w, theta]);
  const box = useRef<HTMLDivElement>(null);
  const live = useLiveCircuit(params, { speed: 3, window: 25, y0: [y0], box });
  // The steady input glides toward its setting at a limited rate, so the dot slides along the branches
  const [base, setBase] = useState(0);
  const { glideInput, setInput: setLiveInput, setState: setLiveState, clearHistory, setPlaying } = live;
  useEffect(() => { glideInput(0, base, MEM_GLIDE); }, [base, glideInput]);
  const scales = useRef<{ x: ReturnType<typeof linear>; y: ReturnType<typeof linear> } | null>(null);
  const fromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sc = scales.current; if (!sc) return null;
    const r = e.currentTarget.getBoundingClientRect();
    const I = Math.max(MEM_I[0], Math.min(MEM_I[1], Math.round(sc.x.invert(e.clientX - r.left) * 10) / 10));
    const yv = Math.max(MEM_Y[0], Math.min(MEM_Y[1], sc.y.invert(e.clientY - r.top)));
    return { I, y: yv };
  };
  const series: TraceSeries[] = useMemo(() => [
    { label: 'input I', color: theme.text2, get: (h) => h.I[0], fill: true },
    { label: 'state y', color: c, get: (h) => h.y[0] },
  ], [theme, c]);
  const yr = MEM_Y, Ir = MEM_I;
  const curve = useMemo(() => equilibriumCurve({ w, theta }, [MEM_Y[0] - 2, MEM_Y[1] + 2], 500), [w, theta]);
  const folds = useMemo(() => foldInputs({ w, theta }), [w, theta]);
  const yNow = live.y[0], INow = live.I[0];
  const { boxRef, canvasRef } = useCanvas(230, (ctx, W, h) => {
    const x = linear(Ir[0], Ir[1], PAD.l, W - PAD.r), y = linear(yr[0], yr[1], h - PAD.b, PAD.t);
    scales.current = { x, y };
    frame(ctx, theme, W, h, x, y, Ir, yr, 'input I', 'resting state y');
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, W - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    if (folds) {
      ctx.fillStyle = withAlpha(theme.accent, 0.07);
      ctx.fillRect(x(folds[0]), PAD.t, x(folds[1]) - x(folds[0]), h - PAD.t - PAD.b);
    }
    // Stable branches solid, unstable dashed
    let k = 0;
    while (k < curve.length - 1) {
      const st = curve[k].stable;
      let j = k;
      while (j < curve.length - 1 && curve[j + 1].stable === st) j++;
      ctx.strokeStyle = st ? c : theme.muted; ctx.lineWidth = st ? 2.5 : 1.5; ctx.setLineDash(st ? [] : [5, 4]);
      polyline(ctx, curve.slice(k, j + 2).map((q): [number, number] => [x(q.I), y(q.y)])); ctx.stroke();
      k = j + 1;
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = withAlpha(theme.text2, 0.6); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x(base), PAD.t); ctx.lineTo(x(base), h - PAD.b); ctx.stroke();
    // Trail: the neuron's path over the last few time units, fading with age
    const hst = live.hist, t0 = live.time - MEM_TRAIL;
    ctx.lineWidth = 2;
    for (let k = 1; k < hst.t.length; k++) {
      if (hst.t[k] < t0) continue;
      ctx.strokeStyle = withAlpha(theme.text, 0.1 + 0.6 * ((hst.t[k] - t0) / MEM_TRAIL));
      ctx.beginPath(); ctx.moveTo(x(hst.I[0][k - 1]), y(hst.y[0][k - 1])); ctx.lineTo(x(hst.I[0][k]), y(hst.y[0][k])); ctx.stroke();
    }
    dot(ctx, x(INow), y(yNow), 6, theme.text, theme.surface);
    ctx.restore();
    if (folds) { ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('two resting states here', x((folds[0] + folds[1]) / 2), PAD.t + 14); ctx.textAlign = 'left'; }
  }, [curve, folds, base, INow, yNow, live.hist, live.time, theme, c]);
  return (
    <Figure wide caption={<><i>Over time</i>: the neuron's input and state. <i>Resting states</i>: every resting state for each steady input (solid stable, dashed unstable); the dot is the neuron now, with its recent path. Self-weight {w.toFixed(1)}, bias {theta.toFixed(2)}.</>}>
      <div ref={box} className="xp-fig-grid">
        <div><h3 className="xp-panel-title">Over time</h3><LiveTrace live={live} series={series} range={yr} height={230} /></div>
        <div ref={boxRef} className="canvas-box"><h3 className="xp-panel-title">Resting states</h3><canvas ref={canvasRef} role="img" style={{ cursor: 'crosshair', touchAction: 'none' }}
          aria-label={`Resting states against input; now input ${INow.toFixed(2)}, state ${yNow.toFixed(2)}`}
          onPointerDown={(e) => {
            const q = fromPointer(e); if (!q) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setBase(q.I); setLiveInput(0, q.I); setLiveState(0, q.y); clearHistory(); setPlaying(true);
          }}
          onPointerMove={(e) => { if (!e.buttons) return; const q = fromPointer(e); if (q) setBase(q.I); }} />
          <div className="xp-panel-caption"><span><b>Click</b> to put the neuron at that input and state; <b>drag</b> across to sweep the input.</span></div></div>
      </div>
      <LiveControls live={live}>
        <button className="btn" onClick={() => live.pulse(0, 3, 2, true)}>Pulse +3</button>
        <button className="btn" onClick={() => live.pulse(0, -3, 2, true)}>Pulse −3</button>
        <span className="xp-readout">steady input I = <Scrub label="steady input" value={base} onChange={setBase} min={-5} max={5} step={0.1} /></span>
      </LiveControls>
    </Figure>
  );
}

// ---------------------------------------------------------------- 7. Continuous vs. discrete time

/**
 * One self-inhibiting neuron (center-crossing bias), stepped with time step h in units of tau: small h is the CTRNN,
 * h = 1 is a discrete-time recurrent network. The thin curve is continuous time for reference.
 */
export function TimeStepFigure({ w, setW, h, setH }: { w: number; setW: (v: number) => void; h: number; setH: (v: number) => void }) {
  const theme = useTheme();
  const c = neuronColor(theme, 1);
  const T = 20, p = useMemo(() => ({ w, theta: -w / 2, I: 0 }), [w]);
  const y0 = w / 2 + 1.5;
  const fine = useMemo(() => steppedOutputs(p, 0.01, y0, Math.round(T / 0.01)), [p, y0]);
  const steps = useMemo(() => steppedOutputs(p, h, y0, Math.ceil(T / h)), [p, h, y0]);
  const [a, b] = useMemo(() => { const t = steppedOutputs(p, h, y0, 4000); return [t[t.length - 1], t[t.length - 2]]; }, [p, h, y0]);
  const flips = Math.abs(a - b) > 1e-4;
  const hStar = flipStep(w);
  const { boxRef, canvasRef } = useCanvas(230, (ctx, W, H) => {
    const xr: [number, number] = [0, T], yr: [number, number] = [0, 1];
    const x = linear(xr[0], xr[1], PAD.l, W - PAD.r), y = linear(yr[0], yr[1], H - PAD.b, PAD.t);
    frame(ctx, theme, W, H, x, y, xr, yr, 'time (in units of τ)', 'output o');
    ctx.strokeStyle = withAlpha(theme.muted, 0.8); ctx.lineWidth = 1.5;
    polyline(ctx, fine.map((v, k): [number, number] => [x(k * 0.01), y(v)])); ctx.stroke();
    // The stepped network: hold each value until the next step, with a dot at each update
    ctx.strokeStyle = c; ctx.lineWidth = 2;
    ctx.beginPath();
    steps.forEach((v, k) => { const t = Math.min(T, k * h), t2 = Math.min(T, (k + 1) * h); if (k === 0) ctx.moveTo(x(t), y(v)); else ctx.lineTo(x(t), y(v)); ctx.lineTo(x(t2), y(v)); });
    ctx.stroke();
    if (h >= 0.15) for (let k = 0; k * h <= T; k++) dot(ctx, x(k * h), y(steps[k]), 3, c, c);
  }, [fine, steps, h, theme, c]);
  return (
    <Figure wide caption={<>One neuron inhibiting itself with weight w = <Scrub label="self-weight" value={w} onChange={setW} min={-12} max={0} step={0.5} />, its bias at the middle of its range. Gray: continuous time. Colored: updated in steps of Δt = <Scrub label="time step" value={h} onChange={setH} min={0.05} max={1.5} step={0.05} digits={2} />τ{h === 1 ? ', which is a discrete-time recurrent network' : ''}.</>}>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Self-inhibiting neuron with weight ${w}, stepped with time step ${h}: ${flips ? 'flips back and forth' : 'settles'}`} /></div>
      <div className="xp-controls">
        <span className="xp-readout">
          {flips ? <>Stepped: <b>flips</b> between {Math.min(a, b).toFixed(2)} and {Math.max(a, b).toFixed(2)} every step.</> : <>Stepped: <b>settles</b>, like continuous time.</>}
          {' '}{Number.isFinite(hStar) ? <>Flipping starts above Δt = {hStar.toFixed(2)}τ.</> : <>With w ≥ 4 it never flips.</>}
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          <button className="btn small" onClick={() => setH(0.05)}>Δt = 0.05τ (CTRNN)</button>
          <button className="btn small" onClick={() => setH(1)}>Δt = τ (discrete RNN)</button>
        </span>
      </div>
    </Figure>
  );
}

// ---------------------------------------------------------------- 5–7. Two neurons in the phase plane

export interface PlaneFigureProps {
  circuit: CTRNNParams;
  y0?: number[];
  showBasins?: boolean;
  /** Called with the indices (in the fixed-point list) of stable points the state has settled at. */
  onSettled?: (key: string) => void;
  caption?: React.ReactNode;
  children?: React.ReactNode;
  /** Controls that change the phase plane itself; shown in the plane's own caption, directly under it. */
  planeControls?: React.ReactNode;
  /** Called with the measured period (NaN when the circuit comes to rest). */
  onPeriod?: (period: number) => void;
}

export function PlaneFigure({ circuit, y0, showBasins = false, onSettled, caption, children, planeControls, onPeriod }: PlaneFigureProps) {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);
  const box = useRef<HTMLDivElement>(null);
  const live = useLiveCircuit(circuit, { speed: 8, window: 60, y0, box });
  const slice = useMemo(() => new PlaneSlice({ circuit, i: 0, j: 1, space: 'output', outputs: [0, 0], inputs: [0, 0], xRange: [0, 1], yRange: [0, 1] }), [circuit]);
  const analysis = useMemo(() => {
    const fixed = slice.fixedPoints();
    return { null: slice.nullclines(120), fixed, manifolds: showBasins ? fixed.filter((p) => p.kind === 'saddle').map((p) => slice.saddleManifolds(p)) : [] };
  }, [slice, showBasins]);
  // Basins: which stable state each point leads to, computed in a worker
  const attractors = useMemo(() => analysis.fixed.filter((f) => f.stable).map((f): [number, number] => [f.x, f.y]), [analysis]);
  const basinJob = useJob('phase.basins', useMemo(() => (showBasins && attractors.length > 1 ? { circuit, attractors, res: 64 } : null), [showBasins, attractors, circuit]));
  const basins = showBasins && basinJob.value && basinJob.args && (basinJob.args as { circuit: CTRNNParams }).circuit === circuit ? { labels: basinJob.value, res: 64 } : null;
  const period = useMemo(() => circuitPeriod(circuit, { y0, T: 400, transient: 150 }), [circuit, y0]);
  useEffect(() => { onPeriod?.(period); }, [period, onPeriod]);
  const [o1, o2] = live.o;
  // Report settling at a stable point
  useEffect(() => {
    if (!onSettled) return;
    const v = slice.velocity(o1, o2);
    if (Math.hypot(v[0], v[1]) > 1e-3) return;
    const p = analysis.fixed.find((f) => f.stable && Math.hypot(f.x - o1, f.y - o2) < 0.02);
    if (p) onSettled(`${p.x.toFixed(2)},${p.y.toFixed(2)}`);
  }, [o1, o2, slice, analysis, onSettled]);
  const size = useRef<{ x: ReturnType<typeof linear>; y: ReturnType<typeof linear> } | null>(null);
  const { boxRef, canvasRef } = useCanvas((wd) => Math.min(wd, 380), (ctx, W, h) => {
    const S = Math.min(W, h);
    const x = linear(0, 1, PAD.l, S - PAD.r), y = linear(0, 1, h - PAD.b, h - PAD.b - (S - PAD.l - PAD.r));
    size.current = { x, y };
    ctx.fillStyle = theme.surface2; ctx.fillRect(x(0), y(1), x(1) - x(0), y(0) - y(1));
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.5, 1], theme.grid, theme.muted, x(0), x(1));
    drawXAxis(ctx, x, h - PAD.b, x(0), x(1), [0, 0.5, 1], theme.axis, theme.muted, 'neuron 1 output');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (y(0) + y(1)) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('neuron 2 output', 0, 0); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(x(0), y(1), x(1) - x(0), y(0) - y(1)); ctx.clip();
    // Basins: a tint per stable state from categorical slots 3, 4, 5, 7, 8 (never the neurons' own colors, no two greens)
    if (basins) {
      const { labels, res } = basins, cw = (x(1) - x(0)) / res, chh = (y(0) - y(1)) / res;
      for (let b = 0; b < res; b++) for (let k = 0; k < res; k++) {
        const m = labels[b * res + k];
        if (m < 0) continue;
        // Integer cell edges that tile exactly, so translucent cells never overlap into visible seams
        const xa = Math.round(x(0) + k * cw), xb = Math.round(x(0) + (k + 1) * cw);
        const ya = Math.round(y(0) - (b + 1) * chh), yb = Math.round(y(0) - b * chh);
        ctx.fillStyle = withAlpha(theme.series[BASIN_SLOTS[m % BASIN_SLOTS.length]], 0.22);
        ctx.fillRect(xa, ya, xb - xa, yb - ya);
      }
    }
    // Flow field
    const G = 15;
    ctx.strokeStyle = withAlpha(theme.muted, 0.55); ctx.lineWidth = 1;
    for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) {
      const u = (a + 0.5) / G, v = (b + 0.5) / G, [du, dv] = slice.velocity(u, v);
      let px = x(u + du) - x(u), py = y(v + dv) - y(v);
      const m = Math.hypot(px, py); if (!(m > 0)) continue;
      const len = Math.min(8, 2 + 3 * Math.log1p(m)); px = (px / m) * len; py = (py / m) * len;
      ctx.beginPath(); ctx.moveTo(x(u) - px, y(v) - py); ctx.lineTo(x(u) + px, y(v) + py); ctx.stroke();
      ctx.beginPath(); ctx.arc(x(u) + px, y(v) + py, 1.3, 0, 2 * Math.PI); ctx.fillStyle = withAlpha(theme.muted, 0.7); ctx.fill();
    }
    // Nullclines
    for (const [segs, col] of [[analysis.null.xNull, c1], [analysis.null.yNull, c2]] as const) {
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath();
      for (const [ax, ay, bx, by] of segs) { ctx.moveTo(x(ax), y(ay)); ctx.lineTo(x(bx), y(by)); }
      ctx.stroke();
    }
    // Basin boundaries (stable manifolds of saddles)
    for (const m of analysis.manifolds) for (const line of m.stable) {
      ctx.strokeStyle = theme.text; ctx.lineWidth = 1.8; ctx.setLineDash([6, 4]);
      polyline(ctx, line.map(([u, v]): [number, number] => [x(u), y(v)])); ctx.stroke(); ctx.setLineDash([]);
    }
    // Trail of the live state
    const hst = live.hist;
    if (hst.t.length > 1) {
      ctx.strokeStyle = withAlpha(theme.text, 0.75); ctx.lineWidth = 1.8;
      polyline(ctx, hst.t.map((_, k): [number, number] => [x(hst.o[0][k]), y(hst.o[1][k])])); ctx.stroke();
    }
    for (const f of analysis.fixed) {
      if (f.kind === 'saddle') { dot(ctx, x(f.x), y(f.y), 5, theme.surface, theme.text); ctx.beginPath(); ctx.moveTo(x(f.x) - 3, y(f.y)); ctx.lineTo(x(f.x) + 3, y(f.y)); ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.stroke(); }
      else dot(ctx, x(f.x), y(f.y), 5, f.stable ? theme.text : theme.surface, theme.text);
    }
    ctx.restore();
    dot(ctx, x(o1), y(o2), 6.5, theme.accent, theme.surface);
  }, [analysis, basins, slice, o1, o2, live.hist, live.time, theme, c1, c2]);
  const series: TraceSeries[] = useMemo(() => [
    { label: 'neuron 1 output', color: c1, get: (h) => h.o[0] },
    { label: 'neuron 2 output', color: c2, get: (h) => h.o[1] },
  ], [c1, c2]);
  const w = circuit.weights;
  const nStable = analysis.fixed.filter((f) => f.stable).length;
  return (
    <Figure wide caption={caption}>
      <div ref={box} className="xp-fig-grid">
        <div ref={boxRef} className="canvas-box">
          <canvas ref={canvasRef} style={{ cursor: 'crosshair', touchAction: 'none' }} role="img"
            aria-label={`Phase plane: ${analysis.fixed.length} equilibria, ${nStable} stable; state (${o1.toFixed(2)}, ${o2.toFixed(2)})`}
            onPointerDown={(e) => {
              const s = size.current; if (!s) return;
              const r = e.currentTarget.getBoundingClientRect();
              const u = s.x.invert(e.clientX - r.left), v = s.y.invert(e.clientY - r.top);
              if (u <= 0 || u >= 1 || v <= 0 || v >= 1) return;
              live.setOutput(0, u); live.setOutput(1, v); live.clearHistory();
              if (!live.playing) live.setPlaying(true);
            }} />
          {/* The plane's own caption: its key, the controls that change it, and how to interact with it */}
          <div className="xp-panel-caption">
            <div className="legend">
              <span className="chip"><span className="swatch" style={{ background: c1 }} />neuron 1 at rest</span>
              <span className="chip"><span className="swatch" style={{ background: c2 }} />neuron 2 at rest</span>
              <span className="chip">● stable · ○ unstable · ⊖ saddle</span>
            </div>
            {planeControls && <div className="xp-panel-controls">{planeControls}</div>}
            <span className="xp-canvas-hint">Click in the plane to put the circuit in that state.</span>
          </div>
        </div>
        <div>
          <CircuitDiagram outputs={[o1, o2]} labels={['neuron 1', 'neuron 2']} colors={[c1, c2]} size={230}
            edges={[{ from: 0, to: 0, w: w[0] }, { from: 1, to: 1, w: w[3] }, { from: 0, to: 1, w: w[1] }, { from: 1, to: 0, w: w[2] }]} />
          <div style={{ textAlign: 'center' }}><SignKey /></div>
          <LiveTrace live={live} series={series} range={[0, 1]} height={120} />
          <p className="xp-readout">{Number.isFinite(period) ? <>oscillating, period <b>{period.toFixed(2)}</b></> : <>settles to rest · <b>{nStable}</b> stable state{nStable === 1 ? '' : 's'}</>}</p>
          {children}
        </div>
      </div>
      <LiveControls live={live} />
    </Figure>
  );
}

/** Every parameter of a two-neuron circuit as scrubbable numbers. */
export function ParamTable({ c, onChange }: { c: CTRNNParams; onChange: (c: CTRNNParams) => void }) {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);
  const setW = (from: number, to: number, v: number) => { const weights = [...c.weights]; weights[from * 2 + to] = v; onChange({ ...c, weights }); };
  const setB = (i: number, v: number) => { const biases = [...c.biases]; biases[i] = v; onChange({ ...c, biases }); };
  const setT = (i: number, v: number) => { const taus = [...c.taus]; taus[i] = v; onChange({ ...c, taus }); };
  return (
    <table className="xp-params">
      <thead><tr><th /><th style={{ color: c1 }}>neuron 1</th><th style={{ color: c2 }}>neuron 2</th></tr></thead>
      <tbody>
        <tr><td>weight from neuron 1</td><td><Scrub label="w11" value={c.weights[0]} onChange={(v) => setW(0, 0, v)} min={-10} max={10} step={0.25} digits={2} /></td><td><Scrub label="w12" value={c.weights[1]} onChange={(v) => setW(0, 1, v)} min={-10} max={10} step={0.25} digits={2} /></td></tr>
        <tr><td>weight from neuron 2</td><td><Scrub label="w21" value={c.weights[2]} onChange={(v) => setW(1, 0, v)} min={-10} max={10} step={0.25} digits={2} /></td><td><Scrub label="w22" value={c.weights[3]} onChange={(v) => setW(1, 1, v)} min={-10} max={10} step={0.25} digits={2} /></td></tr>
        <tr><td>bias θ</td><td><Scrub label="θ1" value={c.biases[0]} onChange={(v) => setB(0, v)} min={-10} max={10} step={0.25} digits={2} /></td><td><Scrub label="θ2" value={c.biases[1]} onChange={(v) => setB(1, v)} min={-10} max={10} step={0.25} digits={2} /></td></tr>
        <tr><td>time constant τ</td><td><Scrub label="τ1" value={c.taus[0]} onChange={(v) => setT(0, v)} min={0.2} max={5} step={0.1} /></td><td><Scrub label="τ2" value={c.taus[1]} onChange={(v) => setT(1, v)} min={0.2} max={5} step={0.1} /></td></tr>
      </tbody>
    </table>
  );
}
