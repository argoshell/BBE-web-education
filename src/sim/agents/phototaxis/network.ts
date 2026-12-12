// The plastic controller of Di Paolo (2000), "Homeostatic adaptation to inversion of the visual field and other
// sensorimotor disruptions" (From Animals to Animats 6, pp. 440-449), §4.2. No code was published; this follows the
// paper, and every detail the paper leaves open is marked "Choice:" here and listed in docs/PLAN.md.
//
//   tau_i dy_i/dt = -y_i + sum_j w_ji z_j + I_i,   z_j = 1 / (1 + exp(-(y_j + b_j)))
//
// Every connection i -> j has a rule in {R0, R1, R2, R3} and a rate eta_ij:
//   R0: dw_ij/dt = delta eta_ij p_j z_i z_j
//   R1: dw_ij/dt = delta eta_ij p_j (z_i - z0_ij) z_j
//   R2: dw_ij/dt = delta eta_ij p_j z_i (z_j - z0_ij)
//   R3: dw_ij/dt = 0
// p_j is the plastic facilitation of the postsynaptic neuron (Figure 2), z0_ij a threshold that depends linearly on
// the weight, delta a damping factor that keeps weights within range.
//
// This is not Beer's CTRNN class: the weights are state. Weights are stored as the repo does, row-major by source
// neuron: w[from * n + to].

/** Parameter ranges (§4.2). */
import { detExp } from '../../core/detmath';

export const TAU_RANGE: [number, number] = [0.4, 4];
export const BIAS_RANGE: [number, number] = [-3, 3];
export const WEIGHT_RANGE: [number, number] = [-8, 8];
export const ETA_RANGE: [number, number] = [-0.9, 0.9];
/** Euler step (§4.2). The paper's T = 400 is "2000 time steps". */
export const DT = 0.2;

/** Cell potential (y + b) at which facilitation starts, and at which it saturates (Figure 2). */
export const HOMEO_BOUND = 2;
export const HOMEO_SATURATION = 4;

export type Rule = 0 | 1 | 2 | 3;

/**
 * Local plastic facilitation p as a function of the cell potential x = y + b (Figure 2): zero while |x| <= 2 (firing
 * rate between 0.119 and 0.881), rising linearly to +1 at x = 4 and falling linearly to -1 at x = -4, constant beyond.
 */
export function facilitation(x: number): number {
  if (x > HOMEO_BOUND) return x >= HOMEO_SATURATION ? 1 : (x - HOMEO_BOUND) / (HOMEO_SATURATION - HOMEO_BOUND);
  if (x < -HOMEO_BOUND) return x <= -HOMEO_SATURATION ? -1 : (x + HOMEO_BOUND) / (HOMEO_SATURATION - HOMEO_BOUND);
  return 0;
}

/**
 * The damping factor delta. The paper says only "a linear damping factor that constrains change within allowed weight
 * values". Di Paolo (2003, "Organismically-inspired robotics") calls the 2000 version "positional" (it depends on the
 * weight alone, not on the direction of change) and says weights tended to get stuck at the ends of the range.
 * Choice: delta = 1 - |w| / 8, the simplest positional factor that is linear in the weight and vanishes at both
 * limits. With `knee` > 0 it is 1 up to |w| = knee * 8 and falls linearly to 0 from there (knee = 0: the default).
 */
export function damping(w: number, knee = 0): number {
  const a = Math.abs(w) / WEIGHT_RANGE[1];
  if (a >= 1) return 0;
  return a <= knee ? 1 : (1 - a) / (1 - knee);
}

/**
 * The directional damping factor of Di Paolo (2003): when the change would raise the weight, delta falls linearly from 1
 * at the bottom of the range to 0 at the top, and the other way round when it would lower it. A weight at a limit can
 * still move away from it. Not used in the 2000 paper; an option (`dampingDirectional`) for comparison.
 */
export function directionalDamping(w: number, rate: number): number {
  return rate > 0 ? (WEIGHT_RANGE[1] - w) / (WEIGHT_RANGE[1] - WEIGHT_RANGE[0]) : (w - WEIGHT_RANGE[0]) / (WEIGHT_RANGE[1] - WEIGHT_RANGE[0]);
}

/** The threshold z0 of rules R1 and R2: linear in the weight, 0 at w = -8 and 1 at w = +8. */
export function threshold(w: number): number {
  return (w - WEIGHT_RANGE[0]) / (WEIGHT_RANGE[1] - WEIGHT_RANGE[0]);
}

/** The activity factor of a rule (everything except delta, eta and p). zPre = z_i, zPost = z_j for w_ij. */
export function ruleTerm(rule: number, zPre: number, zPost: number, w: number): number {
  switch (rule) {
    case 0: return zPre * zPost;
    case 1: return (zPre - threshold(w)) * zPost;
    case 2: return zPre * (zPost - threshold(w));
    default: return 0;
  }
}

