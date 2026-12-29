import { describe, expect, it } from 'vitest';
import { leggedAgent } from '../src/sim/agents/legged';
import { chielCpg } from '../src/sim/agents/legged';
import { foldInputs } from '../src/sim/analysis/neuron1d';
import { equilibriumPoints } from '../src/sim/analysis/dynamics';
import {
  cycleStory, maskMembers, moduleSteady, outsideInput, readModules, shareAtRest, ssioCurve, steadyOutputs1, subCircuit, transitionEvents, transitionGroups,
  transitionMask, transitionOverlap, trialStory, type TransitionEvent,
} from '../src/sim/analysis/modules';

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

const reading = (name: string) => {
  const s = leggedAgent.presets.find((p) => p.name.includes(name))!.params(), rec = leggedAgent.simulate(s), n = s.circuit.size;
  const outs = Array.from({ length: n }, (_, i) => rec.channels[`o${i + 1}`]), ins = Array.from({ length: n }, (_, i) => rec.channels[`I${i + 1}`]);
  return { rec, outs, ...readModules(s.circuit, outs, ins, 0, rec.t.length - 1) };
};

// The paper's own circuit (its Table 1), run in this site's walker, against the paper's analysis of it
describe('Chiel, Beer and Gallagher (1999): their best three-neuron CPG', () => {
  const FT = 0, BS = 1, FS = 2;
  const r = reading('Chiel');
  const t = (k: number) => r.rec.t[k];

  it('walks, and passes through the four quasistable states of the paper’s Table 2', () => {
    expect(r.rec.summary.avgVelocity).toBeGreaterThan(0.5);
    const table = [[0.998286, 0.997243, 0.001201], [0.976896, 0.0263864, 0.016937], [0.0244666, 0.0115924, 0.997228], [0.0381393, 0.963242, 0.9986]];
    for (const row of table) {
      let best = Infinity;
      for (let k = 1000; k < r.rec.t.length; k++) best = Math.min(best, Math.max(...row.map((v, i) => Math.abs(v - r.outs[i][k]))));
      expect(best).toBeLessThan(0.02);
    }
  });

  it('BS’s fold lies between the inputs the paper gives: -2.29819 and 5.89849', () => {
    const [left, right] = foldInputs({ w: chielCpg.weights[BS * 3 + BS], theta: chielCpg.biases[BS] })!;
    expect(left).toBeCloseTo(-2.29819, 4);
    expect(right).toBeCloseTo(5.89849, 4);
    // The same edges from the steady-state curve drawn in the lab
    const unstable = ssioCurve(chielCpg, BS, 4000).filter((p) => !p.stable).map((p) => p.input);
    expect(Math.min(...unstable)).toBeCloseTo(left, 2);
    expect(Math.max(...unstable)).toBeCloseTo(right, 2);
    // With FT on and FS off BS receives -3.21, left of the fold: only "off" is left. With FS on, 11.59: only "on".
    expect(steadyOutputs1(15.546387, -9.573342, 1, 0).map((p) => p.stable)).toEqual([true, false, true]);
    expect(steadyOutputs1(15.546387, -9.573342, 1, -3.208949).map((p) => p.outputs[0] < 0.01)).toEqual([true]);
    expect(steadyOutputs1(15.546387, -9.573342, 1, 11.594109).map((p) => p.outputs[0] > 0.99)).toEqual([true]);
  });

  it('two modules, as in the paper: BS alone, FS and FT together', () => {
    expect(r.groups).toEqual([[FT, FS], [BS]]);
  });

  it('the FS/FT module alone rests in swing without input from BS and in stance with BS on', () => {
    const sub = subCircuit(chielCpg, [FT, FS]);
    const stableAt = (bs: number) => equilibriumPoints(sub, [chielCpg.weights[BS * 3 + FT] * bs, chielCpg.weights[BS * 3 + FS] * bs]).filter((e) => e.stability === 'stable').map((e) => Array.from(e.outputs));
    const off = stableAt(0), on = stableAt(1);
    expect(off.length).toBe(1);
    expect(off[0][0]).toBeLessThan(0.05); expect(off[0][1]).toBeGreaterThan(0.95);
    expect(on.length).toBe(1);
    expect(on[0][0]).toBeGreaterThan(0.95); expect(on[0][1]).toBeLessThan(0.05);
  });

  it('one cycle is a closed chain: each module’s switch takes away the steady state the other was sitting on', () => {
    const says = r.story.map((e) => [...e.on.map((i) => `${i}+`), ...e.off.map((i) => `${i}-`)].join(' '));
    const first = says.indexOf(`${BS}-`);
    const inOrder = [0, 1, 2, 3].map((k) => says[(first + k) % 4]);
    expect(r.story.length).toBe(4);
    expect(inOrder).toEqual([`${BS}-`, `${FS}+ ${FT}-`, `${BS}+`, `${FT}+ ${FS}-`]);
    r.story.forEach((e, k) => { expect(e.lost).not.toBeNull(); expect(e.cause).toBe((k + 3) % 4); });
  });

  it('BS takes about 30 time units to turn off after stance begins (the paper: 30.13), most of the 45.5 of a cycle', () => {
    const off = r.story.find((e) => e.off.includes(BS))!;
    expect(t(off.end) - t(off.lost!)).toBeGreaterThan(28.5);
    expect(t(off.end) - t(off.lost!)).toBeLessThan(31.5);
    const again = r.events.filter((e) => e.off.includes(BS)).map((e) => t(e.start));
    expect(again[again.length - 1] - again[again.length - 2]).toBeCloseTo(45.5, 0);
  });
});

