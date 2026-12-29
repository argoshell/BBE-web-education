// Reactive and dynamical agents (Beer 1996, on this site's evolved presets): the reactive agent's speed dies with its input,
// the dynamical agent's motor pair holds it, mutual inhibition past a pitchfork makes the memory permanent, and whether
// memory helps depends on how objects behave at the walls (src/sim/analysis/reactive.ts).

import { describe, expect, it } from 'vitest';
import { BODY_SIZE } from '../src/sim/agents/minimal/body';
import { randomOrientTrials } from '../src/sim/agents/minimal/orientation';
import { blindRun, catches, catchTable, chase, darkEquilibria, darkMotors, FAST_TRIALS, fastTrials, missIn, orientAgent, pitchforkCross, withCross } from '../src/sim/analysis/reactive';

const R = orientAgent('reactive'), D = orientAgent('dynamical');

describe('the motor pair in the dark', () => {
  it('forgets at once in the reactive agent and slowly in the dynamical one', () => {
    const r = darkMotors(R.ctl.circuit), d = darkMotors(D.ctl.circuit);
    expect(r.memory).toBeCloseTo(1, 6);
    expect(d.memory).toBeGreaterThan(5);
    expect(d.memory).toBeLessThan(7);
    expect(d.settle).toBeLessThan(1);
    expect(darkEquilibria(d)).toHaveLength(1);
    expect(darkEquilibria(d)[0].stable).toBe(true);
  });

  it('splits its rest point in two past a cross weight of about -5.96', () => {
    const w = pitchforkCross(D);
    expect(w).toBeGreaterThan(-6.1);
    expect(w).toBeLessThan(-5.8);
    expect(darkMotors(withCross(D, w + 0.05).ctl.circuit).latched).toBe(false);
    const eq = darkEquilibria(darkMotors(withCross(D, -7).ctl.circuit));
    expect(eq).toHaveLength(3);
    expect(eq.filter((e) => e.stable)).toHaveLength(2);
    expect(eq.filter((e) => e.stable).every((e) => Math.abs(e.o1 - e.o2) > 0.3)).toBe(true);
    // memory grows as the cross inhibition approaches the pitchfork
    expect(darkMotors(withCross(D, -5.5).ctl.circuit).memory).toBeGreaterThan(18);
  });
});

