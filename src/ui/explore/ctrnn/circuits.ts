// Small helpers for building the explorable's circuits.

import type { CTRNNParams } from '../../../sim/core/ctrnn';

export function twoNeuron(p: { w11: number; w12: number; w21: number; w22: number; th1: number; th2: number; tau1?: number; tau2?: number }): CTRNNParams {
  // weights[from * 2 + to]: w12 is the weight from neuron 1 to neuron 2
  return { size: 2, taus: [p.tau1 ?? 1, p.tau2 ?? 1], biases: [p.th1, p.th2], gains: [1, 1], weights: [p.w11, p.w12, p.w21, p.w22] };
}

/** Center-crossing biases (Beer 1995): theta_i = -(sum of weights into i) / 2. */
export function centerCrossing(c: CTRNNParams): CTRNNParams {
  const n = c.size;
  const biases = Array.from({ length: n }, (_, i) => { let s = 0; for (let j = 0; j < n; j++) s += c.weights[j * n + i]; return -s / 2; });
  return { ...c, biases };
}

/** The opening circuit: rests below a steady drive of about 1, oscillates above it, fastest near 2.5 (see tests). */
export const DRIVEN_OSCILLATOR = twoNeuron({ w11: 7, w12: -5, w21: 5, w22: 7, th1: -8.5, th2: -3.5 });
