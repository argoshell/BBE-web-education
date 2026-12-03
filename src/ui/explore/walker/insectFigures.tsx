// Figures for the opening of "Learning to walk": a six-legged insect (Beer & Gallagher 1992; Beer 1995) walking over
// hills and growing, its legs' coordination, and the zoom from six legs to one.

import { useEffect, useMemo, useRef } from 'react';
import { NUM_LEGS, type InsectController } from '../../../sim/agents/hexapod/body';
import { evaluateInsect } from '../../../sim/agents/hexapod/insect';
import insectJson from '../../../sim/agents/hexapod/insectWalker.json';
import { useCanvas } from '../../hooks/useCanvas';
import { neuronColor, useTheme, withAlpha, type Theme } from '../../theme';
import { Figure } from '../widgets';
import { hillHeight } from '../../../sim/agents/hexapod/terrain';
import { useLiveInsect, type LiveInsect } from './useLiveInsect';

/** The evolved insect shown on the page (scripts/dev/insect-evolve.ts). */
const INSECT = (insectJson as unknown as { controller: InsectController }).controller;

const LEG_NAMES = ['L1', 'L2', 'L3', 'R1', 'R2', 'R3'];

/** Convex hull (for the support polygon). */
function hull(pts: [number, number][]): [number, number][] {
  if (pts.length < 3) return pts;
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], up: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

/**
 * Top view of the insect (head to the right), drawn in world units around its center of mass. Feet that are down
 * are filled squares; the dashed outline is the polygon of supporting feet. `highlight` picks out one leg.
 */
function drawInsect(ctx: CanvasRenderingContext2D, w: number, ins: LiveInsect, theme: Theme, opts: { scale: number; cy: number; highlight?: number; showSupport?: boolean }) {
  const { scale: s, cy } = opts;
  const X = (x: number) => w / 2 + (x - ins.cx) * s, Y = (y: number) => cy + y * s;
  const g = ins.body.segmentX[0] / 18;
  // Ground marks, so the motion shows
  ctx.fillStyle = withAlpha(theme.muted, 0.35);
  const span = w / s / 2 + 10;
  for (let gx = Math.floor((ins.cx - span) / 12) * 12; gx <= ins.cx + span; gx += 12)
    for (let gy = -36; gy <= 36; gy += 12) ctx.fillRect(X(gx + ((gy / 12) % 2 ? 6 : 0)) - 1, Y(gy) - 1, 2, 2);
  // Support polygon
  const feet = ins.legs.filter((l) => l.down).map((l): [number, number] => [l.fx, l.fy]);
  if (opts.showSupport !== false && feet.length >= 2) {
    const hp = hull(feet);
    ctx.beginPath(); hp.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.closePath();
    ctx.fillStyle = ins.stable ? withAlpha(theme.accent, 0.12) : 'transparent'; ctx.fill();
    ctx.setLineDash([5, 4]); ctx.strokeStyle = ins.stable ? theme.accent : theme.muted; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
  }
  // Legs
  ins.legs.forEach((l, i) => {
    const hl = opts.highlight === i, dim = opts.highlight !== undefined && !hl;
    ctx.strokeStyle = hl ? theme.accent : withAlpha(theme.text, dim ? 0.35 : 0.9); ctx.lineWidth = Math.max(2, (hl ? 0.55 : 0.4) * s * g); ctx.lineCap = 'round';
    // A knee bend outward makes it read as an insect leg
    const kx = (l.jx + l.fx) / 2, ky = (l.jy + l.fy) / 2 + Math.sign(l.jy) * 2.5 * g;
    ctx.beginPath(); ctx.moveTo(X(l.jx), Y(l.jy)); ctx.lineTo(X(kx), Y(ky)); ctx.lineTo(X(l.fx), Y(l.fy)); ctx.stroke();
    const r = Math.max(3.5, 0.9 * s * g);
    if (l.down) { ctx.fillStyle = hl ? theme.accent : theme.text; ctx.fillRect(X(l.fx) - r, Y(l.fy) - r, 2 * r, 2 * r); }
    else { ctx.beginPath(); ctx.arc(X(l.fx), Y(l.fy), r * 0.85, 0, Math.PI * 2); ctx.fillStyle = theme.surface2; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = hl ? theme.accent : withAlpha(theme.text, dim ? 0.4 : 0.9); ctx.stroke(); }
  });
  // Body: abdomen, thorax, head and antennae (an ant-like outline)
  ctx.fillStyle = theme.text2;
  const ell = (x: number, rx: number, ry: number) => { ctx.beginPath(); ctx.ellipse(X(ins.cx + x * g), Y(0), rx * s * g, ry * s * g, 0, 0, Math.PI * 2); ctx.fill(); };
  ell(-27, 9.5, 5.8); ell(0, 19, 2.8); ell(24, 4.6, 4);
  ctx.strokeStyle = theme.text2; ctx.lineWidth = Math.max(1.2, 0.25 * s * g);
  for (const sy of [-1, 1]) { ctx.beginPath(); ctx.moveTo(X(ins.cx + 29 * g), Y(sy * 2 * g)); ctx.quadraticCurveTo(X(ins.cx + 36 * g), Y(sy * 4 * g), X(ins.cx + 40 * g), Y(sy * 9 * g)); ctx.stroke(); }
  // Center of mass
  ctx.strokeStyle = theme.surface; ctx.lineWidth = 2;
  const c = X(ins.cx), r = 5;
  ctx.beginPath(); ctx.moveTo(c - r, Y(0)); ctx.lineTo(c + r, Y(0)); ctx.moveTo(c, Y(0) - r); ctx.lineTo(c, Y(0) + r); ctx.stroke();
}

