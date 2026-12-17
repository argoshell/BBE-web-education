// Claims on the "Telling your hand from the world" page (Slocum, Downey & Beer 2000, section 4), for this site's agents.
import { describe, expect, it } from 'vitest';
import {
  armSensors, decodeSelf, HAND_SIZE, randomSelfTrials, runSelf, SELF_ARM, SELF_EVAL_TRIALS, SELF_OBJECT_SIZE, SELF_RAY_LENGTH,
  SELF_RAYS, SELF_VISUAL_ANGLE, selfGenomeSize, selfScore, VISION_EDGE,
} from '../src/sim/agents/minimal/selfnonself';
import { bundle, conditionTable, deg, handInView, selfAgent } from '../src/sim/analysis/selfnonself';
import presets from '../src/sim/agents/minimal/selfPresets.json';

const best = selfAgent();
const meanErr = (opts = {}, trials = SELF_EVAL_TRIALS) => deg(trials.reduce((a, t) => a + runSelf(best, t, opts).error, 0) / trials.length);

describe('the self/nonself model', () => {
  it('follows the paper’s description', () => {
    expect([SELF_RAYS, SELF_RAY_LENGTH, SELF_VISUAL_ANGLE, SELF_ARM, HAND_SIZE, SELF_OBJECT_SIZE]).toEqual([7, 160, Math.PI / 4, 25, 5, 20].map((v, i) => (i === 2 ? expect.closeTo(v, 9) : v)));
    expect(armSensors(0)).toEqual([0.1, 0.1]);
    expect(armSensors(VISION_EDGE)[0]).toBeCloseTo(0.9, 9);
    expect(armSensors(-VISION_EDGE)[1]).toBeCloseTo(0.9, 9);
    expect(selfGenomeSize()).toBe(71);
    // objects reach the hand's arc where the trial says, whatever the agent does
    for (const t of SELF_EVAL_TRIALS.slice(0, 10)) expect(Math.abs(runSelf(best, t).finalObj - t.phi)).toBeLessThan(0.02);
  });

  it('reproduces the stored fitness of every agent', () => {
    for (const a of presets.agents) expect(selfScore(decodeSelf(a.genome))).toBeCloseTo(a.fitness, 3);
  }, 30000);
});

describe('the agent in the figures', () => {
  it('catches to within about a degree, its hand almost always in view', () => {
    expect(meanErr()).toBeLessThan(1);
    expect(meanErr({}, randomSelfTrials(60, 77))).toBeLessThan(3.5);
    for (const t of [SELF_EVAL_TRIALS[0], SELF_EVAL_TRIALS[17], SELF_EVAL_TRIALS[29]]) expect(handInView(runSelf(best, t, {}, true, 1)).inView).toBeGreaterThan(0.9);
  });

  it('without arm sensors, swings out of view and mostly stays out; a transparent hand hardly matters', () => {
    let never = 0;
    for (const t of SELF_EVAL_TRIALS) {
      const out = runSelf(best, t, { lesionArm: true }, true, 1).arm.map((a) => Math.abs(deg(a)) > 23);
      const first = out.indexOf(true);
      expect(first).toBeGreaterThanOrEqual(0);
      if (!out.slice(first).some((o) => !o)) never++;
    }
    expect(never / SELF_EVAL_TRIALS.length).toBeGreaterThan(0.6);
    expect(meanErr({ lesionArm: true })).toBeGreaterThan(30);
    expect(meanErr({ transparentHand: true }) - meanErr()).toBeLessThan(2);
  });

  it('is thrown by its hand seen mirrored, more so away from the middle', () => {
    const at = (d: number, c: 'intact' | 'mirror') => bundle(c, undefined, (d * Math.PI) / 180).meanError;
    expect(at(0, 'mirror')).toBeLessThan(4);
    expect(at(20, 'mirror')).toBeGreaterThan(3 * at(20, 'intact'));
    expect(at(-20, 'mirror')).toBeGreaterThan(10);
    expect(meanErr({ mirrorHand: true })).toBeGreaterThan(5 * meanErr());
  });
});

describe('all twelve agents', () => {
  it('all depend on their arm sensors; most ignore a transparent hand; most are thrown by a mirrored one', () => {
    const rows = conditionTable(100);
    expect(rows.every((r) => r.errors.cut > 3 * r.errors.intact)).toBe(true);
    expect(rows.filter((r) => r.errors.transparent - r.errors.intact < 2.5).length).toBeGreaterThanOrEqual(9);
    expect(rows.filter((r) => r.errors.mirror - r.errors.intact > 3).length).toBeGreaterThanOrEqual(6);
    expect(rows.filter((r) => r.errors.mirror - r.errors.intact < 1.5).length).toBeGreaterThanOrEqual(2);
  }, 30000);
});
