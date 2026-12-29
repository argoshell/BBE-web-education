import { describe, expect, it } from 'vitest';
import { binQuantile, binWidth, entropy, laggedMI, mutualInformation, pid, shuffleBaseline, specificInformation } from '../src/sim/analysis/information';

const s = Int32Array.from({ length: 400 }, (_, i) => i % 2);

describe('information measures', () => {
  it('entropy and MI of identical / independent variables', () => {
    expect(entropy(s, 2)).toBeCloseTo(1, 12);
    expect(mutualInformation(s, 2, s, 2)).toBeCloseTo(1, 12);
    const indep = Int32Array.from({ length: 400 }, (_, i) => Math.floor(i / 2) % 2);
    expect(mutualInformation(s, 2, indep, 2)).toBeCloseTo(0, 12);
  });

  it('specific information averages to mutual information', () => {
    const x = Int32Array.from(s, (v, i) => (v === 0 ? 0 : i % 3 === 0 ? 0 : 1));
    const sp = specificInformation(s, 2, x, 2);
    expect(0.5 * sp[0] + 0.5 * sp[1]).toBeCloseTo(mutualInformation(s, 2, x, 2), 12);
  });

  it('PID: XOR is pure synergy, a copy of one source is unique to it, and identical sources are pure redundancy', () => {
    // S = A xor B with A, B independent uniform bits
    const A = Int32Array.from({ length: 400 }, (_, i) => i % 2), B = Int32Array.from({ length: 400 }, (_, i) => Math.floor(i / 2) % 2);
    const X = Int32Array.from(A, (a, i) => a ^ B[i]);
    const px = pid(X, 2, A, 2, B, 2);
    expect(px.synergy).toBeCloseTo(1, 10);
    expect(px.redundancy).toBeCloseTo(0, 10);
    expect(px.uniqueA).toBeCloseTo(0, 10);
    expect(px.uniqueB).toBeCloseTo(0, 10);
    const pc = pid(A, 2, A, 2, A, 2);
    expect(pc.redundancy).toBeCloseTo(1, 10);
    expect(pc.synergy).toBeCloseTo(0, 10);
    expect(pc.uniqueA).toBeCloseTo(0, 10);
    expect(pc.uniqueB).toBeCloseTo(0, 10);
    // S = A, with B independent of it: the one bit is unique to A
    const pa = pid(A, 2, A, 2, B, 2);
    expect(pa.uniqueA).toBeCloseTo(1, 10);
    expect(pa.uniqueB).toBeCloseTo(0, 10);
    expect(pa.redundancy).toBeCloseTo(0, 10);
    expect(pa.synergy).toBeCloseTo(0, 10);
    expect(pa.total).toBeCloseTo(1, 10);
    // and the other way round
    const pb = pid(B, 2, A, 2, B, 2);
    expect([pb.uniqueA, pb.uniqueB, pb.redundancy, pb.synergy].map((v) => Math.round(v * 1e10) / 1e10)).toEqual([0, 1, 0, 0]);
  });

  it('PID with I_min: two independent bits copied into S come out as one redundant and one synergistic bit, none unique', () => {
    // S = (A, B) as 4 values. Each source alone gives 1 bit about every value of S (it halves the candidates), so the
    // minimum over the sources of the specific information is 1 bit for every s: I_min calls that bit redundant though
    // the sources share nothing, which leaves no unique information and 2 - 1 - 1 + 1 = 1 bit of synergy. (This is the
    // known "two-bit copy" behavior of the Williams & Beer measure, not an error of the code.)
    const A = Int32Array.from({ length: 400 }, (_, i) => i % 2), B = Int32Array.from({ length: 400 }, (_, i) => Math.floor(i / 2) % 2);
    const S = Int32Array.from(A, (a, i) => a + 2 * B[i]);
    expect(Array.from(specificInformation(S, 4, A, 2))).toEqual([1, 1, 1, 1]);
    const pu = pid(S, 4, A, 2, B, 2);
    expect(pu.total).toBeCloseTo(2, 10);
    expect(pu.redundancy).toBeCloseTo(1, 10);
    expect(pu.uniqueA).toBeCloseTo(0, 10);
    expect(pu.uniqueB).toBeCloseTo(0, 10);
    expect(pu.synergy).toBeCloseTo(1, 10);
  });

  it('PID of AND, by hand: 0.311 bits redundant, half a bit synergistic, none unique', () => {
    // S = A and B. H(S) = 2 - (3/4) log2 3 = 0.8113; each source alone leaves half a bit, so I(S; A) = I(S; B) = 0.3113.
    // Specific information of either source: about S = 1, log2 2 = 1 bit; about S = 0, (2/3) log2(4/3) + (1/3) log2(2/3)
    // = 0.0817. The sources are alike, so all of I(S; A) is redundant, and the synergy is 0.8113 - 0.3113 = 0.5.
    const A = Int32Array.from({ length: 400 }, (_, i) => i % 2), B = Int32Array.from({ length: 400 }, (_, i) => Math.floor(i / 2) % 2);
    const S = Int32Array.from(A, (a, i) => a & B[i]);
    const h = 2 - 0.75 * Math.log2(3);
    expect(entropy(S, 2)).toBeCloseTo(h, 12);
    const sp = specificInformation(S, 2, A, 2);
    expect(sp[0]).toBeCloseTo((2 / 3) * Math.log2(4 / 3) + (1 / 3) * Math.log2(2 / 3), 12);
    expect(sp[1]).toBeCloseTo(1, 12);
    const p = pid(S, 2, A, 2, B, 2);
    expect(p.total).toBeCloseTo(h, 12);
    expect(p.redundancy).toBeCloseTo(h - 0.5, 12);
    expect(p.uniqueA).toBeCloseTo(0, 12);
    expect(p.uniqueB).toBeCloseTo(0, 12);
    expect(p.synergy).toBeCloseTo(0.5, 12);
  });

  it('shuffle baseline: permuting S leaves only the small positive bias of a finite sample, whatever S and X shared', () => {
    const x = binWidth(Float64Array.from({ length: 400 }, (_, i) => Math.sin(i * 1.7)), 8, -1, 1);
    const base = shuffleBaseline(s, 2, x, 8);
    expect(base.p95).toBeLessThan(0.06);
    // The bias of I for independent variables is about (2 - 1)(8 - 1) / (2 N ln 2) = 0.0126 bits at N = 400
    expect(base.mean).toBeGreaterThan(0.006);
    expect(base.mean).toBeLessThan(0.025);
    expect(base.p95).toBeGreaterThan(base.mean);
    // X = S shares one whole bit with S; shuffled, next to nothing (bias 1 / (2 N ln 2) = 0.0018)
    expect(mutualInformation(s, 2, s, 2)).toBeCloseTo(1, 12);
    const copy = shuffleBaseline(s, 2, s, 2);
    expect(copy.p95).toBeLessThan(0.03);
    expect(copy.mean).toBeGreaterThan(0);
    expect(copy.mean).toBeLessThan(0.006);
    // The input is left as it was; the same seed gives the same shuffles and another seed others
    expect(Array.from(s)).toEqual(Array.from({ length: 400 }, (_, i) => i % 2));
    expect(shuffleBaseline(s, 2, x, 8)).toEqual(base);
    expect(shuffleBaseline(s, 2, x, 8, 50, 2).mean).not.toBe(base.mean);
    // With one shuffle the mean and the 95th percentile are that shuffle's value
    const one = shuffleBaseline(s, 2, x, 8, 1);
    expect(one.p95).toBe(one.mean);
  });

  it('binning', () => {
    expect(Array.from(binWidth([0, 0.49, 0.5, 1, 2, -1], 2, 0, 1))).toEqual([0, 0, 1, 1, 1, 0]);
    expect(Array.from(binQuantile([5, 1, 3, 2, 4, 6], 3))).toEqual([2, 0, 1, 0, 1, 2]);
  });

  it('lagged MI peaks at the true lag', () => {
    const x = Float64Array.from({ length: 2000 }, (_, i) => Math.sin(i * 0.05) + 0.3 * Math.sin(i * 0.31));
    const y = Float64Array.from(x, (_, i) => x[Math.max(0, i - 20)]);
    const lags = [-40, -20, 0, 20, 40];
    const mi = laggedMI(x, y, lags, 8, 50);
    expect(lags[mi.indexOf(Math.max(...mi))]).toBe(20);
  });
});

