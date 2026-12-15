// Figures for "Perceiving affordances": the visually guided agent (Izquierdo, Beer & Setzler; after Slocum, Downey &
// Beer 2000) judging circles and gaps against its own body.

import { useMemo, useRef, useState } from 'react';
import { BodySize } from '../../../sim/agents/visual/body';
import { OBJECTHEIGHT, type GuidedController, type GuidedTask } from '../../../sim/agents/visual/guided';
import { guidedAgents, guidedView } from '../../../sim/agents/visual/guidedExplore';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha, type Theme } from '../../theme';
import { PAD, polyline } from '../ctrnn/draw';
import { Figure } from '../widgets';
import { useLiveGuided, type GuidedTrialSpec, type LiveGuided } from './useLiveGuided';

export type AgentKey = 'size' | 'aperture' | 'both';
const AGENTS = guidedAgents();
const AGENT_NAMES: Record<AgentKey, string> = { size: 'size specialist', aperture: 'gap specialist', both: 'both-tasks agent' };
const SIZES = Array.from({ length: 41 }, (_, k) => 20 + k * 0.5);

// ------------------------------------------------------------------ the world

interface WorldView { agentX: number; task: GuidedTask; pos: number; size: number; height: number; rays?: { ends: [number, number][]; inputs: number[] }; path?: [number, number][]; bodySize?: number }

/** Agent-centred view: the agent stays in the middle, the world moves. */
function drawWorld(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, v: WorldView) {
  const s = Math.min(w / 200, (h - 14) / 260);
  const X = (x: number) => w / 2 + (x - v.agentX) * s, Y = (y: number) => h - 10 - y * s;
  ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = theme.axis; ctx.beginPath(); ctx.moveTo(0, Y(0) + 0.5); ctx.lineTo(w, Y(0) + 0.5); ctx.stroke();
  if (v.path && v.path.length > 1) { ctx.strokeStyle = withAlpha(theme.text, 0.25); ctx.lineWidth = 1.2; polyline(ctx, v.path.map(([ax, oy]): [number, number] => [X(ax), Y(oy)])); ctx.stroke(); }
  if (v.rays) v.rays.ends.forEach(([ex, ey], i) => {
    const on = v.rays!.inputs[i] > 0;
    ctx.strokeStyle = on ? withAlpha(theme.accent, 0.85) : withAlpha(theme.muted, 0.35); ctx.lineWidth = on ? 1.5 : 1;
    ctx.beginPath(); ctx.moveTo(X(v.agentX), Y((v.bodySize ?? BodySize) / 2)); ctx.lineTo(X(v.agentX + ex), Y(ey)); ctx.stroke();
  });
  const r = ((v.bodySize ?? BodySize) / 2) * s;
  ctx.fillStyle = theme.text2; ctx.beginPath(); ctx.arc(X(v.agentX), Y(0), r, Math.PI, 0); ctx.fill();
  ctx.fillStyle = theme.text; ctx.strokeStyle = theme.text;
  if (v.task === 'size') { ctx.beginPath(); ctx.arc(X(v.pos), Y(v.height), (v.size / 2) * s, 0, Math.PI * 2); ctx.fill(); }
  else {
    ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      const inner = v.pos + side * (v.size / 2), outer = inner + side * OBJECTHEIGHT;
      ctx.beginPath(); ctx.moveTo(X(inner), Y(v.height)); ctx.lineTo(X(outer), Y(v.height)); ctx.stroke();
    }
  }
}

function World({ g, height = 250, bodySize }: { g: LiveGuided; height?: number; bodySize?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => drawWorld(ctx, theme, w, h, {
    agentX: g.agentX, task: g.trial.task, pos: g.trial.pos, size: g.trial.size, height: g.height, rays: g.rays, path: g.path, bodySize,
  }), [g.agentX, g.height, g.trial, g.path, theme, bodySize]);
  return <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label={`Agent and a falling ${g.trial.task === 'size' ? `circle of diameter ${g.trial.size}` : `wall with a gap of ${g.trial.size}`}`} /></div>;
}

