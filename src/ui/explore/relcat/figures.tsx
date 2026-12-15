// Figures for "Relational categorization": relational categorization (Williams, Beer & Gasser 2008) in an evolved agent.

import { useMemo, useRef, useState } from 'react';
import { relcatAgents } from '../../../sim/agents/relcat/explore';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha, type Theme } from '../../theme';
import { PAD, polyline } from '../ctrnn/draw';
import { Figure } from '../widgets';
import { useLiveRelcat, type LiveRelcat, type RelPair } from './useLiveRelcat';

const AGENTS = relcatAgents();
type AgentKey = 'A' | 'B';
const NAMES = ['N1', 'N2', 'N3', 'left motor', 'right motor'];
const SIZES_FINE = Array.from({ length: 31 }, (_, k) => 20 + k);
const SIZES_7 = [20, 25, 30, 35, 40, 45, 50];

// ------------------------------------------------------------------ the world (y runs downward in the model)

function drawWorld(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, g: LiveRelcat) {
  const s = Math.min(w / 260, h / 300);
  const cx0 = g.agentX;
  const X = (x: number) => w / 2 + (x - cx0) * s, Y = (y: number) => h - (300 - y) * s - 4;
  ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = theme.axis; ctx.beginPath(); ctx.moveTo(0, Y(300) + 0.5); ctx.lineTo(w, Y(300) + 0.5); ctx.stroke();
  // Rays (seven, over 30 degrees, from the top of the agent) to where they'd reach
  ctx.strokeStyle = withAlpha(theme.muted, 0.3); ctx.lineWidth = 1;
  for (let i = 0; i < 7; i++) { const th = -Math.PI / 12 + (i * Math.PI) / 36; ctx.beginPath(); ctx.moveTo(X(g.agentX), Y(g.agentY - g.agentR)); ctx.lineTo(X(g.agentX + 220 * Math.sin(th)), Y(g.agentY - g.agentR - 220 * Math.cos(th))); ctx.stroke(); }
  ctx.fillStyle = theme.text2; ctx.beginPath(); ctx.arc(X(g.agentX), Y(g.agentY), g.agentR * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = theme.text; ctx.beginPath(); ctx.arc(X(g.ballX), Y(g.ballY), g.ballR * s, 0, Math.PI * 2); ctx.fill();
  ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = theme.text2;
  ctx.fillText(g.phase === 1 ? `first circle: ${g.pair.first} (the agent is held still)` : `second circle: ${g.pair.second} (first was ${g.pair.first})`, 8, 8);
  if (g.phase === 2) ctx.fillText(g.pair.second < g.pair.first ? 'smaller: catch it' : 'bigger: avoid it', 8, 26);
}

function World({ g, height = 260 }: { g: LiveRelcat; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => drawWorld(ctx, theme, w, h, g), [g.agentX, g.ballY, g.ballX, g.phase, g.pair, theme]);
  return <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label={`Agent and a falling circle (${g.phase === 1 ? 'first' : 'second'} of the pair)`} /></div>;
}

function Controls({ g, children }: { g: LiveRelcat; children?: React.ReactNode }) {
  const right = g.caught === g.pair.second < g.pair.first;
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => g.setPlaying(!g.playing)}>{g.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={() => g.restart()}>Restart</button>
      {children}
      {g.done && <span className="xp-readout"><b>{g.caught ? 'caught' : 'avoided'}</b>{right ? ': right' : ': wrong'}</span>}
    </div>
  );
}

const randomPair = (): RelPair => {
  const first = 20 + 5 * Math.floor(Math.random() * 7);
  let second = first;
  while (second === first) second = 20 + 5 * Math.floor(Math.random() * 7);
  return { first, second };
};

// ------------------------------------------------------------------ 0. hook

