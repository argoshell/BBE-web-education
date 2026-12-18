// The sender and receiver of Williams, Beer & Gasser (2008), "Evolving referential communication in embodied dynamical
// agents" (Artificial Life XI, pp. 702-709): two agents on a circle sense only each other, at short range. The sender
// also senses where a target is relative to itself; the receiver senses only where it is on the circle. The pair is
// scored on how close the receiver ends to the target. Three conditions: the sender free (ten targets round the circle),
// and the sender confined to a quarter of the circle with four targets or ten targets in the opposite half.
// No code was published; this follows the paper's Methods section, with the assumptions listed in `refAssumptions`.
// Angles are in radians, counterclockwise positive. Uses detExp/detSin/detCos so every JavaScript engine gives the same
// trajectories (see src/sim/core/detmath.ts).

import { detCos, detExp, detSin } from '../../core/detmath';
import { mapSearchParameter } from '../../core/tsearch';

const TAU = 2 * Math.PI;

/** Top angular speed (the paper's π/8: 80 time units at full speed is five laps). */
export const REF_SPEED = Math.PI / 8;
/** Reach of each angular sensor. */
export const REF_RANGE = Math.PI / 8;
export const REF_DT = 0.1;
/** The receiver's distance to the target is taken at 80 and again at 90. */
export const REF_T1 = 80;
export const REF_T2 = 90;
export const REF_STEPS1 = Math.round(REF_T1 / REF_DT);
export const REF_STEPS = Math.round(REF_T2 / REF_DT);
/** In the constrained conditions the sender stays within ±π/4 of its start. */
export const SENDER_LIMIT = Math.PI / 4;
/** The receiver's starting offsets from the sender: ±π/32, ±2π/32, ±3π/32. */
export const REF_OFFSETS = [-3, -2, -1, 1, 2, 3].map((k) => (k * Math.PI) / 32);

export const refAssumptions = [
  'Each angular sensor reads 1 − d/(π/8) when the other agent is a distance d < π/8 away in its direction, else 0 (the paper says only "inversely proportional to the distance", with values in [0, 1]).',
  'Agents are points: a sensor sees the other agent at distance 0 when the two coincide.',
  'Euler integration with step 0.1 (the paper does not give a step).',
  "Time constants in [1, 30] (the paper prints [0, 30]; a time constant of 0 can't be integrated).",
  'Angular velocity = (π/8)(o₁ − o₂) for motor outputs o₁, o₂, counterclockwise positive.',
  'The sender is stopped at ±π/4 in the constrained conditions (the paper says only that it is constrained to that region).',
  'Targets: k·2π/10 for k = 0…9 (free); π/2 + k·π/3 for k = 0…3 (four); π/2 + k·π/9 for k = 0…9 (ten).',
];

// ------------------------------------------------------------------ circuits

export const REF_SENSORS = 4; // counterclockwise and clockwise angular sensors, then the two bearing sensors
export const REF_INTER = 5;
export const REF_MOTORS = 2;
export const REF_N = REF_INTER + REF_MOTORS;

/** One agent's circuit: sensors to the five interneurons, interneurons to each other and to the two motor neurons. */
export interface RefCircuit {
  taus: Float64Array;
  biases: Float64Array;
  /** sensorW[s * REF_INTER + j]: sensor s to interneuron j. */
  sensorW: Float64Array;
  /** w[from * REF_N + to]; only interneuron rows are nonzero. */
  w: Float64Array;
}

export interface RefPair { sender: RefCircuit; receiver: RefCircuit }

/** Genes per agent: 20 sensor weights, 25 interneuron weights, 10 to the motors, 7 time constants, 7 biases. */
export const REF_AGENT_GENES = REF_SENSORS * REF_INTER + REF_INTER * REF_INTER + REF_INTER * REF_MOTORS + 2 * REF_N;
export const refGenomeSize = () => 2 * REF_AGENT_GENES;

