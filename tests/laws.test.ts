// Phenomenal and mechanistic laws: Kepler's ellipses from Newton's gravity, the HKB phase law, and two coupled oscillators
// whose averaged dynamics give that law (src/sim/analysis/laws.ts).

import { describe, expect, it } from 'vitest';
import {
  antiPhaseStable, averagedLaw, freeAmplitude, hkbPotential, hkbRate, orbit, OSC_DEFAULTS, oscStep, predictedSwitch, ramp, relaxPhase, settle, startState, sweepPhase,
} from '../src/sim/analysis/laws';

describe('Kepler and Newton', () => {
  it('a bound orbit is an ellipse that closes after Kepler’s period; a fast one escapes', () => {
    const c = orbit(1);
    expect(c.eccentricity).toBeCloseTo(0, 10);
    for (const v0 of [0.6, 0.9, 1.2]) {
      const o = orbit(v0);
      expect(o.bound).toBe(true);
      const n = o.pts.length;
      expect(Math.hypot(o.pts[n - 2] - 1, o.pts[n - 1])).toBeLessThan(0.02);
      // Every point lies on the conic r = p / (1 + e cos(theta - theta_p)), with the far point at the start (theta_p = pi)
      const e = o.eccentricity, pp = v0 * v0;
      for (let i = 0; i < n; i += 2) {
        const x = o.pts[i], y = o.pts[i + 1], r = Math.hypot(x, y), th = Math.atan2(y, x);
        expect(Math.abs(r - pp / (1 + e * Math.cos(th - (v0 < 1 ? Math.PI : 0))))).toBeLessThan(2e-3);
      }
    }
    expect(orbit(1.42).bound).toBe(false);
    const esc = orbit(1.42), m = esc.pts.length;
    expect(Math.hypot(esc.pts[m - 2], esc.pts[m - 1])).toBeGreaterThan(8);
  });
});

describe('the HKB phase law', () => {
  it('has in-phase always stable and anti-phase stable only while b/a > 1/4', () => {
    const d = 1e-6;
    for (const r of [0.1, 0.2, 0.24, 0.26, 0.5, 1]) {
      // Slope of the rate at the fixed points: negative means stable
      expect((hkbRate(d, 1, r) - hkbRate(-d, 1, r)) / (2 * d)).toBeLessThan(0);
      expect((hkbRate(Math.PI + d, 1, r) - hkbRate(Math.PI - d, 1, r)) / (2 * d) < 0).toBe(r > 0.25);
      expect(antiPhaseStable(1, r)).toBe(r > 0.25);
    }
    // V' = -rate
    expect((hkbPotential(1 + d, 1, 0.3) - hkbPotential(1 - d, 1, 0.3)) / (2 * d)).toBeCloseTo(-hkbRate(1, 1, 0.3), 6);
    expect(Math.abs(relaxPhase(Math.PI - 0.3, 1, 0.5, 40))).toBeCloseTo(Math.PI, 6);
    expect(relaxPhase(Math.PI - 0.3, 1, 0.2, 40)).toBeCloseTo(0, 6);
  });

  it('shows hysteresis: once in-phase, slowing down again does not bring anti-phase back', () => {
    const down = [1, 0.8, 0.6, 0.4, 0.3, 0.26, 0.24, 0.2, 0.1];
    const path = sweepPhase(Math.PI, [...down, ...down.slice().reverse()]);
    const anti = path.map((p) => Math.abs(p) > 3);
    expect(anti.slice(0, 6).every(Boolean)).toBe(true);
    // Just below a quarter (0.24) anti-phase leaves only slowly (critical slowing down); by 0.2 it has gone, for good
    expect(anti.slice(7).some(Boolean)).toBe(false);
  });
});