/** Side view of the hills around the insect, with a marker where it is. */
function drawHills(ctx: CanvasRenderingContext2D, w: number, top: number, hgt: number, ins: LiveInsect, hills: number, theme: Theme) {
  const range = 420, X = (x: number) => w / 2 + ((x - ins.cx) / range) * w;
  const amp = Math.abs(hillHeight(0, hills)) || 1;
  const Y = (x: number) => top + hgt / 2 - (hillHeight(x, hills) / amp) * (hgt / 2 - 6);
  ctx.fillStyle = withAlpha(theme.muted, 0.15);
  ctx.beginPath(); ctx.moveTo(0, top + hgt);
  for (let px = 0; px <= w; px += 3) { const x = ins.cx + ((px - w / 2) / w) * range; ctx.lineTo(px, Y(x)); }
  ctx.lineTo(w, top + hgt); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = theme.axis; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let px = 0; px <= w; px += 3) { const x = ins.cx + ((px - w / 2) / w) * range; if (px) ctx.lineTo(px, Y(x)); else ctx.moveTo(px, Y(x)); }
  ctx.stroke();
  ctx.fillStyle = theme.text; ctx.beginPath(); ctx.arc(X(ins.cx), Y(ins.cx) - 4, 4.5, 0, Math.PI * 2); ctx.fill();
  const deg = (ins.slope * 180) / Math.PI;
  ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = theme.text2;
  ctx.fillText(Math.abs(deg) < 1 ? 'level ground' : `${deg > 0 ? 'uphill' : 'downhill'} ${Math.abs(deg).toFixed(0)}°`, 8, top + 4);
}

