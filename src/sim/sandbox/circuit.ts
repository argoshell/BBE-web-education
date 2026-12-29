// A CTRNN written out in the sandbox's model language, so that any circuit on the site (or a .ns file) can be
// opened there as equations:
//
//   tau_i y_i' = -y_i + sum_j w[j, i] sigma(g_j (y_j + theta_j)) + I_i
//
// Indices count from 1 in the text; w[from, to] as on the rest of the site.

import type { CTRNNParams } from '../core/ctrnn';

export interface CircuitTextOptions {
  title?: string;
  /** A constant input to each neuron (default 0). */
  inputs?: ArrayLike<number>;
  /** Where the states start (default: the model's own, 0). */
  start?: ArrayLike<number>;
  /** Start each state at random in this range instead. */
  randomStart?: [number, number];
  method?: 'euler' | 'rk4';
  step?: number;
  duration?: number;
  /** Lines to add at the end (more states, events). */
  extra?: string[];
  /** Notes placed under the title, each as a comment line. */
  notes?: string[];
}

/** A number as short as it can be written without changing its value. */
export function num(v: number): string {
  if (Object.is(v, -0)) return '0';
  return String(v);
}

const list = (a: ArrayLike<number>) => `[${Array.from(a, num).join(', ')}]`;

export function circuitText(c: CTRNNParams, o: CircuitTextOptions = {}): string {
  const n = c.size, lines: string[] = [];
  lines.push(`# ${o.title ?? `A circuit of ${n} neuron${n === 1 ? '' : 's'}`}`);
  for (const note of o.notes ?? []) lines.push(`# ${note}`);
  lines.push(`N = ${n}`);
  lines.push(`tau = ${list(c.taus)}`);
  lines.push(`theta = ${list(c.biases)}`);
  lines.push(`g = ${list(c.gains)}`);
  if (n === 1) lines.push(`w = [[${num(c.weights[0])}]]`);
  else {
    lines.push('# w[from, to]: one row for each sending neuron');
    lines.push('w = [');
    for (let i = 0; i < n; i++) lines.push(`  ${list(Array.from({ length: n }, (_, j) => c.weights[i * n + j]))}${i < n - 1 ? ',' : ''}`);
    lines.push(']');
  }
  lines.push(`I = ${list(o.inputs ?? new Array(n).fill(0))}`);
  lines.push('');
  lines.push('o[i] = sigma(g[i]*(y[i] + theta[i])) for i in 1..N');
  lines.push("y[i]' = (-y[i] + sum(j in 1..N, w[j, i]*o[j]) + I[i]) / tau[i] for i in 1..N");
  if (o.randomStart) lines.push(`y[i](0) = uniform(${num(o.randomStart[0])}, ${num(o.randomStart[1])}) for i in 1..N`);
  else if (o.start) lines.push(`y(0) = ${list(o.start)}`);
  if (o.extra?.length) lines.push('', ...o.extra);
  lines.push('');
  lines.push(`method ${o.method ?? 'euler'}`);
  lines.push(`step ${num(o.step ?? 0.1)}`);
  lines.push(`duration ${num(o.duration ?? 200)}`);
  return `${lines.join('\n')}\n`;
}