function decodeAgent(g: ArrayLike<number>, o: number): RefCircuit {
  const c: RefCircuit = { taus: new Float64Array(REF_N), biases: new Float64Array(REF_N), sensorW: new Float64Array(REF_SENSORS * REF_INTER), w: new Float64Array(REF_N * REF_N) };
  let k = o;
  for (let i = 0; i < REF_SENSORS * REF_INTER; i++) c.sensorW[i] = mapSearchParameter(g[k++], -16, 16);
  for (let i = 0; i < REF_INTER; i++) for (let j = 0; j < REF_N; j++) c.w[i * REF_N + j] = mapSearchParameter(g[k++], -16, 16);
  for (let i = 0; i < REF_N; i++) c.taus[i] = mapSearchParameter(g[k++], 1, 30, 1);
  for (let i = 0; i < REF_N; i++) c.biases[i] = mapSearchParameter(g[k++], -16, 16);
  return c;
}

/** Genes in [−1, 1]: the sender's, then the receiver's. */
export function decodeRef(g: ArrayLike<number>): RefPair {
  return { sender: decodeAgent(g, 0), receiver: decodeAgent(g, REF_AGENT_GENES) };
}

export function refGenomeLabels(): string[] {
  const one = (who: string) => [
    ...Array.from({ length: REF_SENSORS * REF_INTER }, (_, i) => `${who} w sensor${Math.floor(i / REF_INTER) + 1}->n${(i % REF_INTER) + 1}`),
    ...Array.from({ length: REF_INTER * REF_N }, (_, i) => `${who} w n${Math.floor(i / REF_N) + 1}->n${(i % REF_N) + 1}`),
    ...Array.from({ length: REF_N }, (_, i) => `${who} tau n${i + 1}`),
    ...Array.from({ length: REF_N }, (_, i) => `${who} bias n${i + 1}`),
  ];
  return [...one('sender'), ...one('receiver')];
}

// ------------------------------------------------------------------ world

export type RefCondition = 'free' | 'discrete' | 'continuum';
export const REF_CONDITIONS: RefCondition[] = ['free', 'discrete', 'continuum'];
export const senderConfined = (c: RefCondition) => c !== 'free';

/** The targets each condition is evolved on. */
export function refTargets(cond: RefCondition): number[] {
  if (cond === 'free') return Array.from({ length: 10 }, (_, k) => (k * TAU) / 10);
  if (cond === 'discrete') return Array.from({ length: 4 }, (_, k) => Math.PI / 2 + (k * Math.PI) / 3);
  return Array.from({ length: 10 }, (_, k) => Math.PI / 2 + (k * Math.PI) / 9);
}

/** a mod 2π in [0, 2π). */
export const wrapAngle = (a: number) => ((a % TAU) + TAU) % TAU;
/** Distance between two angles along the circle, in [0, π]. */
export function arc(a: number, b: number): number {
  const d = wrapAngle(a - b);
  return d > Math.PI ? TAU - d : d;
}

/** The angular sensors of an agent at `self` seeing the other at `other`: [counterclockwise, clockwise]. */
export function angularSensors(self: number, other: number, out: Float64Array, o = 0): void {
  const ccw = wrapAngle(other - self), cw = wrapAngle(self - other);
  out[o] = ccw < REF_RANGE ? 1 - ccw / REF_RANGE : 0;
  out[o + 1] = cw < REF_RANGE ? 1 - cw / REF_RANGE : 0;
}

/** The bearing sensors for angle θ: (sin θ + 1)/2 and (cos θ + 1)/2. */
export function bearingSensors(theta: number, out: Float64Array, o = 2): void {
  out[o] = (detSin(theta) + 1) / 2;
  out[o + 1] = (detCos(theta) + 1) / 2;
}

export interface RefOptions {
  /** Sever the agents' view of each other from this time on (each sensor reads 0). */
  blindAt?: number;
  /** Replace the sender with a recording of its positions (one per step, REF_STEPS + 1 of them). */
  senderPath?: ArrayLike<number>;
}

export interface RefRun {
  score: number;
  d1: number;
  d2: number;
  /** Final receiver angle in [0, 2π). */
  final: number;
  /** Every step's sender position (unwrapped), REF_STEPS + 1 values. */
  senderPath: Float64Array;
  /** Recorded every `every` steps when asked; positions unwrapped. */
  t: number[];
  sender: number[];
  receiver: number[];
  /** Whether the agents sense each other at each recorded step. */
  contact: boolean[];
  senderOut: number[][];
  receiverOut: number[][];
}