describe('closing the eyes', () => {
  it('stops the reactive agent within about a time unit, the dynamical one only slowly, and the latched one never', () => {
    for (const t of FAST_TRIALS) {
      for (const at of [10, 20]) {
        const r = blindRun(R, t, at), d = blindRun(D, t, at), l = blindRun(withCross(D, -7), t, at);
        // The reactive agent's speed halves within 2 time units in all six cases (0.7 to 1.4)
        expect(Number.isNaN(r.halfTime)).toBe(false);
        expect(r.halfTime).toBeLessThan(2);
        expect(r.halfTime).toBeGreaterThan(0.5);
        // Two time units after the eyes close: under 30% of its speed is left where it was moving at all (in two of the
        // six cases it had lost the object and all but stopped already), against over 90% in the dynamical agent
        const after = (b: typeof r) => Math.abs(b.speed[b.t.findIndex((x) => x >= at + 2)] / b.v0);
        if (at === 10) expect(Math.abs(r.v0)).toBeGreaterThan(0.2);
        if (Math.abs(r.v0) > 0.2) expect(after(r)).toBeLessThan(0.3);
        expect(Math.abs(d.v0)).toBeGreaterThan(4);
        expect(after(d)).toBeGreaterThan(0.9);
        expect(d.halfTime).toBeGreaterThan(5);
        expect(Number.isNaN(l.halfTime)).toBe(true);
        expect(Math.abs(l.dx)).toBeLessThan(15);
      }
      expect(Math.abs(blindRun(D, t, 35).dx)).toBeLessThan(15);
      expect(Math.abs(blindRun(D, t, 30).dx)).toBeGreaterThan(15);
    }
  });

  it('shows the reactive agent stopping when the object leaves view while the dynamical one keeps it in view', () => {
    for (const t of FAST_TRIALS) {
      const r = chase(R, t), d = chase(D, t);
      expect(Math.abs(r.dx)).toBeGreaterThan(50);
      expect(Math.abs(d.dx)).toBeLessThan(15);
      expect(Number.isNaN(r.regainedAt)).toBe(true);
    }
  });

  it('marks when the object was lost: the longest stretch out of view after first sight', () => {
    /** The stretches out of view between two sightings, and the one after the last, as [first index out, first index back in or -1]. */
    const gaps = (seen: boolean[]) => {
      const out: [number, number][] = [], first = seen.indexOf(true);
      for (let k = first + 1; k < seen.length - 1; k++) if (!seen[k] && seen[k - 1]) { const back = seen.indexOf(true, k); out.push([k, back]); if (back < 0) break; }
      return out;
    };
    for (const t of FAST_TRIALS) {
      // The reactive agent loses the object once, for good (after 8.2, 10.6 and 35.4 time units in the three trials)
      const r = chase(R, t), seenR = r.path.seen[0], lastSeen = seenR.lastIndexOf(true);
      expect(lastSeen).toBeGreaterThan(30);
      expect(lastSeen).toBeLessThan(seenR.length - 100);
      expect(r.lostAt).toBe(r.path.t[lastSeen + 1]);
      // and from then on its speed dies away: two time units later under 30% is left
      const k = r.path.t.indexOf(r.lostAt), k2 = r.path.t.findIndex((x) => x >= r.lostAt + 2);
      expect(Math.abs(r.speed[k])).toBeGreaterThan(1);
      expect(Math.abs(r.speed[k2] / r.speed[k])).toBeLessThan(0.3);
      // The dynamical agent loses it briefly and has it back: the longest of its gaps is the one reported
      for (const p of [D, withCross(D, -7)]) {
        const d = chase(p, t), seen = d.path.seen[0], all = gaps(seen);
        expect(all.length).toBeGreaterThan(0);
        const len = ([a, b]: [number, number]) => d.path.t[b < 0 ? seen.length - 1 : b] - d.path.t[a];
        const longest = all.reduce((m, g) => (len(g) > len(m) ? g : m));
        expect(d.lostAt).toBe(d.path.t[longest[0]]);
        expect(longest[1]).toBeGreaterThan(longest[0]);
        expect(d.regainedAt).toBe(d.path.t[longest[1]]);
        expect(d.regainedAt - d.lostAt).toBeLessThan(4);
      }
      // The recorded motor outputs go with the path: one per recorded time (the path's last sample, at landing, has
      // none when the landing falls between two recorded steps), and the speed is the path's own
      expect(r.path.t.length - r.speed.length === 0 || r.path.t.length - r.speed.length === 1).toBe(true);
      expect(r.o1.length).toBe(r.speed.length);
      expect(r.o2.length).toBe(r.speed.length);
      // o1 and o2 are the two motor neurons' outputs: the speed is their difference times the agent's gain
      expect(Array.from(r.speed).every((v) => Number.isFinite(v))).toBe(true);
      for (const i of [0, 3, 20, lastSeen, r.speed.length - 1]) expect(r.speed[i]).toBeCloseTo(R.velGain * (r.o1[i] - r.o2[i]), 12);
      expect(Math.abs(r.o1[20] - r.o2[20])).toBeGreaterThan(0.01);
      const every1 = chase(R, t, 1);
      expect(every1.speed.length).toBe(every1.path.t.length);
      for (const i of [1, 10, 2 * lastSeen]) expect(every1.speed[i] * 0.1).toBeCloseTo(every1.path.agentX[i] - every1.path.agentX[i - 1], 9);
      // Recorded twice as often, the moment of losing it is the same to within one coarse interval (0.2)
      expect(r.lostAt - every1.lostAt).toBeGreaterThanOrEqual(0);
      expect(r.lostAt - every1.lostAt).toBeLessThan(0.2 + 1e-9);
    }
  });

  it('reports the longest gap also when shorter ones follow it', () => {
    // Two fast trials in which the dynamical agent loses the object more than once: in the first the longest gap is the
    // first of three (0.6 time units, from 2.6), in the second the middle one of three (1.6, from 14.0)
    const trials = fastTrials(26);
    for (const [i, lost, back, count] of [[10, 2.6, 3.2, 3], [25, 14, 15.6, 3]]) {
      const d = chase(D, trials[i]), seen = d.path.seen[0];
      let n = 0;
      for (let k = seen.indexOf(true) + 1; k < seen.length - 1; k++) if (!seen[k] && seen[k - 1]) n++;
      expect(n).toBe(count);
      expect(d.lostAt).toBeCloseTo(lost, 9);
      expect(d.regainedAt).toBeCloseTo(back, 9);
    }
  });
});

