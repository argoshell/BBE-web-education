// exp, sin and cos computed with IEEE basic arithmetic only, so that every JavaScript engine gives the same bits.
// Math.exp, Math.sin and Math.cos are not specified exactly, and engines differ in the last bit (Node 24 and Chrome 158
// do). For most simulations that is invisible, but a chaotic one, run long enough, amplifies the difference into a
// different outcome: the robots of the homeostatic-adaptation explorable recover from a disruption in one engine and not
// in another. These are ports of fdlibm 5.3 (Sun Microsystems, freely redistributable), accurate to within 1 ulp.

const buf = new ArrayBuffer(8), f64 = new Float64Array(buf), u32 = new Uint32Array(buf);
// Index of the high word: 1 on little-endian platforms
const HI = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 ? 1 : 0, LO = 1 - HI;

function highWord(x: number): number { f64[0] = x; return u32[HI] | 0; }
function fromWords(hi: number, lo: number): number { u32[HI] = hi >>> 0; u32[LO] = lo >>> 0; return f64[0]; }
/** 2^k for -1022 <= k <= 1023, exactly. */
const pow2 = (k: number) => fromWords((k + 1023) << 20, 0);

// ------------------------------------------------------------------ exp (e_exp.c)

const LN2_HI = 6.93147180369123816490e-01, LN2_LO = 1.90821492927058770002e-10, INV_LN2 = 1.44269504088896338700e+00;
const P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
  P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;

export function detExp(x: number): number {
  if (x !== x) return x;
  if (x > 7.09782712893383973096e+02) return Infinity;
  if (x < -7.45133219101941108420e+02) return 0;
  const ax = Math.abs(x), neg = x < 0;
  let hi = 0, lo = 0, k = 0;
  if (ax > 0.34657359027997264) {
    if (ax < 1.0397207708399179) { hi = neg ? x + LN2_HI : x - LN2_HI; lo = neg ? -LN2_LO : LN2_LO; k = neg ? -1 : 1; }
    else { k = Math.trunc(INV_LN2 * x + (neg ? -0.5 : 0.5)); hi = x - k * LN2_HI; lo = k * LN2_LO; }
    x = hi - lo;
  } else if (ax < 3.725290298461914e-9) return 1 + x;
  const t = x * x, c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k === 0) return 1 - ((x * c) / (c - 2) - x);
  const y = 1 - ((lo - (x * c) / (2 - c)) - hi);
  if (k >= -1021) return k === 1024 ? y * 2 * pow2(1023) : y * pow2(k);
  return y * pow2(k + 1000) * pow2(-1000);
}

// ------------------------------------------------------------------ sin and cos (k_sin.c, k_cos.c, e_rem_pio2.c)

const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;

function kernelSin(x: number, y: number, iy: 0 | 1): number {
  if (Math.abs(x) < 7.450580596923828e-9) return x;
  const z = x * x, v = z * x, r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return iy === 0 ? x + v * (S1 + z * r) : x - ((z * (0.5 * y - v * r) - y) - v * S1);
}

const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
  C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;

function kernelCos(x: number, y: number): number {
  const ix = highWord(x) & 0x7fffffff;
  if (ix < 0x3e400000) return 1;
  const z = x * x, r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  if (ix < 0x3fd33333) return 1 - (0.5 * z - (z * r - x * y));
  const qx = ix > 0x3fe90000 ? 0.28125 : fromWords(ix - 0x00200000, 0);
  const hz = 0.5 * z - qx, a = 1 - qx;
  return a - (hz - (z * r - x * y));
}

const INV_PIO2 = 6.36619772367581382433e-01, PIO2_1 = 1.57079632673412561417e+00, PIO2_1T = 6.07710050650619224932e-11,
  PIO2_2 = 6.07710050630396597660e-11, PIO2_2T = 2.02226624879595063154e-21, PIO2_3 = 2.02226624871116645580e-21,
  PIO2_3T = 8.47842766036889956997e-32;

/** x = n pi/2 + (y0 + y1), |y0 + y1| <= pi/4. The medium-size reduction of fdlibm, accurate for |x| < 2^20 pi/2. */
let y0 = 0, y1 = 0;
function remPio2(x: number): number {
  const t0 = Math.abs(x), ix = highWord(t0), n = Math.trunc(t0 * INV_PIO2 + 0.5), fn = n;
  let r = t0 - fn * PIO2_1, w = fn * PIO2_1T;
  const j = ix >> 20;
  y0 = r - w;
  let i = j - ((highWord(y0) >> 20) & 0x7ff);
  if (i > 16) {
    let t = r; w = fn * PIO2_2; r = t - w; w = fn * PIO2_2T - ((t - r) - w); y0 = r - w;
    i = j - ((highWord(y0) >> 20) & 0x7ff);
    if (i > 49) { t = r; w = fn * PIO2_3; r = t - w; w = fn * PIO2_3T - ((t - r) - w); y0 = r - w; }
  }
  y1 = (r - y0) - w;
  if (x < 0) { y0 = -y0; y1 = -y1; return -n; }
  return n;
}

export function detSin(x: number): number {
  if ((highWord(x) & 0x7fffffff) <= 0x3fe921fb) return kernelSin(x, 0, 0);
  if (!Number.isFinite(x)) return NaN;
  const n = remPio2(x) & 3;
  return n === 0 ? kernelSin(y0, y1, 1) : n === 1 ? kernelCos(y0, y1) : n === 2 ? -kernelSin(y0, y1, 1) : -kernelCos(y0, y1);
}

export function detCos(x: number): number {
  if ((highWord(x) & 0x7fffffff) <= 0x3fe921fb) return kernelCos(x, 0);
  if (!Number.isFinite(x)) return NaN;
  const n = remPio2(x) & 3;
  return n === 0 ? kernelCos(y0, y1) : n === 1 ? -kernelSin(y0, y1, 1) : n === 2 ? -kernelCos(y0, y1) : kernelSin(y0, y1, 1);
}
