// Canvas drawings shared by the figures of "Rhythms that homeostasis makes and mends".

import { LB, UB } from '../../../sim/analysis/homeorhythm';
import { drawXAxis, drawYTicks, linear, niceTicks, type Scale } from '../../plot';
import type { Theme } from '../../theme';
import type { PlasticHistory } from './usePlastic';

const FONT = '11px system-ui, sans-serif';

export function yLabel(ctx: CanvasRenderingContext2D, text: string, y: number, color: string) {
  ctx.save(); ctx.fillStyle = color; ctx.font = FONT; ctx.translate(11, y); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 0); ctx.restore();
}

/** The range neurons try to stay in. */
export function drawTarget(ctx: CanvasRenderingContext2D, y: Scale, x0: number, x1: number, theme: Theme) {
  ctx.fillStyle = theme.stance; ctx.fillRect(x0, y(UB), x1 - x0, y(LB) - y(UB));
}

/** Outputs over the last `win` time units, with the target range and the moments plasticity was switched. */
export function drawOutputs(ctx: CanvasRenderingContext2D, w: number, h: number, theme: Theme, hist: PlasticHistory, now: number, win: number, switches: { t: number; on: boolean }[]) {
  const L = 40, R = w - 8, T = 18, B = h - 32, t1 = Math.max(win, now), x = linear(t1 - win, t1, L, R), y = linear(0, 1, B, T);
  drawTarget(ctx, y, L, R, theme);
  drawYTicks(ctx, y, L - 5, [0, 0.5, 1], theme.grid, theme.muted, L, R);
  drawXAxis(ctx, x, B, L, R, niceTicks(t1 - win, t1, w < 420 ? 4 : 6), theme.axis, theme.muted, 'time');
  yLabel(ctx, 'output', (T + B) / 2, theme.muted);
  ctx.save(); ctx.beginPath(); ctx.rect(L, 0, R - L, h); ctx.clip();
  switches.forEach((s, i) => {
    const px = Math.round(x(s.t)) + 0.5;
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 1; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(px, 4); ctx.lineTo(px, B); ctx.stroke(); ctx.setLineDash([]);
    // Leave out a label that would run into the next one
    const next = switches[i + 1];
    if (!next || x(next.t) - px > 70) { ctx.fillStyle = theme.text2; ctx.font = FONT; ctx.textBaseline = 'top'; const fits = px + 70 < R; ctx.textAlign = fits ? 'left' : 'right'; ctx.fillText(s.on ? 'plasticity on' : 'plasticity off', px + (fits ? 4 : -4), 3); }
  });
  ctx.lineWidth = 2; ctx.lineJoin = 'round';
  hist.o.forEach((o, i) => {
    ctx.strokeStyle = theme.series[i]; ctx.beginPath();
    for (let k = 0; k < o.length; k++) { const px = x(hist.t[k]), py = y(o[k]); if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke();
  });
  ctx.restore();
}

export interface Diagram {
  /** Where the neuron rests for each bias, in order along the curve. */
  rest: { bias: number; o: number; stable: boolean }[];
  /** Lowest and highest output of the rhythm at each bias, where there is one with the bias held. */
  held?: { bias: number; range: [number, number] | null }[];
  view: [number, number];
}

/** Neuron 1's output against its bias: resting states, rhythms with the bias held, the target range and the recent path. */
export function drawDiagram(ctx: CanvasRenderingContext2D, w: number, h: number, theme: Theme, d: Diagram, hist: PlasticHistory, trail: number) {
  const L = 40, R = w - 8, T = 8, B = h - 34, x = linear(d.view[0], d.view[1], L, R), y = linear(0, 1, B, T);
  ctx.fillStyle = theme.surface; ctx.fillRect(L, T, R - L, B - T);
  drawTarget(ctx, y, L, R, theme);
  drawYTicks(ctx, y, L - 5, [0, 0.5, 1], theme.grid, theme.muted, L, R);
  drawXAxis(ctx, x, B, L, R, niceTicks(d.view[0], d.view[1], w < 420 ? 4 : 6), theme.axis, theme.muted, 'bias of neuron 1');
  yLabel(ctx, 'output of neuron 1', (T + B) / 2, theme.muted);
  ctx.save(); ctx.beginPath(); ctx.rect(L, T - 3, R - L, B - T + 6); ctx.clip();
  if (d.held) {
    const step = d.held.length > 1 ? d.held[1].bias - d.held[0].bias : 0;
    ctx.fillStyle = theme.series[3]; ctx.globalAlpha = 0.4;
    d.held.forEach(({ range }, i) => { if (!range) return; const at = (q: number) => Math.round(x(d.held![0].bias + (q - 0.5) * step)), a = at(i), b = at(i + 1); ctx.fillRect(a, y(range[1]), b - a, y(range[0]) - y(range[1])); });
    ctx.globalAlpha = 1;
  }
  // Resting states solid, unstable equilibria dashed
  ctx.strokeStyle = theme.series[0]; ctx.lineWidth = 2;
  for (let k = 1, from = 0; k <= d.rest.length; k++) {
    if (k < d.rest.length && d.rest[k].stable === d.rest[from].stable) continue;
    ctx.setLineDash(d.rest[from].stable ? [] : [4, 4]); ctx.beginPath();
    for (let q = from; q <= Math.min(k, d.rest.length - 1); q++) { const px = x(d.rest[q].bias), py = y(d.rest[q].o); if (q > from) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke(); from = k;
  }
  ctx.setLineDash([]);
  const n = hist.t.length;
  if (n) {
    const from = Math.max(0, hist.t.findIndex((t) => t >= hist.t[n - 1] - trail));
    ctx.strokeStyle = theme.text; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.75; ctx.beginPath();
    for (let k = from; k < n; k++) { const px = x(hist.bias[k]), py = y(hist.o[0][k]); if (k > from) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(x(hist.bias[n - 1]), y(hist.o[0][n - 1]), 5.5, 0, 2 * Math.PI); ctx.fillStyle = theme.text; ctx.fill(); ctx.strokeStyle = theme.surface; ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.restore();
}
