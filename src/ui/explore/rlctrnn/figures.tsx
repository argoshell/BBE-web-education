// Figures for "Learning by fluctuation and reward": the RL-CTRNN of Yoder, Anderson, Wang & Izquierdo (2022), with
// Wei & Webb's (2018) reward-modulated fluctuating synapses. Live figures run the port in src/sim/agents/rlctrnn;
// ensemble figures read precomputed.json (scripts/rlctrnn-precompute.ts).

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { RlCtrnn, outputChange, type Circuit } from '../../../sim/agents/rlctrnn/model';
import { OscillatorTask } from '../../../sim/agents/rlctrnn/task';
import { BEST, perturbed, REGIMES, SCRATCH_NET, SCRATCH_TASK, START2, type LearnPath, type Regime } from '../../../sim/agents/rlctrnn/explore';
import { NpRandom } from '../../../sim/core/npRandom';
import pre from '../../../sim/agents/rlctrnn/precomputed.json';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, fillCell, linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha, type Theme } from '../../theme';
import { frame, PAD, polyline } from '../ctrnn/draw';
import { Figure, HoldButton, Scrub } from '../widgets';
import { useHotCold, useLiveLearner, useLiveSingle, type LearnerConfig, type LiveLearner } from './useLiveLearner';

const ORIG = outputChange(START2);
/** Starting points: near and far from the evolved oscillator (the code's perturbation: seed, distance / 4). */
const NEAR = perturbed(START2, 9, 1), FAR = perturbed(START2, pre.far.seed, pre.far.jump);
/** Learning seeds that show the settling regime at its best (checked in tests/rlctrnnExplore.test.ts). */
const HOOK = { start: FAR, seed: 0 };

// ------------------------------------------------------------------ small drawing helpers

function yLabel(ctx: CanvasRenderingContext2D, theme: Theme, text: string, y0: number, y1: number) {
  ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.translate(11, (y0 + y1) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(text, 0, 0); ctx.restore();
}

function Legend({ items }: { items: { label: ReactNode; color: string; dash?: boolean }[] }) {
  return (
    <span className="xp-legend">
      {items.map((it, k) => <span key={k}><i style={{ display: 'inline-block', width: 16, height: 0, borderTop: `3px ${it.dash ? 'dashed' : 'solid'} ${it.color}` }} />{it.label}</span>)}
    </span>
  );
}

function Controls({ live, children }: { live: LiveLearner; children?: ReactNode }) {
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={live.restart}>Restart</button>
      {children}
      <span className="muted small num" style={{ marginLeft: 'auto' }}>t = {live.time.toFixed(0)} s{live.converged ? ' · settled' : live.done ? ' · ended' : ''}</span>
    </div>
  );
}

function SpeedButtons({ speed, setSpeed }: { speed: number; setSpeed: (s: number) => void }) {
  return <>{[10, 40, 160].map((s) => <button key={s} className="btn small" aria-pressed={speed === s} onClick={() => setSpeed(s)}>×{s}</button>)}</>;
}

/** The last few seconds of neuron outputs. */
function OutputsTrace({ live, height = 130 }: { live: LiveLearner; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const H = live.hist, t1 = live.time, t0 = t1 - 20;
    const x = linear(t0, t1, PAD.l, w - PAD.r), y = linear(0, 1, h - 22, 8);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, 8, w - PAD.l - PAD.r, h - 30);
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.5, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    yLabel(ctx, theme, 'output', 8, h - 22);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillText('last 20 s', w - PAD.r, h - 16);
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, 0, w - PAD.l - PAD.r, h); ctx.clip();
    for (let i = 0; i < live.n; i++) {
      ctx.strokeStyle = neuronColor(theme, i + 1); ctx.lineWidth = live.n > 4 ? 1.2 : 2;
      polyline(ctx, H.t.map((t, k): [number, number] => [x(t), y(H.o[i][k])])); ctx.stroke();
    }
    ctx.restore();
  }, [live.time, live.hist, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Neuron outputs over the last 20 seconds" /></div>;
}

/** The whole run so far: fitness of the weight centers (relative to the evolved oscillator) and fluctuation amplitude. */
function LearningTrace({ live, duration, maxAmp, relative = true, height = 200 }: { live: LiveLearner; duration: number; maxAmp: number; relative?: boolean; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const H = live.hist, ref = relative ? ORIG : 1;
    const x = linear(0, duration, PAD.l, w - PAD.r);
    const mid = 8 + (h - 8 - PAD.b) * 0.55;
    const fMax = relative ? 1.1 : Math.max(0.5, ...H.FIT) * 1.1;
    const yF = linear(0, fMax, mid - 6, 8), yA = linear(0, maxAmp, h - PAD.b, mid + 8);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, 8, w - PAD.l - PAD.r, mid - 14); ctx.fillRect(PAD.l, mid + 8, w - PAD.l - PAD.r, h - PAD.b - mid - 8);
    drawYTicks(ctx, yF, PAD.l - 4, relative ? [0, 0.5, 1] : niceTicks(0, fMax, 3), theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawYTicks(ctx, yA, PAD.l - 4, niceTicks(0, maxAmp, 2), theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(0, duration, 5), theme.axis, theme.muted, 'time (s)');
    yLabel(ctx, theme, 'fitness', 8, mid - 6); yLabel(ctx, theme, 'fluctuation', mid + 8, h - PAD.b);
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 2;
    polyline(ctx, H.FT.map((t, k): [number, number] => [x(t), yF(Math.min(fMax, H.FIT[k] / ref))])); ctx.stroke();
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 2;
    polyline(ctx, H.T.map((t, k): [number, number] => [x(t), yA(Math.min(maxAmp, H.A[k]))])); ctx.stroke();
    ctx.strokeStyle = withAlpha(theme.text, 0.5); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x(live.time), 8); ctx.lineTo(x(live.time), h - PAD.b); ctx.stroke();
  }, [live.time, live.hist, theme, duration, maxAmp, relative]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Fitness of the weight centers and the fluctuation amplitude over the whole run" /></div>;
}

// ------------------------------------------------------------------ 0. hook: a circuit learning to oscillate

