// One way of coloring a trajectory, shared by every portrait in a card so that the same color means the same thing
// in each: the moment (time) or the neurons making a transition then.

import { maskMembers } from '../../sim/analysis/modules';
import { sequentialColor, withAlpha, type Theme } from '../theme';

export type TrajectoryPaint =
  /** The stretch of `span` samples that ends at sample `now` is colored by how long ago it was; the rest is faint. */
  | { kind: 'time'; now: number; span: number }
  /** `mask[k - from]` names the neurons in transition at sample k; `colors[i]` is neuron i's color, and `axes` the
   *  color of each channel that is a neuron's own (its output or state), for a dot beside an axis's name. */
  | { kind: 'moving'; mask: Uint16Array; from: number; colors: string[]; axes: Record<string, string> };

/** The color that a channel's neuron has in the path, if the path is colored by neuron. */
export const axisColor = (paint: TrajectoryPaint | null | undefined, key: string): string | undefined => (paint?.kind === 'moving' ? paint.axes[key] : undefined);

/** A dot in a neuron's color, centered at (x, y). */
export function colorDot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

const TIME_STEPS = 24;
const DASH = 5;

/** Long ago pale, just now in full color. */
export function timeColor(theme: Theme, u: number): string {
  return sequentialColor(theme, 0.22 + 0.78 * Math.max(0, Math.min(1, u)));
}

/** Stroke samples i0..end (every `stride`-th) of a path given by `point`, colored by `paint`. */
export function strokePainted(ctx: CanvasRenderingContext2D, paint: TrajectoryPaint, theme: Theme, i0: number, end: number, stride: number,
  point: (k: number) => [number, number]): void {
  if (end <= i0) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  const run = (a: number, b: number) => {
    ctx.beginPath();
    for (let k = a; ; k = Math.min(b, k + stride)) {
      const p = point(k);
      if (k === a) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      if (k >= b) break;
    }
  };
  if (paint.kind === 'time') {
    ctx.lineWidth = 1;
    ctx.strokeStyle = withAlpha(theme.muted, 0.55);
    run(i0, end);
    ctx.stroke();
    const to = Math.max(i0, Math.min(end, paint.now)), from = Math.max(i0, to - Math.max(1, paint.span));
    ctx.lineWidth = 3;
    for (let s = 0; s < TIME_STEPS; s++) {
      const a = from + Math.floor(((to - from) * s) / TIME_STEPS), b = from + Math.floor(((to - from) * (s + 1)) / TIME_STEPS);
      if (b <= a) continue;
      ctx.strokeStyle = timeColor(theme, (s + 0.5) / TIME_STEPS);
      run(a, b);
      ctx.stroke();
    }
  } else {
    const at = (k: number) => paint.mask[k - paint.from] ?? 0;
    // At rest first, so that the colored transitions lie on top where the path retraces itself
    for (const resting of [true, false]) {
      let a = i0;
      while (a < end) {
        const m = at(a + 1);
        let b = a + 1;
        while (b < end && at(b + 1) === m) b++;
        if ((m === 0) === resting) {
          run(a, b);
          if (m === 0) { ctx.setLineDash([]); ctx.lineWidth = 1.25; ctx.strokeStyle = theme.muted; ctx.stroke(); }
          else {
            // Several neurons at once: their colors alternate along the path
            const members = maskMembers(m);
            ctx.lineWidth = 3;
            members.forEach((i, j) => {
              ctx.setLineDash(members.length > 1 ? [DASH, DASH * (members.length - 1)] : []);
              ctx.lineDashOffset = -DASH * j;
              ctx.strokeStyle = paint.colors[i] ?? theme.text;
              ctx.stroke();
            });
          }
        }
        a = b;
      }
    }
  }
  ctx.restore();
}
