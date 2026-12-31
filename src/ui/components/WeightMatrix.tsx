// Editable connection-weight heatmap. Rows = from, columns = to. Drag a cell up/down
// to change its weight, or click to select it and edit the value precisely. With the keyboard:
// Enter selects a cell, the up and down arrows change its weight.

import { useRef, useState } from 'react';
import { divergingColor, neuronColor, useTheme } from '../theme';
import { NumberField } from './controls';

interface Props {
  size: number;
  weights: number[];
  range: number;
  onChange: (weights: number[]) => void;
  /** Color of neuron i (0-based) in the headers: the page's own neuron colors (default: categorical slot i + 1). */
  color?: (i: number) => string;
  /** Name of neuron i (0-based) in headers and labels (default: its number). */
  name?: (i: number) => string;
}

export function WeightMatrix({ size, weights, range, onChange, color, name }: Props) {
  const theme = useTheme();
  const [sel, setSel] = useState<number | null>(null);
  const drag = useRef<{ k: number; y: number; w0: number; moved: boolean } | null>(null);
  const colorOf = (i: number) => (color ? color(i) : neuronColor(theme, i + 1));
  const nameOf = (i: number) => (name ? name(i) : String(i + 1));

  const set = (k: number, v: number) => {
    const w = weights.slice();
    w[k] = Math.round(v * 100) / 100;
    onChange(w);
  };

  return (
    <div>
      <div className="matrix" style={{ gridTemplateColumns: `minmax(max-content, 22px) repeat(${size}, minmax(0, 44px))` }}>
        <div className="hdr" title="from \ to">↓→</div>
        {Array.from({ length: size }, (_, j) => (
          <div key={j} className="hdr" style={{ color: colorOf(j) }}>{nameOf(j)}</div>
        ))}
        {Array.from({ length: size }, (_, i) => [
          <div key={`h${i}`} className="hdr" style={{ color: colorOf(i) }}>{nameOf(i)}</div>,
          ...Array.from({ length: size }, (_, j) => {
            const k = i * size + j, v = weights[k] ?? 0;
            const label = `w ${nameOf(i)}→${nameOf(j)} = ${v.toFixed(3)}`;
            return (
              <div key={k} className={`cell num${sel === k ? ' sel' : ''}`}
                style={{ background: divergingColor(theme, v / range) }}
                title={label} role="button" tabIndex={0} aria-label={label} aria-pressed={sel === k}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(sel === k ? null : k); }
                  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); set(k, v + (e.key === 'ArrowUp' ? 0.1 : -0.1)); }
                }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = { k, y: e.clientY, w0: v, moved: false };
                }}
                onPointerMove={(e) => {
                  const d = drag.current;
                  // Only while the button is held: a drag whose release never arrived must not follow the pointer
                  if (!d || d.k !== k || !(e.buttons & 1)) return;
                  const dy = d.y - e.clientY;
                  if (Math.abs(dy) > 2) d.moved = true;
                  if (d.moved) set(k, d.w0 + (dy * range) / 100);
                }}
                onPointerUp={() => {
                  if (drag.current && !drag.current.moved) setSel(sel === k ? null : k);
                  drag.current = null;
                }}
                onPointerCancel={() => { drag.current = null; }}
                onLostPointerCapture={() => { drag.current = null; }}
              >
                {size <= 6 ? (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(1)) : ''}
              </div>
            );
          }),
        ])}
      </div>
      <div className="legend small" style={{ marginTop: 4 }}>
        <span className="chip"><span className="swatch" style={{ background: divergingColor(theme, -1) }} />−{range}</span>
        <span className="chip"><span className="swatch" style={{ background: divergingColor(theme, 0) }} />0</span>
        <span className="chip"><span className="swatch" style={{ background: divergingColor(theme, 1) }} />+{range}</span>
        <span className="muted">drag a cell ↕ · click to edit</span>
      </div>
      {sel !== null && sel < weights.length && (
        <div style={{ marginTop: 6 }}>
          {name && <div className="small secondary">Weight from neuron {nameOf(Math.floor(sel / size))} to neuron {nameOf(sel % size)}</div>}
          <NumberField label={name ? 'w' : `w ${nameOf(Math.floor(sel / size))}→${nameOf(sel % size)}`} value={weights[sel]}
            min={-range} max={range} step={0.01} onChange={(v) => { const w = weights.slice(); w[sel] = v; onChange(w); }} />
        </div>
      )}
    </div>
  );
}