export function InsectScene({ insect, hills = 0, height = 230, highlight, label }: { insect: LiveInsect; hills?: number; height?: number; highlight?: number; label?: string }) {
  const theme = useTheme();
  const strip = hills ? 56 : 0;
  const { boxRef, canvasRef } = useCanvas(height + strip, (ctx, w, h) => {
    ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
    if (hills) drawHills(ctx, w, 0, strip, insect, hills, theme);
    ctx.save(); ctx.beginPath(); ctx.rect(0, strip, w, h - strip); ctx.clip();
    const viewW = Math.max(96, 112 * (insect.body.segmentX[0] / 18));
    drawInsect(ctx, w, insect, theme, { scale: Math.min(w / viewW, (h - strip) / 66), cy: strip + (h - strip) / 2 + 4, highlight });
    ctx.restore();
    ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = theme.text2;
    ctx.fillText(`${label ? label + ' · ' : ''}distance ${insect.cx.toFixed(0)} · ${insect.stable ? 'supported' : 'no support: the body stops'}`, 8, strip + 6);
    if (insect.time > 0) ctx.fillText(`average speed ${(insect.cx / insect.time).toFixed(2)}`, 8, strip + 24);
  }, [insect.time, insect.cx, insect.legs, insect.stable, hills, theme, highlight, label]);
  return <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label={`Six-legged insect seen from above, distance ${insect.cx.toFixed(0)}, ${insect.stable ? 'supported' : 'unsupported'}`} /></div>;
}