function stepCircuit(c: RefCircuit, y: Float64Array, out: Float64Array, sens: Float64Array, dy: Float64Array) {
  for (let j = 0; j < REF_N; j++) {
    let net = 0;
    if (j < REF_INTER) for (let i = 0; i < REF_SENSORS; i++) net += c.sensorW[i * REF_INTER + j] * sens[i];
    for (let k = 0; k < REF_INTER; k++) net += c.w[k * REF_N + j] * out[k];
    dy[j] = (net - y[j]) / c.taus[j];
  }
  for (let j = 0; j < REF_N; j++) {
    y[j] += REF_DT * dy[j];
    out[j] = 1 / (1 + detExp(-(y[j] + c.biases[j])));
  }
}

/** One trial: the sender starts at 0, the receiver at `offset`, and the sender is told the target's bearing. */
export function runRef(p: RefPair, cond: RefCondition, target: number, offset: number, opts: RefOptions = {}, record = false, every = 5): RefRun {
  const ys = new Float64Array(REF_N), os = new Float64Array(REF_N), yr = new Float64Array(REF_N), or = new Float64Array(REF_N);
  const ss = new Float64Array(REF_SENSORS), sr = new Float64Array(REF_SENSORS), dy = new Float64Array(REF_N);
  for (let i = 0; i < REF_N; i++) { os[i] = 1 / (1 + detExp(-p.sender.biases[i])); or[i] = 1 / (1 + detExp(-p.receiver.biases[i])); }
  let s = 0, r = offset, d1 = 0;
  const run: RefRun = { score: 0, d1: 0, d2: 0, final: 0, senderPath: new Float64Array(REF_STEPS + 1), t: [], sender: [], receiver: [], contact: [], senderOut: [], receiverOut: [] };
  const confined = senderConfined(cond);
  const snap = (k: number) => {
    run.t.push(k * REF_DT); run.sender.push(s); run.receiver.push(r);
    run.contact.push(arc(s, r) < REF_RANGE && !(opts.blindAt !== undefined && k * REF_DT >= opts.blindAt));
    run.senderOut.push(Array.from(os)); run.receiverOut.push(Array.from(or));
  };
  for (let k = 0; k < REF_STEPS; k++) {
    run.senderPath[k] = s;
    if (record && k % every === 0) snap(k);
    if (k === REF_STEPS1) d1 = arc(r, target);
    const blind = opts.blindAt !== undefined && k * REF_DT >= opts.blindAt;
    if (blind) { ss[0] = ss[1] = sr[0] = sr[1] = 0; } else { angularSensors(s, r, ss, 0); angularSensors(r, s, sr, 0); }
    bearingSensors(target - s, ss, 2);
    bearingSensors(r, sr, 2);
    stepCircuit(p.sender, ys, os, ss, dy);
    stepCircuit(p.receiver, yr, or, sr, dy);
    if (opts.senderPath) s = opts.senderPath[k + 1];
    else {
      s += REF_DT * REF_SPEED * (os[REF_INTER] - os[REF_INTER + 1]);
      if (confined) s = Math.max(-SENDER_LIMIT, Math.min(SENDER_LIMIT, s));
    }
    r += REF_DT * REF_SPEED * (or[REF_INTER] - or[REF_INTER + 1]);
  }
  run.senderPath[REF_STEPS] = s;
  if (record) snap(REF_STEPS);
  run.d1 = d1;
  run.d2 = arc(r, target);
  run.final = wrapAngle(r);
  run.score = 1 - (run.d1 + run.d2) / TAU;
  return run;
}

/** Mean trial score over the condition's targets and the six starting offsets (the paper's fitness). */
export function refScore(p: RefPair, cond: RefCondition, targets = refTargets(cond)): number {
  let sum = 0;
  for (const t of targets) for (const o of REF_OFFSETS) sum += runRef(p, cond, t, o).score;
  return sum / (targets.length * REF_OFFSETS.length);
}
