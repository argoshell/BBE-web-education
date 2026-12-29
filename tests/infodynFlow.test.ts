// The information curves of the infodyn lab (src/sim/agents/infodyn/flow.ts) on ensembles small enough to work out by
// hand. Each curve is a quantity in bits divided by the entropy of the stimulus, H(X); the stimuli here have four
// classes (H = 2 bits) or unequal ones (H = 1.5 bits), so that dividing by H, multiplying by it and leaving it out
// give three different numbers.
import { describe, expect, it } from 'vitest';
import { chO, chS, cueEnsemble, sizesBetween, type Ensemble } from '../src/sim/agents/infodyn/ensemble';
import { entropyCurves, gainMap, infoCurve, specificMap, stimulusEntropy, synergyCurve, transferMap } from '../src/sim/agents/infodyn/flow';
import { decode, GENOME_SIZE } from '../src/sim/agents/infodyn/model';

/**
 * An ensemble with one member per row of `stim` and one sample per entry of `samples`: samples[k][channel] lists the
 * channel's value for each member at sample k (channels left out read 0).
 */
function fake(stim: number[], nx: number, samples: Record<number, number[]>[]): Ensemble {
  const M = stim.length, T = samples.length, data = Array.from({ length: 18 }, () => new Float64Array(M * T));
  samples.forEach((row, k) => { for (const [ch, values] of Object.entries(row)) values.forEach((v, m) => { data[Number(ch)][m * T + k] = v; }); });
  return { t: Float64Array.from(samples, (_, k) => k), members: M, data, stimuli: { x: { index: Int32Array.from(stim), values: Array.from({ length: nx }, (_, i) => i) } } };
}

// A value is spread over seven neighboring cells of the fine grid (200 on [0, 1]) with weights 1, 2, 3, 4, 3, 2, 1
// over 16, so a single value carries this much entropy (2.66 bits); values a quarter apart never share a cell
const SPREAD = -[1, 2, 3, 4, 3, 2, 1].reduce((s, w) => s + (w / 16) * Math.log2(w / 16), 0);
const S = chS(0), S2 = chS(1), four = [0, 1, 2, 3], apart = [0.1, 0.35, 0.6, 0.85];

describe('entropy of the stimulus', () => {
  it('four equally likely classes: 2 bits; classes of one half, one quarter and one quarter: 1.5 bits', () => {
    expect(stimulusEntropy(fake(four, 4, [{}]), 'x')).toBeCloseTo(2, 12);
    expect(stimulusEntropy(fake([0, 0, 1, 2], 3, [{}]), 'x')).toBeCloseTo(1.5, 12);
  });
});

describe('entropyCurves: H(E), H(E | X) and I(X; E) over H(X)', () => {
  // sample 0: every class has its own value; sample 1: all the same; sample 2: classes 0 and 1 share a value
  const e = fake(four, 4, [{ [S]: apart }, { [S]: [0.5, 0.5, 0.5, 0.5] }, { [S]: [0.1, 0.1, 0.6, 0.85] }]);
  const c = entropyCurves(e, 'x', S);

  it('a reading that names the class: H(E | X) is the spread alone, H(E) is 2 bits more, and the difference is all of H(X)', () => {
    expect(c.hYgivenX[0]).toBeCloseTo(SPREAD / 2, 9);
    expect(c.hY[0]).toBeCloseTo((2 + SPREAD) / 2, 9);
    expect(c.mi[0]).toBeCloseTo(1, 9);
  });

  it('a reading that is the same for every class: both entropies are the spread, and no information', () => {
    expect(c.hY[1]).toBeCloseTo(SPREAD / 2, 9);
    expect(c.hYgivenX[1]).toBeCloseTo(SPREAD / 2, 9);
    expect(c.mi[1]).toBeCloseTo(0, 9);
  });

  it('a reading that leaves two of the four classes confused: 1.5 of the 2 bits', () => {
    // H(X | E) = half the time one bit of doubt: I = 2 - 0.5 = 1.5 bits
    expect(c.hY[2]).toBeCloseTo((1.5 + SPREAD) / 2, 9);
    expect(c.hYgivenX[2]).toBeCloseTo(SPREAD / 2, 9);
    expect(c.mi[2]).toBeCloseTo(0.75, 9);
  });

  it('agrees with the curve computed from specific information, here and for a real cue ensemble of 31 sizes', () => {
    const direct = infoCurve(e, 'x', S);
    for (let k = 0; k < 3; k++) expect(direct[k]).toBeCloseTo(c.mi[k], 9);
    // I(X; E) = sum_x p(x) I(X = x; E) = H(E) - H(E | X), for any agent; H(X) = log2(31) = 4.95 bits here
    // (an agent that keeps still, for the rays, and one with arbitrary weights, for its interneurons)
    const still = cueEnsemble(decode(new Float64Array(GENOME_SIZE)), sizesBetween(31));
    const busy = cueEnsemble(decode(Float64Array.from({ length: GENOME_SIZE }, (_, k) => Math.sin(k * 7.31 + 1) * 0.8)), sizesBetween(31));
    expect(stimulusEntropy(still, 'cue')).toBeCloseTo(Math.log2(31), 12);
    let most = 0;
    for (const [cue, ch] of [[still, chS(1)], [still, chS(2)], [busy, chO(0)], [busy, chO(1)], [busy, chO(2)]] as const) {
      const a = infoCurve(cue, 'cue', ch), b = entropyCurves(cue, 'cue', ch);
      most = Math.max(most, ...a);
      if (cue === still) expect(Math.max(...a)).toBeGreaterThan(0.2);
      expect(Math.max(...a)).toBeLessThanOrEqual(1 + 1e-9);
      for (let k = 0; k < a.length; k++) {
        expect(b.mi[k]).toBeCloseTo(a[k], 9);
        expect(b.hY[k] - b.hYgivenX[k]).toBeCloseTo(a[k], 9);
      }
      // at the first sample every member is in the same state: one value's spread and nothing to tell apart
      expect(a[0]).toBeLessThan(1e-9);
      expect(b.hY[0]).toBeGreaterThan(0);
      expect(b.hY[0]).toBeCloseTo(b.hYgivenX[0], 9);
    }
    expect(most).toBeGreaterThan(0.5);
  });
});

