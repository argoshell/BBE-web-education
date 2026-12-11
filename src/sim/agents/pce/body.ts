// Perceptual crossing (Auvray, Lenay & Stewart 2009) as simulated by Sangati & Fukushima's PCE Simulation Toolkit
// (github.com/oist/ecsu-cnru-pce-simulation, pce/agent.py and pce/environment.py, with the CTRNN of
// ecsu-pyevolver 0.7.0). Ported to match the original to floating-point rounding (tests/pce.test.ts runs against
// fixtures made by native/harness/pce_harness.py with the original code).
//
// Two agents move on a ring of length 300. Each has one binary touch sensor that is on while the agent overlaps
// (within its width, 4) the other agent, the other agent's shadow (a copy of it 75 units behind) or the fixed object
// facing it. Each agent: sensor = Gs·σ(signal + θs); a CTRNN with one shared time constant and bias, gains 1;
// two motors m_k = Gm·σ(Σ_i o_i·Wm[i][k] + θm); displacement per step = m_R − m_L (negated for the agent facing out).

export const RING = 300;
export const WIDTH = 4;
export const SHADOW_DELTA = 75;
export const STEPS = 2000;
export const DT = 0.1;

/** Genotype ranges of build_structure (gen_structure.py). */
const R = { sensorGain: [1, 10], sensorBias: [-3, 3], sensorWeight: [-8, 8], tau: [1, 2], bias: [-3, 3], weight: [-8, 8], motorGain: [1, 10], motorBias: [-3, 3], motorWeight: [-8, 8] } as const;

export interface PceAgentParams {
  n: number;
  sensorGain: number;
  sensorBias: number;
  /** Sensor -> neuron i. */
  sensorWeights: number[];
  /** Shared by all neurons. */
  tau: number;
  bias: number;
  /** weights[from * n + to]. */
  weights: number[];
  motorGain: number;
  motorBias: number;
  /** motorWeights[neuron * 2 + motor]; motor 0 = left, 1 = right. */
  motorWeights: number[];
}

/** utils.linmap from [-1, 1]. */
const linmap = (v: number, r: readonly [number, number]) => ((r[0] + r[1]) + (r[1] - r[0]) * ((2 * v - (-1 + 1)) / 2)) / 2;

export function genomeSize(n: number): number { return 6 + 3 * n + n * n; }

/** Agent.genotype_to_phenotype with DEFAULT_GEN_STRUCTURE(n). */
export function decodePce(g: ArrayLike<number>, n: number): PceAgentParams {
  let k = 0;
  const one = (r: readonly [number, number]) => linmap(g[k++], r);
  const many = (m: number, r: readonly [number, number]) => Array.from({ length: m }, () => linmap(g[k++], r));
  const sensorGain = one(R.sensorGain), sensorBias = one(R.sensorBias), sensorWeights = many(n, R.sensorWeight);
  const tau = one(R.tau), bias = one(R.bias), weights = many(n * n, R.weight);
  const motorGain = one(R.motorGain), motorBias = one(R.motorBias), motorWeights = many(2 * n, R.motorWeight);
  return { n, sensorGain, sensorBias, sensorWeights, tau, bias, weights, motorGain, motorBias, motorWeights };
}

const expit = (x: number) => 1 / (1 + Math.exp(-x));

export class PceAgent {
  p: PceAgentParams;
  states: Float64Array;
  outputs: Float64Array;
  input: Float64Array;
  private dy: Float64Array;
  sensor = 0;
  motors = [0, 0];
  /** True for the agent facing out of the ring (its motors act in reverse). */
  reverse: boolean;
  constructor(p: PceAgentParams, reverse: boolean) {
    this.p = p; this.reverse = reverse;
    this.states = new Float64Array(p.n); this.outputs = new Float64Array(p.n); this.input = new Float64Array(p.n); this.dy = new Float64Array(p.n);
    this.init();
  }
  /** Agent.init_params(0): states 0, outputs computed, motors 0. */
  init(): void {
    this.states.fill(0); this.input.fill(0); this.motors = [0, 0]; this.sensor = 0;
    for (let i = 0; i < this.p.n; i++) this.outputs[i] = expit(this.states[i] + this.p.bias);
  }
  /** compute_brain_input, euler_step, compute_motor_outputs; returns the displacement. */
  step(signal: number): number {
    const p = this.p, n = p.n;
    this.sensor = p.sensorGain * expit(signal + p.sensorBias);
    for (let i = 0; i < n; i++) this.input[i] = this.sensor * p.sensorWeights[i];
    const dy = this.dy;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += this.outputs[j] * p.weights[j * n + i];
      dy[i] = DT * ((1 / p.tau) * (-this.states[i] + s + this.input[i]));
    }
    for (let i = 0; i < n; i++) this.states[i] += dy[i];
    for (let i = 0; i < n; i++) this.outputs[i] = expit(this.states[i] + p.bias);
    for (let k = 0; k < 2; k++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += this.outputs[i] * p.motorWeights[i * 2 + k];
      this.motors[k] = p.motorGain * expit(s + p.motorBias);
    }
    const v = this.motors[1] - this.motors[0];
    return this.reverse ? -v : v;
  }
}

