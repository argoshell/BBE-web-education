// A live view of the 1974 chemistry: draws the grid and reports where it is clicked, in cells.

import type { Scl } from '../../../sim/analysis/scl';
import { useCanvas } from '../../hooks/useCanvas';
import { useTheme } from '../../theme';
import { drawScl, type DrawOptions } from './sclDraw';

export function SclView({ s, version, label, onPoint, opts }: {
  s: Scl; version: number; label: string; opts?: DrawOptions;
  /** Called with the point clicked, in cells from the top left (fractional). */
  onPoint?: (x: number, y: number) => void;
}) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas((w) => (w * s.rows) / s.cols, (ctx, w) => drawScl(ctx, s, w, theme, opts), [s, version, theme, opts?.oldBefore]);
  return (
    <div ref={boxRef} className="canvas-box xf-grid">
      <canvas ref={canvasRef} role="img" aria-label={label} style={onPoint ? { cursor: 'pointer', touchAction: 'manipulation' } : undefined}
        onPointerDown={onPoint && ((e) => {
          const r = e.currentTarget.getBoundingClientRect();
          onPoint(((e.clientX - r.left) / r.width) * s.cols, ((e.clientY - r.top) / r.height) * s.rows);
        })} />
    </div>
  );
}
