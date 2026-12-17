// Drawing and hit-testing for the 1974 chemistry ("A factory that makes itself"): substrate as small rings, the
// catalyst as an amber star, links as squares (filled when bonded), bonds as lines, and the room inside a closed cell
// tinted.

import { catalystsOf, enclosure, HOLE, isBonded, K, L, S, type Scl } from '../../../sim/analysis/scl';
import type { Theme } from '../../theme';

export const CATALYST_COLOR = 'var(--series-4)';
export const OLD_COLOR = 'var(--series-2)';

/** What the figures colour specially: links made before step `oldBefore` (the original membrane). */
export interface DrawOptions { oldBefore?: number }

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.45 : r;
    const x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a);
    if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

export function drawScl(ctx: CanvasRenderingContext2D, s: Scl, w: number, theme: Theme, opts: DrawOptions = {}) {
  const cs = w / s.cols, at = (i: number) => [((i % s.cols) + 0.5) * cs, (Math.floor(i / s.cols) + 0.5) * cs];
  ctx.fillStyle = theme.surface2;
  ctx.fillRect(0, 0, w, s.rows * cs);
  // The room inside each closed cell
  for (const k of catalystsOf(s)) {
    const e = enclosure(s, k);
    if (!e.closed) continue;
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.16;
    for (const i of e.region) ctx.fillRect((i % s.cols) * cs, Math.floor(i / s.cols) * cs, cs, cs);
    ctx.globalAlpha = 1;
  }
  const old = (i: number) => opts.oldBefore !== undefined && s.born[i] >= 0 && s.born[i] < opts.oldBefore;
  // Bonds
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, cs * 0.14);
  for (let i = 0; i < s.cell.length; i++) {
    if (s.cell[i] !== L) continue;
    for (const p of [s.b1[i], s.b2[i]]) {
      if (p <= i) continue;
      const [x1, y1] = at(i), [x2, y2] = at(p);
      ctx.strokeStyle = theme.text2;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
  }
  const series2 = theme.series[1], amber = theme.series[3];
  for (let i = 0; i < s.cell.length; i++) {
    const v = s.cell[i];
    if (v === HOLE) continue;
    const [x, y] = at(i);
    if (v === S) {
      ctx.strokeStyle = theme.muted; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, cs * 0.16), 0, 2 * Math.PI); ctx.stroke();
    } else if (v === K) {
      ctx.fillStyle = amber; star(ctx, x, y, cs * 0.46); ctx.fill();
      ctx.strokeStyle = theme.text; ctx.lineWidth = 1; ctx.stroke();
    } else {
      const h = cs * 0.58, c = old(i) ? series2 : theme.accent;
      ctx.lineWidth = Math.max(1.2, cs * 0.1);
      ctx.strokeStyle = c;
      ctx.fillStyle = isBonded(s, i) ? c : theme.surface;
      ctx.beginPath(); ctx.rect(x - h / 2, y - h / 2, h, h); ctx.fill(); ctx.stroke();
    }
  }
}

/** The link whose centre is nearest (x, y), in cells, within `reach` cells; -1 if none. */
export function nearestLink(s: Scl, x: number, y: number, reach = 0.9): number {
  let best = -1, bd = reach * reach;
  const r0 = Math.floor(y), c0 = Math.floor(x);
  for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) {
    if (r < 0 || c < 0 || r >= s.rows || c >= s.cols || s.cell[r * s.cols + c] !== L) continue;
    const d = (c + 0.5 - x) ** 2 + (r + 0.5 - y) ** 2;
    if (d < bd) { bd = d; best = r * s.cols + c; }
  }
  return best;
}

/** Links made before step `before` that are still there. */
export function oldLinks(s: Scl, before: number): number {
  let n = 0;
  for (let i = 0; i < s.cell.length; i++) if (s.cell[i] === L && s.born[i] >= 0 && s.born[i] < before) n++;
  return n;
}