/** Name the outcome of a finished trial and whether it was right for this body. */
function verdict(g: LiveGuided, body = BodySize): string {
  if (!g.done) return '';
  const { task, size } = g.trial, small = size < body;
  if (task === 'size') return g.approached ? (small ? 'caught: right' : 'caught, but it is bigger than the body') : (small ? 'avoided, but it would have fit' : 'avoided: right');
  return g.approached ? (small ? 'went for the gap: it does not fit, so it hits the wall' : 'passed through: right') : (small ? 'avoided the wall: right' : 'avoided, but it would have fit');
}

function Controls({ g, body, children }: { g: LiveGuided; body?: number; children?: React.ReactNode }) {
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => g.setPlaying(!g.playing)}>{g.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={() => g.restart()}>Restart</button>
      {children}
      {g.done && <span className="xp-readout"><b>{verdict(g, body)}</b></span>}
    </div>
  );
}

const randomGap = (): GuidedTrialSpec => {
  let size = 30;
  while (size === 30) size = 22 + 2 * Math.floor(Math.random() * 9);
  return { task: 'aperture', pos: (Math.random() < 0.5 ? -1 : 1) * (2 + 2 * Math.floor(Math.random() * 11)), size };
};

// ------------------------------------------------------------------ 0. hook

export function HookFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [tally, setTally] = useState({ right: 0, total: 0 });
  const first = useMemo<GuidedTrialSpec>(() => ({ task: 'aperture', pos: 14, size: 34 }), []);
  const g = useLiveGuided(AGENTS.aperture, first, {
    box, speed: 25, autoNext: randomGap,
    onEnd: (pass, tr) => setTally((t) => ({ right: t.right + (pass === tr.size > BodySize ? 1 : 0), total: t.total + 1 })),
  });
  return (
    <Figure caption={<>An evolved agent watches a wall fall toward it. If the gap is wider than its body (30 units), it moves to pass through; if not, it gets out of the way. This trial: a gap of <b>{g.trial.size}</b>. So far: {tally.right} of {tally.total} right.</>}>
      <div ref={box}><World g={g} /><Controls g={g} /></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. what the agent sees

export function EyeFigure() {
  const theme = useTheme();
  const [height, setHeight] = useState(200);
  const [x, setX] = useState(8);
  const draw = (size: number) => (ctx: CanvasRenderingContext2D, w: number, h: number) => drawWorld(ctx, theme, w, h, { agentX: 0, task: 'aperture', pos: x, size, height, rays: guidedView('aperture', x, height, size) });
  const a = useCanvas(210, draw(28), [height, x, theme]);
  const b = useCanvas(210, draw(32), [height, x, theme]);
  const bars = (size: number) => {
    const inp = guidedView('aperture', x, height, size).inputs;
    return <div className="xp-rays" style={{ gridTemplateColumns: `repeat(${inp.length}, 1fr)`, gap: 2 }} role="img" aria-label={`ray inputs for a gap of ${size}`}>{inp.map((v, i) => <span key={i} title={`ray ${i + 1}: ${v.toFixed(2)}`}><i style={{ height: `${v * 100}%`, background: theme.accent }} /></span>)}</div>;
  };
  const panel = (c: ReturnType<typeof useCanvas>, title: string, size: number) => (
    <div><h3 className="xp-panel-title">{title}</h3><div ref={c.boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={c.canvasRef} role="img" aria-label={title} /></div>{bars(size)}</div>
  );
  return (
    <Figure wide caption={<>
      <label className="xp-slider-row"><span>wall height</span><input type="range" min={40} max={240} step={2} value={height} onChange={(e) => setHeight(Number(e.target.value))} /><b className="num">{height}</b></label>
      <label className="xp-slider-row"><span>gap center</span><input type="range" min={-40} max={40} step={1} value={x} onChange={(e) => setX(Number(e.target.value))} /><b className="num">{x > 0 ? '+' : ''}{x}</b></label>
      <span>Fifteen rays, each reporting how near the nearest surface is along it (a bar per ray, longer when nearer). The two gaps differ by 4 units, 13% of the agent's width.</span>
    </>}>
      <div className="xp-fig-grid">{panel(a, 'A gap of 28 (too narrow)', 28)}{panel(b, 'A gap of 32 (wide enough)', 32)}</div>
    </Figure>
  );
}

// ------------------------------------------------------------------ curves

function CurvePlot({ curves, height = 220, body = BodySize, xLabel }: { curves: { values: number[] | undefined; color: string; label: string; dash?: boolean }[]; height?: number; body?: number; xLabel: string }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const x = linear(20, 40, PAD.l, w - PAD.r), y = linear(0, 1, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.5, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(20, 40, 6), theme.axis, theme.muted, xLabel);
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('approaches', 0, 0); ctx.restore();
    ctx.strokeStyle = theme.text2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x(body), PAD.t); ctx.lineTo(x(body), h - PAD.b); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = theme.text2; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(`body width ${body}`, x(body) + 4, PAD.t + 12);
    for (const c of curves) {
      if (!c.values) continue;
      ctx.strokeStyle = c.color; ctx.lineWidth = 2.5; ctx.setLineDash(c.dash ? [6, 4] : []);
      polyline(ctx, c.values.map((v, k): [number, number] => [x(SIZES[k]), y(v)])); ctx.stroke(); ctx.setLineDash([]);
    }
  }, [curves, theme, body]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Fraction of trials in which the agent approaches, against ${xLabel}`} /></div>;
}

function Legend({ items }: { items: { color: string; label: string; dash?: boolean }[] }) {
  return <span className="xp-legend">{items.map((i) => <span key={i.label}><i style={{ background: i.dash ? 'transparent' : i.color, borderTop: i.dash ? `2px dashed ${i.color}` : undefined }} />{i.label}</span>)}</span>;
}

// ------------------------------------------------------------------ 3. a line at its own width

export function BoundaryFigure() {
  const theme = useTheme();
  const circles = useJob('guided.curves', useMemo(() => ({ agent: 'size' as const, task: 'size' as const, sizes: SIZES }), []));
  const gaps = useJob('guided.curves', useMemo(() => ({ agent: 'aperture' as const, task: 'aperture' as const, sizes: SIZES }), []));
  return (
    <Figure wide caption="Each curve is the fraction of starting positions (ten, five on each side) from which the agent ends up approaching: catching the circle, or centred under the gap. The dashed line is the agent's own width.">
      <div className="xp-fig-grid">
        <div><h3 className="xp-panel-title">Circles (size specialist)</h3><CurvePlot curves={[{ values: circles.value, color: neuronColor(theme, 1), label: 'circles' }]} xLabel="circle diameter" />
          <p className="xp-panel-caption">Catches every circle up to 28 wide, avoids every one from 30 up.</p></div>
        <div><h3 className="xp-panel-title">Gaps (gap specialist)</h3><CurvePlot curves={[{ values: gaps.value, color: neuronColor(theme, 2), label: 'gaps' }]} xLabel="gap width" />
          <p className="xp-panel-caption">Avoids nearly every gap up to 29.5 wide (it tries a 27 from two starting positions) and passes through every one from 30.5 up.</p></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 4. watch it decide

function PathPlot({ paths, color, height = 230 }: { paths: [number, number][][] | undefined; color: string; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const x = linear(-60, 60, PAD.l, w - PAD.r), y = linear(0, 240, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [0, 80, 160, 240], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, [-60, -30, 0, 30, 60], theme.axis, theme.muted, 'agent position relative to the center');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('height of the wall', 0, 0); ctx.restore();
    ctx.strokeStyle = theme.axis; ctx.beginPath(); ctx.moveTo(x(0), PAD.t); ctx.lineTo(x(0), h - PAD.b); ctx.stroke();
    for (const p of paths ?? []) { ctx.strokeStyle = withAlpha(color, 0.75); ctx.lineWidth = 1.6; polyline(ctx, p.map(([ox, oy]): [number, number] => [x(ox), y(oy)])); ctx.stroke(); }
  }, [paths, theme, color]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Agent paths relative to the gap's center as the wall falls" /></div>;
}

export function DecideFigure() {
  const theme = useTheme();
  const [task, setTask] = useState<GuidedTask>('aperture');
  const agent: AgentKey = task === 'size' ? 'size' : 'aperture';
  const [lo, hi] = task === 'size' ? [28, 32] : [29, 31];
  const a = useJob('guided.paths', useMemo(() => ({ agent, task, size: lo }), [agent, task, lo]));
  const b = useJob('guided.paths', useMemo(() => ({ agent, task, size: hi }), [agent, task, hi]));
  const noun = task === 'size' ? 'circle' : 'gap';
  return (
    <Figure wide caption={<>
      <span>Show: {(['aperture', 'size'] as const).map((t) => <button key={t} className="btn small" aria-pressed={task === t} onClick={() => setTask(t)} style={{ marginRight: 4 }}>{t === 'size' ? 'circles' : 'gaps'}</button>)}</span>
      <span>Each line is one trial, from ten starting positions; time runs from top to bottom as the {task === 'size' ? 'circle' : 'wall'} falls. In the {task === 'size' ? 'circle' : 'gap'} the agent is at 0.</span>
    </>}>
      <div className="xp-fig-grid">
        <div><h3 className="xp-panel-title">A {noun} of {lo} ({task === 'size' ? 'catch it' : 'too narrow'})</h3><PathPlot paths={a.value} color={neuronColor(theme, 1)} /></div>
        <div><h3 className="xp-panel-title">A {noun} of {hi} ({task === 'size' ? 'avoid it' : 'wide enough'})</h3><PathPlot paths={b.value} color={neuronColor(theme, 2)} /></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. one circuit, opposite answers

export function BothFigure() {
  const theme = useTheme();
  const circles = useJob('guided.curves', useMemo(() => ({ agent: 'both' as const, task: 'size' as const, sizes: SIZES }), []));
  const gaps = useJob('guided.curves', useMemo(() => ({ agent: 'both' as const, task: 'aperture' as const, sizes: SIZES }), []));
  const table = useJob('guided.correct', useMemo(() => ({ agents: ['size', 'aperture', 'both'] as AgentKey[], tasks: ['size', 'aperture'] as GuidedTask[] }), []));
  const box = useRef<HTMLDivElement>(null);
  const [trial, setTrial] = useState<GuidedTrialSpec>({ task: 'size', pos: 10, size: 26 });
  const g = useLiveGuided(AGENTS.both, trial, { box, speed: 25 });
  const pct = (v: number | undefined) => (v === undefined ? '…' : `${Math.round(v * 100)}%`);
  // Memoized so the static curves are not redrawn on every frame of the live trial
  const curves = useMemo(() => [{ values: circles.value, color: neuronColor(theme, 1), label: 'circles' }, { values: gaps.value, color: neuronColor(theme, 2), label: 'gaps', dash: true }], [circles.value, gaps.value, theme]);
  return (
    <Figure wide caption="The agent evolved on both tasks: its answers over all sizes, and one live trial.">
      <div className="xp-fig-grid" ref={box}>
        <div>
          <h3 className="xp-panel-title">One agent, both tasks</h3>
          <CurvePlot curves={curves} xLabel="circle diameter or gap width" />
          <p className="xp-panel-caption"><Legend items={[{ color: neuronColor(theme, 1), label: 'circles: catch the small ones' }, { color: neuronColor(theme, 2), label: 'gaps: pass the wide ones', dash: true }]} /></p>
          <div className="xp-table-wrap" style={{ margin: '8px 0 0' }}>
            <table className="xp-table" style={{ minWidth: 0 }}>
              <thead><tr><th>right answers</th><th>circles</th><th>gaps</th></tr></thead>
              <tbody>{(['size', 'aperture', 'both'] as AgentKey[]).map((k, i) => <tr key={k}><th>{AGENT_NAMES[k]}</th><td className="num">{pct(table.value?.[i][0])}</td><td className="num">{pct(table.value?.[i][1])}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
        <div><h3 className="xp-panel-title">Watch it</h3><World g={g} height={260} /><Controls g={g} />
          <div className="xp-panel-caption">
            <span>Live trial for the both-tasks agent: {(['size', 'aperture'] as const).map((t) => <button key={t} className="btn small" aria-pressed={trial.task === t} onClick={() => setTrial({ ...trial, task: t })} style={{ marginRight: 4 }}>{t === 'size' ? 'a circle' : 'a gap'}</button>)}</span>
            <label className="xp-slider-row"><span>{trial.task === 'size' ? 'diameter' : 'gap width'}</span><input type="range" min={20} max={40} step={1} value={trial.size} onChange={(e) => setTrial({ ...trial, size: Number(e.target.value) })} /><b className="num">{trial.size}</b></label>
          </div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 6. seeing by moving

const HOLDS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6];

export function HoldFigure() {
  const theme = useTheme();
  const [hold, setHold] = useState(0.25);
  // Right answers at each hold level for the two specialists on their own task (one background job)
  const holds = useJob('guided.holds', useMemo(() => ({ holds: HOLDS }), []));
  const series = (k: number) => HOLDS.map((_, i) => holds.value?.[i][k]);
  const box = useRef<HTMLDivElement>(null);
  const [trial] = useState<GuidedTrialSpec>({ task: 'size', pos: 12, size: 24 });
  const g = useLiveGuided(AGENTS.size, trial, { box, speed: 25, hold });
  const { boxRef, canvasRef } = useCanvas(220, (ctx, w, h) => {
    const x = linear(0, 0.6, PAD.l, w - PAD.r), y = linear(0, 1, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.5, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, [0, 0.2, 0.4, 0.6], theme.axis, theme.muted, 'fraction of the fall spent held still');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('right answers', 0, 0); ctx.restore();
    ctx.strokeStyle = theme.text2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x(hold), PAD.t); ctx.lineTo(x(hold), h - PAD.b); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = theme.muted; ctx.beginPath(); ctx.moveTo(PAD.l, y(0.5)); ctx.lineTo(w - PAD.r, y(0.5)); ctx.stroke();
    ([[series(0), neuronColor(theme, 1)], [series(1), neuronColor(theme, 2)]] as [(number | undefined)[], string][]).forEach(([v, c]) => {
      const pts = v.map((p, k): [number, number] | null => (p === undefined ? null : [x(HOLDS[k]), y(p)])).filter((p): p is [number, number] => p !== null);
      if (pts.length > 1) { ctx.strokeStyle = c; ctx.lineWidth = 2.5; polyline(ctx, pts); ctx.stroke(); }
    });
  }, [holds.value, theme, hold]);
  return (
    <Figure wide caption={<>
      <label className="xp-slider-row"><span>held still for</span><input type="range" min={0} max={0.6} step={0.05} value={hold} onChange={(e) => setHold(Number(e.target.value))} /><b className="num">{Math.round(hold * 100)}% of the fall</b></label>
      <span>The agent sees the whole time, but cannot move until the object has fallen this far. 50% right is chance.</span>
    </>}>
      <div className="xp-fig-grid" ref={box}>
        <div><h3 className="xp-panel-title">Right answers when held</h3><div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Fraction of right answers against how long the agent is held still" /></div>
          <p className="xp-panel-caption"><Legend items={[{ color: neuronColor(theme, 1), label: 'size specialist, circles' }, { color: neuronColor(theme, 2), label: 'gap specialist, gaps' }]} /></p></div>
        <div><h3 className="xp-panel-title">The size specialist, held</h3><World g={g} height={240} /><Controls g={g} /></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 7. whose body?

const BODIES = [22, 26, 30, 34, 38, 42];

export function BodyFigure() {
  const theme = useTheme();
  const [body, setBody] = useState(38);
  const job = useJob('guided.bodies', useMemo(() => ({ bodies: BODIES, sizes: SIZES }), []));
  const boundaries = BODIES.map((_, k) => job.value?.[k]);
  const box = useRef<HTMLDivElement>(null);
  const trial = useMemo<GuidedTrialSpec>(() => ({ task: 'aperture', pos: 10, size: 34 }), []);
  const g = useLiveGuided(AGENTS.aperture, trial, { box, speed: 25, bodySize: body });
  const { boxRef, canvasRef } = useCanvas(220, (ctx, w, h) => {
    const x = linear(20, 44, PAD.l, w - PAD.r), y = linear(20, 44, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [20, 30, 40], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, [20, 25, 30, 35, 40], theme.axis, theme.muted, 'body width');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('narrowest gap it goes for', 0, 0); ctx.restore();
    // What it should do: go for gaps wider than its body
    ctx.strokeStyle = theme.text2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x(20), y(20)); ctx.lineTo(x(44), y(44)); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = theme.text2; ctx.beginPath(); ctx.moveTo(x(body), PAD.t); ctx.lineTo(x(body), h - PAD.b); ctx.stroke();
    const pts = boundaries.map((v, k): [number, number] | null => (v === undefined || Number.isNaN(v) ? null : [x(BODIES[k]), y(v)])).filter((p): p is [number, number] => p !== null);
    if (pts.length > 1) { ctx.strokeStyle = neuronColor(theme, 2); ctx.lineWidth = 2.5; polyline(ctx, pts); ctx.stroke(); }
  }, [job.value, theme, body]);
  return (
    <Figure wide caption={<>
      <label className="xp-slider-row"><span>body width</span><input type="range" min={22} max={42} step={1} value={body} onChange={(e) => setBody(Number(e.target.value))} /><b className="num">{body}</b></label>
      <span>The circuit stays the same; only the body changes (its rays start from a bigger or smaller body). The live trial is a gap of 34.</span>
    </>}>
      <div className="xp-fig-grid" ref={box}>
        <div><h3 className="xp-panel-title">Where it draws the line</h3><div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="The narrowest gap the agent goes for, against its body width" /></div>
          <p className="xp-panel-caption"><Legend items={[{ color: neuronColor(theme, 2), label: 'the gap specialist' }, { color: theme.text2, label: 'gaps it fits through', dash: true }]} /></p></div>
        <div><h3 className="xp-panel-title">A gap of 34, body {body}</h3><World g={g} height={240} bodySize={body} /><Controls g={g} body={body} /></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 9. sandbox

export function SandboxFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [agent, setAgent] = useState<AgentKey>('both');
  const [trial, setTrial] = useState<GuidedTrialSpec>({ task: 'aperture', pos: 12, size: 32 });
  const [hold, setHold] = useState(0);
  const [body, setBody] = useState(30);
  const ctl: GuidedController = AGENTS[agent];
  const g = useLiveGuided(ctl, trial, { box, speed: 22, hold, bodySize: body });
  const slider = (label: string, v: number, set: (v: number) => void, min: number, max: number, step: number, fmt: (v: number) => string) => (
    <label className="xp-slider-row"><span>{label}</span><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(Number(e.target.value))} /><b className="num">{fmt(v)}</b></label>
  );
  return (
    <Figure wide caption={<>
      <span>Agent: {(['size', 'aperture', 'both'] as AgentKey[]).map((k) => <button key={k} className="btn small" aria-pressed={agent === k} onClick={() => setAgent(k)} style={{ marginRight: 4 }}>{AGENT_NAMES[k]}</button>)}</span>
      <span>Object: {(['size', 'aperture'] as const).map((t) => <button key={t} className="btn small" aria-pressed={trial.task === t} onClick={() => setTrial({ ...trial, task: t })} style={{ marginRight: 4 }}>{t === 'size' ? 'circle' : 'gap'}</button>)}</span>
      {slider(trial.task === 'size' ? 'diameter' : 'gap width', trial.size, (v) => setTrial({ ...trial, size: v }), 16, 44, 1, String)}
      {slider('starting offset', trial.pos, (v) => setTrial({ ...trial, pos: v }), -40, 40, 1, (v) => `${v > 0 ? '+' : ''}${v}`)}
      {slider('held still for', hold, setHold, 0, 0.8, 0.05, (v) => `${Math.round(v * 100)}% of the fall`)}
      {slider('body width', body, setBody, 20, 44, 1, String)}
    </>}>
      <div ref={box}><World g={g} height={280} bodySize={body} /><Controls g={g} body={body} /></div>
    </Figure>
  );
}
