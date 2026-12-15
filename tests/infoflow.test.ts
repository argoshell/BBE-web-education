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
