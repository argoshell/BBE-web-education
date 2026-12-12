// The ultrastability task of Izquierdo, Aguilera & Beer (2013) as an agent of the site: parameters, simulation
// to named channels, genome and fitness. The model is in ./model, the dynamical analyses in ./analysis, the
// circuits in ./presets. Built from the paper alone (no code was published); see docs/PLAN.md for the gaps.

import type { AgentModule } from '../../agent';
import type { RandomState } from '../../core/random';
import type { ChannelSpec, Recording } from '../../core/recording';
import { inverseMapSearchParameter, mapSearchParameter } from '../../core/tsearch';
import {
  attractorFitness, combinedFitness, coverageFitness, cycleSequence, defaultAttractorOptions, defaultTrial, envCount, cornerDistance,
  runTrial, stage1Fitness, stage2Fitness, stepsIn, trialFitness, UltrastableNet,
  type ProxyTarget, type SegmentResult, type TrialOptions, type UltrastableCircuit,
} from './model';
import { presetCircuits, ultrastablePresets } from './presets';

export * from './model';
export { presetCircuits, ultrastablePresets, type UltrastablePreset } from './presets';

// ------------------------------------------------------------------ simulation

export interface UltrastableState extends UltrastableCircuit {
  /** Environments of the trial in order, 0-based (0 is the paper's environment 1). Each lasts trial.envDuration. */
  sequence: number[];
  trial: TrialOptions;
}

/** The trial's per-environment results ride along with the recording (plain data, structured-cloneable). */
export interface UltrastableRecording extends Recording {
  segments?: SegmentResult[];
}

export function neuronName(i: number, constrained: number): string {
  return i < constrained ? `o${i + 1}` : `u${i + 1}`;
}

function channelKeys(n: number): string[] {
  const keys = ['E', 'env', 'adapted', 'distance'];
  for (let i = 1; i <= n; i++) keys.push(`o${i}`, `y${i}`, `I${i}`, `g${i}`);
  return keys;
}

/**
 * One trial over state.sequence. Channels: every neuron's output o, state y, external input I and gain g; the
 * proxy E; `env`, the environment in force (1-based, as the paper labels them); `adapted` (1 while the constrained
 * outputs are within 0.49 of the environment's corner); `distance` to that corner. Sample k is the state at
 * t[k] under the environment in force up to t[k]: the sample at a change of environment still belongs to the old
 * one, and environment j (0-based position in the sequence) covers samples j * steps + 1 .. (j + 1) * steps.
 */
export function simulateUltrastable(s: UltrastableState): UltrastableRecording {
  const n = s.circuit.size, steps = stepsIn(s.trial.envDuration, s.trial.dt), samples = s.sequence.length * steps + 1;
  const t = new Float64Array(samples), channels: Record<string, Float64Array> = {};
  for (const k of channelKeys(n)) channels[k] = new Float64Array(samples);
  const o: Float64Array[] = [], y: Float64Array[] = [], I: Float64Array[] = [], g: Float64Array[] = [];
  for (let i = 0; i < n; i++) { o.push(channels[`o${i + 1}`]); y.push(channels[`y${i + 1}`]); I.push(channels[`I${i + 1}`]); g.push(channels[`g${i + 1}`]); }
  let k = 0;
  const put = (net: UltrastableNet, time: number) => {
    t[k] = time;
    channels.E[k] = net.E;
    channels.env[k] = net.env + 1;
    channels.adapted[k] = 1 - net.a;
    channels.distance[k] = cornerDistance(net.o, net.env, net.constrained);
    for (let i = 0; i < n; i++) { o[i][k] = net.o[i]; y[i][k] = net.y[i]; I[i][k] = net.inputs[i]; g[i][k] = net.gains[i]; }
    k++;
  };
  const segments = runTrial(s, s.sequence, s.trial, put);
  const adapted = segments.filter((r, i) => (i > 0 || segments.length === 1) && r.adaptedAtEnd).length;
  const out: UltrastableRecording = { t, channels, summary: { fitness: trialFitness(segments), adaptedEnvironments: adapted, changes: Math.max(1, segments.length - 1) } };
  out.segments = segments;
  return out;
}

// ------------------------------------------------------------------ genome

