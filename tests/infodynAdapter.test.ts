// The relational categorization agent of Beer & Williams (2015) as an agent module (src/sim/agents/infodyn/index.ts):
// what the lab decodes, records, draws as a circuit and scores must be the model of model.ts. There is no published
// code for this model, so the references are the model's own equations (stated in model.ts from the paper's
// equation 1), small cases worked out by hand, and the numbers stored with the presets.
import { describe, expect, it } from 'vitest';
import { fullCircuit, infodynAgent, infoPresets, presetNet, sensorInput, simulateInfoDyn } from '../src/sim/agents/infodyn';
import { interInputs } from '../src/sim/agents/infodyn/dynamics';
import {
  AGENT_TOP, decode, DT, EVAL_SIZES, fitness, GENOME_SIZE, InfoAgent, InfoRun, makeObject, runCue, runTrial, STAGE_STEPS, START_HEIGHT, trialScore,
  type InfoNet,
} from '../src/sim/agents/infodyn/model';
import { sigmoid } from '../src/sim/core/ctrnn';
import { RandomState } from '../src/sim/core/random';

const randomGenome = (seed: number) => { const rs = new RandomState(seed); return Float64Array.from({ length: GENOME_SIZE }, () => rs.uniformRandom(-1, 1)); };
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

describe('the genome (46 genes in [-1, 1])', () => {
  it('maps onto the ranges of the paper: time constants 1 to 30, biases and weights -16 to 16', () => {
    const all = (n: InfoNet) => [...n.biases, ...n.sensorW, ...n.interW, ...n.motorW];
    const lo = decode(new Float64Array(GENOME_SIZE).fill(-1)), mid = decode(new Float64Array(GENOME_SIZE)), hi = decode(new Float64Array(GENOME_SIZE).fill(1));
    expect(lo.taus).toEqual([1, 1, 1, 1, 1]);
    expect(mid.taus).toEqual([15.5, 15.5, 15.5, 15.5, 15.5]);
    expect(hi.taus).toEqual([30, 30, 30, 30, 30]);
    expect(all(lo)).toEqual(new Array(41).fill(-16));
    expect(all(mid)).toEqual(new Array(41).fill(0));
    expect(all(hi)).toEqual(new Array(41).fill(16));
    expect([lo.sensorW.length, lo.interW.length, lo.motorW.length]).toEqual([21, 9, 6]);
  });

  it('each weight gene is the connection the model reads it as: one step from rest moves only its target neuron, by dt w source / tau', () => {
    // Time constants and biases all different, every weight 0, so a neuron's output at rest (sigma of its bias) and
    // its time constant say which neuron it is. One weight gene at a time is then set to 0.5 (a weight of 8).
    const base = new Float64Array(GENOME_SIZE);
    [-0.8, -0.4, 0, 0.4, 0.8].forEach((g, i) => { base[i] = g; });
    [0.1, -0.2, 0.3, -0.1, 0.2].forEach((g, i) => { base[5 + i] = g; });
    const taus = [3.9, 9.7, 15.5, 21.3, 27.1], rest = [1.6, -3.2, 4.8, -1.6, 3.2].map(sigmoid);
    // A circle of radius 40 that has fallen 180, seen from 9 to the right of its path: every ray reads something different
    const obj = makeObject(40);
    for (let k = 0; k < 600; k++) obj.step(DT);
    const probe = new InfoAgent(decode(base));
    probe.x = 9; probe.sense(obj);
    const s = Array.from(probe.s);
    expect(Math.min(...s)).toBeGreaterThan(0);
    expect(new Set(s.map((v) => v.toFixed(6))).size).toBe(7);
    for (let i = 0; i < 5; i++) { expect(probe.net.taus[i]).toBeCloseTo(taus[i], 12); expect(probe.o[i]).toBeCloseTo(rest[i], 12); }

    const check = (gene: number, source: number, target: number, what: string) => {
      const g = Float64Array.from(base); g[gene] = 0.5;
      const a = new InfoAgent(decode(g));
      a.x = 9;
      a.step(obj);
      for (let i = 0; i < 5; i++) {
        if (i === target) expect(a.n[i], `${what} (gene ${gene}) into neuron ${i + 1}`).toBeCloseTo((DT * 8 * source) / taus[i], 12);
        else expect(a.n[i], `${what} (gene ${gene}) leaves neuron ${i + 1} alone`).toBe(0);
      }
    };
    // 21 sensor weights: ray j to interneuron i at gene 10 + 3 j + i
    for (let j = 0; j < 7; j++) for (let i = 0; i < 3; i++) check(10 + 3 * j + i, s[j], i, `S${j + 1} to N${i + 1}`);
    // 9 interneuron weights: interneuron j to interneuron i at gene 31 + 3 j + i
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) check(31 + 3 * j + i, rest[j], i, `N${j + 1} to N${i + 1}`);
    // 6 motor weights: interneuron j to ML (neuron 4) and MR (neuron 5) at genes 40 + 2 j and 41 + 2 j
    for (let j = 0; j < 3; j++) for (let m = 0; m < 2; m++) check(40 + 2 * j + m, rest[j], 3 + m, `N${j + 1} to ${m ? 'MR' : 'ML'}`);
  });

  it('ML pushes the agent right and MR left, at 5 times the difference of their outputs', () => {
    // nothing connected: the motor neurons sit at sigma(bias), so the agent moves at 5 (sigma(4.8) - sigma(-1.6)) per time unit
    const g = new Float64Array(GENOME_SIZE); g[5 + 3] = 0.3; g[5 + 4] = -0.1;
    const a = new InfoAgent(decode(g));
    for (let k = 0; k < 10; k++) a.step(null);
    expect(a.x).toBeCloseTo(10 * DT * 5 * (sigmoid(4.8) - sigmoid(-1.6)), 12);
    expect(a.x).toBeGreaterThan(0);
  });

  it('the module decodes with the model and starts on the trial cue 40, probe 30', () => {
    const g = randomGenome(3);
    expect(infodynAgent.genomeSize({})).toBe(46);
    expect(infodynAgent.decode(g, {})).toEqual({ net: decode(g), trial: { cue: 40, probe: 30 } });
  });
});

