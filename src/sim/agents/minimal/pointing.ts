// Accurate pointing (Beer 1996, "Toward the evolution of dynamical neural networks for minimally cognitive behavior", §6):
// a stationary agent with five rays and a transparent one-joint arm of length 45 points at the centre of a circle of
// diameter 26 at arm's length. A bilaterally symmetric feedforward circuit, 5 ray neurons → 3 interneurons → 2 motor
// neurons, with the motor neurons also reading two arm angle sensors: 18 parameters. Two sensor settings follow the
// paper: ray bias and gain evolved in [−10, 0] and [1, 15], which tends to give binary rays, and both fixed to the
// paper's "near-optimal" −9.1 and 15 (16 parameters). There is no C++ for this experiment; the model follows the paper,
// with the assumptions listed in `pointingAssumptions`.

import { mapSearchParameter } from '../../core/tsearch';
import { CTRNN, type CTRNNParams } from '../../core/ctrnn';
import { MovingCircle, ProximityAgent, type Eye } from './body';
import { Pi } from '../visual/body';

export const pointEye: Eye = { rays: 5, length: 220, angle: Pi / 6 };
export const ARM_LENGTH = 45;
/** The arm's range: π/4 in all, so ±π/8 (the paper gives the range, not how it splits). */
export const ARM_MAX = Pi / 8;
/** Objects appear over the same width (the paper's MaxEvaluationAngle, π/4). */
export const OBJECT_MAX = Pi / 8;
export const ARM_GAIN = 0.1;
export const POINT_TAU = 0.75;
/** Trial length and the stretch over which the arm must hold still on target (see `pointingAssumptions`). */
export const POINT_T = 30;
export const HOLD_FROM = 20;
export const POINT_DT = 0.1;
export const OBJECT_DISTANCE = ARM_LENGTH;
export const OBJECT_DIAMETER = 26;
export const NEAR_OPTIMAL = { bias: -9.1, gain: 15 };

export type PointMode = 'evolved' | 'fixed';

export const pointingAssumptions = [
  'The arm\'s angular range of π/4 is taken as ±π/8, the same as the range of object angles (the paper\'s MaxEvaluationAngle).',
  'Objects sit with their centres 45 from the agent\'s centre (the arm\'s length); the rays start at the body\'s edge, as in the other visual agents. With these, the paper\'s near-optimal ray bias and gain give its Figure 9a: about 0 for rays that graze the object, almost 1 for rays that hit its front.',
  'Arm angle sensors read max(0, ±angle / (π/8)): 0 with the arm centred, 1 at the extreme on the side opposite the sensor. They add straight to the motor neurons\' inputs.',
  'M1 turns the arm right (positive angles): angular velocity = 0.1 (M1 − M2). The arm stops at its limits.',
  'The 15 evaluation trials put the object at 15 evenly spaced angles from −π/8 to π/8, with the arm centred at the start.',
  'Error is the mean |object angle − arm angle| over time 20 to 30, not the arm\'s angle at time 20 as in the paper. Agents evolved on the paper\'s measure learned to time a moving arm: one held its arm at an unstable balance and let it run away so that it passed the target just as the trial ended. Averaging over the last 10 of 30 time units rewards arriving and holding still.',
  'Interneuron and motor gains are 1, all time constants 0.75, biases and weights in [−5, 5].',
  'Search: this site\'s TSearch, not the paper\'s evolution strategy.',
];

/** Neurons: rays S1–S5 (left to right), interneurons N1–N3, motors M1 (turns right) and M2. */
export const POINT_N = 10;
const S = (i: number) => i, NI = (j: number) => 5 + j, M1 = 8, M2 = 9;
const mirrorS = (i: number) => 4 - i, mirrorN = (j: number) => 2 - j;

interface Gene { label: string; set: (c: CTRNNParams, v: number, aw: number[]) => void; range: 'bias' | 'weight' | 'sensorBias' | 'gain' }

function genes(mode: PointMode): Gene[] {
  const g: Gene[] = [];
  if (mode === 'evolved') {
    g.push({ label: 'θ S', range: 'sensorBias', set: (c, v) => { for (let i = 0; i < 5; i++) c.biases[S(i)] = v; } });
    g.push({ label: 'g S', range: 'gain', set: (c, v) => { for (let i = 0; i < 5; i++) c.gains[S(i)] = Math.max(v, 1e-6); } });
  }
  g.push({ label: 'θ N1/N3', range: 'bias', set: (c, v) => { c.biases[NI(0)] = v; c.biases[NI(2)] = v; } });
  g.push({ label: 'θ N2', range: 'bias', set: (c, v) => { c.biases[NI(1)] = v; } });
  // Sensor → interneuron weights in mirror pairs: (S_i → N_j) with (S_{4−i} → N_{2−j})
  const seen = new Set<string>();
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const k = `${i},${j}`;
    if (seen.has(k)) continue;
    const mi = mirrorS(i), mj = mirrorN(j);
    seen.add(k); seen.add(`${mi},${mj}`);
    g.push({ label: `w S${i + 1}→N${j + 1}`, range: 'weight', set: (c, v) => { c.weights[S(i) * POINT_N + NI(j)] = v; c.weights[S(mi) * POINT_N + NI(mj)] = v; } });
  }
  g.push({ label: 'w N1→M1', range: 'weight', set: (c, v) => { c.weights[NI(0) * POINT_N + M1] = v; c.weights[NI(2) * POINT_N + M2] = v; } });
  g.push({ label: 'w N1→M2', range: 'weight', set: (c, v) => { c.weights[NI(0) * POINT_N + M2] = v; c.weights[NI(2) * POINT_N + M1] = v; } });
  g.push({ label: 'w N2→M1', range: 'weight', set: (c, v) => { c.weights[NI(1) * POINT_N + M1] = v; c.weights[NI(1) * POINT_N + M2] = v; } });
  g.push({ label: 'θ M', range: 'bias', set: (c, v) => { c.biases[M1] = v; c.biases[M2] = v; } });
  // Arm angle sensors: A1 reads right-of-centre angles, A2 left; same-side and cross weights
  g.push({ label: 'w A1→M1', range: 'weight', set: (_c, v, aw) => { aw[0] = v; } });
  g.push({ label: 'w A1→M2', range: 'weight', set: (_c, v, aw) => { aw[1] = v; } });
  return g;
}

