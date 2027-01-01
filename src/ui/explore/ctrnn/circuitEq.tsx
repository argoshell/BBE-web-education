// The two equations of a two-neuron circuit as live terms (one row per neuron), and where each term is in a figure
// that has a phase plane and a circuit diagram. Used by the CTRNN page and the pages that build on it.

import type { ReactNode } from 'react';
import { circuitTerms } from '../../../sim/analysis/neuron1d';
import { sigmoid, type CTRNNParams } from '../../../sim/core/ctrnn';
import type { EqTerm, Place } from '../Equation';
import { Sym } from '../widgets';

/** A symbol with a subscript, in the color the quantity has in the figure. */
export const sub = (s: string, n: string | number, col?: string) => <><Sym c={col}>{s}</Sym><sub>{n}</sub></>;
export const fmt = (v: number, digits = 2) => v.toFixed(digits).replace('-', '−');

export interface CircuitEq {
  circuit: CTRNNParams;
  /** The states now. */
  y: ArrayLike<number>;
  colors: [string, string];
  /** Underline the terms that connect the neurons. */
  markCross?: boolean;
  /** Where the figure shows a time constant, to finish "Neuron 1's time constant: …". */
  tauWhere?: ReactNode;
}

/** tau_i dy_i/dt = -y_i + w_ii o_i + w_ji o_j for neuron i (0 or 1). Term ids end in the neuron's number: tau1, rate1, leak1, self1, cross1. */
export function neuronRow(i: 0 | 1, { circuit, y, colors: cs, markCross = false, tauWhere = 'the stretch marked in the trace' }: CircuitEq): (EqTerm | string)[] {
  const w = circuit.weights, me = i + 1, you = 2 - i, wSelf = w[i * 2 + i], wOther = w[(1 - i) * 2 + i];
  const o = [0, 1].map((k) => sigmoid(circuit.gains[k] * (y[k] + circuit.biases[k]))), t = circuitTerms(circuit, y)[i];
  return [
    { id: `tau${me}`, sym: sub('τ', me), say: `tau ${me}`, value: circuit.taus[i], about: <>Neuron {me}’s time constant: {tauWhere}. It divides everything on the other side of this equation, so it sets how fast neuron {me} follows, but not where its nullcline is. {circuit.taus[0] === circuit.taus[1] ? 'Both neurons have the same one here.' : `Neuron ${circuit.taus[0] < circuit.taus[1] ? 1 : 2} is the faster of the two.`}</> },
    { id: `rate${me}`, sym: sub('ẏ', me, cs[i]), say: `times dy${me}/dt`, value: t.rate, color: cs[i], about: <>How fast neuron {me}’s state is changing: the sum on the other side divided by τ<sub>{me}</sub>. It moves the circuit {i === 0 ? 'sideways' : 'up or down'} in the plane, as the arrow shows. Where it is 0 is neuron {me}’s nullcline, now drawn thicker.</> },
    '=',
    { id: `leak${me}`, sym: <>−{sub('y', me, cs[i])}</>, say: `minus y${me}`, value: t.leak, color: cs[i], about: <>Neuron {me}’s leak. The plane’s {i === 0 ? 'horizontal' : 'vertical'} axis shows the output this state gives: o<sub>{me}</sub> = σ({fmt(y[i])} {circuit.biases[i] < 0 ? '−' : '+'} {Math.abs(circuit.biases[i]).toFixed(2)}) = {fmt(o[i])}.</> },
    '+',
    { id: `self${me}`, sym: <>{sub('w', `${me}${me}`)} {sub('o', me, cs[i])}</>, say: `w${me}${me} times o${me}`, value: t.from[i], color: cs[i], about: wSelf === 0 ? <>What neuron {me} sends itself: nothing here, since its self-weight is 0.</> : <>What neuron {me} sends itself, through the loop in the circuit diagram: {fmt(wSelf)} × {fmt(o[i])}.</> },
    '+',
    { id: `cross${me}`, isNew: markCross, sym: <>{sub('w', `${you}${me}`)} {sub('o', you, cs[1 - i])}</>, say: `w${you}${me} times o${you}`, value: t.from[1 - i], color: cs[1 - i], about: wOther === 0 ? <>What neuron {you} sends neuron {me}. The weight is 0, so there is no connection to point at, and neuron {me} takes no notice of neuron {you}.</> : <>What neuron {you} sends neuron {me}, through the connection in the circuit diagram: {fmt(wOther)} × {fmt(o[1 - i])}. It is why neuron {me}’s fate depends on where neuron {you} is.</> },
  ];
}

/** Where a pair of outputs is drawn in the phase plane (filled in by `PhasePlane`). */
export type PlanePoint = ((o1: number, o2: number) => { el: Element | null; x: number; y: number }) | null;

/**
 * Where a term of `neuronRow` is: the rate at the state in the plane, the leak on the plane's axis, and what a
 * connection carries at that connection in the circuit diagram inside `box`. The time constant is wherever `tau` says.
 */
export function circuitPlace(id: string, { box, point, o, tau }: { box: HTMLElement | null; point: PlanePoint; o: ArrayLike<number>; tau?: (i: number) => Place }): Place {
  const i = Number(id.slice(-1)) - 1, kind = id.slice(0, -1);
  if (kind === 'tau') return tau?.(i) ?? null;
  if (kind === 'rate') return point?.(o[0], o[1]) ?? null;
  if (kind === 'leak') return point?.(i === 0 ? o[0] : 0, i === 0 ? 0 : o[1]) ?? null;
  const el = box?.querySelector(`[data-edge="${kind === 'self' ? i : 1 - i}-${i}"] [data-badge]`) ?? null, r = el?.getBoundingClientRect();
  return r ? { el, x: r.width / 2, y: r.height / 2 } : null;
}
