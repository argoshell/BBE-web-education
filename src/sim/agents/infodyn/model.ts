// The relational categorization agent of Beer & Williams (2015), "Information processing and dynamics in minimally
// cognitive agents" (Cognitive Science 39: 1-38), built from the paper's equation (1) and the methods of Williams,
// Beer & Gasser (2008), which it follows; no code was published.
//
//   y' = -3                                                    object falls at speed 3
//   s_i = f_i(x, y; z)                         i = 1..7        seven ray sensors with no state
//   tau_i n_i' = -n_i + sum_j w_ji s_j + sum_j w_ji o_j   i = 1..3  (interneurons N1-N3, fully interconnected)
//   tau_i n_i' = -n_i + sum_j w_ji o_j (j = 1..3)          i = 4, 5  (motor neurons ML, MR)
//   x' = 5 (o_4 - o_5)                                         ML pushes right, MR left
//   o_i = sigma(n_i + theta_i)
//
// 46 parameters: 5 time constants in [1, 30], 5 biases in [-16, 16], 21 sensor weights, 9 interneuron weights and
// 6 interneuron-to-motor weights in [-16, 16]. Body and rays as in Beer (2003) (VisualAgent.cpp, ported in
// ../visual/body.ts): a body of diameter 30, seven rays over pi/6 radians starting on its surface, 220 long. A ray's
// output is 0 at full length and 1 when the object touches the agent: (220 - length) / 220.
//
// The task (temporal version): a cue circle of radius z_cue in [20, 50] falls straight down toward the agent from
// where its lowest point is at the tip of the central ray, until that point reaches the top of the agent. Then a
// probe circle falls the same way, from the same horizontal position (the agent's start). Catch the probe if it is
// smaller than the cue, avoid it otherwise. Neural states start at 0; Euler steps of 0.1.
//
// Choices the papers leave open, all listed on the lab page: the object's size is its radius (Beer & Williams;
// Williams et al. call it a diameter); the agent may move in both stages ("free to do whatever it likes" during the
// cue); the 40 evaluation pairs of Williams et al.'s Figure 2 are replaced by all 42 ordered pairs of sizes
// 20, 25, ..., 50, aggregated by their rows and columns in the same way.

import { sigmoid } from '../../core/ctrnn';
import { RandomState } from '../../core/random';
import { mapSearchParameter } from '../../core/tsearch';
import { BodySize, makeRays, MaxRayLength, resetRays, VisualObject, type FanRay } from '../visual/body';

export const RAYS = 7, INTER = 3, MOTOR = 2, NEURONS = INTER + MOTOR;
/** Index of each neuron: N1-N3, then ML and MR. */
export const ML = 3, MR = 4;
export const GENOME_SIZE = 2 * NEURONS + RAYS * INTER + INTER * INTER + INTER * MOTOR;
export const RANGES = { tau: [1, 30], bias: [-16, 16], weight: [-16, 16] } as const;
export const SIZE_MIN = 20, SIZE_MAX = 50, MIN_DIFFERENCE = 5;
export const FALL_SPEED = 3, VEL_GAIN = 5, DT = 0.1, MAX_DISTANCE = 75;
/** Height of the top of the agent above its center; rays start on its surface. */
export const AGENT_TOP = BodySize / 2;
/** Height of the object's lowest point when it starts: the tip of the central ray. */
export const START_HEIGHT = AGENT_TOP + MaxRayLength;
/** Steps in each stage: the lowest point falls from START_HEIGHT until it reaches AGENT_TOP. */
export const STAGE_STEPS = stageSteps();
export const STAGE_TIME = STAGE_STEPS * DT;

function stageSteps(): number {
  let y = START_HEIGHT, k = 0;
  while (y > AGENT_TOP) { y += DT * -FALL_SPEED; k++; }
  return k;
}

export interface InfoNet {
  taus: number[];
  biases: number[];
  /** Sensor j to interneuron i: sensorW[j * INTER + i]. */
  sensorW: number[];
  /** Interneuron j to interneuron i: interW[j * INTER + i]. */
  interW: number[];
  /** Interneuron j to motor neuron m: motorW[j * MOTOR + m]. */
  motorW: number[];
}