// The lab's exercise asks the reader to predict these from the fold of BS before trying them
describe('predictions from the explanation: the weight from FT to BS in the paper’s circuit', () => {
  const run = (w: number) => {
    const s = leggedAgent.presets.find((p) => p.name.includes('Chiel'))!.params();
    s.circuit.weights[1] = w; // from FT (neuron 0) to BS (neuron 1)
    const rec = leggedAgent.simulate(s), bs = rec.channels.o2, offs: number[] = [];
    for (let k = 1; k < bs.length; k++) if (bs[k - 1] >= 0.5 && bs[k] < 0.5) offs.push(rec.t[k]);
    return { rec, offs, period: offs.length > 1 ? offs[offs.length - 1] - offs[offs.length - 2] : NaN, last: [1, 2, 3].map((i) => rec.channels[`o${i}`][bs.length - 1]) };
  };

  it('as evolved (-3.21): a step every 45.5 time units', () => {
    const r = run(-3.208949);
    expect(r.period).toBeCloseTo(45.5, 0);
    expect(r.rec.summary.avgVelocity).toBeGreaterThan(0.55);
  });

  it('closer to the fold’s edge (-2.6): BS leaves more slowly and a step takes about 73', () => {
    expect(run(-2.6).period).toBeGreaterThan(70);
    expect(run(-2.6).period).toBeLessThan(76);
  });

  it('short of the edge (-2.2): BS never turns off and the walker stands in stance', () => {
    const r = run(-2.2);
    expect(r.offs.length).toBe(0);
    expect(r.last[0]).toBeGreaterThan(0.95); expect(r.last[1]).toBeGreaterThan(0.9); expect(r.last[2]).toBeLessThan(0.05);
    expect(r.rec.summary.avgVelocity).toBeLessThan(0.15);
  });

  it('well past the edge (-5): a step takes about 31, and the walker covers less than half the ground', () => {
    const r = run(-5);
    expect(r.period).toBeGreaterThan(29); expect(r.period).toBeLessThan(33);
    expect(r.rec.summary.avgVelocity).toBeLessThan(0.5 * run(-3.208949).rec.summary.avgVelocity);
  });
});

describe('the chain in this site’s own walkers', () => {
  it('with a leg-angle sensor the body is a link: FS switches with no neuron switching just before', () => {
    const r = reading('angle sensor');
    const fs = r.story.filter((e) => e.on.includes(2) || e.off.includes(2));
    expect(fs.length).toBe(2);
    for (const e of fs) expect(e.cause).toBeNull();
    for (const e of r.story.filter((x) => !fs.includes(x))) expect(e.cause).not.toBeNull();
  });

  it('the two-neuron CPG also has one long wait at a fold: over 20 time units before neuron 2 turns on', () => {
    const r = reading('2-neuron'), e = r.story.find((x) => x.on.includes(1))!;
    expect(r.rec.t[e.start] - r.rec.t[e.lost!]).toBeGreaterThan(20);
  });
});

