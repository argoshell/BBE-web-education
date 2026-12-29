// What the generic views and the evolution workers take for granted of every agent module (src/sim/agent.ts),
// checked for every module in the registry, on its default parameters and on each of its presets:
// - the channels it lists are in its recordings, and so are the channels its circuit view names for each neuron;
//   what it records without listing is only what the tables below name;
// - those neuron channels hold that neuron's state, output and input: the output is the sigmoid of the state, and
//   the states follow the equation of the view's circuit from one sample to the next (the reference is the CTRNN
//   equation itself, tau y' = -y + sum_j w_ji sigma(g_j (y_j + theta_j)) + I, written out here);
// - every gene has a label and reaches the decoded parameters, and decoded parameters can be simulated.
// A new agent has to be entered in the tables below, which say how its recording is laid out.
import { describe, expect, it } from 'vitest';
import type { AnyAgentModule, CircuitView } from '../src/sim/agent';
import { DT as PCE_STEP } from '../src/sim/agents/pce/body';
import { agentModules } from '../src/sim/agents/registry';
import { RandomState } from '../src/sim/core/random';
import type { Recording } from '../src/sim/core/recording';

type State = ReturnType<AnyAgentModule['defaultParams']>;
type EvoConfig = ReturnType<AnyAgentModule['defaultEvoConfig']>;

/** Channels that are NaN on purpose: the learner's target outside a test, and an object's offset once it has landed. */
const BLANK: Record<string, string[]> = { learning: ['target'], attention: ['relX1', 'relX2'] };

/**
 * Recorded channels that channels() does not offer as traces: what only the body views draw (objects, feet and
 * joints, the stage of a trial), and neuron inputs that are zero throughout (the oscillator has no inputs; the motor
 * neurons of the relational agent of Beer & Williams get none from the rays). Every other recorded channel is listed.
 */
const HIDDEN: Record<string, RegExp | null> = {
  walker: /^(foot|joint)[XY]$/,
  visual: /^objectX$/,
  guided: /^objectX$/,
  relcat: /^(ballX|ballY|ballSize|phase)$/,
  infodyn: /^(objY|objSize|stage|I[45])$/,
  oscillator: /^I\d+$/,
  chemotaxis: /^(forward|eval)$/,
  learning: /^(target|evalWin|phase|env)$/,
  orientation: /^(blind|(ox|oy|seen|act)1)$/,
  memory: /^(ox|oy|seen|act)1$/,
  attention: /^(blind|(ox|oy|seen|act)[12])$/,
  pce: /^(sh|ob)[12]$/,
  phototaxis: null,
  ultrastable: null,
};
/** Of those, the neuron inputs: left out because they are zero. */
const ZERO_INPUT: Record<string, RegExp> = { oscillator: /^I\d+$/, infodyn: /^I[45]$/ };

/**
 * States besides the default and the presets. The relational agent's neurons compute sigma(g y + b), which its view
 * turns into the standard sigma(g (y + b / g)): its presets all have gain 1, where that changes nothing.
 */
const MORE: Record<string, (p: State) => { name: string; p: State }[]> = {
  relcat: (p) => [{ name: 'gains from 0.8 to 1.6', p: { ...p, net: { ...p.net, gains: p.net.gains.map((_: number, i: number) => 0.8 + 0.2 * i) } } }],
};

/** States whose circuit view is null: the walker's hand-written optimal controller has no circuit. */
const noCircuit = (id: string, p: State) => id === 'walker' && p.controller === 'perfect';

/** States whose outputs are not sigma(g (y + theta)) with the view's gains: Di Paolo's proxy acting on the gains. */
const gainsMove = (id: string, p: State) => id === 'ultrastable' && p.target === 'gain';

/**
 * How each recording relates to an Euler step of the circuit. `lag`: which sample holds the external input of the
 * step from sample k to sample k + 1 (0: sample k, 1: sample k + 1, where the input is recorded after the step it
 * drove). `dt`: the step, where it is not the spacing of the recording's times. `every`: the state changed so
 * that every step is recorded. `fixed`: whether the weights stayed as the view gives them for the whole run.
 */
