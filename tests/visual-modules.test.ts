// The visual lab's reading of a trial (the Dynamical modules card with only the neurons behind the sensors, all as
// one group, one trial told in order) and every number the lab's exercise quotes for agent A.

import { describe, expect, it } from 'vitest';
import { INTER, MOTORS, neuronName, runAllTrials, trialOffsets, visualAgent, type VisualState } from '../src/sim/agents/visual';
import { cycleStory, keepNeurons, readModules, transitionEvents, transitionGroups, transitionMask, trialStory, type ModuleSteady } from '../src/sim/analysis/modules';
import type { ObjectShape } from '../src/sim/agents/visual/body';

const BEHIND = [...INTER, ...MOTORS];
const preset = (name: string) => visualAgent.presets.find((p) => p.name.includes(name))!.params();
const A = preset('agent A');
const trial = (s: VisualState, shape: ObjectShape, offset = 25, size = 30) => visualAgent.simulate({ ...s, trial: { shape, offset, vy: -3, size } });
const outsOf = (rec: ReturnType<typeof trial>) => Array.from({ length: 14 }, (_, i) => rec.channels[`o${i + 1}`]);
const insOf = (rec: ReturnType<typeof trial>) => Array.from({ length: 14 }, (_, i) => rec.channels[`I${i + 1}`]);
const read = (s: VisualState, rec: ReturnType<typeof trial>) => readModules(s.circuit, outsOf(rec), insOf(rec), 0, rec.t.length - 1, 0.2, { neurons: BEHIND, whole: true, once: true });
const crossings = (x: ArrayLike<number>) => { let c = 0; for (let k = 1; k < x.length; k++) if (x[k - 1] * x[k] < 0) c++; return c; };
const turns = (x: ArrayLike<number>) => { const out: number[] = []; for (let k = 1; k < x.length - 1; k++) if ((x[k] - x[k - 1]) * (x[k + 1] - x[k]) < 0 && Math.abs(x[k]) > 5) out.push(x[k]); return out; };
/** Mean over the samples of the largest distance, over the neurons, to the nearest stable steady state. */
function gap(st: ModuleSteady, outs: Float64Array[]): number {
  let d = 0, m = 0;
  st.samples.forEach((k, s) => {
    let best = Infinity;
    for (const p of st.points[s]) if (p.stable) best = Math.min(best, Math.max(...p.outputs.map((o, q) => Math.abs(o - outs[st.members[q]][k]))));
    if (best < Infinity) { d += best; m++; }
  });
  return d / m;
}
const scores = (s: VisualState) => {
  const res = runAllTrials(s, 8), mean = (shape: string) => { const r = res.filter((q) => q.shape === shape); return r.reduce((a, q) => a + q.score, 0) / r.length; };
  const caught = (shape: string) => { const r = res.filter((q) => q.shape === shape); return r.filter((q) => Math.abs(q.finalDx) < 15).length / r.length; };
  return { circles: mean('circle'), diamonds: mean('diamond'), caughtCircles: caught('circle'), caughtDiamonds: caught('diamond') };
};
const faster = (s: VisualState, times: number): VisualState => { const c = structuredClone(s.circuit); for (const i of INTER) c.taus[i] /= times; return { ...s, circuit: c }; };