export function HookFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [seed, setSeed] = useState(HOOK.seed);
  const [speed, setSpeed] = useState(40);
  const cfg = useMemo<LearnerConfig>(() => ({ start: HOOK.start, seed, ...REGIMES.settle, duration: 1000 }), [seed]);
  const live = useLiveLearner(cfg, { box, speed });
  return (
    <Figure wide caption={<>
      A 2-neuron CTRNN that starts out nearly still (it reaches 4% of the fitness of an evolved oscillator). Its four
      weights wobble around their current values; a reward, how much better the circuit is changing its outputs than it
      has been lately, nudges them. Simulated time runs <SpeedButtons speed={speed} setSpeed={setSpeed} /> faster than real time.
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Neuron outputs</h3>
          <OutputsTrace live={live} />
          <Controls live={live}><button className="btn small" onClick={() => setSeed((s) => s + 1)}>Another run</button></Controls>
        </div>
        <div>
          <h3 className="xp-panel-title">Learning so far</h3>
          <LearningTrace live={live} duration={1000} maxAmp={10} />
          <p className="xp-panel-caption"><Legend items={[{ label: 'fitness of the weights now (1 = the evolved oscillator)', color: theme.accent }, { label: 'size of the wobble', color: theme.text2 }]} /></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2a. the hot-or-cold game

type Game = ReturnType<typeof useHotCold>;

/** The game's number line: the wobbling weight, its center and reach and, once revealed, the landscape. */
function drawBoard(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, g: Game, reveal: boolean) {
  const x = linear(-12, 12, 16, w - 16), y0 = h / 2 + 10;
  ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
  // Once revealed: the whole landscape, with its decoy
  if (reveal && g.landscape) {
    const f = g.landscape, top = 14, scale = (y0 - 34 - top) / 2.5;
    ctx.fillStyle = withAlpha(theme.series[2] ?? theme.text2, 0.18); ctx.strokeStyle = theme.series[2] ?? theme.text2; ctx.lineWidth = 1.5;
    const pts: [number, number][] = [];
    for (let v = -12; v <= 12; v += 0.05) pts.push([x(v), y0 - 2 - f(v) * scale]);
    ctx.beginPath(); ctx.moveTo(x(-12), y0); for (const [px, py] of pts) ctx.lineTo(px, py); ctx.lineTo(x(12), y0); ctx.closePath(); ctx.fill();
    polyline(ctx, pts); ctx.stroke();
  }
  ctx.strokeStyle = theme.axis; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x(-12), y0); ctx.lineTo(x(12), y0); ctx.stroke();
  ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (let v = -12; v <= 12; v += 2) { ctx.beginPath(); ctx.moveTo(x(v), y0 - 4); ctx.lineTo(x(v), y0 + 4); ctx.stroke(); if (v % 4 === 0) ctx.fillText(String(v), x(v), y0 + 8); }
  // How far the weight wobbles around its center
  ctx.fillStyle = withAlpha(theme.accent, 0.16); ctx.fillRect(x(g.center - g.amp), y0 - 26, x(g.center + g.amp) - x(g.center - g.amp), 52);
  g.trail.forEach((v, k) => { ctx.fillStyle = withAlpha(theme.accent, 0.05 + 0.4 * (k / g.trail.length)); ctx.beginPath(); ctx.arc(x(v), y0 - 14, 3, 0, Math.PI * 2); ctx.fill(); });
  ctx.strokeStyle = theme.text; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x(g.center), y0 - 30); ctx.lineTo(x(g.center), y0 + 30); ctx.stroke();
  ctx.fillStyle = theme.accent; ctx.beginPath(); ctx.arc(x(g.value), y0 - 14, 7, 0, Math.PI * 2); ctx.fill();
  if (reveal) { ctx.fillStyle = theme.text2; ctx.textBaseline = 'top'; ctx.fillText('target', x(g.target), 2); }
}

const SPEEDS = [[0.25, '¼×'], [0.5, '½×'], [1, '1×'], [2, '2×']] as const;

function TimeButtons({ speed, setSpeed, speeds = SPEEDS }: { speed: number; setSpeed: (v: number) => void; speeds?: readonly (readonly [number, string])[] }) {
  return (
    <div className="xp-controls" role="group" aria-label="Time rate">
      <span className="muted small">time</span>
      {speeds.map(([v, label]) => <button key={v} className="btn small" aria-pressed={speed === v} onClick={() => setSpeed(v)}>{label}</button>)}
    </div>
  );
}

