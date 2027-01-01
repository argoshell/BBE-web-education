// A live phase plane of a two-neuron circuit in output space: flow field, nullclines, equilibria (with optional
// basins of attraction), and the circuit's recent path. Clicking puts the circuit in that state.

import { useEffect, useMemo, useRef } from 'react';
import { PlaneSlice } from '../../../sim/analysis/phasePlane';
import type { CTRNNParams } from '../../../sim/core/ctrnn';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear } from '../../plot';
import { neuronColor, useTheme, withAlpha } from '../../theme';
import type { Live } from '../useLive';
import { BASIN_SLOTS, dot, PAD, polyline } from './draw';

export interface PhasePlaneProps {
  circuit: CTRNNParams;
  live: Live;
  showBasins?: boolean;
  /** Controls that change the plane itself, shown in its own caption directly under it. */
  planeControls?: React.ReactNode;
  /** Called with a key for each stable state the circuit settles at. */
  onSettled?: (key: string) => void;
  /** Largest side in px. */
  maxSize?: number;
  /** The neuron whose equation is being read: its nullcline is thicker and an arrow shows how it moves the state. */
  focus?: 0 | 1 | null;
  /** Filled with a function that says where a pair of outputs is drawn. */
  pointRef?: React.RefObject<((o1: number, o2: number) => { el: Element | null; x: number; y: number }) | null>;
}

export function PhasePlane({ circuit, live, showBasins = false, planeControls, onSettled, maxSize = 380, focus = null, pointRef }: PhasePlaneProps) {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);
  const slice = useMemo(() => new PlaneSlice({ circuit, i: 0, j: 1, space: 'output', outputs: [0, 0], inputs: [0, 0], xRange: [0, 1], yRange: [0, 1] }), [circuit]);
  const analysis = useMemo(() => {
    const fixed = slice.fixedPoints();
    return { null: slice.nullclines(120), fixed, manifolds: showBasins ? fixed.filter((p) => p.kind === 'saddle').map((p) => slice.saddleManifolds(p)) : [] };
  }, [slice, showBasins]);
  // Basins: which stable state each point leads to, computed in a worker
  const attractors = useMemo(() => analysis.fixed.filter((f) => f.stable).map((f): [number, number] => [f.x, f.y]), [analysis]);
  const basinJob = useJob('phase.basins', useMemo(() => (showBasins && attractors.length > 1 ? { circuit, attractors, res: 64 } : null), [showBasins, attractors, circuit]));
  const basins = showBasins && basinJob.value && basinJob.args && (basinJob.args as { circuit: CTRNNParams }).circuit === circuit ? { labels: basinJob.value, res: 64 } : null;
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
  const { boxRef, canvasRef } = useCanvas((wd) => Math.min(wd, maxSize), (ctx, W, h) => {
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
    for (const [segs, col, i] of [[analysis.null.xNull, c1, 0], [analysis.null.yNull, c2, 1]] as const) {
      ctx.strokeStyle = col; ctx.lineWidth = focus === i ? 4.5 : 2.2; ctx.beginPath();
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
    // The part of the motion that is this neuron's: sideways for neuron 1, up or down for neuron 2
    if (focus !== null) {
      const v = slice.velocity(o1, o2)[focus], L = Math.abs(v) < 1e-4 ? 0 : Math.sign(v) * (16 + 40 * Math.min(1, Math.abs(v) / 0.2));
      const [dx, dy] = focus === 0 ? [L, 0] : [0, -L], ex = x(o1) + dx, ey = y(o2) + dy, a = Math.atan2(dy, dx);
      if (L) {
        ctx.strokeStyle = focus === 0 ? c1 : c2; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(x(o1), y(o2)); ctx.lineTo(ex, ey);
        for (const t of [2.6, -2.6]) { ctx.moveTo(ex, ey); ctx.lineTo(ex + 8 * Math.cos(a + t), ey + 8 * Math.sin(a + t)); }
        ctx.stroke();
      }
    }
    ctx.restore();
    dot(ctx, x(o1), y(o2), 6.5, theme.accent, theme.surface);
  }, [analysis, basins, slice, o1, o2, live.hist, live.time, theme, c1, c2, focus]);
  useEffect(() => {
    if (!pointRef) return;
    pointRef.current = (u, v) => ({ el: canvasRef.current, x: size.current?.x(u) ?? 0, y: size.current?.y(v) ?? 0 });
  });
  const nStable = analysis.fixed.filter((f) => f.stable).length;
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} style={{ cursor: 'crosshair' }} role="img"
        aria-label={`Phase plane: ${analysis.fixed.length} equilibria, ${nStable} stable; state (${o1.toFixed(2)}, ${o2.toFixed(2)})`}
        onClick={(e) => {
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
  );
}
