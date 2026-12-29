// The referential communication model (Williams, Beer & Gasser 2008) and the claims its explorable makes about this
// site's evolved pairs.

import { describe, expect, it } from 'vitest';
import {
  angularSensors, arc, bearingSensors, decodeRef, REF_OFFSETS, REF_RANGE, refGenomeSize, refScore, refTargets, runRef,
  SENDER_LIMIT, wrapAngle,
} from '../src/sim/agents/minimal/referential';
import { RandomState } from '../src/sim/core/random';
import { bestRef, blinding, generalization, offsetGrid, parkedScore, refPair, refPreset, refSeeds, strategy, targetGrid, targetRange, testScore } from '../src/sim/analysis/referential';

describe('referential model', () => {
  it('measures arcs the short way round', () => {
    expect(arc(0.1, 2 * Math.PI - 0.1)).toBeCloseTo(0.2, 12);
    expect(arc(0, Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(wrapAngle(-0.5)).toBeCloseTo(2 * Math.PI - 0.5, 12);
  });

  it('senses the other agent only within π/8, linearly, one sensor per direction', () => {
    const out = new Float64Array(2);
    angularSensors(1, 1 + REF_RANGE / 2, out, 0);
    expect(out[0]).toBeCloseTo(0.5, 12); expect(out[1]).toBe(0);
    angularSensors(1, 1 - REF_RANGE / 4, out, 0);
    expect(out[0]).toBe(0); expect(out[1]).toBeCloseTo(0.75, 12);
    angularSensors(1, 1 + REF_RANGE * 1.01, out, 0);
    expect(out[0]).toBe(0); expect(out[1]).toBe(0);
  });

  it('encodes a bearing as (sin θ + 1)/2 and (cos θ + 1)/2', () => {
    const out = new Float64Array(4);
    bearingSensors(Math.PI / 2, out);
    expect(out[2]).toBeCloseTo(1, 12); expect(out[3]).toBeCloseTo(0.5, 12);
  });

  it('places the targets as the paper does', () => {
    expect(refTargets('free')).toHaveLength(10);
    expect(refTargets('discrete').map((t) => t * 180 / Math.PI)).toEqual([90, 150, 210, 270].map((d) => expect.closeTo(d, 9)));
    const c = refTargets('continuum');
    expect(c).toHaveLength(10);
    expect(c[0]).toBeCloseTo(Math.PI / 2, 12); expect(c[9]).toBeCloseTo((3 * Math.PI) / 2, 12);
    expect(REF_OFFSETS.map((o) => Math.round((o * 32) / Math.PI)).sort((a, b) => a - b)).toEqual([-3, -2, -1, 1, 2, 3]);
  });

  it('scores 1 − (d1 + d2)/2π and keeps a confined sender within π/4', () => {
    const rs = new RandomState(); rs.setRandomSeed(3);
    const g = Array.from({ length: refGenomeSize() }, () => rs.uniformRandom(-1, 1));
    const p = decodeRef(g);
    const run = runRef(p, 'discrete', refTargets('discrete')[1], REF_OFFSETS[0], {}, true, 1);
    expect(run.score).toBeCloseTo(1 - (run.d1 + run.d2) / (2 * Math.PI), 12);
    expect(Math.max(...run.sender.map((s) => Math.abs(s)))).toBeLessThanOrEqual(SENDER_LIMIT + 1e-12);
    // d1 and d2 are the receiver's distances from the target at times 80 and 90 (Williams, Beer & Gasser 2008: the
    // receiver must be at the target from 80 on), measured the short way round, here from the recorded path
    const target = refTargets('discrete')[1];
    expect(run.t[800]).toBeCloseTo(80, 9);
    expect(run.t).toHaveLength(901);
    expect(run.d1).toBeCloseTo(arc(run.receiver[800], target), 12);
    expect(run.d2).toBeCloseTo(arc(run.receiver[900], target), 12);
    expect(run.final).toBeCloseTo(wrapAngle(run.receiver[900]), 12);
    expect(run.receiver[0]).toBe(REF_OFFSETS[0]);
    expect(run.sender[0]).toBe(0);
    // A random pair does not do the task: it is not at the target at both times
    expect(run.d1 + run.d2).toBeGreaterThan(0.1);
  });

  it('gives a receiver that parks at π 67% on the four targets and 72% on the ten, 50% averaged round the circle', () => {
    expect(parkedScore('discrete', Math.PI)).toBeCloseTo(2 / 3, 9);
    expect(parkedScore('continuum', Math.PI)).toBeCloseTo(13 / 18, 9);
    const free = Array.from({ length: 36 }, (_, k) => parkedScore('free', (k * Math.PI) / 18));
    expect(free.reduce((a, b) => a + b, 0) / free.length).toBeCloseTo(0.5, 1);
  });

  it('replays a recorded sender exactly', () => {
    const p = refPair('discrete');
    const live = runRef(p, 'discrete', refTargets('discrete')[2], REF_OFFSETS[1]);
    const replay = runRef(p, 'discrete', refTargets('discrete')[2], REF_OFFSETS[1], { senderPath: live.senderPath });
    expect(replay.final).toBe(live.final);
  });
});

describe('the targets and offsets the figures are drawn over', () => {
  it('free: the whole circle, open at 2π (which is 0 again); the other conditions: the half circle from π/2 to 3π/2, ends included', () => {
    expect(targetRange('free')).toEqual([0, 2 * Math.PI]);
    expect(targetGrid('free', 4)).toEqual([0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((v) => expect.closeTo(v, 12)));
    for (const cond of ['discrete', 'continuum'] as const) {
      expect(targetRange(cond)).toEqual([Math.PI / 2, (3 * Math.PI) / 2]);
      expect(targetGrid(cond, 5)).toEqual([2, 3, 4, 5, 6].map((k) => expect.closeTo((k * Math.PI) / 4, 12)));
    }
    // The paper's four targets and ten targets are on these grids
    expect(targetGrid('discrete', 4)).toEqual(refTargets('discrete').map((v) => expect.closeTo(v, 12)));
    expect(targetGrid('continuum', 10)).toEqual(refTargets('continuum').map((v) => expect.closeTo(v, 12)));
  });

  it('offsets: evenly over ±3π/32 without 0, and the six evolved offsets are on that grid', () => {
    const m = (3 * Math.PI) / 32;
    expect(offsetGrid(7)).toEqual([-1, -2 / 3, -1 / 3, 1 / 3, 2 / 3, 1].map((v) => expect.closeTo(v * m, 12)));
    expect(offsetGrid(7)).toEqual([...REF_OFFSETS].sort((a, b) => a - b).map((v) => expect.closeTo(v, 12)));
    expect(offsetGrid(4)).toEqual([-1, -1 / 3, 1 / 3, 1].map((v) => expect.closeTo(v * m, 12)));
  });

  it('the test score is the mean score of the trials on those grids; how step-like a pair is, a share of the steps between targets', () => {
    const p = refPair('discrete'), targets = targetGrid('discrete', 3), offsets = offsetGrid(3);
    expect(offsets.length).toBe(2);
    let sum = 0;
    for (const t of targets) for (const o of offsets) sum += runRef(p, 'discrete', t, o).score;
    expect(testScore('discrete', 3, 3)).toBeCloseTo(sum / 6, 12);
    expect(sum / 6).toBeGreaterThan(0.8);
    // Pair 7 over 13 targets: the receiver's mean end moves less than a third as far as the target over 6 of the 12 steps
    const g = generalization('discrete', 13, 7);
    expect(g.targets).toEqual(targetGrid('discrete', 13));
    const mean = g.targets.map((_, i) => g.finals.reduce((a, r) => a + r[i], 0) / g.finals.length);
    let count = 0;
    for (let i = 1; i < 13; i++) if (Math.abs(mean[i] - mean[i - 1]) < (g.targets[i] - g.targets[i - 1]) / 3) count++;
    expect(count).toBeGreaterThan(2);
    expect(count).toBeLessThan(12);
    expect(g.flat).toBeCloseTo(count / 12, 12);
    // The pair evolved on ten targets follows the target more smoothly: fewer of its steps are flat, by the same count
    const smooth = generalization('continuum', 13), meanC = smooth.targets.map((_, i) => smooth.finals.reduce((a, r) => a + r[i], 0) / smooth.finals.length);
    let countC = 0;
    for (let i = 1; i < 13; i++) if (Math.abs(meanC[i] - meanC[i - 1]) < (smooth.targets[i] - smooth.targets[i - 1]) / 3) countC++;
    expect(smooth.flat).toBeCloseTo(countC / 12, 12);
    expect(countC).toBeLessThan(count);
    // and its mean score is the mean over the six evolved offsets and the targets
    expect(g.mean).toBeCloseTo(g.scores.flat().reduce((a, b) => a + b, 0) / (6 * 13), 12);
    expect(g.scores[2][5]).toBe(runRef(refPair('discrete', 7), 'discrete', g.targets[5], REF_OFFSETS[2]).score);
  });
});

describe('stored pairs', () => {
  for (const cond of ['free', 'discrete', 'continuum'] as const) {
    it(`${cond}: every stored pair scores its stored fitness`, () => {
      for (const seed of refSeeds(cond)) expect(refScore(refPair(cond, seed), cond)).toBeCloseTo(refPreset(cond, seed).fitness, 5);
      expect(refSeeds(cond)[0]).toBe(bestRef(cond));
    });
  }
});

describe('claims on the page', () => {
  const DEG = Math.PI / 180;
  it('free: pair 15 sits and waits, pairs 10 and 12 shepherd', () => {
    const sit = strategy('free', 15);
    expect(sit.senderSpread).toBeLessThan(15 * DEG);
    expect(Math.abs(sit.senderOffset)).toBeGreaterThan(100 * DEG); expect(Math.abs(sit.senderOffset)).toBeLessThan(140 * DEG);
    expect(sit.lastContact).toBeLessThan(60);
    for (const seed of [10, 12]) {
      const sh = strategy('free', seed);
      expect(Math.abs(sh.senderOffset)).toBeLessThan(40 * DEG);
      expect(sh.contact).toBeGreaterThan(0.4); expect(sh.contact).toBeLessThan(0.6);
    }
  });

  it('four targets: only pair 7 is step-like enough for the goal, and the best pair is not', () => {
    const flat = Object.fromEntries(refSeeds('discrete').map((s) => [s, generalization('discrete', 91, s).flat]));
    expect(flat[7]).toBeGreaterThanOrEqual(0.45);
    // A share of the 90 steps between neighbouring targets
    for (const f of Object.values(flat)) expect(Math.abs(f * 90 - Math.round(f * 90))).toBeLessThan(1e-9);
    for (const [s, f] of Object.entries(flat)) if (s !== '7') expect(f).toBeLessThan(0.45);
  }, 60000);

  it('cutting contact late changes nothing; cutting it early ruins the score', () => {
    for (const cond of ['free', 'discrete', 'continuum'] as const) {
      const b = blinding(cond, [10, 60]);
      expect(b.score[0]).toBeLessThan(b.normal - 0.25);
      expect(b.score[1]).toBeGreaterThan(b.normal - 0.02);
    }
  }, 60000);

  it('ten targets: two crossings, the first earlier for targets further round; the ends level off; pair 5 rises throughout', () => {
    const crossings = (deg: number) => {
      const r = runRef(refPair('continuum'), 'continuum', deg * DEG, REF_OFFSETS[3], {}, true, 1), out: number[] = [];
      for (let k = 1; k < r.t.length; k++) {
        const a = r.receiver[k] - r.sender[k], b = r.receiver[k - 1] - r.sender[k - 1];
        if (Math.sin(a) * Math.sin(b) < 0 && Math.cos(a) > 0.5) out.push(r.t[k]);
      }
      return out;
    };
    const cs = [90, 150, 210, 270].map(crossings);
    for (const c of cs) { expect(c).toHaveLength(2); expect(c[0]).toBeGreaterThan(12); expect(c[1]).toBeLessThan(33); }
    for (let i = 1; i < cs.length; i++) expect(cs[i][0]).toBeLessThanOrEqual(cs[i - 1][0]);
    expect(cs[0][0] - cs[3][0]).toBeGreaterThan(2.5);
    expect(Math.abs(cs[0][1] - cs[3][1])).toBeLessThan(1);
    const mean = (seed: number) => { const g = generalization('continuum', 46, seed); return g.targets.map((_, i) => g.finals.reduce((a, r) => a + r[i], 0) / g.finals.length); };
    const best = mean(bestRef('continuum'));
    expect(best[0] - Math.PI / 2).toBeGreaterThan(15 * DEG);
    expect(3 * Math.PI / 2 - best[45]).toBeGreaterThan(10 * DEG);
    const five = mean(5);
    for (let i = 1; i < five.length; i++) expect(five[i]).toBeGreaterThan(five[i - 1]);
  }, 60000);
});
