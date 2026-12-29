// Port of the RL-CTRNN of Yoder, Anderson, Wang & Izquierdo (2022), "Reinforcement learning for central pattern
// generation in dynamical recurrent neural networks", Front. Comput. Neurosci. 16:818985, from their code at
// github.com/jasonayoder/RL_CTRNN (MIT license, Copyright (c) 2021 rl-ctrnn): jason/ctrnn.py, jason/rl_ctrnn.py,
// jason/simple_oscillator_task.py and util/fitness_functions.py. Same order of operations and the same random draws
// (numpy's legacy generator, NpRandom), checked against the original in tests/rlctrnn.test.ts.
//
// The learning rule is Wei & Webb's (2018): every weight (and optionally every bias) fluctuates sinusoidally around
// a center, with its own period, redrawn at the end of each cycle; a global reward moves each center toward the
// current fluctuation (eq. 5: dC = alpha (p - C) R) and shrinks or grows the shared fluctuation amplitude
// (eq. 6: dA = -beta R).
//
// Weights are row-major by source neuron (w[from * n + to]), as the original's inner_weights[from][to].

import { NpRandom, npRound } from '../../core/npRandom';

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** len(np.arange(0, T, dt)): the number of steps the original takes. */
export const aranged = (T: number, dt: number) => Math.max(0, Math.ceil(T / dt));

/** A plain CTRNN as in jason/ctrnn.py (no inputs; outputs = sigma(y + theta)). */
export interface Circuit { n: number; weights: number[]; biases: number[]; taus: number[] }

export interface RlParams {
  weightRange: number; biasRange: number;
  /** Fluctuation of the weights: starting and largest amplitude, range of periods, convergence rate (beta / maxAmp), learning rate alpha. */
  initAmp: number; maxAmp: number; periodMin: number; periodMax: number; convRate: number; learnRate: number;
  /** Periods drawn from a Gaussian (mean the middle of the range, sd a quarter of it, clipped) or uniformly. */
  gaussian: boolean;
  /** Fluctuation of the biases (off when biasMaxAmp <= 0). */
  biasInitAmp: number; biasMaxAmp: number; biasPeriodMin: number; biasPeriodMax: number; biasConvRate: number;
}

export const defaultRlParams: RlParams = {
  weightRange: 16, biasRange: 16, initAmp: 1, maxAmp: 10, periodMin: 2, periodMax: 10, convRate: 0.1, learnRate: 1, gaussian: false,
  biasInitAmp: 0, biasMaxAmp: 0, biasPeriodMin: 0, biasPeriodMax: 0, biasConvRate: 0.1,
};

export class RlCtrnn {
  readonly n: number;
  readonly p: RlParams;
  readonly rng: NpRandom;
  voltages: Float64Array; outputs: Float64Array; invTaus: Float64Array; taus: Float64Array;
  /** Weight centers (the "true centers"), row-major by source. */
  weights: Float64Array;
  /** Bias centers. */
  biases: Float64Array;
  amp: number; biasAmp: number;
  periods: Float64Array; moments: Float64Array;
  biasPeriods: Float64Array; biasMoments: Float64Array;
  readonly biasFlux: boolean;
  private net: Float64Array; private spare: Float64Array;

  constructor(n: number, p: Partial<RlParams> = {}, rng = new NpRandom(0)) {
    this.n = n; this.p = { ...defaultRlParams, ...p }; this.rng = rng;
    this.voltages = new Float64Array(n); this.outputs = new Float64Array(n);
    this.taus = new Float64Array(n).fill(1); this.invTaus = new Float64Array(n).fill(1);
    this.weights = new Float64Array(n * n); this.biases = new Float64Array(n);
    this.amp = this.p.initAmp; this.biasAmp = this.p.biasInitAmp;
    this.periods = new Float64Array(n * n); this.moments = new Float64Array(n * n);
    this.biasPeriods = new Float64Array(n); this.biasMoments = new Float64Array(n);
    this.biasFlux = this.p.biasMaxAmp > 0;
    this.net = new Float64Array(n); this.spare = new Float64Array(n);
  }

  /** Set centers, biases and time constants from a plain circuit. */
  setCircuit(c: Circuit) {
    this.weights.set(c.weights); this.biases.set(c.biases); this.taus.set(c.taus);
    for (let i = 0; i < this.n; i++) this.invTaus[i] = 1 / this.taus[i];
  }

