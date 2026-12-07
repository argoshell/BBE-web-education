// numpy's legacy global random generator (np.random.seed / random_sample / uniform / normal), reimplemented so that
// ports of Python code draw exactly the same numbers: MT19937 (Matsumoto & Nishimura), seeded with init_genrand as
// numpy's legacy seeding does for an integer seed, 53-bit doubles as in random_sample, and the Marsaglia polar method
// with a cached second value as in legacy_gauss. Checked against numpy in tests/rlctrnn.test.ts.

const N = 624, M = 397;

export class NpRandom {
  private mt = new Uint32Array(N);
  private mti = N + 1;
  private hasGauss = false;
  private gauss = 0;

  constructor(seed = 0) { this.seed(seed); }

  /** np.random.seed(seed) for an integer seed in [0, 2^32). */
  seed(s: number): void {
    const mt = this.mt;
    mt[0] = s >>> 0;
    for (let i = 1; i < N; i++) {
      const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
      // 1812433253 * prev + i, in 32-bit arithmetic
      mt[i] = (Math.imul(1812433253, prev) + i) >>> 0;
    }
    this.mti = N;
    this.hasGauss = false;
    this.gauss = 0;
  }

  private int32(): number {
    const mt = this.mt;
    if (this.mti >= N) {
      let kk = 0, y = 0;
      for (; kk < N - M; kk++) {
        y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff);
        mt[kk] = mt[kk + M] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      for (; kk < N - 1; kk++) {
        y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff);
        mt[kk] = mt[kk + (M - N)] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      y = (mt[N - 1] & 0x80000000) | (mt[0] & 0x7fffffff);
      mt[N - 1] = mt[M - 1] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      this.mti = 0;
    }
    let y = mt[this.mti++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }

  /** np.random.random_sample(): a double in [0, 1) with 53 random bits. */
  randomSample(): number {
    const a = this.int32() >>> 5, b = this.int32() >>> 6;
    return (a * 67108864.0 + b) / 9007199254740992.0;
  }

  /** np.random.uniform(low, high). */
  uniform(low: number, high: number): number { return low + (high - low) * this.randomSample(); }

  /** np.random.normal(loc, scale) (legacy polar method). */
  normal(loc: number, scale: number): number {
    let g: number;
    if (this.hasGauss) { this.hasGauss = false; g = this.gauss; }
    else {
      let x1 = 0, x2 = 0, r2 = 0;
      do {
        x1 = 2.0 * this.randomSample() - 1.0;
        x2 = 2.0 * this.randomSample() - 1.0;
        r2 = x1 * x1 + x2 * x2;
      } while (r2 >= 1.0 || r2 === 0.0);
      const f = Math.sqrt((-2.0 * Math.log(r2)) / r2);
      this.gauss = f * x1; this.hasGauss = true;
      g = f * x2;
    }
    return loc + scale * g;
  }
}

/** np.round(x, decimals): round half to even of x * 10^d, divided back. */
export function npRound(x: number, decimals: number): number {
  const p = 10 ** decimals, y = x * p;
  let r = Math.round(y);
  if (Math.abs(y - Math.trunc(y)) === 0.5) r = 2 * Math.round(y / 2);
  return r / p;
}
