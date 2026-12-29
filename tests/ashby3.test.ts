import { describe, expect, it } from 'vitest';
import { lineOfBehaviour, type Flow } from '../src/sim/analysis/ashby';
import { FIRE, SKIN_LIMITS, catRestingDistance } from '../src/sim/analysis/ashby2';
import {
  CRITICAL, FieldSeeker, Homeostat, LearningKitten, POSITIONS, REGION_A, REGION_B, SEEKER, SELF, TABLE_6_3_1, TRAVEL, Trials, charPoly, field2Stable, fourUnits,
  fractionStable, hurwitzStable, parameterEquilibrium, parameterFlow, partARests, partBRests, smallSwingFlow, twoUnitLoop, twoUnitsByHand, uniselectorValues,
  vetoEquilibria, vetoFlow, vetoSpeeds,
} from '../src/sim/analysis/ashby3';
import { RandomState } from '../src/sim/core/random';

const end = (flow: Flow, s0: number[], T: number, dt = 0.01) => lineOfBehaviour(flow, s0, dt, Math.round(T / dt)).at(-1)!;

describe('Ashby chapter 6: parameters', () => {
  it('Table 6/3/1 is the pendulum for small swings, at each length (S. 6/3)', () => {
    for (const L of TABLE_6_3_1.lines) {
      const line = lineOfBehaviour(smallSwingFlow(L.length), [L.x[0]!, L.y[0]], TABLE_6_3_1.dt, 6, 20);
      line.forEach((s, k) => {
        if (L.x[k] !== null) expect(Math.abs(s[0] - L.x[k]!)).toBeLessThan(0.75);
        expect(Math.abs(s[1] - L.y[k])).toBeLessThan(2);
      });
    }
  });

  it('one length gives one field; another length gives another (S. 6/3)', () => {
    const [l1, l2, l3, l4] = TABLE_6_3_1.lines;
    // Within a length, the second line starts at a state on the first and agrees with it from there on
    for (const [a, b, at] of [[l1, l2, 2], [l3, l4, 3]] as const) {
      expect([a.x[at], a.y[at]]).toEqual([b.x[0], b.y[0]]);
      for (let k = 0; at + k < 7; k++) { expect(a.x[at + k]).toBe(b.x[k]); expect(a.y[at + k]).toBe(b.y[k]); }
    }
    // From the same state the two lengths give different lines
    expect([l1.x[0], l1.y[0]]).toEqual([l3.x[0], l3.y[0]]);
    expect(l1.y[6]).not.toBe(l3.y[6]);
    const at40 = end(smallSwingFlow(40), [0, 147], 0.3), at60 = end(smallSwingFlow(60), [0, 147], 0.3);
    expect(at60[0] - at40[0]).toBeGreaterThan(4);
  });

  it('a parameter moves, removes and destabilises the state of equilibrium (S. 6/7, 21/8)', () => {
    expect(parameterEquilibrium(0)).toEqual([0, 1]);
    expect(parameterEquilibrium(2)).toEqual([-2, -1]);
    expect(parameterEquilibrium(1)).toBeNull();
    for (const a of [0, 0.5, 2, -1]) {
      const eq = parameterEquilibrium(a)!, out = new Float64Array(2);
      parameterFlow(a)(eq, out);
      expect(Math.hypot(out[0], out[1])).toBeLessThan(1e-12);
    }
    // a = 0 and a = 0.5: every line runs in to the equilibrium. a = 2: lines run away from it
    for (const a of [0, 0.5]) { const eq = parameterEquilibrium(a)!, s = end(parameterFlow(a), [3, -2], 60); expect(Math.hypot(s[0] - eq[0], s[1] - eq[1])).toBeLessThan(1e-6); }
    const away = end(parameterFlow(2), [-2 + 0.01, -1 + 0.01], 20);
    expect(Math.hypot(away[0] + 2, away[1] + 1)).toBeGreaterThan(50);
    // a = 1: no state is one of rest (the two rates always sum to 1)
    const out = new Float64Array(2);
    for (const s of [[0, 0], [3, -2], [-5, 7]]) { parameterFlow(1)(s, out); expect(out[0] + out[1]).toBeCloseTo(1, 12); }
    // Stability changes exactly where the equilibrium disappears
    expect(hurwitzStable([[-1, 0.99], [1, -1]])).toBe(true);
    expect(hurwitzStable([[-1, 1.01], [1, -1]])).toBe(false);
  });

  it('the whole rests only where every part rests (S. 6/8, 6/9)', () => {
    const eq = vetoEquilibria();
    expect(eq).toHaveLength(3);
    for (const [x, y] of eq) { const [a, b] = vetoSpeeds(x, y); expect(a).toBeLessThan(1e-9); expect(b).toBeLessThan(1e-9); }
    // A state at which part A rests and part B does not is not a state of equilibrium of the whole: B moves, and then A does
    const x = 1, y = partARests(1);
    expect(vetoSpeeds(x, y)[0]).toBe(0);
    expect(vetoSpeeds(x, y)[1]).toBeGreaterThan(0.5);
    const soon = end(vetoFlow, [x, y], 0.3);
    expect(vetoSpeeds(soon[0], soon[1])[0]).toBeGreaterThan(0.1);
    // And the same the other way about
    expect(vetoSpeeds(0.5, partBRests(0.5))[1]).toBe(0);
    expect(vetoSpeeds(0.5, partBRests(0.5))[0]).toBeGreaterThan(0.5);
    // Every line ends at one of the two outer equilibria; the middle one is unstable
    for (const s0 of [[2.5, -1], [0.2, 0.1], [1, 2.5], [-0.3, -0.1], [-2, 2.4], [0.5, -2]]) {
      const s = end(vetoFlow, s0, 40);
      expect(Math.min(Math.hypot(s[0] - eq[2][0], s[1] - eq[2][1]), Math.hypot(s[0] - eq[0][0], s[1] - eq[0][1]))).toBeLessThan(1e-6);
    }
    expect(Math.hypot(...end(vetoFlow, [0.001, 0.001], 40))).toBeGreaterThan(2);
  });
});

