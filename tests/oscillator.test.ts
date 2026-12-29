import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import {
  centerCrossingBiases, decodeOsc, defaultOscRanges, effectiveCircuit, mapCell, mapCircuit, oscGenomeSize, setParam, oscillatorAgent, simulateOsc,
} from '../src/sim/agents/oscillator';
import { cycleStats } from '../src/sim/analysis/oscillation';

const ref = JSON.parse(readFileSync(new URL('./fixtures/reference.json', import.meta.url), 'utf8'));

describe('oscillator agent', () => {
  it('reproduces SimpleCTRNNMain (C++ fixture) to rounding', () => {
    const s = oscillatorAgent.defaultParams();
    const rec = simulateOsc({ ...s, run: { ...s.run, duration: 25 } });
    const o1 = Array.from(rec.channels.o1).slice(0, 2501), o2 = Array.from(rec.channels.o2).slice(0, 2501);
    // Math.exp may differ from C's exp in the last bit
    for (let i = 0; i < o1.length; i++) {
      expect(Math.abs(o1[i] - ref.ctrnnEuler.o1[i])).toBeLessThan(1e-12);
      expect(Math.abs(o2[i] - ref.ctrnnEuler.o2[i])).toBeLessThan(1e-12);
    }
  });

  it('the default circuit oscillates', () => {
    const s = oscillatorAgent.defaultParams();
    const rec = simulateOsc(s);
    const st = cycleStats(rec.t, rec.channels.o1, 5000);
    expect(st.amplitude).toBeGreaterThan(0.3);
    expect(st.period).toBeGreaterThan(1);
    expect(rec.summary.fitness).toBeGreaterThan(0.03);
  });

  it('center-crossing genomes have center-crossing biases', () => {
    const e = { size: 3, centerCrossing: true, ranges: defaultOscRanges, run: oscillatorAgent.defaultParams().run, fitness: { kind: 'change' as const, targetPeriod: 10 } };
    const rs = new RandomState(3);
    const g = Float64Array.from({ length: oscGenomeSize(e) }, () => rs.uniformRandom(-1, 1));
    const c = decodeOsc(g, e);
    expect(oscGenomeSize(e)).toBe(3 + 9);
    expect(c.biases).toEqual(centerCrossingBiases(c));
    expect(oscillatorAgent.genomeLabels(e).length).toBe(oscGenomeSize(e));
  });

  it('parameter map cells classify oscillation and fixed points', () => {
    const s = oscillatorAgent.defaultParams();
    const osc = mapCell(s, 'bias:0', -2.75, 'bias:1', -1.75, 'amplitude');
    expect(osc.amplitude).toBeGreaterThan(0.3);
    const flat = mapCell(s, 'bias:0', 10, 'bias:1', 10, 'amplitude');
    expect(flat.amplitude).toBeLessThan(0.01);
    expect(mapCell(s, 'bias:0', 10, 'bias:1', 10, 'stable').stable).toBe(1);
  });

  it('a map cell shows the circuit that picking it loads (center-crossing biases follow weight axes)', () => {
    const s = oscillatorAgent.presets.find((p) => p.name.includes('3-neuron center-crossing'))!.params();
    expect(s.centerCrossing).toBe(true);
    // Weight axes: the page keeps center-crossing on and sets the weights (OscillatorPage onPick)
    const x = -7.77, y = 7.33;
    const picked = { ...s, circuit: setParam(setParam(s.circuit, 'w:0:0', x), 'w:1:0', y) };
    const c = mapCircuit(s, 'w:0:0', x, 'w:1:0', y);
    expect(c).toEqual(effectiveCircuit(picked));
    expect(c.biases).toEqual(centerCrossingBiases(c));
    expect(c.biases[0]).not.toBe(effectiveCircuit(s).biases[0]);
    const cell = mapCell(s, 'w:0:0', x, 'w:1:0', y, 'amplitude');
    const run = { ...s.run, dt: 0.05 };
    const rec = simulateOsc({ ...picked, run });
    const amp = Math.max(...[1, 2, 3].map((i) => cycleStats(rec.t, rec.channels[`o${i}`], Math.round(run.transient / run.dt)).amplitude));
    expect(amp).toBeGreaterThan(0.5);
    expect(cell.amplitude).toBeCloseTo(amp, 12);
    // A bias axis: the page turns center-crossing off and keeps the other biases at their current values
    const eff = effectiveCircuit(s);
    expect(mapCircuit(s, 'bias:0', 1, 'w:1:0', y)).toEqual(setParam(setParam(eff, 'bias:0', 1), 'w:1:0', y));
  });
});