describe('a module on its own, by hand', () => {
  // Neuron 0 excites itself (w = 8, bias -4: bistable for inputs between -1.0657 and 1.0657, the folds Dynamica finds
  // for this neuron) and gets 6 times neuron 1's output; neuron 1 gets nothing. Weights are by source: w[from * 2 + to].
  const c = { size: 2, taus: [1, 1], biases: [-4, 0], gains: [1, 1], weights: [8, 0, 6, 0] };
  // A recording of 20 samples in which neuron 1's output ramps from 0 by 0.05 a sample, and neuron 0 has an outside input of -1
  const outs = [new Array(20).fill(0), Array.from({ length: 20 }, (_, k) => k / 20)], ins = [new Array(20).fill(-1), undefined];

  it('gets its input from the neurons outside it and from outside the circuit', () => {
    expect(outsideInput(c, [0], [0.3, 0.5], [-1, 0], 0)).toBeCloseTo(-1 + 6 * 0.5, 12);
    // With both neurons in the module only the outside input is left
    expect(outsideInput(c, [0, 1], [0.3, 0.5], [-1, 0], 0)).toBe(-1);
    expect(outsideInput(c, [1], [0.3, 0.5], [-1, 0.25], 1)).toBe(0.25);
  });

  it('is sampled evenly over the window, at every sample when the window is shorter than the count asked for', () => {
    const st = moduleSteady(c, [0], outs, ins, 5, 9);
    expect(st.samples).toEqual([5, 6, 7, 8, 9]);
    // Its input at those samples: -1 + 6 * k / 20
    expect(st.net).toEqual([[0.5, 0.8, 1.1, 1.4, 1.7].map((v) => expect.closeTo(v, 12))]);
    // Below the fold at 1.0657 three steady states (the middle one unstable), above it only the high one
    expect(st.points.map((p) => p.length)).toEqual([3, 3, 1, 1, 1]);
    expect(st.points[1].map((p) => p.stable)).toEqual([true, false, true]);
    expect(st.points[2][0].stable).toBe(true);
    expect(st.points[2][0].outputs[0]).toBeGreaterThan(0.99);
    // Each is a steady state of the neuron with that input: y = 8 o + I, o = sigma(y - 4)
    st.points.forEach((pts, s) => pts.forEach((p) => {
      const o = p.outputs[0];
      expect(1 / (1 + Math.exp(-(8 * o + st.net[0][s] - 4)))).toBeCloseTo(o, 9);
    }));
    expect(moduleSteady(c, [0], outs, ins, 5, 9, 3).samples).toEqual([5, 7, 9]);
    expect(moduleSteady(c, [0], outs, ins, 0, 19, 4).samples).toEqual([0, 6, 13, 19]);
    expect(moduleSteady(c, [0], outs, ins, 0, 19).samples).toEqual(Array.from({ length: 20 }, (_, k) => k));
  });

  it('with two neurons has the steady states of the pair as a circuit', () => {
    const st = moduleSteady(c, [0, 1], outs, ins, 0, 19, 2);
    expect(st.samples).toEqual([0, 19]);
    expect(st.net).toEqual([[-1, -1], [0, 0]]);
    // Neuron 1 rests at output 1/2 and gives neuron 0 an input of 3, in all 2: above the fold, so one steady state
    expect(st.points[0].length).toBe(1);
    expect(st.points[0][0].stable).toBe(true);
    expect(st.points[0][0].outputs[1]).toBeCloseTo(0.5, 9);
    const o = st.points[0][0].outputs[0];
    expect(1 / (1 + Math.exp(-(8 * o + 2 - 4)))).toBeCloseTo(o, 9);
  });
});