describe('Ashby chapter 7: the ultrastable system', () => {
  it('the step-mechanisms change on meeting the critical states, again while among them, and not otherwise (S. 7/7)', () => {
    const tr = new Trials(10), fired: number[] = [];
    // Within limits for 5 s, outside for 25 s, within for 10 s, outside for 3 s
    for (let k = 1; k <= 4300; k++) {
      const t = k / 100, outside = (t > 5 && t <= 30) || t > 40;
      if (tr.check(outside, t)) fired.push(Math.round(t * 100) / 100);
    }
    expect(fired).toEqual([5.01, 15.01, 25.01, 40.01]);
  });

  it('the kitten with the second feedback ends up behaving as the cat does (S. 7/9 to 7/11)', () => {
    const rest = catRestingDistance(FIRE);
    let changes = 0;
    for (let seed = 1; seed <= 40; seed++) {
      for (const x0 of [rest + 0.05, rest - 0.05]) {
        const k = new LearningKitten(seed, 'kitten-reversed', x0);
        expect(k.inside()).toBe(true);
        k.advance(200);
        // It was driven outside its limits, its way of behaving changed, and the changes stopped with the skin within limits
        expect(k.changes.length).toBeGreaterThan(0);
        expect(k.changes.at(-1)!.t).toBeLessThan(120);
        expect(k.inside()).toBe(true);
        expect(k.way).toBe('cat');
        expect(k.s[0]).toBeCloseTo(rest, 2);
        changes += k.changes.length;
      }
    }
    // Two other ways to pick from, one of them right: two tries on average, some more because a wrong one may recur
    expect(changes / 80).toBeGreaterThan(1.5);
    expect(changes / 80).toBeLessThan(4);
  });

  it('a way of behaving is kept for as long as nothing drives the skin outside its limits (S. 7/7, 7/24)', () => {
    // The cat's way survives the fallen coal and a fire that grows and dies down
    const cat = new LearningKitten(3, 'cat', catRestingDistance(FIRE));
    cat.advance(20); cat.coal(); cat.advance(40); cat.fire = 70; cat.advance(60); cat.fire = 12; cat.advance(60);
    expect(cat.changes).toHaveLength(0);
    expect(cat.inside()).toBe(true);
    // Taking no notice is kept too, while the fire stays as it is; a bigger fire then removes it
    const still = new LearningKitten(3, 'kitten-still', catRestingDistance(FIRE));
    still.advance(100);
    expect(still.changes).toHaveLength(0);
    still.fire = 60; still.advance(200);
    expect(still.changes.length).toBeGreaterThan(0);
    expect(still.way).toBe('cat');
    const skin = still.skin();
    expect(skin).toBeGreaterThan(SKIN_LIMITS[0]); expect(skin).toBeLessThan(SKIN_LIMITS[1]);
  });

  it('fields are thrown away until one holds the point within the critical states (S. 7/23)', () => {
    const counts: number[] = [];
    for (let seed = 1; seed <= 200; seed++) {
      const f = new FieldSeeker({ ...SEEKER, seed });
      // It starts unadapted: the first field does not hold the point
      expect(f.holds()).toBe(false);
      f.advance(500);
      expect(f.count).toBeGreaterThan(1);
      expect(f.inside()).toBe(true);
      expect(f.holds()).toBe(true);
      expect(f.t - f.changes.at(-1)!.t).toBeGreaterThan(100);
      // The terminal field is a stable one: displaced within the region, the point comes back (S. 7/24)
      const c = f.field.c, [x0, x1, y0, y1] = f.region, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, far = Math.hypot(mx - c[0], my - c[1]) || 1;
      counts.push(f.count);
      f.x[0] = c[0] + (0.3 * (mx - c[0])) / far; f.x[1] = c[1] + (0.3 * (my - c[1])) / far; f.advance(100);
      expect(f.count).toBe(counts.at(-1));
      expect(Math.hypot(f.x[0] - c[0], f.x[1] - c[1])).toBeLessThan(0.05);
    }
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    expect(mean).toBeGreaterThan(4);
    expect(mean).toBeLessThan(10);
  }, 15000);

  it('a field with a stable equilibrium in the region can still be lost (Figure 7/23/1, field III)', () => {
    let lost = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const f = new FieldSeeker({ ...SEEKER, seed });
      let held = f.holds(), before = f.count;
      for (let k = 0; k < 30000; k++) { f.step(0.01); if (f.count !== before) { if (held) lost++; before = f.count; held = f.holds(); } }
    }
    expect(lost).toBeGreaterThan(5);
  }, 15000);

  it('about three in four of its fields are stable ones (S. 20/10, Table 20/10/2)', () => {
    const rng = new RandomState(9);
    let stable = 0;
    for (let k = 0; k < 40000; k++) if (field2Stable({ a: [rng.uniformRandom(-1, 0), rng.uniformRandom(-1, 1), rng.uniformRandom(-1, 1), rng.uniformRandom(-1, 0)], c: [0, 0] })) stable++;
    expect(stable / 40000).toBeCloseTo(0.75, 2);
  });

  it('moving the critical states moves the goal (S. 9/16, Figure 9/16/1)', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const f = new FieldSeeker({ ...SEEKER, region: REGION_A, start: [2.5, 5], seed });
      f.advance(600);
      expect(f.x[0]).toBeGreaterThan(0); expect(f.x[0]).toBeLessThan(5);
      const fields = f.count;
      f.region = [...REGION_B];
      f.advance(600);
      expect(f.count).toBeGreaterThan(fields);
      expect(f.x[0]).toBeGreaterThan(15); expect(f.x[0]).toBeLessThan(20);
      expect(f.t - f.changes.at(-1)!.t).toBeGreaterThan(100);
    }
  }, 15000);
});