import oscPresets from '../src/sim/agents/oscillator/evolvedPresets.json';
import { refinedFitness } from '../src/sim/agents/oscillator';
import { oscFitness, runOutputs, type OscEvoConfig } from '../src/sim/agents/oscillator';

describe('oscillator: the recording, the fast path and the refined check against the C++ runs', () => {
  const s0 = oscillatorAgent.defaultParams();
  /** Beer's oscillation measure written out, for a run with no transient: the mean over neurons of sum |o[k] - o[k-1]| over the run's time. */
  const change = (outs: number[][], dt: number) =>
    outs.reduce((m, o) => { let v = 0; for (let k = 1; k < o.length; k++) v += Math.abs(o[k] - o[k - 1]); return m + v / ((o.length - 1) * dt); }, 0) / outs.length;

  it('records states beside outputs, at times k dt from 0 (SimpleCTRNNMain, forward Euler)', () => {
    const f = ref.ctrnnEuler, rec = simulateOsc({ ...s0, run: { ...s0.run, duration: 25 } });
    expect(rec.t.length).toBe(2501);
    for (let k = 0; k <= 2500; k++) {
      expect(Math.abs(rec.t[k] - 0.01 * k)).toBeLessThan(1e-9);
      expect(Math.abs(rec.channels.y1[k] - f.y1[k])).toBeLessThan(1e-11);
      expect(Math.abs(rec.channels.y2[k] - f.y2[k])).toBeLessThan(1e-11);
    }
    // The circuit has no inputs
    expect(rec.channels.I1.every((v) => v === 0)).toBe(true);
    expect(Object.keys(rec.channels).sort()).toEqual(['I1', 'I2', 'o1', 'o2', 'y1', 'y2']);
    // The fitness is the oscillation measure of the C++ outputs (measured here over the whole run: no transient)
    const run = { ...s0.run, duration: 25, transient: 0 };
    expect(simulateOsc({ ...s0, run }).summary.fitness).toBeCloseTo(change([f.o1, f.o2], 0.01), 10);
  });

  it('the fast path used by evolution and the maps gives the same times and outputs as the recording', () => {
    const run = { ...s0.run, duration: 25, transient: 5 };
    const fast = runOutputs(s0.circuit, run), rec = simulateOsc({ ...s0, run });
    expect(fast.t.length).toBe(2501);
    expect(Array.from(fast.t)).toEqual(Array.from(rec.t));
    expect(fast.t[2500]).toBeCloseTo(25, 9);
    expect(Array.from(fast.outputs[0])).toEqual(Array.from(rec.channels.o1));
    expect(Array.from(fast.outputs[1])).toEqual(Array.from(rec.channels.o2));
    for (let k = 0; k <= 2500; k++) expect(Math.abs(fast.outputs[1][k] - ref.ctrnnEuler.o2[k])).toBeLessThan(1e-12);
    expect(oscFitness(fast.t, fast.outputs, run, s0.fitness)).toBe(rec.summary.fitness);
  });

  it('the refined check runs RK4 at a fifth of the step: for a step of 0.05, the C++ RK4 run at 0.01', () => {
    const f = ref.ctrnnRK4, run = { ...s0.run, duration: 25, transient: 0, dt: 0.05 };
    expect(f.stepSize).toBe(0.01);
    const refined = refinedFitness({ ...s0, run });
    expect(refined).toBeCloseTo(change([f.o1, f.o2], 0.01), 10);
    // Forward Euler at 0.05 itself is measurably different (by 1e-4), so the check is not passed by re-running the same thing
    expect(Math.abs(simulateOsc({ ...s0, run }).summary.fitness - refined)).toBeGreaterThan(5e-5);
  });
});