const STEP: Record<string, { lag: 0 | 1; dt?: number; every?: (p: State) => State; fixed?: (rec: Recording) => boolean }> = {
  walker: { lag: 1 }, visual: { lag: 1 }, relcat: { lag: 1 }, infodyn: { lag: 1 }, guided: { lag: 1 }, learning: { lag: 1 },
  orientation: { lag: 1 }, memory: { lag: 1 }, attention: { lag: 1 },
  oscillator: { lag: 1 }, // (no inputs: either would do)
  ultrastable: { lag: 0 },
  // Time is counted in steps of the perceptual-crossing world; the agents' Euler step is 0.1
  pce: { lag: 1, dt: PCE_STEP },
  // Recorded every tenth step by default
  chemotaxis: { lag: 1, every: (p) => ({ ...p, run: { ...p.run, sampleEvery: 1 } }) },
  // Recorded every fifth step by default. The view gives the initial weights, which plasticity changes: the check
  // is for runs in which every weight (recorded here as channels w<from>_<to>) stayed where it started
  phototaxis: {
    lag: 0,
    every: (p) => ({ ...p, run: { ...p.run, sampleEvery: 1, recordWeights: 'all' } }),
    fixed: (rec) => Object.entries(rec.channels).every(([key, data]) => !/^w\d+_\d+$/.test(key) || data.every((v) => v === data[0])),
  },
};

/**
 * Where an input sweep is defined: the sample whose inputs the sweep gives for the value of its channel at sample k
 * (the walker records the leg angle after the step its sensors drove), and the samples it does not describe (the
 * learner's sweep is over temperature with no food).
 */
const SWEEP: Record<string, { lag: 0 | 1; skip?: (rec: Recording, k: number) => boolean }> = {
  walker: { lag: 1 },
  learning: { lag: 0, skip: (rec, k) => rec.channels.F[k] !== 0 },
  ultrastable: { lag: 0 },
};

/** Other evolution configurations than the one the default parameters give: every branch of the genome layouts. */
const VARIANTS: Record<string, (e: EvoConfig) => EvoConfig[]> = {
  walker: (e) => [
    { ...e, spec: { ...e.spec, ranges: { ...e.spec.ranges, gain: [1, 5] } } },
    { ...e, spec: { ...e.spec, controller: 'sensor', size: 3 } },
    { ...e, spec: { controller: 'sensor', size: 4, ranges: { ...e.spec.ranges, gain: [1, 5] } } },
    { ...e, spec: { ...e.spec, controller: 'two', size: 2 } },
    { ...e, spec: { ...e.spec, controller: 'one', size: 1 } },
  ],
  oscillator: (e) => [
    { ...e, ranges: { ...e.ranges, gain: [1, 5] } },
    { ...e, centerCrossing: true },
    { ...e, size: 3, centerCrossing: true, ranges: { ...e.ranges, gain: [1, 5] } },
  ],
  visual: (e) => [{ ...e, symmetric: false }],
  relcat: (e) => [{ ...e, symmetric: true }],
  infodyn: () => [],
  guided: (e) => [{ ...e, task: 'aperture' }],
  chemotaxis: (e) => [{ ...e, mode: 'kinesis' }, { ...e, size: 8 }],
  learning: (e) => [{ ...e, mode: 'discrete', size: 3 }, { ...e, size: 4 }],
  orientation: (e) => [{ ...e, kind: 'reactive' }],
  memory: (e) => [{ ...e, task: 'diagonal' }],
  attention: (e) => [{ ...e, inter: 4 }],
  pce: (e) => [{ ...e, mode: 'pair' }, { ...e, neurons: 2 }, { ...e, mode: 'pair', neurons: 1 }],
  phototaxis: (e) => [{ ...e, gainMode: 'regulated' }, { ...e, alleles: 3 }],
  ultrastable: (e) => [{ ...e, target: 'gain' }, { ...e, evolveTauE: false }, { ...e, size: 3, constrained: 1 }],
};

