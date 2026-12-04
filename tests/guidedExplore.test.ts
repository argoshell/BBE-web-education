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
