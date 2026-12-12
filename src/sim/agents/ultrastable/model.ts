// Ultrastability in small CTRNNs: Izquierdo, Aguilera & Beer (2013), "Analysis of Ultrastability in Small
// Dynamical Recurrent Neural Networks", ECAL 2013, pp. 51-58. No code was published: this follows the paper,
// and every detail it leaves open is marked "Gap:" here and listed in docs/PLAN.md ("Gaps and choices").
//
//   tau_i dy_i/dt = -y_i + sum_j w_ji sigma(g_j (y_j + theta_j)) + I_i          (eq. 1)
//   tau_E dE/dt   = -E + a,   a = 0 when adapted, 1 when unadapted               (proxy to the essential variable)
//   proxy on the inputs:  I_i = gw_i E, g_i = 1       proxy on the gains:  g_i = 1 + sw_i E, I_i = 0
//
// The first C neurons are "constrained": each of the 2^C environments owns one corner of their output space, and
// the agent is adapted when its constrained outputs are less than 0.49 from the current environment's corner.
//
// The paper prints eq. (1) with sigma(g_i (y_j + theta_j)) and sigma(x) = 1/(1 + e^x); both are taken as misprints
// of Beer's (1995) CTRNN, sigma(g_j (y_j + theta_j)) with sigma(x) = 1/(1 + e^-x). The nullclines of the paper's
// Figure 10 confirm the first: in the unadapted portrait each neuron's own logit is scaled by one factor.

import { sigmoid, type CTRNNParams } from '../../core/ctrnn';
import type { RandomState } from '../../core/random';

/** "a distance less than 0.49 away from its corner" */
export const ADAPT_RADIUS = 0.49;
/** "the environment changes to a new one every 200 units of time" */
export const ENV_DURATION = 200;
/**
 * Gap: the paper gives neither the integration method nor the step. The traces of its Figures 3 and 7 are
 * sampled every 0.1 time units, so forward Euler with a step of 0.1 is the default; results are checked at
 * half the step and with RK4.
 */
export const DEFAULT_DT = 0.1;

/** What the proxy to the essential variable acts on. */
export type ProxyTarget = 'input' | 'gain';
export type Method = 'euler' | 'rk4';

export interface UltrastableCircuit {
  /** The CTRNN. `gains` are the gains at E = 0 (1 in the paper). Weights are row-major by source neuron. */
  circuit: CTRNNParams;
  /** C: neurons 0 .. C-1 are the constrained ones. */
  constrained: number;
  target: ProxyTarget;
  /** One weight per neuron from the proxy: the paper's gw_i (target 'input') or sw_i (target 'gain'). */
  proxyWeights: number[];
  /** Time constant of the proxy. */
  tauE: number;
}

// ------------------------------------------------------------------ environments

export function envCount(constrained: number): number {
  return 1 << constrained;
}

/**
 * The corner of constrained-output space that belongs to environment `env` (0-based; the paper's environment
 * env + 1). Figure 4 fixes the order for C = 2: 1 = (0,0), 2 = (0,1), 3 = (1,1), 4 = (1,0), going round the
 * square. Gap: for C > 2 the paper gives no order; the same reflected Gray code is used, so consecutive
 * environments always differ in one neuron.
 */
export function envCorner(env: number, constrained: number): number[] {
  const g = env ^ (env >> 1);
  return Array.from({ length: constrained }, (_, i) => (g >> (constrained - 1 - i)) & 1);
}

/** Distance from the constrained outputs to the corner of `env`. */
export function cornerDistance(outputs: ArrayLike<number>, env: number, constrained: number): number {
  const g = env ^ (env >> 1);
  let s = 0;
  for (let i = 0; i < constrained; i++) {
    const d = outputs[i] - ((g >> (constrained - 1 - i)) & 1);
    s += d * d;
  }
  return Math.sqrt(s);
}

export function isAdapted(outputs: ArrayLike<number>, env: number, constrained: number): boolean {
  return cornerDistance(outputs, env, constrained) < ADAPT_RADIUS;
}

