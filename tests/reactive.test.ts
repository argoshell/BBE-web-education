// Reactive and dynamical agents (Beer 1996, on this site's evolved presets): the reactive agent's speed dies with its input,
// the dynamical agent's motor pair holds it, mutual inhibition past a pitchfork makes the memory permanent, and whether
// memory helps depends on how objects behave at the walls (src/sim/analysis/reactive.ts).

import { describe, expect, it } from 'vitest';
import { blindRun, catchTable, chase, darkEquilibria, darkMotors, FAST_TRIALS, orientAgent, pitchforkCross, withCross } from '../src/sim/analysis/reactive';

const R = orientAgent('reactive'), D = orientAgent('dynamical');

describe('the motor pair in the dark', () => {
  it('forgets at once in the reactive agent and slowly in the dynamical one', () => {
    const r = darkMotors(R.ctl.circuit), d = darkMotors(D.ctl.circuit);
    expect(r.memory).toBeCloseTo(1, 6);
    expect(d.memory).toBeGreaterThan(5);
    expect(d.memory).toBeLessThan(7);
    expect(d.settle).toBeLessThan(1);
    expect(darkEquilibria(d)).toHaveLength(1);
    expect(darkEquilibria(d)[0].stable).toBe(true);
  });

  it('splits its rest point in two past a cross weight of about -5.96', () => {
    const w = pitchforkCross(D);
    expect(w).toBeGreaterThan(-6.1);
    expect(w).toBeLessThan(-5.8);
    expect(darkMotors(withCross(D, w + 0.05).ctl.circuit).latched).toBe(false);
    const eq = darkEquilibria(darkMotors(withCross(D, -7).ctl.circuit));
    expect(eq).toHaveLength(3);
    expect(eq.filter((e) => e.stable)).toHaveLength(2);
    expect(eq.filter((e) => e.stable).every((e) => Math.abs(e.o1 - e.o2) > 0.3)).toBe(true);
    // memory grows as the cross inhibition approaches the pitchfork
    expect(darkMotors(withCross(D, -5.5).ctl.circuit).memory).toBeGreaterThan(18);
  });
});

describe('closing the eyes', () => {
  it('stops the reactive agent within about a time unit, the dynamical one only slowly, and the latched one never', () => {
    for (const t of FAST_TRIALS) {
      for (const at of [10, 20]) {
        const r = blindRun(R, t, at), d = blindRun(D, t, at), l = blindRun(withCross(D, -7), t, at);
        if (!Number.isNaN(r.halfTime)) expect(r.halfTime).toBeLessThan(2);
        expect(d.halfTime).toBeGreaterThan(5);
        expect(Number.isNaN(l.halfTime)).toBe(true);
        expect(Math.abs(l.dx)).toBeLessThan(15);
      }
      expect(Math.abs(blindRun(D, t, 35).dx)).toBeLessThan(15);
      expect(Math.abs(blindRun(D, t, 30).dx)).toBeGreaterThan(15);
    }
  });

  it('shows the reactive agent stopping when the object leaves view while the dynamical one keeps it in view', () => {
    for (const t of FAST_TRIALS) {
      const r = chase(R, t), d = chase(D, t);
      expect(Math.abs(r.dx)).toBeGreaterThan(50);
      expect(Math.abs(d.dx)).toBeLessThan(15);
      expect(Number.isNaN(r.regainedAt)).toBe(true);
    }
  });
});

describe('memory as a bet on the world', () => {
  it('pays where objects stop at the walls and costs where they bounce', () => {
    const c = catchTable(-7);
    expect(c.n).toBe(100);
    expect(c.changed.stop).toBeGreaterThanOrEqual(95);
    expect(c.evolved.stop).toBeGreaterThan(c.reactive.stop);
    expect(c.reactive.bounce).toBeGreaterThan(c.changed.bounce);
    expect(c.reactive.bounce).toBeGreaterThan(c.evolved.bounce);
  }, 20000);
});
