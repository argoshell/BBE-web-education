// Izquierdo/Beer/Setzler visually guided tasks against the original C++ (tests/fixtures/visual-tasks.json,
// built by native/harness/guided_fixtures.cpp from reference/visually-guided-agent).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  decodeGuided, defaultGrid, GENOME_SIZE, gridTrials, guidedAgent, guidedFitness, guidedGenomeLabels, guidedPresetList,
  guidedTaskFitness, runAllGuidedTrials, runGuidedTrial, CIRCUITSIZE, NUMRAYS, type GuidedTask,
} from '../src/sim/agents/visual/guided';
import { maxRelErr } from './helpers';

const ref = JSON.parse(readFileSync(new URL('./fixtures/visual-tasks.json', import.meta.url), 'utf8'));

describe('guided genome', () => {
  it('has the C++ genome size and one label per gene', () => {
    expect(GENOME_SIZE).toBe(ref.vectSize);
    expect(guidedGenomeLabels()).toHaveLength(GENOME_SIZE);
  });

  ref.genomes.forEach((g: { genome: number[]; circuit: { taus: number[]; biases: number[]; gains: number[]; weights: number[] }; sensorWeights: number[] }, k: number) => {
    it(`decodes genome ${k} like GenPhenMapping + SetController`, () => {
      const c = decodeGuided(g.genome);
      expect(c.circuit.taus).toEqual(g.circuit.taus);
      expect(c.circuit.biases).toEqual(g.circuit.biases);
      expect(c.circuit.gains).toEqual(g.circuit.gains);
      expect(c.circuit.weights).toEqual(g.circuit.weights);
      expect(c.sensorWeights).toEqual(g.sensorWeights);
    });
  });
});

describe('guided trials', () => {
  ref.genomes.forEach((g: { genome: number[]; trials: { task: GuidedTask; pos: number; size: number; steps: number; agentX: number[]; objectY: number[]; inputs: number[]; outputs: number[][]; finalDistance: number }[]; fitness: Record<string, number> }, k: number) => {
    const ctl = decodeGuided(g.genome);
    for (const f of g.trials) {
      it(`genome ${k}: ${f.task} pos ${f.pos} size ${f.size}`, () => {
        const ax: number[] = [], oy: number[] = [], inputs: number[] = [];
        const outs: number[][] = Array.from({ length: CIRCUITSIZE }, () => []);
        const d = runGuidedTrial(ctl, f, 0.1, (a, y, t) => {
          if (t === 0) return;
          ax.push(a.cx);
          oy.push(y);
          for (let i = 0; i < NUMRAYS; i++) inputs.push(a.inputs[i]);
          for (let i = 0; i < CIRCUITSIZE; i++) outs[i].push(a.nervousSystem.outputs[i]);
        });
        expect(ax.length).toBe(f.steps);
        expect(oy).toEqual(f.objectY);
        expect(maxRelErr(inputs, f.inputs)).toBeLessThan(1e-12);
        expect(maxRelErr(ax, f.agentX)).toBeLessThan(1e-9);
        for (let i = 0; i < CIRCUITSIZE; i++) expect(maxRelErr(outs[i], f.outputs[i])).toBeLessThan(1e-9);
        expect(d).toBeCloseTo(f.finalDistance, 9);
      });
    }
    it(`genome ${k}: task fitnesses match CircleSizeCategorization, PerceiveAffordance, MultipleTasks`, () => {
      expect(guidedTaskFitness(ctl, 'size', defaultGrid, 0.1, 75)).toBeCloseTo(g.fitness.size, 10);
      expect(guidedTaskFitness(ctl, 'aperture', defaultGrid, 0.1, 75)).toBeCloseTo(g.fitness.aperture, 10);
      expect(guidedFitness(ctl, 'both', defaultGrid, 0.1, 75)).toBeCloseTo(g.fitness.both, 10);
    });
  });
});

describe('guided presets', () => {
  it('evolved presets reproduce their recorded fitness', () => {
    for (const p of guidedPresetList) {
      const ctl = decodeGuided(p.genome);
      expect(guidedFitness(ctl, p.task, defaultGrid, 0.1, 75)).toBeCloseTo(p.fitness, 12);
    }
  });

  it('the overview of all trials has the task fitness as its mean score', () => {
    const s = guidedAgent.defaultParams();
    for (const task of ['size', 'aperture'] as const) {
      const r = runAllGuidedTrials({ ...s, task });
      const mean = r.reduce((t, x) => t + x.score, 0) / r.length;
      expect(mean).toBeCloseTo(guidedTaskFitness(s, task, defaultGrid, 0.1, 75), 12);
    }
  });
});

