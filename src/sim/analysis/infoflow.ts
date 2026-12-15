// Information flow over time, as in Beer & Williams (2015) and Williams & Beer (2010): mutual and specific
// information between a discrete stimulus X and one or two continuous observables, information gain and information
// transfer (both built on the I_min redundancy of the partial information decomposition), and synergy.
//
// Distributions are estimated with averaged shifted histograms (Scott 1985), as in the paper: a value adds weight to
// the fine cells around it, with the triangular weights that averaging `shifts` histograms of `bins` coarse bins gives.
// Every member of an ensemble has equal weight. All quantities are in bits.
//
//   I(X=x; Y)  = sum_y p(y|x) log2(p(x|y) / p(x))                         specific information (the paper's eq. 4)
//   I(X; Y)    = sum_x p(x) I(X=x; Y)
//   Imin(X; A, B) = sum_x p(x) min(I(X=x; A), I(X=x; B))                 redundancy (eq. 5)
//   ISyn(X; A, B) = I(X; A, B) - I(X; A) - I(X; B) + Imin(X; A, B)        synergy (eq. 6)
//   IG(X; Y_t) = I(X; Y_t) - Imin(X; Y_t-1, Y_t)                          information gain (eq. 7)
//   IT(X; Y_t-1 -> Z_t) = Imin(X; Z_t, {Z_t-1, Y_t-1}) - Imin(X; Z_t, Z_t-1)   information transfer (eq. 8)
// The specific forms of gain and transfer (Figure 3B, C) are the same differences before averaging over x.

export interface AshOptions {
  /** Coarse bins over the range. */
  bins: number;
  /** Shifted histograms averaged: the fine grid has bins * shifts cells. */
  shifts: number;
}

export const defaultAsh: AshOptions = { bins: 50, shifts: 4 };

/** A joint distribution of the stimulus and an observable: for each occupied cell of the observable, p(x, cell) by x. */
export interface Joint {
  nx: number;
  px: Float64Array;
  cells: Map<number, Float64Array>;
}

/** The fine cells a value spreads over, and their weights (summing to 1). Values outside [lo, hi] go to the edge. */
function kernel(v: number, lo: number, hi: number, o: AshOptions): { idx: number[]; w: number[] } {
  const F = o.bins * o.shifts, m = o.shifts;
  const u = hi > lo ? (v - lo) / (hi - lo) : 0.5;
  const c = Math.min(F - 1, Math.max(0, Math.floor(u * F)));
  const idx: number[] = [], w: number[] = [];
  let sum = 0;
  for (let d = -(m - 1); d <= m - 1; d++) {
    const k = c + d;
    if (k < 0 || k >= F) continue;
    const wt = (m - Math.abs(d)) / (m * m);
    idx.push(k); w.push(wt); sum += wt;
  }
  for (let i = 0; i < w.length; i++) w[i] /= sum;
  return { idx, w };
}

function stimulusProbabilities(stim: ArrayLike<number>, nx: number): Float64Array {
  const px = new Float64Array(nx);
  for (let i = 0; i < stim.length; i++) px[stim[i]] += 1 / stim.length;
  return px;
}

/** p(X, Y) for one observable Y in [lo, hi]. */
export function joint1(stim: ArrayLike<number>, nx: number, y: ArrayLike<number>, range: [number, number], o: AshOptions = defaultAsh): Joint {
  const cells = new Map<number, Float64Array>(), n = stim.length;
  for (let i = 0; i < n; i++) {
    const { idx, w } = kernel(y[i], range[0], range[1], o);
    for (let k = 0; k < idx.length; k++) {
      let c = cells.get(idx[k]);
      if (!c) { c = new Float64Array(nx); cells.set(idx[k], c); }
      c[stim[i]] += w[k] / n;
    }
  }
  return { nx, px: stimulusProbabilities(stim, nx), cells };
}

