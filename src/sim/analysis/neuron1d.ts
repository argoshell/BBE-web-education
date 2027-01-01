// One self-connected CTRNN neuron (gain 1), used by the CTRNN explorable:
//
//   tau dy/dt = -y + w sigma(y + theta) + I
//
// Its equilibria are the zeros of f(y) = -y + w sigma(y + theta) + I. Because sigma is in (0, 1),
// every zero lies in [I + min(0, w), I + max(0, w)], so a scan of that interval finds them all.

import { sigmoid, type CTRNNParams } from '../core/ctrnn';
import { cycleStats } from './oscillation';

export interface SelfNeuron {
  tau: number;
  w: number;
  theta: number;
  I: number;
}

export interface Equilibrium1D {
  y: number;
  stable: boolean;
}

/** tau * dy/dt (the right-hand side without the time constant). */
export function drive(p: SelfNeuron, y: number): number {
  return -y + p.w * sigmoid(y + p.theta) + p.I;
}

/** The terms of tau dy/dt = -y + w sigma(y + theta) + I at a state: their sum is the right-hand side, and `rate` is
 *  dy/dt itself. */
export function driveTerms(p: SelfNeuron, y: number): { leak: number; self: number; input: number; total: number; rate: number } {
  const leak = -y, self = p.w * sigmoid(y + p.theta), total = leak + self + p.I;
  return { leak, self, input: p.I, total, rate: total / p.tau };
}

/** The terms of tau_i dy_i/dt = -y_i + sum_j w_ji o_j + I_i for every neuron of a circuit. `from[j]` is what neuron j sends. */
export function circuitTerms(c: CTRNNParams, y: ArrayLike<number>, I: ArrayLike<number> = new Array<number>(c.size).fill(0)): { leak: number; from: number[]; input: number; total: number; rate: number }[] {
  const n = c.size, o = Array.from({ length: n }, (_, j) => sigmoid(c.gains[j] * (y[j] + c.biases[j])));
  return Array.from({ length: n }, (_, i) => {
    const from = o.map((v, j) => c.weights[j * n + i] * v), total = from.reduce((a, b) => a + b, -y[i]) + I[i];
    return { leak: -y[i], from, input: I[i], total, rate: total / c.taus[i] };
  });
}

/** Slope of drive(y): -1 + w sigma'(y + theta). Negative at a stable equilibrium. */
export function driveSlope(p: SelfNeuron, y: number): number {
  const o = sigmoid(y + p.theta);
  return -1 + p.w * o * (1 - o);
}

/** All equilibria, sorted by y, with their stability. */
export function equilibria1D(p: SelfNeuron, samples = 2000): Equilibrium1D[] {
  const lo = p.I + Math.min(0, p.w) - 1e-6, hi = p.I + Math.max(0, p.w) + 1e-6;
  const out: Equilibrium1D[] = [];
  let ya = lo, fa = drive(p, ya);
  for (let k = 1; k <= samples; k++) {
    const yb = lo + ((hi - lo) * k) / samples, fb = drive(p, yb);
    if (fa === 0) out.push({ y: ya, stable: driveSlope(p, ya) < 0 });
    else if (fa * fb < 0) {
      let a = ya, b = yb, fA = fa;
      for (let it = 0; it < 60; it++) {
        const m = 0.5 * (a + b), fm = drive(p, m);
        if (fA * fm <= 0) b = m; else { a = m; fA = fm; }
      }
      const y = 0.5 * (a + b);
      out.push({ y, stable: driveSlope(p, y) < 0 });
    }
    ya = yb; fa = fb;
  }
  return out;
}

/**
 * The curve of equilibria over the input I, parametrized by y: at an equilibrium I = y - w sigma(y + theta).
 * Points where dI/dy = 1 - w sigma' > 0 are stable. Folds (saddle-node bifurcations) are where dI/dy = 0.
 */
export function equilibriumCurve(p: Pick<SelfNeuron, 'w' | 'theta'>, yRange: [number, number], n = 400): { I: number; y: number; stable: boolean }[] {
  const out: { I: number; y: number; stable: boolean }[] = [];
  for (let k = 0; k <= n; k++) {
    const y = yRange[0] + ((yRange[1] - yRange[0]) * k) / n;
    const o = sigmoid(y + p.theta);
    out.push({ I: y - p.w * o, y, stable: 1 - p.w * o * (1 - o) > 0 });
  }
  return out;
}

/** Input values of the folds (where the neuron jumps), if the neuron is bistable for some input (w > 4). */
export function foldInputs(p: Pick<SelfNeuron, 'w' | 'theta'>): [number, number] | null {
  if (p.w <= 4) return null;
  // sigma'(x) = 1/w at sigma(x) = (1 +- sqrt(1 - 4/w)) / 2
  const r = Math.sqrt(1 - 4 / p.w);
  const xs = [(1 - r) / 2, (1 + r) / 2].map((o) => Math.log(o / (1 - o)));
  const Is = xs.map((x) => { const y = x - p.theta; return y - p.w * sigmoid(x); });
  return [Math.min(...Is), Math.max(...Is)];
}