describe('reading only some neurons, as one group, over one trial', () => {
  const rec = trial(A, 'circle'), outs = outsOf(rec);
  it('keeps only the listed neurons in the mask and the groups', () => {
    const all = transitionMask(outs, 0, rec.t.length - 1), kept = keepNeurons(all, BEHIND);
    expect(all.some((m) => m & 0x7f)).toBe(true);
    expect(kept.some((m) => m & 0x7f)).toBe(false);
    expect(transitionGroups(kept, 14).flat().every((i) => i >= 7)).toBe(true);
  });
  it('as one group: the listed neurons, steady states for all seven, and every transition of the trial in order', () => {
    const r = read(A, rec);
    expect(r.groups).toEqual([BEHIND]);
    expect(r.steady[0].points[0][0].outputs.length).toBe(7);
    expect(r.story.length).toBe(r.events.length);
    expect(r.story.length).toBeGreaterThanOrEqual(6);
    for (let k = 1; k < r.story.length; k++) expect(r.story[k].start).toBeGreaterThan(r.story[k - 1].start);
    // One group, so no step has another group's switch as its cause
    expect(r.story.every((e) => e.cause === null)).toBe(true);
  });
  it('without the options it reads the whole circuit, groups by which neurons switch together, and tells one cycle, as in the walker lab', () => {
    const ins = insOf(rec), i1 = rec.t.length - 1, r = readModules(A.circuit, outs, ins, 0, i1);
    // The whole circuit: sensor neurons are among the groups, which are the groups of the unfiltered mask
    expect(r.groups.flat().some((i) => i < 7)).toBe(true);
    const mask = transitionMask(outs, 0, i1);
    expect(r.groups).toEqual(transitionGroups(mask, 14));
    expect(r.groups.length).toBeGreaterThan(1);
    expect(r.steady.map((s) => s.members)).toEqual(r.groups);
    const events = transitionEvents(mask, 0, r.groups, outs);
    expect(r.events).toEqual(events);
    // One cycle, not the whole trial: the story is what cycleStory makes of the events. This trial does not repeat, so
    // that differs from telling every transition in order, which is what `once` asks for
    expect(r.story).toEqual(cycleStory(events, r.steady, outs));
    const once = readModules(A.circuit, outs, ins, 0, i1, 0.2, { once: true });
    expect(once.events).toEqual(events);
    expect(once.story).toEqual(trialStory(events, once.steady, outs));
    expect(once.story.length).toBe(events.length);
    expect(r.story.length).toBeLessThan(once.story.length);
    // `whole` alone: every neuron in one group
    expect(readModules(A.circuit, outs, ins, 0, i1, 0.2, { whole: true }).groups).toEqual([Array.from({ length: 14 }, (_, i) => i)]);
  });
});