  circuit(): Circuit { return { n: this.n, weights: Array.from(this.weights), biases: Array.from(this.biases), taus: Array.from(this.taus) }; }

  private drawPeriod(min: number, max: number): number {
    if (this.p.gaussian) {
      const center = (this.p.periodMax + this.p.periodMin) / 2, dev = (this.p.periodMax - this.p.periodMin) / 4;
      return Math.min(max, Math.max(min, npRound(this.rng.normal(center, dev), 1)));
    }
    return npRound(this.rng.uniform(min, max), 1);
  }

  /** RL_CTRNN.randomize_parameters: periods, then weights, biases and time constants in the original's draw order. */
  randomize(tcMin = 1, tcMax = 1) {
    const n = this.n, p = this.p;
    if (p.gaussian) {
      const center = (p.periodMax + p.periodMin) / 2, dev = (p.periodMax - p.periodMin) / 4;
      for (let k = 0; k < n * n; k++) this.periods[k] = Math.min(p.periodMax, Math.max(p.periodMin, npRound(this.rng.normal(center, dev), 1)));
      if (this.biasFlux) for (let i = 0; i < n; i++) this.biasPeriods[i] = Math.min(p.biasPeriodMax, Math.max(p.biasPeriodMin, npRound(this.rng.normal(center, dev), 1)));
    } else {
      for (let k = 0; k < n * n; k++) this.periods[k] = npRound(this.rng.uniform(p.periodMin, p.periodMax), 1);
      if (this.biasFlux) for (let i = 0; i < n; i++) this.biasPeriods[i] = npRound(this.rng.uniform(p.biasPeriodMin, p.biasPeriodMax), 1);
    }
    for (let k = 0; k < n * n; k++) this.weights[k] = this.rng.uniform(-p.weightRange, p.weightRange);
    for (let i = 0; i < n; i++) this.biases[i] = this.rng.uniform(-p.biasRange, p.biasRange);
    for (let i = 0; i < n; i++) { this.taus[i] = this.rng.uniform(tcMin, tcMax); this.invTaus[i] = 1 / this.taus[i]; }
  }

  /** initializeState(v): restart the fluctuation amplitudes and set the neuron states. */
  initializeState(v: ArrayLike<number>) {
    this.amp = this.p.initAmp;
    if (this.biasFlux) this.biasAmp = this.p.biasInitAmp;
    for (let i = 0; i < this.n; i++) { this.voltages[i] = v[i]; this.outputs[i] = sigmoid(this.voltages[i] + this.biases[i]); }
  }

  /**
   * Current displacement of weight k from its center. Before the first step of a circuit set with setCircuit no
   * period has been drawn yet (period 0, where the original's 0 / 0 gives NaN): the weight then sits at its center.
   */
  weightDisplacement(k: number): number { const T = this.periods[k]; return T > 0 ? this.amp * Math.sin((this.moments[k] / T) * 2 * Math.PI) : 0; }
  biasDisplacement(i: number): number { const T = this.biasPeriods[i]; return T > 0 ? this.biasAmp * Math.sin((this.biasMoments[i] / T) * 2 * Math.PI) : 0; }
  /** The weight the neurons feel now (center plus fluctuation). */
  effectiveWeight(k: number): number { return this.weights[k] + this.weightDisplacement(k); }
  effectiveBias(i: number): number { return this.biasFlux ? this.biases[i] + this.biasDisplacement(i) : this.biases[i]; }

