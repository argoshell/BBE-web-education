// Trajectories in a 3-D state space, drawn in perspective and turned by dragging (Beer & Williams 2015, Figures 6
// and 7 show the interneurons' state space this way). Keys also turn it, for keyboard users.

import { useRef, useState } from 'react';
import { useCanvas } from '../../hooks/useCanvas';
import { useTheme } from '../../theme';

export type Vec3 = [number, number, number];

export interface Path3 {
  points: Vec3[];
  color: string;
  width?: number;
  alpha?: number;
}

export interface Mark3 {
  at: Vec3;
  color: string;
  /** filled dot, ring, or cross (e.g. stable point, unstable point, saddle) */
  kind?: 'dot' | 'ring' | 'cross';
  r?: number;
}

interface Props {
  paths: Path3[];
  marks?: Mark3[];
  /** Points joined in order, e.g. the curve of states where a pair of rays first meets the object. */
  curves?: Path3[];
  labels: [string, string, string];
  /** Shared range for the three axes (default: from the data). */
  range?: [Vec3, Vec3];
  height?: number;
  ariaLabel: string;
}

function bounds(paths: Path3[], marks: Mark3[]): [Vec3, Vec3] {
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  const add = (p: Vec3) => { for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } };
  for (const p of paths) p.points.forEach(add);
  marks.forEach((m) => add(m.at));
  for (let k = 0; k < 3; k++) if (!(hi[k] > lo[k])) { lo[k] -= 1; hi[k] += 1; }
  return [lo, hi];
}

export function StateSpace3D({ paths, marks = [], curves = [], labels, range, height = 340, ariaLabel }: Props) {
  const theme = useTheme();
  const [view, setView] = useState({ az: -0.7, el: 0.35 });
  const drag = useRef<{ x: number; y: number; az: number; el: number } | null>(null);
  const [lo, hi] = range ?? bounds([...paths, ...curves], marks);

  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    // normalize each axis to [-1, 1], rotate about the vertical (third axis up) then tilt, then perspective
    const ce = Math.cos(view.el), se = Math.sin(view.el), dist = 5;
    const rawAt = (az: number) => {
      const ca = Math.cos(az), sa = Math.sin(az);
      return (p: Vec3): [number, number, number] => {
        const x = (2 * (p[0] - lo[0])) / (hi[0] - lo[0]) - 1, y = (2 * (p[1] - lo[1])) / (hi[1] - lo[1]) - 1, z = (2 * (p[2] - lo[2])) / (hi[2] - lo[2]) - 1;
        const x1 = ca * x - sa * y, y1 = sa * x + ca * y;
        const y2 = ce * y1 - se * z, z2 = se * y1 + ce * z;
        const f = dist / (dist + y2);
        return [x1 * f, z2 * f, y2];
      };
    };
    const raw = rawAt(view.az);
    // fit the box to the canvas over every turn about the vertical, so dragging sideways does not rescale it
    const all: Vec3[] = [];
    for (const a of [lo[0], hi[0]]) for (const b of [lo[1], hi[1]]) for (const c of [lo[2], hi[2]]) all.push([a, b, c]);
    let ex = 0, ey0 = Infinity, ey1 = -Infinity;
    for (let k = 0; k < 24; k++) {
      const r = rawAt((k / 24) * 2 * Math.PI);
      for (const c of all) { const [u, v] = r(c); ex = Math.max(ex, Math.abs(u)); ey0 = Math.min(ey0, v); ey1 = Math.max(ey1, v); }
    }
    const M = 24, scale = Math.min((w - 2 * M) / (2 * ex), (h - 2 * M) / (ey1 - ey0));
    const cx = w / 2, cy = h / 2 + (scale * (ey0 + ey1)) / 2;
    const proj = (p: Vec3): [number, number, number] => { const [u, v, d] = raw(p); return [cx + scale * u, cy - scale * v, d]; };
    // box
    const corners = all;
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++)
      for (let j = i + 1; j < 8; j++) {
        const d = [0, 1, 2].filter((k) => corners[i][k] !== corners[j][k]).length;
        if (d !== 1) continue;
        const [x0, y0] = proj(corners[i]), [x1, y1] = proj(corners[j]);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
    // axis labels at the middle of three edges from the low corner
    ctx.fillStyle = theme.muted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let k = 0; k < 3; k++) {
      const p: Vec3 = [lo[0], lo[1], lo[2]];
      p[k] = (lo[k] + hi[k]) / 2;
      const [x, y] = proj(p);
      ctx.fillText(labels[k], x + (k === 2 ? -14 : 0), y + (k === 2 ? 0 : 12));
    }
    const line = (p: Path3) => {
      if (p.points.length < 2) return;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = p.alpha ?? 1;
      ctx.lineWidth = p.width ?? 1.4;
      ctx.beginPath();
      p.points.forEach((q, i) => { const [x, y] = proj(q); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    paths.forEach(line);
    curves.forEach(line);
    for (const m of marks) {
      const [x, y] = proj(m.at), r = m.r ?? 4;
      ctx.strokeStyle = m.color;
      ctx.fillStyle = m.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (m.kind === 'cross') {
        ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x - r, y + r); ctx.lineTo(x + r, y - r); ctx.stroke();
      } else {
        ctx.arc(x, y, r, 0, 2 * Math.PI);
        if (m.kind === 'ring') { ctx.fillStyle = theme.surface; ctx.fill(); ctx.stroke(); } else ctx.fill();
      }
    }
  }, [paths, marks, curves, view, theme, lo, hi, labels]);

  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label={`${ariaLabel}. Drag, or use the arrow keys, to turn it.`} tabIndex={0}
        style={{ cursor: 'grab', touchAction: 'none' }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ...view }; }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          setView({ az: d.az - (e.clientX - d.x) * 0.01, el: Math.max(-1.4, Math.min(1.4, d.el + (e.clientY - d.y) * 0.01)) });
        }}
        onPointerUp={() => { drag.current = null; }}
        onKeyDown={(e) => {
          const step = 0.1;
          if (e.key === 'ArrowLeft') setView((v) => ({ ...v, az: v.az + step }));
          else if (e.key === 'ArrowRight') setView((v) => ({ ...v, az: v.az - step }));
          else if (e.key === 'ArrowUp') setView((v) => ({ ...v, el: Math.min(1.4, v.el + step) }));
          else if (e.key === 'ArrowDown') setView((v) => ({ ...v, el: Math.max(-1.4, v.el - step) }));
          else return;
          e.preventDefault();
        }} />
    </div>
  );
}