describe('the guided module, against the C++', () => {
  const evo = (task: 'size' | 'aperture' | 'both') => ({ ...guidedAgent.defaultEvoConfig(guidedAgent.defaultParams()), task });
  type Trial = { task: GuidedTask; pos: number; size: number; steps: number; agentX: number[]; objectY: number[]; inputs: number[]; outputs: number[][]; finalDistance: number };

  it('evaluate gives a genome the fitness main.cpp gives it, on each task and on both', () => {
    // The default configuration is main.cpp's: its ranges, its trial grid, step 0.1 and MAXDISTANCE 75
    expect(evo('both').grid).toEqual(defaultGrid);
    ref.genomes.forEach((g: { genome: number[]; fitness: Record<string, number> }) => {
      for (const task of ['size', 'aperture', 'both'] as const)
        expect(guidedAgent.evaluate(Float64Array.from(g.genome), evo(task), null as never)).toBeCloseTo(g.fitness[task], 10);
    });
    expect(guidedAgent.defaultEvoConfig(guidedAgent.defaultParams()).task).toBe('both');
  });

  it('decode gives the controller of the C++ for the configuration’s task (the first task when evolving on both)', () => {
    const g = ref.genomes[0];
    for (const [task, shown] of [['size', 'size'], ['aperture', 'aperture'], ['both', 'size']] as const) {
      const s = guidedAgent.decode(Float64Array.from(g.genome), evo(task));
      expect(s.circuit.weights).toEqual(g.circuit.weights);
      expect(s.sensorWeights).toEqual(g.sensorWeights);
      expect(s.task).toBe(shown);
    }
  });

  it('a recorded trial follows the C++ sample by sample: agent, object, every ray input and every neuron output', () => {
    ref.genomes.forEach((g: { genome: number[]; trials: Trial[] }, k: number) => {
      const base = { ...guidedAgent.defaultParams(), ...decodeGuided(g.genome) };
      for (const f of g.trials) {
        const what = `genome ${k} ${f.task} pos ${f.pos} size ${f.size}`;
        const rec = guidedAgent.simulate({ ...base, task: f.task, trial: { pos: f.pos, size: f.size } }), ch = rec.channels;
        // Sample 0 is the start; sample j + 1 follows step j of the fixture
        expect(rec.t.length, what).toBe(f.steps + 1);
        expect(ch.agentX[0]).toBe(0);
        expect(ch.objectY[0]).toBe(240);
        expect(maxRelErr(ch.agentX.subarray(1), f.agentX), what).toBeLessThan(1e-9);
        expect(Array.from(ch.objectY.subarray(1))).toEqual(f.objectY);
        for (let i = 0; i < NUMRAYS; i++) {
          const want = Array.from({ length: f.steps }, (_, j) => f.inputs[j * NUMRAYS + i]);
          expect(maxRelErr(ch[`in${i + 1}`].subarray(1), want), `${what} in${i + 1}`).toBeLessThan(1e-12);
        }
        for (let i = 0; i < CIRCUITSIZE; i++) expect(maxRelErr(ch[`o${i + 1}`].subarray(1), f.outputs[i]), `${what} o${i + 1}`).toBeLessThan(1e-9);
        expect(rec.summary.finalDistance).toBeCloseTo(f.finalDistance, 9);
        // What follows from those: the offset, the ray lengths behind the next step's inputs (input = (220 - length) / 220),
        // the output as the sigmoid of the recorded state, and the velocity 8 (o8 - o9)
        const c = base.circuit;
        for (let j = 0; j < rec.t.length; j++) {
          expect(ch.objectX[j]).toBe(f.pos);
          expect(ch.relX[j]).toBe(ch.agentX[j] - f.pos);
          expect(Math.abs(rec.t[j] - 0.1 * j)).toBeLessThan(1e-9);
          if (j === 0) continue;
          for (let i = 0; i < NUMRAYS; i++) expect(Math.abs(ch[`in${i + 1}`][j] - (220 - ch[`ray${i + 1}`][j - 1]) / 220)).toBeLessThan(1e-12);
          for (let i = 0; i < CIRCUITSIZE; i++) expect(Math.abs(ch[`o${i + 1}`][j] - 1 / (1 + Math.exp(-c.gains[i] * (ch[`y${i + 1}`][j] + c.biases[i]))))).toBeLessThan(1e-12);
          expect(Math.abs(ch.vx[j] - 8 * (ch.o8[j] - ch.o9[j]))).toBeLessThan(1e-12);
        }
      }
    });
  });
});