describe('a chase as the figures read it', () => {
  it('has a motor reading for every recorded moment, the catch included', () => {
    for (const p of [R, D]) for (const t of [...FAST_TRIALS, ...randomOrientTrials(24, 5)]) {
      const c = chase(p, t);
      expect(c.speed.length).toBe(c.path.t.length);
      expect(c.o1.length).toBe(c.path.t.length);
      expect(c.o2.length).toBe(c.path.t.length);
      expect(c.speed.every(Number.isFinite)).toBe(true);
    }
  });
});

describe('the miss in each world', () => {
  it('where objects stop at the walls is the miss of the trial as the pages run it', () => {
    for (const p of [R, D]) for (const t of FAST_TRIALS) expect(missIn(p, t, 'stop')).toBe(chase(p, t).dx);
  });

  it('differs between the worlds only for objects that reach a wall', () => {
    // Every fast, shallow trial reaches a wall before it lands: its miss depends on the world
    const fast = fastTrials(20);
    expect(fast.length).toBe(20);
    for (const t of fast) {
      expect(Math.abs(t.vx)).toBeGreaterThanOrEqual(3);
      expect(Math.abs(t.vy)).toBeLessThanOrEqual(1.5);
      expect(missIn(D, t, 'bounce')).not.toBe(missIn(D, t, 'stop'));
    }
    // A slow, steep one lands near where it started, in either world, and is caught (4.8 off center)
    const slow = { x: 10, vx: 0.5, vy: -3 };
    expect(missIn(D, slow, 'bounce')).toBe(missIn(D, slow, 'stop'));
    expect(Math.abs(missIn(D, slow, 'stop'))).toBeLessThan(15);
    expect(Math.abs(missIn(D, slow, 'stop'))).toBeGreaterThan(1);
    // (a trial that ends with the agent still moving: the miss is taken when the object lands, as in the trial itself)
    expect(missIn(D, slow, 'stop')).toBe(chase(D, slow).dx);
    expect(catches(D, [slow, FAST_TRIALS[0]])).toEqual({ stop: 2, bounce: 1 });
  });

  it('counts a catch when the object lands within half the body of the agent\'s center', () => {
    expect(BODY_SIZE / 2).toBe(15);
    // Two trials of the reactive agent on either side of that: misses of 14.53 and 15.29
    const all = randomOrientTrials(2000, 5), inside = all[168], outside = all[873];
    expect(Math.abs(missIn(R, inside, 'stop'))).toBeCloseTo(14.5308, 3);
    expect(Math.abs(missIn(R, outside, 'stop'))).toBeCloseTo(15.2867, 3);
    expect(catches(R, [inside]).stop).toBe(1);
    expect(catches(R, [outside])).toEqual({ stop: 0, bounce: 0 });
    // and over a batch it is the count of misses under 15 in each world
    const batch = all.slice(160, 200);
    const count = (world: 'stop' | 'bounce') => batch.filter((t) => Math.abs(missIn(R, t, world)) < BODY_SIZE / 2).length;
    expect(catches(R, batch)).toEqual({ stop: count('stop'), bounce: count('bounce') });
    expect(count('stop')).toBeGreaterThan(5);
    expect(count('stop')).toBeLessThan(40);
  });
});

describe('memory as a bet on the world', () => {
  it('pays where objects stop at the walls and costs where they bounce', () => {
    const c = catchTable(-7);
    expect(c.n).toBe(100);
    expect(c.changed.stop).toBeGreaterThanOrEqual(95);
    expect(c.evolved.stop).toBeGreaterThan(c.reactive.stop);
    expect(c.reactive.bounce).toBeGreaterThan(c.changed.bounce);
    expect(c.reactive.bounce).toBeGreaterThan(c.evolved.bounce);
  }, 60000);
});
