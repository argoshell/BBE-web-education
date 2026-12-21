// Shared components of the glider explorable: Beer's notation for glider states, a canvas lattice, and the editor of a
// glider's 24 environment cells.

import { Fragment, type KeyboardEvent, type ReactNode } from 'react';
import { ENV, type Cell, type CellRole, type Form, type Lattice, type PerturbClass } from '../../../sim/analysis/glider';
import { useCanvas } from '../../hooks/useCanvas';
import { useTheme } from '../../theme';
import { CANON_ON, canonRegion, CLASS_COLOR, ENV_ON, outlinePath, regionAt, splitState, WIN } from './style';

/** A glider state in Beer's notation: its form, with its chirality above its orientation. */
export function St({ name }: { name: string }) {
  const { form, orient, chirality } = splitState(name);
  return (
    <span className="xg-st" aria-label={`${form}, orientation ${orient}, chirality ${chirality}`}>
      {form}<span className="xg-ss" aria-hidden><span>{chirality}</span><span>{orient}</span></span>
    </span>
  );
}

/** The same notation in an SVG, centered on x with its letter's baseline at y. */
export function StLabel({ name, x, y, size = 13, fill = 'var(--text-primary)' }: { name: string; x: number; y: number; size?: number; fill?: string }) {
  const { form, orient, chirality } = splitState(name);
  const s = size * 0.66, lw = size * (form === 'W' ? 0.98 : 0.74), sw = Math.max(1, orient.length) * s * 0.58;
  const x0 = x - (lw + sw) / 2;
  return (
    <g fill={fill} aria-hidden>
      <text x={x0} y={y} fontSize={size} fontWeight={600}>{form}</text>
      <text x={x0 + lw} y={y - size * 0.42} fontSize={s}>{chirality}</text>
      <text x={x0 + lw} y={y + size * 0.3} fontSize={s}>{orient}</text>
    </g>
  );
}

/** A class name with its color. */
/** Class names separated by commas, each kept on one line with its comma. */
export function ClassList({ list }: { list: (PerturbClass | null)[] }) {
  return <>{list.map((k, i) => <Fragment key={i}>{i ? ' ' : ''}<span className="xg-nw">{k ? <ClassName k={k} /> : '?'}{i < list.length - 1 ? ',' : ''}</span></Fragment>)}</>;
}

export function ClassName({ k }: { k: PerturbClass }) {
  return <span className="xg-class"><i style={{ background: CLASS_COLOR[k] }} />{k}</span>;
}

// ------------------------------------------------------------------ a lattice on a canvas

export interface Outline { cells: Cell[]; color: string; width?: number; dash?: number[] }

/** A torus of cells, square, with outlines drawn over it; ON cells listed in `fills` take that fill's color. A click
 * reports the cell. */
