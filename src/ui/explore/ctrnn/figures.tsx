// Interactive figures for the CTRNN explorable. Each one isolates one idea; the prose owns the
// parameters that the text and figure share, so scrubbing a number in a sentence updates the figure.

import { useEffect, useMemo, useRef, useState } from 'react';
import { PlaneSlice } from '../../../sim/analysis/phasePlane';
import { circuitPeriod, circuitTerms, drive, driveTerms, driveSlope, equilibria1D, equilibriumCurve, flipStep, foldInputs, steppedOutputs, steppedStates, stepTerms } from '../../../sim/analysis/neuron1d';
import { sigmoid, type CTRNNParams } from '../../../sim/core/ctrnn';
import { useCanvas } from '../../hooks/useCanvas';
import { linear } from '../../plot';
import { neuronColor, useTheme, withAlpha } from '../../theme';
import { useLiveCircuit } from '../useLive';
import { CircuitDiagram, LiveControls, LiveTrace, SignKey, type TraceSeries } from '../views';
import { spanPlace } from '../trace';
import { Balance, EqFrame, LiveEquation, type EqTerm, type Place } from '../Equation';
import { Figure, HoldButton, Scrub, Sym } from '../widgets';
import { DRIVEN_OSCILLATOR } from './circuits';
import { dot, frame, PAD, polyline } from './draw';
import { PhasePlane } from './plane';

const single = (tau: number, w: number, theta: number): CTRNNParams => ({ size: 1, taus: [tau], biases: [theta], gains: [1], weights: [w] });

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
    <Figure wide caption={<>One steady drive goes into two networks of two neurons each. Each circle’s brightness is that neuron’s output; traces show the last 60 time units. <SignKey />
      <span className="xp-drive">
        <label htmlFor="xp-drive-slider"><b>Steady drive</b></label>
        <input id="xp-drive-slider" type="range" min={0} max={2.5} step={0.05} value={drive} onChange={(e) => setDrive(Number(e.target.value))} />
        <span className="num"><b>{drive.toFixed(2)}</b></span>
      </span></>}>
      <div ref={box}>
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

/** The place of a time constant: the stretch of that length marked in the figure's trace. */
function onTrace(box: HTMLElement | null, tau: number, window: number): Place {
  const el = box?.querySelector('canvas[data-trace]') ?? null;
  return el && { el, bare: true, ...spanPlace(el.getBoundingClientRect().width, tau, window) };
}

// ---------------------------------------------------------------- 1. Leaky integration

/** A container that fills toward the input level and leaks in proportion to its level. */
const tankY = (v: number) => 140 - ((Math.max(-0.5, Math.min(5, v)) + 0.5) / 5.5) * 130;

