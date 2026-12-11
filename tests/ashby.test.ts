import { describe, expect, it } from 'vitest';
import {
  BICYCLE, BICYCLE_FALL, bicycleFallTime, bicycleFlow, bicyclePlaneFlow, conflicts, gustyBicycleFlow, legAngles, legPoints, lineOfBehaviour, lineWithinLimits, PENDULUM, pendulumFlow, pendulumPeriod,
  TABLE_2_13_1, TABLE_2_15_1, TABLE_3_5_1,
} from '../src/sim/analysis/ashby';

describe("Ashby chapter 2: lines of behaviour and fields", () => {
  it('the 40 cm pendulum swings with the textbook period and conserves energy', () => {
    expect(pendulumPeriod()).toBeCloseTo(1.2687, 3);
    const line = lineOfBehaviour(pendulumFlow(), [0.05, 0], 0.001, 3000);
    // Zero crossings of the velocity, going positive, are one period apart
    const ups: number[] = [];
    for (let k = 1; k < line.length; k++) if (line[k - 1][1] < 0 && line[k][1] >= 0) ups.push(k * 0.001);
    expect(ups[1] - ups[0]).toBeCloseTo(pendulumPeriod(), 2);
    const E = (s: number[]) => 0.5 * s[1] * s[1] - (PENDULUM.g / PENDULUM.length) * Math.cos(s[0]);
    const wide = lineOfBehaviour(pendulumFlow(), [1.2, 0], 0.01, 1000);
    for (const s of wide) expect(E(s)).toBeCloseTo(E(wide[0]), 6);
  });

  it('the representative point travels clockwise in the field (Figure 2/15/1)', () => {
    // From the right of the centre with no velocity the point moves down (negative velocity), then left
    const line = lineOfBehaviour(pendulumFlow(), [0.5, 0], 0.01, 20);
    expect(line[5][1]).toBeLessThan(0);
    expect(line[20][0]).toBeLessThan(0.5);
    // Signed area swept about the origin is negative for clockwise travel
    let area = 0;
    for (let k = 1; k < line.length; k++) area += line[k - 1][0] * line[k][1] - line[k][0] * line[k - 1][1];
    expect(area).toBeLessThan(0);
  });

  it("Table 2/15/1's system is not state-determined: one state, two successors", () => {
    const lines = TABLE_2_15_1.map((l) => l.x.map((x, k) => [x, l.y[k]]));
    const c = conflicts(lines, [0, 1], [1e-9, 1e-9], [1e-9, 1e-9]);
    expect(c).toHaveLength(1);
    expect(c[0].state).toEqual([0, 2.0]);
    expect(c[0].next).toEqual([[0.2, 2.1], [0.1, 1.8]]);
  });

  it('the pendulum is state-determined in angle and velocity, but not in angle alone', () => {
    const lines = [[0.3, 0], [0.6, 0], [0, 1.5], [-0.4, 2]].map((s0) => lineOfBehaviour(pendulumFlow(), s0, 0.05, 60));
    // Both variables: states that agree closely are followed by states that agree closely
    expect(conflicts(lines, [0, 1], [0.004, 0.02], [0.05, 0.4])).toHaveLength(0);
    // The angle alone: the same angle is followed by larger and by smaller angles
    expect(conflicts(lines, [0], [0.004], [0.05]).length).toBeGreaterThan(10);
  });

  it('Table 2/13/1 is transcribed as printed', () => {
    expect(TABLE_2_13_1.x.map((x, k) => [x, TABLE_2_13_1.y[k]])).toEqual([[5, 10], [6, 9], [7, 7], [5, 4]]);
  });
});

