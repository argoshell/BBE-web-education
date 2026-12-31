// A trajectory through three recorded channels, drawn in a box that can be turned by dragging (or with the arrow keys).
// The path's shadow on the floor of the box and a drop line under the current state help the eye read depth. When all three
// axes are neuron outputs, the circuit's equilibrium points (inputs frozen at the current time) can be drawn in too.

import { useMemo, useRef, useState } from 'react';
import type { CircuitView } from '../../sim/agent';
import type { ChannelSpec, Recording } from '../../sim/core/recording';
import { useCanvas } from '../hooks/useCanvas';
import { useJob } from '../hooks/useJob';
import { extent, fmt, padExtent } from '../plot';
import { useTheme, withAlpha } from '../theme';
import type { PhaseOverlay } from './PhasePortrait';
import { axisColor, colorDot, strokePainted, type TrajectoryPaint } from './trajectoryPaint';

interface Props {
  rec: Recording;
  channels: ChannelSpec[];
  circuitView: CircuitView | null;
  idx: number;
  window: [number, number];
  keys: [string, string, string];
  overlays: PhaseOverlay[];
  paint?: TrajectoryPaint | null;
  compact?: boolean;
}

const MAX_POINTS = 4000;
const START = { az: -0.6, el: 0.42 };
/** The box's corners, in the cube [-1, 1]³, and its twelve edges. */
const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1] as const);
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