describe('lagged information against a direct computation', () => {
  it('bins each lag window exactly as binQuantile / binWidth would', () => {
    const N = 700, from = 60;
    const x = Float64Array.from({ length: N }, (_, i) => (i % 7 === 0 ? 1 : Math.sin(i * 0.13)));
    const y = Float64Array.from({ length: N }, (_, i) => (i % 11 === 3 ? 0.25 : Math.sin(i * 0.13 + 1) + 0.01 * Math.sin(i * 1.7)));
    const lags = [-40, -7, 0, 1, 13, 40, N - from - 1, N + 5, -(N + 5)];
    for (const binning of ['quantile', 'width'] as const) {
      const got = laggedMI(x, y, lags, 8, from, binning);
      lags.forEach((lag, k) => {
        const a: number[] = [], b: number[] = [];
        for (let t = from; t < N; t++) { const u = t + lag; if (u >= from && u < N) { a.push(x[t]); b.push(y[u]); } }
        const lo = (v: number[]) => v.reduce((m, q) => Math.min(m, q), Infinity), hi = (v: number[]) => v.reduce((m, q) => Math.max(m, q), -Infinity);
        const da = binning === 'quantile' ? binQuantile(a, 8) : binWidth(a, 8, lo(a), hi(a) + 1e-12);
        const db = binning === 'quantile' ? binQuantile(b, 8) : binWidth(b, 8, lo(b), hi(b) + 1e-12);
        expect(got[k]).toBe(mutualInformation(da, 8, db, 8));
      });
    }
  });

  it('equal-width binning handles series too long to spread into Math.min', () => {
    const N = 200000, x = Float64Array.from({ length: N }, (_, i) => Math.sin(i)), y = Float64Array.from({ length: N }, (_, i) => Math.cos(i));
    expect(Number.isFinite(laggedMI(x, y, [0], 8, 0, 'width')[0])).toBe(true);
  });
});
