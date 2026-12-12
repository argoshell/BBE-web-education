// Drawing for the light-powered robot of Di Paolo (2003): its four sensor-to-motor maps, and its battery level over a
// whole run with the bounds outside which the maps change.

import { mapValue } from '../../../sim/agents/battery/model';
import { drawYTicks, linear, niceTicks } from '../../plot';
import { neuronColor, withAlpha, type Theme } from '../../theme';
import { BOTTOM, columns, font, L, marks, R, TOP, timeAxis, type LifeMark } from './homeoDraw';

type Ctx = CanvasRenderingContext2D;

export interface MapsScene {
  /** The 16 y-values: map (sensor s, motor m) at 4 * (2 s + m). */
  y: ArrayLike<number>;
  /** What the left and right sensor send to the maps now (after any swap), and whether they are swapped. */
  sL: number;
  sR: number;
  swapped: boolean;
  /** The maps are changing at random (battery out of bounds). */
  changing: boolean;
  innerX: [number, number];
  max: number;
}

/**
 * Four small plots, one per map: rows by sensor (left, right), columns by motor (left, right). Sensor and motor
 * names are colored like the robot's sensors and motors in the arena.
 */
export function drawMaps(ctx: Ctx, theme: Theme, w: number, h: number, s: MapsScene) {
  const gap = 10, left = 30, top = 18, bottom = 16;
  const cw = (w - left - gap) / 2, ch = (h - top - bottom - gap) / 2;
  ctx.font = font(11, '600'); ctx.textBaseline = 'bottom'; ctx.textAlign = 'center';
  ctx.fillStyle = neuronColor(theme, 1); ctx.fillText('left motor', left + cw / 2, top - 4);
  ctx.fillStyle = neuronColor(theme, 2); ctx.fillText('right motor', left + cw + gap + cw / 2, top - 4);
  for (let si = 0; si < 2; si++) {
    const y0 = top + si * (ch + gap);
    ctx.save(); ctx.translate(10, y0 + ch / 2); ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = neuronColor(theme, 3 + si); ctx.font = font(11, '600'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(si === 0 ? 'left sensor' : 'right sensor', 0, 0); ctx.restore();
    for (let mi = 0; mi < 2; mi++) {
      const x0 = left + mi * (cw + gap);
      const X = linear(0, s.max, x0, x0 + cw), Y = linear(-10, 10, y0 + ch, y0);
      ctx.fillStyle = s.changing ? withAlpha(theme.accent, 0.1) : theme.surface2; ctx.fillRect(x0, y0, cw, ch);
      ctx.strokeStyle = theme.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, Math.round(Y(0)) + 0.5); ctx.lineTo(x0 + cw, Math.round(Y(0)) + 0.5); ctx.stroke();
      const off = 4 * (2 * si + mi), xs = [0, s.innerX[0], s.innerX[1], s.max];
      ctx.strokeStyle = s.changing ? theme.accent : theme.text; ctx.lineWidth = 1.6; ctx.beginPath();
      xs.forEach((x, k) => (k ? ctx.lineTo(X(x), Y(s.y[off + k])) : ctx.moveTo(X(x), Y(s.y[off + k]))));
      ctx.stroke();
      ctx.fillStyle = s.changing ? theme.accent : theme.text;
      for (let k = 0; k < 4; k++) ctx.fillRect(X(xs[k]) - 2.5, Y(s.y[off + k]) - 2.5, 5, 5);
      // The current reading and what the map gives for it
      const now = si === 0 ? s.sL : s.sR, out = mapValue(now, s.y, off, s.innerX, s.max);
      const px = X(Math.min(now, s.max)), py = Y(out);
      ctx.strokeStyle = neuronColor(theme, 3 + si); ctx.lineWidth = 1.2; ctx.setLineDash([3, 2]);
      ctx.beginPath(); ctx.moveTo(px, y0 + ch); ctx.lineTo(px, py); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = neuronColor(theme, 3 + si); ctx.strokeStyle = theme.surface; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(px, py, 4, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.fillStyle = theme.muted; ctx.font = font(10); ctx.textBaseline = 'top'; ctx.textAlign = 'left';
      if (si === 1) { ctx.fillText('0', x0, y0 + ch + 2); ctx.textAlign = 'right'; ctx.fillText(String(s.max), x0 + cw, y0 + ch + 2); }
      if (mi === 0) { ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText('10', x0 - 3, Y(10) + 5); ctx.fillText('−10', x0 - 3, Y(-10) - 5); }
    }
  }
}

export interface BatteryScene {
  /** Start time and mean battery level of each completed light. */
  t: number[];
  E: number[];
  n: number;
  /** Time the plot spans at least. */
  span: number;
  marks: LifeMark[];
  Emin: number;
  Emax: number;
}

/** The battery level over the run (mean per light, one stroke per pixel column), with the bounds shaded. */
export function drawBattery(ctx: Ctx, theme: Theme, w: number, h: number, s: BatteryScene) {
  const t1 = Math.max(s.span, s.n ? s.t[s.n - 1] : 0);
  let top = 0;
  for (let i = 0; i < s.n; i++) if (s.E[i] > top) top = s.E[i];
  const yMax = Math.max(12, Math.ceil(top / 4) * 4);
  const x = linear(0, t1, L, w - R), y = linear(0, yMax, h - BOTTOM, TOP);
  ctx.fillStyle = theme.surface2; ctx.fillRect(L, TOP, w - L - R, h - TOP - BOTTOM);
  // Out of bounds (below Emin, and above Emax when it is on the plot): the maps change there
  ctx.fillStyle = withAlpha(theme.accent, 0.1);
  ctx.fillRect(L, y(s.Emin), w - L - R, h - BOTTOM - y(s.Emin));
  if (s.Emax < yMax) ctx.fillRect(L, TOP, w - L - R, y(s.Emax) - TOP);
  drawYTicks(ctx, y, L - 4, niceTicks(0, yMax, 4), theme.grid, theme.muted, L, w - R);
  ctx.strokeStyle = theme.accent; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(L, Math.round(y(s.Emin)) + 0.5); ctx.lineTo(w - R, Math.round(y(s.Emin)) + 0.5); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = theme.accent; ctx.font = font(11, '600'); ctx.textAlign = 'right'; ctx.textBaseline = 'top';
  ctx.fillText('lower bound: maps change below', w - R - 4, y(s.Emin) + 3);
  timeAxis(ctx, theme, x, w, h - BOTTOM, t1);
  ctx.save(); ctx.translate(12, (TOP + h - BOTTOM) / 2); ctx.rotate(-Math.PI / 2); ctx.fillStyle = theme.muted; ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('battery', 0, 0); ctx.restore();
  ctx.strokeStyle = theme.text; ctx.lineWidth = 1;
  columns(ctx, x, y, s.t, s.E, s.n, w);
  marks(ctx, theme, x, TOP, h - BOTTOM, w, s.marks);
}
