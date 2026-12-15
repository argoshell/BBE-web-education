// Figures for "Minimally cognitive behaviour": object persistence (Beer 1996), short-term memory and selective attention
// (Slocum, Downey & Beer 2000; Goldenberg, Garcowski & Beer 2004).

import { useMemo, useRef, useState } from 'react';
import { randomAttentionTrials, exampleTrial } from '../../../sim/agents/minimal/attention';
import { rayAngle, type Fall } from '../../../sim/agents/minimal/body';
import { attFalls, minimalAgents, type MinimalAgentKey } from '../../../sim/agents/minimal/explore';
import { ORIENT_START_Y } from '../../../sim/agents/minimal/orientation';
import { MEMORY_START_Y } from '../../../sim/agents/minimal/memory';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha, type Theme } from '../../theme';
import { PAD, polyline } from '../ctrnn/draw';
import { Figure } from '../widgets';
import { useLiveMinimal, type LiveMinimal } from './useLiveMinimal';

const AGENTS = minimalAgents();

// ------------------------------------------------------------------ the world (400 wide, agent at the bottom)

function drawWorld(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, g: LiveMinimal) {
  const s = Math.min(w / 400, (h - 10) / 240);
  const X = (x: number) => w / 2 + x * s, Y = (y: number) => h - 6 - y * s;
  ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = theme.axis; ctx.beginPath(); ctx.moveTo(X(-200), Y(0) + 0.5); ctx.lineTo(X(200), Y(0) + 0.5); ctx.stroke();
  ctx.fillStyle = withAlpha(theme.axis, 0.5); ctx.fillRect(X(-200) - 3, Y(240), 3, 240 * s); ctx.fillRect(X(200), Y(240), 3, 240 * s);
  // Rays: dashed when the agent is blind
  ctx.lineWidth = 1; if (g.blind) ctx.setLineDash([3, 4]);
  g.rays.forEach((len, i) => {
    const th = rayAngle(g.eye, i), x0 = g.agentX + 15 * Math.sin(th), y0 = 15 * Math.cos(th);
    ctx.strokeStyle = !g.blind && len < g.eye.length ? withAlpha(theme.accent, 0.8) : withAlpha(theme.muted, 0.3);
    ctx.beginPath(); ctx.moveTo(X(x0), Y(y0)); ctx.lineTo(X(x0 + len * Math.sin(th)), Y(y0 + len * Math.cos(th))); ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.fillStyle = theme.text2; ctx.beginPath(); ctx.arc(X(g.agentX), Y(0), 15 * s, Math.PI, 0); ctx.fill();
  g.objects.forEach((o, k) => {
    if (!o.active) return;
    const c = g.objects.length > 1 ? neuronColor(theme, k + 1) : theme.text;
    ctx.beginPath(); ctx.arc(X(o.x), Y(o.y), o.r * s, 0, Math.PI * 2);
    if (o.seen) { ctx.fillStyle = c; ctx.fill(); } else { ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]); }
  });
  ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = theme.text2;
  ctx.fillText(g.blind ? 'blind (sensors off)' : g.objects.some((o) => o.active && !o.seen) ? 'dashed: out of view' : '', 8, 6);
}

function World({ g, height = 230 }: { g: LiveMinimal; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => drawWorld(ctx, theme, w, h, g), [g.agentX, g.t, g.blind, g.falls, theme]);
  return <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label="The agent and the falling objects (filled when seen, dashed when out of view)" /></div>;
}

function result(g: LiveMinimal): string {
  if (!g.done) return '';
  const c = g.dx.map((d) => Math.abs(d) < 15);
  return g.dx.length === 1 ? (c[0] ? 'caught' : `missed by ${Math.abs(g.dx[0]).toFixed(0)}`) : `${c.filter(Boolean).length} of 2 caught`;
}

function Controls({ g, children }: { g: LiveMinimal; children?: React.ReactNode }) {
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => g.setPlaying(!g.playing)}>{g.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={() => g.restart()}>Restart</button>
      {children}
      {g.done && <span className="xp-readout"><b>{result(g)}</b></span>}
    </div>
  );
}

