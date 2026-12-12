// Circuits for the ultrastability task: the ones evolved here (./evolved.json, written by
// scripts/evolve-ultrastable.ts) and the paper's own, read off its figures.

import type { UltrastableCircuit } from './model';
import evolved from './evolved.json';

export interface UltrastablePreset {
  id: string;
  name: string;
  description: string;
  circuit: UltrastableCircuit;
  /** For evolved circuits: the seed and settings of the run, and the command that reproduces it. */
  seed?: number;
  command?: string;
  /** Stage-1 fitness (the fixed cycle) and the worst eq.-2 score over all ordered transitions, at dt = 0.1. */
  fitness?: { stage1: number; stage2?: number; worstTransition?: number };
}

/**
 * The paper's best two-neuron circuit, reconstructed from the vector graphics of its Figures 3 and 4 (not from
 * a table: the paper prints no parameters). Weights, biases and proxy weights are least-squares fits of
 * logit(o_i) = w_ii o_i + w_ji o_j + theta_i + gw_i E to the nullclines drawn for E = 0 and E = 1 (residuals
 * below 0.003); the three time constants are fitted to the traces of Figure 3 (rms error 0.014 over its 1000 time
 * units, with forward Euler at 0.1). gw_1 = 4.33 lies outside the [-0.5, 0.5] the text gives for gw (see
 * RangeReading in ./index).
 */
export const paperFigure4: UltrastableCircuit = {
  circuit: { size: 2, taus: [7.5, 7.03], biases: [-8.99, -2.904], gains: [1, 1], weights: [6.62, -2.05, 5.97, 7.485] },
  constrained: 2,
  target: 'input',
  proxyWeights: [4.33, 0.309],
  tauE: 8.14,
};

/**
 * The paper's two-neuron circuit with the proxy on the gains, reconstructed from its Figure 10: weights and biases
 * from the nullclines of the adapted portrait, the gain weights from those of the unadapted one (the gains at
 * E = 1 are 0.500 and 0.515). The limit cycle drawn there fixes the ratio of the time constants (tau_2 / tau_1 =
 * 3.0 reproduces it to 0.001); their scale and the proxy's time constant cannot be read off a phase portrait and
 * are chosen here: the smallest time constants in the paper's range, and a proxy twice as slow as the faster
 * neuron (every ordered transition succeeds for tau_E up to about twice tau_1, and stops succeeding beyond).
 */
export const paperFigure10: UltrastableCircuit = {
  circuit: { size: 2, taus: [1, 3], biases: [-6.543, -3.222], gains: [1, 1], weights: [9.896, -3.066, 3.062, 9.998] },
  constrained: 2,
  target: 'gain',
  proxyWeights: [-0.4997, -0.485],
  tauE: 2,
};

export const evolvedPresets = evolved as unknown as UltrastablePreset[];

const byId = (id: string, fallback: UltrastableCircuit): UltrastableCircuit => evolvedPresets.find((p) => p.id === id)?.circuit ?? fallback;

export const presetCircuits = {
  /** Evolved 2C2N circuit (proxy on the inputs) of the kind the paper describes: three attractors, adapts to three of the four environments. */
  twoNeuron: byId('2c2n', paperFigure4),
  /** Evolved 2C2N circuit that scores high on the 200-time-unit task by slow transients instead of attractors. */
  transient: byId('2c2n-transient', paperFigure4),
  /** Evolved 2C3N circuit that adapts to all four environments in any order. */
  threeNeuron: byId('2c3n', paperFigure4),
  /** Evolved 2C2N circuit with the proxy on the gains that reaches all four environments. */
  gain: byId('2c2n-gain', paperFigure10),
  paperFigure4,
  paperFigure10,
};

export const ultrastablePresets: UltrastablePreset[] = [
  ...evolvedPresets,
  { id: 'paper-fig4', name: 'Paper: two-neuron circuit of Figures 3-6', description: 'Read off the nullclines and traces of the paper\'s figures: three attractors at rest, a limit cycle when unadapted.', circuit: paperFigure4 },
  { id: 'paper-fig10', name: 'Paper: gain-modulated circuit of Figure 10', description: 'Read off the nullclines of the paper\'s figure; time constants partly chosen. Four attractors at rest, a limit cycle when unadapted.', circuit: paperFigure10 },
];
