// The multi-effector agent of Williams & Beer (2013), as modelled in src/sim/agents/minimal/multieffector.ts: genome
// layout and symmetry, the wheels, the leg's gait, lesions, the rays and playback.
import { describe, expect, it } from 'vitest';
import {
  decodeMulti, INTER, LEG_LIMIT, M_FOOT, M_SL, M_SR, M_WL, M_WR, MOTORS, MULTI_BODY, MULTI_CONDITIONS, MULTI_DT, MULTI_FALL_TIME,
  MULTI_OBJECT, MULTI_RAY_LENGTH, MULTI_RAYS, MULTI_STEPS, multiGenomeSize, multiRayAngle, multiScore, NEURONS, newBody, rayLength,
  runMulti, stepBody, type MultiCondition,
} from '../src/sim/agents/minimal/multieffector';
import { CTRNN } from '../src/sim/core/ctrnn';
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

  it('ray geometry in numbers: body diameter 30, circle diameter 40, seven rays 10° apart over 60°', () => {
    // Williams & Beer (2013) as read in multieffector.ts: the agent's radius is 15, the circle's 20, the rays start at
    // the body's edge and fan from −30° to +30° from vertical. Put the circle's center 135 from the agent's center along a
    // ray: the ray leaves the body at 15 and meets the circle's near edge at 135 − 20 = 115, so it reads 100.
    for (let i = 0; i < 7; i++) {
      const theta = ((-30 + 10 * i) * Math.PI) / 180;
      expect(multiRayAngle(i)).toBeCloseTo(theta, 12);
      const cx = 135 * Math.sin(theta), cy = 135 * Math.cos(theta);
      expect(rayLength(i, 0, cx, cy)).toBeCloseTo(100, 9);
      // The same from an agent 12 to the left, with the circle moved along
      expect(rayLength(i, -12, cx - 12, cy)).toBeCloseTo(100, 9);
      // The neighboring rays pass 135 sin 10° = 23.4 from the circle's center, outside its radius of 20: full length
      if (i > 0) expect(rayLength(i - 1, 0, cx, cy)).toBe(220);
      if (i < 6) expect(rayLength(i + 1, 0, cx, cy)).toBe(220);
    }
    // A circle resting on the body's top (center 15 + 20 = 35 above the agent's center) is touched by the center ray: 0
    expect(rayLength(3, 0, 0, 35)).toBeCloseTo(0, 9);
    // The trial starts with the circle's lower edge 220 above the body's top: its center at 15 + 220 + 20 = 255
    const r = runMulti(null, 0, 'wheels', {}, true, 1);
    expect(r.objY[0]).toBeCloseTo(255 - 0.1, 9);
    expect(r.objY[r.objY.length - 1]).toBeCloseTo(35, 9);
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

  it('the circuit inside a trial is the CTRNN of the C++ port, fed by the rays', () => {
    // runMulti integrates its 12 neurons in place. The same circuit as a CTRNN (the class checked against Beer's C++ in
    // reference.test.ts): gains 1, weights by source neuron, each interneuron's input the rays' readings
    // (220 − length) / 220 through its sensor weights. Fed the ray lengths of a recorded trial, it must give the same motor
    // outputs at every step.
    const rs = new RandomState();
    rs.setRandomSeed(21);
    const c = decodeMulti(Float64Array.from({ length: 82 }, () => rs.uniformRandom(-1, 1)));
    for (const [offset, cond] of [[-60, 'both'], [35, 'wheels'], [120, 'walking']] as [number, MultiCondition][]) {
      const run = runMulti(c, offset, cond, {}, true, 1);
      const ns = CTRNN.fromParams({ size: NEURONS, taus: Array.from(c.taus), biases: Array.from(c.biases), gains: new Array(NEURONS).fill(1), weights: Array.from(c.w) });
      ns.randomizeCircuitState(0, 0, new RandomState(1));
      let worst = 0, sawSomething = false;
      for (let s = 0; s < MULTI_STEPS; s++) {
        const sens = run.rays[s].map((len) => (220 - len) / 220);
        if (sens.some((v, i) => v > 0 && i !== (MULTI_RAYS - 1) / 2)) sawSomething = true;
        for (let j = 0; j < NEURONS; j++) ns.externalInputs[j] = j < INTER ? sens.reduce((sum, v, i) => sum + c.sensorW[i * INTER + j] * v, 0) : 0;
        ns.eulerStep(MULTI_DT);
        for (let m = 0; m < MOTORS; m++) worst = Math.max(worst, Math.abs(ns.outputs[INTER + m] - run.motors[s * MOTORS + m]));
      }
      expect(worst).toBeLessThan(1e-9);
      // The side rays took part (the circle is off to one side)
      expect(sawSomething).toBe(true);
    }
  });

  it('a removed circle is out of view from removeAt on, and keeps falling unseen', () => {
    const mid = (MULTI_RAYS - 1) / 2, removeAt = 3 * MULTI_DT;
    // No circuit, the agent stays under the circle: before the removal the center ray shortens by 0.1 a step
    const r = runMulti(null, 0, 'wheels', { removeAt }, true, 1);
    expect(r.t[3]).toBe(removeAt);
    expect([r.rays[0][mid], r.rays[1][mid], r.rays[2][mid]]).toEqual([expect.closeTo(219.9, 9), expect.closeTo(219.8, 9), expect.closeTo(219.7, 9)]);
    // At the step whose time is removeAt, and at every later one, all rays read their full length
    for (let k = 3; k < r.rays.length; k++) expect(r.rays[k]).toEqual(new Array(MULTI_RAYS).fill(MULTI_RAY_LENGTH));
    expect(r.objY[10]).toBeCloseTo(255 - 1.1, 9);
    // Left in view, the circle is seen to the end of the fall
    const seen = runMulti(null, 0, 'wheels', {}, true, 1);
    expect(seen.rays[3][mid]).toBeCloseTo(219.6, 9);
    expect(seen.rays[MULTI_STEPS - 1][mid]).toBeCloseTo(0, 9);

    // For a circuit, a circle removed from the start is a circle it never sees: the same motor outputs as one far out of view
    const rs = new RandomState();
    rs.setRandomSeed(12);
    const c = decodeMulti(Float64Array.from({ length: 82 }, () => rs.uniformRandom(-1, 1)));
    const base = runMulti(c, -40, 'both');
    const unseen = runMulti(c, -40, 'both', { removeAt: 0 });
    expect(Array.from(unseen.motors)).toEqual(Array.from(runMulti(c, 5000, 'both').motors));
    expect(Array.from(unseen.motors)).not.toEqual(Array.from(base.motors));
    // A removal part of the way down leaves the earlier steps as they were and changes later ones
    const half = runMulti(c, -40, 'both', { removeAt: 110 }), cut = 1100 * MOTORS;
    expect(Array.from(half.motors.subarray(0, cut))).toEqual(Array.from(base.motors.subarray(0, cut)));
    expect(Array.from(half.motors.subarray(cut))).not.toEqual(Array.from(base.motors.subarray(cut)));
    // The last step is at 219.9: a removal at the end of the fall (220) comes too late to change anything
    expect(Array.from(runMulti(c, -40, 'both', { removeAt: MULTI_FALL_TIME }).motors)).toEqual(Array.from(base.motors));
  });

  it('a switch of condition takes effect at switchAt', () => {
    // Played-back motor outputs: right wheel fully on, everything else off. With the wheels lesioned nothing moves; with
    // them the body goes right at 6 − 1 = 5 (force less friction)
    const wheelOn = new Float64Array(MULTI_STEPS * MOTORS);
    for (let s = 0; s < MULTI_STEPS; s++) wheelOn[s * MOTORS + WR] = 1;
    expect(runMulti(null, 0, 'walking', { playback: wheelOn }).distance).toBe(0);
    expect(runMulti(null, 0, 'wheels', { playback: wheelOn }).distance).toBeCloseTo(5 * MULTI_FALL_TIME, 6);
    // Switched to wheels between the steps at 200.0 and 200.1: the 199 steps from 200.1 to 219.9 move it 199 × 0.1 × 5 = 99.5
    expect(runMulti(null, 0, 'walking', { playback: wheelOn, switchTo: 'wheels', switchAt: 200.05 }).distance).toBeCloseTo(99.5, 9);
    // The other way round it rolls for the 2001 steps from 0 to 200.0, then stops: 1000.5
    expect(runMulti(null, 0, 'wheels', { playback: wheelOn, switchTo: 'walking', switchAt: 200.05 }).distance).toBeCloseTo(1000.5, 6);
    // A switch at time 0 is the other condition throughout; one at the end of the fall (220) never happens
    expect(runMulti(null, 0, 'walking', { playback: wheelOn, switchTo: 'wheels', switchAt: 0 }).distance).toBeCloseTo(5 * MULTI_FALL_TIME, 6);
    expect(runMulti(null, 0, 'walking', { playback: wheelOn, switchTo: 'wheels', switchAt: MULTI_FALL_TIME }).distance).toBe(0);
  });

  it('the score is the mean of the trials’ scores over conditions and offsets', () => {
    const rs = new RandomState();
    rs.setRandomSeed(12);
    const c = decodeMulti(Float64Array.from({ length: 82 }, () => rs.uniformRandom(-1, 1)));
    expect(multiScore(c, ['both'], [-40])).toBeCloseTo(runMulti(c, -40, 'both').perf, 12);
    const perfs = (['wheels', 'both'] as MultiCondition[]).flatMap((cond) => [-40, 90, 150].map((o) => runMulti(c, o, cond).perf));
    expect(multiScore(c, ['wheels', 'both'], [-40, 90, 150])).toBeCloseTo(perfs.reduce((a, b) => a + b, 0) / 6, 12);
    // Not all the same number, or a mean could not tell the trials apart
    expect(new Set(perfs).size).toBeGreaterThan(1);
  });
});
