// Claims on the "Telling your hand from the world" page (Slocum, Downey & Beer 2000, section 4), for this site's agents.
import { describe, expect, it } from 'vitest';
import {
  armSensors, decodeSelf, HAND_SIZE, randomSelfTrials, runSelf, SELF_ARM, SELF_EVAL_TRIALS, SELF_OBJECT_SIZE, SELF_RAY_LENGTH,
  SELF_RAYS, SELF_VISUAL_ANGLE, selfGenomeSize, selfScore, VISION_EDGE,
} from '../src/sim/agents/minimal/selfnonself';
import { accuracy, BEST_SEED, bundle, conditionTable, deg, handInView, selfAgent } from '../src/sim/analysis/selfnonself';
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
  }, 60000);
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
    // A transparent hand does change what the agent sees (no ray reports the hand any more) and where it ends, by about
    // a degree (0.61 to 1.74): hardly, next to the 41 degrees without arm sensors, but not nothing
    for (const t of [SELF_EVAL_TRIALS[0], SELF_EVAL_TRIALS[17]]) {
      const seen = handInView(runSelf(best, t, {}, true, 1)), unseen = handInView(runSelf(best, t, { transparentHand: true }, true, 1));
      expect(unseen).toEqual({ inView: 0, hiding: 0 });
      // The hand hides the object from some ray in a good part of the steps, and never without being in view itself
      expect(seen.hiding).toBeGreaterThan(0.3);
      expect(seen.hiding).toBeLessThan(seen.inView);
      // Shares of the steps: the hand is in view in most of them (0.94 and 0.95 here)
      expect(seen.inView).toBeGreaterThan(0.9);
      expect(seen.inView).toBeLessThanOrEqual(1);
    }
    expect(meanErr({ transparentHand: true }) - meanErr()).toBeGreaterThan(0.5);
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
    expect(rows.map((r) => r.seed)).toEqual(presets.agents.map((a) => a.seed));
    // The table's numbers are mean final errors in degrees over the 100 random trials: recomputed here for the agent of
    // the figures (2.46 intact, 44.4 cut, 2.96 transparent, 11.7 mirrored)
    const trials = randomSelfTrials(100, 77), row = rows.find((r) => r.seed === BEST_SEED)!;
    expect(row.errors.intact).toBeCloseTo(meanErr({}, trials), 9);
    expect(row.errors.cut).toBeCloseTo(meanErr({ lesionArm: true }, trials), 9);
    expect(row.errors.transparent).toBeCloseTo(meanErr({ transparentHand: true }, trials), 9);
    expect(row.errors.mirror).toBeCloseTo(meanErr({ mirrorHand: true }, trials), 9);
    expect(row.errors.intact).toBeGreaterThan(1);
    expect(row.errors.intact).toBeLessThan(3.5);
    // No agent is blind to its hand: making it transparent changes every agent's error
    expect(rows.every((r) => r.errors.transparent !== r.errors.intact)).toBe(true);
    expect(rows.every((r) => r.errors.cut > 3 * r.errors.intact)).toBe(true);
    expect(rows.filter((r) => r.errors.transparent - r.errors.intact < 2.5).length).toBeGreaterThanOrEqual(9);
    expect(rows.filter((r) => r.errors.mirror - r.errors.intact > 3).length).toBeGreaterThanOrEqual(6);
    expect(rows.filter((r) => r.errors.mirror - r.errors.intact < 1.5).length).toBeGreaterThanOrEqual(2);
  }, 60000);
});

describe('catching accuracy (the paper’s Figure 6)', () => {
  it('is the mean and spread of the final hand angle at each final object angle, from one edge of vision to the other', () => {
    const n = 5, acc = accuracy(n);
    const edge = deg(VISION_EDGE);
    // Five object angles, evenly spaced from -22.5 to 22.5 degrees
    expect(acc.objDeg).toEqual([-edge, -edge / 2, 0, edge / 2, edge].map((v) => expect.closeTo(v, 9)));
    expect(edge).toBeCloseTo(22.5, 9);
    // At each: 15 trials (three arm starts, five offsets), recomputed here from the trials themselves
    let err = 0;
    acc.objDeg.forEach((objDeg, i) => {
      const phi = (objDeg * Math.PI) / 180, finals: number[] = [];
      for (const arm0 of [-VISION_EDGE, 0, VISION_EDGE]) for (const x0 of [-24, -12, 0, 12, 24]) finals.push(deg(runSelf(best, { x0, phi, arm0 }).finalArm));
      const mean = finals.reduce((a, b) => a + b) / 15;
      expect(acc.mean[i]).toBeCloseTo(mean, 9);
      expect(acc.sd[i]).toBeCloseTo(Math.sqrt(finals.reduce((a, b) => a + (b - mean) ** 2, 0) / 15), 9);
      err += finals.reduce((a, b) => a + Math.abs(b - objDeg), 0) / 15;
    });
    expect(acc.meanError).toBeCloseTo(err / n, 9);
    // The agent is mirror-symmetric: so are its catches, and it ends on the midline for an object there
    for (let i = 0; i < n; i++) { expect(acc.mean[i]).toBeCloseTo(-acc.mean[n - 1 - i], 9); expect(acc.sd[i]).toBeCloseTo(acc.sd[n - 1 - i], 9); }
    expect(Math.abs(acc.mean[2])).toBeLessThan(1e-9);
    // Within a few degrees of the object at every angle (2.1 on average), far better than without arm sensors (39)
    acc.mean.forEach((m, i) => expect(Math.abs(m - acc.objDeg[i])).toBeLessThan(3));
    expect(acc.meanError).toBeLessThan(3);
    expect(accuracy(3, 'cut').meanError).toBeGreaterThan(10 * acc.meanError);
  });
});
