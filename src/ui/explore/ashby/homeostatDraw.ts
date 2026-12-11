// Drawing for the Homeostat figures: the needles in their troughs, and a record laid out as Ashby printed his
// (one row for each unit's needle, time running along, and a line U carrying a mark at each move of a uniselector).

import { CRITICAL, TRAVEL } from '../../../sim/analysis/ashby3';
import { linear } from '../../plot';
import type { Theme } from '../../theme';
import { polyline } from '../ctrnn/draw';

type Ctx = CanvasRenderingContext2D;

/** The needles seen from the front: each pivots at the bottom and its tip sweeps the trough; ticks mark 45 degrees. */
/** Rows of dials: one, or two when more than two needles side by side would be too small to read (on a phone). */
export const needleRows = (n: number, w: number) => (n > 2 && w < 480 ? 2 : 1);
/** A height for the dials' canvas at width w: about the same size of dial in either layout. */
export const needleHeight = (n: number, w: number) => (needleRows(n, w) === 2 ? 2 * Math.min(110, Math.max(80, w * 0.2 + 40)) : 130);

export function drawNeedles(ctx: Ctx, theme: Theme, w: number, h: number, x: number[], colors: string[], labels: string[]) {
  const n = x.length, rows = needleRows(n, w), cols = Math.ceil(n / rows);
  const cell = w / cols, cellH = h / rows, r = Math.min(cell * 0.4, cellH - 40);
  ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (let i = 0; i < n; i++) {
    // Each dial (trough above, label below the pivot) is centred in its cell
    const row = Math.floor(i / cols), cx = cell * ((i % cols) + 0.5), cy = cellH * row + cellH / 2 + (r - 12) / 2;
    const at = (a: number, rr: number): [number, number] => [cx + rr * Math.sin(a), cy - rr * Math.cos(a)];
    // The trough
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 5; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2 - TRAVEL, -Math.PI / 2 + TRAVEL); ctx.stroke();
    // Its ends, the centre, and the limits beyond which the relay closes
    ctx.lineWidth = 2;
    for (const a of [-TRAVEL, TRAVEL]) { ctx.beginPath(); ctx.moveTo(...at(a, r - 7)); ctx.lineTo(...at(a, r + 7)); ctx.stroke(); }
    ctx.strokeStyle = theme.muted; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(...at(0, r - 6)); ctx.lineTo(...at(0, r + 6)); ctx.stroke();
    ctx.strokeStyle = theme.text; ctx.lineWidth = 2; ctx.setLineDash([2, 3]);
    for (const a of [-CRITICAL, CRITICAL]) { ctx.beginPath(); ctx.moveTo(...at(a, r - 12)); ctx.lineTo(...at(a, r + 9)); ctx.stroke(); }
    ctx.setLineDash([]);
    // The needle
    const out = Math.abs(x[i]) > CRITICAL;
    ctx.strokeStyle = colors[i]; ctx.lineWidth = out ? 4.5 : 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(...at(x[i], r - 1)); ctx.stroke();
    ctx.fillStyle = colors[i]; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.lineCap = 'butt';
    ctx.fillStyle = theme.text2; ctx.fillText(labels[i], cx, cy + 8);
  }
}

export interface RecordRow { label: string; color: string; t: number[]; v: number[] }

/**
 * A record in the manner of Figure 8/4/1: a row for each needle with its centre line and, dotted, the two limits;
 * letters above for what the operator did; a bottom line U with a mark at each move of a uniselector (left out when
 * `marks` is null).
 */
export function drawRecord(ctx: Ctx, theme: Theme, w: number, h: number, tr: [number, number], rows: RecordRow[], marks: { t: number; color: string }[] | null, events: { t: number; label: string }[]) {
  const left = 26, right = 8, top = 18, uRow = marks ? 22 : 0, bottom = 20;
  const x = linear(tr[0], tr[1], left, w - right), rowH = (h - top - uRow - bottom) / rows.length;
  ctx.fillStyle = theme.surface2; ctx.fillRect(left, top, w - left - right, h - top - bottom);
  ctx.font = '600 12px system-ui, sans-serif'; ctx.textBaseline = 'middle';
  ctx.save(); ctx.beginPath(); ctx.rect(left, 0, w - left - right, h); ctx.clip();
  // What the operator did
  ctx.textAlign = 'center';
  let lastLabel = -Infinity;
  for (const e of events) {
    if (e.t < tr[0]) continue;
    ctx.strokeStyle = theme.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x(e.t), top); ctx.lineTo(x(e.t), h - bottom); ctx.stroke();
    // Labels of events close together are moved along so that they do not overprint
    const lx = Math.max(x(e.t), lastLabel + ctx.measureText(e.label).width + 4);
    ctx.fillStyle = theme.text2; ctx.fillText(e.label, lx, 8);
    lastLabel = lx;
  }
  ctx.restore();
  rows.forEach((row, i) => {
    const mid = top + rowH * (i + 0.5), y = linear(-TRAVEL, TRAVEL, mid + rowH * 0.46, mid - rowH * 0.46);
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(left, mid); ctx.lineTo(w - right, mid); ctx.stroke();
    ctx.strokeStyle = theme.muted; ctx.setLineDash([2, 4]);
    for (const c of [-CRITICAL, CRITICAL]) { ctx.beginPath(); ctx.moveTo(left, y(c)); ctx.lineTo(w - right, y(c)); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.save(); ctx.beginPath(); ctx.rect(left, top, w - left - right, h - top - bottom); ctx.clip();
    ctx.strokeStyle = row.color; ctx.lineWidth = 2;
    polyline(ctx, row.t.map((t, k): [number, number] => [x(t), y(row.v[k])])); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = row.color; ctx.textAlign = 'center'; ctx.fillText(row.label, left / 2, mid);
  });
  // The line U
  if (marks) {
    const uy = h - bottom - uRow / 2;
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(left, uy + 5); ctx.lineTo(w - right, uy + 5); ctx.stroke();
    ctx.fillStyle = theme.text2; ctx.textAlign = 'center'; ctx.fillText('U', left / 2, uy);
    ctx.lineWidth = 2.5;
    for (const m of marks) { if (m.t < tr[0]) continue; ctx.strokeStyle = m.color; ctx.beginPath(); ctx.moveTo(x(m.t), uy + 5); ctx.lineTo(x(m.t), uy - 8); ctx.stroke(); }
  }
  ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('time', (left + w - right) / 2, h - 5);
}
