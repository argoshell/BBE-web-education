// Drawing for the homeostatic-adaptation explorable (Di Paolo 2000): the arena around the current light source,
// a whole life's distance to the sources, the weights into the motor neurons, and plastic facilitation (Figure 2).

import { BODY_RADIUS, SENSOR_ANGLE } from '../../../sim/agents/phototaxis/body';
import { facilitation, HOMEO_BOUND } from '../../../sim/agents/phototaxis/network';
import { drawXAxis, drawYTicks, linear, niceTicks, type Scale } from '../../plot';
import { neuronColor, withAlpha, type Theme } from '../../theme';

type Ctx = CanvasRenderingContext2D;

export const font = (px: number, weight = '') => `${weight ? weight + ' ' : ''}${px}px system-ui, sans-serif`;
export const fmtTime = (t: number) => (t >= 10000 ? `${Math.round(t / 1000)}k` : t >= 1000 ? `${(t / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(Math.round(t)));
export const fmtInt = (v: number) => Math.round(v).toLocaleString('en-US');

// ------------------------------------------------------------------ arena

export interface ArenaScene {
  x: number; y: number; heading: number; sensorOffset: number;
  sx: number; sy: number; intensity: number;
  swapped: boolean;
  /** Recent path, oldest first. */
  trail: number[];
  nearRadius: number;
  /** Draws the robot instead of the 2000 robot (centre, radius in pixels). */
  body?: (ctx: Ctx, rx: number, ry: number, rr: number) => void;
}

/** Half-width of the arena view, centred on the current source (new sources appear 50 to 100 away). */
export const ARENA_HALF = 115;

export function drawArena(ctx: Ctx, theme: Theme, w: number, h: number, s: ArenaScene) {
  const side = Math.min(w, h) - 4, x0 = (w - side) / 2, y0 = (h - side) / 2;
  const X = linear(s.sx - ARENA_HALF, s.sx + ARENA_HALF, x0, x0 + side), Y = linear(s.sy - ARENA_HALF, s.sy + ARENA_HALF, y0 + side, y0);
  const k = side / (2 * ARENA_HALF);
  ctx.fillStyle = theme.surface2; ctx.fillRect(x0, y0, side, side);
  // A faint grid every 25 units, fixed to the world so that it shows the robot's movement
  ctx.strokeStyle = theme.grid; ctx.lineWidth = 1; ctx.beginPath();
  for (let g = Math.ceil((s.sx - ARENA_HALF) / 25) * 25; g <= s.sx + ARENA_HALF; g += 25) { const p = Math.round(X(g)) + 0.5; ctx.moveTo(p, y0); ctx.lineTo(p, y0 + side); }
  for (let g = Math.ceil((s.sy - ARENA_HALF) / 25) * 25; g <= s.sy + ARENA_HALF; g += 25) { const p = Math.round(Y(g)) + 0.5; ctx.moveTo(x0, p); ctx.lineTo(x0 + side, p); }
  ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, side, side); ctx.clip();
  // Source: a glow that grows with intensity, the "near" circle of F_P, and a star
  const cx = X(s.sx), cy = Y(s.sy), glow = (18 + 22 * (s.intensity - 500) / 1000) * Math.max(0.6, k);
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, glow * 2.2);
  g.addColorStop(0, withAlpha(theme.accent, 0.45)); g.addColorStop(1, withAlpha(theme.accent, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, glow * 2.2, 0, 2 * Math.PI); ctx.fill();
  ctx.strokeStyle = theme.muted; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(cx, cy, s.nearRadius * k, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = theme.accent; ctx.lineWidth = 2; ctx.beginPath();
  for (let a = 0; a < 4; a++) { const t = (a * Math.PI) / 4; ctx.moveTo(cx - 7 * Math.cos(t), cy - 7 * Math.sin(t)); ctx.lineTo(cx + 7 * Math.cos(t), cy + 7 * Math.sin(t)); }
  ctx.stroke();
  // Path
  if (s.trail.length >= 4) {
    ctx.strokeStyle = withAlpha(theme.text2, 0.55); ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i < s.trail.length; i += 2) { const px = X(s.trail[i]), py = Y(s.trail[i + 1]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke();
  }
  // Robot: drawn at least 9 px across so that its sensors can be told apart
  const rx = X(s.x), ry = Y(s.y), rr = Math.max(9, BODY_RADIUS * k);
  const inView = rx > x0 - rr && rx < x0 + side + rr && ry > y0 - rr && ry < y0 + side + rr;
  if (inView) { if (s.body) s.body(ctx, rx, ry, rr); else drawRobot(ctx, theme, rx, ry, rr, s.heading, s.sensorOffset, s.swapped); }
  ctx.restore();
  if (!inView) {
    // An arrow at the edge pointing to the robot, with its distance
    const a = Math.atan2(-(s.y - s.sy), s.x - s.sx), d = Math.hypot(s.x - s.sx, s.y - s.sy);
    const r = side / 2 - 14, ex = x0 + side / 2 + r * Math.cos(a), ey = y0 + side / 2 + r * Math.sin(a);
    ctx.fillStyle = theme.text; ctx.beginPath();
    ctx.moveTo(ex + 9 * Math.cos(a), ey + 9 * Math.sin(a));
    ctx.lineTo(ex + 7 * Math.cos(a + 2.4), ey + 7 * Math.sin(a + 2.4));
    ctx.lineTo(ex + 7 * Math.cos(a - 2.4), ey + 7 * Math.sin(a - 2.4));
    ctx.fill();
    ctx.font = font(12, '600'); ctx.textBaseline = 'middle';
    const lx = ex - 22 * Math.cos(a), ly = ey - 16 * Math.sin(a);
    ctx.textAlign = Math.cos(a) > 0.3 ? 'right' : Math.cos(a) < -0.3 ? 'left' : 'center';
    ctx.fillText(`robot ${Math.round(d)} away`, lx, ly);
  }
  ctx.fillStyle = theme.muted; ctx.font = font(11); ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  ctx.fillText('25 units per square', x0 + 6, y0 + side - 5);
}

/**
 * The robot from above: body, heading, the two motors (neurons 1 and 2, on the body's sides) and the two light
 * sensors 120 degrees apart. Each sensor is colored by the sensory neuron that receives its light (neuron 3: left,
 * neuron 4: right), so when the sensors are swapped their colors trade places.
 */
export function drawRobot(ctx: Ctx, theme: Theme, rx: number, ry: number, rr: number, heading: number, offset: number, swapped: boolean) {
  // Canvas y points down: an angle a in the world is -a on screen
  const at = (a: number, r: number): [number, number] => [rx + r * Math.cos(-a), ry + r * Math.sin(-a)];
  ctx.fillStyle = theme.surface; ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(rx, ry, rr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  // Motors: short bars on the left (heading + 90) and right (heading - 90) sides
  for (const [side, slot] of [[1, 1], [-1, 2]] as const) {
    const a = heading + side * Math.PI / 2, [mx, my] = at(a, rr), tx = Math.cos(-heading) * rr * 0.55, ty = Math.sin(-heading) * rr * 0.55;
    ctx.strokeStyle = neuronColor(theme, slot); ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(mx - tx, my - ty); ctx.lineTo(mx + tx, my + ty); ctx.stroke();
  }
  // Heading
  const [hx, hy] = at(heading, rr * 0.75);
  ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(hx, hy); ctx.stroke();
  // Sensors
  const base = heading + offset;
  for (const [side, neuron] of [[1, 3], [-1, 4]] as const) {
    const [sx, sy] = at(base + side * SENSOR_ANGLE, rr);
    const shown = swapped ? (neuron === 3 ? 4 : 3) : neuron;
    ctx.fillStyle = neuronColor(theme, shown); ctx.strokeStyle = theme.surface; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(3, rr * 0.32), 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  }
}

// ------------------------------------------------------------------ a life against time

export interface LifeMark { t: number; label: string; strong?: boolean }

export const L = 44, R = 10, TOP = 10, BOTTOM = 32;

export function timeAxis(ctx: Ctx, theme: Theme, x: Scale, w: number, yAxis: number, t1: number) {
  drawXAxis(ctx, x, yAxis, L, w - R, [], theme.axis, theme.muted);
  ctx.fillStyle = theme.muted; ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const ticks = niceTicks(0, t1, Math.max(2, Math.floor((w - L - R) / 70)));
  for (const t of ticks) ctx.fillText(fmtTime(t), x(t), yAxis + 4);
  ctx.textAlign = 'right'; ctx.fillText('time', w - R, yAxis + 17);
}

export function marks(ctx: Ctx, theme: Theme, x: Scale, top: number, bottom: number, w: number, ms: LifeMark[]) {
  ctx.font = font(11, '600'); ctx.textBaseline = 'top';
  let lastRight = -Infinity;
  for (const m of ms) {
    const px = Math.round(x(m.t)) + 0.5;
    if (px < L || px > w - R) continue;
    ctx.strokeStyle = m.strong ? theme.accent : theme.text2; ctx.lineWidth = m.strong ? 1.6 : 1; ctx.setLineDash(m.strong ? [] : [4, 3]);
    ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, bottom); ctx.stroke(); ctx.setLineDash([]);
    const tw = ctx.measureText(m.label).width, right = px + 4 + tw <= w - R;
    const lx = right ? px + 4 : px - 4 - tw;
    if (lx < lastRight + 4) continue;
    ctx.fillStyle = m.strong ? theme.accent : theme.text2; ctx.textAlign = 'left';
    ctx.fillText(m.label, lx, top + 2);
    lastRight = lx + tw;
  }
}

/** A dense series drawn as one vertical stroke (minimum to maximum) per pixel column, like the paper's Figure 3. */
export function columns(ctx: Ctx, x: Scale, y: Scale, t: number[], v: number[], n: number, w: number) {
  ctx.beginPath();
  let col = -1, lo = Infinity, hi = -Infinity;
  const flush = () => { if (col >= 0) { ctx.moveTo(col + 0.5, y(lo)); ctx.lineTo(col + 0.5, Math.min(y(hi), y(lo) - 1)); } };
  for (let i = 0; i < n; i++) {
    const c = Math.round(x(t[i]));
    if (c < L || c > w - R) continue;
    if (c !== col) { flush(); col = c; lo = Infinity; hi = -Infinity; }
    if (v[i] < lo) lo = v[i];
    if (v[i] > hi) hi = v[i];
  }
  flush();
  ctx.stroke();
}

export interface DistanceScene {
  t: number[]; maxDist: number[]; n: number;
  /** Time the plot spans at least. */
  span: number;
  marks: LifeMark[];
  nearRadius: number;
}

export function drawDistance(ctx: Ctx, theme: Theme, w: number, h: number, s: DistanceScene) {
  const t1 = Math.max(s.span, s.n ? s.t[s.n - 1] : 0);
  let top = 0;
  for (let i = 0; i < s.n; i++) if (s.maxDist[i] > top) top = s.maxDist[i];
  const ticks = niceTicks(0, Math.max(150, top), 4), step = ticks[1] - ticks[0];
  while (ticks[ticks.length - 1] < top) ticks.push(ticks[ticks.length - 1] + step);
  const yMax = ticks[ticks.length - 1];
  const x = linear(0, t1, L, w - R), y = linear(0, yMax, h - BOTTOM, TOP);
  ctx.fillStyle = theme.surface2; ctx.fillRect(L, TOP, w - L - R, h - TOP - BOTTOM);
  drawYTicks(ctx, y, L - 4, ticks, theme.grid, theme.muted, L, w - R);
  // The "near" distance of F_P
  ctx.strokeStyle = theme.accent; ctx.setLineDash([2, 3]); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(L, Math.round(y(s.nearRadius)) + 0.5); ctx.lineTo(w - R, Math.round(y(s.nearRadius)) + 0.5); ctx.stroke(); ctx.setLineDash([]);
  timeAxis(ctx, theme, x, w, h - BOTTOM, t1);
  ctx.save(); ctx.translate(12, (TOP + h - BOTTOM) / 2); ctx.rotate(-Math.PI / 2); ctx.fillStyle = theme.muted; ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('distance', 0, 0); ctx.restore();
  ctx.strokeStyle = theme.text; ctx.lineWidth = 1;
  columns(ctx, x, y, s.t, s.maxDist, s.n, w);
  marks(ctx, theme, x, TOP, h - BOTTOM, w, s.marks);
}

export interface WeightsScene {
  t: number[]; n: number; span: number;
  /** motorW[k]: weight from neuron (k % 8) into the left (k < 8) or right motor neuron. */
  motorW: number[][];
  marks: LifeMark[];
  /** How many of the most-changed weights to draw per motor neuron. */
  show?: number;
}

/** The weights into each motor neuron that have changed most so far, colored by the neuron they come from. */
export function drawWeights(ctx: Ctx, theme: Theme, w: number, h: number, s: WeightsScene): { from: number; into: 0 | 1 }[] {
  const t1 = Math.max(s.span, s.n ? s.t[s.n - 1] : 0), gap = 18;
  const ph = (h - TOP - BOTTOM - gap) / 2, x = linear(0, t1, L, w - R), shown: { from: number; into: 0 | 1 }[] = [];
  for (const into of [0, 1] as const) {
    const top = TOP + into * (ph + gap), y = linear(-8, 8, top + ph, top);
    ctx.fillStyle = theme.surface2; ctx.fillRect(L, top, w - L - R, ph);
    drawYTicks(ctx, y, L - 4, [-8, 0, 8], theme.grid, theme.muted, L, w - R);
    ctx.fillStyle = theme.text2; ctx.font = font(11, '600'); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(into ? 'into neuron 2 (right motor)' : 'into neuron 1 (left motor)', L + 6, top + 3);
    if (!s.n) continue;
    const change = Array.from({ length: 8 }, (_, from) => {
      const a = s.motorW[into * 8 + from];
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < s.n; i++) { if (a[i] < lo) lo = a[i]; if (a[i] > hi) hi = a[i]; }
      return { from, d: hi - lo };
    }).filter((c) => c.d > 0.05).sort((p, q) => q.d - p.d).slice(0, s.show ?? 3);
    ctx.save(); ctx.beginPath(); ctx.rect(L, top, w - L - R, ph); ctx.clip();
    for (const c of change) {
      const a = s.motorW[into * 8 + c.from];
      ctx.strokeStyle = neuronColor(theme, c.from + 1); ctx.lineWidth = 1.8; ctx.beginPath();
      const stride = Math.max(1, Math.floor(s.n / ((w - L - R) * 2)));
      for (let i = 0; i < s.n; i += stride) { const px = x(s.t[i]), py = y(a[i]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.stroke();
      shown.push({ from: c.from, into });
    }
    ctx.restore();
    marks(ctx, theme, x, top, top + ph, w, s.marks.map((m) => ({ ...m, label: '' })));
  }
  timeAxis(ctx, theme, x, w, h - BOTTOM, t1);
  return shown;
}

/** Fraction of neurons in bounds (not facilitating plasticity), as a filled band. */
export function drawHomeo(ctx: Ctx, theme: Theme, w: number, h: number, s: { t: number[]; homeo: number[]; n: number; span: number; marks: LifeMark[] }) {
  const t1 = Math.max(s.span, s.n ? s.t[s.n - 1] : 0);
  const x = linear(0, t1, L, w - R), y = linear(0, 1, h - BOTTOM, TOP);
  ctx.fillStyle = theme.surface2; ctx.fillRect(L, TOP, w - L - R, h - TOP - BOTTOM);
  drawYTicks(ctx, y, L - 4, [0, 0.5, 1], theme.grid, theme.muted, L, w - R);
  ctx.strokeStyle = theme.text2; ctx.lineWidth = 1;
  columns(ctx, x, y, s.t, s.homeo, s.n, w);
  marks(ctx, theme, x, TOP, h - BOTTOM, w, s.marks.map((m) => ({ ...m, label: '' })));
  timeAxis(ctx, theme, x, w, h - BOTTOM, t1);
}

// ------------------------------------------------------------------ plastic facilitation (Figure 2)

/** Firing rate z and facilitation p against the cell potential y + b, with the present value marked. */
export function drawFacilitation(ctx: Ctx, theme: Theme, w: number, h: number, xNow: number, color: string) {
  const gap = 16, ph = (h - TOP - BOTTOM - gap) / 2, x = linear(-8, 8, L, w - R);
  const bands = (top: number) => {
    ctx.fillStyle = withAlpha(theme.muted, 0.14);
    ctx.fillRect(L, top, x(-HOMEO_BOUND) - L, ph); ctx.fillRect(x(HOMEO_BOUND), top, w - R - x(HOMEO_BOUND), ph);
  };
  const curve = (y: Scale, f: (v: number) => number) => {
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 1.8; ctx.beginPath();
    for (let i = 0; i <= 200; i++) { const v = -8 + (16 * i) / 200, px = x(v), py = y(f(v)); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke();
  };
  const xc = Math.max(-8, Math.min(8, xNow));
  // Firing rate
  const yz = linear(0, 1, TOP + ph, TOP);
  ctx.fillStyle = theme.surface2; ctx.fillRect(L, TOP, w - L - R, ph); bands(TOP);
  drawYTicks(ctx, yz, L - 4, [0, 0.5, 1], theme.grid, theme.muted, L, w - R);
  curve(yz, (v) => 1 / (1 + Math.exp(-v)));
  // Facilitation
  const top2 = TOP + ph + gap, yp = linear(-1.2, 1.2, top2 + ph, top2);
  ctx.fillStyle = theme.surface2; ctx.fillRect(L, top2, w - L - R, ph); bands(top2);
  drawYTicks(ctx, yp, L - 4, [-1, 0, 1], theme.grid, theme.muted, L, w - R);
  curve(yp, facilitation);
  drawXAxis(ctx, x, h - BOTTOM, L, w - R, [-8, -4, -2, 0, 2, 4, 8], theme.axis, theme.muted, 'cell potential y + b');
  ctx.fillStyle = theme.text2; ctx.font = font(11, '600'); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText('firing rate z', L + 6, TOP + 3); ctx.fillText('facilitation p', L + 6, top2 + 3);
  // Present value
  ctx.strokeStyle = withAlpha(color, 0.6); ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(x(xc), TOP); ctx.lineTo(x(xc), h - BOTTOM); ctx.stroke(); ctx.setLineDash([]);
  for (const [y, v] of [[yz, 1 / (1 + Math.exp(-xNow))], [yp, facilitation(xNow)]] as const) {
    ctx.fillStyle = color; ctx.strokeStyle = theme.surface; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x(xc), y(v), 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  }
}

/** The postsynaptic neuron's cell potential (with its bounds) and the plastic weight, against time. */
export function drawSynapseTime(ctx: Ctx, theme: Theme, w: number, h: number, tr: [number, number], t: number[], xs: number[], ws: number[], colors: [string, string]) {
  const gap = 16, ph = (h - TOP - BOTTOM - gap) / 2, x = linear(tr[0], tr[1], L, w - R);
  const panel = (top: number, lo: number, hi: number, ticks: number[], vals: number[], color: string, label: string, band?: [number, number]) => {
    const y = linear(lo, hi, top + ph, top);
    ctx.fillStyle = theme.surface2; ctx.fillRect(L, top, w - L - R, ph);
    if (band) { ctx.fillStyle = withAlpha(theme.muted, 0.14); ctx.fillRect(L, top, w - L - R, y(band[1]) - top); ctx.fillRect(L, y(band[0]), w - L - R, top + ph - y(band[0])); }
    drawYTicks(ctx, y, L - 4, ticks, theme.grid, theme.muted, L, w - R);
    ctx.save(); ctx.beginPath(); ctx.rect(L, top, w - L - R, ph); ctx.clip();
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < t.length; i++) { const px = x(t[i]), py = y(vals[i]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke(); ctx.restore();
    ctx.fillStyle = theme.text2; ctx.font = font(11, '600'); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(label, L + 6, top + 3);
  };
  panel(TOP, -12, 12, [-10, 0, 10], xs, colors[1], 'neuron 2: y + b', [-HOMEO_BOUND, HOMEO_BOUND]);
  panel(TOP + ph + gap, -8, 8, [-8, 0, 8], ws, colors[0], 'weight w from neuron 1');
  ctx.fillStyle = theme.muted; ctx.font = font(11); ctx.textAlign = 'right'; ctx.textBaseline = 'top';
  ctx.fillText('time →', w - R, h - BOTTOM + 6);
}