export function HookFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [tally, setTally] = useState({ right: 0, total: 0 });
  const first = useMemo<RelPair>(() => ({ first: 40, second: 30 }), []);
  const g = useLiveRelcat(AGENTS.A, first, { box, autoNext: randomPair, onEnd: (c, p) => setTally((t) => ({ right: t.right + (c === p.second < p.first ? 1 : 0), total: t.total + 1 })) });
  return (
    <Figure caption={<>Two circles fall, one after the other. The agent must catch the second one only if it is <i>smaller than the first</i>. So far: {tally.right} of {tally.total} right.</>}>
      <div ref={box}><World g={g} /><Controls g={g} /></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. the task, all at once

function Heatmap({ m, sizes, height = 260 }: { m: number[][] | undefined; sizes: number[]; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const side = Math.min(w - PAD.l - PAD.r, h - PAD.t - PAD.b), x0 = PAD.l, y0 = PAD.t;
    const lo = sizes[0], hi = sizes[sizes.length - 1], step = sizes[1] - sizes[0];
    const x = linear(lo - step / 2, hi + step / 2, x0, x0 + side), y = linear(lo - step / 2, hi + step / 2, y0 + side, y0);
    ctx.fillStyle = theme.surface2; ctx.fillRect(x0, y0, side, side);
    if (m) sizes.forEach((f, i) => sizes.forEach((sec, j) => {
      const d = Math.min(1, m[i][j] / 75);
      ctx.fillStyle = withAlpha(theme.text, 0.9 * (1 - d) + 0.04);
      ctx.fillRect(x(f - step / 2), y(sec + step / 2), x(f + step / 2) - x(f - step / 2) + 0.5, y(sec - step / 2) - y(sec + step / 2) + 0.5);
    }));
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x(lo - step / 2), y(lo - step / 2)); ctx.lineTo(x(hi + step / 2), y(hi + step / 2)); ctx.stroke();
    drawXAxis(ctx, x, y0 + side, x0, x0 + side, niceTicks(lo, hi, 4), theme.axis, theme.muted, 'first circle');
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const t of niceTicks(lo, hi, 4)) ctx.fillText(String(t), x0 - 4, y(t));
    ctx.save(); ctx.translate(12, y0 + side / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('second circle', 0, 0); ctx.restore();
  }, [m, sizes, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Final distance from the second circle for every pair of sizes: dark is caught, light is avoided" /></div>;
}

export function TaskFigure() {
  const m = useJob('relcat.matrix', useMemo(() => ({ agent: 'A' as const, sizes: SIZES_FINE }), []));
  const acc = useJob('relcat.accuracy', useMemo(() => ({ agent: 'A' as const, n: 400, minDiff: 5 }), []));
  return (
    <Figure caption={<>Every pair of sizes from 20 to 50, one trial each: dark where the agent caught the second circle, light where it avoided it. The blue line marks equal sizes; below it the second circle is smaller (catch), above it bigger (avoid). On 400 random pairs differing by at least 5, it is right {acc.value === undefined ? '…' : `${Math.round(acc.value * 100)}%`} of the time.</>}>
      <Heatmap m={m.value} sizes={SIZES_FINE} />
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. where is the first circle?

function LinesPlot({ series, xLabel, yLabel, yr, height = 210, colors }: { series: number[][] | undefined; xLabel: string; yLabel: string; yr: [number, number]; height?: number; colors: string[] }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const x = linear(20, 50, PAD.l, w - PAD.r), y = linear(yr[0], yr[1], h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, niceTicks(yr[0], yr[1], 4), theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, [20, 30, 40, 50], theme.axis, theme.muted, xLabel);
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(yLabel, 0, 0); ctx.restore();
    (series ?? []).forEach((v, i) => { ctx.strokeStyle = colors[i]; ctx.lineWidth = 2.5; polyline(ctx, v.map((p, k): [number, number] => [x(SIZES_7[k]), y(Math.max(yr[0], Math.min(yr[1], p)))])); ctx.stroke(); });
  }, [series, theme, yr, colors]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`${yLabel} against ${xLabel}`} /></div>;
}

function NeuronLegend({ colors, n = 3 }: { colors: string[]; n?: number }) {
  return <span className="xp-legend">{NAMES.slice(0, n).map((nm, i) => <span key={nm}><i style={{ background: colors[i] }} />{nm}</span>)}</span>;
}

export function WhereFigure({ agent = 'A' }: { agent?: AgentKey }) {
  const theme = useTheme();
  const mid = useJob('relcat.mid', useMemo(() => ({ agent, sizes: SIZES_7 }), [agent]));
  const colors = [1, 2, 3].map((i) => neuronColor(theme, i));
  const pick = (k: 'states' | 'outputs') => mid.value ? [0, 1, 2].map((i) => mid.value!.map((r) => r[k][i])) : undefined;
  return (
    <Figure wide caption={<>Each interneuron at the moment the second circle appears, after first circles of different sizes. <NeuronLegend colors={colors} /></>}>
      <div className="xp-fig-grid">
        <div><h3 className="xp-panel-title">What the neurons output</h3><LinesPlot series={pick('outputs')} xLabel="first circle" yLabel="output" yr={[0, 1]} colors={colors} /></div>
        <div><h3 className="xp-panel-title">Their internal states</h3><LinesPlot series={pick('states')} xLabel="first circle" yLabel="state" yr={agent === 'A' ? [-40, 20] : [-25, 5]} colors={colors} /></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 4. a memory that is a timer

function TracePlot({ traces, neuron, height = 210 }: { traces: { first: number; caught: boolean; gap: number[]; outputs: number[][] }[] | undefined; neuron: number; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const x = linear(250, 0, PAD.l, w - PAD.r), y = linear(0, 1, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.5, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, [250, 200, 150, 100, 50, 0], theme.axis, theme.muted, 'distance of the second circle (it falls left to right)');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(`${NAMES[neuron]} output`, 0, 0); ctx.restore();
    for (const tr of traces ?? []) {
      const c = tr.caught ? neuronColor(theme, 1) : neuronColor(theme, 2);
      ctx.strokeStyle = withAlpha(c, 0.4 + 0.6 * ((tr.first - 20) / 30)); ctx.lineWidth = 2;
      polyline(ctx, tr.gap.map((gp, k): [number, number] => [x(Math.max(0, Math.min(250, gp))), y(tr.outputs[k][neuron])])); ctx.stroke();
    }
  }, [traces, neuron, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`${NAMES[neuron]} output while the second circle falls, for several first circles`} /></div>;
}

export function TimerFigure() {
  const theme = useTheme();
  const [second, setSecond] = useState(35);
  const tr = useJob('relcat.traces', useMemo(() => ({ agent: 'A' as const, firsts: SIZES_7, second }), [second]));
  return (
    <Figure wide caption={<>
      <label className="xp-slider-row"><span>second circle</span><input type="range" min={20} max={50} step={1} value={second} onChange={(e) => setSecond(Number(e.target.value))} /><b className="num">{second}</b></label>
      <span>One line per first circle (20 to 50; darker for bigger). <span className="xp-legend"><span><i style={{ background: neuronColor(theme, 1) }} />caught</span><span><i style={{ background: neuronColor(theme, 2) }} />avoided</span></span></span>
    </>}>
      <div className="xp-fig-grid">
        <div><h3 className="xp-panel-title">The memory: N2</h3><TracePlot traces={tr.value} neuron={1} /></div>
        <div><h3 className="xp-panel-title">The decision: N3</h3><TracePlot traces={tr.value} neuron={2} /></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. edit the memory

export function EditFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [pair, setPair] = useState<RelPair>({ first: 35, second: 30 });
  const [asIf, setAsIf] = useState<number | null>(20);
  const mid = useJob('relcat.mid', useMemo(() => ({ agent: 'A' as const, sizes: SIZES_FINE }), []));
  const setStates = useMemo(() => (asIf !== null && mid.value ? { 1: mid.value[asIf - 20].states[1] } : undefined), [asIf, mid.value]);
  const g = useLiveRelcat(AGENTS.A, pair, { box, setStates });
  const slider = (label: string, v: number, set: (v: number) => void) => (
    <label className="xp-slider-row"><span>{label}</span><input type="range" min={20} max={50} step={1} value={v} onChange={(e) => set(Number(e.target.value))} /><b className="num">{v}</b></label>
  );
  const expected = asIf === null ? pair.second < pair.first : pair.second < asIf;
  return (
    <Figure caption={<>
      {slider('first circle', pair.first, (v) => setPair({ ...pair, first: v }))}
      {slider('second circle', pair.second, (v) => setPair({ ...pair, second: v }))}
      <label className="chip"><input type="checkbox" checked={asIf !== null} onChange={(e) => setAsIf(e.target.checked ? 20 : null)} /> edit the memory</label>
      {asIf !== null && slider('N2 set as if the first circle were', asIf, setAsIf)}
      <span>{asIf === null ? `The second circle is ${pair.second < pair.first ? 'smaller: the agent should catch it' : 'bigger: it should avoid it'}.` : `If N2's state is the memory, the agent will treat the second circle as ${expected ? 'smaller (catch)' : 'bigger (avoid)'}, whatever the first circle really was.`}</span>
    </>}>
      <div ref={box}><World g={g} /><Controls g={g} /></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 7. two ways to remember

export function TwoWaysFigure() {
  const acc = useJob('relcat.accuracy', useMemo(() => ({ agent: 'B' as const, n: 400, minDiff: 5 }), []));
  return (
    <>
      <WhereFigure agent="B" />
      <p className="muted small" style={{ marginTop: -8 }}>Agent B is right on {acc.value === undefined ? '…' : `${Math.round(acc.value * 1000) / 10}%`} of 400 random pairs.</p>
    </>
  );
}

// ------------------------------------------------------------------ 8. sandbox

export function SandboxFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [agent, setAgent] = useState<AgentKey>('A');
  const [pair, setPair] = useState<RelPair>({ first: 32, second: 29 });
  const g = useLiveRelcat(AGENTS[agent], pair, { box });
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(150, (ctx, w, h) => {
    const n = g.trace.length, x = linear(0, Math.max(1, n - 1), PAD.l, w - PAD.r), y = linear(0, 1, h - 26, 8);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, 8, w - PAD.l - PAD.r, h - 34);
    drawYTicks(ctx, y, PAD.l - 4, [0, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    for (let i = 0; i < 5; i++) { ctx.strokeStyle = neuronColor(theme, i + 1); ctx.lineWidth = 2; polyline(ctx, g.trace.map((o, k): [number, number] => [x(k), y(o[i])])); ctx.stroke(); }
  }, [g.trace.length, g.trace[g.trace.length - 1], theme, g.pair]);
  const slider = (label: string, v: number, set: (v: number) => void) => (
    <label className="xp-slider-row"><span>{label}</span><input type="range" min={15} max={55} step={1} value={v} onChange={(e) => set(Number(e.target.value))} /><b className="num">{v}</b></label>
  );
  return (
    <Figure wide caption={<>
      <span>Agent: {(['A', 'B'] as AgentKey[]).map((k) => <button key={k} className="btn small" aria-pressed={agent === k} onClick={() => setAgent(k)} style={{ marginRight: 4 }}>agent {k}</button>)}</span>
      {slider('first circle', pair.first, (v) => setPair({ ...pair, first: v }))}
      {slider('second circle', pair.second, (v) => setPair({ ...pair, second: v }))}
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div><h3 className="xp-panel-title">The agent</h3><World g={g} height={250} /><Controls g={g} /></div>
        <div><h3 className="xp-panel-title">Its neurons</h3><div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Neuron outputs over the trial" /></div>
          <p className="xp-panel-caption"><span className="xp-legend">{NAMES.map((nm, i) => <span key={nm}><i style={{ background: neuronColor(theme, i + 1) }} />{nm}</span>)}</span></p></div>
      </div>
    </Figure>
  );
}