export function PhasePortrait3D({ rec, channels, circuitView, idx, window: [i0, i1], keys, overlays, paint, compact }: Props) {
  const maxH = compact ? 330 : 440;
  const theme = useTheme();
  const [view, setView] = useState(START);
  const [showEq, setShowEq] = useState(false);
  const drag = useRef<{ x: number; y: number; touch: boolean } | null>(null);
  const end = Math.min(i1, rec.t.length - 1);
  const specOf = (key: string) => channels.find((c) => c.key === key);
  const label = (key: string) => specOf(key)?.label ?? key;

  const ranges = useMemo(() => keys.map((key): [number, number] => {
    const spec = channels.find((c) => c.key === key), data = rec.channels[key];
    if (!data) return spec?.range ? padExtent(spec.range, 0.03) : [0, 1];
    let [lo, hi] = extent(data, i0, end + 1);
    // A channel's nominal range, widened to hold the path where it leaves that range (a leg pushed past its limit)
    if (spec?.range) { if (lo >= spec.range[0] && hi <= spec.range[1]) return padExtent(spec.range, 0.03); lo = Math.min(lo, spec.range[0]); hi = Math.max(hi, spec.range[1]); }
    for (const o of overlays) {
      const d = o.rec.channels[key];
      if (d) { const [a, b] = extent(d, i0, Math.min(end + 1, d.length)); lo = Math.min(lo, a); hi = Math.max(hi, b); }
    }
    return padExtent([lo, hi], 0.08);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [rec, keys.join(), i0, end, overlays, channels]);

  // Equilibria only make sense when the three axes are three different neurons' outputs
  const neurons = circuitView ? keys.map((key) => { for (let i = 0; i < circuitView.circuit.size; i++) if (circuitView.outputKey(i) === key) return i; return -1; }) : [-1, -1, -1];
  const canEq = overlays.length === 0 && neurons.every((i) => i >= 0) && new Set(neurons).size === 3;
  const eqArgs = useMemo(() => {
    if (!canEq || !showEq || !circuitView) return null;
    const n = circuitView.circuit.size;
    return {
      circuit: circuitView.circuit,
      inputs: Array.from({ length: n }, (_, k) => rec.channels[circuitView.inputKey(k)]?.[idx] ?? 0),
      state: Array.from({ length: n }, (_, k) => rec.channels[circuitView.stateKey(k)]?.[idx] ?? 0),
    };
  }, [canEq, showEq, circuitView, rec, idx]);
  const eq = useJob('dynamics.point', eqArgs).value;

  const { boxRef, canvasRef } = useCanvas((w) => Math.max(240, Math.min(w, maxH)), (ctx, w, h) => {
    const ca = Math.cos(view.az), sa = Math.sin(view.az), ce = Math.cos(view.el), se = Math.sin(view.el);
    const scale = Math.min(w, h) * 0.27, cx = w / 2, cy = h / 2 + 4;
    // Unit cube coordinates → screen. The third channel is up; depth grows away from the eye.
    const project = (x: number, y: number, z: number): [number, number, number] => {
      const xr = x * ca - y * sa, yr = x * sa + y * ca;
      const depth = yr * ce + z * se, up = z * ce - yr * se, p = 4.5 / (4.5 + depth);
      return [cx + xr * scale * p, cy - up * scale * p, depth];
    };
    const unit = (v: number, r: [number, number]) => (2 * (v - r[0])) / (r[1] - r[0]) - 1;
    const at = (c: Record<string, Float64Array>, k: number, floor = false): [number, number, number] =>
      project(unit(c[keys[0]][k], ranges[0]), unit(c[keys[1]][k], ranges[1]), floor ? -1 : unit(c[keys[2]][k], ranges[2]));

    ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
    // The box: edges that touch the corner farthest from the eye are drawn faint, so the box reads as open toward you
    const pc = CORNERS.map(([x, y, z]) => project(x, y, z));
    const far = pc.reduce((m, p, k) => (p[2] > pc[m][2] ? k : m), 0);
    ctx.lineWidth = 1;
    for (const [a, b] of EDGES) {
      ctx.strokeStyle = a === far || b === far ? theme.grid : theme.axis;
      ctx.beginPath(); ctx.moveTo(pc[a][0], pc[a][1]); ctx.lineTo(pc[b][0], pc[b][1]); ctx.stroke();
    }
    // Floor grid
    ctx.strokeStyle = withAlpha(theme.grid, 0.7);
    for (const g of [-0.5, 0, 0.5]) {
      let a = project(g, -1, -1), b = project(g, 1, -1);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      a = project(-1, g, -1); b = project(1, g, -1);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    // Axis names at the ends of the three edges that leave the near bottom corner, with each axis's range
    ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = theme.text2; ctx.textBaseline = 'middle';
    const nearBottom = [0, 1, 2, 3].reduce((m, k) => (pc[k][2] < pc[m][2] ? k : m), 0), [bx, by] = CORNERS[nearBottom];
    // Each name sits at the end of its axis where the values are largest, kept inside the picture
    const name = (p: [number, number, number], text: string, dot?: string) => {
      const tw = ctx.measureText(text).width, side = p[0] < cx - 4 ? -tw - 6 : p[0] > cx + 4 ? 6 : -tw / 2;
      ctx.textAlign = 'left';
      const tx = Math.max(dot ? 14 : 4, Math.min(w - tw - 4, p[0] + side)), ty = Math.max(8, Math.min(h - 8, p[1] + (p[1] > cy ? 11 : -11)));
      ctx.fillStyle = theme.text2;
      ctx.fillText(text, tx, ty);
      if (dot) colorDot(ctx, tx - 8, ty, dot);
    };
    name(project(1, by, -1), `${label(keys[0])} →`, axisColor(paint, keys[0]));
    name(project(bx, 1, -1), `${label(keys[1])} →`, axisColor(paint, keys[1]));
    name(project(bx, by, 1), `${label(keys[2])} ↑`, axisColor(paint, keys[2]));

    const stride = Math.max(1, Math.floor((end - i0) / MAX_POINTS));
    const path = (c: Record<string, Float64Array>, to: number, floor: boolean) => {
      ctx.beginPath();
      for (let k = i0; k <= to; k += stride) { const p = at(c, k, floor); if (k === i0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }
      ctx.stroke();
    };
    const has = (c: Record<string, Float64Array>) => keys.every((key) => c[key]);
    ctx.lineJoin = 'round';
    // Shadows on the floor first
    ctx.lineWidth = 1;
    if (has(rec.channels)) { ctx.strokeStyle = withAlpha(theme.muted, 0.45); path(rec.channels, end, true); }
    for (const o of overlays) if (has(o.rec.channels)) { ctx.strokeStyle = withAlpha(o.color, 0.3); path(o.rec.channels, Math.min(end, o.rec.t.length - 1), true); }
    // The paths
    for (const o of overlays) if (has(o.rec.channels)) { ctx.strokeStyle = o.color; ctx.lineWidth = 1.5; path(o.rec.channels, Math.min(end, o.rec.t.length - 1), false); }
    if (has(rec.channels)) {
      if (paint && overlays.length === 0) strokePainted(ctx, paint, theme, i0, end, stride, (k) => { const p = at(rec.channels, k); return [p[0], p[1]]; });
      else {
        ctx.strokeStyle = withAlpha(theme.text, 0.35); ctx.lineWidth = 1.25; path(rec.channels, end, false);
        // What has happened up to the current time, in full ink
        if (idx > i0) { ctx.strokeStyle = theme.text; ctx.lineWidth = 2; path(rec.channels, Math.min(idx, end), false); }
      }
      // Start
      const s = at(rec.channels, i0);
      ctx.beginPath(); ctx.arc(s[0], s[1], 4, 0, 2 * Math.PI); ctx.fillStyle = theme.surface2; ctx.fill(); ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // Equilibria
    if (eq && canEq) {
      for (const e of eq.eps) {
        const p = project(unit(e.outputs[neurons[0]], ranges[0]), unit(e.outputs[neurons[1]], ranges[1]), unit(e.outputs[neurons[2]], ranges[2]));
        const stable = e.stability === 'stable';
        ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 2 * Math.PI);
        ctx.fillStyle = stable ? theme.accent : theme.surface2; ctx.fill();
        ctx.strokeStyle = theme.accent; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    // Current state, with a line down to its shadow
    if (has(rec.channels) && idx >= 0 && idx < rec.t.length) {
      const p = at(rec.channels, idx), f = at(rec.channels, idx, true);
      ctx.strokeStyle = theme.muted; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(f[0], f[1]); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(f[0], f[1], 2.5, 0, 2 * Math.PI); ctx.fillStyle = theme.muted; ctx.fill();
      ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 2 * Math.PI); ctx.fillStyle = theme.text; ctx.fill(); ctx.strokeStyle = theme.surface; ctx.lineWidth = 2; ctx.stroke();
    }
  }, [rec, keys.join(), idx, i0, end, ranges, view, theme, overlays, eq, canEq, paint, maxH]);

  const turn = (daz: number, del: number) => setView((v) => ({ az: v.az + daz, el: Math.max(-1.5, Math.min(1.5, v.el + del)) }));
  return (
    <div>
      <div ref={boxRef} className="canvas-box">
        <canvas
          ref={canvasRef} role="img" tabIndex={0}
          aria-label={`Trajectory through ${label(keys[0])}, ${label(keys[1])} and ${label(keys[2])}, in a box you can turn with the arrow keys`}
          // Vertical swipes still scroll the page on a phone; sideways ones turn the box (tilt has its own slider)
          style={{ cursor: 'grab', touchAction: 'pan-y' }}
          onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }; if (e.pointerType !== 'touch') e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            turn((e.clientX - d.x) * 0.01, d.touch ? 0 : (e.clientY - d.y) * 0.01);
            d.x = e.clientX; d.y = e.clientY;
          }}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
          onPointerLeave={(e) => { if (e.pointerType === 'touch') drag.current = null; }}
          onKeyDown={(e) => {
            const step = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
            if (step) { e.preventDefault(); turn(step[0], step[1]); }
          }}
        />
      </div>
      <div className="legend" style={{ marginTop: 6 }}>
        {keys.map((key, k) => <span key={key} className="chip num">{'xyz'[k]}: {label(key)}, {fmt(ranges[k][0], 2)} to {fmt(ranges[k][1], 2)}</span>)}
        <span className="chip">○ start · ● now</span>
        <span className="chip"><svg width="18" height="8" aria-hidden><line x1="1" y1="4" x2="17" y2="4" stroke={theme.muted} strokeWidth="1" /></svg>shadow on the floor</span>
        {overlays.map((o) => <span key={o.label} className="chip"><span className="swatch" style={{ background: o.color }} />{o.label}</span>)}
        {canEq && showEq && <span className="chip"><span className="swatch" style={{ background: theme.accent, borderRadius: 5 }} />stable equilibrium (open: not stable)</span>}
      </div>
      <div className="inline small" style={{ marginTop: 6 }}>
        <label className="chip">turn <input type="range" aria-label="Turn the box" min={-3.14} max={3.14} step={0.02} value={((view.az + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI}
          onChange={(e) => setView((v) => ({ ...v, az: Number(e.target.value) }))} style={{ width: 90 }} /></label>
        <label className="chip">tilt <input type="range" aria-label="Tilt the box" min={-1.5} max={1.5} step={0.02} value={view.el}
          onChange={(e) => setView((v) => ({ ...v, el: Number(e.target.value) }))} style={{ width: 90 }} /></label>
        <button className="btn small" onClick={() => setView(START)}>Reset view</button>
        {canEq && <label className="chip"><input type="checkbox" checked={showEq} onChange={(e) => setShowEq(e.target.checked)} />equilibria (sensory inputs held constant at their values at t = {fmt(rec.t[idx], 1)})</label>}
        <span className="muted">Drag to turn.</span>
      </div>
    </div>
  );
}