const sigma = (x: number) => 1 / (1 + Math.exp(-x));
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** The default parameters and every preset of a module, each with its recording (simulated once). */
const memo = new Map<string, { name: string; p: State; rec: Recording }[]>();
function runs(id: string) {
  let out = memo.get(id);
  if (!out) {
    const m = agentModules[id];
    const first = m.defaultParams();
    out = [{ name: 'default', p: first }, ...m.presets.map((pr) => ({ name: pr.name, p: pr.params() })), ...(MORE[id]?.(first) ?? [])].map((s) => ({ ...s, rec: m.simulate(s.p) }));
    memo.set(id, out);
  }
  return out;
}

/** Every listed channel is in the recording; every recorded channel is listed or hidden, has the recording's length and holds numbers. */
function checkChannels(id: string, p: State, rec: Recording, what: string) {
  const m = agentModules[id], T = rec.t.length;
  expect(T, what).toBeGreaterThan(1);
  for (let k = 1; k < T; k++) if (!(rec.t[k] > rec.t[k - 1])) throw new Error(`${what}: time does not increase at sample ${k}`);
  const specs = m.channels(p);
  expect(new Set(specs.map((c) => c.key)).size, `${what}: a channel listed twice`).toBe(specs.length);
  for (const c of specs) {
    expect(Object.keys(rec.channels), `${what}: channels() lists ${c.key}`).toContain(c.key);
    expect(c.label.length, `${what}: label of ${c.key}`).toBeGreaterThan(0);
    expect(c.group.length, `${what}: group of ${c.key}`).toBeGreaterThan(0);
    if (c.range) expect(c.range[1], `${what}: display range of ${c.key}`).toBeGreaterThan(c.range[0]);
  }
  const listed = new Set(specs.map((c) => c.key));
  for (const [key, data] of Object.entries(rec.channels)) {
    expect(listed.has(key), `${what}: ${key} is recorded and ${listed.has(key) ? 'listed, but named in HIDDEN' : 'neither listed nor named in HIDDEN'}`).toBe(!HIDDEN[id]?.test(key));
    expect(data.length, `${what}: length of ${key}`).toBe(T);
    if (!BLANK[id]?.includes(key)) expect(data.findIndex((v) => !Number.isFinite(v)), `${what}: first sample of ${key} that is not a number`).toBe(-1);
  }
}

/** The three channels the view names for each neuron are in the recording, and no two of them are the same. */
function neuronKeys(cv: CircuitView, rec: Recording, what: string): string[] {
  const keys = range(cv.circuit.size).flatMap((i) => [cv.outputKey(i), cv.stateKey(i), cv.inputKey(i)]);
  for (const k of keys) expect(Object.keys(rec.channels), `${what}: the circuit view names ${k}`).toContain(k);
  expect(new Set(keys).size, `${what}: neuron channels named twice`).toBe(keys.length);
  return keys;
}