export function GameFigure({ onWin }: { onWin?: () => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [speed, setSpeed] = useState(1);
  const g = useHotCold(box, speed);
  const [show, setShow] = useState(false);
  const reveal = show || g.won;
  const reported = useRef(false);
  useEffect(() => { if (g.won && !reported.current) { reported.current = true; onWin?.(); } }, [g.won, onWin]);
  const { boxRef, canvasRef } = useCanvas(150, (ctx, w, h) => drawBoard(ctx, theme, w, h, g, reveal),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [g.center, g.value, g.amp, g.trail, reveal, g.target, g.landscape, theme]);
  const s = g.signal, warm = theme.series[2] ?? theme.accent, cold = theme.series[7] ?? theme.text2;
  const strong = Math.abs(s) > 0.25;
  const word = Math.abs(s) < 0.002 ? 'nothing to tell' : s > 0 ? (strong ? 'much warmer!' : 'warmer') : (strong ? 'much colder!' : 'colder');
  const strength = Math.min(1, Math.abs(s) / 0.4);
  return (
    <Figure wide caption={<>
      Find the hidden target: a narrow spot, and the ground around it may mislead you. The weight wobbles around its center
      (the black line); you can’t move the center yourself. It drifts on its own toward the side of the wobble that felt
      warmer and away from the side that felt colder. All you control is how widely it wobbles: hold <b>wobble less</b> or{' '}
      <b>wobble more</b>. You win when the center sits within 0.5 of the target and the wobble is narrower than ±0.5, for 2
      seconds. Slow time down to give yourself more time to react.
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The weight{reveal ? '' : ' (target hidden)'}</h3>
          <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label="The wobbling weight on a number line" /></div>
          <div className="xp-controls">
            <button className="btn small" onClick={() => g.setPlaying(!g.playing)}>{g.playing ? '❚❚ Pause' : '▶ Play'}</button>
            <button className="btn small" onClick={() => setShow(!show)}>{show ? 'hide the target' : 'show the target'}</button>
            <button className="btn small" onClick={() => { g.restart(); setShow(false); }}>New target</button>
            <span className="muted small num" style={{ marginLeft: 'auto' }}>{g.time.toFixed(0)} s{g.won ? ' · found it!' : ''}</span>
          </div>
          <TimeButtons speed={speed} setSpeed={setSpeed} />
        </div>
        <div>
          <h3 className="xp-panel-title">What you can sense</h3>
          <div className="xp-meter" aria-live="off">
            <p className="xp-readout" style={{ fontSize: 22, color: s > 0.002 ? warm : s < -0.002 ? cold : undefined }}>{s > 0.002 ? '🔥 ' : s < -0.002 ? '❄ ' : ''}{word}</p>
            <div className="xp-meter-bar"><span style={{ width: `${Math.max(2, 100 * strength)}%`, background: s > 0 ? warm : cold }} /></div>
            <p className="xp-readout">wobble ±<b>{g.amp.toFixed(2)}</b></p>
          </div>
          <div className="xp-manual">
            <HoldButton className="xp-big" onHold={(d) => g.setDir(d ? -1 : 0)}>◀ wobble less</HoldButton>
            <HoldButton className="xp-big" onHold={(d) => g.setDir(d ? 1 : 0)}>wobble more ▶</HoldButton>
          </div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ the game again, with the rule setting the wobble

const RULE_SPEEDS = [[1, '1×'], [4, '4×'], [16, '16×']] as const;
const RULE_LIMIT = 200;

/** The hot-or-cold board with the whole rule in charge (eqs. 5 and 6), to see how its settings make it fail. */
export function RuleGameFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [speed, setSpeed] = useState(4);
  const [initAmp, setInitAmp] = useState(3);
  const [convRate, setConvRate] = useState(0.0017);
  const [learnRate, setLearnRate] = useState(0.02);
  const rule = useMemo(() => ({ initAmp, convRate, learnRate }), [initAmp, convRate, learnRate]);
  const g = useHotCold(box, speed, rule, RULE_LIMIT);
  const board = useCanvas(150, (ctx, w, h) => drawBoard(ctx, theme, w, h, g, true),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [g.center, g.value, g.amp, g.trail, g.target, g.landscape, theme]);
  const hist = g.hist;
  const trace = useCanvas(190, (ctx, w, h) => {
    const t1 = Math.max(60, Math.ceil(g.time / 20) * 20);
    const x = linear(0, t1, PAD.l, w - PAD.r), y = linear(-12, 12, h - PAD.b, 8);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, 8, w - PAD.l - PAD.r, h - PAD.b - 8);
    drawYTicks(ctx, y, PAD.l - 4, [-8, 0, 8], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(0, t1, 5), theme.axis, theme.muted, 'time (s)');
    yLabel(ctx, theme, 'weight', 8, h - PAD.b);
    // The target (dashed) and the top of the misleading hill beyond it (dotted)
    const green = theme.series[2] ?? theme.text2;
    ctx.strokeStyle = green; ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(PAD.l, y(g.target)); ctx.lineTo(w - PAD.r, y(g.target)); ctx.stroke();
    ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(PAD.l, y(g.decoy)); ctx.lineTo(w - PAD.r, y(g.decoy)); ctx.stroke();
    ctx.setLineDash([]);
    if (hist.t.length > 1) {
      ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, 8, w - PAD.l - PAD.r, h - PAD.b - 8); ctx.clip();
      ctx.fillStyle = withAlpha(theme.accent, 0.16); ctx.beginPath();
      hist.t.forEach((t, k) => (k ? ctx.lineTo(x(t), y(hist.c[k] + hist.a[k])) : ctx.moveTo(x(t), y(hist.c[k] + hist.a[k]))));
      for (let k = hist.t.length - 1; k >= 0; k--) ctx.lineTo(x(hist.t[k]), y(hist.c[k] - hist.a[k]));
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = theme.text; ctx.lineWidth = 2; polyline(ctx, hist.t.map((t, k) => [x(t), y(hist.c[k])] as [number, number])); ctx.stroke();
      ctx.restore();
    }
  }, [hist, hist.t.length, g.time, g.target, g.decoy, theme]);
  const off = Math.abs(g.center - g.target);
  const verdict = g.won ? `Found it in ${g.time.toFixed(0)} s.`
    : !g.over ? 'Running…'
    : Math.abs(g.center) < 0.5 ? 'Never started: the wobble feels nothing on the flat ground.'
    : g.amp < 0.5 ? `Stopped wobbling ${off.toFixed(1)} away from the target: nothing left to feel with.`
    : Math.abs(g.center) > Math.abs(g.target) + 1.5 ? 'Carried past the target, up the broad hill.'
    : `Still wobbling ±${g.amp.toFixed(1)} around the target after ${RULE_LIMIT} s: near it, never settled.`;
  return (
    <Figure wide caption={<>
      The same board, with nobody at the controls: the rule moves the center (eq. 5) and sets the wobble (eq. 6). It starts
      wobbling ±<Scrub value={initAmp} onChange={setInitAmp} min={0.5} max={4} step={0.5} digits={1} label="starting wobble" />,
      shrinks or grows the wobble at rate β = <Scrub value={convRate} onChange={setConvRate} min={0} max={0.02} step={0.0001} digits={4} label="wobble rate β" /> and
      moves the center at rate α = <Scrub value={learnRate} onChange={setLearnRate} min={0.005} max={0.05} step={0.001} digits={3} label="center rate α" />.
      It counts as found, as in the game, when the center stays within 0.5 of the target with a wobble under ±0.5 for 2
      seconds; a run ends after {RULE_LIMIT} s. Changing a setting starts the board again.
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The weight</h3>
          <div ref={board.boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={board.canvasRef} role="img" aria-label="The wobbling weight on the game’s landscape" /></div>
          <div className="xp-controls">
            <button className="btn small" onClick={() => g.setPlaying(!g.playing)}>{g.playing ? '❚❚ Pause' : '▶ Play'}</button>
            <button className="btn small" onClick={g.again}>Run again</button>
            <button className="btn small" onClick={g.restart}>New target</button>
            <span className="muted small num" style={{ marginLeft: 'auto' }}>{g.time.toFixed(0)} s · wobble ±{g.amp.toFixed(2)}</span>
          </div>
          <TimeButtons speed={speed} setSpeed={setSpeed} speeds={RULE_SPEEDS} />
        </div>
        <div>
          <h3 className="xp-panel-title">Its center and wobble over time</h3>
          <div ref={trace.boxRef} className="canvas-box"><canvas ref={trace.canvasRef} role="img" aria-label="The center of the weight and the size of its wobble over time, with the target marked" /></div>
          <p className="xp-panel-caption">
            <span>Black: the center. Shaded: how far the weight wobbles. Dashed: the target. Dotted: the top of the broad hill.</span>
            <span aria-live="polite"><b>{verdict}</b></span>
          </p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. one fluctuating weight finding a target

export function SingleFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState(5);
  const { learner, hist: h, playing, setPlaying, reset } = useLiveSingle(target, box);
  const { boxRef, canvasRef } = useCanvas(250, (ctx, w, hh) => {
    const t1 = Math.max(30, learner.t), t0 = t1 - 30, split = 8 + (hh - 8 - PAD.b) * 0.72;
    const x = linear(t0, t1, PAD.l, w - PAD.r), y = linear(-8, 10, split - 6, 8), yr = linear(-0.15, 0.15, hh - PAD.b, split + 6);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, 8, w - PAD.l - PAD.r, split - 14); ctx.fillRect(PAD.l, split + 6, w - PAD.l - PAD.r, hh - PAD.b - split - 6);
    drawYTicks(ctx, y, PAD.l - 4, [-5, 0, 5], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, hh - PAD.b, PAD.l, w - PAD.r, niceTicks(t0, t1, 5), theme.axis, theme.muted, 'time (s)');
    yLabel(ctx, theme, 'weight', 8, split - 6); yLabel(ctx, theme, 'reward', split + 6, hh - PAD.b);
    if (h.t.length > 1) {
      // Each trace stays inside its own panel: the history holds a little more than the 30 s shown, and a wide wobble
      // around a target near the end of the range leaves the weight axis
      const pw = w - PAD.l - PAD.r;
      ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, 8, pw, split - 14); ctx.clip();
      // The wobble's envelope around the center
      ctx.fillStyle = withAlpha(theme.accent, 0.13); ctx.beginPath();
      h.t.forEach((t, k) => (k ? ctx.lineTo(x(t), y(h.c[k] + h.a[k])) : ctx.moveTo(x(t), y(h.c[k] + h.a[k]))));
      for (let k = h.t.length - 1; k >= 0; k--) ctx.lineTo(x(h.t[k]), y(h.c[k] - h.a[k]));
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = theme.text2; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
      polyline(ctx, h.t.map((t, k): [number, number] => [x(t), y(h.g[k])])); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = withAlpha(theme.accent, 0.8); ctx.lineWidth = 1.2;
      polyline(ctx, h.t.map((t, k): [number, number] => [x(t), y(h.v[k])])); ctx.stroke();
      ctx.strokeStyle = theme.text; ctx.lineWidth = 2.5;
      polyline(ctx, h.t.map((t, k): [number, number] => [x(t), y(h.c[k])])); ctx.stroke();
      ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, split + 6, pw, hh - PAD.b - split - 6); ctx.clip();
      ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(PAD.l, yr(0)); ctx.lineTo(w - PAD.r, yr(0)); ctx.stroke();
      for (let k = 0; k < h.t.length; k++) {
        const r = Math.max(-0.15, Math.min(0.15, h.r[k]));
        ctx.fillStyle = r > 0 ? theme.series[2] : theme.series[7] ?? theme.text2;
        ctx.fillRect(x(h.t[k]), Math.min(yr(0), yr(r)), Math.max(1, pw / 1000), Math.abs(yr(r) - yr(0)));
      }
      ctx.restore();
    }
  }, [h, h.t.length, learner.t, theme]);
  return (
    <Figure wide caption={<>
      The same weight, now with the rule controlling the wobble too. Its performance is how close its current value is to a
      target at <Scrub value={target} onChange={setTarget} min={-7} max={9} step={1} label="target" />; the reward is that
      performance minus its recent average. Move the target and watch the wobble.
    </>}>
      <div ref={box}>
        <h3 className="xp-panel-title">A wobbling weight</h3>
        <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="A fluctuating weight, its center, the target and the reward over the last 30 seconds" /></div>
        <p className="xp-panel-caption"><Legend items={[{ label: 'center', color: theme.text }, { label: 'current value', color: theme.accent }, { label: 'target', color: theme.text2, dash: true }]} /><span>Shaded: the size of the wobble. Bars: the reward, positive (green) when the weight is doing better than it has lately, negative (red) when worse.</span></p>
        <div className="xp-controls">
          <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="btn small" onClick={reset}>Restart from 0</button>
          <span className="muted small num" style={{ marginLeft: 'auto' }}>center {learner.center.toFixed(2)} · wobble ±{learner.amp.toFixed(2)}</span>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. the task: performance, running average, reward

function taskTrace(c: Circuit, rate: number, T = 12) {
  const net = new RlCtrnn(c.n, { initAmp: 0, maxAmp: 0 }, new NpRandom(0));
  net.setCircuit(c);
  const task = new OscillatorTask(net, { duration: T, stopAtConvergence: false, updateRate: rate, perfBias: 0 });
  const out = { t: [] as number[], o: Array.from({ length: c.n }, () => [] as number[]), p: [] as number[], a: [] as number[], r: [] as number[] };
  while (!task.done) {
    task.step();
    out.t.push(task.k * 0.01); out.p.push(task.perf); out.a.push(task.avg); out.r.push(task.rewardNow);
    for (let i = 0; i < c.n; i++) out.o[i].push(net.outputs[i]);
  }
  return out;
}

export function TaskFigure() {
  const theme = useTheme();
  const [which, setWhich] = useState<'evolved' | 'far'>('evolved');
  const [win, setWin] = useState(33);
  const tr = useMemo(() => taskTrace(which === 'evolved' ? START2 : FAR, 1 / win), [which, win]);
  const { boxRef, canvasRef } = useCanvas(300, (ctx, w, h) => {
    const x = linear(0, 12, PAD.l, w - PAD.r), b1 = 8 + (h - 8 - PAD.b) / 3, b2 = 8 + (2 * (h - 8 - PAD.b)) / 3;
    const yo = linear(0, 1, b1 - 6, 8), yp = linear(0, 0.025, b2 - 6, b1 + 6), yr = linear(-0.015, 0.015, h - PAD.b, b2 + 6);
    for (const [a, b] of [[8, b1 - 6], [b1 + 6, b2 - 6], [b2 + 6, h - PAD.b]]) { ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, a, w - PAD.l - PAD.r, b - a); }
    drawYTicks(ctx, yo, PAD.l - 4, [0, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawYTicks(ctx, yp, PAD.l - 4, [0, 0.02], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawYTicks(ctx, yr, PAD.l - 4, [0], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(0, 12, 6), theme.axis, theme.muted, 'time (s)');
    yLabel(ctx, theme, 'outputs', 8, b1 - 6); yLabel(ctx, theme, 'performance', b1 + 6, b2 - 6); yLabel(ctx, theme, 'reward', b2 + 6, h - PAD.b);
    for (let i = 0; i < tr.o.length; i++) { ctx.strokeStyle = neuronColor(theme, i + 1); ctx.lineWidth = 2; polyline(ctx, tr.t.map((t, k): [number, number] => [x(t), yo(tr.o[i][k])])); ctx.stroke(); }
    ctx.strokeStyle = withAlpha(theme.text2, 0.7); ctx.lineWidth = 1; polyline(ctx, tr.t.map((t, k): [number, number] => [x(t), yp(Math.min(0.025, tr.p[k]))])); ctx.stroke();
    ctx.strokeStyle = theme.text; ctx.lineWidth = 2.5; polyline(ctx, tr.t.map((t, k): [number, number] => [x(t), yp(Math.min(0.025, tr.a[k]))])); ctx.stroke();
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.2; polyline(ctx, tr.t.map((t, k): [number, number] => [x(t), yr(Math.max(-0.015, Math.min(0.015, tr.r[k])))])); ctx.stroke();
  }, [tr, theme]);
  return (
    <Figure wide caption={<>
      <span className="xp-controls" style={{ marginTop: 0 }}>
        <button className="btn small" aria-pressed={which === 'evolved'} onClick={() => setWhich('evolved')}>an evolved oscillator</button>
        <button className="btn small" aria-pressed={which === 'far'} onClick={() => setWhich('far')}>the first figure’s
        starting circuit</button>
      </span>
      Running average over about <Scrub value={win} onChange={setWin} min={3} max={1000} step={1} label="averaging window (steps)" /> steps of 0.01 s.
    </>}>
      <h3 className="xp-panel-title">Performance and reward</h3>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Neuron outputs, performance with its running average, and reward over 12 seconds" /></div>
      <p className="xp-panel-caption"><Legend items={[{ label: 'performance each step (total change in output)', color: withAlpha(theme.text2, 0.7) }, { label: 'its running average', color: theme.text }, { label: 'reward = performance − average', color: theme.accent }]} /></p>
    </Figure>
  );
}

// ------------------------------------------------------------------ 4. the path through weight space

function heat(theme: Theme, v: number) {
  // Faint (no change in output) to strong (fast, large oscillation), in the theme's text color
  return withAlpha(theme.text, 0.04 + 0.6 * Math.max(0, Math.min(1, v)));
}

function PlanePlot({ path, idx, a, b, upto, grid, height = 260, label }: { path: LearnPath | undefined; idx: [number, number]; a: string; b: string; upto: number; grid?: number[][]; height?: number; label: string }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const s = Math.min(w - PAD.l - PAD.r, h - PAD.t - PAD.b), ox = PAD.l, oy = PAD.t;
    const x = linear(-16, 16, ox, ox + s), y = linear(-16, 16, oy + s, oy);
    ctx.fillStyle = theme.surface2; ctx.fillRect(ox, oy, s, s);
    if (grid) {
      const n = grid.length, cell = s / n, mx = Math.max(...grid.flat(), 1e-9);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { ctx.fillStyle = heat(theme, grid[j][i] / mx); fillCell(ctx, ox + i * cell, oy + s - (j + 1) * cell, ox + (i + 1) * cell, oy + s - j * cell); }
    }
    drawXAxis(ctx, x, oy + s, ox, ox + s, [-16, -8, 0, 8, 16], theme.axis, theme.muted, a);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of [-16, 0, 16]) ctx.fillText(String(v), ox - 4, y(v));
    yLabel(ctx, theme, b, oy, oy + s);
    // The evolved oscillator
    ctx.strokeStyle = theme.text; ctx.lineWidth = 2; const sx = x(START2.weights[idx[0]]), sy = y(START2.weights[idx[1]]);
    ctx.beginPath(); ctx.moveTo(sx - 6, sy - 6); ctx.lineTo(sx + 6, sy + 6); ctx.moveTo(sx + 6, sy - 6); ctx.lineTo(sx - 6, sy + 6); ctx.stroke();
    if (!path) return;
    const k1 = path.t.findIndex((t) => t > upto), K = k1 < 0 ? path.t.length : k1;
    // The centers stay within ±16 but the wobbling weights don't: keep them off the axis labels
    ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, s, s); ctx.clip();
    ctx.strokeStyle = withAlpha(theme.accent, 0.35); ctx.lineWidth = 0.8;
    polyline(ctx, path.wf.slice(0, K).map((v): [number, number] => [x(v[idx[0]]), y(v[idx[1]])])); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 3;
    polyline(ctx, path.w.slice(0, K).map((v): [number, number] => [x(v[idx[0]]), y(v[idx[1]])])); ctx.stroke();
    const st = path.w[0], en = path.w[Math.max(0, K - 1)];
    for (const [p, fill] of [[st, theme.surface], [en, theme.accent]] as const) { ctx.beginPath(); ctx.arc(x(p[idx[0]]), y(p[idx[1]]), 5, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.stroke(); }
  }, [path, upto, grid, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={label} /></div>;
}

export function PathFigure() {
  const theme = useTheme();
  const [start, setStart] = useState<'near' | 'far'>('far');
  const [regime, setRegime] = useState<Regime>('settle');
  const [seed, setSeed] = useState(HOOK.seed);
  const [upto, setUpto] = useState(1000);
  const [transients, setTransients] = useState(false);
  const args = useMemo(() => ({ start: start === 'far' ? FAR : NEAR, seed, duration: 1000, ...REGIMES[regime] }), [start, seed, regime]);
  const path = useJob('rl.path', args);
  const landArgs = useMemo(() => ({ base: START2, a: 0, b: 3, size: transients ? 33 : 49, transients }), [transients]);
  const land = useJob('rl.landscape', landArgs);
  const p = path.value;
  const { boxRef, canvasRef } = useCanvas(150, (ctx, w, h) => {
    if (!p) return;
    const x = linear(0, 1000, PAD.l, w - PAD.r), y = linear(0, 10, h - PAD.b, 8);
    frame(ctx, theme, w, h, x, y, [0, 1000], [0, 10], 'time (s)', 'wobble');
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 2; polyline(ctx, p.t.map((t, k): [number, number] => [x(t), y(Math.min(10, p.amp[k]))])); ctx.stroke();
    ctx.strokeStyle = theme.text; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x(upto), 8); ctx.lineTo(x(upto), h - PAD.b); ctx.stroke();
  }, [p, upto, theme]);
  return (
    <Figure wide caption={<>
      <span className="xp-controls" style={{ marginTop: 0 }}>
        Start <button className="btn small" aria-pressed={start === 'near'} onClick={() => setStart('near')}>near</button>
        <button className="btn small" aria-pressed={start === 'far'} onClick={() => setStart('far')}>far</button>
        · Learner <button className="btn small" aria-pressed={regime === 'settle'} onClick={() => setRegime('settle')}>settles down</button>
        <button className="btn small" aria-pressed={regime === 'explore'} onClick={() => setRegime('explore')}>keeps exploring</button>
        <button className="btn small" onClick={() => setSeed((s) => s + 1)}>Another run</button>
      </span>
      Show the path up to t = <Scrub value={upto} onChange={setUpto} min={0} max={1000} step={10} label="time" /> s (the line in <i>The wobble</i>).
    </>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Self-connections</h3>
          <PlanePlot path={p} idx={[0, 3]} a="n1→n1" b="n2→n2" upto={upto} grid={land.value} label="Path of the self-connection weights over the fitness landscape" />
          <p className="xp-panel-caption"><span>Background: how much the circuit changes its outputs for each pair of self-connections (the stronger the shading, the more), with the other weights at the evolved oscillator’s (✕).{' '}
            <label className="chip"><input type="checkbox" checked={transients} onChange={(e) => setTransients(e.target.checked)} /> ignore the first 250 s</label></span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">Connections between the neurons</h3>
          <PlanePlot path={p} idx={[1, 2]} a="n1→n2" b="n2→n1" upto={upto} label="Path of the cross-connection weights" />
          <p className="xp-panel-caption"><Legend items={[{ label: 'weight centers', color: theme.accent }, { label: 'wobbling weights', color: withAlpha(theme.accent, 0.4) }]} /><span>○ start, ● now, ✕ the evolved oscillator.</span></p>
        </div>
      </div>
      <h3 className="xp-panel-title" style={{ marginTop: 10 }}>The wobble</h3>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Fluctuation amplitude over the run" /></div>
      <p className="xp-panel-caption">{p ? `This run ${p.converged ? `settled at ${p.end.toFixed(0)} s` : 'never settled'}; the fitness of its final weights is ${(outputChange({ ...START2, weights: p.w[p.w.length - 1] }) / ORIG).toFixed(2)} of the evolved oscillator’s.` : 'Computing…'}</p>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. against simple searches

type CompareData = { t: number[]; fit: number[] };
const CMP = pre.compare as unknown as { rl: CompareData; settle: CompareData; hill: CompareData; walk: CompareData; rlFinal: number[]; settleFinal: number[]; hillFinal: number[]; walkFinal: number[]; settleConverged: number; startFit: number };
const frac = (a: number[], th = 0.9) => a.filter((v) => v > th).length / a.length;
const meanOf = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

export function CompareFigure() {
  const theme = useTheme();
  const lines = [
    { key: 'rl', label: 'RL rule, keeps exploring', color: theme.accent, d: CMP.rl, fin: CMP.rlFinal },
    { key: 'settle', label: 'RL rule, settles down', color: theme.series[6] ?? theme.accent, d: CMP.settle, fin: CMP.settleFinal },
    { key: 'hill', label: 'hill climber', color: theme.text, d: CMP.hill, fin: CMP.hillFinal },
    { key: 'walk', label: 'random walk (best so far)', color: theme.series[3] ?? theme.text2, d: CMP.walk, fin: CMP.walkFinal },
  ];
  const { boxRef, canvasRef } = useCanvas(250, (ctx, w, h) => {
    const x = linear(0, 2000, PAD.l, w - PAD.r), y = linear(0, 1.05, h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, [0, 2000], [0, 1], 'simulated time (s)', 'mean fitness');
    for (const l of lines) { ctx.strokeStyle = l.color; ctx.lineWidth = 2.5; polyline(ctx, l.d.t.map((t, k): [number, number] => [x(t), y(l.d.fit[k])])); ctx.stroke(); }
  }, [theme]);
  return (
    <Figure wide caption={<>
      100 runs of each learner from the first figure’s starting circuit (fitness {CMP.startFit.toFixed(2)}). Fitness is the 10 s
      output change relative to the evolved oscillator: of the current weights for the RL rule and the hill climber, and the
      best met so far for the random walk. The searches take steps of up to ±8 in each weight and spend 10 s of simulated time
      testing each.
    </>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Fitness over time</h3>
          <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Mean fitness over time for the RL rule, a hill climber and a random walk" /></div>
          <p className="xp-panel-caption"><Legend items={lines.map((l) => ({ label: l.label, color: l.color }))} /></p>
        </div>
        <div>
          <h3 className="xp-panel-title">After 2000 s</h3>
          <div className="xp-roster"><table>
            <thead><tr><th>learner</th><th>mean fitness</th><th>runs above 0.9</th></tr></thead>
            <tbody>{lines.map((l) => <tr key={l.key}><td><i style={{ display: 'inline-block', width: 10, height: 10, background: l.color, marginRight: 6 }} />{l.label}</td><td className="num">{meanOf(l.fin).toFixed(2)}</td><td className="num">{Math.round(frac(l.fin) * 100)}%</td></tr>)}</tbody>
          </table></div>
          <p className="xp-panel-caption">{CMP.settleConverged} of the 100 settling runs stopped exploring within 2000 s.</p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 6. how far from a solution can it start?

// The farthest starting circuits are about 54 from the evolved weights
const BINS = [0, 10, 20, 30, 40, 55];
type GridRow = [number, number, number];
function binStats(rows: GridRow[]) {
  return BINS.slice(0, -1).map((lo, k) => {
    const r = rows.filter((g) => g[0] >= lo && g[0] < BINS[k + 1]);
    return { lo, hi: BINS[k + 1], n: r.length, ok: r.filter((g) => g[2] > 0.9).length, started: r.filter((g) => g[1] > 0.9).length };
  });
}

export function GridFigure() {
  const theme = useTheme();
  const [regime, setRegime] = useState<Regime>('explore');
  const rows = (regime === 'explore' ? pre.grid : pre.gridSettle) as GridRow[];
  const stats = useMemo(() => binStats(rows), [rows]);
  const { boxRef, canvasRef } = useCanvas(230, (ctx, w, h) => {
    const n = stats.length, bw = (w - PAD.l - PAD.r) / n, y = linear(0, 1, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.5, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    yLabel(ctx, theme, 'fraction that learn', PAD.t, h - PAD.b);
    ctx.textAlign = 'center'; ctx.font = '11px system-ui, sans-serif';
    stats.forEach((s, k) => {
      const f = s.n ? s.ok / s.n : 0, x0 = PAD.l + k * bw + 6;
      ctx.fillStyle = theme.accent; ctx.fillRect(x0, y(f), bw - 12, y(0) - y(f));
      ctx.fillStyle = theme.muted; ctx.textBaseline = 'top'; ctx.fillText(`${s.lo}–${s.hi}`, x0 + (bw - 12) / 2, h - PAD.b + 4);
      // Label above the bar, or inside it when the bar reaches the top
      const inside = y(f) < PAD.t + 16;
      ctx.textBaseline = inside ? 'top' : 'bottom'; ctx.fillStyle = inside ? theme.surface : theme.text2;
      ctx.fillText(`${Math.round(f * 100)}% of ${s.n}`, x0 + (bw - 12) / 2, inside ? y(f) + 4 : y(f) - 2);
    });
    ctx.fillStyle = theme.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText('distance from the evolved weights', w - PAD.r, h - PAD.b + 18);
  }, [stats, theme]);
  const { boxRef: scBox, canvasRef: scCanvas } = useCanvas(230, (ctx, w, h) => {
    const x = linear(0, 55, PAD.l, w - PAD.r), y = linear(0, 1.1, h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, [0, 55], [0, 1], 'distance from the evolved weights', 'final fitness');
    ctx.fillStyle = withAlpha(theme.accent, 0.12);
    for (const g of rows) ctx.fillRect(x(g[0]) - 1, y(Math.min(1.1, g[2])) - 1, 2.5, 2.5);
  }, [rows, theme]);
  return (
    <Figure wide caption={<>
      Every combination of the four weights from −16 to 16 in steps of 4 (6,561 starting circuits, with the evolved
      oscillator’s biases), each learning for 10,000 s. Learner:{' '}
      <button className="btn small" aria-pressed={regime === 'explore'} onClick={() => setRegime('explore')}>keeps exploring</button>{' '}
      <button className="btn small" aria-pressed={regime === 'settle'} onClick={() => setRegime('settle')}>settles down</button>
    </>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Success by starting distance</h3>
          <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Fraction of starting circuits that learn, by distance from the evolved weights" /></div>
          <p className="xp-panel-caption">“Learn” means the final weights reach 90% of the evolved oscillator’s fitness.</p>
        </div>
        <div>
          <h3 className="xp-panel-title">Every starting circuit</h3>
          <div ref={scBox} className="canvas-box"><canvas ref={scCanvas} role="img" aria-label="Final fitness against starting distance for every starting circuit" /></div>
          <p className="xp-panel-caption">Each dot is one starting circuit.</p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 7. metaparameters

type MetaRun = { v: number; t: number[]; amp: number[]; fit: number[]; converged: number; finalFit: number[] };
const META = pre.meta as unknown as Record<string, { label: string; runs: MetaRun[] }>;
const META_KEYS = ['initAmp', 'convRate', 'periodMin', 'window'] as const;
const META_NAMES: Record<string, string> = { initAmp: 'initial wobble', convRate: 'convergence rate', periodMin: 'wobble period', window: 'averaging window' };

export function MetaFigure() {
  const theme = useTheme();
  const [key, setKey] = useState<(typeof META_KEYS)[number]>('initAmp');
  const m = META[key];
  const colors = [theme.series[0], theme.series[1], theme.series[2], theme.series[6] ?? theme.series[3]];
  const draw = (field: 'amp' | 'fit', yMax: number, label: string) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const x = linear(0, 2000, PAD.l, w - PAD.r), y = linear(0, yMax, h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, [0, 2000], [0, yMax], 'time (s)', label);
    m.runs.forEach((r, k) => { ctx.strokeStyle = colors[k]; ctx.lineWidth = 2.2; polyline(ctx, r.t.map((t, j): [number, number] => [x(t), y(Math.min(yMax, r[field][j]))])); ctx.stroke(); });
  };
  const { boxRef: ampBox, canvasRef: ampCanvas } = useCanvas(210, draw('amp', 10, 'mean wobble'), [m, theme]);
  const { boxRef: fitBox, canvasRef: fitCanvas } = useCanvas(210, draw('fit', 1.05, 'mean fitness'), [m, theme]);
  const unit = (v: number) => (key === 'periodMin' ? `${v}–${2 * v} s` : key === 'window' ? `${v} steps` : String(v));
  return (
    <Figure wide caption={<>
      <span className="xp-controls" style={{ marginTop: 0 }}>
        Vary the {META_KEYS.map((k) => <button key={k} className="btn small" aria-pressed={key === k} onClick={() => setKey(k)}>{META_NAMES[k]}</button>)}
      </span>
      10 runs per value from the first figure’s starting circuit, everything else as in the settling learner (initial wobble 4,
      convergence rate 0.1, periods 2–10 s, a 1000-step average, learning after 100 s).
    </>}>
      <div className="xp-fig-grid">
        <div><h3 className="xp-panel-title">Size of the wobble</h3><div ref={ampBox} className="canvas-box"><canvas ref={ampCanvas} role="img" aria-label="Mean fluctuation amplitude over time for each value" /></div></div>
        <div><h3 className="xp-panel-title">Fitness of the weights</h3><div ref={fitBox} className="canvas-box"><canvas ref={fitCanvas} role="img" aria-label="Mean fitness over time for each value" /></div></div>
      </div>
      <div className="xp-roster" style={{ marginTop: 8 }}><table>
        <caption>{m.label}</caption>
        <thead><tr><th>value</th><th>settled</th><th>mean final fitness</th><th>runs above 0.9</th></tr></thead>
        <tbody>{m.runs.map((r, k) => <tr key={r.v}><td><i style={{ display: 'inline-block', width: 10, height: 10, background: colors[k], marginRight: 6 }} />{unit(r.v)}</td><td className="num">{r.converged} of 10</td><td className="num">{meanOf(r.finalFit).toFixed(2)}</td><td className="num">{r.finalFit.filter((v) => v > 0.9).length} of 10</td></tr>)}</tbody>
      </table></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 8. bigger networks, biases too

type SizeRow = { n: number; f0: number; f: number };
const SIZES = pre.sizes as unknown as SizeRow[];
const SIZE_NS = [2, 3, 4, 5, 6, 7, 8, 9, 10];
const EVOLVED: Record<number, number> = Object.fromEntries(SIZE_NS.map((n) => [n, outputChange(BEST[n])]));

export function SizesFigure() {
  const theme = useTheme();
  const byN = useMemo(() => SIZE_NS.map((n) => SIZES.filter((s) => s.n === n)), []);
  const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const { boxRef, canvasRef } = useCanvas(240, (ctx, w, h) => {
    const x = linear(1.5, 10.5, PAD.l, w - PAD.r), yMax = 3.4, y = linear(0, yMax, h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, [1.5, 10.5], [0, yMax], 'neurons', 'output change per second');
    byN.forEach((rows, k) => {
      const n = SIZE_NS[k];
      ctx.fillStyle = withAlpha(theme.text2, 0.25);
      rows.forEach((r, j) => ctx.fillRect(x(n) - 14 + ((j * 7) % 28), y(Math.min(yMax, r.f0)) - 1, 2, 2));
      ctx.fillStyle = withAlpha(theme.accent, 0.5);
      rows.forEach((r, j) => ctx.fillRect(x(n) - 14 + ((j * 7) % 28), y(Math.min(yMax, r.f)) - 1.5, 3, 3));
      ctx.strokeStyle = theme.text; ctx.lineWidth = 2.5; const md = median(rows.map((r) => r.f));
      ctx.beginPath(); ctx.moveTo(x(n) - 16, y(md)); ctx.lineTo(x(n) + 16, y(md)); ctx.stroke();
      // The best evolved oscillator of this size
      const e = y(Math.min(yMax, EVOLVED[n])), ex = x(n);
      ctx.strokeStyle = theme.text2; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ex - 5, e - 5); ctx.lineTo(ex + 5, e + 5); ctx.moveTo(ex + 5, e - 5); ctx.lineTo(ex - 5, e + 5); ctx.stroke();
    });
  }, [byN, theme]);
  return (
    <Figure wide caption={<>
      100 random starting circuits for each size from 2 to 10 neurons, every weight and every bias wobbling, learning for
      10,000 s with one global reward and the same settings at every size (those of the published code’s learning from
      scratch).
    </>}>
      <h3 className="xp-panel-title">Before and after learning</h3>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Output change before and after learning for networks of 2 to 10 neurons" /></div>
      <p className="xp-panel-caption"><span>Fitness here is the average change in output per neuron per second. Gray dots: the random starting circuits. Blue dots: the same circuits after learning. Bars: the median after learning. ✕: the best circuit of that size found by evolution.</span></p>
    </Figure>
  );
}

// ------------------------------------------------------------------ 9. sandbox

export function SandboxFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(2);
  const [dist, setDist] = useState(8);
  const [regime, setRegime] = useState<Regime>('settle');
  const [initAmp, setInitAmp] = useState(4);
  const [conv, setConv] = useState(0.1);
  const [period, setPeriod] = useState(2);
  const [win, setWin] = useState(1000);
  const [seed, setSeed] = useState(0);
  const [speed, setSpeed] = useState(40);
  const choose = (r: Regime) => { setRegime(r); const p = REGIMES[r]; setInitAmp(p.net.initAmp ?? 1); setConv(p.net.convRate ?? 0.1); setWin(Math.round(1 / (p.task.updateRate ?? 0.03))); };
  const cfg = useMemo<LearnerConfig>(() => {
    if (size === 2) {
      const start = perturbed(START2, seed, dist / 4);
      return { start, seed: seed + 1, duration: 3000, net: { ...REGIMES[regime].net, initAmp, convRate: conv, periodMin: period, periodMax: 5 * period }, task: { ...REGIMES[regime].task, updateRate: 1 / win } };
    }
    const rng = new NpRandom(seed), net = new RlCtrnn(size, SCRATCH_NET, rng);
    rng.seed(seed); net.randomize();
    // The biases wobble with the same settings as the weights, as in the code's learning from scratch
    const flux = { initAmp, convRate: conv * 0.3, periodMin: 2 * period, periodMax: 4 * period };
    return { start: net.circuit(), seed: seed + 1, duration: 10000, net: { ...SCRATCH_NET, ...flux, biasInitAmp: flux.initAmp, biasConvRate: flux.convRate, biasPeriodMin: flux.periodMin, biasPeriodMax: flux.periodMax }, task: { ...SCRATCH_TASK, updateRate: 1 / win } };
  }, [size, seed, dist, regime, initAmp, conv, period, win]);
  const live = useLiveLearner(cfg, { box, speed });
  const best = EVOLVED[size] ?? ORIG;
  return (
    <Figure wide caption={<div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span className="xp-controls" style={{ marginTop: 0 }}>
        Neurons {[2, 3, 5, 10].map((n) => <button key={n} className="btn small" aria-pressed={size === n} onClick={() => setSize(n)}>{n}</button>)}
        {size === 2 ? <> · start <Scrub value={dist} onChange={setDist} min={0} max={30} step={1} label="distance from the evolved weights" /> from the evolved weights</> : <> · random start, biases wobble too</>}
      </span>
      <span className="xp-controls" style={{ marginTop: 0 }}>
        {size === 2 && <>Learner <button className="btn small" aria-pressed={regime === 'settle'} onClick={() => choose('settle')}>settles down</button>
          <button className="btn small" aria-pressed={regime === 'explore'} onClick={() => choose('explore')}>keeps exploring</button> · </>}
        initial wobble <Scrub value={initAmp} onChange={setInitAmp} min={0.25} max={10} step={0.25} label="initial wobble" />,
        convergence <Scrub value={conv} onChange={setConv} min={0.01} max={1} step={0.01} label="convergence rate" />,
        period from {size === 2
          ? <Scrub value={period} onChange={setPeriod} min={0.5} max={8} step={0.5} label="shortest period" />
          : <Scrub value={2 * period} onChange={(v) => setPeriod(v / 2)} min={1} max={16} step={1} label="shortest period" />} s,
        average over <Scrub value={win} onChange={setWin} min={3} max={3000} step={1} label="averaging window (steps)" /> steps
      </span>
      <span className="xp-controls" style={{ marginTop: 0 }}>Speed <SpeedButtons speed={speed} setSpeed={setSpeed} /> <button className="btn small" onClick={() => setSeed((s) => s + 1)}>New start</button></span>
    </div>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Neuron outputs</h3>
          <OutputsTrace live={live} />
          <Controls live={live} />
        </div>
        <div>
          <h3 className="xp-panel-title">Learning so far</h3>
          <LearningTrace live={live} duration={cfg.duration} maxAmp={size === 2 ? 10 : 32} relative={false} />
          <p className="xp-panel-caption"><Legend items={[{ label: 'fitness of the weights now (output change per second)', color: theme.accent }, { label: 'size of the wobble', color: theme.text2 }]} /><span>For comparison, the best evolved {size}-neuron oscillator scores {best.toFixed(2)}.</span></p>
        </div>
      </div>
    </Figure>
  );
}