function Tank({ y, target, held, color, rate, pick, onPick, svg }: { svg: React.RefObject<SVGSVGElement | null>; y: number; target: number; held: boolean; color: string; rate: number; pick: string | null; onPick: (id: string) => void }) {
  const theme = useTheme();
  const H = 150, top = 10, bottom = 140, py = tankY;
  const zero = py(0);
  return (
    <svg ref={svg} viewBox={`0 0 120 ${H}`} width="100%" style={{ maxWidth: 140, display: 'block', margin: '0 auto' }} role="img" aria-label={`State y = ${y.toFixed(2)}${held ? `, heading toward ${target.toFixed(1)}` : ''}`}>
      <rect x={30} y={top} width={60} height={bottom - top} fill={theme.surface2} stroke={theme.axis} />
      <rect x={30} y={Math.min(py(y), zero)} width={60} height={Math.abs(zero - py(y))} fill={withAlpha(color, pick === 'leak' ? 0.9 : 0.55)} onClick={() => onPick('leak')} style={{ cursor: 'pointer' }} />
      <line x1={26} x2={94} y1={zero} y2={zero} stroke={theme.muted} strokeWidth={1} />
      <text x={22} y={zero + 4} fontSize={10} textAnchor="end" fill={theme.muted}>0</text>
      {held && <>
        <line x1={24} x2={96} y1={py(target)} y2={py(target)} stroke={theme.text2} strokeDasharray="4 3" strokeWidth={pick === 'input' ? 3 : 1.5} />
        <text x={98} y={py(target) + 4} fontSize={10} fill={theme.text2}>I</text>
      </>}
      {pick === 'rate' && Math.abs(rate) > 0.02 && (() => {
        // How fast the level is changing: an arrow from the surface, as long as the change in half a time unit
        const y0 = py(y), y1 = py(y + 0.5 * rate), s = Math.sign(y0 - y1);
        return <path d={`M110 ${y0}V${y1}M106 ${y1 + 5 * s}L110 ${y1}L114 ${y1 + 5 * s}`} fill="none" stroke={theme.text} strokeWidth={2} />;
      })()}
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
  const [pick, setPick] = useState<string | null>(null);
  const series: TraceSeries[] = useMemo(() => [
    { label: 'input I', color: pick === 'leak' ? withAlpha(theme.text2, 0.35) : theme.text2, get: (h) => h.I[0], fill: true },
    { label: 'state y', color: pick === 'input' ? withAlpha(c, 0.35) : c, get: (h) => h.y[0] },
  ], [theme, c, pick]);
  const tank = useRef<SVGSVGElement>(null);
  const place = (id: string): Place => {
    if (id === 'tau') return onTrace(box.current, tau, 20);
    const at = id === 'leak' ? [60, (tankY(0) + tankY(live.y[0])) / 2] : id === 'input' ? (held ? [90, tankY(input)] : null) : [110, tankY(live.y[0] + 0.5 * now.rate)];
    const k = (tank.current?.getBoundingClientRect().width ?? 0) / 120;
    return at && { el: tank.current, x: at[0] * k, y: at[1] * k };
  };
  const y = live.y[0], now = driveTerms({ tau, w: 0, theta: 0, I: held ? input : 0 }, y), still = Math.abs(now.total) < 0.02;
  return (
    <Figure caption={<>Hold the button to pour in an input of <Scrub label="input strength" value={input} onChange={setInput} min={0.5} max={4.5} step={0.5} />. Release it and watch the state drain away. Time constant τ = <Scrub label="time constant" value={tau} onChange={setTau} min={0.2} max={5} step={0.1} />.</>}>
      <EqFrame>
      <div ref={box} className="xp-fig-grid side">
        <Tank svg={tank} y={y} target={input} held={held} color={c} rate={now.rate} pick={pick} onPick={setPick} />
        <LiveTrace live={live} series={series} range={[-0.5, 5]} height={150} span={pick === 'tau' ? tau : undefined} />
      </div>
      <LiveEquation label="tau times dy/dt equals minus y plus I" pick={pick} onPick={setPick} place={place} items={[
        { id: 'tau', sym: <Sym>τ</Sym>, say: 'tau', value: tau, about: <>The time constant: how sluggish the neuron is. The stretch marked in the trace is one τ long, and in that time the state covers 63% of the way to where it is heading. The terms on the other side of the equation decide τ times ẏ, so the larger τ is, the smaller ẏ has to be.</> },
        { id: 'rate', sym: <Sym c={c}>ẏ</Sym>, say: 'times dy/dt', value: now.rate, color: c, about: <>The dot means “rate of change”, so ẏ is how fast the state is changing. It is the sum on the other side divided by τ: {now.total.toFixed(2).replace('-', '−')} / {tau.toFixed(1)} = <b className="num">{now.rate.toFixed(2).replace('-', '−')}</b> per time unit now. The arrow beside the container shows it.</> },
        '=',
        { id: 'leak', sym: <>−<Sym c={c}>y</Sym></>, say: 'minus y', value: now.leak, color: c, about: <>The leak. It is as large as the state itself, and pulls it back toward 0: the fuller the container, the faster it empties.</> },
        '+',
        { id: 'input', sym: <Sym>I</Sym>, say: 'I', value: now.input, about: <>The input: what pours in. It is {input.toFixed(1)} while you hold the button and 0 when you let go.</> },
      ]} />
      </EqFrame>
      <Balance max={5} rows={[{ label: <>−<Sym c={c}>y</Sym></>, value: now.leak, color: c }, { label: <Sym>I</Sym>, value: now.input, color: theme.text2 }]}
        total={{ label: <><Sym>τ</Sym> <Sym c={c}>ẏ</Sym></>, value: now.total, color: theme.text }} />
      <p className="xp-readout" style={{ textAlign: 'center' }}>{still ? 'The terms cancel: the state stays where it is.' : now.total > 0 ? 'The input is larger than the leak: the state rises.' : 'The leak is larger than the input: the state falls.'}</p>
      <LiveControls live={live}>
        <HoldButton onHold={(h) => { setHeld(h); if (h) live.setPlaying(true); }}>Hold to apply input</HoldButton>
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
  const [pick, setPick] = useState<string | null>(null);
  const c = neuronColor(theme, 1);
  const xr: [number, number] = [-8, 8], yr: [number, number] = [-0.02, 1.02];
  const o = sigmoid(yPos + theta);
  const scales = useRef<{ x: ReturnType<typeof linear>; y: ReturnType<typeof linear> } | null>(null);
  const { boxRef, canvasRef } = useCanvas(230, (ctx, w, h) => {
    const x = linear(xr[0], xr[1], PAD.l, w - PAD.r), y = linear(yr[0], yr[1], h - PAD.b, PAD.t);
    scales.current = { x, y };
    frame(ctx, theme, w, h, x, y, xr, yr, 'state y (drag along the curve)', 'output o');
    const curve = (th: number) => Array.from({ length: 241 }, (_, k): [number, number] => { const v = xr[0] + ((xr[1] - xr[0]) * k) / 240; return [x(v), y(sigmoid(v + th))]; });
    if (theta !== 0) { ctx.strokeStyle = withAlpha(theme.muted, 0.6); ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; polyline(ctx, curve(0)); ctx.stroke(); ctx.setLineDash([]); }
    // Threshold
    if (-theta >= xr[0] && -theta <= xr[1]) {
      ctx.strokeStyle = theme.text2; ctx.setLineDash([2, 3]); ctx.lineWidth = pick === 'theta' ? 3 : 1;
      ctx.beginPath(); ctx.moveTo(x(-theta), y(0)); ctx.lineTo(x(-theta), y(1)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = theme.text2; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = -theta > 4 ? 'right' : 'left';
      ctx.fillText(`threshold y = −θ = ${(-theta).toFixed(1)}`, x(-theta) + (-theta > 4 ? -6 : 6), y(0.93)); ctx.textAlign = 'left';
    }
    ctx.strokeStyle = c; ctx.lineWidth = pick === 'sigma' ? 5 : 2.5; polyline(ctx, curve(theta)); ctx.stroke();
    // The current point: up from its state, and across to its output
    ctx.setLineDash([3, 3]);
    for (const [id, a, b] of [['y', [x(yPos), y(0)], [x(yPos), y(o)]], ['o', [x(yPos), y(o)], [x(xr[0]), y(o)]]] as const) {
      ctx.strokeStyle = withAlpha(theme.text, pick === id ? 1 : 0.4); ctx.lineWidth = pick === id ? 3 : 1;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    ctx.setLineDash([]);
    dot(ctx, x(yPos), y(o), 6, c, theme.surface);
  }, [theta, yPos, theme, c, pick]);
  const setFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = scales.current; if (!s) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setYPos(Math.max(xr[0], Math.min(xr[1], Math.round(s.x.invert(e.clientX - rect.left) * 10) / 10)));
  };
  const place = (id: string): Place => {
    const q = scales.current; if (!q) return null;
    const [u, v] = id === 'o' ? [xr[0], o] : id === 'y' ? [yPos, 0] : id === 'theta' ? [-theta, 0.5] : [Math.min(7, 2.5 - theta), sigmoid(Math.min(7, 2.5 - theta) + theta)];
    return u < xr[0] || u > xr[1] ? null : { el: canvasRef.current, x: q.x(u), y: q.y(v) };
  };
  return (
    <Figure caption={<>The output o = σ(y + θ) with bias θ = <Scrub label="bias" value={theta} onChange={setTheta} min={-6} max={6} step={0.25} digits={2} />. The dashed curve is θ = 0. Drag on the plot to move the state.</>}>
      <EqFrame>
      <div className="xp-fig-grid side">
        <div>
          <CircuitDiagram outputs={[o]} labels={['']} colors={[c]} edges={[]} size={160} />
          <p className="xp-readout" style={{ textAlign: 'center' }}>state <b>y = {yPos.toFixed(1)}</b><br />output <b>o = {o.toFixed(3)}</b></p>
        </div>
        <div ref={boxRef} className="canvas-box">
          <canvas ref={canvasRef} style={{ cursor: 'ew-resize', touchAction: 'pan-y' }} role="img" aria-label={`Sigmoid with bias ${theta}; state ${yPos}, output ${o.toFixed(3)}`}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setFromPointer(e); }}
            onPointerMove={(e) => { if (e.buttons) setFromPointer(e); }} />
        </div>
      </div>
      <LiveEquation label="o equals sigma of y plus theta" pick={pick} onPick={setPick} place={place} items={[
        { id: 'o', sym: <Sym c={c}>o</Sym>, say: 'o', value: o, color: c, about: <>The output: what other neurons receive. Always between 0 and 1.</> },
        '=',
        { id: 'sigma', sym: 'σ', say: 'sigma', about: <>The squashing function, σ(x) = 1 / (1 + e<sup>−x</sup>): 0 far to one side, 1 far to the other, ½ at x = 0. Now x = {yPos.toFixed(2)} + {theta < 0 ? `(−${(-theta).toFixed(2)})` : theta.toFixed(2)} = {(yPos + theta).toFixed(2).replace('-', '−')}.</> },
        '(',
        { id: 'y', sym: <Sym c={c}>y</Sym>, say: 'y', value: yPos, color: c, about: <>The state, from step 1. Drag on the plot to change it.</> },
        '+',
        { id: 'theta', sym: <Sym>θ</Sym>, say: 'theta', value: theta, about: <>The bias. It is added to the state, so it moves the whole curve sideways: the output is ½ where the two cancel, at y = −θ.</> },
        ')',
      ]} />
      </EqFrame>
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
  // (It starts at rest: with no self-connection the resting state is at 0)
  const [ball, setBall] = useState<number>(0);
  const [pick, setPick] = useState<string | null>(null);
  const now = driveTerms(p, ball);
  const pRef = useRef(p);
  useEffect(() => { pRef.current = p; }, [p]);
  const moving = Math.abs(now.total) > 1e-3;
  useEffect(() => {
    if (!moving) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const T = Math.min(0.05, (now - last) / 1000) * 2; last = now;
      setBall((b) => { let v = b; for (let k = 0; k < 20; k++) v += (T / 20) * drive(pRef.current, v); return v; });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [moving]);
  const scales = useRef<{ x: ReturnType<typeof linear>; y: ReturnType<typeof linear> } | null>(null);
  const { boxRef, canvasRef } = useCanvas(300, (ctx, W, h) => {
    const yr: [number, number] = [-4, 10];
    const x = linear(xr[0], xr[1], PAD.l, W - PAD.r), y = linear(yr[0], yr[1], h - PAD.b, PAD.t);
    scales.current = { x, y };
    frame(ctx, theme, W, h, x, y, xr, yr, 'state y (click to drop the state here)', 'input to the neuron');
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, W - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    // Leak: the diagonal y
    ctx.strokeStyle = theme.text2; ctx.lineWidth = pick === 'leak' ? 4 : 1.5;
    ctx.beginPath(); ctx.moveTo(x(xr[0]), y(xr[0])); ctx.lineTo(x(xr[1]), y(xr[1])); ctx.stroke();
    // Total input w sigma(y + theta) + I
    ctx.strokeStyle = c; ctx.lineWidth = pick === 'o' ? 5 : 2.5;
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
    ctx.strokeStyle = withAlpha(c, 0.6); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x(ball), ay); ctx.lineTo(x(ball), y(ball)); ctx.stroke();
    // How high the curve climbs, and where it is half way up
    if (pick === 'w' || pick === 'theta') {
      ctx.strokeStyle = theme.text2; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5; ctx.beginPath();
      if (pick === 'w') { ctx.moveTo(x(xr[0]), y(w + I)); ctx.lineTo(x(xr[1]), y(w + I)); } else { ctx.moveTo(x(-theta), y(yr[0])); ctx.lineTo(x(-theta), y(yr[1])); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    // The rate of change is the gap between the curve and the line, at the state the neuron is in
    ctx.strokeStyle = theme.text; ctx.lineWidth = pick === 'rate' ? 5 : 2.5;
    ctx.beginPath(); ctx.moveTo(x(ball), y(ball)); ctx.lineTo(x(ball), y(w * sigmoid(ball + theta) + I)); ctx.stroke();
    dot(ctx, x(ball), ay, 7, c, theme.surface);
    ctx.restore();
    ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = theme.text2; ctx.textAlign = 'left';
    ctx.fillText('leak: y', x(8.4), y(8.4) + 18);
    ctx.fillStyle = c; ctx.fillText('w o + I', PAD.l + 8, PAD.t + 16);
  }, [p, eq, ball, theme, c, pick]);
  const o = sigmoid(ball + theta), still = Math.abs(now.total) < 0.01;
  const place = (id: string): Place => {
    const q = scales.current, el = canvasRef.current; if (!q || !el) return null;
    const [u, v] = id === 'rate' ? [ball, 0.5 * (ball + now.self + I)] : id === 'leak' ? [ball, ball] : id === 'o' ? [ball, now.self + I] : id === 'w' ? [xr[1] - 1, w + I]
      : id === 'input' ? [xr[0] + 0.5, I] : id === 'theta' ? [-theta, w / 2 + I] : [ball, NaN];
    if (u < xr[0] || u > xr[1]) return null;
    return { el, x: q.x(u), y: Number.isNaN(v) ? el.getBoundingClientRect().height - PAD.b - 10 : q.y(Math.max(-4, Math.min(10, v))) };
  };
  return (
    <Figure wide caption={<>Equilibria are where the curve meets the line: filled dots are stable, hollow ones unstable. Self-weight w = <Scrub label="self-weight" value={w} onChange={setW} min={-6} max={10} step={0.5} />, bias θ = <Scrub label="bias" value={theta} onChange={setTheta} min={-8} max={4} step={0.25} digits={2} />. The arrows show which way the state moves.</>}>
      <EqFrame>
      <div ref={boxRef} className="canvas-box">
        <canvas ref={canvasRef} style={{ cursor: 'pointer' }} role="img"
          aria-label={`Self-connected neuron with w ${w} and bias ${theta}: ${eq.length} equilibria (${eq.map((e) => `${e.y.toFixed(2)} ${e.stable ? 'stable' : 'unstable'}`).join(', ')})`}
          onClick={(e) => { const x = scales.current; if (!x) return; const r = e.currentTarget.getBoundingClientRect(); setBall(Math.max(xr[0], Math.min(xr[1], x.x.invert(e.clientX - r.left)))); }} />
      </div>
      <LiveEquation label="tau times dy/dt equals minus y plus w times o plus I, where o equals sigma of y plus theta" pick={pick} onPick={setPick} place={place} items={[
        { id: 'tau', sym: <Sym>τ</Sym>, say: 'tau', value: 1, about: <>The time constant, from step 1, kept at 1 here. It sets how fast the state slides along the arrows, not where it comes to rest: where the terms on the other side cancel, ẏ is 0 whatever τ is.</> },
        { id: 'rate', sym: <Sym c={c}>ẏ</Sym>, say: 'times dy/dt', value: now.rate, color: c, about: <>How fast the state is changing. With τ = 1 it is the gap between the curve and the line, at the neuron’s state. Where they meet, nothing changes.</> },
        '=',
        { id: 'leak', sym: <>−<Sym c={c}>y</Sym></>, say: 'minus y', value: now.leak, color: c, about: <>The leak, as in step 1. The straight line in the plot is its size, y.</> },
        '+',
        { id: 'w', isNew: true, sym: <Sym>w</Sym>, say: 'w', value: w, about: <>The self-weight: how strongly the neuron hears itself. It is the level the curve heads for when the output is at its maximum, 1.</> },
        { id: 'o', isNew: true, sym: <Sym c={c}>o</Sym>, say: 'times o', value: o, color: c, about: <>The neuron’s own output, from step 2. The curve is w times o, now {w.toFixed(1).replace('-', '−')} × {o.toFixed(2)} = {now.self.toFixed(2).replace('-', '−')}.</> },
        '+',
        { id: 'input', sym: <Sym>I</Sym>, say: 'I', value: now.input, about: <>The input from outside, as in step 1. It is 0 in this figure, so that all the neuron hears is itself; an input would move the whole curve up or down.</> },
        '\n', 'where o = σ(',
        { id: 'y', sym: <Sym c={c}>y</Sym>, say: 'y', value: ball, color: c, about: <>The state, once more: the output depends on it, so the neuron’s input now depends on its own state. That closes the loop.</> },
        '+',
        { id: 'theta', sym: <Sym>θ</Sym>, say: 'theta', value: theta, about: <>The bias: it moves the curve sideways. The curve is half way up at y = −θ, the neuron’s threshold.</> },
        ')',
      ]} />
      </EqFrame>
      <Balance max={10} rows={[{ label: <>−<Sym c={c}>y</Sym></>, value: now.leak, color: withAlpha(c, 0.5) }, { label: <><Sym>w</Sym> <Sym c={c}>o</Sym></>, value: now.self, color: c }]}
        total={{ label: <><Sym>τ</Sym> <Sym c={c}>ẏ</Sym></>, value: now.total, color: theme.text }} />
      <p className="xp-readout" style={{ textAlign: 'center' }}>{!still ? (now.total > 0 ? 'What the neuron sends itself is more than the leak: the state rises.' : 'The leak is more than what the neuron sends itself: the state falls.')
        : driveSlope(p, ball) > 0 ? 'The terms cancel, but only here: any disturbance will grow.' : 'The terms cancel: the neuron rests, and returns here after a small push.'}</p>
      <p className="xp-readout" style={{ marginTop: 6 }}>
        <b>{eq.length}</b> equilibri{eq.length === 1 ? 'um' : 'a'}: {eq.map((e) => `${e.y.toFixed(2)} (${e.stable ? 'stable' : 'unstable'})`).join(', ')}
        {' '}· state now <b>{ball.toFixed(2)}</b>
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
  const [pick, setPick] = useState<string | null>(null);
  const now = driveTerms({ tau: 1, w, theta, I: INow }, yNow), still = Math.abs(now.total) < 0.02;
  const place = (id: string): Place => {
    if (id === 'tau') return onTrace(box.current, 1, 25);
    const q = scales.current; if (!q) return null;
    // At the state's height the curve is at I = y - w o, so the gap from the curve to the dot is the rate
    const rest = yNow - now.self;
    const [u, v] = id === 'leak' ? [MEM_I[0], yNow] : id === 'input' ? [INow, MEM_Y[0]] : id === 'self' ? [rest + now.self / 2, yNow] : [(rest + INow) / 2, yNow];
    return { el: canvasRef.current, x: q.x(Math.max(MEM_I[0], Math.min(MEM_I[1], u))), y: q.y(v) };
  };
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
    if (pick) {
      const rest = yNow - now.self, seg = (a: number, b: number, e: number, f: number) => { ctx.beginPath(); ctx.moveTo(x(a), y(b)); ctx.lineTo(x(e), y(f)); ctx.stroke(); };
      ctx.strokeStyle = theme.text2; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
      if (pick === 'self') seg(Ir[0], Ir[0], Ir[1], Ir[1]);
      if (pick === 'leak') seg(Ir[0], yNow, INow, yNow);
      if (pick === 'input') seg(INow, yr[0], INow, yNow);
      ctx.setLineDash([]); ctx.lineWidth = 4; ctx.strokeStyle = pick === 'self' ? c : theme.text;
      if (pick === 'self') seg(rest, yNow, yNow, yNow);
      if (pick === 'rate') seg(rest, yNow, INow, yNow);
    }
    dot(ctx, x(INow), y(yNow), 6, theme.text, theme.surface);
    ctx.restore();
    if (folds) { ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('two resting states here', x((folds[0] + folds[1]) / 2), PAD.t + 14); ctx.textAlign = 'left'; }
  }, [curve, folds, base, INow, yNow, live.hist, live.time, theme, c, pick]);
  return (
    <Figure wide caption={<><i>Over time</i>: the neuron’s input and state. <i>Resting states</i>: every resting state for each steady input (solid stable, dashed unstable); the dot is the neuron now, with its recent path. Self-weight {w.toFixed(1)}, bias {theta.toFixed(2)}.</>}>
      <EqFrame>
      <div ref={box} className="xp-fig-grid">
        <div><h3 className="xp-panel-title">Over time</h3><LiveTrace live={live} series={series} range={yr} height={230} span={pick === 'tau' ? 1 : undefined} /></div>
        <div ref={boxRef} className="canvas-box"><h3 className="xp-panel-title">Resting states</h3><canvas ref={canvasRef} role="img" style={{ cursor: 'crosshair', touchAction: 'pan-y' }}
          aria-label={`Resting states against input; now input ${INow.toFixed(2)}, state ${yNow.toFixed(2)}`}
          onPointerDown={(e) => {
            const q = fromPointer(e); if (!q) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setBase(q.I); setLiveInput(0, q.I); setLiveState(0, q.y); clearHistory(); setPlaying(true);
          }}
          onPointerMove={(e) => { if (!e.buttons) return; const q = fromPointer(e); if (q) setBase(q.I); }} />
          <div className="xp-panel-caption"><span><b>Click</b> to put the neuron at that input and state; <b>drag</b> across to sweep the input.</span></div></div>
      </div>
      <LiveEquation label="tau times dy/dt equals minus y plus w times o plus I" pick={pick} onPick={setPick} place={place} items={[
        { id: 'tau', sym: <Sym>τ</Sym>, say: 'tau', value: 1, about: <>The time constant, 1 here: the short stretch marked in the panel <i>Over time</i>. A pulse much shorter than τ would be over before the state had moved far.</> },
        { id: 'rate', sym: <Sym c={c}>ẏ</Sym>, say: 'times dy/dt', value: now.rate, color: c, about: <>How fast the state is changing. In the resting states panel it is the sideways gap from the curve to the dot: with the dot to the right of the curve the state rises, to the left it falls, and on the curve it rests.</> },
        '=',
        { id: 'leak', sym: <>−<Sym c={c}>y</Sym></>, say: 'minus y', value: now.leak, color: c, about: <>The leak. The state itself, y, is the dot’s height in the resting states panel.</> },
        '+',
        { id: 'self', sym: <><Sym>w</Sym> <Sym c={c}>o</Sym></>, say: 'w times o', value: now.self, color: c, about: <>What the neuron sends itself, from step 3. Without it the resting states would lie on the dashed straight line y = I. At each height it shifts them sideways by w o, and that is what folds the curve.</> },
        '+',
        { id: 'input', sym: <Sym>I</Sym>, say: 'I', value: now.input, about: <>The input: the dot’s position along the horizontal axis of the resting states panel. This is the only term you control.</> },
      ]} />
      </EqFrame>
      <Balance max={10} rows={[{ label: <>−<Sym c={c}>y</Sym></>, value: now.leak, color: withAlpha(c, 0.5) }, { label: <><Sym>w</Sym> <Sym c={c}>o</Sym></>, value: now.self, color: c }, { label: <Sym>I</Sym>, value: now.input, color: theme.text2 }]}
        total={{ label: <><Sym>τ</Sym> <Sym c={c}>ẏ</Sym></>, value: now.total, color: theme.text }} />
      <p className="xp-readout" style={{ textAlign: 'center' }}>{!still ? (now.total > 0 ? 'The neuron’s own excitation and the input are together more than the leak: the state rises.' : 'The leak is more than the neuron’s own excitation and the input together: the state falls.')
        : now.self > 3 ? 'The terms cancel: the neuron’s own excitation holds the state up.' : 'The terms cancel: the neuron rests low, sending itself almost nothing.'}</p>
      <LiveControls live={live}>
        <button className="btn" onClick={() => { live.pulse(0, 3, 2, true); setPlaying(true); }}>Pulse +3</button>
        <button className="btn" onClick={() => { live.pulse(0, -3, 2, true); setPlaying(true); }}>Pulse −3</button>
        <span className="xp-readout">steady input I = <Scrub label="steady input" value={base} onChange={(v) => { setBase(v); setPlaying(true); }} min={-5} max={5} step={0.1} /></span>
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
  const [pick, setPick] = useState<string | null>(null);
  // The step the equation is about
  const [at, setAt] = useState(0);
  const last = Math.max(0, Math.ceil(T / h) - 1), k = Math.min(at, last);
  const yk = useMemo(() => steppedStates(p, h, y0, k), [p, h, y0, k])[k], step = stepTerms(p, h, yk);
  const scales = useRef<{ x: ReturnType<typeof linear>; y: ReturnType<typeof linear> } | null>(null);
  const place = (id: string): Place => {
    const q = scales.current; if (!q) return null;
    const j = id === 'next' ? k + 1 : k;
    return { el: canvasRef.current, x: q.x(Math.min(T, j * h)), y: q.y(steps[j]) };
  };
  const [a, b] = useMemo(() => { const t = steppedOutputs(p, h, y0, 4000); return [t[t.length - 1], t[t.length - 2]]; }, [p, h, y0]);
  const flips = Math.abs(a - b) > 1e-4;
  const hStar = flipStep(w);
  const { boxRef, canvasRef } = useCanvas(230, (ctx, W, H) => {
    const xr: [number, number] = [0, T], yr: [number, number] = [0, 1];
    const x = linear(xr[0], xr[1], PAD.l, W - PAD.r), y = linear(yr[0], yr[1], H - PAD.b, PAD.t);
    scales.current = { x, y };
    frame(ctx, theme, W, H, x, y, xr, yr, 'time (in units of τ)', 'output o');
    ctx.strokeStyle = withAlpha(theme.muted, 0.8); ctx.lineWidth = 1.5;
    polyline(ctx, fine.map((v, k): [number, number] => [x(k * 0.01), y(v)])); ctx.stroke();
    // The stepped network: hold each value until the next step, with a dot at each update
    ctx.strokeStyle = c; ctx.lineWidth = 2;
    ctx.beginPath();
    steps.forEach((v, k) => { const t = Math.min(T, k * h), t2 = Math.min(T, (k + 1) * h); if (k === 0) ctx.moveTo(x(t), y(v)); else ctx.lineTo(x(t), y(v)); ctx.lineTo(x(t2), y(v)); });
    ctx.stroke();
    if (h >= 0.15) for (let k = 0; k * h <= T; k++) dot(ctx, x(k * h), y(steps[k]), 3, c, c);
    dot(ctx, x(k * h), y(steps[k]), 6, c, theme.text);
    dot(ctx, x(Math.min(T, (k + 1) * h)), y(steps[k + 1]), 6, theme.surface, theme.text);
  }, [fine, steps, h, theme, c, k]);
  return (
    <Figure wide caption={<>One neuron inhibiting itself with weight w = <Scrub label="self-weight" value={w} onChange={setW} min={-12} max={0} step={0.5} />, its bias at the middle of its range. Gray: continuous time. Colored: updated in steps of <Sym>h</Sym> = Δt/τ = <Scrub label="time step" value={h} onChange={setH} min={0.05} max={1.5} step={0.05} digits={2} />{h === 1 ? ', which is a discrete-time recurrent network' : ''}.</>}>
      <EqFrame>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Self-inhibiting neuron with weight ${w}, stepped with time step ${h}: ${flips ? 'flips back and forth' : 'settles'}`} /></div>
      <LiveEquation label="the next y equals 1 minus h, times y, plus h times w times o" pick={pick} onPick={setPick} place={place} items={[
        { id: 'next', sym: <><Sym c={c}>y</Sym><sub>next</sub></>, say: 'the next y', value: step.next, color: c, about: <>The state one step later. The hollow dot shows it by the output it gives.</> },
        '=',
        { id: 'keep', sym: <>(1 − <Sym>h</Sym>) <Sym c={c}>y</Sym></>, say: '1 minus h, times y', value: step.keep, color: c, about: <>What is kept of the old state (the filled dot, at y = {yk.toFixed(2).replace('-', '−')}). Here h = Δt/τ is the length of the step, measured in time constants. {h === 1 ? 'With h = 1 nothing is kept: the new state is the input alone.' : h > 1 ? 'With h above 1 the old state even counts against itself.' : `With h = ${h.toFixed(2)}, that is ${Math.round(100 * (1 - h))}% of it.`}</> },
        '+',
        { id: 'take', sym: <><Sym>h</Sym> <Sym>w</Sym> <Sym c={c}>o</Sym></>, say: 'h times w times o', value: step.take, about: <>What is taken from the input, which here is only what the neuron sends itself: {h.toFixed(2)} × {w.toFixed(1).replace('-', '−')} × {steps[k].toFixed(2)}, where the output o is the filled dot’s height. The larger the step, the more of the new state comes from here.</> },
      ]} />
      </EqFrame>
      <div className="xp-controls" style={{ justifyContent: 'center' }}>
        <span className="xp-readout">The equation is for step <b className="num">{k + 1}</b>, from the filled dot to the hollow one.</span>
        <button className="btn small" onClick={() => setAt(k >= last ? 0 : k + 1)}>{k >= last ? 'Back to the first step' : 'Next step'}</button>
      </div>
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
  /** Show the circuit's two equations under it; 'new' marks the terms that connect the neurons. */
  equations?: 'new' | 'plain';
}

export function PlaneFigure({ circuit, y0, showBasins = false, onSettled, caption, children, planeControls, onPeriod, equations }: PlaneFigureProps) {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);
  const box = useRef<HTMLDivElement>(null);
  const live = useLiveCircuit(circuit, { speed: 8, window: 60, y0, box });
  const fixed = useMemo(() => new PlaneSlice({ circuit, i: 0, j: 1, space: 'output', outputs: [0, 0], inputs: [0, 0], xRange: [0, 1], yRange: [0, 1] }).fixedPoints(), [circuit]);
  const period = useMemo(() => circuitPeriod(circuit, { y0, T: 400, transient: 150 }), [circuit, y0]);
  useEffect(() => { onPeriod?.(period); }, [period, onPeriod]);
  const [o1, o2] = live.o;
  const series: TraceSeries[] = useMemo(() => [
    { label: 'neuron 1 output', color: c1, get: (h) => h.o[0] },
    { label: 'neuron 2 output', color: c2, get: (h) => h.o[1] },
  ], [c1, c2]);
  const w = circuit.weights;
  const nStable = fixed.filter((f) => f.stable).length;
  const [pick, setPick] = useState<string | null>(null);
  // The neuron whose terms the bars show: that of the symbol chosen, neuron 1 before one is
  const read = pick?.endsWith('2') ? 1 : 0;
  const terms = circuitTerms(circuit, live.y), cs = [c1, c2], sum = terms[read], other = 1 - read;
  const pointRef = useRef<((o1: number, o2: number) => { el: Element | null; x: number; y: number }) | null>(null);
  const place = (id: string): Place => {
    const i = Number(id.slice(-1)) - 1, kind = id.slice(0, -1);
    if (kind === 'tau') return onTrace(box.current, circuit.taus[i], 60);
    if (kind === 'rate') return pointRef.current?.(o1, o2) ?? null;
    if (kind === 'leak') return pointRef.current?.(i === 0 ? o1 : 0, i === 0 ? 0 : o2) ?? null;
    const el = box.current?.querySelector(`[data-edge="${kind === 'self' ? i : 1 - i}-${i}"] [data-badge]`) ?? null, r = el?.getBoundingClientRect();
    return r ? { el, x: r.width / 2, y: r.height / 2 } : null;
  };
  const sub = (s: string, n: string | number, col?: string) => <><Sym c={col}>{s}</Sym><sub>{n}</sub></>;
  const fmt = (v: number) => v.toFixed(2).replace('-', '−');
  const row = (i: 0 | 1): (EqTerm | string)[] => {
    const me = i + 1, you = 2 - i, wSelf = w[i * 2 + i], wOther = w[(1 - i) * 2 + i], o = [o1, o2], t = terms[i];
    return [
      { id: `tau${me}`, sym: sub('τ', me), say: `tau ${me}`, value: circuit.taus[i], about: <>Neuron {me}’s time constant: the stretch marked in the trace. It divides everything on the other side of this equation, so it sets how fast neuron {me} follows, but not where its nullcline is. {circuit.taus[0] === circuit.taus[1] ? 'Both neurons have the same one here.' : `Neuron ${circuit.taus[0] < circuit.taus[1] ? 1 : 2} is the faster of the two.`}</> },
      { id: `rate${me}`, sym: sub('ẏ', me, cs[i]), say: `times dy${me}/dt`, value: t.rate, color: cs[i], about: <>How fast neuron {me}’s state is changing: the sum on the other side divided by τ<sub>{me}</sub>. It moves the circuit {i === 0 ? 'sideways' : 'up or down'} in the plane, as the arrow shows. Where it is 0 is neuron {me}’s nullcline, now drawn thicker.</> },
      '=',
      { id: `leak${me}`, sym: <>−{sub('y', me, cs[i])}</>, say: `minus y${me}`, value: t.leak, color: cs[i], about: <>Neuron {me}’s leak. The plane’s {i === 0 ? 'horizontal' : 'vertical'} axis shows the output this state gives: o<sub>{me}</sub> = σ({fmt(live.y[i])} {circuit.biases[i] < 0 ? '−' : '+'} {Math.abs(circuit.biases[i]).toFixed(2)}) = {fmt(o[i])}.</> },
      '+',
      { id: `self${me}`, sym: <>{sub('w', `${me}${me}`)} {sub('o', me, cs[i])}</>, say: `w${me}${me} times o${me}`, value: t.from[i], color: cs[i], about: wSelf === 0 ? <>What neuron {me} sends itself: nothing here, since its self-weight is 0.</> : <>What neuron {me} sends itself, through the loop in the circuit diagram: {fmt(wSelf)} × {fmt(o[i])}.</> },
      '+',
      { id: `cross${me}`, isNew: equations === 'new', sym: <>{sub('w', `${you}${me}`)} {sub('o', you, cs[1 - i])}</>, say: `w${you}${me} times o${you}`, value: t.from[1 - i], color: cs[1 - i], about: wOther === 0 ? <>What neuron {you} sends neuron {me}. The weight is 0, so there is no connection to point at, and neuron {me} takes no notice of neuron {you}.</> : <>What neuron {you} sends neuron {me}, through the connection in the circuit diagram: {fmt(wOther)} × {fmt(o[1 - i])}. It is why neuron {me}’s fate depends on where neuron {you} is.</> },
    ];
  };
  return (
    <Figure wide caption={caption}>
      <EqFrame>
      <div ref={box} className="xp-fig-grid">
        <PhasePlane focus={pick?.startsWith('rate') ? read : null} pointRef={pointRef} circuit={circuit} live={live} showBasins={showBasins} planeControls={planeControls} onSettled={onSettled} />
        <div>
          <CircuitDiagram outputs={[o1, o2]} labels={['neuron 1', 'neuron 2']} colors={[c1, c2]} size={230}
            edges={[{ from: 0, to: 0, w: w[0] }, { from: 1, to: 1, w: w[3] }, { from: 0, to: 1, w: w[1] }, { from: 1, to: 0, w: w[2] }]} />
          <div style={{ textAlign: 'center' }}><SignKey /></div>
          <LiveTrace live={live} series={series} range={[0, 1]} height={120} span={pick?.startsWith('tau') ? circuit.taus[read] : undefined} />
          <p className="xp-readout">{Number.isFinite(period) ? <>oscillating, period <b>{period.toFixed(2)}</b></> : <>settles to rest · <b>{nStable}</b> stable state{nStable === 1 ? '' : 's'}</>}</p>
          {children}
        </div>
      </div>
      {equations && <LiveEquation label="tau 1 times dy1/dt equals minus y1 plus w11 o1 plus w21 o2; tau 2 times dy2/dt equals minus y2 plus w22 o2 plus w12 o1" pick={pick} onPick={setPick} place={place} items={[...row(0), '\n', ...row(1)]} />}
      </EqFrame>
      {equations && <>
        <p className="xp-readout" style={{ textAlign: 'center' }}>Neuron {read + 1}, term by term{pick ? '' : ' (choose a symbol of neuron 2 to see its terms)'}:</p>
        <Balance max={8} rows={[
          { label: <>−{sub('y', read + 1, cs[read])}</>, value: sum.leak, color: withAlpha(cs[read], 0.5) },
          { label: <>{sub('w', `${read + 1}${read + 1}`)} {sub('o', read + 1, cs[read])}</>, value: sum.from[read], color: cs[read] },
          { label: <>{sub('w', `${other + 1}${read + 1}`)} {sub('o', other + 1, cs[other])}</>, value: sum.from[other], color: cs[other] },
        ]} total={{ label: <>{sub('τ', read + 1)} {sub('ẏ', read + 1, cs[read])}</>, value: sum.total, color: theme.text }} />
      </>}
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
