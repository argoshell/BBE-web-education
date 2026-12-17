// The multi-effector agent of Williams & Beer (2013), as modelled in src/sim/agents/minimal/multieffector.ts: genome
// layout and symmetry, the wheels, the leg's gait, lesions, the rays and playback.
import { describe, expect, it } from 'vitest';
import {
  decodeMulti, INTER, LEG_LIMIT, M_FOOT, M_SL, M_SR, M_WL, M_WR, MULTI_BODY, MULTI_CONDITIONS, MULTI_DT, MULTI_OBJECT,
  MULTI_RAY_LENGTH, MULTI_RAYS, multiGenomeSize, multiScore, NEURONS, newBody, rayLength, runMulti, stepBody,
  type MultiCondition,
} from '../src/sim/agents/minimal/multieffector';
import { RandomState } from '../src/sim/core/random';

const WL = 0, WR = 1, SL = 2, SR = 3, FOOT = 4;

/** Drive the body with a hand-made controller for n steps; returns the final body. */
function drive(cond: MultiCondition, n: number, ctl: (b: ReturnType<typeof newBody>, o: Float64Array) => void) {
  const b = newBody(), o = new Float64Array(5);
  for (let s = 0; s < n; s++) {
    o.fill(0);
    ctl(b, o);
    stepBody(b, o, 0, cond, MULTI_DT);
  }
  return b;
}

/** Walk right: swing the leg forward with the foot up, then plant it and push back. */
function gait(wheelsToo: boolean) {
  let phase: 'swing' | 'push' = 'swing';
  return (b: ReturnType<typeof newBody>, o: Float64Array) => {
    if (phase === 'swing' && b.legAngle >= LEG_LIMIT - 1e-9) phase = 'push';
    else if (phase === 'push' && b.legAngle <= -LEG_LIMIT + 1e-6) phase = 'swing';
    if (phase === 'swing') o[SR] = 1;
    else { o[FOOT] = 1; o[SL] = 1; }
    if (wheelsToo) o[WR] = 1;
  };
}