describe('Ashby chapter 3: the organism as machine', () => {
  it("Table 3/5/1: the left leg repeats the right leg's values 0.4 s later and the cycle closes", () => {
    const T = TABLE_3_5_1;
    for (let k = 0; k < 8; k++) { expect(T.x[(k + 4) % 8]).toBe(T.w[k]); expect(T.z[(k + 4) % 8]).toBe(T.y[k]); }
    for (const a of [T.w, T.x, T.y, T.z]) expect(a[8]).toBe(a[0]);
    expect(legAngles(0.85)).toEqual(legAngles(0.05));
    expect(legAngles(0.05).w).toBeCloseTo(27.5, 9);
  });

  it('a straight leg hangs below the hip and a bent knee lifts the foot behind', () => {
    const straight = legPoints(0, 180);
    expect(straight.ankle[0]).toBeCloseTo(0, 9); expect(straight.ankle[1]).toBeCloseTo(-0.9, 9);
    const bent = legPoints(0, 90);
    expect(bent.ankle[0]).toBeLessThan(-0.4); expect(bent.ankle[1]).toBeCloseTo(-0.45, 9);
    expect(legPoints(45, 180).ankle[0]).toBeGreaterThan(0.6);
  });

  it('drawn from the table, the legs stride: one foot ahead of the hip while the other is behind and lifted', () => {
    const a = legAngles(0), r = legPoints(a.w, a.y).ankle, l = legPoints(a.x, a.z).ankle;
    expect(r[0]).toBeGreaterThan(0.5); expect(l[0]).toBeLessThan(-0.6);
    expect(l[1]).toBeGreaterThan(r[1] + 0.3);
    // Half a cycle later the legs have exchanged places
    const h = legAngles(0.4), r2 = legPoints(h.w, h.y).ankle, l2 = legPoints(h.x, h.z).ankle;
    expect(r2[0]).toBeCloseTo(l[0], 9); expect(l2[1]).toBeCloseTo(r[1], 9);
  });

  it('the table reads as a run: the grounded foot passes under the hip at about 3 m/s and both feet leave the ground', () => {
    // Right leg straight at 0.1 s and 0.2 s: its foot moves back 0.32 leg-halves... in metres for a 0.9 m leg
    const at = (t: number) => { const a = legAngles(t); return legPoints(a.w, a.y).ankle; };
    const speed = (at(0.1)[0] - at(0.3)[0]) / 0.2;
    expect(speed).toBeGreaterThan(2.5); expect(speed).toBeLessThan(3.5);
    // If a foot were always on the ground the hip would have to rise and fall by the range of the lower foot's depth
    let lo = Infinity, hi = -Infinity;
    for (let t = 0; t < 0.8; t += 0.01) {
      const a = legAngles(t), low = Math.min(legPoints(a.w, a.y).ankle[1], legPoints(a.x, a.z).ankle[1]);
      lo = Math.min(lo, low); hi = Math.max(hi, low);
    }
    expect(hi - lo).toBeGreaterThan(0.2);
  });

  it('the bicycle balances with the loop closed and falls when either action is cut', () => {
    const push = [0, 0.5, 0];
    expect(bicycleFallTime(BICYCLE, push)).toBeNull();
    const end = lineOfBehaviour(bicycleFlow(), push, 0.05, 200).at(-1)!;
    expect(Math.hypot(end[0], end[1], end[2])).toBeLessThan(1e-3);
    const noSense = bicycleFallTime({ ...BICYCLE, senses: 0 }, push)!, noMuscle = bicycleFallTime({ ...BICYCLE, muscles: 0 }, push)!;
    expect(noSense).toBeGreaterThan(0.3); expect(noSense).toBeLessThan(2);
    expect(noMuscle).toBeGreaterThan(0.3); expect(noMuscle).toBeLessThan(2);
    // A hard enough push takes even the trained rider outside the limits
    expect(bicycleFallTime(BICYCLE, [0, 4, 0])).not.toBeNull();
    expect(BICYCLE_FALL).toBeCloseTo(0.6109, 3);
  });

  it('a rider who steers too weakly falls: the numbers of the loop decide (S. 4/14 looks ahead)', () => {
    // Steering must exceed g * wheelbase / speed^2 to hold the lean
    const need = (BICYCLE.g * BICYCLE.wheelbase) / BICYCLE.speed ** 2;
    expect(need).toBeCloseTo(0.613, 3);
    expect(bicycleFallTime({ ...BICYCLE, gain: 0.5 }, [0.05, 0, 0])).not.toBeNull();
    expect(bicycleFallTime({ ...BICYCLE, gain: 0.8 }, [0.05, 0, 0])).toBeNull();
  });

  it('in a gusty wind the rider with the loop closed barely sways; with either action cut the bicycle is down in seconds', () => {
    const run = (p: typeof BICYCLE) => lineWithinLimits(gustyBicycleFlow(p), [0, 0, 0, 0], 0, BICYCLE_FALL, 0.01, 60);
    const closed = run(BICYCLE);
    expect(closed.left).toBe(false);
    expect(Math.max(...closed.line.map((s) => Math.abs(s[0]))) * 180 / Math.PI).toBeLessThan(1);
    for (const cut of [{ senses: 0 }, { muscles: 0 }]) {
      const open = run({ ...BICYCLE, ...cut });
      expect(open.left).toBe(true);
      expect(open.line.length * 0.01).toBeLessThan(6);
    }
    // Hands crossed (steering away from the fall) is worse than no steering at all
    const crossed = run({ ...BICYCLE, gain: -2, rateGain: -0.6 }), none = run({ ...BICYCLE, senses: 0 });
    expect(crossed.left).toBe(true);
    expect(crossed.line.length).toBeLessThan(none.line.length);
  });

  it("the bicycle's field in the plane: lines from gentle pushes stay within the limits, hard pushes and an absent rider leave", () => {
    const flow = bicyclePlaneFlow(), limit = BICYCLE_FALL;
    for (const s0 of [[0.3, 0], [-0.5, 1], [0, 3], [0.2, -4]]) expect(lineWithinLimits(flow, s0, 0, limit, 0.01, 10).left).toBe(false);
    expect(lineWithinLimits(flow, [0, 9], 0, limit, 0.01, 10).left).toBe(true);
    expect(lineWithinLimits(flow, [0.5, 6], 0, limit, 0.01, 10).left).toBe(true);
    // Lines that stay end at the upright state
    const end = lineWithinLimits(flow, [0.3, 0], 0, limit, 0.01, 10).line.at(-1)!;
    expect(Math.hypot(end[0], end[1])).toBeLessThan(1e-6);
    // No rider: every state but exact balance leaves
    const alone = bicyclePlaneFlow({ ...BICYCLE, senses: 0 });
    for (const s0 of [[0.01, 0], [-0.3, 1], [0, -0.05], [0.2, -0.2]]) expect(lineWithinLimits(alone, s0, 0, limit, 0.01, 10).left).toBe(true);
    // The quick-handed bicycle of three variables comes to the same thing as the plane's
    const quick = lineOfBehaviour(bicycleFlow({ ...BICYCLE, lag: 0.002 }), [0.3, 0, 0.6], 0.01, 100, 20), flat = lineOfBehaviour(flow, [0.3, 0], 0.01, 100);
    for (const k of [20, 50, 100]) expect(quick[k][0]).toBeCloseTo(flat[k][0], 2);
  });
});

