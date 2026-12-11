import { describe, expect, it } from 'vitest';
import { lineOfBehaviour } from '../src/sim/analysis/ashby';
import {
  BODY, BODY_LIMITS, bodyEffort, bodySettles, catRestingDistance, coalFalls, coalWarmth, CUBE, cubeEnergy, cubeK, cubeLine, cubeTippingPush, FIRE, FIRE_ROOM, fireFlow,
  GOVERNOR, governorAfter, governorFlow, governorStable, hearthFlow, immediateEffect, intervalStable, intervalStableBySimulation, joinedFlow, joinedStable,
  ROUNDABOUT, roundaboutFlow, SKIN_LIMITS, skinTemperature, surfaceFlow, surfaceHeight, THERMOSTAT, thermostatRange,
} from '../src/sim/analysis/ashby2';

const DEG = Math.PI / 180;

describe('Ashby chapter 4: stability is a property of a region of a field', () => {
  it('the ball on the corrugated surface: lines converge on troughs and diverge from ridges', () => {
    expect(surfaceHeight(0)).toBe(0); expect(surfaceHeight(1)).toBeCloseTo(1, 12);
    for (const [x0, end] of [[0.9, 0], [1.1, 2], [-0.9, 0], [2.95, 2], [0.02, 0]]) expect(lineOfBehaviour(surfaceFlow, [x0], 0.05, 600).at(-1)![0]).toBeCloseTo(end, 6);
    // A ridge is a state of equilibrium too: placed exactly there the ball stays
    expect(lineOfBehaviour(surfaceFlow, [1], 0.05, 200).at(-1)![0]).toBeCloseTo(1, 9);
  });

  it("Ashby's test for a region agrees with following the lines, for intervals of every kind", () => {
    const cases: [number, number, boolean][] = [
      [-0.5, 0.5, true],    // round a trough
      [0.5, 1.5, false],    // round a ridge: lines leave at both ends
      [0.3, 0.8, false],    // on a slope: lines leave downhill
      [-0.5, 2.5, true],    // two troughs and the ridge between: nothing leaves, though not everything ends in one place
      [1.4, 2.6, true],
      [0.6, 2.4, false],    // its lower end is on a slope that runs out of it
      [1, 1, true],         // the ridge-top alone
      [-1.2, 0.5, false],
    ];
    for (const [a, b, stable] of cases) {
      expect(intervalStable(surfaceFlow, a, b)).toBe(stable);
      if (a < b) expect(intervalStableBySimulation(surfaceFlow, a, b)).toBe(stable);
    }
  });

  it('the cube: a tilt short of 45 degrees returns to rest, a tilt beyond goes over', () => {
    expect(cubeLine(30 * DEG, 0).end).toBe('rest');
    expect(cubeLine(44 * DEG, 0).end).toBe('rest');
    expect(cubeLine(46 * DEG, 0).end).toBe('over');
    expect(cubeLine(-30 * DEG, 0).end).toBe('rest');
    expect(cubeLine(-50 * DEG, 0).end).toBe('over');
    // On the way back the angle never exceeds where it started, and the line ends at the origin
    const back = cubeLine(30 * DEG, 0);
    expect(Math.max(...back.line.map((s) => Math.abs(s[0])))).toBeCloseTo(30 * DEG, 9);
    expect(back.line.at(-1)).toEqual([0, 0]);
    // The cube at rest stays at rest
    expect(cubeLine(0, 0)).toEqual({ line: [[0, 0]], end: 'rest' });
  });

  it('the cube: a push at rest below the tipping push rocks it up and back; above, it goes over', () => {
    const tip = cubeTippingPush();
    expect(tip).toBeCloseTo(Math.sqrt(2 * cubeK() * (1 - Math.SQRT1_2)), 12);
    expect(tip).toBeGreaterThan(2.4); expect(tip).toBeLessThan(2.6);
    expect(cubeLine(0, tip * 0.98).end).toBe('rest');
    expect(cubeLine(0, tip * 1.02).end).toBe('over');
    expect(cubeLine(0, -tip * 0.98).end).toBe('rest');
    // Until the face lands the rocking keeps its energy
    const up = cubeLine(0, 2), E0 = cubeEnergy(0, 2);
    for (const s of up.line.slice(0, -2)) expect(cubeEnergy(s[0], s[1])).toBeCloseTo(E0, 4);
    // So every oval of constant energy below the balance points bounds a stable region (S. 4/8)
    expect(cubeEnergy(45 * DEG, 0)).toBeCloseTo(0.5 * tip * tip, 12);
    expect(CUBE.side).toBe(1);
  });

  it('the governor: pushed, the speed rises, then the weights, then the steam falls, and all return', () => {
    const line = lineOfBehaviour(governorFlow(), [1, 0, 0], 0.05, 800);
    const peak = (i: number, sign: number) => { let best = 0, at = 0; line.slice(0, 80).forEach((s, k) => { if (sign * s[i] > best) { best = sign * s[i]; at = k; } }); return at; };
    expect(peak(1, 1)).toBeGreaterThan(0);                // the weights move apart after the speed has risen
    expect(peak(2, -1)).toBeGreaterThan(peak(1, 1));      // then the steam is cut
    expect(Math.min(...line.map((s) => s[0]))).toBeLessThan(-0.05); // the speed falls past its usual value before settling
    expect(Math.max(...line.at(-1)!.map(Math.abs))).toBeLessThan(1e-4);
  });

  it('the governor: polarity and strength of the feedback decide stability', () => {
    expect(governorStable(GOVERNOR)).toBe(true);
    const sims: [number, [number, number, number]][] = [];
    for (const strength of [0.5, 3, 5, 12, 16]) for (const a of [1, -1]) for (const b of [1, -1]) for (const c of [1, -1]) sims.push([strength, [a, b, c]]);
    for (const [strength, links] of sims) {
      const p = { strength, links }, left = governorAfter(p);
      expect(governorStable(p), `${strength} ${links}`).toBe(left < 1e-2);
      if (!governorStable(p)) expect(left).toBeGreaterThan(10);
    }
    // At the designed strength, one or three links reversed runs away; none or two reversed is stable: an even chance
    const at3 = sims.filter(([s]) => s === 3);
    expect(at3.filter(([s, l]) => governorStable({ strength: s, links: l }))).toHaveLength(4);
    // Too strong a correction over-corrects and hunts with growing swings even when assembled as designed
    expect(governorStable({ strength: 9, links: [1, 1, 1] })).toBe(false);
    // A weak enough link put in backwards does not run away
    expect(governorStable({ strength: 0.5, links: [1, -1, 1] })).toBe(true);
  });

  it('the diagram of immediate effects found by experiment is the ring: speed -> weights -> steam -> speed', () => {
    const found: string[] = [];
    for (let from = 0; from < 3; from++) for (let to = 0; to < 3; to++) if (from !== to && immediateEffect(GOVERNOR, from, to).differs) found.push(`${from}>${to}`);
    expect(found).toEqual(['0>1', '1>2', '2>0']);
  });

  it('the thermostat holds the bath near its setting with a small steady swing, and follows a new setting', () => {
    const [lo, hi] = thermostatRange(THERMOSTAT, 20, 0, 60, 120);
    expect(lo).toBeGreaterThan(36); expect(hi).toBeLessThan(38);
    expect(hi - lo).toBeGreaterThan(0.2);
    const [lo2, hi2] = thermostatRange({ ...THERMOSTAT, setting: 45 }, 37, 17, 60, 120);
    expect(lo2).toBeGreaterThan(44); expect(hi2).toBeLessThan(46);
    // Displaced to 40 (S. 4/7) it comes back and stays within bounds
    const [lo3, hi3] = thermostatRange(THERMOSTAT, 40, 17, 0, 120);
    expect(lo3).toBeGreaterThan(36); expect(hi3).toBeLessThanOrEqual(40.5);
  });

  it('with a component reversed the same thermostat has no bounds short of its extremes', () => {
    const rev = { ...THERMOSTAT, reversed: true };
    const cold = thermostatRange(rev, 36.9, 17, 100, 120), hot = thermostatRange(rev, 37.1, 17, 100, 120);
    expect(cold[1]).toBeLessThan(20.5);                  // just below the setting: the heater stays off and the bath goes cold
    expect(hot[0]).toBeGreaterThan(59.5);                // just above: full heat for good
  });

  it('two systems, each stable alone, form a stable or an unstable whole according to how they are joined', () => {
    const end = (a: number, b: number) => Math.hypot(...lineOfBehaviour(joinedFlow(a, b), [1, 0.5], 0.05, 4000).at(-1)!);
    for (const [a, b] of [[0, 0], [0.5, 0.5], [2, 0.4], [3, -3], [-2, 2], [0, 5]]) { expect(joinedStable(a, b)).toBe(true); expect(end(a, b)).toBeLessThan(1e-3); }
    for (const [a, b] of [[2, 0.6], [1.5, 1.5], [-2, -2], [3, 0.5]]) { expect(joinedStable(a, b)).toBe(false); expect(end(a, b)).toBeGreaterThan(100); }
  });
});