describe('multi-effector agent (Williams & Beer 2013)', () => {
  it('has 82 genes for a mirror-symmetric 7-7-5 circuit', () => {
    expect(multiGenomeSize()).toBe(82);
    const rs = new RandomState();
    rs.setRandomSeed(5);
    const c = decodeMulti(Float64Array.from({ length: 82 }, () => rs.uniformRandom(-1, 1)));
    const m = (i: number) => (i < INTER ? INTER - 1 - i : ({ [M_WL]: M_WR, [M_WR]: M_WL, [M_SL]: M_SR, [M_SR]: M_SL, [M_FOOT]: M_FOOT } as Record<number, number>)[i]);
    for (let i = 0; i < NEURONS; i++) {
      expect(c.taus[m(i)]).toBe(c.taus[i]);
      expect(c.biases[m(i)]).toBe(c.biases[i]);
      expect(c.taus[i]).toBeGreaterThanOrEqual(1);
      expect(c.taus[i]).toBeLessThanOrEqual(20);
    }
    for (let r = 0; r < MULTI_RAYS; r++) for (let j = 0; j < INTER; j++)
      expect(c.sensorW[(MULTI_RAYS - 1 - r) * INTER + m(j)]).toBe(c.sensorW[r * INTER + j]);
    for (let f = 0; f < INTER; f++) for (let t = 0; t < NEURONS; t++) expect(c.w[m(f) * NEURONS + m(t)]).toBe(c.w[f * NEURONS + t]);
    // Motor neurons have no outgoing connections
    for (let f = INTER; f < NEURONS; f++) for (let t = 0; t < NEURONS; t++) expect(c.w[f * NEURONS + t]).toBe(0);
  });

  it('wheels push with force 6 against friction 1', () => {
    const b = drive('wheels', 100, (_, o) => { o[WR] = 1; });
    expect(b.x).toBeCloseTo(5 * 100 * MULTI_DT, 9);
    expect(drive('wheels', 100, (_, o) => { o[WL] = 1; }).x).toBeCloseTo(-50, 9);
    // A force no larger than friction moves nothing
    expect(drive('wheels', 100, (_, o) => { o[WR] = 1 / 6; }).x).toBe(0);
  });

  it('with the foot up the leg swings and the body stays put, up to the leg limit', () => {
    const b = drive('walking', 40, (_, o) => { o[SR] = 1; });
    expect(b.x).toBe(0);
    expect(b.legAngle).toBeCloseTo(LEG_LIMIT, 12);
    expect(b.omega).toBe(0);
  });

  it('with the foot down the leg pushes the body until it reaches the other limit', () => {
    const b = drive('walking', 200, (bb, o) => {
      if (bb.legAngle < LEG_LIMIT - 1e-9 && !bb.footDown) o[SR] = 1;
      else { o[FOOT] = 1; o[SL] = 1; }
    });
    expect(b.footDown).toBe(true);
    expect(b.legAngle).toBeCloseTo(-LEG_LIMIT, 9);
    // From +45° to −45° under a foot planted at height h: the body moves 2h·tan 45°
    expect(b.x).toBeCloseTo(2 * b.footH, 9);
  });

  it('walks at about the wheels’ speed, and faster with both', () => {
    const speed = (cond: MultiCondition, wheels: boolean) => drive(cond, 1000, gait(wheels)).x / 100;
    const walk = speed('walking', false), both = speed('both', true);
    // Wheels alone: 5 per time unit
    expect(walk).toBeGreaterThan(4.5);
    expect(walk).toBeLessThan(6);
    expect(both).toBeGreaterThan(1.6 * walk);
  });

  it('a lesioned effector does nothing', () => {
    expect(drive('walking', 300, (_, o) => { o[WR] = 1; }).x).toBe(0);
    expect(drive('wheels', 1000, gait(false)).x).toBe(0);
    expect(drive('wheels', 300, gait(false)).legAngle).toBe(0);
  });

  it('rays measure the distance to the circle from the body’s edge', () => {
    const mid = (MULTI_RAYS - 1) / 2;
    expect(rayLength(mid, 0, 0, MULTI_BODY / 2 + 100 + MULTI_OBJECT / 2)).toBeCloseTo(100, 9);
    expect(rayLength(mid, 0, 200, 60)).toBe(MULTI_RAY_LENGTH);
    expect(rayLength(mid, 0, 0, MULTI_BODY / 2 + 300)).toBe(MULTI_RAY_LENGTH);
  });

  it('starts with the circle just out of reach and scores by final distance', () => {
    const r = runMulti(null, 0, 'wheels', {}, true, 1), mid = (MULTI_RAYS - 1) / 2;
    // After the first step of the fall the centre ray just reaches the circle
    expect(r.rays[0][mid]).toBeCloseTo(MULTI_RAY_LENGTH - MULTI_DT, 9);
    expect(r.perf).toBe(1);
    expect(runMulti(null, 75, 'wheels').perf).toBeCloseTo(0.5, 12);
    expect(runMulti(null, -150, 'walking').perf).toBe(0);
  });

  it('playing back its own motor outputs reproduces a trial exactly', () => {
    const rs = new RandomState();
    rs.setRandomSeed(11);
    const c = decodeMulti(Float64Array.from({ length: 82 }, () => rs.uniformRandom(-1, 1)));
    for (const cond of MULTI_CONDITIONS) {
      const live = runMulti(c, 60, cond);
      expect(runMulti(null, 60, cond, { playback: live.motors }).distance).toBe(live.distance);
    }
  });

  it('a removal or switch after the fall changes nothing', () => {
    const rs = new RandomState();
    rs.setRandomSeed(12);
    const c = decodeMulti(Float64Array.from({ length: 82 }, () => rs.uniformRandom(-1, 1)));
    const base = runMulti(c, -40, 'both').distance;
    expect(runMulti(c, -40, 'both', { removeAt: 1000 }).distance).toBe(base);
    expect(runMulti(c, -40, 'both', { switchTo: 'wheels', switchAt: 1000 }).distance).toBe(base);
    expect(multiScore(c, ['both'], [-40])).toBeCloseTo(runMulti(c, -40, 'both').perf, 12);
  });
});
