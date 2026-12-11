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