/** dw_ij/dt for one connection. */
export function weightRate(rule: number, eta: number, p: number, zPre: number, zPost: number, w: number, knee = 0): number {
  return damping(w, knee) * eta * p * ruleTerm(rule, zPre, zPost, w);
}

export interface PlasticNetParams {
  size: number;
  taus: number[];
  biases: number[];
  /** Initial (genetically specified) weights, weights[from * size + to]. */
  weights: number[];
  /** Rate of change of each connection, same indexing. */
  etas: number[];
  /** Rule (0-3) of each connection, same indexing. */
  rules: number[];
}

/** The network with its weights as state. One Euler step allocates nothing. */
export class PlasticNetwork {
  readonly n: number;
  /** Cell potentials y. */
  readonly y: Float64Array;
  /** Firing rates z = sigma(y + b), kept in step with y. */
  readonly z: Float64Array;
  /** Plastic facilitation p of each neuron, kept in step with y. */
  readonly p: Float64Array;
  /** External input I of each neuron (set by the caller before each step). */
  readonly input: Float64Array;
  /** Current weights, w[from * n + to]. */
  readonly w: Float64Array;
  readonly taus: Float64Array;
  readonly biases: Float64Array;
  readonly etas: Float64Array;
  readonly rules: Uint8Array;
  readonly w0: Float64Array;
  /** Run-time switch: false freezes every weight (the plasticity-off control). */
  plastic = true;
  /** Damping knee (0: delta = 1 - |w|/8). */
  knee = 0;
  /** Directional damping (Di Paolo 2003) in place of the positional factor. */
  directional = false;
  private readonly dy: Float64Array;

  constructor(p: PlasticNetParams) {
    const n = (this.n = p.size);
    this.y = new Float64Array(n);
    this.z = new Float64Array(n);
    this.p = new Float64Array(n);
    this.input = new Float64Array(n);
    this.dy = new Float64Array(n);
    this.w = Float64Array.from(p.weights);
    this.w0 = Float64Array.from(p.weights);
    this.taus = Float64Array.from(p.taus);
    this.biases = Float64Array.from(p.biases);
    this.etas = Float64Array.from(p.etas);
    this.rules = Uint8Array.from(p.rules);
    this.reset();
  }

  /**
   * Back to the genetic weights and the resting state.
   * Choice: every cell potential starts at 0 (the paper does not give the initial state).
   */
  reset(): void {
    this.w.set(this.w0);
    this.y.fill(0);
    this.input.fill(0);
    this.refresh();
  }

  /** Recompute z and p from y (after setting y by hand). */
  refresh(): void {
    for (let i = 0; i < this.n; i++) {
      const x = this.y[i] + this.biases[i];
      this.z[i] = 1 / (1 + detExp(-x));
      this.p[i] = facilitation(x);
    }
  }

  /** Number of neurons that are not inducing plasticity (p = 0) in the current state. */
  homeostaticCount(): number {
    let c = 0;
    for (let i = 0; i < this.n; i++) if (this.p[i] === 0) c++;
    return c;
  }

  /**
   * One Euler step of the joint system (y, w): both derivatives are taken at the current state, then both are
   * updated. (Choice: the paper says only "Euler integration with a time step of 0.2".)
   */
  step(dt: number): void {
    const n = this.n, y = this.y, z = this.z, w = this.w, p = this.p, dy = this.dy;
    for (let to = 0; to < n; to++) {
      let s = this.input[to];
      for (let from = 0; from < n; from++) s += w[from * n + to] * z[from];
      dy[to] = (s - y[to]) / this.taus[to];
    }
    if (this.plastic) {
      const etas = this.etas, rules = this.rules, knee = this.knee, directional = this.directional;
      for (let to = 0; to < n; to++) {
        const pj = p[to];
        if (pj === 0) continue;
        const zj = z[to];
        for (let from = 0; from < n; from++) {
          const k = from * n + to, rule = rules[k];
          if (rule === 3) continue;
          const wk = w[k], zi = z[from];
          const term = rule === 0 ? zi * zj : rule === 1 ? (zi - (wk + 8) / 16) * zj : zi * (zj - (wk + 8) / 16);
          let nw: number;
          if (directional) {
            const r = etas[k] * pj * term;
            nw = wk + dt * (r > 0 ? (8 - wk) / 16 : (wk + 8) / 16) * r;
          } else {
            const a = Math.abs(wk) / 8;
            if (a >= 1) continue;
            const delta = a <= knee ? 1 : (1 - a) / (1 - knee);
            nw = wk + dt * delta * etas[k] * pj * term;
          }
          // With delta vanishing at the limits a step cannot leave the range; the clamp only guards rounding
          if (nw > 8) nw = 8; else if (nw < -8) nw = -8;
          w[k] = nw;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const yi = (y[i] += dt * dy[i]);
      const x = yi + this.biases[i];
      z[i] = 1 / (1 + detExp(-x));
      p[i] = x > 2 ? (x >= 4 ? 1 : (x - 2) / 2) : x < -2 ? (x <= -4 ? -1 : (x + 2) / 2) : 0;
    }
  }
}