/** Python's % for floats: result has the sign of the divisor. */
export const wrap = (x: number) => ((x % RING) + RING) % RING;
export const ringDist = (a: number, b: number) => { const d = Math.abs(a - b); return Math.min(RING - d, d); };

export type Touch = 'agent' | 'shadow' | 'object' | null;

export interface PceOptions {
  noShadow?: boolean;
  /** Replay agent `ghost` from recorded positions instead of simulating it ("ghost" condition). */
  ghost?: { index: number; positions: ArrayLike<number> };
}

/** Environment: two agents, their shadows, one fixed object facing each agent. */
export class PceWorld {
  agents: PceAgent[];
  pos: number[];
  objects: number[];
  signal = [0, 0];
  /** What each agent is touching (the first of agent, shadow, object that overlaps), for analysis and display. */
  touch: Touch[] = [null, null];
  step_ = 0;
  opts: PceOptions;
  constructor(params: [PceAgentParams, PceAgentParams], pos: [number, number], objects: [number, number], opts: PceOptions = {}) {
    // The first agent faces out (reversed motors), the second in (alternate_sides = False)
    this.agents = [new PceAgent(params[0], true), new PceAgent(params[1], false)];
    this.pos = [...pos]; this.objects = [...objects]; this.opts = opts;
    if (opts.ghost) this.pos[opts.ghost.index] = opts.ghost.positions[0];
  }
  shadow(i: number): number { return wrap(this.pos[i] - SHADOW_DELTA); }
  /** compute_agents_signals from the current positions. */
  computeSignals(): void {
    for (let a = 0; a < 2; a++) {
      const o = 1 - a;
      const agent = ringDist(this.pos[a], this.pos[o]) <= WIDTH;
      const shadow = !this.opts.noShadow && ringDist(this.pos[a], this.shadow(o)) <= WIDTH;
      const object = ringDist(this.pos[a], this.objects[a]) <= WIDTH;
      this.signal[a] = agent || shadow || object ? 1 : 0;
      this.touch[a] = agent ? 'agent' : shadow ? 'shadow' : object ? 'object' : null;
    }
  }
  /** make_one_step. Returns the positions before the step (what the toolkit records and scores). */
  step(): [number, number] {
    const prev: [number, number] = [this.pos[0], this.pos[1]];
    this.computeSignals();
    const g = this.opts.ghost;
    for (let i = 0; i < 2; i++) {
      if (g && g.index === i) { if (this.step_ + 1 < g.positions.length) this.pos[i] = g.positions[this.step_ + 1]; continue; }
      this.pos[i] += this.agents[i].step(this.signal[i]);
    }
    this.pos[0] = wrap(this.pos[0]); this.pos[1] = wrap(this.pos[1]);
    this.step_++;
    return prev;
  }
}

/** One trial: positions before every step, the score (1 − mean distance / 150) and what each agent touched.
 *  With record: false only the score is kept (p0, p1 and touches come back empty), for evaluation. */
export function runPce(params: [PceAgentParams, PceAgentParams], pos: [number, number], objects: [number, number], opts: PceOptions & { steps?: number; record?: boolean } = {}) {
  const w = new PceWorld(params, pos, objects, opts);
  const steps = opts.steps ?? STEPS;
  const record = opts.record !== false;
  const p0 = new Float64Array(record ? steps : 0), p1 = new Float64Array(record ? steps : 0);
  const touches: [Touch, Touch][] = [];
  let dist = 0;
  for (let s = 0; s < steps; s++) {
    const [a, b] = w.step();
    if (record) { p0[s] = a; p1[s] = b; touches.push([w.touch[0], w.touch[1]]); }
    dist += ringDist(a, b);
  }
  return { p0, p1, touches, score: 1 - dist / steps / (RING / 2) };
}
