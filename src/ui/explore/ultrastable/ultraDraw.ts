// Drawing for the ultrastability explorable: the output square of the two constrained neurons (the four
// environments' regions, the flow and nullclines at the present value of the proxy, equilibria, basins, the
// exploratory cycle and the network's path) and traces against time with the environments marked.

import { PlaneSlice } from '../../../sim/analysis/phasePlane';
import { planeSpecAt } from '../../../sim/agents/ultrastable/analysis';
import { outputNullclines, type PortraitPoint, type Portraits } from '../../../sim/agents/ultrastable/explore';
import { ADAPT_RADIUS, envCorner, type UltrastableCircuit } from '../../../sim/agents/ultrastable/model';
import { drawXAxis, drawYTicks, linear } from '../../plot';
import { withAlpha, type Theme } from '../../theme';
import { dot, PAD, polyline } from '../ctrnn/draw';
import type { Scale } from '../ashby/plotDraw';

type Ctx = CanvasRenderingContext2D;

/** Categorical slots for environments 1-4, used only to tint basins: never the neurons' slots 1-3 or the proxy's 8. */
export const ENV_SLOTS = [3, 4, 5, 6];
export const envColor = (theme: Theme, env: number) => theme.series[ENV_SLOTS[env]];
export const proxyColor = (theme: Theme) => theme.series[7];

export interface SquareScene {
  /** Draw the flow and nullclines of this circuit at proxy E (omit for the bare task). */
  circuit?: UltrastableCircuit;
  E?: number;
  /** Outputs of the unconstrained neurons, held where they are for the slice. */
  others?: number[];
  /** Equilibria to mark (projected onto the square). */
  eq?: PortraitPoint[] | null;
  basins?: Portraits['basins'];
  cycle?: number[][] | null;
  /** The environment in force (0-based), whose region is outlined. */
  env?: number | null;
  /** Recent path, oldest first, and the present state. */
  trail?: [number, number][];
  point?: [number, number] | null;
  colors: [string, string];
  /** Faint flow arrows (the circuit at E). */
  flow?: boolean;
}

/** A square canvas height for width w. */
export const squareHeight = (w: number, max = 360) => Math.min(w, max);