/** Exact step response of a neuron without self-connection, starting from y0: y(t) = I + (y0 - I) e^{-t/tau}. */
export function leakyResponse(tau: number, I: number, y0: number, t: number): number {
  return I + (y0 - I) * Math.exp(-t / tau);
}

/** Simulate a circuit (Euler, as the lab does) and return the period of neuron 0's output, or NaN if it settles. */
export function circuitPeriod(c: CTRNNParams, opts: { T?: number; transient?: number; dt?: number; y0?: number[] } = {}): number {
  const T = opts.T ?? 150, transient = opts.transient ?? 50, dt = opts.dt ?? 0.01;
  const n = c.size, y = Float64Array.from(opts.y0 ?? new Array(n).fill(0)), o = new Float64Array(n);
  const t: number[] = [], x: number[] = [];
  const out = () => { for (let i = 0; i < n; i++) o[i] = sigmoid(c.gains[i] * (y[i] + c.biases[i])); };
  out();
  const steps = Math.round(T / dt);
  for (let s = 0; s <= steps; s++) {
    if (s * dt >= transient) { t.push(s * dt); x.push(o[0]); }
    for (let i = 0; i < n; i++) {
      let input = 0;
      for (let j = 0; j < n; j++) input += c.weights[j * n + i] * o[j];
      y[i] += (dt / c.taus[i]) * (input - y[i]);
    }
    out();
  }
  return cycleStats(t, x).period;
}


/**
 * A self-connected neuron stepped with Euler steps of size h (in units of its time constant, tau = 1). With
 * h = 1 this is exactly a discrete-time recurrent network: y <- w sigma(y + theta) + I.
 * Returns the states at each step, starting from y0.
 */
export function steppedStates(p: Pick<SelfNeuron, 'w' | 'theta' | 'I'>, h: number, y0: number, steps: number): number[] {
  const out = [y0];
  let y = y0;
  for (let k = 0; k < steps; k++) { y += h * (-y + p.w * sigmoid(y + p.theta) + p.I); out.push(y); }
  return out;
}

/** The same steps as outputs. */
export function steppedOutputs(p: Pick<SelfNeuron, 'w' | 'theta' | 'I'>, h: number, y0: number, steps: number): number[] {
  return steppedStates(p, h, y0, steps).map((y) => sigmoid(y + p.theta));
}

/** One such step as a mixture: what is kept of the old state, (1 - h) y, and what is taken from the input, h (w o + I). */
export function stepTerms(p: Pick<SelfNeuron, 'w' | 'theta' | 'I'>, h: number, y: number): { keep: number; take: number; next: number } {
  const keep = (1 - h) * y, take = h * (p.w * sigmoid(y + p.theta) + p.I);
  return { keep, take, next: keep + take };
}

/**
 * Step size above which a self-inhibiting neuron at its center-crossing bias (theta = -w/2, I = 0) flips back and
 * forth every step instead of settling: the Euler map's slope at the equilibrium, 1 + h(w/4 - 1), passes -1.
 * Infinite for w >= 4 (no flipping). In continuous time (h -> 0) it never flips.
 */
export function flipStep(w: number): number {
  return w < 4 ? 2 / (1 - w / 4) : Infinity;
}

export interface PushedRun {
  t: number[];
  /** State, and the input at each moment. */
  y: number[];
  I: number[];
  /** Where the neuron would end if the input stayed as it is now. */
  target: number[];
}

/**
 * The neuron starts at its lowest resting state for the input `p.I`, gets `push` more input from time `on` for a time
 * `length`, then goes back to `p.I`. `target` is the stable equilibrium it is heading for at each moment.
 */
export function pushedNeuron(p: SelfNeuron, push: number, length: number, on = 2, T = 24, dt = 0.02): PushedRun {
  const rest = equilibria1D(p), held = { ...p, I: p.I + push }, pushed = equilibria1D(held);
  const heading = (eq: Equilibrium1D[], q: SelfNeuron, y: number) => {
    const up = drive(q, y) > 0, stable = eq.filter((e) => e.stable);
    const ahead = stable.filter((e) => (up ? e.y >= y : e.y <= y));
    return ahead.length ? (up ? ahead[0] : ahead[ahead.length - 1]).y : stable.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a)).y;
  };
  const out: PushedRun = { t: [], y: [], I: [], target: [] };
  let y = rest[0].y;
  for (let k = 0; k <= Math.round(T / dt); k++) {
    const t = k * dt, isOn = t >= on - 1e-9 && t < on + length - 1e-9, q = isOn ? held : p;
    out.t.push(t); out.y.push(y); out.I.push(q.I); out.target.push(heading(isOn ? pushed : rest, q, y));
    y += (dt / p.tau) * drive(q, y);
  }
  return out;
}

/** The shortest push of this strength after which the neuron stays switched on, or Infinity. */
export function shortestPush(p: SelfNeuron, push: number, longest = 100, dt = 0.02): number {
  const eq = equilibria1D(p);
  if (eq.length < 3) return Infinity;
  const held = { ...p, I: p.I + push };
  let y = eq[0].y;
  for (let k = 1; k * dt <= longest; k++) { y += (dt / p.tau) * drive(held, y); if (y > eq[1].y) return k * dt; }
  return Infinity;
}