describe('Ashby chapter 5: adaptation as stability', () => {
  it('with its mechanisms working the body holds its temperature in a narrow range while the air ranges widely', () => {
    const airs = [5, 10, 20, 28, 35, 45];
    const held = airs.map((air) => bodySettles({ ...BODY, air })), loose = airs.map((air) => bodySettles({ ...BODY, air, regulated: false }));
    for (const T of held) { expect(T).toBeGreaterThan(BODY_LIMITS[0]); expect(T).toBeLessThan(BODY_LIMITS[1]); }
    expect(Math.max(...held) - Math.min(...held)).toBeLessThan(2.5);
    // Without them it follows the air degree for degree
    expect(Math.max(...loose) - Math.min(...loose)).toBeCloseTo(40, 6);
    expect(bodySettles({ ...BODY, air: 28 })).toBeCloseTo(37, 6);
    expect(bodySettles({ ...BODY, air: 28, regulated: false })).toBeCloseTo(37, 6);
  });

  it('the constancy is bought with activity elsewhere, and the mechanisms have their own limits', () => {
    // At rest the effort makes up exactly what the basal heat does not: effort = (core - air) - basal
    for (const air of [10, 45]) {
      const p = { ...BODY, air }, T = bodySettles(p);
      expect(bodyEffort(T, p)).toBeCloseTo(T - air - BODY.basal, 6);
    }
    expect(bodyEffort(bodySettles({ ...BODY, air: 10 }), { ...BODY, air: 10 })).toBeGreaterThan(15);   // shivering
    expect(bodyEffort(bodySettles({ ...BODY, air: 45 }), { ...BODY, air: 45 })).toBeLessThan(-15);     // sweating
    expect(bodyEffort(37)).toBe(0);
    // In air cold enough, full shivering is not enough and the temperature leaves its limits
    expect(bodySettles({ ...BODY, air: -5 })).toBeLessThan(BODY_LIMITS[0]);
  });

  it('the cat settles where its skin is comfortable, and moves as the fire changes', () => {
    for (const fire of [10, 30, 80]) {
      const p = { ...FIRE, fire }, rest = catRestingDistance(p);
      for (const x0 of [0.6, 2, 4.5]) expect(lineOfBehaviour(fireFlow(p), [x0, 0, 0, 0], 0.1, 3000).at(-1)![0]).toBeCloseTo(rest, 4);
      expect(skinTemperature(rest, p)).toBeCloseTo(FIRE.comfort, 9);
      expect(rest).toBeGreaterThan(FIRE_ROOM[0]); expect(rest).toBeLessThan(FIRE_ROOM[1]);
    }
    expect(catRestingDistance({ ...FIRE, fire: 80 })).toBeGreaterThan(catRestingDistance({ ...FIRE, fire: 10 }));
  });

  it('a coal falls out beside the cat: it backs away, its skin stays within limits, and it returns as the coal cools', () => {
    const rest = catRestingDistance(FIRE), skin = (q: number[], p = FIRE) => skinTemperature(q[0], p) + coalWarmth(q[0], q[1], q[3]);
    const line = lineOfBehaviour(fireFlow(FIRE), coalFalls([rest, 0, 0, 0]), 0.05, 1600);
    expect(Math.max(...line.map((q) => q[0]))).toBeGreaterThan(rest + 0.15);
    expect(Math.max(...line.map((q) => skin(q)))).toBeLessThan(SKIN_LIMITS[1] - 2);
    expect(line.at(-1)![0]).toBeCloseTo(rest, 2);
    // The kitten that takes no notice sits through it, and its skin goes past the limit
    const still = { ...FIRE, animal: 'kitten-still' as const };
    const sat = lineOfBehaviour(fireFlow(still), coalFalls([rest, 0, 0, 0]), 0.05, 1600);
    expect(Math.max(...sat.map((q) => skin(q, still)))).toBeGreaterThan(SKIN_LIMITS[1] + 2);
    // The kitten that goes toward warmth walks onto the hearth
    const rev = { ...FIRE, animal: 'kitten-reversed' as const };
    expect(lineOfBehaviour(fireFlow(rev), coalFalls([rest, 0, 0, 0]), 0.05, 1600).at(-1)![0]).toBeCloseTo(FIRE_ROOM[0], 1);
  });

  it('as the fire is built up or dies down the cat keeps its skin within limits all the way', () => {
    for (const [from, to] of [[15, 65], [80, 10], [30, 80]]) {
      const p = { ...FIRE, fire: to }, line = lineOfBehaviour(hearthFlow(p), [catRestingDistance({ ...FIRE, fire: from }), 0, 0, 0, from], 0.05, 1200);
      const skins = line.map((q) => FIRE.room + q[4] / (q[0] * q[0]));
      expect(Math.max(...skins)).toBeLessThan(SKIN_LIMITS[1]); expect(Math.min(...skins)).toBeGreaterThan(SKIN_LIMITS[0]);
      expect(line.at(-1)![0]).toBeCloseTo(catRestingDistance(p), 2); expect(line.at(-1)![4]).toBeCloseTo(to, 2);
    }
  });

  it('the kitten whose reaction is the wrong way round ends burned or chilled; the one that does not react is at the mercy of the fire', () => {
    const p = { ...FIRE, animal: 'kitten-reversed' as const }, rest = catRestingDistance(FIRE);
    const near = lineOfBehaviour(fireFlow(p), [rest - 0.05, 0, 0, 0], 0.1, 3000).at(-1)![0], far = lineOfBehaviour(fireFlow(p), [rest + 0.05, 0, 0, 0], 0.1, 3000).at(-1)![0];
    expect(near).toBeCloseTo(FIRE_ROOM[0], 1); expect(skinTemperature(near, p)).toBeGreaterThan(SKIN_LIMITS[1]);
    expect(far).toBeCloseTo(FIRE_ROOM[1], 1); expect(skinTemperature(far, p)).toBeLessThan(SKIN_LIMITS[0]);
    const still = { ...FIRE, animal: 'kitten-still' as const };
    expect(lineOfBehaviour(fireFlow(still), [1.3, 0, 0, 0], 0.1, 300).at(-1)![0]).toBe(1.3);
    expect(skinTemperature(1.3, { ...still, fire: 80 })).toBeGreaterThan(SKIN_LIMITS[1]);
    expect(skinTemperature(1.3, { ...still, fire: 10 })).toBeLessThan(SKIN_LIMITS[0]);
    // The cat's skin stays within limits for the same fires
    for (const fire of [10, 30, 80]) { const s = skinTemperature(catRestingDistance({ ...FIRE, fire }), { ...FIRE, fire }); expect(s).toBeGreaterThan(SKIN_LIMITS[0]); expect(s).toBeLessThan(SKIN_LIMITS[1]); }
  });

  it('the roundabout return: displaced in y, x travels out past its resting value, waits, and only then comes home', () => {
    const { X, Y, far } = ROUNDABOUT;
    const line = lineOfBehaviour(roundaboutFlow, [0.8, 3.2], 0.02, 1000);
    // A to B: x has passed its resting value and gone nearly all the way out while y has hardly changed
    const kB = line.findIndex((q) => q[0] > far - 0.5);
    expect(kB).toBeGreaterThan(0);
    expect(line[kB][1]).toBeGreaterThan(3.0);
    // B to C: y comes down while x stays out
    const kC = line.findIndex((q) => q[1] < Y + 0.1);
    expect(kC).toBeGreaterThan(kB);
    expect(Math.min(...line.slice(kB, kC).map((q) => q[0]))).toBeGreaterThan(far - 0.5);
    // C to R: x returns
    expect(line.at(-1)![0]).toBeCloseTo(X, 2); expect(line.at(-1)![1]).toBeCloseTo(Y, 1);
    expect(Math.max(...line.map((q) => q[0]))).toBeLessThan(far + 0.01);
    // The field is stable: every start in the plotted region ends at R and never leaves the region
    for (const x0 of [0.3, 2, 4, 5.7]) for (const y0 of [0.2, 1, 2.2, 3.8]) {
      const l = lineOfBehaviour(roundaboutFlow, [x0, y0], 0.02, 2000);
      expect(Math.hypot(l.at(-1)![0] - X, l.at(-1)![1] - Y)).toBeLessThan(0.03);
      for (const q of l) { expect(q[0]).toBeGreaterThan(0); expect(q[0]).toBeLessThan(6); expect(q[1]).toBeGreaterThan(0); expect(q[1]).toBeLessThan(4); }
    }
    // Displaced in x alone it goes straight back
    const direct = lineOfBehaviour(roundaboutFlow, [0.5, Y], 0.02, 400);
    expect(Math.max(...direct.map((q) => q[0]))).toBeLessThan(X + 1e-6);
  });
});
