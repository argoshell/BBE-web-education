// The partial information decomposition (Williams & Beer 2010) on exact distributions, for the explorable "Partial
// information", and the agent claims it makes (Beer & Williams 2015).

import { describe, expect, it } from 'vitest';
import { presetNet } from '../src/sim/agents/infodyn';
import { probeAnalysis } from '../src/sim/agents/infodyn/analysis';
import { RandomState } from '../src/sim/core/random';
import { pid } from '../src/sim/analysis/information';
import { decompose, GATES, joint, latticeNodes, tableRows } from '../src/sim/analysis/pid';

const gate = (id: string, pa = 0.5, pb = 0.5) => decompose(GATES.find((g) => g.id === id)!.build({ pa, pb }));

describe('the decomposition of the page\'s gates', () => {
  it('gives the textbook values for balanced inputs', () => {
    const near = (x: number, y: number) => expect(x).toBeCloseTo(y, 9);
    let d = gate('copy'); near(d.uniqueA, 1); near(d.redundancy, 0); near(d.uniqueB, 0); near(d.synergy, 0);
    d = gate('same'); near(d.redundancy, 1); near(d.uniqueA, 0); near(d.synergy, 0);
    d = gate('xor'); near(d.iA, 0); near(d.iB, 0); near(d.synergy, 1); near(d.interaction, -1);
    d = gate('and');
    expect(d.redundancy).toBeCloseTo(0.3113, 4);
    expect(d.synergy).toBeCloseTo(0.5, 9);
    near(d.uniqueA, 0);
    d = gate('or'); expect(d.redundancy).toBeCloseTo(0.3113, 4); expect(d.synergy).toBeCloseTo(0.5, 9);
  });

  it('hides a redundant bit and a synergistic bit from interaction information', () => {
    const d = gate('rdnxor');
    expect(d.redundancy).toBeCloseTo(1, 9);
    expect(d.synergy).toBeCloseTo(1, 9);
    expect(d.interaction).toBeCloseTo(0, 9);
  });

  it('calls a bit of the two-bit copy redundant, the result I_min was criticized for', () => {
    const d = gate('twobit');
    expect(d.iAB).toBeCloseTo(2, 9);
    expect(d.redundancy).toBeCloseTo(1, 9);
    expect(d.synergy).toBeCloseTo(1, 9);
    expect(d.uniqueA).toBeCloseTo(0, 9);
  });

  it('adds up, and is never negative, on random distributions', () => {
    const r = new RandomState();
    r.setRandomSeed(7);
    for (let k = 0; k < 300; k++) {
      const na = 2 + (k % 3), nb = 2 + ((k >> 1) % 3), ns = 2 + ((k >> 2) % 3);
      const rows: [number, number, number, number][] = [];
      for (let a = 0; a < na; a++) for (let b = 0; b < nb; b++) for (let s = 0; s < ns; s++) rows.push([a, b, s, r.uniformRandom(0, 1) ** 3]);
      const d = decompose(joint(na, nb, ns, rows));
      expect(d.redundancy + d.uniqueA + d.uniqueB + d.synergy).toBeCloseTo(d.iAB, 9);
      expect(d.interaction).toBeCloseTo(d.redundancy - d.synergy, 9);
      for (const v of [d.redundancy, d.uniqueA, d.uniqueB, d.synergy]) expect(v).toBeGreaterThan(-1e-9);
    }
  });

  it('agrees with the sample-based decomposition the labs use', () => {
    // AND with P(A = 1) = 1/4 and P(B = 1) = 1/2, as 8 equally likely samples
    const J = GATES.find((g) => g.id === 'and')!.build({ pa: 0.25, pb: 0.5 });
    const s: number[] = [], a: number[] = [], b: number[] = [];
    for (const [x, y, z, p] of tableRows(J)) for (let k = 0; k < Math.round(p * 8); k++) { a.push(x); b.push(y); s.push(z); }
    expect(s).toHaveLength(8);
    const e = decompose(J), q = pid(s, 2, a, 2, b, 2);
    expect(q.redundancy).toBeCloseTo(e.redundancy, 9);
    expect(q.uniqueA).toBeCloseTo(e.uniqueA, 9);
    expect(q.uniqueB).toBeCloseTo(e.uniqueB, 9);
    expect(q.synergy).toBeCloseTo(e.synergy, 9);
  });

  it('has a redundancy lattice of 1, 4, 18, 166 and 7,579 nodes for one to five sources', () => {
    expect([1, 2, 3, 4, 5].map((n) => latticeNodes(n).length)).toEqual([1, 4, 18, 166, 7579]);
  });
});

describe('the active agent of Two lenses', () => {
  it('carries probe-size information synergistically in a sensor and its position', { timeout: 20000 }, () => {
    const a = probeAnalysis(presetNet('active'));
    const max = (x: number[]) => Math.max(...x);
    // Synergy of ray S1 and position about the probe size, over the probe size's entropy
    expect(max(a.rays[0].synergy)).toBeGreaterThan(0.1);
    // Unlike Beer & Williams' agent, the site's sensor also carries some on its own
    expect(max(a.rays[0].probe)).toBeGreaterThan(0.1);
    expect(a.correct).toBe(1);
  });
});
