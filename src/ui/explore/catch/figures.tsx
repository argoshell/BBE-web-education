// Figures for "Active categorical perception" (Beer 1996, 2003): an evolved agent with seven rays that catches circles and
// avoids lines.

import { useMemo, useRef, useState } from 'react';
import { BodySize, MaxRayLength, type ObjectShape } from '../../../sim/agents/visual/body';
import { categorizer, fieldDisagreement, OUTCOME_OFFSETS, rayEnds, rayInputs, START_Y, type CommitRun, type VelocityField } from '../../../sim/agents/visual/explore';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, fillCell, linear, niceTicks } from '../../plot';
import { divergingColor, useTheme, withAlpha, type Theme } from '../../theme';
import { PAD, polyline } from '../ctrnn/draw';
import { Figure, Goal, Scrub } from '../widgets';
import { useLiveVisual, type LiveVisual, type VisualTrial } from './useLiveVisual';

/**
 * Paints the unchanging part of a plot once into an offscreen canvas and copies it on later draws, so a moving
 * marker does not repaint a whole heatmap every frame. `key` lists what the static part depends on.
 */
function useStaticLayer() {
  const cache = useRef<{ key: unknown[]; canvas: HTMLCanvasElement } | null>(null);
  return (ctx: CanvasRenderingContext2D, w: number, h: number, key: unknown[], paint: (c: CanvasRenderingContext2D) => void) => {
    const dpr = window.devicePixelRatio || 1, full = [w, h, dpr, ...key], old = cache.current;
    if (!old || old.key.length !== full.length || old.key.some((v, i) => v !== full[i])) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      const c = canvas.getContext('2d')!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(c);
      cache.current = { key: full, canvas };
    }
    ctx.drawImage(cache.current!.canvas, 0, 0, w, h);
  };
}

// ------------------------------------------------------------------ the arena

const VIEW = { xr: 110, yTop: 290 };
/** Pixels per world unit in an arena canvas of this size (shared by drawing and pointer handling). */
const arenaScale = (w: number, h: number) => Math.min(w / (2 * VIEW.xr), (h - 16) / VIEW.yTop);

function drawArena(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, agentX: number, object: { shape: ObjectShape; x: number; y: number; size: number } | null, path: [number, number][], opts: { relative?: boolean; rays?: boolean; faded?: boolean } = {}) {
  // Agent-centred view: the agent stays in the middle, the world moves
  const s = arenaScale(w, h);
  const cx = opts.relative === false ? 0 : agentX;
  const X = (x: number) => w / 2 + (x - cx) * s, Y = (y: number) => h - 10 - y * s;
  ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = theme.axis; ctx.beginPath(); ctx.moveTo(0, Y(0) + 0.5); ctx.lineTo(w, Y(0) + 0.5); ctx.stroke();
  // Agent's path (horizontal position against object height)
  if (path.length > 1) { ctx.strokeStyle = withAlpha(theme.text, 0.25); ctx.lineWidth = 1.2; polyline(ctx, path.map(([ax, oy]): [number, number] => [X(ax), Y(oy)])); ctx.stroke(); }
  // Rays
  if (opts.rays !== false && object) {
    const ends = rayEnds(object.shape, object.x - agentX, object.y, object.size);
    const inp = rayInputs(object.shape, object.x - agentX, object.y, object.size);
    ends.forEach(([ex, ey], i) => {
      ctx.strokeStyle = inp[i] > 0 ? withAlpha(theme.accent, 0.85) : withAlpha(theme.muted, 0.4); ctx.lineWidth = inp[i] > 0 ? 1.6 : 1;
      ctx.beginPath(); ctx.moveTo(X(agentX), Y(BodySize / 2)); ctx.lineTo(X(agentX + ex), Y(ey)); ctx.stroke();
    });
  }
  // Agent body
  ctx.fillStyle = theme.text2; ctx.beginPath(); ctx.arc(X(agentX), Y(0), (BodySize / 2) * s, Math.PI, 0); ctx.fill();
  // Object
  if (object) {
    ctx.fillStyle = ctx.strokeStyle = opts.faded ? withAlpha(theme.text, 0.22) : theme.text; ctx.lineWidth = 3;
    if (object.shape === 'circle') { ctx.beginPath(); ctx.arc(X(object.x), Y(object.y), (object.size / 2) * s, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(X(object.x - object.size / 2), Y(object.y)); ctx.lineTo(X(object.x + object.size / 2), Y(object.y)); ctx.stroke(); }
  }
  return { X, Y, s };
}

function VisualControls({ v, children }: { v: LiveVisual; children?: React.ReactNode }) {
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => v.setPlaying(!v.playing)}>{v.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={() => v.restart()}>Restart</button>
      {children}
      {v.done && <span className="xp-readout"><b>{v.caught ? 'caught' : 'avoided'}</b> ({v.trial.shape === 'circle' ? 'should catch' : 'should avoid'})</span>}
    </div>
  );
}