import { loadedPreset, presetStateFor } from '../src/sim/agents/visual/guided';

describe('guided task presets', () => {
  it('each task has its own specialist preset that solves the reported case (gap 36 at x = 10)', () => {
    const aperture = presetStateFor('aperture')!;
    const pass = guidedAgent.simulate({ ...aperture, trial: { pos: 10, size: 36 } });
    expect(pass.summary.score).toBeGreaterThan(0.95);
    const avoid = guidedAgent.simulate({ ...aperture, trial: { pos: 10, size: 24 } });
    expect(avoid.summary.score).toBeGreaterThan(0.95);
    // The size specialist was not evolved for apertures and avoids the wide gap
    const size = presetStateFor('size')!;
    expect(guidedAgent.simulate({ ...size, task: 'aperture', trial: { pos: 10, size: 36 } }).summary.score).toBeLessThan(0.5);
  });

  it('recognizes an unmodified preset circuit, but not an edited one', () => {
    const size = presetStateFor('size')!;
    expect(loadedPreset(size)?.task).toBe('size');
    const edited = { ...size, circuit: { ...size.circuit, taus: size.circuit.taus.map((t, i) => (i === 0 ? t + 1e-3 : t)) } };
    expect(loadedPreset(edited)).toBeUndefined();
  });
});

import { ensembleGrid, guidedEnsemble } from '../src/sim/agents/visual/guidedEnsemble';
import { infoOverTime } from '../src/sim/analysis/information';

describe('guided information ensemble', () => {
  it('has one trial per grid trial and carries information about the response by the end', () => {
    for (const task of ['size', 'aperture'] as const) {
      const p = guidedPresetList.find((q) => q.task === task)!;
      const s = { ...guidedAgent.defaultParams(), ...decodeGuided(p.genome), task };
      const e = guidedEnsemble(s, ensembleGrid(s.grid, false));
      expect(e.trials).toBe(gridTrials(s.grid).length);
      expect(e.channels).toHaveLength(CIRCUITSIZE + 1);
      for (const c of e.channels) for (const d of c.data) expect(d.length).toBe(e.t.length);
      const { mi, hS } = infoOverTime(e, 0, { bins: 4, binning: 'width', stride: 1 });
      // At the start nothing distinguishes the response; at the end Δx does (catch vs avoid)
      expect(mi[0][0]).toBeLessThan(0.05 * hS);
      expect(mi[0][mi[0].length - 1]).toBeGreaterThan(0.6 * hS);
    }
  });

  it('groups the trials by the required response, by quarter of the size range and by quarter of the offsets used', () => {
    const p = guidedPresetList.find((q) => q.task === 'size')!;
    const s = { ...guidedAgent.defaultParams(), ...decodeGuided(p.genome), task: 'size' as const };
    const e = guidedEnsemble(s, defaultGrid), trials = gridTrials(defaultGrid);
    const stim = (key: string) => Array.from(e.stimuli.find((q) => q.key === key)!.values);
    // main.cpp's grid: offsets 2, 4, ..., 24 and sizes 20, 22, ..., 40 without the body's own 30
    expect(trials.length).toBe(12 * 10);
    expect(stim('category')).toEqual(trials.map((t) => (t.size < 30 ? 0 : 1)));
    // Quarters of the sizes [20, 40]: under 25, under 30, under 35, the rest (40 itself in the last)
    const sizeGroup: Record<number, number> = { 20: 0, 22: 0, 24: 0, 26: 1, 28: 1, 32: 2, 34: 2, 36: 3, 38: 3, 40: 3 };
    expect(stim('size')).toEqual(trials.map((t) => sizeGroup[t.size]));
    // Quarters of the offsets used, [2, 24], each 5.5 wide: 2-6, 8-12, 14-18, 20-24
    expect(stim('pos')).toEqual(trials.map((t) => (t.pos <= 6 ? 0 : t.pos <= 12 ? 1 : t.pos <= 18 ? 2 : 3)));
    // Each trial's Δx starts at minus its offset (the agent starts at 0)
    const relX = e.channels.find((c) => c.key === 'relX')!;
    trials.forEach((t, k) => expect(relX.data[k][0]).toBe(-t.pos));
  });
});