describe('the 5-neuron circuit the lab draws (fullCircuit) and the sensory input it is given (sensorInput)', () => {
  const net = decode(randomGenome(8));

  it('carries the interneuron weights and the interneuron-to-motor weights by source neuron; nothing leaves the motor neurons', () => {
    const c = fullCircuit(net);
    expect(c.size).toBe(5);
    expect(c.taus).toEqual(net.taus);
    expect(c.biases).toEqual(net.biases);
    expect(c.gains).toEqual([1, 1, 1, 1, 1]);
    expect(c.weights).toHaveLength(25);
    for (let from = 0; from < 5; from++) for (let to = 0; to < 5; to++) {
      const w = from >= 3 ? 0 : to < 3 ? net.interW[from * 3 + to] : net.motorW[from * 2 + (to - 3)];
      expect(c.weights[from * 5 + to], `${from + 1} to ${to + 1}`).toBe(w);
    }
    expect(new Set(c.weights).size).toBe(16); // 15 different weights and 0
  });

  it('sensory input: each ray times its weight, to the interneurons only', () => {
    const s = [0.3, 0, 0.7, 0.2, 0.9, 0.1, 0.5];
    for (let j = 0; j < 7; j++) {
      const only = s.map((_, q) => (q === j ? 1 : 0));
      for (let i = 0; i < 3; i++) expect(sensorInput(net, only, i)).toBe(net.sensorW[j * 3 + i]);
    }
    const inputs = interInputs(net, s);
    for (let i = 0; i < 3; i++) expect(sensorInput(net, s, i)).toBeCloseTo(inputs[i], 12);
    expect(sensorInput(net, s, 3)).toBe(0);
    expect(sensorInput(net, s, 4)).toBe(0);
  });
});

