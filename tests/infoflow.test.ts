// Information measures of Beer & Williams (2015): identities that must hold whatever the estimator.
import { describe, expect, it } from 'vitest';
import {
  average, entropies, entropyX, gainSpecific, imin, joint1, joint2, mutual, specific, synergy, transferSpecific,
} from '../src/sim/analysis/infoflow';

// 40 stimulus values, 5 members each
const nx = 40, stim = Int32Array.from({ length: 200 }, (_, i) => i % nx);
const r: [number, number] = [0, 1];
const spread = Float64Array.from(stim, (x) => (x + 0.5) / nx); // a different, well separated value per stimulus
const constant = new Float64Array(stim.length).fill(0.3);

describe('mutual and specific information', () => {
  it('a constant carries nothing; distinct values carry everything when their kernels do not overlap', () => {
    expect(mutual(joint1(stim, nx, constant, r))).toBeCloseTo(0, 12);
    // 40 values 0.025 apart; bins 40, shifts 1: one cell each, no overlap
    expect(mutual(joint1(stim, nx, spread, r, { bins: 40, shifts: 1 }))).toBeCloseTo(Math.log2(nx), 10);
  });

  it('a value is spread over the fine cells around it with the triangular weights of an averaged shifted histogram (Scott 1985)', () => {
    // 5 coarse bins, 4 shifts: 20 fine cells. Averaging 4 histograms of width-4 bins, each shifted by one fine cell,
    // puts weight (4 - |d|) / 16 on the cell d away from the value's own: 1, 2, 3, 4, 3, 2, 1 sixteenths.
    const o = { bins: 5, shifts: 4 };
    const cellsOf = (v: number, range: [number, number] = [0, 1]) => { const j = joint1([0], 1, [v], range, o); return [...j.cells.entries()].sort((a, b) => a[0] - b[0]).map(([k, c]) => [k, c[0]]); };
    // 0.52 lies in fine cell 10 (0.50 to 0.55)
    expect(cellsOf(0.52)).toEqual([7, 8, 9, 10, 11, 12, 13].map((k, i) => [k, expect.closeTo([1, 2, 3, 4, 3, 2, 1][i] / 16, 14)]));
    // At the edge the cells that would fall outside are dropped and the rest scaled to sum to 1: 4, 3, 2, 1 tenths
    expect(cellsOf(0.01)).toEqual([0, 1, 2, 3].map((k, i) => [k, expect.closeTo([4, 3, 2, 1][i] / 10, 14)]));
    expect(cellsOf(0.96)).toEqual([16, 17, 18, 19].map((k, i) => [k, expect.closeTo([1, 2, 3, 4][i] / 10, 14)]));
    // One cell in from the edge: 3, 4, 3, 2, 1 thirteenths
    expect(cellsOf(0.07)).toEqual([0, 1, 2, 3, 4].map((k, i) => [k, expect.closeTo([3, 4, 3, 2, 1][i] / 13, 14)]));
    // Values outside the range go to the edge cell; the range's own ends are cells 0 and 19
    expect(cellsOf(-3)).toEqual(cellsOf(0.01));
    expect(cellsOf(7)).toEqual(cellsOf(0.96));
    expect(cellsOf(1)).toEqual(cellsOf(0.96));
    // The range is used: 2.6 in [2, 4] is 0.3 of the way, fine cell 6
    expect(cellsOf(2.6, [2, 4]).map((c) => c[0])).toEqual([3, 4, 5, 6, 7, 8, 9]);
    // A range of no width: every value goes to the middle cell
    expect(cellsOf(3, [3, 3])).toEqual(cellsOf(0.52));
    expect(cellsOf(8, [3, 3])).toEqual(cellsOf(0.52));
    // One shift is a plain histogram: all the weight in the value's own bin
    expect([...joint1([0], 1, [0.52], [0, 1], { bins: 5, shifts: 1 }).cells.entries()]).toEqual([[2, Float64Array.of(1)]]);
    // Members weigh the same, and the stimulus keeps its own column: two members, stimulus 0 at 0.52 and 1 at 0.57
    const j = joint1([0, 1], 2, [0.52, 0.57], [0, 1], o);
    expect(Array.from(j.px)).toEqual([0.5, 0.5]);
    expect(Array.from(j.cells.get(10)!)).toEqual([expect.closeTo(4 / 32, 14), expect.closeTo(3 / 32, 14)]);
    expect(Array.from(j.cells.get(14)!)).toEqual([0, expect.closeTo(1 / 32, 14)]);
    // Two observables: the product of the two kernels, 7 x 7 cells whose weights sum to 1, the largest (4/16)^2
    const j2 = joint2([0], 1, [0.52], [0, 1], [0.32], [0, 1], o), w2 = [...j2.cells.values()].map((c) => c[0]);
    expect(w2).toHaveLength(49);
    expect(w2.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 14);
    expect(Math.max(...w2)).toBeCloseTo(1 / 16, 14);
    expect(Math.min(...w2)).toBeCloseTo(1 / 256, 14);
    // and the first observable's marginal is its own kernel (cell = its fine cell * 20 + the other's)
    const margin = new Map<number, number>();
    for (const [k, c] of j2.cells) margin.set(Math.floor(k / 20), (margin.get(Math.floor(k / 20)) ?? 0) + c[0]);
    expect([...margin.entries()].sort((a, b) => a[0] - b[0])).toEqual([7, 8, 9, 10, 11, 12, 13].map((k, i) => [k, expect.closeTo([1, 2, 3, 4, 3, 2, 1][i] / 16, 14)]));
  });

  it('specific information averages to the mutual information, and H(Y) - H(Y|X) gives it too', () => {
    const y = Float64Array.from(stim, (x, i) => Math.sin(x * 0.3) * 0.4 + 0.5 + 0.01 * (i % 3));
    const j = joint1(stim, nx, y, r);
    const s = specific(j);
    expect(average(j.px, s)).toBeCloseTo(mutual(j), 12);
    const { hY, hYgivenX } = entropies(j);
    expect(hY - hYgivenX).toBeCloseTo(mutual(j), 10);
    expect(mutual(j)).toBeLessThanOrEqual(entropyX(j.px) + 1e-12);
  });

  it('synergy: XOR-like pairs are informative only together', () => {
    // two binary observables whose parity is the stimulus
    const s2 = Int32Array.from({ length: 400 }, (_, i) => i % 2);
    const a = Float64Array.from(s2, (_, i) => ((i >> 1) % 2 ? 0.9 : 0.1));
    const b = Float64Array.from(s2, (x, i) => (((i >> 1) % 2) ^ x ? 0.9 : 0.1));
    const o = { bins: 10, shifts: 1 };
    const ja = joint1(s2, 2, a, r, o), jb = joint1(s2, 2, b, r, o), jab = joint2(s2, 2, a, r, b, r, o);
    expect(mutual(ja)).toBeCloseTo(0, 10);
    expect(mutual(jb)).toBeCloseTo(0, 10);
    expect(synergy(ja, jb, jab)).toBeCloseTo(1, 10);
  });
});

