// What the body contributes: the muscle as a filter, walkers matched to their leg's swing range, and an equilibrium point at
// a joint (src/sim/analysis/body.ts).

import { describe, expect, it } from 'vitest';
import { equilibrium, joint, muscle, rangeCurves } from '../src/sim/analysis/body';
import { WALKER_IDS, WALKERS } from '../src/ui/explore/walker/walkers';

describe('the muscle as a filter', () => {
  it('smooths away the fast pulses as its time constant grows, and then the slow rhythm too', () => {
    const taus = [0.005, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 1];
    const runs = taus.map((t) => muscle(t));
    for (let i = 1; i < runs.length; i++) {
      expect(runs[i].ripple).toBeLessThan(runs[i - 1].ripple);
      expect(runs[i].rhythm).toBeLessThan(runs[i - 1].rhythm + 0.03);
    }
    expect(runs[0].rhythm).toBeGreaterThan(0.95);
    expect(runs[0].ripple).toBeGreaterThan(2);
    // A window of time constants keeps most of the rhythm and little of the ripple
    const mid = muscle(0.25);
    expect(mid.rhythm).toBeGreaterThan(0.6);
    expect(mid.ripple).toBeLessThan(0.2);
    expect(muscle(1).rhythm).toBeLessThan(0.3);
  });
});

describe('walkers matched to their leg', () => {
  it('walk slower in a leg with a wider or narrower swing than the one they evolved in', () => {
    const normal = Math.PI / 6, ranges = [0.36, 0.42, 0.48, normal, 0.56, 0.62, 0.7];
    const curves = rangeCurves(WALKER_IDS.map((k) => WALKERS[k].params()), ranges);
    for (const c of curves) {
      const at = c[3];
      expect(c[1]).toBeLessThan(at);
      expect(c[5]).toBeLessThan(at);
      expect(at).toBeGreaterThan(0.98 * Math.max(...c));
    }
  }, 20000);
});

describe('an equilibrium point at a joint', () => {
  it('holds the limb where the muscles balance and brings it back after a push, more stiffly with co-contraction', () => {
    expect(equilibrium(0.25, 0.75).angle).toBeCloseTo(30, 10);
    expect(equilibrium(1, 3).angle).toBeCloseTo(30, 10);
    expect(equilibrium(1, 3).stiffness).toBeCloseTo(4, 10);
    const soft = joint(0.25, 0.75), stiff = joint(1, 3);
    expect(soft.angle[soft.angle.length - 1]).toBeCloseTo(30, 1);
    expect(stiff.angle[stiff.angle.length - 1]).toBeCloseTo(30, 1);
    expect(stiff.maxDeflection).toBeLessThan(8);
    expect(soft.maxDeflection).toBeGreaterThan(10);
  });
});