/** The environment whose region contains these outputs, or -1 (the regions do not overlap). */
export function regionOf(outputs: ArrayLike<number>, constrained: number): number {
  for (let e = 0; e < envCount(constrained); e++) if (isAdapted(outputs, e, constrained)) return e;
  return -1;
}

// ------------------------------------------------------------------ the proxy's effect

/** Gains with the proxy at E. */
export function gainsAt(c: UltrastableCircuit, E: number): number[] {
  return c.circuit.gains.map((g, i) => (c.target === 'gain' ? g + c.proxyWeights[i] * E : g));
}

/** External inputs with the proxy at E. */
export function inputsAt(c: UltrastableCircuit, E: number): number[] {
  return c.proxyWeights.map((w) => (c.target === 'input' ? w * E : 0));
}

/** The autonomous CTRNN the circuit becomes when the proxy is held at E, for the analyses in src/sim/analysis. */
export function clampedCircuit(c: UltrastableCircuit, E: number): { circuit: CTRNNParams; inputs: number[] } {
  return { circuit: { ...c.circuit, gains: gainsAt(c, E) }, inputs: inputsAt(c, E) };
}

// ------------------------------------------------------------------ dynamics

/** The network, the proxy and the adapted test for the current environment. */
export class UltrastableNet {
  readonly c: UltrastableCircuit;
  readonly n: number;
  readonly constrained: number;
  /** Neuron states y, outputs sigma(g (y + theta)), and the gains and external inputs the proxy sets. */
  readonly y: Float64Array;
  readonly o: Float64Array;
  readonly gains: Float64Array;
  readonly inputs: Float64Array;
  /** Proxy to the essential variable. */
  E = 0;
  /** Current environment (0-based). */
  env = 0;
  time = 0;
  /** The paper's a: 0 when adapted to the current environment, 1 when not. Kept up to date with the state. */
  a = 0;
  /** Hold the proxy at its current value (for the phase portraits with E fixed at 0 or 1). */
  clamp = false;
  private readonly w: Float64Array;
  private readonly rtaus: Float64Array;
  private readonly biases: Float64Array;
  private readonly baseGains: Float64Array;
  private readonly pw: Float64Array;
  private readonly onGain: boolean;
  private readonly dy: Float64Array;
  private readonly ys: Float64Array;
  private readonly os: Float64Array;
  private readonly k: Float64Array[];

  constructor(c: UltrastableCircuit) {
    const n = c.circuit.size;
    this.c = c;
    this.n = n;
    this.constrained = c.constrained;
    this.y = new Float64Array(n);
    this.o = new Float64Array(n);
    this.gains = new Float64Array(n);
    this.inputs = new Float64Array(n);
    this.w = Float64Array.from(c.circuit.weights);
    this.rtaus = Float64Array.from(c.circuit.taus, (t) => 1 / t);
    this.biases = Float64Array.from(c.circuit.biases);
    this.baseGains = Float64Array.from(c.circuit.gains);
    this.pw = Float64Array.from(c.proxyWeights);
    this.onGain = c.target === 'gain';
    this.dy = new Float64Array(n);
    this.ys = new Float64Array(n);
    this.os = new Float64Array(n);
    this.k = [0, 1, 2, 3].map(() => new Float64Array(n + 1));
    this.reset();
  }

  /** "Network activity is initialized to 0.0 once at the beginning of a trial"; the proxy rests at 0. */
  reset(env = 0): void {
    this.y.fill(0);
    this.E = 0;
    this.time = 0;
    this.env = env;
    this.refresh();
  }

  setStates(y: ArrayLike<number>, E = this.E): void {
    this.y.set(y);
    this.E = E;
    this.refresh();
  }

  /** Put the neurons at these outputs (with the gains the proxy value E gives). */
  setOutputs(o: ArrayLike<number>, E = this.E): void {
    this.E = E;
    for (let i = 0; i < this.n; i++) {
      const g = this.onGain ? this.baseGains[i] + this.pw[i] * E : this.baseGains[i];
      this.y[i] = Math.log(o[i] / (1 - o[i])) / g - this.biases[i];
    }
    this.refresh();
  }

  setEnvironment(env: number): void {
    this.env = env;
    this.a = cornerDistance(this.o, env, this.constrained) < ADAPT_RADIUS ? 0 : 1;
  }

