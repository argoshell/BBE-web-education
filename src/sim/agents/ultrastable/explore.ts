// What the ultrastability explorable draws for a circuit (Izquierdo, Aguilera & Beer 2013): the nullclines of the
// two constrained neurons in their output square at any value of the proxy, and, computed once in a worker, the
// equilibria on a grid of proxy values, the basins of the adapted portrait and the exploratory cycle.

import { basinGrid, equilibriaAt, limitCycleAt } from './analysis';
import { clampedCircuit, regionOf, type UltrastableCircuit } from './model';

const logit = (o: number) => Math.log(o / (1 - o));

/** Outputs at which the nullclines are sampled: dense near 0 and 1, where they bend most. */
const SAMPLES = Array.from({ length: 161 }, (_, k) => 1 / (1 + Math.exp(-(-9 + (18 * k) / 160))));

/**
 * The nullclines of constrained neurons 1 and 2 in the (o1, o2) square with the proxy at E and every other neuron's
 * output held at `others`. In output coordinates they are explicit curves: neuron i is at rest where
 * logit(o_i) / g_i - theta_i = w_ii o_i + w_ji o_j + X_i (X_i being its input from the proxy and the other neurons),
 * so o_j is a function of o_i. Points outside the square are kept: the caller clips.
 */
export function outputNullclines(c: UltrastableCircuit, E: number, others: ArrayLike<number> = []): [[number, number][], [number, number][]] {
  const { circuit: k, inputs } = clampedCircuit(c, E), n = k.size, w = (from: number, to: number) => k.weights[from * n + to];
  const extra = [0, 1].map((i) => { let x = inputs[i]; for (let m = 2; m < n; m++) x += w(m, i) * (others[m - 2] ?? 0); return x; });
  const curve = (i: number, j: number): [number, number][] => SAMPLES.map((oi) => {
    const oj = (logit(oi) / k.gains[i] - k.biases[i] - w(i, i) * oi - extra[i]) / w(j, i);
    return i === 0 ? [oi, oj] : [oj, oi];
  });
  return [curve(0, 1), curve(1, 0)];
}

export interface PortraitPoint {
  /** Outputs of every neuron. */
  o: number[];
  stable: boolean;
  saddle: boolean;
  /** Environment (0-based) whose adapted region holds the constrained outputs, or -1. */
  region: number;
}

export interface Portraits {
  /** Proxy values E = k * step, k = 0 .. 1 / step. */
  step: number;
  /** Equilibria at each of those proxy values. */
  eq: PortraitPoint[][];
  /** Basins of the adapted portrait (E = 0) in the output square, for two-neuron circuits; -1 = no attractor. */
  basins: { res: number; labels: Int8Array; regions: number[] } | null;
  /** The exploratory cycle with the proxy at 1 (outputs around one period), or null if there is none. */
  cycle: number[][] | null;
}

/** Everything the page draws for one circuit that is too slow to compute while the reader waits (about a second). */
export function portraits(c: UltrastableCircuit, step = 0.02): Portraits {
  const count = Math.round(1 / step);
  const eq = Array.from({ length: count + 1 }, (_, k) => equilibriaAt(c, k * step).map((p): PortraitPoint => ({
    o: p.outputs, stable: p.stability === 'stable', saddle: p.stability === 'saddle', region: regionOf(p.outputs, c.constrained),
  })));
  let basins: Portraits['basins'] = null;
  if (c.circuit.size === 2) {
    const b = basinGrid(c, { E: 0, res: 64 });
    basins = { res: b.res, labels: b.labels, regions: b.attractors.map((a) => a.region) };
  }
  return { step, eq, basins, cycle: limitCycleAt(c, 1)?.outputs ?? null };
}
