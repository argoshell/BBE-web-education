// The hearth of the cat-and-kitten figures (parts 2 and 3 of the Ashby walkthrough): the fire, the floor with the
// strip on which the skin is neither burned nor chilled, a fallen coal, and the animal sitting facing the fire.

import { FIRE, FIRE_ROOM, SKIN_LIMITS } from '../../../sim/analysis/ashby2';
import { linear } from '../../plot';
import { withAlpha, type Theme } from '../../theme';
import { dot } from '../ctrnn/draw';
import type { Scale } from './plotDraw';

type Ctx = CanvasRenderingContext2D;

function drawAnimal(ctx: Ctx, px: number, gy: number, small: boolean, color: string) {
  const k = small ? 0.7 : 1;
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 3 * k; ctx.lineCap = 'round';
  // Sitting, facing the fire: body, head, ears, tail
  ctx.beginPath(); ctx.ellipse(px + 4 * k, gy - 15 * k, 13 * k, 15 * k, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px - 7 * k, gy - 34 * k, 9 * k, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(px - 15 * k, gy - 38 * k); ctx.lineTo(px - 13 * k, gy - 49 * k); ctx.lineTo(px - 7 * k, gy - 42 * k); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(px - 6 * k, gy - 42 * k); ctx.lineTo(px - 1 * k, gy - 49 * k); ctx.lineTo(px + 2 * k, gy - 38 * k); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(px + 15 * k, gy - 4 * k); ctx.quadraticCurveTo(px + 30 * k, gy - 4 * k, px + 28 * k, gy - 20 * k); ctx.stroke();
  ctx.lineCap = 'butt';
}

export interface HearthScene {
  /** The animal's distance from the fire (m). */
  x: number;
  /** The fire's present size. */
  burning: number;
  coalHeat: number;
  coalAt: number;
  /** Drawn smaller: a kitten. */
  small: boolean;
  /** Whether its skin temperature is within limits. */
  inside: boolean;
}

/** Draws the scene and returns the scale from metres to pixels along the floor. */
export function drawHearth(ctx: Ctx, theme: Theme, w: number, h: number, o: HearthScene): Scale {
  const good = theme.series[2], bad = theme.series[7], flame = theme.series[1];
  const sx = linear(0, 5.4, 34, w - 10), gy = h - 34;
  // Where on the floor the skin would be neither burned nor chilled
  const near = Math.sqrt(o.burning / (SKIN_LIMITS[1] - FIRE.room)), far = Math.min(FIRE_ROOM[1], Math.sqrt(o.burning / (SKIN_LIMITS[0] - FIRE.room)));
  ctx.fillStyle = withAlpha(good, 0.2); ctx.fillRect(sx(near), gy, sx(far) - sx(near), 10);
  ctx.strokeStyle = theme.axis; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(4, gy); ctx.lineTo(w - 4, gy); ctx.stroke();
  // The far wall
  ctx.beginPath(); ctx.moveTo(sx(FIRE_ROOM[1]) + 14, gy); ctx.lineTo(sx(FIRE_ROOM[1]) + 14, 20); ctx.stroke();
  // The fire: bigger when fiercer
  const fh = 22 + o.burning * 0.75, fw = 12 + o.burning * 0.18, fx = 18;
  ctx.fillStyle = flame; ctx.beginPath(); ctx.moveTo(fx - fw, gy); ctx.quadraticCurveTo(fx - fw, gy - fh * 0.5, fx, gy - fh); ctx.quadraticCurveTo(fx + fw, gy - fh * 0.5, fx + fw, gy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = theme.series[3]; ctx.beginPath(); ctx.moveTo(fx - fw * 0.5, gy); ctx.quadraticCurveTo(fx - fw * 0.5, gy - fh * 0.3, fx, gy - fh * 0.55); ctx.quadraticCurveTo(fx + fw * 0.5, gy - fh * 0.3, fx + fw * 0.5, gy); ctx.closePath(); ctx.fill();
  // A coal that has fallen beside the animal, while it is still hot
  if (o.coalHeat > 0.7) dot(ctx, sx(o.coalAt), gy - 4, 4.5, withAlpha(flame, Math.min(1, 0.25 + o.coalHeat / 10)), theme.surface);
  drawAnimal(ctx, sx(o.x), gy, o.small, o.inside ? theme.text : bad);
  ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (let m = 1; m <= 5; m++) { ctx.fillText(`${m} m`, sx(m), gy + 14); ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx(m), gy); ctx.lineTo(sx(m), gy + 4); ctx.stroke(); }
  return sx;
}