/** Genes in [-1, 1], mapped linearly onto the ranges: time constants, biases, sensor, interneuron and motor weights. */
export function decode(g: ArrayLike<number>): InfoNet {
  let k = 0;
  const take = (n: number, [lo, hi]: readonly [number, number]) => Array.from({ length: n }, () => mapSearchParameter(g[k++], lo, hi));
  const taus = take(NEURONS, RANGES.tau), biases = take(NEURONS, RANGES.bias);
  const sensorW = take(RAYS * INTER, RANGES.weight), interW = take(INTER * INTER, RANGES.weight), motorW = take(INTER * MOTOR, RANGES.weight);
  return { taus, biases, sensorW, interW, motorW };
}

/** One moment of a trial: what every component of the brain-body-environment system is doing. */
export interface Moment {
  stage: 0 | 1;
  /** Time since the start of the trial. */
  t: number;
  /** Sensor outputs s_1..s_7 (left to right). */
  s: Float64Array;
  /** Neuron states n_1..n_5 and outputs o_1..o_5. */
  n: Float64Array;
  o: Float64Array;
  /** The agent's horizontal position (the objects fall at x = 0) and the object's lowest point. */
  x: number;
  y: number;
}

/** The agent: its neural state, position and rays. Steps as VisualAgent::Step: sense, integrate, move. */
export class InfoAgent {
  readonly n = new Float64Array(NEURONS);
  readonly o = new Float64Array(NEURONS);
  readonly s = new Float64Array(RAYS);
  x = 0;
  private readonly rays: FanRay[] = makeRays(RAYS);
  private readonly dn = new Float64Array(NEURONS);
  readonly net: InfoNet;
  constructor(net: InfoNet) { this.net = net; this.reset(); }

  reset(): void {
    this.n.fill(0);
    this.x = 0;
    this.s.fill(0);
    this.outputs();
  }

  private outputs(): void {
    for (let i = 0; i < NEURONS; i++) this.o[i] = sigmoid(this.n[i] + this.net.biases[i]);
  }

  /** The ray outputs for an object, without changing anything else. */
  sense(obj: VisualObject | null): void {
    resetRays(this.rays, this.x, 0);
    for (let j = 0; j < RAYS; j++) {
      const r = this.rays[j];
      if (obj) obj.rayIntersection(r);
      this.s[j] = (MaxRayLength - r.length) / MaxRayLength;
    }
  }

  step(obj: VisualObject | null, dt = DT, clamp?: { x?: boolean }): void {
    this.sense(obj);
    const { taus, sensorW, interW, motorW } = this.net, n = this.n, o = this.o, s = this.s, dn = this.dn;
    for (let i = 0; i < INTER; i++) {
      let input = 0;
      for (let j = 0; j < RAYS; j++) input += sensorW[j * INTER + i] * s[j];
      for (let j = 0; j < INTER; j++) input += interW[j * INTER + i] * o[j];
      dn[i] = (-n[i] + input) / taus[i];
    }
    for (let m = 0; m < MOTOR; m++) {
      let input = 0;
      for (let j = 0; j < INTER; j++) input += motorW[j * MOTOR + m] * o[j];
      dn[INTER + m] = (-n[INTER + m] + input) / taus[INTER + m];
    }
    for (let i = 0; i < NEURONS; i++) n[i] += dt * dn[i];
    this.outputs();
    if (!clamp?.x) this.x += dt * VEL_GAIN * (o[ML] - o[MR]);
  }
}

/** A circle of radius z starting at the top of the central ray, at x = 0 (VisualObject takes its diameter). */
export function makeObject(z: number): VisualObject {
  return new VisualObject('circle', 0, START_HEIGHT + z, -FALL_SPEED, 2 * z);
}

export type StepHook = (agent: InfoAgent, stage: 0 | 1, k: number, obj: VisualObject) => void;

/** Run one stage (STAGE_STEPS steps) with a circle of radius z; the hook sees the state after each step. */
export function runStage(agent: InfoAgent, z: number, stage: 0 | 1, hook?: StepHook): void {
  const obj = makeObject(z);
  for (let k = 0; k < STAGE_STEPS; k++) {
    agent.step(obj);
    obj.step(DT);
    hook?.(agent, stage, k, obj);
  }
}