let attSeed = 100;
const randomAttention = (): Fall[] => attFalls(randomAttentionTrials(1, attSeed++)[0]);

// ------------------------------------------------------------------ 0. hook

export function HookFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [tally, setTally] = useState({ caught: 0, total: 0 });
  const first = useMemo(() => attFalls(exampleTrial), []);
  const g = useLiveMinimal(AGENTS.attention, first, { box, autoNext: randomAttention, onEnd: (dx) => setTally((t) => ({ caught: t.caught + dx.filter((d) => Math.abs(d) < 15).length, total: t.total + 2 })) });
  return (
    <Figure caption={<>Two circles fall at different speeds. The agent has to catch both: first the one that will land first, then the other, which may have drifted out of view by then (dashed). So far: {tally.caught} of {tally.total} caught.</>}>
      <div ref={box}><World g={g} /><Controls g={g} /></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. out of view: object persistence

const FAST_TRIALS: Fall[][] = [
  [{ x: -39, vx: -4.7, vy: -0.9, y: ORIENT_START_Y }],
  [{ x: 30, vx: 5, vy: -1.2, y: ORIENT_START_Y }],
  [{ x: 0, vx: -5, vy: -0.8, y: ORIENT_START_Y }],
];

export function PersistenceFigure() {
  const [k, setK] = useState(0);
  const boxA = useRef<HTMLDivElement>(null), boxB = useRef<HTMLDivElement>(null);
  const ga = useLiveMinimal(AGENTS.reactive, FAST_TRIALS[k], { box: boxA, speed: 14 });
  const gb = useLiveMinimal(AGENTS.dynamical, FAST_TRIALS[k], { box: boxB, speed: 14 });
  const sa = useJob('minimal.persistence', useMemo(() => ({ agent: 'reactive' as MinimalAgentKey }), []));
  const sb = useJob('minimal.persistence', useMemo(() => ({ agent: 'dynamical' as MinimalAgentKey }), []));
  const stat = (v: typeof sa.value) => (v ? `catches ${v.caught} of ${v.n}; after losing sight, average speed ${v.unseenSpeed.toFixed(2)}` : '…');
  return (
    <Figure wide caption={<>
      <span>Trial: {FAST_TRIALS.map((_, i) => <button key={i} className="btn small" aria-pressed={k === i} onClick={() => setK(i)} style={{ marginRight: 4 }}>{i + 1}</button>)}</span>
      <span>Both agents get the same object, moving fast sideways and falling slowly, so it soon leaves the field of view. The numbers are for 100 such trials.</span>
    </>}>
      <div className="xp-fig-grid">
        <div ref={boxA}><h3 className="xp-panel-title">Reactive (feedforward, 8 parameters)</h3><World g={ga} height={200} /><Controls g={ga} /><p className="xp-panel-caption">{stat(sa.value)}</p></div>
        <div ref={boxB}><h3 className="xp-panel-title">Dynamical (12 parameters)</h3><World g={gb} height={200} /><Controls g={gb} /><p className="xp-panel-caption">{stat(sb.value)}</p></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. blind: short-term memory

const MEM_XS = [15, 25, 35, 45];

export function MemoryFigure() {
  const theme = useTheme();
  const [x, setX] = useState(35);
  const box = useRef<HTMLDivElement>(null);
  const falls = useMemo<Fall[]>(() => [{ x, vx: 0, vy: -2, y: MEMORY_START_Y }], [x]);
  const g = useLiveMinimal(AGENTS.vertical, falls, { box, speed: 18 });
  const vel = useJob('minimal.memoryVelocity', useMemo(() => ({ xs: MEM_XS }), []));
  const { boxRef, canvasRef } = useCanvas(220, (ctx, w, h) => {
    const xs = linear(0, 90, PAD.l, w - PAD.r), ys = linear(-0.1, 0.8, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, ys, PAD.l - 4, [0, 0.4, 0.8], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, xs, h - PAD.b, PAD.l, w - PAD.r, [0, 30, 60, 90], theme.axis, theme.muted, 'time (the object lands at about 88)');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('agent speed', 0, 0); ctx.restore();
    (vel.value ?? []).forEach((v, i) => {
      const c = neuronColor(theme, i + 1);
      ctx.strokeStyle = c; ctx.lineWidth = 2; polyline(ctx, v.t.map((t, k): [number, number] => [xs(t), ys(v.v[k])])); ctx.stroke();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(xs(v.blindT), ys(0), 4, 0, Math.PI * 2); ctx.fill();
    });
  }, [vel.value, theme]);
  return (
    <Figure wide caption="The object falls straight down. The agent's sensors switch off for good as soon as it moves.">
      <div className="xp-fig-grid">
        <div ref={box}><h3 className="xp-panel-title">The agent</h3><World g={g} height={220} /><Controls g={g} />
          <div className="xp-panel-caption"><label className="xp-slider-row"><span>object offset</span><input type="range" min={5} max={55} step={1} value={x} onChange={(e) => setX(Number(e.target.value))} /><b className="num">{x}</b></label></div></div>
        <div><h3 className="xp-panel-title">Its speed in the dark</h3><div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="The agent's speed over time for objects at four offsets, with the moment it went blind" /></div>
          <p className="xp-panel-caption"><span className="xp-legend">{MEM_XS.map((v, i) => <span key={v}><i style={{ background: neuronColor(theme, i + 1) }} />offset {v}</span>)}</span>Dots: the moment it went blind.</p></div>
      </div>
    </Figure>
  );
}

function Scatter({ pts, height = 220 }: { pts: { agentX: number; objX: number }[] | undefined; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const lo = -110, hi = 110, x = linear(lo, hi, PAD.l, w - PAD.r), y = linear(lo, hi, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, niceTicks(lo, hi, 4), theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(lo, hi, 4), theme.axis, theme.muted, 'where the object landed');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('where the agent ended', 0, 0); ctx.restore();
    ctx.strokeStyle = theme.text2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x(lo), y(lo)); ctx.lineTo(x(hi), y(hi)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = withAlpha(neuronColor(theme, 1), 0.7);
    for (const p of pts ?? []) { ctx.beginPath(); ctx.arc(x(Math.max(lo, Math.min(hi, p.objX))), y(Math.max(lo, Math.min(hi, p.agentX))), 3, 0, Math.PI * 2); ctx.fill(); }
  }, [pts, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Final agent position against final object position for random trials" /></div>;
}

export function AccuracyFigure() {
  const v = useJob('minimal.memoryAccuracy', useMemo(() => ({ task: 'vertical' as const }), []));
  const d = useJob('minimal.memoryAccuracy', useMemo(() => ({ task: 'diagonal' as const }), []));
  return (
    <Figure wide caption="120 random trials each. A dot on the dashed line is a perfect catch made blind.">
      <div className="xp-fig-grid">
        <div><h3 className="xp-panel-title">Falling straight down</h3><Scatter pts={v.value} /></div>
        <div><h3 className="xp-panel-title">Falling diagonally</h3><Scatter pts={d.value} /></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. two at once: selective attention

const PAPER = [97.5, 97.28, 93.64, 90.72];
const CATS = ['neither', 'passing objects only', 'out of view only', 'both'];

export function AttentionFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [seed, setSeed] = useState(0);
  const falls = useMemo(() => (seed === 0 ? attFalls(exampleTrial) : attFalls(randomAttentionTrials(1, 500 + seed)[0])), [seed]);
  const g = useLiveMinimal(AGENTS.attention, falls, { box, speed: 18 });
  const st = useJob('minimal.attention', useMemo(() => ({ n: 300 }), []));
  return (
    <Figure wide caption="The hard example has both problems: the faster object starts farther away, and the slower one is out of view by the time the first lands.">
      <div className="xp-fig-grid">
        <div ref={box}><h3 className="xp-panel-title">The agent</h3><World g={g} height={230} /><Controls g={g} />
          <div className="xp-panel-caption"><span><button className="btn small" onClick={() => setSeed(0)} aria-pressed={seed === 0}>The hard example</button>{' '}<button className="btn small" onClick={() => setSeed((s) => s + 1)}>A random trial</button></span></div></div>
        <div>
          <h3 className="xp-panel-title">Performance by kind of trial</h3>
          <div className="xp-table-wrap" style={{ margin: 0 }}>
            <table className="xp-table" style={{ minWidth: 0 }}>
              <thead><tr><th>trials with</th><th>share</th><th>this agent</th><th>Slocum et al.</th></tr></thead>
              <tbody>{CATS.map((c, i) => <tr key={c}><th>{c}</th><td className="num">{st.value ? `${Math.round((100 * st.value.counts[i]) / 300)}%` : '…'}</td><td className="num">{st.value ? `${(100 * st.value.scores[i]).toFixed(1)}%` : '…'}</td><td className="num">{PAPER[i]}%</td></tr>)}</tbody>
            </table>
          </div>
          <p className="xp-panel-caption">300 random trials; performance is the papers' measure, 200 minus the two misses, out of 200.</p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 7. sandbox

type Task = 'orient' | 'memory' | 'diagonal' | 'attention';

export function SandboxFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [task, setTask] = useState<Task>('orient');
  const [reactive, setReactive] = useState(false);
  const [x, setX] = useState(-30);
  const [vx, setVx] = useState(-3);
  const [vy, setVy] = useState(1.2);
  const [seed, setSeed] = useState(1);
  // The diagonal task only allows sideways speeds in [-1, 1]: simulate and show the same clamped value
  const dvx = Math.max(-1, Math.min(1, vx));
  const agent = task === 'orient' ? AGENTS[reactive ? 'reactive' : 'dynamical'] : task === 'memory' ? AGENTS.vertical : task === 'diagonal' ? AGENTS.diagonal : AGENTS.attention;
  const falls = useMemo<Fall[]>(() => task === 'orient' ? [{ x, vx, vy: -vy, y: ORIENT_START_Y }]
    : task === 'memory' ? [{ x, vx: 0, vy: -2, y: MEMORY_START_Y }]
      : task === 'diagonal' ? [{ x, vx: dvx, vy: -2, y: MEMORY_START_Y }]
        : attFalls(randomAttentionTrials(1, 900 + seed)[0]), [task, x, vx, dvx, vy, seed]);
  const g = useLiveMinimal(agent, falls, { box, speed: 18 });
  const slider = (label: string, v: number, set: (v: number) => void, min: number, max: number, step: number) => (
    <label className="xp-slider-row"><span>{label}</span><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(Number(e.target.value))} /><b className="num">{v}</b></label>
  );
  return (
    <Figure wide caption={<>
      <span>Task: {(['orient', 'memory', 'diagonal', 'attention'] as Task[]).map((t) => <button key={t} className="btn small" aria-pressed={task === t} onClick={() => setTask(t)} style={{ marginRight: 4 }}>{{ orient: 'orientation', memory: 'memory (straight down)', diagonal: 'memory (diagonal)', attention: 'attention' }[t]}</button>)}</span>
      {task === 'orient' && <label className="chip"><input type="checkbox" checked={reactive} onChange={(e) => setReactive(e.target.checked)} /> the reactive agent</label>}
      {task !== 'attention' && slider('starting offset', x, setX, -70, 70, 1)}
      {(task === 'orient' || task === 'diagonal') && slider('sideways speed', task === 'diagonal' ? dvx : vx, setVx, task === 'diagonal' ? -1 : -6, task === 'diagonal' ? 1 : 6, 0.1)}
      {task === 'orient' && slider('falling speed', vy, setVy, 0.5, 5, 0.1)}
      {task === 'attention' && <span><button className="btn small" onClick={() => setSeed((s) => s + 1)}>Another random pair</button></span>}
    </>}>
      <div ref={box}><World g={g} height={250} /><Controls g={g} /></div>
    </Figure>
  );
}
