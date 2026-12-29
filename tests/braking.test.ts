// Braking by time to contact (Lee 1976): tau from the image, tau-dot and its critical value -1/2, holding tau-dot with limited
// brakes, and a driver who brakes from the image alone (src/sim/analysis/braking.ts).

import { describe, expect, it } from 'vitest';
import { angleTau, constantBraking, drive, holdTauDot, idealDecel, imageTau, opticalAngle, opticalDriver, REST, STARTS, tauDot } from '../src/sim/analysis/braking';

describe('tau from the image', () => {
  it('equals the time to contact whatever the object’s width, and the angle version agrees while the object looks small', () => {
    for (const w of [0.5, 2, 8]) for (const [z, v] of [[60, 20], [10, 3], [100, 40]]) expect(imageTau(w, z, v)).toBeCloseTo(z / v, 12);
    // With x = w / 2z the angle version is (z / v) (atan x / x) (1 + x^2), about (z / v) (1 + 2 x^2 / 3): for a 2 m
    // object 60 m ahead (x = 1/60) that is 1.85e-4 above the time to contact, 3 s
    expect(Math.abs(angleTau(2, 60, 20) / 3 - 1)).toBeLessThan(1e-3);
    expect(angleTau(2, 60, 20) / 3 - 1).toBeCloseTo((2 / 3) / 3600, 7);
    // Up close, a wide object fills the view and the angle version overestimates the time left: at x = 1 (a 2 m object
    // 1 m ahead) the angle is pi / 2 and grows at w v / (z^2 + w^2 / 4) = v, so it is pi / 2 over v, against 1 / v
    expect(opticalAngle(2, 1)).toBeCloseTo(Math.PI / 2, 12);
    expect(angleTau(2, 1, 4)).toBeCloseTo(Math.PI / 8, 12);
    expect(angleTau(2, 2, 20)).toBeGreaterThan(1.1 * (2 / 20));
    // It is the angle over its rate of growth as the car closes at speed v (the rate by central difference)
    for (const [w, z, v] of [[2, 60, 20], [6, 5, 3], [0.5, 1, 10]]) {
      const e = 1e-6, rate = (opticalAngle(w, z - v * e) - opticalAngle(w, z + v * e)) / (2 * e);
      expect(angleTau(w, z, v)).toBeCloseTo(opticalAngle(w, z) / rate, 7);
    }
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

  it('ends where constant deceleration puts it: at speed sqrt(v^2 - 2 d z) at the object, or v^2 / 2d along the road', () => {
    // Braking at 95% of the ideal 10/3 m/s^2 from 20 m/s, 60 m away: v^2 - 2 d z = 400 - 380, so it hits at sqrt(20) = 4.47 m/s.
    // The steps are exact for a constant deceleration, also the last, partial one.
    const weak = constantBraking(60, 20, 0.95 * idealDecel(60, 20));
    expect(weak.end).toEqual({ crashed: true, speed: expect.closeTo(Math.sqrt(20), 9) });
    expect(weak.v[weak.v.length - 1]).toBeCloseTo(Math.sqrt(20), 9);
    expect(weak.z[weak.z.length - 1]).toBeLessThan(0.1);
    // Not braking at all: it hits at full speed, after 3 s
    const none = constantBraking(60, 20, 0);
    expect(none.end).toEqual({ crashed: true, speed: 20 });
    expect(Math.abs(none.t[none.t.length - 1] - 3)).toBeLessThan(0.006);
    // Braking at 3.5: it stops after 400 / 7 = 57.14 m, 2.857 m short (the car counts as at rest below 0.05 m/s, where
    // it has 0.05^2 / 7 = 0.0004 m still to go)
    const strong = constantBraking(60, 20, 3.5);
    expect(strong.end.crashed).toBe(false);
    expect(Math.abs((strong.end.crashed ? NaN : strong.end.gap) - (60 - 400 / 7))).toBeLessThan(REST * REST / 7 + 1e-9);
    expect(strong.v[strong.v.length - 1]).toBe(0);
    // Time is recorded every fourth step of 0.005 s, and the end
    expect(strong.t.slice(0, 3)).toEqual([0, 0.02, 0.04].map((v) => expect.closeTo(v, 12)));
    expect(strong.v[1]).toBeCloseTo(20 - 3.5 * 0.02, 12);
    expect(strong.z[1]).toBeCloseTo(60 - 20 * 0.02 + 0.5 * 3.5 * 0.02 ** 2, 12);
    // Contact within a step in which the brakes would have stopped the car: from 0.5 m/s, 0.3 mm away, braking at 200
    // (it would stop in 0.625 mm): v^2 - 2 d z = 0.25 - 0.12, so it touches at sqrt(0.13) = 0.36 m/s
    expect(drive(0.0003, 0.5, () => 200).end).toEqual({ crashed: true, speed: expect.closeTo(Math.sqrt(0.13), 12) });
    // and with 0.7 mm to go it stops short, by 0.075 mm
    expect(drive(0.0007, 0.5, () => 200).end).toEqual({ crashed: false, gap: expect.closeTo(0.000075, 12) });
    // Touching the object below the resting speed counts as stopping at it: from 0.03 m/s, 0.05 mm away, braking at 8
    // (it would stop in 0.056 mm) it touches at 0.01 m/s
    expect(drive(0.00005, 0.03, () => 8).end).toEqual({ crashed: false, gap: 0 });
    // Slow contact while still braking gently: from 0.5 m/s, 2 mm away, braking at 1: sqrt(0.25 - 0.004) = 0.496 m/s
    expect(drive(0.002, 0.5, () => 1).end).toEqual({ crashed: true, speed: expect.closeTo(Math.sqrt(0.246), 12) });
    // Gentle braking (under 1 m/s^2) into the object: sqrt(400 - 2 * 0.5 * 10) = 19.75 m/s
    expect(constantBraking(10, 20, 0.5).end).toEqual({ crashed: true, speed: expect.closeTo(Math.sqrt(390), 9) });
  });

  it('counts the car as at rest once it is slower than 0.05 m/s, with the gap it has then', () => {
    // Braking at 3.5 from 20 m/s: the speed falls by 0.0175 a step; when it has reached v1 <= 0.05 the car has gone
    // (400 - v1^2) / 7 m (constant deceleration), and that is where it is reported to stop
    let v1 = 20;
    while (v1 > REST) v1 -= 3.5 * 0.005;
    expect(v1).toBeGreaterThan(0.03);
    const r = constantBraking(60, 20, 3.5);
    expect(r.end).toEqual({ crashed: false, gap: expect.closeTo(60 - (400 - v1 * v1) / 7, 9) });
    expect(r.z[r.z.length - 1]).toBeCloseTo(60 - (400 - v1 * v1) / 7, 9);
  });

  it('respects the limits of the brakes: never below zero, never above the limit, and says when the limit was reached', () => {
    const asked = drive(60, 20, (t) => (t < 1 ? -5 : 100), 6);
    expect(asked.saturated).toBe(true);
    expect(Math.min(...asked.d)).toBe(0);
    expect(Math.max(...asked.d)).toBe(6);
    // One second coasting at 20 m/s, then braking at 6: 20 + 400 / 12 = 53.33 m, so 6.67 m short
    expect(asked.end.crashed ? NaN : asked.end.gap).toBeCloseTo(60 - 20 - 400 / 12, 2);
    expect(drive(60, 20, () => 5, 6).saturated).toBe(false);
    // Braking exactly at the limit counts as reaching it
    expect(drive(60, 20, () => 6, 6).saturated).toBe(true);
    // The deceleration function is handed the deceleration of the step before, 0 at the start
    const seen: number[] = [];
    drive(60, 20, (_t, _z, _v, prev) => { seen.push(prev); return prev + 0.5; }, 2);
    expect(seen.slice(0, 6)).toEqual([0, 0.5, 1, 1.5, 2, 2]);
    // so the driver who sees only the image starts with the brake off
    expect(opticalDriver(60, 20, 2, 20, -0.4, 8).d[0]).toBe(0);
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

describe('a drive that runs out of time', () => {
  it('is reported as still moving, with the gap and speed it had then', () => {
    // Coasting at 20 m/s from 1000 m: after 30 s it has covered 600 m and has not slowed
    const coast = drive(1000, 20, () => 0);
    expect(coast.timedOut).toBe(true);
    expect(coast.end.crashed).toBe(false);
    if (!coast.end.crashed) expect(coast.end.gap).toBeCloseTo(400, 0);
    expect(coast.v[coast.v.length - 1]).toBe(20);
    expect(coast.z[coast.z.length - 1]).toBeCloseTo(400, 0);
    // Braking too gently to stop in the time: v = 20 - 0.6 t is 2 m/s at 30 s, having covered 330 m
    const slow = constantBraking(400, 20, 0.6);
    expect(slow.timedOut).toBe(true);
    if (!slow.end.crashed) expect(slow.end.gap).toBeCloseTo(70, 0);
    expect(slow.v[slow.v.length - 1]).toBeCloseTo(2, 1);
  });

  it('is not what a drive that stops or crashes reports', () => {
    expect(constantBraking(60, 20, 4).timedOut).toBe(false);
    expect(constantBraking(60, 20, 1).timedOut).toBe(false);
    expect(constantBraking(60, 20, 1).end.crashed).toBe(true);
  });
});

describe('every drive the page can ask for', () => {
  // drive() gives up after 30 s of simulated time; these check that nothing the page's controls can ask for gets near
  // that limit.
  // Ranges from src/ui/explore/braking/figures.tsx: 60 m at 20 m/s with brakes limited to 8 m/s^2; constant braking 1 to 8;
  // tau-dot held at -0.9 to -0.1 in steps of 0.05; the image driver's gain 1 to 40 and target -0.8 to -0.2 in steps of 0.05.
  const ended = (r: ReturnType<typeof drive>) => {
    const last = r.t.length - 1;
    expect(r.t[last]).toBeLessThan(20);
    if (r.end.crashed) { expect(r.end.speed).toBeGreaterThan(REST); expect(r.v[last]).toBe(r.end.speed); expect(r.z[last]).toBeLessThan(r.v[last - 1] * 0.03); }
    // (a car that reaches the object in the step in which it falls below the resting speed is given a gap just below
    // zero: by less than that step's travel, (0.05 + 8 * 0.005 / 2) * 0.005 m = 0.35 mm)
    else { expect(r.z[last]).toBeCloseTo(Math.max(0, r.end.gap), 9); expect(r.end.gap).toBeGreaterThan(-(REST + 0.02) * 0.005); expect(r.v[last - 1]).toBeLessThan(0.3); }
  };
  it('ends at rest or at the object well within the time limit: constant braking and held tau-dot', () => {
    for (let k = 0; k <= 70; k++) ended(constantBraking(60, 20, 1 + 0.1 * k));
    for (let k = 0; k <= 16; k++) ended(holdTauDot(60, 20, -0.9 + 0.05 * k, 8));
  });
  it('ends at rest or at the object well within the time limit: the driver who sees only the image, for every gain and target', () => {
    for (const s of STARTS) for (let gain = 1; gain <= 40; gain++) for (let k = 0; k <= 12; k++) ended(opticalDriver(s.z0, s.v0, s.w, gain, -0.8 + 0.05 * k, 8));
  }, 60000);
});

describe('a driver who sees only the image', () => {
  it('stops every one of five different approaches when its gain is high and its target a little above -1/2', () => {
    for (const s of STARTS) expect(opticalDriver(s.z0, s.v0, s.w, 20, -0.4, 8).end.crashed).toBe(false);
    expect(STARTS.some((s) => opticalDriver(s.z0, s.v0, s.w, 2, -0.5, 8).end.crashed)).toBe(true);
  });
});