export interface UltrastableRanges {
  tau: [number, number];
  /** Range of the proxy's time constant when it is evolved. */
  tauE: [number, number];
  weight: [number, number];
  /** Self-weights w_ii (the same as `weight` except in the mechanistic-fitness experiments). */
  selfWeight: [number, number];
  bias: [number, number];
  /** Proxy weights: gw_i onto the inputs or sw_i onto the gains, whichever the configuration uses. */
  proxy: [number, number];
}

/**
 * Which ranges the proxy weights get. The paper's text writes I_i = gw_i E and g_i = g_i + sw_i E, with gw_i in
 * [-0.5, 0.5] and sw_i in [-10, 10]. Its figures say the opposite: the nullclines of Figure 4 shift by 4.33 and
 * 0.31 between E = 0 and E = 1 (Figure 5 draws the same path), Figure 9's path has input weights near -3.8 and
 * 2.8, and the gains of Figure 10 change by -0.50 and -0.49 (one of them at the bound). Read as "sensor weight" and
 * "gain weight", the two symbols are swapped in the text's equations. 'figures' therefore gives the input weights
 * [-10, 10] and the gain weights [-0.5, 0.5]; 'text' follows the text. Evolution agrees with the figures for the
 * gains: with gain weights in [-10, 10] the best of ten runs reached 75%, against nine of twenty above 98% with
 * [-0.5, 0.5] (docs/PLAN.md).
 */
export type RangeReading = 'figures' | 'text';

export function rangesFor(target: ProxyTarget, reading: RangeReading = 'figures'): UltrastableRanges {
  const wide: [number, number] = [-10, 10], narrow: [number, number] = [-0.5, 0.5];
  const proxy = (target === 'input') === (reading === 'figures') ? wide : narrow;
  return { tau: [1, 10], tauE: [1, 10], weight: [-10, 10], selfWeight: [-10, 10], bias: [-10, 10], proxy };
}

/**
 * Ranges of the mechanistic-fitness experiments: "w_ji, theta_j, and sw_i [-50, 50], and w_ii [4, 50]". Those
 * experiments let the proxy act on the inputs only, so the widened "sw_i" is read as the proxy's input weights
 * (the same swap of names as in RangeReading 'figures'); under 'text' they keep [-0.5, 0.5].
 */
export function mechanisticRanges(reading: RangeReading = 'figures'): UltrastableRanges {
  return { tau: [1, 10], tauE: [1, 10], weight: [-50, 50], selfWeight: [4, 50], bias: [-50, 50], proxy: reading === 'figures' ? [-50, 50] : [-0.5, 0.5] };
}

/** behavior: eq. 2 on trials; attractors: f_a; coverage: f_b; combined: f_a f_b. */
export type FitnessKind = 'behavior' | 'attractors' | 'coverage' | 'combined';

export interface UltrastableEvoConfig {
  /** N neurons, the first `constrained` of them constrained. */
  size: number;
  constrained: number;
  target: ProxyTarget;
  ranges: UltrastableRanges;
  /**
   * Gap: the paper writes the proxy's equation with a bare tau and gives no value. The proxy decays with a time
   * constant of about 8.1 in its Figure 3 and 8.8 in its Figure 7 (two different circuits), both inside the neurons'
   * [1, 10], so by default it is evolved in ranges.tauE; otherwise it is fixed at `tauE`.
   */
  evolveTauE: boolean;
  tauE: number;
  fitness: FitnessKind;
  /** Incremental evolution: 1 = the fixed cycle of environments, 2 = random sequences. */
  stage: 1 | 2;
  /** Stage 2: random sequences per evaluation, and changes of environment in each. */
  trials: number;
  transitions: number;
  trial: TrialOptions;
  /**
   * Not in the paper (1 = off, the default). Evolution on 200-time-unit environments often finds circuits that
   * only linger in an adapted region for those 200 time units (a slow passage next to a saddle-node bifurcation)
   * instead of resting on an attractor there. With holdFactor h > 1 the behavioral fitness is the lower of eq. 2
   * with the paper's environments and eq. 2 with environments h times longer, which such circuits fail.
   */
  holdFactor: number;
}