describe('stability of linear systems (S. 20/9, 20/10, 21/12)', () => {
  it('characteristic polynomial and Hurwitz test', () => {
    expect(charPoly([[1, 2], [3, 4]])).toEqual([-5, -2]);
    // Ashby's typical 3 x 3 matrix, unstable (S. 20/10)
    expect(hurwitzStable([[-1, -3, -8], [-5, 4, -2], [-4, -4, -9]])).toBe(false);
    // 2 x 2: stable exactly when the trace is negative and the determinant positive
    const rng = new RandomState(4);
    for (let k = 0; k < 2000; k++) {
      const a = rng.uniformRandom(-1, 1), b = rng.uniformRandom(-1, 1), c = rng.uniformRandom(-1, 1), d = rng.uniformRandom(-1, 1);
      expect(hurwitzStable([[a, b], [c, d]])).toBe(a + d < 0 && a * d - b * c > 0);
    }
  });

  it('agrees with simulation for three and four variables', () => {
    const rng = new RandomState(11);
    let stable = 0, tested = 0;
    for (const n of [3, 4]) for (let k = 0; k < 150; k++) {
      const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? rng.uniformRandom(-1, 0.3) : rng.uniformRandom(-1, 1))));
      const flow: Flow = (s, out) => { for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < n; j++) v += A[i][j] * s[j]; out[i] = v; } };
      const s0 = Array.from({ length: n }, () => rng.uniformRandom(-1, 1));
      const s = lineOfBehaviour(flow, s0, 0.05, 6000, 1).at(-1)!, size = Math.hypot(...s);
      // Leave out the few that are too near the boundary to have decided in the time
      if (size > 1e-3 && size < 1e3) continue;
      tested++;
      const st = hurwitzStable(A);
      expect(st).toBe(size < 1);
      if (st) stable++;
    }
    expect(tested).toBeGreaterThan(250);
    expect(stable).toBeGreaterThan(60);
  }, 15000);

  it("Ashby's examples of joining (S. 21/12)", () => {
    // Example 1: the same two systems, stable joined one way and unstable joined another
    expect(hurwitzStable([[1, 2], [-2, -3]])).toBe(true);
    expect(hurwitzStable([[1, 1], [-2, -3]])).toBe(false);
    // Example 2: three stable systems that make an unstable whole
    expect(hurwitzStable([[-1, -2, -2], [-2, -1, 1], [1, 1, -1]])).toBe(false);
    // Example 3: two unstable systems that make a stable whole
    expect(hurwitzStable([[3, -3], [3, -9]])).toBe(false);
    expect(hurwitzStable([[3]])).toBe(false);
    expect(hurwitzStable([[3, -3, -3], [3, -9, -8], [21, 3, 3]])).toBe(true);
  });

  it('random systems are less often stable the more variables they have (S. 20/10)', () => {
    const free = [1, 2, 3, 4].map((n) => fractionStable(n, 20000, 5));
    // One half and one quarter can be proved; Ashby's samples for 2, 3 and 4 gave 24, 12 and 1 per cent
    expect(free[0]).toBeCloseTo(0.5, 1);
    expect(free[1]).toBeCloseTo(0.25, 2);
    expect(free[2]).toBeGreaterThan(0.08); expect(free[2]).toBeLessThan(0.13);
    expect(free[3]).toBeGreaterThan(0.025); expect(free[3]).toBeLessThan(0.055);
    // With every variable stable by itself the fraction is higher, and still falls (Table 20/10/2)
    const self = [2, 3, 4].map((n) => fractionStable(n, 20000, 6, SELF));
    for (let k = 0; k < 3; k++) expect(self[k]).toBeGreaterThan(free[k + 1] * 2);
    expect(self[0]).toBeGreaterThan(self[1]); expect(self[1]).toBeGreaterThan(self[2]);
  }, 15000);
});

