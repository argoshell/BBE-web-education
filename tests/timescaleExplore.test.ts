// Claims of "Meeting at different speeds" about the pair this site evolved on Severino, Winkler & Barwich's (2025) model
// (src/sim/analysis/timescale.ts).

import { describe, expect, it } from 'vitest';
import { tsFitness } from '../src/sim/agents/timescale/body';
import { TS_PRESETS } from '../src/sim/agents/timescale/presets';
import { TS_STARTS } from '../src/sim/agents/timescale/body';
import { lockedCount, pairTrace, SLOW_HELD, soloRun, tsEquilibria, tsFastRest, tsPair, tsPairB, worldTrace } from '../src/sim/analysis/timescale';
import data from '../src/sim/analysis/timescaleData.json';

const both = (r: number) => ({ brain: r, body: r });
const GAPS = [60, 140, 220];

describe('the evolved pair', () => {
  it('scores as its preset says at the model’s step', () => {
    expect(tsFitness(tsPair)).toBeCloseTo(TS_PRESETS[0].fitness, 4);
    expect(TS_PRESETS[0].fitness).toBeGreaterThan(0.99);
  }, 120000);

  it('cruises at 0.59 with nothing in reach, and has two ways to rest for a middling touch but one for a full touch', () => {
    const eq = tsEquilibria(tsPair, 11), at = (s: number) => eq.filter((e) => Math.abs(e.s - s) < 1e-9 && e.stable);
    expect(at(0).length).toBe(2);
    expect(Math.min(...at(0).map((e) => e.v))).toBeCloseTo(0.59, 2);
    expect(at(0.5).length).toBe(2);
    // On the low branch a middling touch makes the agent back up; on the high branch it goes forward
    expect(Math.min(...at(0.5).map((e) => e.v))).toBeLessThan(-0.2);
    expect(Math.max(...at(0.5).map((e) => e.v))).toBeGreaterThan(0.5);
    expect(at(1).length).toBe(1);
    expect(at(1)[0].n3).toBeGreaterThan(0.9);
  });

  it('stays together by a rhythm of about 28 time units in which the two never part by more than 2', () => {
    const r = pairTrace(tsPair, both(1));
    expect(r.together).toBe(true);
    const from = r.t.findIndex((t) => t > 400), g = r.gap.slice(from).map(Math.abs), n3 = r.n3[0].slice(from), t = r.t.slice(from);
    expect(Math.max(...g)).toBeLessThan(2);
    expect(Math.min(...g)).toBeGreaterThan(0.05);
    // The third neuron goes up and down once a cycle
    const ups = t.filter((_, k) => k > 0 && n3[k - 1] < 0.5 && n3[k] >= 0.5);
    const period = (ups[ups.length - 1] - ups[0]) / (ups.length - 1);
    expect(period).toBeGreaterThan(25);
    expect(period).toBeLessThan(32);
    // Both agents do the same thing at the same time
    expect(Math.max(...r.n3[0].slice(from).map((x, k) => Math.abs(x - r.n3[1][from + k])))).toBeLessThan(0.01);
  });

  it('keeps a partner that lives between half and twice as fast, and loses one beyond that', () => {
    expect(lockedCount(tsPair, both(0.5), GAPS)).toBe(3);
    expect(lockedCount(tsPair, both(2), GAPS)).toBe(3);
    expect(lockedCount(tsPair, both(0.4), GAPS)).toBe(0);
    expect(lockedCount(tsPair, both(2.4), GAPS)).toBe(0);
    expect(lockedCount(tsPair, both(0.125), GAPS)).toBe(0);
    expect(lockedCount(tsPair, both(8), GAPS)).toBe(0);
  }, 120000);

  it('tolerates less when only the partner’s brain or only its body changes pace', () => {
    expect(lockedCount(tsPair, { brain: 2, body: 1 }, GAPS)).toBe(0);
    expect(lockedCount(tsPair, { brain: 0.71, body: 1 }, GAPS)).toBe(0);
    expect(lockedCount(tsPair, { brain: 1, body: 1.41 }, GAPS)).toBe(0);
    expect(lockedCount(tsPair, { brain: 1, body: 0.5 }, GAPS)).toBe(0);
  }, 120000);

  it('meets its thing 30 ahead once it has settled: the recording starts there, at time 0', () => {
    // The agent cruises at 0.59 while it settles; at time 0 it is put at 0 and the thing appears at 30
    const r = soloRun(tsPair, 0);
    expect(r.t[0]).toBe(0);
    expect(r.t[1]).toBeCloseTo(0.25, 12);
    expect(r.t.length).toBe(1600);
    expect(Math.abs(r.x[0])).toBeLessThan(0.01);
    expect(r.thing[0]).toBe(30);
    // A fixed thing stays where it is; the agent gets to it (its reach is 2) at its cruising speed, after about 28 / 0.59
    expect(r.thing.every((v) => v === 30)).toBe(true);
    expect(r.v[0]).toBeCloseTo(0.59, 2);
    expect(r.s[0]).toBeLessThan(1e-9); // 30 away, the sensor reads nothing
    expect(r.met).toBeGreaterThan(40);
    expect(r.met).toBeLessThan(55);
    // A thing that drifts toward the agent at 0.5 has come 0.5 * 0.25 nearer by the second sample (and one step's worth
    // by the first)
    const d = soloRun(tsPair, 0, 0.5);
    expect(d.thing[0]).toBeCloseTo(30 - 0.5 * 0.01, 12);
    expect(d.thing[1]).toBeCloseTo(30 - 0.5 * 0.26, 9);
    // A mirror takes one step toward the agent for each step the agent takes: the gap closes twice as fast
    const m = soloRun(tsPair, 1);
    for (const k of [1, 8, 40]) expect(30 - m.thing[k]).toBeCloseTo(m.x[k], 9);
  });

  it('stays with a thing only if the thing answers its moves by about as much as a partner would', () => {
    const object = soloRun(tsPair, 0), mirror = soloRun(tsPair, 1), shadow = soloRun(tsPair, 0, 0.59);
    expect(object.stays).toBe(false);
    expect(object.contacts).toBe(1);
    expect(object.held).toBeGreaterThan(15);
    expect(object.held).toBeLessThan(40);
    expect(mirror.stays).toBe(true);
    expect(mirror.contacts).toBeGreaterThan(8);
    expect(shadow.stays).toBe(false);
    expect(shadow.held).toBeLessThan(6);
    expect(soloRun(tsPair, 0.5).stays).toBe(false);
    expect(soloRun(tsPair, 0.7).stays).toBe(true);
    expect(soloRun(tsPair, 1.1).stays).toBe(false);
    expect(soloRun(tsPair, 2).held).toBeLessThan(6);
  });

  it('in the whole world ends together at the same pace, and with the faster agent on the slower one’s shadow at four times apart', () => {
    expect(worldTrace(tsPair, 1).together).toBe(true);
    expect(worldTrace(tsPair, 2).together).toBe(true);
    expect(worldTrace(tsPair, 0.5).together).toBe(true);
    expect(worldTrace(tsPair, 0.25).together).toBe(false);
    expect(worldTrace(tsPair, 4).together).toBe(false);
    // Over 26 starts: the faster of the two often ends beside the slower one's shadow, the slower one never
    const starts = TS_STARTS.filter((_, i) => i % 3 === 0), count = (rate: number, agent: 0 | 1) => starts.filter((p) => worldTrace(tsPair, rate, p).ends[agent] === 2).length;
    expect(count(0.25, 0)).toBeGreaterThanOrEqual(12);
    expect(count(0.25, 1)).toBe(0);
    expect(count(4, 1)).toBeGreaterThanOrEqual(20);
    expect(count(4, 0)).toBe(0);
  }, 240000);

  it('with its slow neuron held low, backs up for a touch under about three quarters and goes forward for a fuller one', () => {
    const r = pairTrace(tsPair, both(1)), from = r.t.findIndex((t) => t > 400), n2 = r.n2.slice(from);
    expect(Math.max(...n2)).toBeLessThan(0.2);
    expect(Math.abs((Math.max(...n2) + Math.min(...n2)) / 2 - SLOW_HELD)).toBeLessThan(0.03);
    const fast = tsFastRest(tsPair, SLOW_HELD, 101);
    // One state for each reading, except in a narrow band where either holds
    const twice = fast.filter((e, k) => k > 0 && fast[k - 1].s === e.s).map((e) => e.s);
    // There is such a band (without one the two bounds below would hold of nothing)
    expect(twice.length).toBeGreaterThan(0);
    expect(Math.min(...twice)).toBeGreaterThan(0.7);
    expect(Math.max(...twice)).toBeLessThan(0.78);
    for (const e of fast) {
      if (e.s <= 0.7) { expect(e.v).toBeLessThan(0); expect(e.n3).toBeLessThan(0.2); }
      if (e.s >= 0.8) { expect(e.v).toBeGreaterThan(0.1); expect(e.n3).toBeGreaterThan(0.85); }
    }
    // Left alone, the slow neuron comes back on and the agent cruises: after a fixed object it is back above 0.25
    const object = soloRun(tsPair, 0), end = object.n2[object.n2.length - 1];
    expect(end).toBeGreaterThan(0.25);
    expect(object.v[object.v.length - 1]).toBeCloseTo(0.59, 2);
  });

  it('a slow partner is felt in long touches like a fixed object, a fast one in short touches like a shadow', () => {
    const first = (s: number[], t: number[]) => { const a = s.findIndex((x) => x > 0.5); let time = 0; for (let k = a; k < s.length && t[k] < t[a] + 150; k++) if (s[k] > 0.5) time += 0.25; return time; };
    const slow = pairTrace(tsPair, both(0.25)), fast = pairTrace(tsPair, both(4));
    const object = soloRun(tsPair, 0), shadow = soloRun(tsPair, 0, 0.59);
    expect(first(slow.s[0], slow.t)).toBeGreaterThan(first(object.s, object.t));
    expect(first(fast.s[0], fast.t)).toBeLessThan(first(object.s, object.t));
    expect(first(shadow.s, shadow.t)).toBeLessThan(first(fast.s[0], fast.t));
  });
});