describe('agent A, as the visual lab’s exercise describes it', () => {
  const circle = trial(A, 'circle'), diamond = trial(A, 'diamond');

  it('step 2: five crossings, sweeps of 16 to 28 past the center, then under the circle or far from the diamond', () => {
    expect(crossings(circle.channels.relX)).toBe(5);
    for (const rec of [circle, diamond]) for (const v of turns(rec.channels.relX)) { expect(Math.abs(v)).toBeGreaterThan(15.5); expect(Math.abs(v)).toBeLessThan(29); }
    expect(turns(circle.channels.relX).length).toBe(4);
    expect(Math.abs(circle.summary.finalDx)).toBeLessThan(1);
    expect(Math.abs(diamond.summary.finalDx)).toBeGreaterThan(50);
  });

  it('step 3: it goes by width, and catches what is about 30 across', () => {
    const wide = scores({ ...A, trials: { ...A.trials, size: 30 * Math.SQRT2 } }), narrow = scores({ ...A, trials: { ...A.trials, size: 30 / Math.SQRT2 } });
    expect(wide.caughtCircles).toBe(0);
    expect(narrow.caughtDiamonds).toBeGreaterThan(0.75);
    expect(narrow.caughtCircles).toBeLessThan(0.35);
    // The trial the lab shows
    expect(Math.abs(trial(A, 'circle', 25, 30 * Math.SQRT2).summary.finalDx)).toBeGreaterThan(45);
    expect(Math.abs(trial(A, 'diamond', 25, 30 / Math.SQRT2).summary.finalDx)).toBeLessThan(3);
    expect(Math.abs(trial(A, 'circle', 25, 30 / Math.SQRT2).summary.finalDx)).toBeGreaterThan(45);
  });

  it('step 5: groups of neurons that switch together do not hold from trial to trial or threshold to threshold', () => {
    const seen = new Map<number, Set<string>>([[0.1, new Set()], [0.2, new Set()], [0.3, new Set()]]);
    for (const shape of ['circle', 'diamond'] as const) for (const offset of trialOffsets(A.trials)) {
      const rec = trial(A, shape, offset), outs = outsOf(rec);
      for (const [frac, set] of seen) set.add(transitionGroups(keepNeurons(transitionMask(outs, 0, rec.t.length - 1, frac), BEHIND), 14).map((g) => g.map(neuronName).join('+')).join(' | '));
    }
    expect([...seen.get(0.1)!]).toEqual(['N1+N2+N3+N4+N5+M1+M2']);
    expect(seen.get(0.2)!.size).toBeGreaterThanOrEqual(4);
    expect(seen.get(0.3)!.size).toBeGreaterThanOrEqual(15);
    expect(seen.get(0.1)!.size + seen.get(0.2)!.size + seen.get(0.3)!.size).toBe(27);
  });

  it('step 6: one stable steady state at every moment of every evaluation trial, and the circuit about 0.3 behind it', () => {
    let other = 0, total = 0, sum = 0, n = 0;
    for (const shape of ['circle', 'diamond'] as const) for (const offset of trialOffsets(A.trials)) {
      const rec = trial(A, shape, offset), st = read(A, rec).steady[0];
      for (const p of st.points) { total++; if (p.filter((e) => e.stable).length !== 1) other++; }
      sum += gap(st, outsOf(rec)); n++;
    }
    expect(total).toBe(48 * 300);
    expect(other).toBe(0);
    expect(sum / n).toBeGreaterThan(0.27);
    expect(sum / n).toBeLessThan(0.33);
  }, 60000);

  it('step 7: N2 and N5 go with a sweep to the right, N1 and N4 with a sweep to the left; the circle ends with every ray on it and the motors balanced', () => {
    for (const rec of [circle, diamond]) {
      const c = rec.channels;
      let right = 0, nr = 0, left = 0, nl = 0;
      for (let k = 0; k < rec.t.length; k++) {
        const v = c.o9[k] + c.o12[k] - c.o8[k] - c.o11[k];
        if (c.vx[k] > 3) { right += v; nr++; } else if (c.vx[k] < -3) { left += v; nl++; }
      }
      expect(right / nr).toBeGreaterThan(0.5);
      expect(left / nl).toBeLessThan(-0.5);
      // M1 drives the agent to the right, M2 to the left
      for (let k = 0; k < rec.t.length; k += 50) expect(c.vx[k]).toBeCloseTo(5 * (c.o13[k] - c.o14[k]), 6);
    }
    const at = (t: number) => Math.round(t / A.dt), last = circle.t.length - 1;
    // The slow way back under the circle, against the diamond's last sweep at full speed
    expect(circle.channels.vx[at(70)]).toBeGreaterThan(1);
    expect(circle.channels.vx[at(70)]).toBeLessThan(2.5);
    expect(diamond.channels.vx[at(67.5)]).toBeGreaterThan(4);
    for (let i = 1; i <= 7; i++) expect(circle.channels[`ray${i}`][last]).toBeLessThan(220);
    expect(Math.abs(circle.channels.vx[last])).toBeLessThan(0.2);
  });

  it('step 8: four times as fast it avoids circles too; half as fast it makes three crossings and gets both shapes wrong', () => {
    const own = scores(A), fast = scores(faster(A, 4)), slow = faster(A, 0.5);
    expect(own.circles).toBeGreaterThan(0.99);
    expect(fast.circles).toBeGreaterThan(0.15);
    expect(fast.circles).toBeLessThan(0.21);
    expect(fast.diamonds).toBeGreaterThan(0.9);
    const c = trial(slow, 'circle'), d = trial(slow, 'diamond');
    expect(crossings(c.channels.relX)).toBe(3);
    expect(crossings(d.channels.relX)).toBe(3);
    expect(Math.abs(c.summary.finalDx)).toBeGreaterThan(45);
    expect(Math.abs(d.summary.finalDx)).toBeLessThan(3);
  });

  it('step 9: agent B has two stable steady states at once for part of a trial; agent D crosses under a circle about once', () => {
    const B = preset('agent B'), rec = trial(B, 'circle'), st = read(B, rec).steady[0];
    const two = st.points.filter((p) => p.filter((e) => e.stable).length === 2).length;
    expect(two).toBeGreaterThan(30);
    expect(two).toBeLessThan(70);
    const D = preset('agent D'), res = runAllTrials(D, 1).filter((r) => r.shape === 'circle');
    const mean = res.reduce((a, r) => a + crossings(r.relX), 0) / res.length;
    expect(mean).toBeGreaterThan(0.8);
    expect(mean).toBeLessThan(1.6);
  });
});
