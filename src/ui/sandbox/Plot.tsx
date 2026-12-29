// A canvas plot as a component of its own, for plots that appear only once there is something to show: the canvas
// hook measures its box when the component that calls it mounts, so the hook has to mount with the box.

import { useCanvas } from '../hooks/useCanvas';

export interface PlotSpec {
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  /** What the drawing depends on. */
  deps: unknown[];
}

export function Plot({ height, draw, deps, label }: PlotSpec & { label: string }) {
  const { boxRef, canvasRef } = useCanvas(height, draw, deps);
  return <div ref={boxRef} className="canvas-box" style={{ height }}><canvas ref={canvasRef} role="img" aria-label={label} /></div>;
}