export interface TrialResult { score: number; finalDx: number; maxCueDx: number }

/** Score of a trial: 1 - d for a smaller probe (catch), d for a larger one (avoid), d = min(|dx|, 75) / 75. */
export function trialScore(cue: number, probe: number, finalDx: number): number {
  const d = Math.min(Math.abs(finalDx), MAX_DISTANCE) / MAX_DISTANCE;
  return probe < cue ? 1 - d : d;
}

/** Saved state at the end of a cue stage, so every probe can start from it. */
export interface CueState { n: Float64Array; x: number; maxDx: number }

export function runCue(net: InfoNet, cue: number, agent = new InfoAgent(net)): CueState {
  agent.reset();
  let maxDx = 0;
  runStage(agent, cue, 0, (a) => { maxDx = Math.max(maxDx, Math.abs(a.x)); });
  return { n: Float64Array.from(agent.n), x: agent.x, maxDx };
}

export function runProbe(net: InfoNet, from: CueState, cue: number, probe: number, agent = new InfoAgent(net)): TrialResult {
  agent.n.set(from.n); agent.x = from.x;
  for (let i = 0; i < NEURONS; i++) agent.o[i] = sigmoid(agent.n[i] + net.biases[i]);
  runStage(agent, probe, 1);
  return { score: trialScore(cue, probe, agent.x), finalDx: agent.x, maxCueDx: from.maxDx };
}

export function runTrial(net: InfoNet, cue: number, probe: number): TrialResult {
  const agent = new InfoAgent(net);
  return runProbe(net, runCue(net, cue, agent), cue, probe, agent);
}

/** The evaluation sizes: 20, 25, ..., 50. Every ordered pair of different sizes differs by at least 5. */
export const EVAL_SIZES = [20, 25, 30, 35, 40, 45, 50];

/**
 * Fitness as in Williams, Beer & Gasser (2008), Figure 2: average the scores of each cue size (row) and of each
 * probe size (column), average each set of averages, and take the smaller. Rewarding both rows and columns stops
 * an agent from deciding on one size alone. With `still`, fitness is also discounted by how far the agent moves
 * during any cue stage, which selects for passive agents (the paper's focus) without changing the task.
 */
export function fitness(net: InfoNet, sizes = EVAL_SIZES, opts: { still?: number } = {}): number {
  const agent = new InfoAgent(net), N = sizes.length;
  const rowSum = new Float64Array(N), rowN = new Float64Array(N), colSum = new Float64Array(N), colN = new Float64Array(N);
  let moved = 0;
  for (let i = 0; i < N; i++) {
    const c = runCue(net, sizes[i], agent);
    moved = Math.max(moved, c.maxDx);
    for (let j = 0; j < N; j++) {
      if (Math.abs(sizes[i] - sizes[j]) < MIN_DIFFERENCE) continue;
      const r = runProbe(net, c, sizes[i], sizes[j], agent);
      rowSum[i] += r.score; rowN[i]++; colSum[j] += r.score; colN[j]++;
    }
  }
  let row = 0, col = 0, nr = 0, nc = 0;
  for (let i = 0; i < N; i++) {
    if (rowN[i]) { row += rowSum[i] / rowN[i]; nr++; }
    if (colN[i]) { col += colSum[i] / colN[i]; nc++; }
  }
  const f = Math.min(row / nr, col / nc);
  // Optional selection for passive agents: discount any movement during a cue (1 at rest, 1/2 at `still` units)
  return opts.still ? f / (1 + (moved / opts.still) ** 2) : f;
}

/** Performance on random pairs (sizes uniform in [20, 50], at least 5 apart): the mean score and the share correct. */
export function generalization(net: InfoNet, pairs: [number, number][]): { mean: number; correct: number } {
  const agent = new InfoAgent(net);
  let sum = 0, ok = 0;
  for (const [cue, probe] of pairs) {
    const r = runProbe(net, runCue(net, cue, agent), cue, probe, agent);
    sum += r.score;
    // a catch ends within the object's reach, an avoidance outside it
    const caught = Math.abs(r.finalDx) < probe + AGENT_TOP;
    if (caught === probe < cue) ok++;
  }
  return { mean: sum / pairs.length, correct: ok / pairs.length };
}