describe('infodynAgent.simulate', () => {
  const cases: [string, InfoNet, { cue: number; probe: number }][] = [
    ['the passive preset, cue 31 then probe 44', presetNet('passive'), { cue: 31, probe: 44 }],
    ['the active preset, cue 47 then probe 26', presetNet('active'), { cue: 47, probe: 26 }],
    ['a random network, cue 40 then probe 30', decode(randomGenome(5)), { cue: 40, probe: 30 }],
  ];

  it.each(cases)('%s: the two stages back to back, one sample per Euler step, the object falling at speed 3 each time', (_name, net, trial) => {
    const rec = infodynAgent.simulate({ net, trial }), c = rec.channels, N = 2 * STAGE_STEPS;
    expect(rec.t.length).toBe(N + 1);
    expect(rec.t[0]).toBe(0);
    for (let k = 0; k <= N; k++) {
      const stage = k <= STAGE_STEPS ? 0 : 1, steps = stage === 0 ? k : k - STAGE_STEPS;
      expect(Math.abs(rec.t[k] - k * DT)).toBeLessThan(1e-9);
      expect(c.stage[k]).toBe(stage);
      expect(c.objSize[k]).toBe(stage === 0 ? trial.cue : trial.probe);
      // the object's lowest point starts at the tip of the central ray (235 above the agent's center) in each stage
      expect(c.objY[k]).toBeCloseTo(START_HEIGHT - 3 * DT * steps, 9);
      expect(c.gap[k]).toBeCloseTo(c.objY[k] - AGENT_TOP, 12);
    }
    expect(START_HEIGHT).toBe(235);
    expect(AGENT_TOP).toBe(15);
  });

  it.each(cases)('%s: the recording obeys the circuit the lab draws, with the recorded sensory input as its external input', (_name, net, trial) => {
    const st = { net, trial }, rec = infodynAgent.simulate(st), c = rec.channels, view = infodynAgent.circuitView(st)!;
    const W = view.circuit.weights, ch = (key: (i: number) => string, i: number) => c[key(i)];
    let moved = 0;
    for (let k = 0; k + 1 < rec.t.length; k++) {
      for (let i = 0; i < 5; i++) {
        const y = ch(view.stateKey, i);
        // equation (1), one Euler step: tau y' = -y + sum_j w_ji o_j + I
        let input = ch(view.inputKey, i)[k + 1];
        for (let j = 0; j < 5; j++) input += W[j * 5 + i] * ch(view.outputKey, j)[k];
        expect(Math.abs(y[k + 1] - (y[k] + (DT * (-y[k] + input)) / view.circuit.taus[i]))).toBeLessThan(1e-9);
        expect(ch(view.outputKey, i)[k + 1]).toBeCloseTo(sigmoid(y[k + 1] + view.circuit.biases[i]), 12);
        // the recorded input is the rays of that step through the sensor weights
        const s = [1, 2, 3, 4, 5, 6, 7].map((j) => c[`s${j}`][k + 1]);
        expect(ch(view.inputKey, i)[k + 1]).toBeCloseTo(i < 3 ? interInputs(net, s)[i] : 0, 12);
      }
      // x' = 5 (o_ML - o_MR)
      expect(Math.abs(c.x[k + 1] - (c.x[k] + DT * 5 * (c.o4[k + 1] - c.o5[k + 1])))).toBeLessThan(1e-9);
      moved = Math.max(moved, Math.abs(c.y1[k + 1] - c.y1[k]));
    }
    expect(moved).toBeGreaterThan(0);
  });

  it.each(cases)('%s: sample by sample the trial the live figures step through (InfoRun), ending where runTrial ends', (_name, net, trial) => {
    const rec = simulateInfoDyn({ net, trial }), c = rec.channels, run = new InfoRun(net, trial.cue, trial.probe);
    for (let k = 1; !run.done; k++) {
      run.step();
      if (c.x[k] !== run.agent.x) throw new Error(`sample ${k}: x is ${c.x[k]} in the recording, ${run.agent.x} in the run`);
      for (let j = 0; j < 7; j++) if (c[`s${j + 1}`][k] !== run.agent.s[j]) throw new Error(`sample ${k}: ray ${j + 1} differs`);
      for (let i = 0; i < 5; i++) if (c[`y${i + 1}`][k] !== run.agent.n[i] || c[`o${i + 1}`][k] !== run.agent.o[i]) throw new Error(`sample ${k}: neuron ${i + 1} differs`);
    }
    const r = runTrial(net, trial.cue, trial.probe);
    expect(rec.summary.finalDx).toBe(r.finalDx);
    expect(rec.summary.finalDx).toBe(c.x[rec.t.length - 1]);
    expect(rec.summary.score).toBe(r.score);
    expect(rec.summary.score).toBe(trialScore(trial.cue, trial.probe, r.finalDx));
  });
});

