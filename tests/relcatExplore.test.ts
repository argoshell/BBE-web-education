// Claims of the "Comparing two things" explorable, checked on the ported relational categorization agent.
import { describe, expect, it } from 'vitest';
import { defaultRelcatParams, runTrial, SensorAgent } from '../src/sim/agents/relcat/body';
import { relAccuracy, relcatAgents, relTrial } from '../src/sim/agents/relcat/explore';

const { A, B } = relcatAgents();
const SIZES = [20, 25, 30, 35, 40, 45, 50];

describe('Comparing two things', () => {
  it('the steppable trial matches the ported trial exactly', () => {
    const p = defaultRelcatParams, ag = new SensorAgent(p, A, 200, p.worldBottom - p.agentRadius);
    for (const [f, s] of [[35, 30], [35, 40], [22, 47]]) expect(relTrial(A, f, s).finalDx).toBe(runTrial(p, ag, f, s).finalDx);
  });

  it('agent A is right on all 400 random pairs (and on pairs 2 to 5 apart); agent B on 97.5%', () => {
    expect(relAccuracy(A, 400, 5)).toBe(1);
    expect(relAccuracy(A, 200, 2)).toBe(1);
    expect(relAccuracy(B, 400, 5)).toBeCloseTo(0.975, 3);
  });

  it('at the midpoint agent A\'s outputs are pinned (N1, N3 near 0; N2 near 1) while N2\'s state rises from about 9 to 18', () => {
    const mids = SIZES.map((f) => relTrial(A, f, 35));
    for (const m of mids) { expect(m.midOutputs[0]).toBeLessThan(0.01); expect(m.midOutputs[1]).toBeGreaterThan(0.98); expect(m.midOutputs[2]).toBeLessThan(0.001); }
    const y2 = mids.map((m) => m.midStates[1]);
    expect(y2[0]).toBeCloseTo(8.85, 1);
    expect(y2[6]).toBeCloseTo(17.96, 1);
    for (let k = 1; k < y2.length; k++) expect(y2[k]).toBeGreaterThan(y2[k - 1]);
    expect(A.taus[1]).toBeGreaterThan(28);
    for (const k of [0, 2, 3, 4]) { expect(A.taus[k]).toBeGreaterThan(3); expect(A.taus[k]).toBeLessThan(21); }
  });

  it('editing N2\'s state at the midpoint changes what the agent treats as the first circle', () => {
    const y2 = (f: number) => relTrial(A, f, 30).midStates[1];
    expect(relTrial(A, 35, 30).caught).toBe(true);
    expect(relTrial(A, 35, 30, { setStates: { 1: y2(20) } }).caught).toBe(false);
    expect(relTrial(A, 35, 40).caught).toBe(false);
    expect(relTrial(A, 35, 40, { setStates: { 1: y2(50) } }).caught).toBe(true);
  });

  it('an edited state changes that neuron\'s output before the next step', () => {
    const r = relTrial(B, 20, 35, { setStates: { 1: relTrial(B, 50, 35).midStates[1] }, every: 1 });
    const first = r.samples.find((x) => x.phase === 2)!;
    // One step after the edit the other neurons have already been driven by the new output of N2
    const ref = relTrial(B, 50, 35, { every: 1 }).samples.find((x) => x.phase === 2)!;
    expect(Math.abs(r.midOutputs[1] - relTrial(B, 50, 35).midOutputs[1])).toBeLessThan(1e-12);
    expect(first.outputs[1]).toBeCloseTo(ref.outputs[1], 1);
  });

  it('N2 is the whole memory: other neurons reset keeps 42/42 right; N2 pinned (as after 35) drops to 33/42', () => {
    const ref = relTrial(A, 35, 30).midStates;
    let others = 0, pinned = 0;
    for (const f of SIZES) for (const s of SIZES) {
      if (f === s) continue;
      const o: Record<number, number> = {}; ref.forEach((v, i) => { if (i !== 1) o[i] = v; });
      if (relTrial(A, f, s, { setStates: o }).caught === s < f) others++;
      if (relTrial(A, f, s, { setStates: { 1: ref[1] } }).caught === s < f) pinned++;
    }
    expect(others).toBe(42);
    expect(pinned).toBe(33);
  });

  it('agent B keeps the size in N2\'s output, which rises with the first circle', () => {
    const o = SIZES.map((f) => relTrial(B, f, 35).midOutputs[1]);
    expect(o[0]).toBeLessThan(0.01);
    expect(o[6]).toBeGreaterThan(0.99);
    for (let k = 1; k < o.length; k++) expect(o[k]).toBeGreaterThan(o[k - 1]);
  });
});