describe('the sweeps kept as data', () => {
  it('match a fresh calculation at three rates', () => {
    for (const k of [8, 24, 32]) {
      const r = data.rates[k];
      expect(data.both[k]).toBe(lockedCount(tsPair, both(r)));
    }
  }, 180000);

  it('give the bands the page states', () => {
    const band = (a: number[]) => data.rates.filter((_, i) => a[i] === 12);
    expect(band(data.both)[0]).toBe(0.5);
    expect(band(data.both)[band(data.both).length - 1]).toBe(2);
    expect(band(data.both).length).toBe(17);
    expect(band(data.body)[0]).toBeCloseTo(0.6484, 3);
    expect(Math.max(...band(data.body))).toBe(1);
    expect(band(data.brain).filter((r) => r < 4)).toEqual([1, 1.0905, 1.1892, 1.2968, 1.4142]);
    // The second pair: within a tenth either way
    expect(band(data.pairB)).toEqual([0.917, 1, 1.0905]);
    expect(lockedCount(tsPairB, both(1), GAPS)).toBe(3);
    const stays = data.answers.filter((_, i) => data.stays[i]);
    expect(stays[0]).toBe(0.65);
    expect(stays[stays.length - 1]).toBe(1);
    expect(stays.length).toBe(8);
  }, 60000);
});