describe('infodynAgent.evaluate (the fitness of Williams, Beer & Gasser 2008, Figure 2)', () => {
  /** Written out from trials: the mean of the cue sizes' mean scores and of the probe sizes' mean scores, whichever is smaller. */
  const byHand = (net: InfoNet, sizes: number[]) => {
    const score = (cue: number, probe: number) => runTrial(net, cue, probe).score;
    const far = (a: number, b: number) => Math.abs(a - b) >= 5;
    const rows = sizes.filter((c) => sizes.some((p) => far(c, p))).map((c) => mean(sizes.filter((p) => far(c, p)).map((p) => score(c, p))));
    const cols = sizes.filter((p) => sizes.some((c) => far(c, p))).map((p) => mean(sizes.filter((c) => far(c, p)).map((c) => score(c, p))));
    return Math.min(mean(rows), mean(cols));
  };

  it('is the smaller of the row average and the column average over the 42 pairs of sizes 20, 25, ..., 50', () => {
    expect(EVAL_SIZES).toEqual([20, 25, 30, 35, 40, 45, 50]);
    for (const g of [randomGenome(1), randomGenome(2), Float64Array.from(infoPresets[0].genome)]) {
      const f = infodynAgent.evaluate(g, {}, new RandomState(1));
      expect(f).toBeCloseTo(byHand(decode(g), EVAL_SIZES), 12);
      expect(f).toBeGreaterThan(0);
      expect(f).toBeLessThanOrEqual(1);
    }
  });

  it('pairs of sizes less than 5 apart are left out', () => {
    const net = decode(randomGenome(2));
    expect(fitness(net, [20, 23, 40])).toBeCloseTo(byHand(net, [20, 23, 40]), 12);
    expect(fitness(net, [20, 23, 40])).not.toBeCloseTo(fitness(net, [20, 26, 40]), 6);
  });

  it('gives each preset the fitness stored with it, and the stored movement during the cue', () => {
    // presets.json (written by scripts/evolve-infodyn.ts): `fitness` is the task fitness of the genome, `cueMove`
    // the largest distance moved during any of the seven evaluation cues
    expect(infoPresets.map((p) => p.id)).toEqual(['passive', 'active']);
    for (const p of infoPresets) {
      expect(infodynAgent.evaluate(Float64Array.from(p.genome), {}, new RandomState(1))).toBeCloseTo(p.fitness, 9);
      expect(Math.max(...EVAL_SIZES.map((z) => runCue(decode(p.genome), z).maxDx))).toBeCloseTo(p.cueMove, 9);
    }
  });

  it('selection for keeping still divides the fitness by 1 + (largest movement during a cue / still)²', () => {
    for (const p of infoPresets) {
      const net = decode(p.genome), moved = Math.max(...EVAL_SIZES.map((z) => runCue(net, z).maxDx));
      expect(fitness(net, EVAL_SIZES, { still: 5 })).toBeCloseTo(fitness(net) / (1 + (moved / 5) ** 2), 12);
      expect(fitness(net, EVAL_SIZES, { still: 50 })).toBeCloseTo(fitness(net) / (1 + (moved / 50) ** 2), 12);
    }
    // the passive preset keeps nearly all of its fitness, the active one next to none
    expect(fitness(presetNet('passive'), EVAL_SIZES, { still: 5 }) / fitness(presetNet('passive'))).toBeGreaterThan(0.9999);
    expect(fitness(presetNet('active'), EVAL_SIZES, { still: 5 }) / fitness(presetNet('active'))).toBeLessThan(0.01);
  });
});

describe('the presets of the lab', () => {
  it('each decodes its stored genome and is named with its fitness; the lab opens on the first, the passive agent', () => {
    expect(infodynAgent.presets).toHaveLength(infoPresets.length);
    infoPresets.forEach((p, k) => {
      const shown = infodynAgent.presets[k];
      expect(shown.params()).toEqual({ net: decode(p.genome), trial: { cue: 40, probe: 30 } });
      expect(shown.name).toBe(`${p.name} (${p.fitness.toFixed(3)})`);
      expect(presetNet(p.id)).toEqual(decode(p.genome));
    });
    expect(infodynAgent.defaultParams()).toEqual({ net: presetNet('passive'), trial: { cue: 40, probe: 30 } });
    expect(() => presetNet('nobody')).toThrow();
  });
});