describe('oscillator genome', () => {
  const run = oscillatorAgent.defaultParams().run, fitness = { kind: 'change' as const, targetPeriod: 10 };
  const ranges = { tau: [1, 10] as [number, number], bias: [-16, 16] as [number, number], weight: [-8, 8] as [number, number] };
  const at = (g: number, [lo, hi]: [number, number]) => lo + ((g + 1) / 2) * (hi - lo);

  it('is laid out as taus, biases (unless center-crossing), gains (if they have a range), then weights by source neuron, each mapped linearly onto its range', () => {
    const gain: [number, number] = [1, 5];
    for (const centerCrossing of [false, true]) for (const withGain of [false, true]) {
      const e: OscEvoConfig = { size: 3, centerCrossing, ranges: withGain ? { ...ranges, gain } : ranges, run, fitness };
      const n = oscGenomeSize(e);
      expect(n).toBe(3 + (centerCrossing ? 0 : 3) + (withGain ? 3 : 0) + 9);
      const g = Array.from({ length: n }, (_, k) => -0.95 + (1.9 * k) / (n - 1)), c = decodeOsc(g, e);
      let k = 0;
      for (let i = 0; i < 3; i++) expect(c.taus[i]).toBeCloseTo(at(g[k++], ranges.tau), 12);
      const biasAt = k;
      if (!centerCrossing) k += 3;
      for (let i = 0; i < 3; i++) expect(c.gains[i]).toBeCloseTo(withGain ? at(g[k++], gain) : 1, 12);
      for (let q = 0; q < 9; q++) expect(c.weights[q]).toBeCloseTo(at(g[k++], ranges.weight), 12);
      expect(k).toBe(n);
      for (let i = 0; i < 3; i++) {
        // Center-crossing (Mathayomchan & Beer 2002): theta_i = -(sum of the weights into neuron i) / 2
        const want = centerCrossing ? -(c.weights[i] + c.weights[3 + i] + c.weights[6 + i]) / 2 : at(g[biasAt + i], ranges.bias);
        expect(c.biases[i]).toBeCloseTo(want, 12);
      }
      expect(oscillatorAgent.genomeLabels(e).length).toBe(n);
      expect(oscillatorAgent.genomeSize(e)).toBe(n);
      // The module decodes to that circuit and carries the configuration's run and fitness
      const state = oscillatorAgent.decode(Float64Array.from(g), e);
      expect(state.circuit).toEqual(c);
      expect(state.centerCrossing).toBe(centerCrossing);
      expect(state.run).toEqual(run);
    }
    // The ends of the default ranges
    const e: OscEvoConfig = { size: 2, centerCrossing: false, ranges: defaultOscRanges, run, fitness };
    expect(decodeOsc(new Array(8).fill(-1), e)).toEqual({ size: 2, taus: [1, 1], biases: [-16, -16], gains: [1, 1], weights: [-16, -16, -16, -16] });
    expect(decodeOsc(new Array(8).fill(1), e)).toEqual({ size: 2, taus: [10, 10], biases: [16, 16], gains: [1, 1], weights: [16, 16, 16, 16] });
  });

  it('a genome is evaluated as its decoded circuit is simulated: the same fitness, for both kinds of fitness', () => {
    const rs = new RandomState(11);
    let oscillating = 0;
    for (const kind of ['change', 'period'] as const) for (let trial = 0; trial < 6; trial++) {
      const e: OscEvoConfig = { size: 3, centerCrossing: true, ranges: defaultOscRanges, run: { ...run, duration: 60, transient: 20, dt: 0.05 }, fitness: { kind, targetPeriod: 10 } };
      const g = Float64Array.from({ length: oscGenomeSize(e) }, () => rs.uniformRandom(-1, 1));
      const f = oscillatorAgent.evaluate(g, e, new RandomState(1));
      expect(f).toBe(simulateOsc(oscillatorAgent.decode(g, e)).summary.fitness);
      if (f > 0.01) oscillating++;
    }
    // Some of these circuits oscillate, so the comparison is not 0 = 0 throughout
    expect(oscillating).toBeGreaterThan(1);
    // The SimpleCTRNNMain oscillator as a genome (its parameters lie inside the default ranges): the C++ run's measure
    const e = oscillatorAgent.defaultEvoConfig({ ...s0Default(), run: { ...run, duration: 25, transient: 0 } });
    const inv = (v: number, [lo, hi]: [number, number]) => (2 * (v - lo)) / (hi - lo) - 1;
    const c = s0Default().circuit;
    const g = Float64Array.from([...c.taus.map((v) => inv(v, defaultOscRanges.tau)), ...c.biases.map((v) => inv(v, defaultOscRanges.bias)), ...c.weights.map((v) => inv(v, defaultOscRanges.weight))]);
    const f = ref.ctrnnEuler;
    let v = 0;
    for (const o of [f.o1, f.o2] as number[][]) for (let k = 1; k <= 2500; k++) v += Math.abs(o[k] - o[k - 1]);
    expect(oscillatorAgent.evaluate(g, e, new RandomState(1))).toBeCloseTo(v / 2 / 25, 9);
  });
});
const s0Default = () => oscillatorAgent.defaultParams();

describe('oscillator presets', () => {
  it('reproduce their recorded fitness and are not numerical artifacts', () => {
    for (const p of oscPresets as { name: string; fitness: number }[]) {
      const preset = oscillatorAgent.presets.find((q) => q.name.startsWith(p.name))!;
      const s = preset.params();
      const fit = simulateOsc(s).summary.fitness;
      expect(fit).toBeCloseTo(p.fitness, 10);
      expect(Math.abs(refinedFitness(s) - fit)).toBeLessThan(0.1 * fit);
    }
  });
});