export function drawSquare(ctx: Ctx, theme: Theme, w: number, h: number, s: SquareScene): { x: Scale; y: Scale } {
  const side = Math.min(w - PAD.l - PAD.r, h - PAD.t - PAD.b), x0 = PAD.l + Math.max(0, (w - PAD.l - PAD.r - side) / 2);
  const x = linear(0, 1, x0, x0 + side), y = linear(0, 1, PAD.t + side, PAD.t);
  ctx.fillStyle = theme.surface2; ctx.fillRect(x(0), y(1), side, side);
  drawYTicks(ctx, y, x0 - 4, [0, 0.5, 1], theme.grid, theme.muted, x(0), x(1));
  drawXAxis(ctx, x, PAD.t + side, x(0), x(1), [0, 0.5, 1], theme.axis, theme.muted, 'neuron 1 output');
  ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.translate(x0 - 36, PAD.t + side / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('neuron 2 output', 0, 0); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(x(0), y(1), side, side); ctx.clip();
  // Basins of the adapted portrait, tinted by the environment their attractor serves
  if (s.basins) {
    const { labels, res, regions } = s.basins, cell = side / res;
    for (let b = 0; b < res; b++) for (let k = 0; k < res; k++) {
      const m = labels[b * res + k];
      if (m < 0) continue;
      const r = regions[m];
      // Integer cell edges that tile exactly, so translucent cells never overlap into visible seams
      const xa = Math.round(x(0) + k * cell), xb = Math.round(x(0) + (k + 1) * cell), ya = Math.round(y(0) - (b + 1) * cell), yb = Math.round(y(0) - b * cell);
      ctx.fillStyle = r >= 0 ? withAlpha(envColor(theme, r), 0.26) : withAlpha(theme.muted, 0.15);
      ctx.fillRect(xa, ya, xb - xa, yb - ya);
    }
  }
  // The four regions: within 0.49 of a corner
  for (let e = 0; e < 4; e++) {
    const [cx, cy] = envCorner(e, 2), on = s.env === e;
    ctx.beginPath(); ctx.arc(x(cx), y(cy), ADAPT_RADIUS * side, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(theme.muted, on ? 0.22 : 0.12); ctx.fill();
    ctx.strokeStyle = on ? theme.text : withAlpha(theme.muted, 0.6); ctx.lineWidth = on ? 2 : 1; ctx.setLineDash(on ? [] : [3, 3]); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = on ? theme.text : theme.muted; ctx.font = `${on ? 700 : 600} 13px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(e + 1), x(cx ? 0.93 : 0.07), y(cy ? 0.93 : 0.07));
  }
  if (s.circuit && s.E !== undefined) {
    const others = s.others ?? [];
    if (s.flow !== false) {
      const slice = new PlaneSlice(planeSpecAt(s.circuit, s.E, others)), G = 13;
      ctx.strokeStyle = withAlpha(theme.muted, 0.5); ctx.lineWidth = 1;
      for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) {
        const u = (a + 0.5) / G, v = (b + 0.5) / G, [du, dv] = slice.velocity(u, v);
        let px = x(u + du) - x(u), py = y(v + dv) - y(v);
        const m = Math.hypot(px, py); if (!(m > 0)) continue;
        const len = Math.min(7, 2 + 3 * Math.log1p(m * 4)); px = (px / m) * len; py = (py / m) * len;
        ctx.beginPath(); ctx.moveTo(x(u) - px, y(v) - py); ctx.lineTo(x(u) + px, y(v) + py); ctx.stroke();
        ctx.beginPath(); ctx.arc(x(u) + px, y(v) + py, 1.2, 0, 2 * Math.PI); ctx.fillStyle = withAlpha(theme.muted, 0.65); ctx.fill();
      }
    }
    const lines = outputNullclines(s.circuit, s.E, others);
    lines.forEach((pts, i) => {
      ctx.strokeStyle = s.colors[i]; ctx.lineWidth = 2.2; ctx.beginPath();
      let pen = false;
      for (const [u, v] of pts) {
        if (!Number.isFinite(u) || !Number.isFinite(v) || u < -2 || u > 3 || v < -2 || v > 3) { pen = false; continue; }
        if (pen) ctx.lineTo(x(u), y(v)); else ctx.moveTo(x(u), y(v));
        pen = true;
      }
      ctx.stroke();
    });
  }
  if (s.cycle) {
    ctx.strokeStyle = withAlpha(theme.text2, 0.8); ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
    polyline(ctx, s.cycle.map((o): [number, number] => [x(o[0]), y(o[1])])); ctx.stroke(); ctx.setLineDash([]);
  }
  if (s.trail && s.trail.length > 1) {
    ctx.strokeStyle = withAlpha(theme.text, 0.75); ctx.lineWidth = 1.8;
    polyline(ctx, s.trail.map(([u, v]): [number, number] => [x(u), y(v)])); ctx.stroke();
  }
  for (const p of s.eq ?? []) {
    const px = x(p.o[0]), py = y(p.o[1]);
    if (p.saddle) { dot(ctx, px, py, 5, theme.surface, theme.text); ctx.beginPath(); ctx.moveTo(px - 3, py); ctx.lineTo(px + 3, py); ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.stroke(); }
    else dot(ctx, px, py, 5, p.stable ? theme.text : theme.surface, theme.text);
  }
  ctx.restore();
  if (s.point) dot(ctx, x(s.point[0]), y(s.point[1]), 6.5, theme.accent, theme.surface);
  return { x, y };
}

export interface TimeTrace { values: number[]; color: string; width?: number; label: string }

/**
 * Traces in [0, 1] against time, with each change of environment marked by a dashed line and the environment's
 * number below it, and the stretches when the network was adapted shaded (as in the paper's Figures 3 and 7).
 */
export function drawTimeline(ctx: Ctx, theme: Theme, w: number, h: number, tr: [number, number], t: number[], traces: TimeTrace[], env: number[], adapted: number[]) {
  const l = 40, r = 10, top = 8, bottom = 34;
  const x = linear(tr[0], tr[1], l, w - r), y = linear(0, 1, h - bottom, top);
  ctx.fillStyle = theme.surface2; ctx.fillRect(l, top, w - l - r, h - top - bottom);
  // Adapted stretches
  ctx.fillStyle = withAlpha(theme.muted, 0.2);
  let from = -1;
  for (let k = 0; k <= t.length; k++) {
    const on = k < t.length && adapted[k] > 0.5;
    if (on && from < 0) from = k;
    if (!on && from >= 0) { const xa = Math.max(l, x(t[from])), xb = Math.min(w - r, x(t[k - 1])); if (xb > xa) ctx.fillRect(xa, top, xb - xa, h - top - bottom); from = -1; }
  }
  drawYTicks(ctx, y, l - 4, [0, 0.5, 1], theme.grid, theme.muted, l, w - r);
  // Changes of environment
  ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  let lastLabel = -Infinity;
  for (let k = 0; k < t.length; k++) {
    const change = k === 0 || env[k] !== env[k - 1];
    if (!change) continue;
    const px = x(t[k]);
    if (k > 0 && px >= l) { ctx.strokeStyle = theme.text2; ctx.lineWidth = 1; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, h - bottom); ctx.stroke(); ctx.setLineDash([]); }
    const lx = Math.max(l + 6, px + 8, lastLabel + 14);
    if (lx < w - r - 4) { ctx.fillStyle = theme.text2; ctx.fillText(String(env[k] + 1), lx, h - bottom + 4); lastLabel = lx; }
  }
  ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText('time →', w - r, h - 14);
  ctx.save(); ctx.beginPath(); ctx.rect(l, top - 2, w - l - r, h - top - bottom + 4); ctx.clip();
  for (const tc of traces) {
    ctx.strokeStyle = tc.color; ctx.lineWidth = tc.width ?? 1.8; ctx.beginPath();
    // At most about two points per pixel
    const stride = Math.max(1, Math.floor(t.length / ((w - l - r) * 2)));
    let pen = false;
    for (let k = 0; k < t.length; k += stride) { const px = x(t[k]), py = y(tc.values[k]); if (pen) ctx.lineTo(px, py); else { ctx.moveTo(px, py); pen = true; } }
    ctx.stroke();
  }
  ctx.restore();
}