export function defaultUltrastableEvo(size = 2, constrained = 2, target: ProxyTarget = 'input', reading: RangeReading = 'figures'): UltrastableEvoConfig {
  return { size, constrained, target, ranges: rangesFor(target, reading), evolveTauE: true, tauE: 8, fitness: 'behavior', stage: 1, trials: 4, transitions: 12, trial: { ...defaultTrial }, holdFactor: 1 };
}

/** Genome layout: taus[N], tauE (if evolved), biases[N], weights[N*N] (row-major by source neuron), proxy weights[N]. */
export function ultrastableGenomeSize(e: UltrastableEvoConfig): number {
  const n = e.size;
  return n * n + 3 * n + (e.evolveTauE ? 1 : 0);
}

/** Index of the first bias gene and of the first weight gene. */
function geneOffsets(e: UltrastableEvoConfig): { bias: number; weight: number } {
  const bias = e.size + (e.evolveTauE ? 1 : 0);
  return { bias, weight: bias + e.size };
}

/** "Parameters were encoded in a vector of real-values between [-1, 1] and linearly mapped to their corresponding ranges." */
export function decodeUltrastable(g: ArrayLike<number>, e: UltrastableEvoConfig): UltrastableCircuit {
  const n = e.size, r = e.ranges;
  let k = 0;
  const next = (range: [number, number]) => mapSearchParameter(g[k++], range[0], range[1]);
  const taus = Array.from({ length: n }, () => next(r.tau));
  const tauE = e.evolveTauE ? next(r.tauE) : e.tauE;
  const biases = Array.from({ length: n }, () => next(r.bias));
  const weights = Array.from({ length: n * n }, (_, q) => next(Math.floor(q / n) === q % n ? r.selfWeight : r.weight));
  const proxyWeights = Array.from({ length: n }, () => next(r.proxy));
  return { circuit: { size: n, taus, biases, gains: new Array(n).fill(1), weights }, constrained: e.constrained, target: e.target, proxyWeights, tauE };
}

/** The genome that decodes to this circuit (values outside the ranges are clipped to [-1, 1]). */
export function encodeUltrastable(c: UltrastableCircuit, e: UltrastableEvoConfig): Float64Array {
  const n = e.size, r = e.ranges, g: number[] = [];
  const put = (v: number, range: [number, number]) => g.push(Math.max(-1, Math.min(1, inverseMapSearchParameter(v, range[0], range[1]))));
  for (let i = 0; i < n; i++) put(c.circuit.taus[i], r.tau);
  if (e.evolveTauE) put(c.tauE, r.tauE);
  for (let i = 0; i < n; i++) put(c.circuit.biases[i], r.bias);
  for (let q = 0; q < n * n; q++) put(c.circuit.weights[q], Math.floor(q / n) === q % n ? r.selfWeight : r.weight);
  for (let i = 0; i < n; i++) put(c.proxyWeights[i], r.proxy);
  return Float64Array.from(g);
}

/**
 * "Populations were seeded with center-crossing networks (Mathayomchan and Beer, 2002)": overwrite the bias genes
 * of a random genome, in place, with the center-crossing biases of its weights, theta_i = -sum_j w_ji / 2 (clipped
 * to the bias range). Applied to the initial population only; biases evolve freely afterwards.
 */
export function seedCenterCrossing(g: Float64Array, e: UltrastableEvoConfig): Float64Array {
  const n = e.size, off = geneOffsets(e), c = decodeUltrastable(g, e);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += c.circuit.weights[j * n + i];
    g[off.bias + i] = Math.max(-1, Math.min(1, inverseMapSearchParameter(-s / 2, e.ranges.bias[0], e.ranges.bias[1])));
  }
  return g;
}

export function ultrastableGenomeLabels(e: UltrastableEvoConfig): string[] {
  const n = e.size, nm = (i: number) => neuronName(i, e.constrained), out: string[] = [];
  for (let i = 0; i < n; i++) out.push(`τ ${nm(i)}`);
  if (e.evolveTauE) out.push('τ E');
  for (let i = 0; i < n; i++) out.push(`θ ${nm(i)}`);
  for (let from = 0; from < n; from++) for (let to = 0; to < n; to++) out.push(`w ${nm(from)}→${nm(to)}`);
  for (let i = 0; i < n; i++) out.push(e.target === 'input' ? `E→I ${nm(i)}` : `E→g ${nm(i)}`);
  return out;
}

