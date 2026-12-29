// Claims of the "Size and affordances" explorable, checked on the ported visually guided agent.
import { describe, expect, it } from 'vitest';
import { runGuidedTrial } from '../src/sim/agents/visual/guided';
import { approachCurve, boundary, correctFraction, CURVE_POSITIONS, guidedAgents, guidedTrial, guidedView, GuidedRun } from '../src/sim/agents/visual/guidedExplore';

const A = guidedAgents();
const SIZES = Array.from({ length: 41 }, (_, k) => 20 + k * 0.5);

describe('Size and affordances', () => {
  it('the steppable trial matches the ported trial exactly when nothing is changed', () => {
    for (const [task, pos, size] of [['size', 12, 24], ['aperture', -8, 33]] as const) {
      const r = new GuidedRun(A.both, task, pos, size);
      while (!r.done) r.step(0.1);
      expect(Math.abs(r.offset)).toBe(runGuidedTrial(A.both, { task, pos, size }, 0.1));
    }
  });

  it('a gap of 28 and one of 32 differ on at most four of the fifteen rays, and not at all from the top of the fall', () => {
    for (const h of [200, 150, 100, 60]) {
      const a = guidedView('aperture', 8, h, 28).inputs, b = guidedView('aperture', 8, h, 32).inputs;
      const n = a.filter((v, i) => Math.abs(v - b[i]) > 1e-9).length;
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(4);
    }
    const a = guidedView('aperture', 8, 220, 28).inputs, b = guidedView('aperture', 8, 220, 32).inputs;
    expect(a).toEqual(b);
  });

  it('what the agent sees: fifteen rays 15° either side of vertical; one that touches the circle ends on it, the others are 220 long', () => {
    for (const [x, y, size] of [[0, 120, 30], [10, 80, 24], [-14, 160, 38]]) {
      const v = guidedView('size', x, y, size);
      expect(v.ends.length).toBe(15);
      let hits = 0;
      v.ends.forEach(([ex, ey], i) => {
        // Rays leave the body's edge (radius 15) along their own direction, so an end point lies in that direction from the agent
        expect(Math.atan2(ex, ey)).toBeCloseTo(-Math.PI / 12 + (i * Math.PI) / 6 / 14, 9);
        if (v.inputs[i] > 0) {
          hits++;
          expect(Math.hypot(ex - x, ey - y)).toBeCloseTo(size / 2, 6);
          // The input is (220 - length) / 220, with the length measured from the body's edge
          expect(v.inputs[i]).toBeCloseTo((220 - (Math.hypot(ex, ey) - 15)) / 220, 9);
        } else expect(Math.hypot(ex, ey)).toBeCloseTo(15 + 220, 9);
      });
      expect(hits).toBeGreaterThan(0);
      expect(hits).toBeLessThan(15);
    }
  });

  it('the boundary is where the curve crosses one half, by linear interpolation between the two sizes around it', () => {
    // Worked by hand: between 10 (all approach) and 20 (none) the half is at 15; between 20 and 30, at 25
    expect(boundary([10, 20, 30], [1, 0, 0])).toBe(15);
    expect(boundary([10, 20, 30], [1, 1, 0])).toBe(25);
    expect(boundary([10, 20, 30], [0, 0.2, 1])).toBeCloseTo(20 + (10 * 0.3) / 0.8, 12);
    expect(boundary([10, 20, 30, 40], [1, 0.8, 0.6, 0.2])).toBeCloseTo(30 + (10 * 0.1) / 0.4, 12);
    // The first crossing counts, and a curve that never crosses has none
    expect(boundary([10, 20, 30, 40], [1, 0, 1, 0])).toBe(15);
    expect(boundary([10, 20, 30], [1, 1, 1])).toBeNaN();
    expect(boundary([10, 20, 30], [0.2, 0.3, 0.4])).toBeNaN();
    // A stretch that sits exactly on one half is not a crossing: the boundary is where the curve leaves it
    expect(boundary([10, 20, 30], [0.5, 0.5, 0])).toBe(20);
  });

  it('each specialist switches within about one unit of its width (30), erring towards avoiding', () => {
    const c = approachCurve(A.size, 'size', [28, 29, 30]), g = approachCurve(A.aperture, 'aperture', [27, 29.5, 30, 30.5]);
    expect(c).toEqual([1, 0.4, 0]);
    expect(g).toEqual([0.2, 0, 0.4, 1]);
    expect(boundary(SIZES, approachCurve(A.size, 'size', SIZES))).toBeCloseTo(28.9, 1);
    expect(boundary(SIZES, approachCurve(A.aperture, 'aperture', SIZES))).toBeCloseTo(30.1, 1);
  });

  it('one circuit, opposite answers: the both-tasks agent gets 99% of circles and 91% of gaps right; each specialist is at chance on the other task', () => {
    expect(correctFraction(A.both, 'size')).toBeCloseTo(0.99, 2);
    expect(correctFraction(A.both, 'aperture')).toBeCloseTo(0.91, 2);
    expect(correctFraction(A.size, 'size')).toBeCloseTo(0.97, 2);
    expect(correctFraction(A.aperture, 'aperture')).toBeCloseTo(0.99, 2);
    expect(correctFraction(A.size, 'aperture')).toBe(0.5);
    expect(correctFraction(A.aperture, 'size')).toBe(0.5);
  });

  it('held still for a quarter of the fall, the size specialist falls to 36% right; the gap specialist holds, then drops to 69% at half', () => {
    expect(correctFraction(A.size, 'size', { hold: 0.25 })).toBeCloseTo(0.36, 2);
    expect(correctFraction(A.aperture, 'aperture', { hold: 0.25 })).toBe(1);
    expect(correctFraction(A.aperture, 'aperture', { hold: 0.5 })).toBeCloseTo(0.69, 2);
  });

  it('grow the body from 30 to 40 and the line moves from about 30 to 31; a body of 38 goes for a gap of 34 every time', () => {
    expect(boundary(SIZES, approachCurve(A.aperture, 'aperture', SIZES, { bodySize: 40 }))).toBeCloseTo(31.1, 1);
    expect(CURVE_POSITIONS.every((p) => guidedTrial(A.aperture, 'aperture', p, 34, { bodySize: 38 }).d < 15)).toBe(true);
  });
});
