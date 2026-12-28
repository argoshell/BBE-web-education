// Which neurons are making a transition, moment by moment, and which make theirs together.
//
// Chiel, Beer and Gallagher (1999) read an evolved walking CPG this way: outputs sit saturated near 0 or 1 for most of
// the cycle (a quasistable state), transitions show as peaks in the rate of change of each output, and neurons whose
// peaks overlap form a dynamical module: a group whose transition runs on its own while its inputs from the rest of the
// circuit stay nearly constant.

/** Bit i of each sample is set while output i changes faster than `frac` of its own fastest change in the window.
 *  Outputs that move by less than `minRange` over the window never count. At most 16 outputs. */
export function transitionMask(outputs: ArrayLike<number>[], i0: number, i1: number, frac = 0.2, minRange = 0.05): Uint16Array {
  const len = Math.max(0, i1 - i0 + 1), mask = new Uint16Array(len);
  if (len < 3) return mask;
  outputs.slice(0, 16).forEach((o, i) => {
    const rate = new Float64Array(len);
    let peak = 0, lo = Infinity, hi = -Infinity;
    for (let k = 0; k < len; k++) {
      const a = o[i0 + Math.max(0, k - 1)], b = o[i0 + Math.min(len - 1, k + 1)], v = o[i0 + k];
      rate[k] = Math.abs(b - a);
      if (rate[k] > peak) peak = rate[k];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (!(hi - lo >= minRange) || !(peak > 0)) return;
    for (let k = 0; k < len; k++) if (rate[k] > frac * peak) mask[k] |= 1 << i;
  });
  return mask;
}

/** The neurons named by a mask, lowest first. */
export function maskMembers(m: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 16; i++) if (m & (1 << i)) out.push(i);
  return out;
}

/** Share of the samples in which neuron a and neuron b are both in transition, out of those of the one that is in
 *  transition less often: 1 when one's transitions always fall inside the other's, 0 when they never coincide. */
export function transitionOverlap(mask: Uint16Array, a: number, b: number): number {
  let na = 0, nb = 0, both = 0;
  for (let k = 0; k < mask.length; k++) {
    const x = (mask[k] >> a) & 1, y = (mask[k] >> b) & 1;
    na += x; nb += y; both += x & y;
  }
  const least = Math.min(na, nb);
  return least > 0 ? both / least : 0;
}

/** Groups of neurons whose transitions overlap (by more than `share`), joined through any chain of overlaps. Neurons
 *  that never make a transition are left out. Groups are ordered by their lowest neuron. */
export function transitionGroups(mask: Uint16Array, n: number, share = 0.5): number[][] {
  let any = 0;
  for (let k = 0; k < mask.length; k++) any |= mask[k];
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      if (any & (1 << a) && any & (1 << b) && transitionOverlap(mask, a, b) > share) parent[find(b)] = find(a);
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) if (any & (1 << i)) { const r = find(i); groups.set(r, [...(groups.get(r) ?? []), i]); }
  return [...groups.values()].sort((p, q) => p[0] - q[0]);
}

/** Share of the samples in which no neuron is in transition: the time spent in quasistable states. */
export function shareAtRest(mask: Uint16Array): number {
  if (mask.length === 0) return 0;
  let n = 0;
  for (let k = 0; k < mask.length; k++) if (mask[k] === 0) n++;
  return n / mask.length;
}