  get adapted(): boolean {
    return this.a === 0;
  }

  /** Gains, inputs and outputs from the current (y, E), then the adapted test. */
  private refresh(): void {
    const { n, y, o, gains, inputs, pw, biases, baseGains } = this;
    for (let i = 0; i < n; i++) {
      gains[i] = this.onGain ? baseGains[i] + pw[i] * this.E : baseGains[i];
      inputs[i] = this.onGain ? 0 : pw[i] * this.E;
      o[i] = sigmoid(gains[i] * (y[i] + biases[i]));
    }
    this.a = cornerDistance(o, this.env, this.constrained) < ADAPT_RADIUS ? 0 : 1;
  }

  /**
   * One forward-Euler step of the coupled system (y, E): every derivative is taken at the current state, with
   * a the adapted test of the current outputs. With the proxy on the inputs this is Beer's CTRNN::EulerStep with
   * the external inputs set to gw_i E before the step (same operations in the same order, so the same bits).
   */
  step(dt: number): void {
    const { n, y, o, w, rtaus, inputs, dy } = this;
    for (let i = 0; i < n; i++) {
      let s = inputs[i];
      for (let j = 0; j < n; j++) s += w[j * n + i] * o[j];
      dy[i] = s - y[i];
    }
    for (let i = 0; i < n; i++) y[i] += dt * rtaus[i] * dy[i];
    if (!this.clamp) this.E += (dt / this.c.tauE) * (this.a - this.E);
    this.time += dt;
    this.refresh();
  }

  /** Derivative of (y, E) with a held fixed; out has n + 1 entries. */
  private deriv(y: Float64Array, E: number, a: number, out: Float64Array): void {
    const { n, w, rtaus, pw, biases, baseGains, os } = this;
    for (let j = 0; j < n; j++) os[j] = sigmoid((this.onGain ? baseGains[j] + pw[j] * E : baseGains[j]) * (y[j] + biases[j]));
    for (let i = 0; i < n; i++) {
      let s = this.onGain ? 0 : pw[i] * E;
      for (let j = 0; j < n; j++) s += w[j * n + i] * os[j];
      out[i] = rtaus[i] * (s - y[i]);
    }
    out[n] = this.clamp ? 0 : (a - E) / this.c.tauE;
  }