describe('transitions as events, by hand', () => {
  // A window of 40 samples that starts at sample 100 of the recording. Neuron 0 (group 0) is in transition in samples
  // 8-11 and 14-16 of the window (a pause of two samples between), neuron 1 (group 1) in 25-27; neuron 0 also at the
  // very start and neuron 1 at the very end of the window (cut off, so left out).
  const mask = new Uint16Array(40);
  for (const k of [0, 1, 8, 9, 10, 11, 14, 15, 16]) mask[k] |= 1;
  for (const k of [25, 26, 27, 38, 39]) mask[k] |= 2;
  // Neuron 0's output goes from 0.1 to 0.4 at sample 109 and on to 0.7 at 115; neuron 1's from 0.9 to 0.6 at 126
  const out0 = Array.from({ length: 140 }, (_, k) => (k < 109 ? 0.1 : k < 115 ? 0.4 : 0.7)), out1 = Array.from({ length: 140 }, (_, k) => (k < 126 ? 0.9 : 0.6));

  it('joins stretches less than the gap apart, says which neurons went on or off, and leaves out what the window cuts', () => {
    const events = transitionEvents(mask, 100, [[0], [1]], [out0, out1]);
    expect(events).toEqual([
      { group: 0, start: 108, end: 116, on: [0], off: [] },
      { group: 1, start: 125, end: 127, on: [], off: [1] },
    ]);
    // With a gap of 2 the pause of two samples (12 and 13 of the window) separates two events of group 0
    const split = transitionEvents(mask, 100, [[0], [1]], [out0, out1], 2);
    expect(split.map((e) => [e.group, e.start, e.end, e.on])).toEqual([[0, 108, 111, [0]], [0, 114, 116, [0]], [1, 125, 127, []]]);
    // A stretch over which no output of the group ends more than 0.25 from where it started is no event
    const still = new Array(140).fill(0.5);
    expect(transitionEvents(mask, 100, [[0], [1]], [still, out1]).map((e) => e.group)).toEqual([1]);
    // nor one whose outputs end 0.2 from where they started (0.3, as above, is enough)
    const slight = Array.from({ length: 140 }, (_, k) => (k < 126 ? 0.9 : 0.7));
    expect(transitionEvents(mask, 100, [[0], [1]], [out0, slight]).map((e) => e.group)).toEqual([0]);
    // A stretch within the gap of the window's start counts as cut off with it
    const early = mask.slice();
    early[4] |= 1;
    expect(transitionEvents(early, 100, [[0], [1]], [out0, out1]).map((e) => e.group)).toEqual([1]);
    // Cut off means in transition in the window's first or last sample: from the second sample, or to the last but
    // one, is a whole transition
    const edge = (ks: number[]) => { const m = new Uint16Array(12); for (const k of ks) m[k] = 1; return transitionEvents(m, 0, [[0]], [[0.1, 0.1, 0.5, 0.9, 0.9, 0.9, 0.9, 0.9, 0.5, 0.2, 0.1, 0.1]]).map((e) => [e.start, e.end]); };
    expect(edge([1, 2, 3])).toEqual([[1, 3]]);
    expect(edge([0, 1, 2, 3])).toEqual([]);
    expect(edge([8, 9, 10])).toEqual([[8, 10]]);
    expect(edge([8, 9, 10, 11])).toEqual([]);
  });

  it('a window holding exactly one cycle gives that cycle; one whose last transition has no earlier like gives none', () => {
    const ev = (group: number, start: number, on: number[], off: number[]): TransitionEvent => ({ group, start, end: start + 3, on, off });
    // on, off, on: the last event repeats the first, so the cycle is the two events after the first
    const events = [ev(0, 10, [0], []), ev(0, 30, [], [0]), ev(0, 50, [0], [])];
    const story = cycleStory(events, [], []);
    expect(story.map((e) => [e.start, e.on, e.off])).toEqual([[30, [], [0]], [50, [0], []]]);
    expect(story.every((e) => e.lost === null && e.cause === null)).toBe(true);
    // Two cycles in the window: still one cycle, the last
    const two = [...events, ev(0, 70, [], [0]), ev(0, 90, [0], [])];
    expect(cycleStory(two, [], []).map((e) => e.start)).toEqual([70, 90]);
    expect(cycleStory(events.slice(0, 2), [], [])).toEqual([]);
    // The same transition twice running is a cycle of one
    expect(cycleStory([events[0], events[2]], [], []).map((e) => e.start)).toEqual([50]);
    expect(cycleStory(events.slice(0, 1), [], [])).toEqual([]);
    // A run that need not repeat: every transition in the window
    expect(trialStory(events.slice(0, 2), [], []).map((e) => e.start)).toEqual([10, 30]);
  });
});
