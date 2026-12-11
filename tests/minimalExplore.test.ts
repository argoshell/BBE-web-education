// Claims of the "When the object is gone" explorable, checked on the ported minimally cognitive agents.
import { describe, expect, it } from 'vitest';
import { CTRNN } from '../src/sim/core/ctrnn';
import { exampleTrial } from '../src/sim/agents/minimal/attention';
import { runFalls } from '../src/sim/agents/minimal/body';
import { attentionStats, attFalls, memoryAccuracy, memoryVelocity, minimalAgents, MinimalRun, persistenceStats, runPath } from '../src/sim/agents/minimal/explore';

const A = minimalAgents();

describe('When the object is gone', () => {
  it('the circuits have 8, 12, 56, 82 and 146 parameters, as in the papers; the attention agent has 21 neurons', () => {
    expect([A.reactive, A.dynamical, A.vertical, A.diagonal, A.attention].map((p) => p.params)).toEqual([8, 12, 56, 82, 146]);
    expect(A.attention.ctl.circuit.size).toBe(21);
  });

  it('the steppable trial matches runFalls exactly', () => {
    const r = new MinimalRun(A.attention.ctl.circuit, A.attention.eye, A.attention.velGain, attFalls(exampleTrial), A.attention.opts);
    while (!r.done) r.step();
    expect(r.dx).toEqual(runFalls(CTRNN.fromParams(A.attention.ctl.circuit), A.attention.eye, 5, attFalls(exampleTrial), 0.1, A.attention.opts).dx);
  });

  it('object persistence: on 100 fast, shallow trials the dynamical agent catches 82, the reactive one 57', () => {
    const r = persistenceStats(A.reactive), d = persistenceStats(A.dynamical);
    expect(r.n).toBe(100);
    expect(r.caught).toBe(57);
    expect(d.caught).toBe(82);
    expect(d.unseenSpeed).toBeGreaterThan(3 * r.unseenSpeed);
    // The opening trial: the reactive agent stops and misses; the dynamical one catches it
    const t = [{ x: -39, vx: -4.7, vy: -0.9, y: 220 }];
    expect(Math.abs(runPath(A.reactive, t).dx[0])).toBeGreaterThan(100);
    expect(Math.abs(runPath(A.dynamical, t).dx[0])).toBeLessThan(1);
  });

  it('memory: blind, the agent waits, then sets off at a constant 0.68, sooner for more distant objects', () => {
    const starts = [15, 25, 35, 45].map((x) => { const m = memoryVelocity(A.vertical, x); return m.t[m.v.findIndex((v) => Math.abs(v) > 0.34)]; });
    for (let k = 1; k < starts.length; k++) expect(starts[k]).toBeLessThan(starts[k - 1]);
    const m = memoryVelocity(A.vertical, 35);
    expect(m.v[m.v.length - 1]).toBeCloseTo(0.68, 2);
  });

  it('memory accuracy: straight down, median miss under 2 and all 120 caught; diagonal 92% by the papers\' measure', () => {
    const miss = (task: 'vertical' | 'diagonal') => memoryAccuracy(A[task], task).map((a) => Math.abs(a.agentX - a.objX)).sort((x, y) => x - y);
    const v = miss('vertical'), d = miss('diagonal');
    expect(v[60]).toBeLessThan(2);
    expect(v.every((e) => e < 15)).toBe(true);
    expect((200 - d.reduce((s, e) => s + e, 0) / d.length) / 200).toBeCloseTo(0.924, 2);
  });

  it('attention: harder when an object leaves view, hardest with both problems', () => {
    const s = attentionStats(A.attention);
    expect(s.counts).toEqual([62, 54, 92, 92]);
    expect(s.scores[0]).toBeGreaterThan(s.scores[2]);
    expect(s.scores[1]).toBeGreaterThan(s.scores[2]);
    expect(s.scores[2]).toBeGreaterThan(s.scores[3]);
    // Not floored per trial (as the papers and the lab page score it): five bad misses count below zero
    expect(s.scores.map((v) => Number((100 * v).toFixed(1)))).toEqual([95.6, 95.4, 91.6, 86.3]);
  });
});