describe('Ashby chapter 8: the Homeostat', () => {
  it('uniselectors: 25 positions of values lying evenly between -1 and +1 (S. 8/2, 22/6)', () => {
    expect(POSITIONS ** 4).toBe(390625);
    let sum = 0, n = 0, low = 0;
    for (let seed = 1; seed <= 20; seed++) for (let unit = 0; unit < 4; unit++) {
      const v = uniselectorValues(seed, unit, 4);
      expect(v).toHaveLength(POSITIONS);
      for (const row of v) for (const a of row) { expect(Math.abs(a)).toBeLessThanOrEqual(1); sum += a; n++; if (a < -0.5) low++; }
    }
    expect(Math.abs(sum / n)).toBeLessThan(0.03);
    expect(low / n).toBeCloseTo(0.25, 1);
    // Each unit has its own values
    expect(uniselectorValues(1, 0, 4)).not.toEqual(uniselectorValues(1, 1, 4));
  });

  it('set by hand it is an ordinary system: the needles return to the centre or run away to the ends (S. 8/2)', () => {
    for (const [a12, a21] of [[0.8, -0.8], [-0.6, 0.9], [0.3, 0.4], [0.9, 0.9], [-0.7, -0.8], [0.5, 0.5], [0, 1]]) {
      const m = new Homeostat(twoUnitsByHand(a12, a21));
      m.x[0] = 0.4; m.x[1] = -0.2;
      m.advance(80);
      const stable = a12 * a21 < SELF * SELF;
      expect(m.stable()).toBe(stable);
      if (stable) expect(Math.max(Math.abs(m.x[0]), Math.abs(m.x[1]))).toBeLessThan(0.1);
      else expect(Math.max(Math.abs(m.x[0]), Math.abs(m.x[1]))).toBe(TRAVEL);
      // Nothing is under uniselector control, so nothing steps
      expect(m.marks).toHaveLength(0);
    }
  });

  it('a reversal made by hand is met by a reversal made by the uniselector (S. 8/4, Figure 8/4/1)', () => {
    const m = new Homeostat(twoUnitLoop(6));
    const push = () => { m.x[1] += 0.5; let peak = 0; for (let k = 0; k < 500; k++) { m.step(0.01); if (Math.abs(m.x[0]) > Math.abs(peak)) peak = m.x[0]; } m.advance(15); return peak; };
    m.advance(10);
    expect(m.stable()).toBe(true);
    expect(m.marks).toHaveLength(0);
    // D1: an upstroke of 2 makes 1 move down
    const before = m.a(0, 1);
    expect(before).toBeLessThan(-0.3);
    expect(push()).toBeLessThan(-0.1);
    expect(m.marks).toHaveLength(0);
    // R1: the hand commutator is reversed; runaway; unit 1's uniselector steps until the field is stable again
    m.hand[1][0] *= -1;
    expect(m.stable()).toBe(false);
    m.advance(60);
    expect(m.marks).toHaveLength(3);
    expect(m.marks.every((k) => k.unit === 0)).toBe(true);
    expect(m.stable()).toBe(true); expect(m.inside()).toBe(true);
    // D2: now an upstroke of 2 makes 1 move up: the uniselector's connection has been reversed in compensation
    expect(m.a(0, 1)).toBeGreaterThan(0.3);
    expect(push()).toBeGreaterThan(0.1);
    // R2: reversed back, and the first adaptation is not there waiting (S. 10/5): it has to be found again
    m.hand[1][0] *= -1;
    expect(m.stable()).toBe(false);
    m.advance(60);
    expect(m.marks.length).toBeGreaterThan(3);
    expect(m.stable()).toBe(true); expect(m.inside()).toBe(true);
    expect(m.a(0, 1)).toBeLessThan(0);
    expect(m.a(0, 1)).not.toBe(before);
    expect(push()).toBeLessThan(-0.05);
  });

  it('the uniselector moves only at a test, only for a needle beyond 45 degrees, and leaves the needles where they are (S. 8/2, 8/3)', () => {
    const m = new Homeostat({ ...fourUnits(3), noise: 0 });
    m.x.set([0.3, -0.2, 0.1, 0.25]);
    let marks = 0;
    expect(Array.from(m.pos)).toEqual([0, 0, 0, 0]);
    for (let k = 0; k < 20000; k++) {
      const x0 = Array.from(m.x), wasOutside = x0.map((v) => Math.abs(v) > CRITICAL * 0.98), pos0 = Array.from(m.pos);
      m.step(0.01);
      // A uniselector moves on by one position (of its 25) for each mark of its unit, and not otherwise
      const moved = [0, 0, 0, 0];
      for (const k2 of m.marks.slice(marks)) moved[k2.unit]++;
      for (let i = 0; i < 4; i++) { expect(moved[i]).toBeLessThanOrEqual(1); expect(m.pos[i]).toBe((pos0[i] + moved[i]) % 25); }
      if (m.marks.length > marks) {
        // At a multiple of the test interval
        expect(Math.abs(m.t / 3 - Math.round(m.t / 3))).toBeLessThan(1e-6);
        for (const k2 of m.marks.slice(marks)) expect(wasOutside[k2.unit]).toBe(true);
        // No needle jumped
        for (let i = 0; i < 4; i++) expect(Math.abs(m.x[i] - x0[i])).toBeLessThan(0.05);
        marks = m.marks.length;
      }
    }
    expect(marks).toBeGreaterThan(0);
  });

  it('four units find a stable field by themselves, sooner when each unit is stable by itself (S. 8/3, 20/10)', () => {
    const steps = (self: number) => {
      let total = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const m = new Homeostat(fourUnits(seed, self));
        m.advance(700);
        expect(m.stable()).toBe(true); expect(m.inside()).toBe(true);
        total += m.marks.length;
      }
      return total / 60;
    };
    const weak = steps(-0.2), usual = steps(SELF), strong = steps(-1);
    expect(weak).toBeGreaterThan(usual * 2);
    expect(usual).toBeGreaterThan(strong * 2);
  }, 30000);

  it('turning one unit\'s output round upsets a terminal field, and another is found (S. 8/5, 9/14)', () => {
    let upset = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const m = new Homeostat(fourUnits(seed));
      m.advance(400);
      const marks = m.marks.length;
      // A small push on a needle shows stability and changes nothing
      m.x[2] += 0.25; m.advance(40);
      expect(m.marks.length).toBe(marks);
      expect(m.inside()).toBe(true);
      // A change of parameter shows ultrastability
      m.polarity[0] = -1;
      if (!m.stable()) upset++;
      m.advance(600);
      expect(m.stable()).toBe(true); expect(m.inside()).toBe(true);
      if (m.marks.length > marks) expect(m.marks[marks].t).toBeGreaterThan(440);
    }
    expect(upset).toBeGreaterThan(10);
  }, 15000);

  it('a problem with no solution is never settled (S. 8/11)', () => {
    const m = new Homeostat(fourUnits(2));
    m.held[3] = TRAVEL;
    m.advance(300);
    const marks = m.marks.filter((k) => k.unit === 3).length;
    expect(marks).toBeGreaterThan(90);
  });
});
