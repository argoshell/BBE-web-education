// Drawing for the extended homeostatic adaptation explorable (Iizuka & Di Paolo 2008): the four-sensor robot, the
// eight neurons against their homeostatic threshold, connection strengths over time, and the small analytic figures.

import { DIAGONAL, N, SENSOR_ANGLES } from '../../../sim/agents/extended/model';
import { drawYTicks, linear, niceTicks } from '../../plot';
import { neuronColor, withAlpha, type Theme } from '../../theme';
import { BOTTOM, font, L, marks, R, TOP, timeAxis, type LifeMark } from '../homeostatic/homeoDraw';

type Ctx = CanvasRenderingContext2D;

/** Neuron names: 1-4 sensory (front left, front right, back left, back right), 5-8 motor (two per wheel). */
export const NEURON_NAMES = ['front-left sensor', 'front-right sensor', 'back-left sensor', 'back-right sensor', 'left wheel +', 'left wheel −', 'right wheel +', 'right wheel −'];
export const SHORT_NAMES = ['FL', 'FR', 'BL', 'BR', 'L+', 'L−', 'R+', 'R−'];

/** The robot from above: body, heading, wheels, and four sensors colored by the sensory neuron their light goes to. */
export function drawExtRobot(ctx: Ctx, theme: Theme, rx: number, ry: number, rr: number, heading: number, swapped: boolean) {
  const at = (a: number, r: number): [number, number] => [rx + r * Math.cos(-a), ry + r * Math.sin(-a)];
  ctx.fillStyle = theme.surface; ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(rx, ry, rr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  for (const side of [1, -1]) {
    const [mx, my] = at(heading + (side * Math.PI) / 2, rr), tx = Math.cos(-heading) * rr * 0.55, ty = Math.sin(-heading) * rr * 0.55;
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(mx - tx, my - ty); ctx.lineTo(mx + tx, my + ty); ctx.stroke();
  }
  const [hx, hy] = at(heading, rr * 0.75);
  ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(hx, hy); ctx.stroke();
  for (let k = 0; k < 4; k++) {
    const [sx, sy] = at(heading + SENSOR_ANGLES[k], rr), to = swapped ? DIAGONAL[k] : k;
    ctx.fillStyle = neuronColor(theme, to + 1); ctx.strokeStyle = theme.surface; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(3, rr * 0.3), 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  }
}

/** The eight firing rates as bars, with the threshold gamma below which a neuron's incoming weights change. */
export function drawNeurons(ctx: Ctx, theme: Theme, w: number, h: number, z: ArrayLike<number>, gamma: number) {
  const left = 30, top = 8, bottom = 30, gap = 6, bw = (w - left - 6 - gap * (N - 1)) / N;
  // Log scale from 0.001 to 1: resting rates (0.007 at alpha = -5) and the small evolved gammas stay visible
  const ly = linear(-3, 0, h - bottom, top), y = (v: number) => ly(Math.log10(Math.max(1e-3, v)));
  ctx.fillStyle = theme.surface2; ctx.fillRect(left, top, w - left - 6, h - top - bottom);
  // Below gamma: plastic
  ctx.fillStyle = withAlpha(theme.accent, 0.12); ctx.fillRect(left, y(gamma), w - left - 6, h - bottom - y(gamma));
  ctx.strokeStyle = theme.grid; ctx.lineWidth = 1; ctx.fillStyle = theme.muted; ctx.font = font(10); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (const [v, label] of [[0.001, '.001'], [0.01, '.01'], [0.1, '.1'], [1, '1']] as const) {
    const py = Math.round(y(v)) + 0.5; ctx.beginPath(); ctx.moveTo(left, py); ctx.lineTo(w - 6, py); ctx.stroke(); ctx.fillText(label, left - 4, py);
  }
  for (let i = 0; i < N; i++) {
    const x0 = left + i * (bw + gap), below = z[i] <= gamma;
    ctx.fillStyle = neuronColor(theme, i + 1);
    ctx.fillRect(x0, y(z[i]), bw, Math.max(1, h - bottom - y(z[i])));
    if (below) { ctx.strokeStyle = theme.accent; ctx.lineWidth = 2; ctx.strokeRect(x0 + 1, top + 1, bw - 2, h - top - bottom - 2); }
    ctx.fillStyle = theme.text2; ctx.font = font(11, '600'); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(SHORT_NAMES[i], x0 + bw / 2, h - bottom + 4);
    ctx.fillStyle = theme.muted; ctx.font = font(10); ctx.fillText(String(i + 1), x0 + bw / 2, h - bottom + 17);
  }
  ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(left, Math.round(y(gamma)) + 0.5); ctx.lineTo(w - 6, Math.round(y(gamma)) + 0.5); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = theme.accent; ctx.font = font(11, '600'); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
  ctx.fillText(`γ = ${gamma.toFixed(3)}`, w - 8, y(gamma) - 2);
}

export interface StrengthsScene {
  t: number[];
  /** strengths[from * N + to][i]. */
  strengths: number[][];
  n: number;
  span: number;
  beta: number;
  marks: LifeMark[];
  show?: number;
}

/** The connection strengths beta sin(w) that have changed most so far, colored by the neuron they come from. */
export function drawStrengths(ctx: Ctx, theme: Theme, w: number, h: number, s: StrengthsScene): { from: number; to: number }[] {
  const t1 = Math.max(s.span, s.n ? s.t[s.n - 1] : 0);
  const x = linear(0, t1, L, w - R), y = linear(-s.beta, s.beta, h - BOTTOM, TOP);
  ctx.fillStyle = theme.surface2; ctx.fillRect(L, TOP, w - L - R, h - TOP - BOTTOM);
  drawYTicks(ctx, y, L - 4, [-s.beta, 0, s.beta], theme.grid, theme.muted, L, w - R);
  const shown: { from: number; to: number }[] = [];
  if (s.n) {
    const change = s.strengths.map((a, k) => {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < s.n; i++) { if (a[i] < lo) lo = a[i]; if (a[i] > hi) hi = a[i]; }
      return { k, d: hi - lo };
    }).filter((c) => c.d > 0.02 * s.beta).sort((p, q) => q.d - p.d).slice(0, s.show ?? 3);
    ctx.save(); ctx.beginPath(); ctx.rect(L, TOP, w - L - R, h - TOP - BOTTOM); ctx.clip();
    const stride = Math.max(1, Math.floor(s.n / ((w - L - R) * 2)));
    for (const c of change) {
      const a = s.strengths[c.k];
      ctx.strokeStyle = neuronColor(theme, Math.floor(c.k / N) + 1); ctx.lineWidth = 1.6; ctx.beginPath();
      for (let i = 0; i < s.n; i += stride) { const px = x(s.t[i]), py = y(a[i]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.stroke();
      shown.push({ from: Math.floor(c.k / N), to: c.k % N });
    }
    ctx.restore();
  }
  marks(ctx, theme, x, TOP, h - BOTTOM, w, s.marks.map((m) => ({ ...m, label: '' })));
  timeAxis(ctx, theme, x, w, h - BOTTOM, t1);
  ctx.save(); ctx.translate(12, (TOP + h - BOTTOM) / 2); ctx.rotate(-Math.PI / 2); ctx.fillStyle = theme.muted; ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('β sin(w)', 0, 0); ctx.restore();
  return shown;
}

const sig = (v: number) => 1 / (1 + Math.exp(-v));

/** A neuron's resting firing rate against a steady input, for the chosen alpha and alpha = 0, with gamma. */
export function drawRest(ctx: Ctx, theme: Theme, w: number, h: number, alpha: number, gamma: number) {
  const x = linear(0, 10, L, w - R), y = linear(0, 1, h - BOTTOM, TOP);
  ctx.fillStyle = theme.surface2; ctx.fillRect(L, TOP, w - L - R, h - TOP - BOTTOM);
  ctx.fillStyle = withAlpha(theme.accent, 0.12); ctx.fillRect(L, y(gamma), w - L - R, h - BOTTOM - y(gamma));
  drawYTicks(ctx, y, L - 4, [0, 0.5, 1], theme.grid, theme.muted, L, w - R);
  ctx.fillStyle = theme.muted; ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (const t of niceTicks(0, 10, 5)) ctx.fillText(String(t), x(t), h - BOTTOM + 4);
  ctx.textAlign = 'right'; ctx.fillText('steady sensory input I', w - R, h - BOTTOM + 17);
  ctx.save(); ctx.translate(12, (TOP + h - BOTTOM) / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('firing rate z', 0, 0); ctx.restore();
  const curve = (a: number, color: string, dash: number[]) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash(dash); ctx.beginPath();
    for (let px = L; px <= w - R; px++) { const I = (px - L) / (w - L - R) * 10, py = y(sig(a + I)); if (px === L) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.stroke(); ctx.setLineDash([]);
  };
  if (alpha !== 0) curve(0, theme.mutedMark, [5, 4]);
  curve(alpha, theme.text, []);
  const z0 = sig(alpha);
  ctx.fillStyle = z0 <= gamma ? theme.accent : theme.text; ctx.strokeStyle = theme.surface; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x(0), y(z0), 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(L, Math.round(y(gamma)) + 0.5); ctx.lineTo(w - R, Math.round(y(gamma)) + 0.5); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = theme.accent; ctx.font = font(11, '600'); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
  ctx.fillText('γ: weights change below', w - R - 4, y(gamma) - 2);
}

/** A weight pushed steadily in one direction: the strength beta sin(w) keeps cycling; a clipped weight sticks at its bound. */
export function drawSine(ctx: Ctx, theme: Theme, w: number, h: number, beta: number, rate: number) {
  const T = 60, x = linear(0, T, L, w - R), y = linear(-1.1, 1.1, h - BOTTOM, TOP);
  ctx.fillStyle = theme.surface2; ctx.fillRect(L, TOP, w - L - R, h - TOP - BOTTOM);
  drawYTicks(ctx, y, L - 4, [-1, 0, 1], theme.grid, theme.muted, L, w - R);
  timeAxis(ctx, theme, x, w, h - BOTTOM, T);
  ctx.save(); ctx.translate(12, (TOP + h - BOTTOM) / 2); ctx.rotate(-Math.PI / 2); ctx.fillStyle = theme.muted; ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('strength', 0, 0); ctx.restore();
  const plot = (f: (t: number) => number, color: string, dash: number[]) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash(dash); ctx.beginPath();
    for (let px = L; px <= w - R; px++) { const t = ((px - L) / (w - L - R)) * T, py = y(f(t)); if (px === L) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.stroke(); ctx.setLineDash([]);
  };
  plot((t) => Math.max(-beta, Math.min(beta, -beta + (2 * beta * rate * t) / Math.PI)), theme.mutedMark, [5, 4]);
  plot((t) => beta * Math.sin(-Math.PI / 2 + rate * t), theme.text, []);
}