/** Offsets of each block of the genome. */
const G_TAU = 0, G_BIAS = NEURONS, G_SENS = 2 * NEURONS, G_INTER = G_SENS + RAYS * INTER, G_MOTOR = G_INTER + INTER * INTER;

/**
 * Renumber the interneurons: new interneuron k is old interneuron perm[k]. The network is the same; only the labels
 * change (used to give an evolved agent's neurons the roles they have in the paper: N3 stores, N1 decides).
 */
export function permuteGenome(g: ArrayLike<number>, perm: number[]): number[] {
  const out = Array.from(g);
  for (let k = 0; k < INTER; k++) {
    out[G_TAU + k] = g[G_TAU + perm[k]];
    out[G_BIAS + k] = g[G_BIAS + perm[k]];
    for (let j = 0; j < RAYS; j++) out[G_SENS + j * INTER + k] = g[G_SENS + j * INTER + perm[k]];
    for (let b = 0; b < INTER; b++) out[G_INTER + k * INTER + b] = g[G_INTER + perm[k] * INTER + perm[b]];
    for (let m = 0; m < MOTOR; m++) out[G_MOTOR + k * MOTOR + m] = g[G_MOTOR + perm[k] * MOTOR + m];
  }
  return out;
}

/**
 * The mirror image of an agent: rays reversed and the motor neurons swapped. The body and the task are symmetric,
 * so it behaves exactly as the original, reflected (it avoids to the other side).
 */
export function mirrorGenome(g: ArrayLike<number>): number[] {
  const out = Array.from(g);
  const swap = (a: number, b: number) => { out[a] = g[b]; out[b] = g[a]; };
  swap(G_TAU + ML, G_TAU + MR);
  swap(G_BIAS + ML, G_BIAS + MR);
  for (let j = 0; j < RAYS; j++) for (let i = 0; i < INTER; i++) out[G_SENS + j * INTER + i] = g[G_SENS + (RAYS - 1 - j) * INTER + i];
  for (let k = 0; k < INTER; k++) swap(G_MOTOR + k * MOTOR, G_MOTOR + k * MOTOR + 1);
  return out;
}

/** A trial run one Euler step at a time (for live figures): the cue stage, then the probe stage. */
export class InfoRun {
  readonly agent: InfoAgent;
  stage: 0 | 1 = 0;
  k = 0;
  obj: VisualObject;
  readonly cue: number;
  readonly probe: number;
  constructor(net: InfoNet, cue: number, probe: number) {
    this.agent = new InfoAgent(net);
    this.cue = cue; this.probe = probe;
    this.obj = makeObject(cue);
    this.agent.sense(this.obj);
  }
  get done(): boolean { return this.stage === 1 && this.k >= STAGE_STEPS; }
  get t(): number { return (this.stage * STAGE_STEPS + this.k) * DT; }
  /** Caught: the probe lands on the agent (their centers closer than the two radii). */
  get caught(): boolean { return Math.abs(this.agent.x) < this.probe + AGENT_TOP; }
  step(): void {
    if (this.done) return;
    if (this.stage === 0 && this.k >= STAGE_STEPS) { this.stage = 1; this.k = 0; this.obj = makeObject(this.probe); }
    this.agent.step(this.obj);
    this.obj.step(DT);
    this.k++;
  }
}

/** Random pairs, sizes uniform in [20, 50] and at least 5 apart; the same every time for a given seed. */
export function randomPairs(n = 1000, seed = 12345): [number, number][] {
  const rs = new RandomState(seed), out: [number, number][] = [];
  while (out.length < n) {
    const a = rs.uniformRandom(SIZE_MIN, SIZE_MAX), b = rs.uniformRandom(SIZE_MIN, SIZE_MAX);
    if (Math.abs(a - b) >= MIN_DIFFERENCE) out.push([a, b]);
  }
  return out;
}
