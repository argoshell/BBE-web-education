// Comparisons shared by the tests against reference fixtures.

/**
 * Largest |a - b| / max(1, |b|) (relative error, absolute near zero). A NaN anywhere gives NaN and arrays of
 * different lengths give Infinity, so either fails a `toBeLessThan` check.
 */
export function maxRelErr(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length) return Infinity;
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]) / Math.max(1, Math.abs(b[i])));
  return m;
}