function Arena({ v, height = 260, rays = true }: { v: LiveVisual; height?: number; rays?: boolean }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => { drawArena(ctx, theme, w, h, v.agentX, v.object, v.path, { rays: rays && !v.hidden, faded: v.hidden }); }, [v.agentX, v.object, v.path, v.hidden, theme, rays]);
  return <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label={`Agent and falling ${v.object.shape}`} /></div>;
}

const randomTrial = (): VisualTrial => ({ shape: Math.random() < 0.5 ? 'circle' : 'line', offset: Math.round((Math.random() * 80 - 40) / 2) * 2 });

// ------------------------------------------------------------------ 0. hook

export function HookFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [tally, setTally] = useState({ right: 0, total: 0 });
  const first = useMemo<VisualTrial>(() => ({ shape: 'circle', offset: 30 }), []);
  const v = useLiveVisual(categorizer, first, { box, speed: 25, autoNext: randomTrial, onEnd: (caught, tr) => setTally((t) => ({ right: t.right + (caught === (tr.shape === 'circle') ? 1 : 0), total: t.total + 1 })) });
  return (
    <Figure caption={`An evolved agent with seven “eye” rays catches falling circles and avoids falling lines, one random trial after another. So far: ${tally.right} of ${tally.total} right.`}>
      <div ref={box}><Arena v={v} /><VisualControls v={v} /></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. what the agent sees

export function SeeFigure() {
  const theme = useTheme();
  const [pos, setPos] = useState<[number, number]>([12, 200]);
  const draw = (shape: ObjectShape) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    drawArena(ctx, theme, w, h, 0, { shape, x: pos[0], y: pos[1], size: 30 }, [], {});
  };
  const a = useCanvas(230, draw('circle'), [pos, theme]);
  const b = useCanvas(230, draw('line'), [pos, theme]);
  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), w = r.width, sc = arenaScale(r.width, r.height);
    const x = (e.clientX - r.left - w / 2) / sc, y = (r.height - 10 - (e.clientY - r.top)) / sc;
    setPos([Math.max(-100, Math.min(100, Math.round(x))), Math.max(20, Math.min(280, Math.round(y)))]);
  };
  const bars = (shape: ObjectShape) => {
    const inp = rayInputs(shape, pos[0], pos[1]);
    return (
      <div className="xp-rays" role="img" aria-label={`${shape} ray inputs`}>
        {inp.map((v, i) => <span key={i} title={`ray ${i + 1}: ${v.toFixed(2)}`}><i style={{ height: `${(v / 10) * 100}%`, background: theme.accent }} /></span>)}
      </div>
    );
  };
  const canvas = (c: ReturnType<typeof useCanvas>, label: string) => (
    <div ref={c.boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}>
      <canvas ref={c.canvasRef} style={{ cursor: 'crosshair', touchAction: 'none' }} role="img" aria-label={label}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }} onPointerMove={(e) => { if (e.buttons) pick(e); }} />
    </div>
  );
  return (
    <Figure wide caption={<>Drag in either panel to move the object (both panels move together). Highlighted rays touch the object; each bar is one ray’s input, longer when the object is closer along that ray (rays reach {MaxRayLength} units). Object at x = {pos[0]}, height {pos[1]}.</>}>
      <div className="xp-fig-grid">
        <div><h3 className="xp-panel-title">A circle</h3>{canvas(a, 'Circle and rays')}{bars('circle')}</div>
        <div><h3 className="xp-panel-title">A line</h3>{canvas(b, 'Line and rays')}{bars('line')}</div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. watch it decide

export function DecideFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [trial, setTrial] = useState<VisualTrial>({ shape: 'circle', offset: 30 });
  const v = useLiveVisual(categorizer, trial, { box, speed: 15 });
  const job = useJob('visual.field', useMemo(() => ({ circuit: categorizer, shape: trial.shape }), [trial.shape]));
  const paths = job.value?.paths;
  const { boxRef, canvasRef } = useCanvas(260, (ctx, w, h) => {
    const x = linear(-70, 70, PAD.l, w - PAD.r), y = linear(0, START_Y, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, niceTicks(0, START_Y, 5), theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(-70, 70, 6), theme.axis, theme.muted, 'object position relative to the agent');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('object height', 0, 0); ctx.restore();
    ctx.fillStyle = withAlpha(theme.series[2], 0.12); ctx.fillRect(x(-BodySize / 2), PAD.t, x(BodySize / 2) - x(-BodySize / 2), h - PAD.t - PAD.b);
    for (const p of paths ?? []) { ctx.strokeStyle = withAlpha(theme.text, 0.55); ctx.lineWidth = 1.5; polyline(ctx, p.map(([ox, oy]): [number, number] => [x(ox), y(oy)])); ctx.stroke(); }
    // The live trial
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 2.5;
    polyline(ctx, v.path.map(([ax, oy]): [number, number] => [x(v.object.x - ax), y(oy)])); ctx.stroke();
  }, [paths, v.path, v.path.length, v.object.x, theme]);
  return (
    <Figure wide caption={<>
      Object: <button className="btn small" aria-pressed={trial.shape === 'circle'} onClick={() => setTrial({ ...trial, shape: 'circle' })}>circle</button>{' '}
      <button className="btn small" aria-pressed={trial.shape === 'line'} onClick={() => setTrial({ ...trial, shape: 'line' })}>line</button>
      {' '}starting at x = <input type="range" min={-50} max={50} step={2} value={trial.offset} onChange={(e) => setTrial({ ...trial, offset: Number(e.target.value) })} style={{ width: 140, verticalAlign: 'middle', accentColor: theme.accent }} aria-label="start offset" /> <b className="num">{trial.offset}</b>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div><h3 className="xp-panel-title">The trial</h3><Arena v={v} /><VisualControls v={v} /></div>
        <div>
          <h3 className="xp-panel-title">Paths, seen from the agent</h3>
          <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Object paths relative to the agent" /></div>
          <div className="xp-panel-caption"><span>Where the object is relative to the agent as it falls, for six starting positions (gray) and the live trial (blue). The shaded band is the agent’s body: ending inside it is a catch.</span></div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 4. freeze the object

type Lin = ReturnType<typeof linear>;

/** The steady-state velocity field as colored cells. */
function paintField(ctx: CanvasRenderingContext2D, theme: Theme, field: VelocityField, x: Lin, y: Lin) {
  // Cells meet halfway between neighboring grid points, so no seams show between them
  const nx = field.xs.length, ny = field.ys.length, dx = (field.xs[1] - field.xs[0]) / 2, dy = (field.ys[1] - field.ys[0]) / 2;
  const ex = (i: number) => Math.round(x(field.xs[0] + (2 * i - 1) * dx)), ey = (j: number) => Math.round(y(field.ys[0] + (2 * j - 1) * dy));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    const xa = ex(i), xb = ex(i + 1), ya = ey(j + 1), yb = ey(j);
    if (!field.visible[k]) continue;
    const v0 = field.vx[k], toward = Math.sign(v0) === Math.sign(field.xs[i]);
    // Toward the object (centering) on the blue side of the diverging scale, away on the red side
    ctx.fillStyle = field.multi[k] ? withAlpha(theme.series[2], 0.7) : divergingColor(theme, (toward ? -1 : 1) * Math.min(1, Math.abs(v0) / 4));
    ctx.fillRect(xa, ya, xb - xa, yb - ya);
  }
}

function fieldAxes(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, x: Lin, y: Lin) {
  ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
  drawYTicks(ctx, y, PAD.l - 4, niceTicks(0, START_Y, 5), theme.grid, theme.muted, PAD.l, w - PAD.r);
  drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(-70, 70, 6), theme.axis, theme.muted, 'object position relative to the agent');
}

export function FreezeFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [shape, setShape] = useState<ObjectShape>('circle');
  const trial = useMemo<VisualTrial>(() => ({ shape, offset: 25, frozenY: 100 }), [shape]);
  const v = useLiveVisual(categorizer, trial, { box, speed: 12 });
  const job = useJob('visual.field', useMemo(() => ({ circuit: categorizer, shape }), [shape]));
  const field = job.value?.field;
  const { boxRef, canvasRef } = useCanvas(260, (ctx, w, h) => { drawArena(ctx, theme, w, h, v.agentX, v.object, v.path.slice(-1), {}); }, [v.agentX, v.object, theme]);
  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), sc = arenaScale(r.width, r.height);
    const x = v.agentX + (e.clientX - r.left - r.width / 2) / sc, y = (r.height - 10 - (e.clientY - r.top)) / sc;
    v.moveObject(x, Math.max(25, Math.min(270, y)));
  };
  const fieldLayer = useStaticLayer();
  const { boxRef: fieldBox, canvasRef: fieldCanvas } = useCanvas(260, (canvasCtx, w, h) => {
    const x = linear(-70, 70, PAD.l, w - PAD.r), y = linear(0, START_Y, h - PAD.b, PAD.t);
    fieldLayer(canvasCtx, w, h, [field, theme], (ctx) => {
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, niceTicks(0, START_Y, 5), theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(-70, 70, 6), theme.axis, theme.muted, 'object position relative to the agent');
    if (field) paintField(ctx, theme, field, x, y);
    else { ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.fillText('computing…', PAD.l + 8, PAD.t + 16); }
    });
    // The frozen object's current position relative to the agent
    const ctx = canvasCtx, ox = v.object.x - v.agentX, oy = v.object.y;
    ctx.strokeStyle = theme.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x(ox), y(oy), 6, 0, Math.PI * 2); ctx.stroke();
  }, [field, v.object.x, v.object.y, v.agentX, theme]);
  return (
    <Figure wide caption={<>
      Object: <button className="btn small" aria-pressed={shape === 'circle'} onClick={() => setShape('circle')}>circle</button>{' '}
      <button className="btn small" aria-pressed={shape === 'line'} onClick={() => setShape('line')}>line</button>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The object held still</h3>
          <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}>
            <canvas ref={canvasRef} style={{ cursor: 'crosshair', touchAction: 'none' }} role="img" aria-label="Agent with a held object"
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }} onPointerMove={(e) => { if (e.buttons) pick(e); }} />
          </div>
          <div className="xp-panel-caption"><span>Click or drag to put the object somewhere and hold it there.</span></div>
          <VisualControls v={v} />
        </div>
        <div>
          <h3 className="xp-panel-title">Steady-state velocity field</h3>
          <div ref={fieldBox} className="canvas-box"><canvas ref={fieldCanvas} role="img" aria-label="Steady-state horizontal velocity for each object position" /></div>
          <div className="xp-panel-caption"><span>For each position of a held object: blue, the agent would end up moving toward it; red, away (darker = faster); green, more than one possible outcome; blank, out of sight. The ring is the held object now.</span></div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. one field, two outcomes