describe('specificMap: I(X = x; E) over H(X)', () => {
  it('a reading that names the class gives log2(1 / p(x)) bits about class x', () => {
    // four equal classes: 2 bits each, over H = 2
    const equal = specificMap(fake(four, 4, [{ [S]: apart }]), 'x', S);
    expect(Array.from(equal.map[0])).toEqual([1, 1, 1, 1].map((v) => expect.closeTo(v, 9)));
    expect(equal.total[0]).toBeCloseTo(1, 9);
    // classes of 1/2, 1/4, 1/4: 1, 2 and 2 bits, over H = 1.5; their average is all of H
    const unequal = specificMap(fake([0, 0, 1, 2], 3, [{ [S]: [0.1, 0.1, 0.6, 0.85] }]), 'x', S);
    expect(Array.from(unequal.map[0])).toEqual([2 / 3, 4 / 3, 4 / 3].map((v) => expect.closeTo(v, 9)));
    expect(unequal.total[0]).toBeCloseTo(1, 9);
  });
});

describe('synergyCurve: ISyn(X; A, B) over H(X)', () => {
  const lowHigh = (bit: number) => (bit ? 0.9 : 0.1);

  it('a class made of two independent bits, one in each reading: 1 bit of synergy by the I_min measure, half of H(X)', () => {
    // X = (a, b). Each reading alone gives 1 bit, and the same 1 bit about every class, so the redundancy I_min is
    // 1 bit; together they give 2: ISyn = 2 - 1 - 1 + 1 = 1 bit (the paper's equations 5 and 6), over H = 2
    const e = fake(four, 4, [{ [S]: four.map((x) => lowHigh(x >> 1)), [S2]: four.map((x) => lowHigh(x & 1)) }]);
    expect(infoCurve(e, 'x', S)[0]).toBeCloseTo(0.5, 9);
    expect(infoCurve(e, 'x', S2)[0]).toBeCloseTo(0.5, 9);
    expect(synergyCurve(e, 'x', S, S2)[0]).toBeCloseTo(0.5, 9);
  });

  it('none when one reading names the class and the other says nothing', () => {
    const e = fake(four, 4, [{ [S]: apart, [S2]: [0.5, 0.5, 0.5, 0.5] }]);
    expect(synergyCurve(e, 'x', S, S2)[0]).toBeCloseTo(0, 9);
  });
});

describe('gainMap and transferMap between successive samples, over H(X)', () => {
  const Z = chO(0);

  it('a neuron that learns the class from a ray: all of it is gained, and all of it is transferred from the ray', () => {
    // sample 0: the ray names the class, the neuron says nothing; sample 1: the neuron has taken the ray's value.
    // Per class: gain = 2 - min(0, 2) = 2 bits, transfer = min(2, 2) - min(2, 0) = 2 bits (equations 7 and 8), over H = 2
    const e = fake(four, 4, [{ [S]: apart, [Z]: [0.5, 0.5, 0.5, 0.5] }, { [S]: apart, [Z]: apart }]);
    const gain = gainMap(e, 'x', Z), transfer = transferMap(e, 'x', S, Z);
    for (let x = 0; x < 4; x++) {
      expect(gain[0][x]).toBe(0);
      expect(transfer[0][x]).toBe(0);
      expect(gain[1][x]).toBeCloseTo(1, 9);
      expect(transfer[1][x]).toBeCloseTo(1, 9);
    }
    // an uninformative second ray transfers nothing
    for (let x = 0; x < 4; x++) expect(transferMap(e, 'x', S2, Z)[1][x]).toBeCloseTo(0, 9);
  });

  it('a neuron that already knew it gains nothing and is given nothing', () => {
    const e = fake(four, 4, [{ [S]: apart, [Z]: apart }, { [S]: apart, [Z]: apart }]);
    for (let x = 0; x < 4; x++) {
      expect(gainMap(e, 'x', Z)[1][x]).toBeCloseTo(0, 9);
      expect(transferMap(e, 'x', S, Z)[1][x]).toBeCloseTo(0, 9);
    }
  });
});