  /** RL_CTRNN.step: advance the fluctuations (new periods at the end of a cycle), then the neurons. */
  step(dt: number) {
    const n = this.n, p = this.p;
    for (let k = 0; k < n * n; k++) this.moments[k] += dt;
    if (this.biasFlux) for (let i = 0; i < n; i++) this.biasMoments[i] += dt;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const k = i * n + j;
        if (this.moments[k] > this.periods[k]) { this.moments[k] = 0; this.periods[k] = this.drawPeriod(p.periodMin, p.periodMax); }
      }
      if (this.biasFlux && this.biasMoments[i] > this.biasPeriods[i]) {
        this.biasMoments[i] = 0;
        if (p.gaussian) {
          const center = (p.biasPeriodMax + p.biasPeriodMin) / 2, dev = (p.biasPeriodMax - p.biasPeriodMin) / 4;
          this.biasPeriods[i] = Math.min(p.biasPeriodMax, Math.max(p.biasPeriodMin, npRound(this.rng.normal(center, dev), 1)));
        } else this.biasPeriods[i] = npRound(this.rng.uniform(p.biasPeriodMin, p.biasPeriodMax), 1);
      }
    }
    const o = this.outputs, net = this.net, next = this.spare;
    for (let to = 0; to < n; to++) {
      let s = 0;
      for (let from = 0; from < n; from++) s += this.effectiveWeight(from * n + to) * o[from];
      net[to] = s;
    }
    for (let i = 0; i < n; i++) {
      this.voltages[i] += dt * (this.invTaus[i] * (-this.voltages[i] + net[i]));
      next[i] = sigmoid(this.voltages[i] + this.effectiveBias(i));
    }
    // The original assigns a new outputs array; swapping two buffers gives the same values without allocating
    this.spare = o; this.outputs = next;
  }

  /** update_weights_and_flux_amp_with_reward: eq. 6 (amplitude), then eq. 5 (centers). */
  reward(r: number) {
    const n = this.n, p = this.p;
    this.amp -= p.convRate * p.maxAmp * r;
    this.amp = Math.min(Math.max(this.amp, 0), p.maxAmp);
    if (this.biasFlux) {
      this.biasAmp -= p.biasConvRate * p.biasMaxAmp * r;
      this.biasAmp = Math.min(Math.max(this.biasAmp, 0), p.biasMaxAmp);
    }
    for (let k = 0; k < n * n; k++) {
      const d = this.weightDisplacement(k);
      this.weights[k] = Math.min(p.weightRange, Math.max(-p.weightRange, this.weights[k] + p.learnRate * d * r));
    }
    if (this.biasFlux) for (let i = 0; i < n; i++) {
      const d = this.biasDisplacement(i);
      this.biases[i] = Math.min(p.biasRange, Math.max(-p.biasRange, this.biases[i] + p.learnRate * d * r));
    }
  }
}


// ------------------------------------------------------------------ plain CTRNN and the 10 s fitness

/** util/fitness_functions.fitness_maximize_output_change: average change in output per neuron per time unit. */
export function outputChange(c: Circuit, opts: { dt?: number; transient?: number; duration?: number } = {}): number {
  const dt = opts.dt ?? 0.01, transient = opts.transient ?? 0, duration = opts.duration ?? 10;
  const n = c.n, v = new Float64Array(n), inv = c.taus.map((t) => 1 / t);
  let o = new Float64Array(n);
  for (let i = 0; i < n; i++) o[i] = sigmoid(v[i] + c.biases[i]);
  const step = () => {
    const net = new Float64Array(n), next = new Float64Array(n);
    for (let to = 0; to < n; to++) { let s = 0; for (let from = 0; from < n; from++) s += c.weights[from * n + to] * o[from]; net[to] = s; }
    for (let i = 0; i < n; i++) { v[i] += dt * (inv[i] * (-v[i] + net[i])); next[i] = sigmoid(v[i] + c.biases[i]); }
    o = next;
  };
  const steps = (T: number) => aranged(T, dt);
  for (let k = steps(transient); k > 0; k--) step();
  let change = 0;
  for (let k = steps(duration); k > 0; k--) {
    const past = o;
    step();
    let s = 0;
    for (let i = 0; i < n; i++) s += Math.abs(o[i] - past[i]);
    change += s;
  }
  return change / n / duration;
}

/** A circuit's outputs over time (for plots), from rest. */
export function circuitTrace(c: Circuit, T: number, every = 5, dt = 0.01): { t: number[]; o: number[][] } {
  const n = c.n, v = new Float64Array(n), out = { t: [] as number[], o: Array.from({ length: n }, () => [] as number[]) };
  let o = Array.from({ length: n }, (_, i) => sigmoid(c.biases[i]));
  // As many steps as the fitness takes (a time that is summed up step by step overshoots by one)
  for (let k = 0, steps = aranged(T, dt); k < steps; k++) {
    const t = k * dt;
    const net = Array.from({ length: n }, (_, to) => { let s = 0; for (let from = 0; from < n; from++) s += c.weights[from * n + to] * o[from]; return s; });
    for (let i = 0; i < n; i++) v[i] += dt * ((-v[i] + net[i]) / c.taus[i]);
    o = Array.from({ length: n }, (_, i) => sigmoid(v[i] + c.biases[i]));
    if (k % every === 0) { out.t.push(t); for (let i = 0; i < n; i++) out.o[i].push(o[i]); }
  }
  return out;
}