describe('information gain and transfer', () => {
  it('no gain when nothing changes; all of it when the previous value was constant', () => {
    const now = specific(joint1(stim, nx, spread, r)), prev0 = specific(joint1(stim, nx, constant, r));
    const px = joint1(stim, nx, spread, r).px;
    expect(average(px, gainSpecific(now, now))).toBeCloseTo(0, 12);
    expect(average(px, gainSpecific(prev0, now))).toBeCloseTo(average(px, now), 12);
    // IG = I(X; Y_t) - Imin(X; Y_t-1, Y_t)
    expect(average(px, gainSpecific(prev0, now))).toBeCloseTo(average(px, now) - imin(px, prev0, now), 12);
  });

  it('transfer: a copy of the source into a target that knew nothing transfers everything; a target that already knew gets none', () => {
    const o = { bins: 40, shifts: 1 };
    const zNow = specific(joint1(stim, nx, spread, r, o)); // Z_t copies Y_t-1
    const zPrev0 = specific(joint1(stim, nx, constant, r, o)); // Z_t-1 knew nothing
    const pair0 = specific(joint2(stim, nx, constant, r, spread, r, o)); // {Z_t-1, Y_t-1}
    const px = joint1(stim, nx, spread, r, o).px;
    expect(average(px, transferSpecific(zNow, zPrev0, pair0))).toBeCloseTo(Math.log2(nx), 10);
    // if Z already held it (Z_t-1 = Z_t), nothing is transferred
    const pairKnew = specific(joint2(stim, nx, spread, r, spread, r, o));
    expect(average(px, transferSpecific(zNow, zNow, pairKnew))).toBeCloseTo(0, 12);
  });
});
