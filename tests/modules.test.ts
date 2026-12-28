import { describe, expect, it } from 'vitest';
import { leggedAgent } from '../src/sim/agents/legged';
import { maskMembers, shareAtRest, transitionGroups, transitionMask, transitionOverlap } from '../src/sim/analysis/modules';

describe('neurons in transition', () => {
  // Two outputs that switch together and a third that switches on its own, between long rests
  const step = (k: number, at: number) => 1 / (1 + Math.exp(-(k - at) / 3));
  const a = Array.from({ length: 400 }, (_, k) => step(k, 100)), b = Array.from({ length: 400 }, (_, k) => 1 - step(k, 102));
  const c = Array.from({ length: 400 }, (_, k) => step(k, 300)), flat = new Array(400).fill(0.5);
  const mask = transitionMask([a, b, c, flat], 0, 399);

  it('marks each output only around its own switch, and never one that does not move', () => {
    expect(maskMembers(mask[100])).toEqual([0, 1]);
    expect(maskMembers(mask[300])).toEqual([2]);
    expect(mask[200]).toBe(0);
    expect(mask.some((m) => m & 8)).toBe(false);
  });

  it('groups the two that switch together and leaves the third alone', () => {
    expect(transitionOverlap(mask, 0, 1)).toBeGreaterThan(0.8);
    expect(transitionOverlap(mask, 0, 2)).toBe(0);
    expect(transitionGroups(mask, 4)).toEqual([[0, 1], [2]]);
    expect(shareAtRest(mask)).toBeGreaterThan(0.85);
  });

  it('a window of fewer than three samples has no transitions', () => {
    expect([...transitionMask([a], 5, 6)]).toEqual([0, 0]);
  });
});

// Chiel, Beer and Gallagher (1999) found in their best three-neuron walking CPG outputs saturated for most of the
// cycle and two modules: one neuron alone and a pair that make their transitions together.
describe('the walker lab’s circuits, read as neurons in transition', () => {
  const read = (name: string, frac = 0.2) => {
    const s = leggedAgent.presets.find((p) => p.name.includes(name))!.params(), rec = leggedAgent.simulate(s), n = s.circuit.size;
    const outs = Array.from({ length: n }, (_, i) => rec.channels[`o${i + 1}`]);
    const mask = transitionMask(outs, Math.floor(rec.t.length / 2), rec.t.length - 1, frac);
    let most = 0;
    for (const m of mask) most = Math.max(most, maskMembers(m).length);
    return { mask, groups: transitionGroups(mask, n), rest: shareAtRest(mask), most };
  };

  it('three-neuron walker: a pair and a single neuron, at rest over 70% of the time, at any reasonable threshold', () => {
    for (const frac of [0.1, 0.2, 0.3]) {
      const r = read('3-neuron', frac);
      expect(r.groups).toEqual([[0, 1], [2]]);
      expect(r.rest).toBeGreaterThan(0.7);
      expect(r.most).toBe(2);
    }
  });

  it('Beer’s five-neuron CPG: two pairs and a single neuron', () => {
    for (const frac of [0.2, 0.3]) expect(read('cpg.ns', frac).groups).toEqual([[0, 1], [2, 4], [3]]);
    expect(transitionOverlap(read('cpg.ns').mask, 0, 1)).toBeGreaterThan(0.95);
  });

  it('two-neuron CPG: the two neurons take turns', () => {
    const r = read('2-neuron');
    expect(r.groups).toEqual([[0], [1]]);
    expect(r.most).toBe(1);
  });
});