describe.each(Object.keys(agentModules))('agent module %s', (id) => {
  const m = agentModules[id];

  it('is registered under its own id and has a row in every table of this file', () => {
    expect(m.id).toBe(id);
    expect(Object.keys(STEP)).toContain(id);
    expect(Object.keys(VARIANTS)).toContain(id);
    expect(Object.keys(HIDDEN)).toContain(id);
    // (an input sweep, where a module has one, needs a row too)
    expect(id in SWEEP).toBe(runs(id).some((s) => !!m.inputSweep?.(s.p)));
  });

  it('records every channel it lists, each as long as the recording and filled with numbers', () => {
    for (const { name, p, rec } of runs(id)) checkChannels(id, p, rec, name);
  });

  it('names, for each neuron of its circuit view, recorded channels that it also lists, with the output the sigmoid of the state', () => {
    for (const { name, p, rec } of runs(id)) {
      const cv = m.circuitView(p);
      expect(cv === null, `${name}: circuit view`).toBe(noCircuit(id, p));
      if (!cv) continue;
      const c = cv.circuit, n = c.size;
      expect([c.taus.length, c.biases.length, c.gains.length, c.weights.length], name).toEqual([n, n, n, n * n]);
      for (const v of [...c.taus, ...c.biases, ...c.gains, ...c.weights]) expect(Number.isFinite(v), name).toBe(true);
      for (const tau of c.taus) expect(tau, name).toBeGreaterThan(0);
      // (checkChannels has made sure that each is listed, or hidden; a hidden input is one that stays at zero)
      for (const key of neuronKeys(cv, rec, name))
        if (ZERO_INPUT[id]?.test(key)) expect(rec.channels[key].every((v) => v === 0), `${name}: ${key} is left out of channels() though it is not zero`).toBe(true);
        else expect(HIDDEN[id]?.test(key) ?? false, `${name}: channels() lists ${key}`).toBe(false);
      if (!gainsMove(id, p)) for (let i = 0; i < n; i++) {
        const o = rec.channels[cv.outputKey(i)], y = rec.channels[cv.stateKey(i)];
        let worst = 0;
        for (let k = 0; k < o.length; k++) worst = Math.max(worst, Math.abs(o[k] - sigma(c.gains[i] * (y[k] + c.biases[i]))));
        expect(worst, `${name}: output of neuron ${i + 1} against the sigmoid of its state`).toBeLessThan(1e-12);
      }
      // Names tell the neurons apart; a color slot (1-8, or 0 for the muted color) stands for one neuron only
      const names = range(n).map((i) => cv.name?.(i) ?? `n${i + 1}`), slots = range(n).map((i) => cv.colorSlot?.(i) ?? i + 1);
      expect(new Set(names).size, `${name}: names ${names.join(' ')}`).toBe(n);
      for (const s of slots) expect(Number.isInteger(s) && s >= 0 && s <= 8, `${name}: color slot ${s}`).toBe(true);
      const colored = slots.filter((s) => s !== 0);
      expect(new Set(colored).size, `${name}: color slots ${slots.join(' ')}`).toBe(colored.length);
    }
  });

  it('records states that follow the circuit of its view, with the recorded inputs, from each sample to the next', () => {
    const { lag, dt, every, fixed } = STEP[id];
    let checked = 0;
    for (const s of runs(id)) {
      const p = every ? every(s.p) : s.p, cv = m.circuitView(p);
      if (!cv) continue;
      const rec = every ? m.simulate(p) : s.rec;
      if (fixed && !fixed(rec)) continue;
      const c = cv.circuit, n = c.size, T = rec.t.length, h = dt ?? rec.t[1] - rec.t[0];
      const o = range(n).map((i) => rec.channels[cv.outputKey(i)]);
      for (let i = 0; i < n; i++) {
        const y = rec.channels[cv.stateKey(i)], I = rec.channels[cv.inputKey(i)];
        let worst = 0, at = -1;
        for (let k = 0; k + 1 < T; k++) {
          let input = I[k + lag];
          for (let j = 0; j < n; j++) input += c.weights[j * n + i] * o[j][k];
          const err = Math.abs(y[k] + (h / c.taus[i]) * (input - y[k]) - y[k + 1]) / Math.max(1, Math.abs(y[k + 1]));
          if (err > worst) { worst = err; at = k; }
        }
        expect(worst, `${s.name}: neuron ${i + 1}, step from sample ${at}`).toBeLessThan(1e-12);
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('gives, where it has an input sweep, the inputs that were recorded with each value of the swept channel', () => {
    for (const { name, p, rec } of runs(id)) {
      const sweep = m.inputSweep?.(p), cv = m.circuitView(p);
      if (!sweep || !cv) continue;
      const { lag, skip } = SWEEP[id], n = cv.circuit.size, T = rec.t.length;
      expect(Object.keys(rec.channels), `${name}: sweep channel`).toContain(sweep.channel);
      expect(sweep.range[1], name).toBeGreaterThan(sweep.range[0]);
      const value = rec.channels[sweep.channel];
      let worst = 0, compared = 0;
      for (let k = 0; k + lag < T; k++) {
        if (skip?.(rec, k)) continue;
        const inputs = sweep.inputs(value[k]);
        expect(inputs).toHaveLength(n);
        for (let i = 0; i < n; i++) worst = Math.max(worst, Math.abs(inputs[i] - rec.channels[cv.inputKey(i)][k + lag]));
        compared++;
      }
      expect(compared, name).toBeGreaterThan(T / 2);
      expect(worst, name).toBeLessThan(1e-12);
      // (the channel varies during the run, so a sweep that ignored its argument would not pass)
      expect(Math.max(...value) - Math.min(...value), name).toBeGreaterThan(0.1);
    }
  });

  it('labels every gene, decodes every gene, and decodes genomes into parameters it can simulate', () => {
    // The configuration of the default parameters and of each preset, and the variants above
    const configs: [string, EvoConfig][] = [];
    const seen = new Set<string>();
    const add = (name: string, e: EvoConfig) => { const key = JSON.stringify(e); if (!seen.has(key)) { seen.add(key); configs.push([name, e]); } };
    const first = m.defaultEvoConfig(m.defaultParams());
    add('default', first);
    VARIANTS[id](first).forEach((e, k) => add(`variant ${k + 1}`, e));
    for (const pr of m.presets) add(pr.name, m.defaultEvoConfig(pr.params()));
    expect(configs.length).toBeGreaterThan(VARIANTS[id](first).length);

    const rs = new RandomState(20261229);
    for (const [name, e] of configs) {
      const size = m.genomeSize(e), labels = m.genomeLabels(e);
      expect(Number.isInteger(size) && size > 0, `${name}: genome size ${size}`).toBe(true);
      expect(labels, `${name}: one label per gene`).toHaveLength(size);
      expect(new Set(labels).size, `${name}: labels that differ`).toBe(size);
      for (const label of labels) expect(label.length, name).toBeGreaterThan(0);

      // A genome inside the search range [-1, 1], and each gene in turn moved by 0.7 (more than a third of the range,
      // so also to another allele of the phototaxis robot's rule genes, which cut it into 3 or 4 intervals): the
      // decoded parameters change every time
      const genome = Float64Array.from({ length: size }, () => rs.uniformRandom(-0.9, 0.9));
      const decoded = JSON.stringify(plain(m.decode(genome, e)));
      expect(JSON.stringify(plain(m.decode(genome, e))), `${name}: decoding twice`).toBe(decoded);
      const unread: string[] = [];
      for (let k = 0; k < size; k++) {
        const moved = genome.slice();
        moved[k] += genome[k] > 0 ? -0.7 : 0.7;
        if (JSON.stringify(plain(m.decode(moved, e))) === decoded) unread.push(labels[k]);
      }
      expect(unread, `${name}: genes that decode ignores`).toEqual([]);

      // The random genome and the corners and middle of the range simulate, with every channel and neuron key in place
      for (const [which, g] of [['random', genome], ['all 0', new Float64Array(size)], ['all 1', new Float64Array(size).fill(1)], ['all -1', new Float64Array(size).fill(-1)]] as const) {
        const p = m.decode(g, e), rec = m.simulate(p), what = `${name}, genome ${which}`;
        checkChannels(id, p, rec, what);
        const cv = m.circuitView(p);
        expect(cv === null, what).toBe(noCircuit(id, p));
        if (cv) neuronKeys(cv, rec, what);
      }
    }
  });
});

/** Typed arrays as plain arrays, so that JSON.stringify compares their contents. */
function plain(v: unknown): unknown {
  if (ArrayBuffer.isView(v)) return Array.from(v as unknown as ArrayLike<number>);
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return v;
}