export function evaluateUltrastable(g: ArrayLike<number>, e: UltrastableEvoConfig, rs: RandomState): number {
  const c = decodeUltrastable(g, e);
  switch (e.fitness) {
    case 'attractors': return attractorFitness(c, { ...defaultAttractorOptions, dt: e.trial.dt, method: e.trial.method });
    case 'coverage': return coverageFitness(c, rs, e.trial.dt, e.trial.method);
    case 'combined': return combinedFitness(c, rs, e.trial.dt, e.trial.method);
    default: {
      const f = e.stage === 1 ? stage1Fitness(c, e.trial) : stage2Fitness(c, rs, e.trials, e.transitions, e.trial);
      if (!(e.holdFactor > 1)) return f;
      const long = { ...e.trial, envDuration: e.holdFactor * e.trial.envDuration };
      return Math.min(f, e.stage === 1 ? stage1Fitness(c, long) : stage2Fitness(c, rs, e.trials, e.transitions, long));
    }
  }
}

// ------------------------------------------------------------------ module

/** A circuit on the cycle of environments 1, 2, ..., 2^C, 1 (the paper's Figures 3 and 7). */
export function stateFrom(c: UltrastableCircuit, sequence = cycleSequence(c.constrained)): UltrastableState {
  return { ...structuredClone(c), sequence: [...sequence], trial: { ...defaultTrial } };
}

export const ultrastableAgent: AgentModule<UltrastableState, UltrastableEvoConfig> = {
  id: 'ultrastable',
  name: 'Ultrastability',
  citation: 'Izquierdo, Aguilera & Beer (2013) Analysis of ultrastability in small dynamical recurrent neural networks. ECAL 2013, pp. 51-58.',

  defaultParams: () => stateFrom(presetCircuits.twoNeuron),

  presets: ultrastablePresets.map((p) => ({ name: p.name, description: p.description, params: () => stateFrom(p.circuit) })),

  simulate: simulateUltrastable,

  channels: (s) => {
    const n = s.circuit.size, nm = (i: number) => neuronName(i, s.constrained);
    const out: ChannelSpec[] = [
      { key: 'E', label: 'proxy to the essential variable E', group: 'Environment', range: [0, 1] },
      { key: 'env', label: 'environment', group: 'Environment', range: [1, envCount(s.constrained)] },
      { key: 'adapted', label: 'adapted (1 - a)', group: 'Environment', range: [0, 1] },
      { key: 'distance', label: 'distance to the corner', group: 'Environment', range: [0, Math.sqrt(s.constrained)] },
    ];
    for (let i = 0; i < n; i++) out.push({ key: `o${i + 1}`, label: `${nm(i)} output`, group: 'Neuron outputs', range: [0, 1] });
    for (let i = 0; i < n; i++) out.push({ key: `y${i + 1}`, label: `${nm(i)} state`, group: 'Neuron states' });
    for (let i = 0; i < n; i++) out.push({ key: `I${i + 1}`, label: `${nm(i)} input`, group: 'Neuron inputs' });
    for (let i = 0; i < n; i++) out.push({ key: `g${i + 1}`, label: `${nm(i)} gain`, group: 'Neuron gains' });
    return out;
  },

  // The circuit at rest (E = 0); with the proxy on the gains the generic views see the gains of E = 0 only
  circuitView: (s) => ({
    circuit: s.circuit,
    outputKey: (i) => `o${i + 1}`,
    stateKey: (i) => `y${i + 1}`,
    inputKey: (i) => `I${i + 1}`,
    name: (i) => neuronName(i, s.constrained),
  }),

  inputSweep: (s) => (s.target === 'input' ? { label: 'proxy E', channel: 'E', range: [0, 1], inputs: (E) => s.proxyWeights.map((w) => w * E) } : null),

  defaultEvoConfig: (s) => ({ ...defaultUltrastableEvo(s.circuit.size, s.constrained, s.target), trial: { ...s.trial } }),
  genomeSize: ultrastableGenomeSize,
  decode: (g, e) => stateFrom(decodeUltrastable(g, e)),
  evaluate: evaluateUltrastable,
  genomeLabels: ultrastableGenomeLabels,
};