/** Rolling gait diagram: one row per leg, a bar while the leg swings (foot up), as in Beer's figures. */
export function GaitDiagram({ insect, height = 128 }: { insect: LiveInsect; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const L = 30, R = 8, T = 4, B = 20, rows = NUM_LEGS + 1, rh = (h - T - B) / rows;
    const g = insect.gait, t1 = insect.time, t0 = t1 - insect.window;
    const x = (t: number) => L + ((t - t0) / (t1 - t0)) * (w - L - R);
    ctx.fillStyle = theme.surface2; ctx.fillRect(L, T, w - L - R, h - T - B);
    ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    const order = [0, 1, 2, 3, 4, 5];
    order.forEach((l, r) => {
      const y = T + r * rh;
      ctx.fillStyle = theme.text2; ctx.fillText(LEG_NAMES[l], L - 5, y + rh / 2);
      ctx.fillStyle = theme.text;
      const f = g.feet[l];
      let k = 0;
      while (k < g.t.length) {
        if (f[k] === 1 || g.t[k] < t0) { k++; continue; }
        let j = k; while (j < g.t.length && f[j] !== 1) j++;
        ctx.fillRect(x(g.t[k]), y + rh * 0.2, Math.max(1, x(g.t[Math.min(j, g.t.length - 1)]) - x(g.t[k])), rh * 0.6);
        k = j;
      }
    });
    // Bottom row: times without support
    const y = T + NUM_LEGS * rh;
    ctx.fillStyle = theme.text2; ctx.fillText('falls', L - 5, y + rh / 2);
    ctx.fillStyle = withAlpha(theme.muted, 0.8);
    for (let k = 0; k < g.t.length; k++) if (!g.stable[k] && g.t[k] >= t0) ctx.fillRect(x(g.t[k]), y + rh * 0.3, Math.max(1, x(g.t[k] + 0.1) - x(g.t[k])), rh * 0.4);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = theme.muted;
    for (let k = 0; k <= 4; k++) { const tt = t0 + (insect.window * k) / 4; ctx.fillText(k === 4 ? 'now' : `${(tt - t1).toFixed(0)}`, x(tt), h - B + 5); }
  }, [insect.time, insect.gait, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Gait diagram: when each leg swings (bars), and when the body has no support" /></div>;
}

/**
 * The insect's 30-neuron nervous system, laid out like the legs (head to the right): six copies of the 5-neuron leg
 * circuit, each neuron filled by its output, and the connections between copies (across the body and along each side).
 */
export function InsectNetwork({ insect, controller, uncoupled = false, highlight }: { insect: LiveInsect; controller: InsectController; uncoupled?: boolean; highlight?: number }) {
  const theme = useTheme();
  const W = 360, H = 230;
  const pos = (l: number): [number, number] => [W / 2 + [96, 0, -96][l % 3], H / 2 + (l < 3 ? -62 : 62)];
  const node = (l: number, k: number): [number, number] => { const [x, y] = pos(l), a = -Math.PI / 2 + (k * 2 * Math.PI) / 5; return [x + 20 * Math.cos(a), y + 20 * Math.sin(a)]; };
  const strength = (w: number[]) => w.reduce((s, v) => s + Math.abs(v), 0);
  const links: [number, number, 'cross' | 'inter'][] = [[0, 3, 'cross'], [1, 4, 'cross'], [2, 5, 'cross'], [0, 1, 'inter'], [1, 2, 'inter'], [3, 4, 'inter'], [4, 5, 'inter']];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 460, display: 'block', margin: '0 auto' }} role="img"
      aria-label="The insect's nervous system: six copies of a five-neuron leg circuit, connected across the body and along each side">
      <ellipse cx={W / 2} cy={H / 2} rx={150} ry={16} fill={withAlpha(theme.text2, 0.12)} />
      {links.map(([a, b, kind]) => {
        const [x1, y1] = pos(a), [x2, y2] = pos(b);
        const s = strength(kind === 'cross' ? controller.cross : controller.inter);
        return <line key={`${a}-${b}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={uncoupled ? theme.muted : theme.text2} strokeWidth={uncoupled ? 1.2 : Math.min(7, 1 + s / 8)} strokeDasharray={uncoupled ? '5 5' : undefined} opacity={uncoupled ? 0.6 : 0.5} />;
      })}
      {Array.from({ length: NUM_LEGS }, (_, l) => {
        const [x, y] = pos(l), hl = highlight === l;
        return (
          <g key={l} opacity={highlight !== undefined && !hl ? 0.45 : 1}>
            <circle cx={x} cy={y} r={31} fill={theme.surface} stroke={hl ? theme.accent : theme.axis} strokeWidth={hl ? 3 : 1.2} />
            {Array.from({ length: 5 }, (_, k) => {
              const [nx, ny] = node(l, k), o = Math.max(0, Math.min(1, insect.outputs[l * 5 + k] ?? 0)), c = neuronColor(theme, k + 1);
              return <circle key={k} cx={nx} cy={ny} r={6.5} fill={withAlpha(c, 0.1 + 0.9 * o)} stroke={c} strokeWidth={1.4} />;
            })}
            <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={theme.text2}>{LEG_NAMES[l]}</text>
          </g>
        );
      })}
      <text x={W / 2} y={H / 2 + 4} textAnchor="middle" fontSize={10.5} fill={theme.muted}>head →</text>
    </svg>
  );
}

// ------------------------------------------------------------------ the opening figures

function InsectControls({ insect, children }: { insect: LiveInsect; children?: React.ReactNode }) {
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => insect.setPlaying(!insect.playing)}>{insect.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={insect.restart}>Restart</button>
      {children}
      <span className="muted small num" style={{ marginLeft: 'auto' }}>t = {insect.time.toFixed(0)}</span>
    </div>
  );
}

/** 0. An insect walks over hills, and grows while it walks. */
export function InsectHookFigure({ hills, setHills, size, setSize, growing, setGrowing }: {
  hills: number; setHills: (v: number) => void; size: number; setSize: (v: number) => void; growing: boolean; setGrowing: (v: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const insect = useLiveInsect(INSECT, { box, hills, size, speed: 20 });
  // Growing: the size creeps up while the insect walks, from where it is to 1.4 times normal
  useEffect(() => {
    if (!growing || !insect.playing) return;
    const id = setInterval(() => setSize(Math.min(1.4, Math.round((size + 0.01) * 100) / 100)), 250);
    if (size >= 1.4) setGrowing(false);
    return () => clearInterval(id);
  }, [growing, insect.playing, size, setSize, setGrowing]);
  return (
    <Figure wide caption={<>
      <label className="xp-slider-row"><span>hills</span><input type="range" min={0} max={20} step={1} value={hills} onChange={(e) => setHills(Number(e.target.value))} /><b className="num">{hills ? `up to ${hills}°` : 'flat'}</b></label>
      <label className="xp-slider-row"><span>size</span><input type="range" min={0.7} max={1.4} step={0.01} value={size} onChange={(e) => { setGrowing(false); setSize(Number(e.target.value)); }} /><b className="num">{Math.round(size * 100)}%</b></label>
      <span>
        <button className="btn small" aria-pressed={growing} onClick={() => { if (!growing && size >= 1.4) setSize(0.7); setGrowing(!growing); }}>{growing ? 'Stop growing' : 'Let it grow'}</button>{' '}
        The strip shows the hills from the side; the dot is the insect. Feet that are down are filled squares; the dashed
        outline joins them, and the cross is the body's center of mass.
      </span>
    </>}>
      <div ref={box}>
        <InsectScene insect={insect} hills={hills} />
        <InsectControls insect={insect} />
      </div>
    </Figure>
  );
}

/** 1. Look closer: the legs and the 30-neuron nervous system. */
export function InsectInsideFigure() {
  const box = useRef<HTMLDivElement>(null);
  const insect = useLiveInsect(INSECT, { box, speed: 12 });
  return (
    <Figure wide caption="The same insect, slowed down. Inside, each leg's circle holds its five neurons (foot, push, swing and two interneurons, filled by their output); the lines between legs are the connections between their circuits, thicker for stronger.">
      <div ref={box} className="xp-fig-grid">
        <div><h3 className="xp-panel-title">The insect</h3><InsectScene insect={insect} height={220} /><InsectControls insect={insect} /></div>
        <div><h3 className="xp-panel-title">Its nervous system</h3><InsectNetwork insect={insect} controller={INSECT} /></div>
      </div>
    </Figure>
  );
}

/** 2. Six legs must take turns: the gait, and what happens when the legs' circuits are disconnected. */
export function InsectCoordinationFigure({ uncoupled, setUncoupled }: { uncoupled: boolean; setUncoupled: (v: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const insect = useLiveInsect(INSECT, { box, speed: 14, uncoupled });
  const stats = useMemo(() => ({ coupled: evaluateInsect(INSECT), cut: evaluateInsect({ ...INSECT, cross: INSECT.cross.map(() => 0), inter: INSECT.inter.map(() => 0) }) }), []);
  return (
    <Figure wide caption={<>
      <label className="chip"><input type="checkbox" checked={uncoupled} onChange={(e) => setUncoupled(e.target.checked)} /> cut the connections between the legs</label>
      <span style={{ marginLeft: 8 }}>Gait: a bar while a leg swings (foot up). L = left, R = right, 1 = front. The bottom row marks moments with no support.</span>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div><h3 className="xp-panel-title">The insect</h3><InsectScene insect={insect} height={210} /><InsectControls insect={insect} /></div>
        <div><h3 className="xp-panel-title">Gait</h3><GaitDiagram insect={insect} />
          <p className="xp-readout">Over a standard run: speed <b>{stats.coupled.speed.toFixed(2)}</b>, no support <b>{Math.round(100 * stats.coupled.fallen)}%</b> of the time; with the connections cut, speed <b>{stats.cut.speed.toFixed(2)}</b>, no support <b>{Math.round(100 * stats.cut.fallen)}%</b>.</p></div>
      </div>
    </Figure>
  );
}

/** 3. Zoom in: one leg of the six, and a leg on its own. */
export function InsectZoomFigure({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const insect = useLiveInsect(INSECT, { box, speed: 14 });
  return (
    <Figure wide caption="One leg of the insect (highlighted), seen from above, and a single leg on its own, seen from the side: Beer's evolved five-neuron walker. Both legs do the same thing, swinging forward and back about one joint. With one leg there are no other legs to keep in step with, so its body is allowed to move whenever its foot is down.">
      <div ref={box} className="xp-fig-grid">
        <div><h3 className="xp-panel-title">One leg of six</h3><InsectScene insect={insect} height={210} highlight={1} /><InsectControls insect={insect} /></div>
        <div><h3 className="xp-panel-title">One leg on its own</h3>{children}</div>
      </div>
    </Figure>
  );
}