export function LatticeView({ L, outlines = [], fills = [], onCell, maxSize = 520, label, children }: {
  L: Lattice; outlines?: Outline[]; fills?: { cells: Cell[]; color: string }[]; onCell?: (r: number, c: number) => void;
  maxSize?: number; label: string; children?: ReactNode;
}) {
  const theme = useTheme();
  const height = (w: number) => Math.min(w, maxSize);
  const { boxRef, canvasRef, width, height: h } = useCanvas(height, (ctx, w, hh) => {
    const size = Math.min(w / L.cols, hh / L.rows), x0 = (w - size * L.cols) / 2, y0 = (hh - size * L.rows) / 2;
    ctx.fillStyle = theme.surface; ctx.fillRect(0, 0, w, hh);
    ctx.fillStyle = theme.surface2; ctx.fillRect(x0, y0, size * L.cols, size * L.rows);
    if (size >= 7) {
      ctx.strokeStyle = theme.grid; ctx.lineWidth = 1; ctx.beginPath();
      for (let r = 0; r <= L.rows; r++) { const y = Math.round(y0 + r * size) + 0.5; ctx.moveTo(x0, y); ctx.lineTo(x0 + size * L.cols, y); }
      for (let c = 0; c <= L.cols; c++) { const x = Math.round(x0 + c * size) + 0.5; ctx.moveTo(x, y0); ctx.lineTo(x, y0 + size * L.rows); }
      ctx.stroke();
    }
    ctx.fillStyle = theme.text;
    const inset = size >= 7 ? 1 : 0;
    for (let r = 0; r < L.rows; r++) for (let c = 0; c < L.cols; c++) {
      if (L.cells[r * L.cols + c]) ctx.fillRect(x0 + c * size + inset, y0 + r * size + inset, size - 2 * inset, size - 2 * inset);
    }
    for (const f of fills) {
      ctx.fillStyle = f.color;
      for (const [rr, cc] of f.cells) {
        const r = (rr % L.rows + L.rows) % L.rows, c = (cc % L.cols + L.cols) % L.cols;
        if (L.cells[r * L.cols + c]) ctx.fillRect(x0 + c * size + inset, y0 + r * size + inset, size - 2 * inset, size - 2 * inset);
      }
    }
    // Outlines, drawn once per copy that the torus shows (a region can wrap round an edge)
    for (const o of outlines) {
      ctx.strokeStyle = o.color; ctx.lineWidth = o.width ?? 2; ctx.setLineDash(o.dash ?? []);
      const set = new Set(o.cells.map(([r, c]) => `${(r + L.rows) % L.rows},${(c + L.cols) % L.cols}`));
      const has = (r: number, c: number) => set.has(`${(r + L.rows) % L.rows},${(c + L.cols) % L.cols}`);
      ctx.beginPath();
      for (const key of set) {
        const [r, c] = key.split(',').map(Number);
        const x = x0 + c * size, y = y0 + r * size;
        if (!has(r - 1, c)) { ctx.moveTo(x, y); ctx.lineTo(x + size, y); }
        if (!has(r + 1, c)) { ctx.moveTo(x, y + size); ctx.lineTo(x + size, y + size); }
        if (!has(r, c - 1)) { ctx.moveTo(x, y); ctx.lineTo(x, y + size); }
        if (!has(r, c + 1)) { ctx.moveTo(x + size, y); ctx.lineTo(x + size, y + size); }
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
  }, [L, outlines, fills, theme]);
  const click = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!onCell) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const size = Math.min(width / L.cols, h / L.rows), x0 = (width - size * L.cols) / 2, y0 = (h - size * L.rows) / 2;
    const c = Math.floor((e.clientX - rect.left - x0) / size), r = Math.floor((e.clientY - rect.top - y0) / size);
    if (r >= 0 && r < L.rows && c >= 0 && c < L.cols) onCell(r, c);
  };
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label={label} onPointerDown={click} style={onCell ? { cursor: 'pointer', touchAction: 'manipulation' } : undefined} />
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ the 24 environment cells

function GridBack() {
  const { n, size } = WIN;
  return <rect x={0} y={0} width={n * size} height={n * size} fill="var(--surface-1)" />;
}

const cellXY = ([r, c]: Cell) => [(c - WIN.c0) * WIN.size, (r - WIN.r0) * WIN.size] as const;

/**
 * A canonical glider (its ON cells and its boundary) and the 24 cells of its environment, numbered e1..e24 as in
 * Beer (2014, Figure 2). With `onToggle`, the environment cells are buttons. With `roles`, each environment cell shows
 * how it bears on the class: must be as it is (thick border), partly constrained (dashed), or free (faded).
 */
export function EnvEditor({ form, p, onToggle, roles, roleColor, label }: {
  form: Form; p: number; onToggle?: (i: number) => void; roles?: CellRole[] | null; roleColor?: string; label: string;
}) {
  const { n, size } = WIN;
  const region = canonRegion(form);
  const on = new Set(CANON_ON[form].map(([r, c]) => `${r},${c}`));
  const key = (i: number) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle?.(i); } };
  return (
    <svg className="xg-grid" viewBox={`-2 -2 ${n * size + 4} ${n * size + 4}`} role="group" aria-label={label}>
      <GridBack />
      {region.map(([r, c]) => {
        const [x, y] = cellXY([r, c]);
        const isOn = on.has(`${r},${c}`);
        return <rect key={`g${r},${c}`} x={x + 1} y={y + 1} width={size - 2} height={size - 2} rx={3} fill={isOn ? 'var(--text-primary)' : 'var(--surface-2)'} />;
      })}
      <path d={outlinePath(region, size, WIN.r0, WIN.c0)} stroke="var(--axis)" strokeWidth={1.5} strokeDasharray="4 3" fill="none" />
      {ENV.map((cell, i) => {
        const [x, y] = cellXY(cell);
        const isOn = (p >>> i) & 1;
        const role = roles?.[i];
        return (
          <g key={i} role={onToggle ? 'button' : undefined} tabIndex={onToggle ? 0 : undefined} aria-pressed={onToggle ? !!isOn : undefined}
            aria-label={onToggle ? `Environment cell e${i + 1}` : undefined} onClick={onToggle ? () => onToggle(i) : undefined} onKeyDown={onToggle ? key(i) : undefined}
            className={onToggle ? 'xg-env' : undefined} opacity={role === 'free' ? 0.3 : 1}>
            <rect x={x + 2} y={y + 2} width={size - 4} height={size - 4} rx={4} fill={isOn ? ENV_ON : 'var(--surface-1)'}
              stroke={role && role !== 'free' ? roleColor : 'var(--axis)'} strokeWidth={role === 'on' || role === 'off' ? 4 : role === 'some' ? 2.5 : 1.2}
              strokeDasharray={role === 'some' ? '5 3' : undefined} />
            <text x={x + size / 2} y={y + size / 2 + 4.5} textAnchor="middle" fontSize={13} fill={isOn ? 'var(--surface-1)' : 'var(--text-muted)'}>{i + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** The cells of the window one update later, with the glider that continues the canonical one outlined in its class's
 * color, or the old region dashed when there is none. */
export function AfterView({ form, next, cont, cls, label }: {
  form: Form; next: Cell[]; cont: { name: string; r: number; c: number } | null; cls: PerturbClass | null; label: string;
}) {
  const { n, size } = WIN;
  return (
    <svg className="xg-grid" viewBox={`-2 -2 ${n * size + 4} ${n * size + 4}`} role="img" aria-label={label}>
      <GridBack />
      {Array.from({ length: n * n }, (_, k) => {
        const [x, y] = cellXY([WIN.r0 + Math.floor(k / n), WIN.c0 + (k % n)]);
        return <rect key={k} x={x + 0.5} y={y + 0.5} width={size - 1} height={size - 1} fill="none" stroke="var(--grid)" />;
      })}
      {next.map(([r, c]) => {
        const [x, y] = cellXY([r, c]);
        return <rect key={`${r},${c}`} x={x + 1} y={y + 1} width={size - 2} height={size - 2} rx={3} fill="var(--text-primary)" />;
      })}
      {cont
        ? <path d={outlinePath(regionAt(cont.name, cont.r, cont.c), size, WIN.r0, WIN.c0)} stroke={cls ? CLASS_COLOR[cls] : 'var(--accent)'} strokeWidth={5} fill="none" strokeLinecap="round" />
        : <path d={outlinePath(canonRegion(form), size, WIN.r0, WIN.c0)} stroke="var(--series-8)" strokeWidth={2} strokeDasharray="4 4" fill="none" />}
    </svg>
  );
}