export function pointGenomeSize(mode: PointMode): number {
  return genes(mode).length;
}

export function pointGenomeLabels(mode: PointMode): string[] {
  return genes(mode).map((g) => g.label);
}

const RANGES = { bias: [-5, 5], weight: [-5, 5], sensorBias: [-10, 0], gain: [1, 15] } as const;

export interface Pointer {
  mode: PointMode;
  circuit: CTRNNParams;
  /** Weights from arm angle sensor A1 to M1 and to M2 (A2 mirrors them: A2→M2 and A2→M1). */
  armWeights: [number, number];
}

export function decodePointer(genome: ArrayLike<number>, mode: PointMode): Pointer {
  const c: CTRNNParams = { size: POINT_N, taus: new Array(POINT_N).fill(POINT_TAU), biases: new Array(POINT_N).fill(0), gains: new Array(POINT_N).fill(1), weights: new Array(POINT_N * POINT_N).fill(0) };
  if (mode === 'fixed') for (let i = 0; i < 5; i++) { c.biases[i] = NEAR_OPTIMAL.bias; c.gains[i] = NEAR_OPTIMAL.gain; }
  const aw = [0, 0];
  genes(mode).forEach((gene, k) => { const [lo, hi] = RANGES[gene.range]; gene.set(c, mapSearchParameter(genome[k], lo, hi), aw); });
  return { mode, circuit: c, armWeights: [aw[0], aw[1]] };
}

/** The object's centre for an angle from straight ahead (positive to the right). */
export function objectAt(angle: number): { x: number; y: number } {
  return { x: OBJECT_DISTANCE * Math.sin(angle), y: OBJECT_DISTANCE * Math.cos(angle) };
}

export interface PointRun {
  t: number[];
  arm: number[];
  /** Ray sensor outputs (5 per sample). */
  rays: number[][];
  /** The arm's angle at the end, and its mean absolute error from the object over the holding stretch. */
  final: number;
  holdError: number;
}

/** One trial: the arm starts centred; returns its final angle (and, if `record`, the run). */
export function pointTrial(p: Pointer, objAngle: number, record = false, distance = OBJECT_DISTANCE): PointRun {
  const ns = CTRNN.fromParams(p.circuit);
  const agent = new ProximityAgent(ns, pointEye, 0);
  agent.reset(0);
  const o = new MovingCircle(distance * Math.sin(objAngle), distance * Math.cos(objAngle), 0, 0, OBJECT_DIAMETER);
  let arm = 0;
  const run: PointRun = { t: [], arm: [], rays: [], final: 0, holdError: 0 };
  const hold = Math.round(HOLD_FROM / POINT_DT);
  let err = 0;
  const steps = Math.round(POINT_T / POINT_DT);
  for (let s = 0; s < steps; s++) {
    if (record) { run.t.push(s * POINT_DT); run.arm.push(arm); run.rays.push(Array.from(ns.outputs.slice(0, 5))); }
    const a1 = Math.max(0, arm / ARM_MAX), a2 = Math.max(0, -arm / ARM_MAX);
    ns.externalInputs[M1] = p.armWeights[0] * a1 + p.armWeights[1] * a2;
    ns.externalInputs[M2] = p.armWeights[0] * a2 + p.armWeights[1] * a1;
    agent.step(POINT_DT, [o]);
    arm += POINT_DT * ARM_GAIN * (ns.outputs[M1] - ns.outputs[M2]);
    if (arm > ARM_MAX) arm = ARM_MAX;
    else if (arm < -ARM_MAX) arm = -ARM_MAX;
    if (s + 1 >= hold) err += Math.abs(objAngle - arm);
  }
  run.holdError = err / (steps - hold + 1);
  if (record) { run.t.push(steps * POINT_DT); run.arm.push(arm); run.rays.push(Array.from(ns.outputs.slice(0, 5))); }
  run.final = arm;
  return run;
}

export const POINT_EVAL_ANGLES = Array.from({ length: 15 }, (_, i) => -OBJECT_MAX + (i * 2 * OBJECT_MAX) / 14);

/** The paper's accuracy, 1 − mean error / (π/4), with the error averaged over the holding stretch. */
export function pointAccuracy(p: Pointer, angles: number[] = POINT_EVAL_ANGLES): number {
  let err = 0;
  for (const a of angles) err += pointTrial(p, a).holdError;
  return 1 - err / (angles.length * 2 * OBJECT_MAX);
}