/** p(X, A, B) for two observables, each smoothed on its own grid (a product of the two kernels). */
export function joint2(stim: ArrayLike<number>, nx: number, a: ArrayLike<number>, ra: [number, number], b: ArrayLike<number>, rb: [number, number], o: AshOptions = defaultAsh): Joint {
  const cells = new Map<number, Float64Array>(), n = stim.length, F = o.bins * o.shifts;
  for (let i = 0; i < n; i++) {
    const ka = kernel(a[i], ra[0], ra[1], o), kb = kernel(b[i], rb[0], rb[1], o);
    for (let p = 0; p < ka.idx.length; p++)
      for (let q = 0; q < kb.idx.length; q++) {
        const key = ka.idx[p] * F + kb.idx[q];
        let c = cells.get(key);
        if (!c) { c = new Float64Array(nx); cells.set(key, c); }
        c[stim[i]] += (ka.w[p] * kb.w[q]) / n;
      }
  }
  return { nx, px: stimulusProbabilities(stim, nx), cells };
}

const log2 = (v: number) => Math.log(v) / Math.LN2;

export function entropyX(px: Float64Array): number {
  let h = 0;
  for (const p of px) if (p > 0) h -= p * log2(p);
  return h;
}

/** I(X = x; Y) for every x (eq. 4). */
export function specific(j: Joint): Float64Array {
  const out = new Float64Array(j.nx);
  for (const c of j.cells.values()) {
    let py = 0;
    for (let x = 0; x < j.nx; x++) py += c[x];
    if (py <= 0) continue;
    for (let x = 0; x < j.nx; x++) {
      const pxy = c[x];
      if (pxy <= 0 || j.px[x] <= 0) continue;
      // p(y|x) log2(p(x|y) / p(x))
      out[x] += (pxy / j.px[x]) * log2(pxy / py / j.px[x]);
    }
  }
  return out;
}

/** The p(x)-weighted average of a specific quantity. */
export function average(px: Float64Array, v: Float64Array): number {
  let s = 0;
  for (let x = 0; x < px.length; x++) s += px[x] * v[x];
  return s;
}

export function mutual(j: Joint): number {
  return Math.max(0, average(j.px, specific(j)));
}

/** H(Y) and H(Y | X) on the fine grid (Figure 8A): I(X; Y) = H(Y) - H(Y | X). */
export function entropies(j: Joint): { hY: number; hYgivenX: number } {
  let hY = 0, hXY = 0;
  for (const c of j.cells.values()) {
    let py = 0;
    for (let x = 0; x < j.nx; x++) { py += c[x]; if (c[x] > 0) hXY -= c[x] * log2(c[x]); }
    if (py > 0) hY -= py * log2(py);
  }
  return { hY, hYgivenX: hXY - entropyX(j.px) };
}

/** Elementwise minimum of two specific informations. */
function minOf(a: Float64Array, b: Float64Array): Float64Array {
  return a.map((v, k) => Math.min(v, b[k]));
}

/** Imin(X; A, B) from the specific informations of A and B. */
export function imin(px: Float64Array, specA: Float64Array, specB: Float64Array): number {
  return average(px, minOf(specA, specB));
}

/** ISyn(X; A, B) from the joints of A, B and (A, B). */
export function synergy(a: Joint, b: Joint, ab: Joint): number {
  const sa = specific(a), sb = specific(b);
  return mutual(ab) - average(a.px, sa) - average(b.px, sb) + imin(a.px, sa, sb);
}

/** Specific information gain IG(X = x; Y_t) = I(X=x; Y_t) - min(I(X=x; Y_t-1), I(X=x; Y_t)), from the specifics. */
export function gainSpecific(prev: Float64Array, now: Float64Array): Float64Array {
  return now.map((v, k) => v - Math.min(prev[k], v));
}

/**
 * Specific information transfer IT(X = x; Y_t-1 -> Z_t) = min(I(X=x; Z_t), I(X=x; {Z_t-1, Y_t-1}))
 * - min(I(X=x; Z_t), I(X=x; Z_t-1)), from the specifics of Z_t, Z_t-1 and the pair {Z_t-1, Y_t-1}.
 */
export function transferSpecific(zNow: Float64Array, zPrev: Float64Array, pairPrev: Float64Array): Float64Array {
  return zNow.map((v, k) => Math.min(v, pairPrev[k]) - Math.min(v, zPrev[k]));
}
