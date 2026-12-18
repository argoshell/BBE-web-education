// Braking by time to contact (Lee 1976): tau from the image, tau-dot and its critical value -1/2, holding tau-dot with limited
// brakes, and a driver who brakes from the image alone (src/sim/analysis/braking.ts).

import { describe, expect, it } from 'vitest';
import { angleTau, constantBraking, holdTauDot, idealDecel, imageTau, opticalDriver, STARTS, tauDot } from '../src/sim/analysis/braking';

describe('tau from the image', () => {
  it('equals the time to contact whatever the object’s width, and the angle version agrees while the object looks small', () => {
    for (const w of [0.5, 2, 8]) for (const [z, v] of [[60, 20], [10, 3], [100, 40]]) expect(imageTau(w, z, v)).toBeCloseTo(z / v, 12);
    expect(angleTau(2, 60, 20) / 3 - 1).toBeLessThan(1e-3);
    // Up close, a wide object fills the view and the angle version overestimates the time left
    expect(angleTau(2, 2, 20)).toBeGreaterThan(1.1 * (2 / 20));
  });
});

describe('braking at a constant rate', () => {
  it('stops exactly at the object with tau-dot at -1/2 throughout; a little less braking crashes, a little more stops short', () => {
    const d = idealDecel(60, 20);
    const ok = constantBraking(60, 20, d);
    expect(ok.end.crashed).toBe(false);
    expect(ok.end.crashed ? 1 : ok.end.gap).toBeLessThan(0.01);
    for (let i = 0; i < ok.tauDot.length - 10; i++) expect(ok.tauDot[i]).toBeCloseTo(-0.5, 6);
    const weak = constantBraking(60, 20, 0.95 * d), strong = constantBraking(60, 20, 1.05 * d);
    expect(weak.end.crashed).toBe(true);
    expect(weak.tauDot.slice(0, -2).every((x) => x < -0.5)).toBe(true);
    expect(weak.tauDot[weak.tauDot.length - 3]).toBeLessThan(weak.tauDot[0]);
    expect(strong.end.crashed).toBe(false);
    expect(strong.end.crashed ? 0 : strong.end.gap).toBeGreaterThan(2);
    expect(strong.tauDot.slice(0, -2).every((x) => x > -0.5)).toBe(true);
  });

  it('has tau-dot equal to the rate of change of z / v', () => {
    const r = constantBraking(80, 25, 3);
    for (const i of [5, 40, 80]) {
      const slope = (r.z[i + 1] / r.v[i + 1] - r.z[i - 1] / r.v[i - 1]) / (r.t[i + 1] - r.t[i - 1]);
      expect(slope).toBeCloseTo(tauDot(r.z[i], r.v[i], 3), 3);
    }
  });
});

describe('holding tau-dot', () => {
  it('brakes ever less above -1/2, constantly at -1/2, and ever more below, which limited brakes cannot keep up with', () => {
    const lim = 8;
    for (const k of [-0.45, -0.3, -0.1]) {
      const r = holdTauDot(60, 20, k, lim);
      expect(r.end.crashed).toBe(false);
      expect(r.saturated).toBe(false);
      expect(r.d[r.d.length - 2]).toBeLessThan(r.d[1]);
    }
    // From -1/2 up toward 0: rest at the object, and the higher the value the harder the braking at first and the longer the stop (Lee 1976, fig. 4)
    const held = [-0.5, -0.45, -0.3, -0.1].map((k) => holdTauDot(60, 20, k, lim));
    for (const r of held) expect(r.end.crashed ? 1 : r.end.gap).toBeLessThan(0.1);
    for (let i = 1; i < held.length; i++) {
      expect(held[i].d[0]).toBeGreaterThan(held[i - 1].d[0]);
      expect(held[i].t[held[i].t.length - 1]).toBeGreaterThan(held[i - 1].t[held[i - 1].t.length - 1]);
    }
    const half = holdTauDot(60, 20, -0.5, lim);
    expect(half.end.crashed).toBe(false);
    expect(Math.max(...half.d) - Math.min(...half.d.slice(1, -1))).toBeLessThan(1e-6);
    for (const k of [-0.9, -0.7, -0.55]) {
      const r = holdTauDot(60, 20, k, lim);
      expect(r.saturated).toBe(true);
      expect(r.end.crashed).toBe(true);
    }
  });
});

describe('a driver who sees only the image', () => {
  it('stops every one of five different approaches when its gain is high and its target a little above -1/2', () => {
    for (const s of STARTS) expect(opticalDriver(s.z0, s.v0, s.w, 20, -0.4, 8).end.crashed).toBe(false);
    expect(STARTS.some((s) => opticalDriver(s.z0, s.v0, s.w, 2, -0.5, 8).end.crashed)).toBe(true);
  });
});
