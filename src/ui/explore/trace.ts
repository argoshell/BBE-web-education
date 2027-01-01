// The margins of a live trace, shared with the figures that point at a place in one.

export const TRACE = { L: 34, R: 8, T: 8, B: 20 };
/** Where the middle of the stretch marked by `span` is drawn in a trace of this width (px). */
export const spanPlace = (width: number, span: number, window: number) => ({ x: width - TRACE.R - ((width - TRACE.L - TRACE.R) * Math.min(span, window)) / window / 2, y: TRACE.T + 8 });
