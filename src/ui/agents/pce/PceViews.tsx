// Views for the perceptual crossing lab: the ring at the current time, a space-time strip of the trial, and the
// score of every trial setup.

import { RING, WIDTH } from '../../../sim/agents/pce/body';
import type { Recording } from '../../../sim/core/recording';
import { useCanvas } from '../../hooks/useCanvas';
import { neuronColor, useTheme, withAlpha } from '../../theme';

export function PceRing({ rec, idx, height = 300 }: { rec: Recording; idx: number; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const c = rec.channels, k = Math.min(idx, rec.t.length - 1);
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 28;
    const at = (x: number, rr: number): [number, number] => { const a = (2 * Math.PI * x) / RING - Math.PI / 2; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
    ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    const radius = [r + 14, r - 14], col = [neuronColor(theme, 1), neuronColor(theme, 2)], size = Math.max(5, (WIDTH / RING) * Math.PI * r * 1.1);
    for (let a = 0; a < 2; a++) {
      const [ox, oy] = at(c[`ob${a + 1}`][k], radius[a]);
      ctx.fillStyle = theme.muted; ctx.fillRect(ox - size, oy - size, 2 * size, 2 * size);
      const [sx, sy] = at(c[`sh${a + 1}`][k], radius[a]);
      ctx.setLineDash([3, 3]); ctx.strokeStyle = col[a]; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, size, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    for (let a = 0; a < 2; a++) {
      const [x, y] = at(c[`x${a + 1}`][k], radius[a]);
      if (c[`sig${a + 1}`][k]) { ctx.strokeStyle = theme.text; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, size + 5, 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = col[a]; ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
    }
    const src = (v: number) => ['nothing', 'the other agent', 'a shadow', 'its object'][v] ?? '';
    ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = theme.text2;
    ctx.fillText(`step ${k}`, cx, cy - 18);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`agent 1 (outer) feels ${src(c.src1[k])}`, cx, cy + 2);
    ctx.fillText(`agent 2 (inner) feels ${src(c.src2[k])}`, cx, cy + 17);
    ctx.fillText(`distance ${c.dist[k].toFixed(1)}`, cx, cy + 34);
  }, [rec, idx, theme]);
  return <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label="Agents on the ring with their shadows (dashed) and fixed objects (squares)" /></div>;
}

/** Positions over the whole trial (time down), with the current time marked; click to seek. */
export function PceStrip({ rec, idx, onSeek, height = 220 }: { rec: Recording; idx: number; onSeek: (i: number) => void; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const n = rec.t.length, x = (p: number) => 34 + (p / RING) * (w - 42), y = (k: number) => 6 + (k / Math.max(1, n - 1)) * (h - 12);
    ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
    const c = rec.channels;
    ctx.fillStyle = withAlpha(theme.muted, 0.35);
    for (const o of [c.ob1[0], c.ob2[0]]) ctx.fillRect(x(o) - 1.5, 0, 3, h);
    const col = [neuronColor(theme, 1), neuronColor(theme, 2)];
    for (let a = 0; a < 2; a++) {
      const xs = c[`x${a + 1}`];
      ctx.strokeStyle = col[a]; ctx.lineWidth = 1.4; ctx.beginPath();
      for (let k = 0; k < n; k++) { if (k && Math.abs(xs[k] - xs[k - 1]) > RING / 2) ctx.moveTo(x(xs[k]), y(k)); else if (k) ctx.lineTo(x(xs[k]), y(k)); else ctx.moveTo(x(xs[k]), y(k)); }
      ctx.stroke();
    }
    ctx.strokeStyle = theme.text; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(30, y(idx)); ctx.lineTo(w - 6, y(idx)); ctx.stroke();
    ctx.fillStyle = theme.muted; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const t of [0, 500, 1000, 1500, 2000]) if (t < n) ctx.fillText(String(t), 28, y(t));
  }, [rec, idx, theme]);
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label="Agent positions over the trial (time runs down)" style={{ cursor: 'pointer' }}
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSeek(Math.max(0, Math.min(rec.t.length - 1, Math.round(((e.clientY - r.top - 6) / (r.height - 12)) * (rec.t.length - 1))))); }} />
    </div>
  );
}

/** Score of each of the 30 trial setups; click a bar to run that trial. */
export function PceTrialBars({ scores, selected, onSelect, height = 150 }: { scores: number[]; selected: number; onSelect: (t: number) => void; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const n = Math.max(1, scores.length), bw = (w - 40) / n, y = (v: number) => h - 18 - Math.max(0, Math.min(1, v)) * (h - 30);
    ctx.fillStyle = theme.surface2; ctx.fillRect(34, 6, w - 40, h - 24);
    ctx.fillStyle = theme.muted; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of [0, 0.5, 1]) { ctx.fillText(String(v), 30, y(v)); ctx.strokeStyle = theme.grid; ctx.beginPath(); ctx.moveTo(34, y(v)); ctx.lineTo(w - 6, y(v)); ctx.stroke(); }
    scores.forEach((s, t) => { ctx.fillStyle = t === selected ? theme.accent : withAlpha(theme.text2, 0.6); ctx.fillRect(34 + t * bw + 1, y(s), bw - 2, h - 18 - y(s)); });
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    scores.forEach((_, t) => { if (t % 5 === 0) ctx.fillText(String(t + 1), 34 + (t + 0.5) * bw, h - 14); });
  }, [scores, selected, theme]);
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label="Score of each trial setup (0.5 is chance)" style={{ cursor: 'pointer' }}
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); const t = Math.floor(((e.clientX - r.left - 34) / (r.width - 40)) * scores.length); if (t >= 0 && t < scores.length) onSelect(t); }} />
    </div>
  );
}
