// Rolling hills for the six-legged insect (an extension for the explorable: Beer's insect walked on flat ground).
// The ground's slope changes with position, up to `maxDeg` degrees.

export const HILL_WAVELENGTH = 360;

export function hillHeight(x: number, maxDeg: number): number {
  return -(Math.tan((maxDeg * Math.PI) / 180) * HILL_WAVELENGTH / (2 * Math.PI)) * Math.cos((2 * Math.PI * x) / HILL_WAVELENGTH);
}

/** Slope (radians, uphill positive) at position x. */
export function hillSlope(x: number, maxDeg: number): number {
  return Math.atan(Math.tan((maxDeg * Math.PI) / 180) * Math.sin((2 * Math.PI * x) / HILL_WAVELENGTH));
}