function FieldPanel({ shape }: { shape: ObjectShape }) {
  const theme = useTheme();
  const job = useJob('visual.field', useMemo(() => ({ circuit: categorizer, shape }), [shape]));
  const d = job.value;
  const { boxRef, canvasRef } = useCanvas(300, (ctx, w, h) => {
    const x = linear(-70, 70, PAD.l, w - PAD.r), y = linear(0, START_Y, h - PAD.b, PAD.t);
    fieldAxes(ctx, theme, w, h, x, y);
    if (!d) { ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('computing…', PAD.l + 8, PAD.t + 16); return; }
    paintField(ctx, theme, d.field, x, y);
    ctx.save();
    ctx.beginPath(); ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const p of d.paths) {
      const pts = p.map(([ox, oy]): [number, number] => [x(ox), y(oy)]);
      ctx.strokeStyle = theme.surface; ctx.lineWidth = 5.5; polyline(ctx, pts); ctx.stroke();
      // Each stretch in the color of what the agent is doing there: closing in on the object, or moving away from it
      let from = 0;
      // 1 closing in, -1 moving away, 0 standing still (before the object comes into view)
      const closing = (k: number) => { const d = Math.abs(p[k - 1][0]) - Math.abs(p[k][0]); return Math.abs(d) < 1e-3 ? 0 : Math.sign(d); };
      for (let k = 2; k <= p.length; k++) {
        if (k < p.length && closing(k) === closing(k - 1)) continue;
        const what = closing(k - 1);
        ctx.strokeStyle = what ? divergingColor(theme, -what) : theme.text2; ctx.lineWidth = 2.5;
        polyline(ctx, pts.slice(from, k)); ctx.stroke();
        from = k - 1;
      }
    }
    ctx.restore();
  }, [d, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Steady-state velocity field for a ${shape}, with the paths of six trials drawn over it`} /></div>;
}

export function FieldsFigure() {
  const circle = useJob('visual.field', useMemo(() => ({ circuit: categorizer, shape: 'circle' as ObjectShape }), [])).value;
  const line = useJob('visual.field', useMemo(() => ({ circuit: categorizer, shape: 'line' as ObjectShape }), [])).value;
  const differ = useMemo(() => (circle && line ? fieldDisagreement(circle.field, line.field) : NaN), [circle, line]);
  return (
    <Figure wide caption={<div className="xf-cap">
      <span>
        The ground of each panel is the steady-state velocity field from the last figure: blue where the agent would end up moving toward a held
        object, red where it would move away, green where either could happen. The curves are six real trials, each showing where the object is relative to the agent as it
        falls, colored the same way by what the agent is doing at that moment: blue while it closes in, red while it moves away, gray while it stands still.
      </span>
      {!Number.isNaN(differ) && <span className="xp-readout">Where both shapes are in view, the two fields point opposite ways at <b>{(100 * differ).toFixed(1)}%</b> of positions.</span>}
    </div>}>
      <div className="xp-fig-grid">
        <div><h3 className="xp-panel-title">Circles</h3><FieldPanel shape="circle" /></div>
        <div><h3 className="xp-panel-title">Lines</h3><FieldPanel shape="line" /></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 6. a switch that needs a push

const CAUGHT = (theme: Theme) => withAlpha(theme.series[2], 0.75), AVOIDED = (theme: Theme) => withAlpha(theme.series[4], 0.6);

/** Over one trial: how fast the agent is closing in, what it is heading for, and which way it would drift with the object gone. */
function CommitChart({ run, time, hiddenAt }: { run: CommitRun | undefined; time: number; hiddenAt: number | null }) {
  const theme = useTheme();
  const layer = useStaticLayer();
  const { boxRef, canvasRef } = useCanvas(260, (canvasCtx, w, h) => {
    const T = 88, x = linear(0, T, PAD.l, w - PAD.r), top = PAD.t + 14, bot = h - PAD.b - 18, y = linear(-5, 5, bot, top);
    layer(canvasCtx, w, h, [run, theme], (ctx) => {
      ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, top, w - PAD.l - PAD.r, bot - top);
      drawYTicks(ctx, y, PAD.l - 4, [-4, -2, 0, 2, 4], theme.grid, theme.muted, PAD.l, w - PAD.r);
      drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, [0, 20, 40, 60, 80], theme.axis, theme.muted, 'time');
      ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.translate(11, (top + bot) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('speed toward the object', 0, 0); ctx.restore();
      if (!run) { ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('computing…', PAD.l + 8, top + 16); return; }
      const s = run.samples, half = (s[1].t - s[0].t) / 2, side = (q: { x: number }) => (q.x >= 0 ? 1 : -1);
      for (const q of s) {
        if (q.seen) { ctx.fillStyle = withAlpha(theme.accent, 0.4); fillCell(ctx, x(q.t - half), PAD.t, x(q.t + half), PAD.t + 9); }
        ctx.fillStyle = q.drift * side(q) > 0 ? CAUGHT(theme) : AVOIDED(theme);
        fillCell(ctx, x(q.t - half), bot + 6, x(q.t + half), bot + 16);
      }
      ctx.lineJoin = 'round';
      ctx.strokeStyle = theme.text2; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
      polyline(ctx, s.map((q): [number, number] => [x(q.t), y(q.heading * side(q))])); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = theme.accent; ctx.lineWidth = 2.5;
      polyline(ctx, s.map((q): [number, number] => [x(q.t), y(q.v * side(q))])); ctx.stroke();
    });
    const ctx = canvasCtx, mark = (t: number, dash: number[]) => { ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x(t), PAD.t); ctx.lineTo(x(t), bot + 16); ctx.stroke(); ctx.setLineDash([]); };
    if (hiddenAt !== null) mark(Math.min(T, hiddenAt), []);
    else mark(Math.min(T, time), [3, 3]);
  }, [run, time, hiddenAt, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Over the trial: the agent’s speed toward the object, the speed it is heading for, when the object is in view, and which way the agent would drift if the object vanished" /></div>;
}

/** One trial with the switch made visible. With `hide`, the reader can take the object away and see the drift the agent is left with. */
export function CommitFigure({ hide = false }: { hide?: boolean }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [trial, setTrial] = useState<VisualTrial>({ shape: 'circle', offset: 26 });
  const [hid, setHid] = useState<{ t: number; y: number; right: boolean; back: boolean } | null>(null);
  const [drifts, setDrifts] = useState({ left: false, right: false });
  const v = useLiveVisual(categorizer, trial, { box, speed: 10 });
  const run = useJob('visual.commit', useMemo(() => ({ circuit: categorizer, shape: trial.shape, offset: trial.offset }), [trial])).value;
  const change = (tr: VisualTrial) => { setTrial(tr); setHid(null); };
  const hideNow = () => {
    const r = v.hide(), right = r.drift > 0;
    setHid({ t: r.t, y: r.y, right, back: Math.sign(r.drift) === Math.sign(r.x) });
    setDrifts((d) => (right ? { ...d, right: true } : { ...d, left: true }));
  };
  const name = trial.shape;
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span>
          Object: <button className="btn small" aria-pressed={name === 'circle'} onClick={() => change({ ...trial, shape: 'circle' })}>circle</button>{' '}
          <button className="btn small" aria-pressed={name === 'line'} onClick={() => change({ ...trial, shape: 'line' })}>line</button>
          {' '}starting at x = <input type="range" min={-50} max={50} step={2} value={trial.offset} onChange={(e) => change({ ...trial, offset: Number(e.target.value) })} style={{ width: 140, verticalAlign: 'middle', accentColor: theme.accent }} aria-label="start offset" /> <b className="num">{trial.offset}</b>
        </span>
        {run && <span className="xp-readout" aria-live="polite">
          {run.backAtFirstExit === null ? <>This {name} never passes out of view.</> : <>When this {name} first passes out of view, the agent is set to drift <b>{run.backAtFirstExit ? 'back toward it' : 'away from it'}</b>.</>}
          {' '}It is <b>{run.caught ? 'caught' : 'avoided'}</b>.
        </span>}
      </div>}>
        <div ref={box} className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">The trial</h3>
            <Arena v={v} />
            <VisualControls v={v}>{hide && <button className="btn small" disabled={v.hidden || v.done} onClick={hideNow}>Hide the object now</button>}</VisualControls>
            {hide && <div className="xp-panel-caption"><span className="xp-readout" aria-live="polite">
              {v.hidden && hid ? <>Hidden at height {hid.y.toFixed(0)}: the agent drifts <b>{hid.right ? 'right' : 'left'}</b>, {hid.back ? 'back toward' : 'away from'} where the {name} is.</> : <>Hiding takes the {name} out of every ray for the rest of the trial; it goes on falling, drawn faintly.</>}
            </span></div>}
          </div>
          <div>
            <h3 className="xp-panel-title">Closing in, and committed or not</h3>
            <CommitChart run={run} time={v.time} hiddenAt={v.hidden && hid ? hid.t : null} />
            <div className="xp-panel-caption"><span>
              Solid: how fast the agent is closing in on the {name} (below zero, moving away; the sudden drop is the agent passing under it). Dashed: the speed it would settle to if the {name} stayed
              where it is. The bar along the top marks when the {name} is in view. The bar along the bottom answers: if the {name} vanished at this moment,
              would the agent drift back toward it (green) or away (pink)?{hide ? ' The plot is of the trial with nothing hidden.' : ''}
            </span></div>
          </div>
        </div>
      </Figure>
      {hide && <Goal done={drifts.left && drifts.right} hint="Hide the circle early, before the agent has passed under it. Then run it again and hide it just after the agent has turned back.">
        By choosing when to hide a circle, send the agent drifting off to the right on one run and to the left on another.
      </Goal>}
    </>
  );
}

// ------------------------------------------------------------------ 7. change the push

export function TweakFigure() {
  const theme = useTheme();
  const [gain, setGain] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [met, setMet] = useState({ line: false, none: false });
  const args = useMemo(() => ({ circuit: categorizer, tweak: { gain, tauScale: 1 / speed } }), [gain, speed]);
  const job = useJob('visual.outcomes', args, {
    onResult: (r) => {
      const line = r.line.some(Boolean), none = !r.circle.some(Boolean);
      if (line || none) setMet((m) => ({ line: m.line || line, none: m.none || none }));
    },
  });
  const d = job.value, count = (b: boolean[]) => b.filter(Boolean).length;
  const strip = (label: string, b: boolean[] | undefined) => (
    <div>
      <h3 className="xp-panel-title">{label}</h3>
      <div className="xp-strip" role="img" aria-label={b ? `${label}: ${count(b)} of ${b.length} caught` : `${label}: computing`}>
        {OUTCOME_OFFSETS.map((off, i) => <span key={off} title={`start ${off}: ${b ? (b[i] ? 'caught' : 'avoided') : '…'}`} style={{ background: b ? (b[i] ? CAUGHT(theme) : AVOIDED(theme)) : theme.surface2 }} />)}
      </div>
      <div className="xp-panel-caption"><span className="xp-readout" aria-live="polite">{b ? <><b>{count(b)}</b> of {b.length} caught</> : 'computing…'}</span></div>
    </div>
  );
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          Every ray reads <Scrub value={gain} min={0.8} max={1.5} step={0.02} digits={2} label="how strongly the rays respond" onChange={setGain} /> times
          as strongly as in the evolved agent, and the interneurons respond{' '}
          <Scrub value={speed} min={0.5} max={2} step={0.05} digits={2} label="how fast the interneurons respond" onChange={setSpeed} /> times as fast.{' '}
          <button className="btn small" onClick={() => { setGain(1); setSpeed(1); }}>Reset</button>
        </span>
        <span>Each cell is one trial, by where the object starts: from 50 to one side of the agent, through directly overhead, to 50 to the other side. Green: caught; pink: avoided.</span>
      </div>}>
        <div className="xp-strips">{strip('Circles', d?.circle)}{strip('Lines', d?.line)}</div>
      </Figure>
      <Goal done={met.line} hint="A line’s push is only just too weak. Make the rays respond a little more strongly.">Get the agent to catch a line.</Goal>
      <Goal done={met.none} hint="Weaken the rays by about a tenth.">Get it to miss every circle.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ 5. made and unmade

export function SwitchFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [start, setStart] = useState<ObjectShape>('circle');
  const job = useJob('visual.switch', useMemo(() => ({ circuit: categorizer, start }), [start]));
  const g = job.value;
  const trial = useMemo<VisualTrial>(() => ({ shape: start, offset: 20 }), [start]);
  const v = useLiveVisual(categorizer, trial, { box, speed: 12 });
  const gridLayer = useStaticLayer();
  const { boxRef, canvasRef } = useCanvas(260, (ctx, w, h) => {
    if (!g) { ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.fillText('computing…', PAD.l + 8, PAD.t + 16); return; }
    const tmax = g.times[g.times.length - 1], x = linear(0, tmax, PAD.l, w - PAD.r), y = linear(-42, 42, h - PAD.b, PAD.t);
    gridLayer(ctx, w, h, [g, theme], (ctx) => {
    drawYTicks(ctx, y, PAD.l - 4, [-40, -20, 0, 20, 40], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(0, tmax, 6), theme.axis, theme.muted, 'time of the switch (the object lands at about 87)');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('starting position', 0, 0); ctx.restore();
    const cw = (x(tmax) - x(0)) / (g.times.length - 1), chh = (y(-40) - y(40)) / (g.offsets.length - 1);
    g.offsets.forEach((off, i) => g.times.forEach((t, j) => {
      ctx.fillStyle = g.caught[i][j] ? withAlpha(theme.series[2], 0.75) : withAlpha(theme.series[4], 0.6);
      fillCell(ctx, x(t) - cw / 2, y(off) - chh / 2, x(t) + cw / 2, y(off) + chh / 2);
    }));
    });
    ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x(Math.min(tmax, v.time)), PAD.t); ctx.lineTo(x(Math.min(tmax, v.time)), h - PAD.b); ctx.stroke(); ctx.setLineDash([]);
  }, [g, v.time, theme]);
  return (
    <Figure wide caption={<>
      Start as: <button className="btn small" aria-pressed={start === 'circle'} onClick={() => setStart('circle')}>circle</button>{' '}
      <button className="btn small" aria-pressed={start === 'line'} onClick={() => setStart('line')}>line</button>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Switch it yourself</h3>
          <Arena v={v} height={240} />
          <VisualControls v={v}><button className="btn small" onClick={v.switchShape}>Switch shape now</button></VisualControls>
        </div>
        <div>
          <h3 className="xp-panel-title">When does a switch still matter?</h3>
          <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Outcome against switch time and starting position" /></div>
          <div className="xp-panel-caption"><span>Each cell: the object starts as a {start} at that position and turns into a {start === 'circle' ? 'line' : 'circle'} at that time. Green: caught; pink: avoided. The dashed line follows the live trial’s time.</span></div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 6. categories

export function SizeFigure() {
  const theme = useTheme();
  const job = useJob('visual.catchCurve', useMemo(() => ({ circuit: categorizer }), []));
  const d = job.value;
  const { boxRef, canvasRef } = useCanvas(230, (ctx, w, h) => {
    const x = linear(10, 50, PAD.l, w - PAD.r), y = linear(0, 1, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.5, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, [10, 20, 30, 40, 50], theme.axis, theme.muted, 'object width (the agent was evolved on width 30)');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('fraction caught', 0, 0); ctx.restore();
    if (!d) { ctx.fillStyle = theme.muted; ctx.textAlign = 'left'; ctx.fillText('computing…', PAD.l + 8, PAD.t + 16); return; }
    for (const [ys, col] of [[d.circle, theme.series[2]], [d.line, theme.series[4]]] as const) { ctx.strokeStyle = col; ctx.lineWidth = 2.5; polyline(ctx, d.sizes.map((s0, k): [number, number] => [x(s0), y(ys[k])])); ctx.stroke(); }
  }, [d, theme]);
  return (
    <Figure caption={<>How often the agent catches circles (green) and lines (pink) of different widths, over 41 starting positions.</>}>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Fraction caught against object width" /></div>
    </Figure>
  );
}