describe('two coupled oscillators beneath the law', () => {
  const P = OSC_DEFAULTS;

  it('swing less as the tempo rises, which lowers b/a through a quarter where averaging says', () => {
    expect(freeAmplitude(P, 1)).toBeGreaterThan(freeAmplitude(P, 1.5));
    const wc = predictedSwitch(P)!;
    expect(wc).toBeCloseTo(Math.sqrt(4 / 3), 10);
    expect(averagedLaw(P, wc).ratio).toBeCloseTo(0.25, 10);
    expect(averagedLaw(P, 0.8).ratio).toBeGreaterThan(0.25);
    expect(averagedLaw(P, 1.5).ratio).toBeLessThan(0.25);
    // A free oscillator settles to the averaged amplitude
    const s = settle({ ...P, beta: 0, alpha: 0 }, 0.5, 200);
    expect(s.amplitude).toBeCloseTo(freeAmplitude(P, 1), 1);
  });

  it('hold anti-phase at slow tempos, lose it just above the predicted tempo, and keep in-phase throughout', () => {
    const wc = predictedSwitch(P)!;
    for (const w of [0.6, 0.9, 1.1]) expect(Math.abs(settle({ ...P, w1: w, w2: w }, Math.PI - 0.1, 400).phi)).toBeGreaterThan(3);
    for (const w of [1.25, 1.5, 2]) expect(Math.abs(settle({ ...P, w1: w, w2: w }, Math.PI - 0.1, 400).phi)).toBeLessThan(0.05);
    for (const w of [0.6, 1, 1.5, 2]) expect(Math.abs(settle({ ...P, w1: w, w2: w }, 0.5, 300).phi)).toBeLessThan(0.05);
    // The simulated switch lies within a few percent of the averaged prediction (about 1.155)
    let lo = 1, hi = 1.4;
    for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (Math.abs(settle({ ...P, w1: m, w2: m }, Math.PI - 0.1, 600).phi) > 3) lo = m; else hi = m; }
    expect(Math.abs((lo + hi) / 2 / wc - 1)).toBeLessThan(0.02);
  }, 30000);

  it('with Haken, Kelso and Bunz’s own values (Rayleigh only, beta 0.2) anti-phase blows up at slow tempos', () => {
    const H = { ...P, gamma: 0, beta: 0.2 };
    // Their averaging puts the switch at the same tempo as this site's values
    expect(predictedSwitch(H)!).toBeCloseTo(predictedSwitch(P)!, 9);
    const blowsUp = (w: number) => {
      const q = { ...H, w1: w, w2: w };
      let s = startState(q, Math.PI - 0.1);
      for (let t = 0; t < 200; t += 0.01) { s = oscStep(q, s, 0.01); if (!(Math.abs(s[0]) < 1e6)) return true; }
      return false;
    };
    for (const w of [0.8, 1, 1.1]) expect(blowsUp(w), `w ${w}`).toBe(true);
    expect(blowsUp(1.17)).toBe(false);
  });

  it('switch during a ramp in tempo, and stay in-phase when the tempo falls again', () => {
    const up = ramp(P, { w0: 0.8, w1: 1.6, up: 150, hold: 30, down: true, detune: 0 });
    expect(up.switchAt).not.toBeNull();
    // Later than the fixed-tempo switch, since near it anti-phase is lost slowly
    expect(up.switchAt!.w).toBeGreaterThan(1.15);
    expect(up.switchAt!.w).toBeLessThan(1.55);
    const last = up.phase[up.phase.length - 1];
    expect(Math.abs(last)).toBeLessThan(10);
    expect(Math.min(...up.phase)).toBeGreaterThanOrEqual(-90);
    expect(Math.max(...up.phase)).toBeLessThanOrEqual(270);
    const slow = ramp(P, { w0: 0.8, w1: 1.05, up: 150, hold: 30, down: false, detune: 0 });
    expect(slow.switchAt).toBeNull();
  });

  it('keep a shifted phase when slightly detuned and drift when detuned more, which the phase law as written leaves out', () => {
    const near = settle({ ...P, w1: 1, w2: 1.05 }, 0.2, 400, 0.01, 150);
    expect(near.spread).toBeLessThan(0.02);
    expect(Math.abs(near.phi)).toBeGreaterThan(0.1);
    const far = settle({ ...P, w1: 1, w2: 1.3 }, 0.2, 400, 0.01, 150);
    expect(far.spread).toBeGreaterThan(0.3);
  }, 20000);
});