  /** One RK4 step of (y, E). The adapted variable a is piecewise constant: it keeps its value from the start of the step. */
  stepRK4(dt: number): void {
    const { n, y, ys } = this, [k1, k2, k3, k4] = this.k, a = this.a, E = this.E;
    this.deriv(y, E, a, k1);
    for (let i = 0; i < n; i++) ys[i] = y[i] + 0.5 * dt * k1[i];
    this.deriv(ys, E + 0.5 * dt * k1[n], a, k2);
    for (let i = 0; i < n; i++) ys[i] = y[i] + 0.5 * dt * k2[i];
    this.deriv(ys, E + 0.5 * dt * k2[n], a, k3);
    for (let i = 0; i < n; i++) ys[i] = y[i] + dt * k3[i];
    this.deriv(ys, E + dt * k3[n], a, k4);
    for (let i = 0; i < n; i++) y[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    this.E = E + (dt / 6) * (k1[n] + 2 * k2[n] + 2 * k3[n] + k4[n]);
    this.time += dt;
    this.refresh();
  }

  advance(dt: number, method: Method): void {
    if (method === 'rk4') this.stepRK4(dt); else this.step(dt);
  }
}

// ------------------------------------------------------------------ trials and the behavioral fitness (eq. 2)

export interface TrialOptions {
  envDuration: number;
  dt: number;
  method: Method;
}

export const defaultTrial: TrialOptions = { envDuration: ENV_DURATION, dt: DEFAULT_DT, method: 'euler' };

/** What happened during one environment of a trial. Times are measured from the change of environment. */
export interface SegmentResult {
  env: number;
  /** int w(t) (1 - a(t)) dt / int w(t) dt over this environment, with w(t) = t^2. */
  adaptedShare: number;
  /** c: the number of times the agent became unadapted in this environment (being unadapted at the change counts). */
  unadaptedCount: number;
  /** Eq. 2 for this environment: adaptedShare / max(1, c). */
  score: number;
  /** When the agent first became adapted (0 if it already was at the change; NaN if never). */
  firstAdapted: number;
  /** The time after which it stayed adapted until the next change (NaN if it was unadapted at the end). */
  readaptTime: number;
  adaptedAtEnd: boolean;
}

/** Number of integration steps in `duration` (rounded, so 200 / 0.1 is exactly 2000). */
export function stepsIn(duration: number, dt: number): number {
  return Math.max(1, Math.round(duration / dt));
}

/**
 * Run one trial: the network starts from rest (y = 0, E = 0) in the first environment of `sequence`, and the
 * environment changes every `envDuration`. Eq. 2 is evaluated per environment:
 *
 *   f = int_0^200 w(t) (1 - a(t)) dt / (c int_0^200 w(t) dt),   w(t) = t^2,
 *
 * as a sum over the samples after each step (t = dt, 2 dt, ..., 200). Gap: the paper counts c "within a trial"
 * without saying how it enters a trial of several environments. Here c is counted per environment, with the
 * change of environment itself as the first time the agent becomes unadapted, so an agent that re-adapts once
 * to every environment scores close to 1 and one that re-adapts to 3 of 4 scores close to 0.75, as reported.
 *
 * onStep is called for the initial state and after every step.
 */
export function runTrial(c: UltrastableCircuit, sequence: readonly number[], opts: TrialOptions = defaultTrial,
  onStep?: (net: UltrastableNet, t: number, segment: number) => void, net = new UltrastableNet(c)): SegmentResult[] {
  const steps = stepsIn(opts.envDuration, opts.dt), dt = opts.dt, rk4 = opts.method === 'rk4';
  const out: SegmentResult[] = [];
  net.reset(sequence[0]);
  onStep?.(net, 0, 0);
  for (let s = 0; s < sequence.length; s++) {
    net.setEnvironment(sequence[s]);
    let num = 0, den = 0, count = net.a, prev = net.a;
    let first = net.a === 0 ? 0 : NaN, last = net.a === 0 ? 0 : NaN;
    for (let k = 1; k <= steps; k++) {
      if (rk4) net.stepRK4(dt); else net.step(dt);
      const t = k * dt, a = net.a, w = t * t;
      den += w;
      if (a === 0) {
        num += w;
        if (prev === 1) { last = t; if (Number.isNaN(first)) first = t; }
      } else if (prev === 0) { count++; last = NaN; }
      prev = a;
      onStep?.(net, s * steps * dt + t, s);
    }
    const share = num / den;
    out.push({ env: sequence[s], adaptedShare: share, unadaptedCount: count, score: share / Math.max(1, count), firstAdapted: first, readaptTime: last, adaptedAtEnd: prev === 0 });
  }
  return out;
}

/**
 * Fitness of a trial: the mean of eq. 2 over its environments. Gap: the first environment is where the network
 * settles from rest, not a change of environment, and it is not scored (with it, an agent that re-adapts to 3 of
 * the 4 environments of the cycle 1-2-3-4-1 would score 80%, not the paper's "around 75%"). A trial of a single
 * environment scores that environment.
 */
export function trialFitness(segments: readonly SegmentResult[]): number {
  if (segments.length === 1) return segments[0].score;
  let s = 0;
  for (let k = 1; k < segments.length; k++) s += segments[k].score;
  return s / (segments.length - 1);
}

/**
 * Stage 1, "always in the same sequence": every environment in order and back to the first, 1, 2, ..., 2^C, 1,
 * the sequence of the paper's Figures 3 and 7. Gap: the paper does not print the sequence used in evolution.
 */
export function cycleSequence(constrained: number): number[] {
  const n = envCount(constrained);
  return Array.from({ length: n + 1 }, (_, k) => k % n);
}

/**
 * Stage 2, "from any one environment to any other one, in random sequence": a random first environment, then
 * `transitions` changes, each to an environment drawn uniformly from the others. Gap: the paper gives neither the
 * length nor the number of these sequences.
 */
export function drawSequence(rs: RandomState, constrained: number, transitions: number): number[] {
  const n = envCount(constrained);
  const seq = [rs.uniformRandomInteger(0, n - 1)];
  for (let k = 0; k < transitions; k++) {
    const d = rs.uniformRandomInteger(1, n - 1);
    seq.push((seq[k] + d) % n);
  }
  return seq;
}

/** Stage-1 fitness: one trial on the fixed cycle (the task is deterministic, so one trial is all trials). */
export function stage1Fitness(c: UltrastableCircuit, opts: TrialOptions = defaultTrial, net?: UltrastableNet): number {
  return trialFitness(runTrial(c, cycleSequence(c.constrained), opts, undefined, net));
}

/** Stage-2 fitness: the average over `trials` random sequences of `transitions` changes each. */
export function stage2Fitness(c: UltrastableCircuit, rs: RandomState, trials: number, transitions: number, opts: TrialOptions = defaultTrial): number {
  const net = new UltrastableNet(c);
  let s = 0;
  for (let r = 0; r < trials; r++) s += trialFitness(runTrial(c, drawSequence(rs, c.constrained, transitions), opts, undefined, net));
  return s / trials;
}

/** One ordered pair of different environments: the worst eq.-2 score and the longest re-adaptation time seen (Infinity: not adapted at the end). */
export interface TransitionResult { from: number; to: number; score: number; readaptTime: number }

/**
 * All ordered transitions, each measured `repeats` times inside long random sequences (seeded), keeping the worst
 * score and the longest re-adaptation time seen for each pair. A circuit "transitions between any two
 * environments" when every pair's worst score is high.
 */
export function transitionTable(c: UltrastableCircuit, rs: RandomState, opts: TrialOptions = defaultTrial, repeats = 4): TransitionResult[] {
  const n = envCount(c.constrained), net = new UltrastableNet(c);
  const worst = new Map<number, TransitionResult>();
  const seen = new Map<number, number>();
  const need = n * (n - 1);
  for (let guard = 0; guard < 200; guard++) {
    const seq = drawSequence(rs, c.constrained, 4 * need);
    const segs = runTrial(c, seq, opts, undefined, net);
    for (let k = 1; k < segs.length; k++) {
      const key = seq[k - 1] * n + seq[k], cnt = seen.get(key) ?? 0;
      if (cnt >= repeats) continue;
      seen.set(key, cnt + 1);
      const r = worst.get(key);
      const t = segs[k].adaptedAtEnd ? segs[k].readaptTime : Infinity;
      if (!r) worst.set(key, { from: seq[k - 1], to: seq[k], score: segs[k].score, readaptTime: t });
      else { r.score = Math.min(r.score, segs[k].score); r.readaptTime = Math.max(r.readaptTime, t); }
    }
    if (seen.size === need && [...seen.values()].every((v) => v >= repeats)) break;
  }
  return [...worst.values()].sort((p, q) => p.from - q.from || p.to - q.to);
}

// ------------------------------------------------------------------ the mechanistic fitness functions

/** Advance a network whose proxy is held fixed by `duration`. */
function runClamped(net: UltrastableNet, duration: number, dt: number, method: Method, each?: () => void): void {
  const steps = stepsIn(duration, dt);
  net.clamp = true;
  for (let k = 0; k < steps; k++) {
    net.advance(dt, method);
    each?.();
  }
}

export interface AttractorOptions {
  /** Output levels each constrained neuron starts from (3 in the paper: "3^C starting points that cover the full range"). */
  levels: number[];
  duration: number;
  dt: number;
  method: Method;
  /** Two end points closer than this (largest output difference) are the same attractor. */
  tolerance: number;
  /** An end point counts only if the outputs have stopped moving: largest |do/dt| below this. */
  restSpeed: number;
}

/**
 * Gap: the paper says only that the 3^C starting points "cover the full range of the constrained neurons" and
 * that k is "the number of attractors found". Here the constrained neurons start at outputs 0.01, 0.5 and 0.99
 * (0 and 1 are not reachable states), the other neurons at y = 0, and k counts the distinct points at which the
 * network has come to rest after 100 time units (at most 2^C).
 */
export const defaultAttractorOptions: AttractorOptions = { levels: [0.01, 0.5, 0.99], duration: 100, dt: DEFAULT_DT, method: 'euler', tolerance: 0.05, restSpeed: 1e-3 };

/** The distinct resting points reached from the grid of starting points, with the proxy fixed at E (outputs of all neurons). */
export function attractorsFromGrid(c: UltrastableCircuit, E = 0, opts: AttractorOptions = defaultAttractorOptions): Float64Array[] {
  const n = c.circuit.size, C = c.constrained, L = opts.levels.length;
  const net = new UltrastableNet(c), found: Float64Array[] = [], y0 = new Float64Array(n), prev = new Float64Array(n);
  const gains = gainsAt(c, E), total = L ** C;
  for (let idx = 0; idx < total; idx++) {
    // Constrained neurons at the grid outputs, the others at y = 0
    y0.fill(0);
    let q = idx;
    for (let i = 0; i < C; i++) {
      const o = opts.levels[q % L];
      y0[i] = Math.log(o / (1 - o)) / gains[i] - c.circuit.biases[i];
      q = Math.floor(q / L);
    }
    net.setStates(y0, E);
    runClamped(net, opts.duration - opts.dt, opts.dt, opts.method);
    prev.set(net.o);
    runClamped(net, opts.dt, opts.dt, opts.method);
    let speed = 0;
    for (let i = 0; i < n; i++) speed = Math.max(speed, Math.abs(net.o[i] - prev[i]) / opts.dt);
    if (!(speed < opts.restSpeed)) continue;
    if (found.some((f) => f.every((v, i) => Math.abs(v - net.o[i]) < opts.tolerance))) continue;
    found.push(Float64Array.from(net.o));
  }
  return found;
}

/** f_a = (k / 2^C)^5, with the proxy fixed at 0. */
export function attractorFitness(c: UltrastableCircuit, opts: AttractorOptions = defaultAttractorOptions): number {
  const max = envCount(c.constrained);
  return (Math.min(attractorsFromGrid(c, 0, opts).length, max) / max) ** 5;
}

/** Closest approach of one trajectory to every corner, with the proxy fixed at 1 (50 * 2^C time units from `start` outputs). */
export function cornerApproach(c: UltrastableCircuit, startOutputs: ArrayLike<number>, dt = DEFAULT_DT, method: Method = 'euler', E = 1): Float64Array {
  const C = c.constrained, n = envCount(C), net = new UltrastableNet(c);
  net.setOutputs(startOutputs, E);
  const d = new Float64Array(n);
  for (let e = 0; e < n; e++) d[e] = cornerDistance(net.o, e, C);
  runClamped(net, 50 * n, dt, method, () => {
    for (let e = 0; e < n; e++) { const v = cornerDistance(net.o, e, C); if (v < d[e]) d[e] = v; }
  });
  return d;
}

/** m = 1 if d* < 0.25, otherwise 1 - (d* - 0.25) / 0.75 (negative beyond a distance of 1, as printed). */
export function coverageCredit(d: number): number {
  return d < 0.25 ? 1 : 1 - (d - 0.25) / 0.75;
}

/**
 * f_b = (sum_i m_i / 2^C)^5 for one trajectory started "at one randomly chosen point in the output space" with
 * the proxy fixed at 1. Gap: the starting outputs are drawn uniformly in (0, 1) for every neuron; a negative mean
 * credit (possible for C > 1) counts as 0.
 */
export function coverageFitness(c: UltrastableCircuit, rs: RandomState, dt = DEFAULT_DT, method: Method = 'euler'): number {
  const start = Array.from({ length: c.circuit.size }, () => rs.uniformRandom(0, 1));
  const d = cornerApproach(c, start, dt, method);
  let m = 0;
  for (const v of d) m += coverageCredit(v);
  return Math.max(0, m / d.length) ** 5;
}

/** "When combined, the total fitness function was the product: f = f_a * f_b." */
export function combinedFitness(c: UltrastableCircuit, rs: RandomState, dt = DEFAULT_DT, method: Method = 'euler'): number {
  return attractorFitness(c, { ...defaultAttractorOptions, dt, method }) * coverageFitness(c, rs, dt, method);
}
