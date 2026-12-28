// Claims of "Active categorical perception" about this site's evolved categorizer: its two fields nearly coincide, and a trial
// is decided by a two-way switch that the object has to tip before it passes out of view (src/sim/agents/visual/explore.ts).

import { describe, expect, it } from 'vitest';
import { categorizer as c, commitTrial, fieldDisagreement, outcomes, OUTCOME_OFFSETS, restingDrifts, velocityField } from '../src/sim/agents/visual/explore';

const count = (b: boolean[]) => b.filter(Boolean).length;

describe('the categorizer taken apart', () => {
  it('has nearly the same steady-state field for circles and lines', () => {
    expect(fieldDisagreement(velocityField(c, 'circle', 32, 28), velocityField(c, 'line', 32, 28))).toBeLessThan(0.01);
  }, 30000);

  it('with nothing in view rests only in a drift to the left or to the right', () => {
    expect(restingDrifts(c)).toEqual([-2.74, 2.74]);
  });

  it('catches an object exactly when it is set to drift back as the object first passes out of view', () => {
    const tally = { circle: 0, line: 0, never: 0 }, seen = { circle: 0, line: 0 };
    for (const shape of ['circle', 'line'] as const) for (let off = -50; off <= 50; off++) {
      const r = commitTrial(c, shape, off, {}, 0);
      expect(r.caught, `${shape} ${off}`).toBe(r.backAtFirstExit !== false);
      if (r.caught) tally[shape]++;
      if (r.backAtFirstExit === null) tally.never++;
      seen[shape] += r.firstSeen / 101;
    }
    // (Counts differ by a trial between JavaScript engines: a few trials sit on the margin. The rule holds in each.)
    expect(tally.line).toBe(0);
    expect(tally.circle).toBeGreaterThan(74);
    expect(tally.circle).toBeLessThan(85);
    expect(tally.never).toBeGreaterThan(3);
    expect(tally.never).toBeLessThan(10);
    // A circle comes into view sooner
    expect(seen.circle - seen.line).toBeGreaterThan(12);
    expect(seen.circle - seen.line).toBeLessThan(15);
  }, 30000);

  it('tips for a circle less than one time unit before it passes out of view, and not at all for a line from the same place', () => {
    const back = (q: { drift: number; x: number }) => Math.sign(q.drift) === Math.sign(q.x);
    const circle = commitTrial(c, 'circle', 26, {}, 1).samples, line = commitTrial(c, 'line', 26, {}, 1).samples;
    const exit = (s: typeof circle) => s.findIndex((q, i) => i > 0 && s[i - 1].seen && !q.seen);
    const e = exit(circle), passed = circle.findIndex((q) => q.x < 0);
    const tip = circle.findIndex((q, i) => i > passed && back(q));
    expect(back(circle[e])).toBe(true);
    expect(circle[e].t - circle[tip].t).toBeGreaterThan(0);
    expect(circle[e].t - circle[tip].t).toBeLessThan(1);
    const le = exit(line), lp = line.findIndex((q) => q.x < 0);
    expect(line.slice(lp, le + 1).some(back)).toBe(false);
    // What it is heading for with the line held still is back toward the line, all the same
    expect(line.slice(lp, le).some((q) => q.seen && Math.sign(q.heading) === Math.sign(q.x))).toBe(true);
  });

  it('catches lines when the rays respond a little more strongly and misses circles when they respond less', () => {
    expect(count(outcomes(c).circle)).toBeGreaterThan(38);
    expect(count(outcomes(c).circle)).toBeLessThan(45);
    expect(count(outcomes(c).line)).toBe(0);
    expect(count(outcomes(c, { gain: 1.02 }).line)).toBeGreaterThan(0);
    const more = outcomes(c, { gain: 1.1 });
    expect(count(more.circle)).toBeGreaterThan(49);
    expect(count(more.line)).toBeGreaterThan(14);
    expect(count(more.line)).toBeLessThan(23);
    // Only lines that start on the side the agent first drifts toward
    more.line.forEach((b, i) => { if (b) expect(OUTCOME_OFFSETS[i]).toBeGreaterThan(0); });
    expect(count(outcomes(c, { gain: 0.86 }).circle)).toBe(0);
    expect(count(outcomes(c, { gain: 0.86 }).line)).toBe(0);
  });

  it('is spoiled by interneurons that respond twice as fast or half as fast', () => {
    for (const tauScale of [0.5, 2]) {
      const r = outcomes(c, { tauScale });
      expect(count(r.circle) - count(r.line)).toBeLessThan(12);
    }
  });

  it('obeys the same rule after those changes', () => {
    for (const tweak of [{ gain: 1.1 }, { gain: 0.9 }, { tauScale: 0.5 }, { tauScale: 1.5 }])
      for (const shape of ['circle', 'line'] as const) for (const off of OUTCOME_OFFSETS) {
        const r = commitTrial(c, shape, off, tweak, 0);
        expect(r.caught).toBe(r.backAtFirstExit !== false);
      }
  }, 30000);
});
