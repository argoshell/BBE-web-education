// Self/nonself discrimination (Slocum, Downey & Beer 2000, §4): a stationary agent of size 20 with 7 rays over π/4 swings
// a transparent arm of length 25 carrying an opaque hand of diameter 5, and must catch falling circles of diameter 20 with
// the hand. Its own hand shows up in its rays like any object; a pair of arm angle sensors tells it where the hand is.
// There is no C++ for this experiment: the model follows the paper, with the assumptions in `selfAssumptions`.

import { CTRNN, type CTRNNParams } from '../../core/ctrnn';
import { RandomState } from '../../core/random';
import { mapSearchParameter } from '../../core/tsearch';
import { InputGain, Pi, VisualObject, type Ray } from '../visual/body';
import { decode, genomeSize, type Arch, type Ranges } from './network';

export const SELF_SIZE = 20;
export const SELF_RAYS = 7;
export const SELF_RAY_LENGTH = 160;
export const SELF_VISUAL_ANGLE = Pi / 4;
export const SELF_ARM = 25;
export const HAND_SIZE = 5;
export const ARM_LIMIT = Pi / 2;
export const SELF_ARM_GAIN = 0.15;
export const VISION_EDGE = Pi / 8;
export const SELF_OBJECT_SIZE = 20;
export const SELF_FALL = 4;
export const SELF_START_Y = 160;
export const SELF_DT = 0.1;

/** 7 ray neurons → 6 fully interconnected interneurons → 2 motor neurons (M1 swings the arm right). */
export const selfArch: Arch = { sensors: 7, inter: 6, sensorToMotor: false, motorRecurrent: false, evolveTau: true };
export const selfRanges: Ranges = { weight: [-5, 5], bias: [-5, 5], sensorBias: [-10, 0], gain: [1, 5], tau: [1, 2] };
const N = 15, FIRST_INTER = 7;

export const selfAssumptions = [
  'The circuit is this site\'s symmetric layout (src/sim/agents/minimal/network.ts) with 7 rays, 6 interneurons and 2 motor neurons, plus weights from the two arm angle sensors to the interneurons: 71 parameters, where the paper has 74.',
  'Arm angle sensors read 0.1 + 0.8 · max(0, ±angle) / (π/8): 0.1 with the arm centred and 0.9 at the edge of vision, continuing linearly beyond it; each feeds the interneurons as an external input.',
  'M1 swings the arm right: angular velocity = 0.15 (M1 − M2); the arm stops at ±π/2. The arm is transparent; the hand is an opaque circle of diameter 5 at its end.',
  'Objects start at height 160 above the agent\'s centre with an offset in [−24, 24] and fall at 4; the horizontal velocity is set so that the object crosses the arc of the hand (radius 25) at an angle in [−π/8, π/8]. The trial ends when the object\'s centre reaches that arc. The arm starts at an edge of vision (±π/8), as in the paper\'s Figure 7; random test trials start it anywhere in between.',
  'Each trial scores 1 − min(error, π/4) / (π/4), with the error the angle between the hand and the object at the end. Evaluation uses 30 trials throughout (the paper added them 5 at a time).',
  'Search: this site\'s TSearch with the paper\'s population (100), generations (1000), mutation variance 0.1, crossover probability 0.5 and elitist fraction 5%.',
];

export interface SelfController {
  circuit: CTRNNParams;
  /** Weights from the right-reading arm sensor to interneurons N1..N6; the left-reading one mirrors them (left → N(7−k) = right → Nk). */
  armW: number[];
}

export function selfGenomeSize(): number {
  return genomeSize(selfArch) + 6;
}

export function decodeSelf(g: ArrayLike<number>): SelfController {
  const base = genomeSize(selfArch);
  const circuit = decode(g, selfArch, selfRanges);
  const armW = [0, 1, 2, 3, 4, 5].map((k) => mapSearchParameter(g[base + k], selfRanges.weight[0], selfRanges.weight[1]));
  return { circuit, armW };
}

/** Arm angle sensor outputs (right-reading, left-reading). */
export function armSensors(angle: number): [number, number] {
  return [0.1 + (0.8 * Math.max(0, angle)) / VISION_EDGE, 0.1 + (0.8 * Math.max(0, -angle)) / VISION_EDGE];
}

export interface SelfTrial {
  x0: number;
  /** Angle (from straight up) at which the object crosses the hand's arc. */
  phi: number;
  /** The arm's starting angle. */
  arm0: number;
}

export function trialVelocity(t: SelfTrial): number {
  const fx = SELF_ARM * Math.sin(t.phi), fy = SELF_ARM * Math.cos(t.phi);
  return (fx - t.x0) / ((SELF_START_Y - fy) / SELF_FALL);
}

export interface SelfOptions {
  /** Arm angle sensors read 0. */
  lesionArm?: boolean;
  /** The hand casts no image in the rays. */
  transparentHand?: boolean;
  /** The hand's image appears mirrored, at minus the arm's angle, while the arm moves as usual. */
  mirrorHand?: boolean;
  noObject?: boolean;
}

export interface SelfRun {
  t: number[]; arm: number[]; objAngle: number[]; objX: number[]; objY: number[];
  /** Ray lengths at each recorded step. */
  rays: number[][];
  /** Whether each ray's nearest hit was the hand. */
  handRays: boolean[][];
  /** Whether each ray would hit the object if the hand weren't there. */
  objRays: boolean[][];
  error: number; finalArm: number; finalObj: number;
}

/** Ray angles from vertical, left to right. */
export function selfRayAngle(i: number): number {
  return -SELF_VISUAL_ANGLE / 2 + (i * SELF_VISUAL_ANGLE) / (SELF_RAYS - 1);
}

const RAY_GEOM = Array.from({ length: SELF_RAYS }, (_, i) => {
  const th = selfRayAngle(i), vertical = Math.abs(th) < 1e-7;
  return { m: vertical ? Infinity : 1 / Math.tan(th), sx: vertical ? 0 : (SELF_SIZE / 2) * Math.sin(th), sy: (SELF_SIZE / 2) * Math.cos(th) };
});

function castRays(rays: Ray[], objs: VisualObject[]): void {
  for (let i = 0; i < SELF_RAYS; i++) {
    const g = RAY_GEOM[i], r = rays[i];
    r.m = g.m; r.startX = g.sx; r.startY = g.sy; r.b = g.m === Infinity ? 0 : g.sy - g.m * g.sx; r.length = SELF_RAY_LENGTH;
    for (const o of objs) o.rayIntersection(r);
  }
}

/** One trial. With `record`, keeps every `every`th step. */
export function runSelf(c: SelfController, trial: SelfTrial, opts: SelfOptions = {}, record = false, every = 2): SelfRun {
  const ns = CTRNN.fromParams(c.circuit);
  ns.randomizeCircuitState(0, 0, new RandomState(1));
  const vx = trialVelocity(trial);
  const obj = new VisualObject('circle', trial.x0, SELF_START_Y, -SELF_FALL, SELF_OBJECT_SIZE);
  const hand = new VisualObject('circle', 0, SELF_ARM, 0, HAND_SIZE);
  const rays: Ray[] = Array.from({ length: SELF_RAYS }, () => ({ m: 0, b: 0, startX: 0, startY: 0, length: SELF_RAY_LENGTH }));
  const handOnly: Ray[] = Array.from({ length: SELF_RAYS }, () => ({ m: 0, b: 0, startX: 0, startY: 0, length: SELF_RAY_LENGTH }));
  let arm = trial.arm0;
  const objOnly: Ray[] = Array.from({ length: SELF_RAYS }, () => ({ m: 0, b: 0, startX: 0, startY: 0, length: SELF_RAY_LENGTH }));
  const run: SelfRun = { t: [], arm: [], objAngle: [], objX: [], objY: [], rays: [], handRays: [], objRays: [], error: NaN, finalArm: NaN, finalObj: NaN };
  const objs = opts.noObject ? [] : [obj];
  const look = () => {
    const seenAt = opts.mirrorHand ? -arm : arm;
    hand.cx = SELF_ARM * Math.sin(seenAt); hand.cy = SELF_ARM * Math.cos(seenAt);
    castRays(rays, opts.transparentHand ? objs : [...objs, hand]);
  };
  const snap = (time: number) => {
    castRays(handOnly, [hand]);
    castRays(objOnly, objs);
    run.t.push(time); run.arm.push(arm); run.objX.push(obj.cx); run.objY.push(obj.cy);
    run.objAngle.push(Math.atan2(obj.cx, obj.cy));
    run.rays.push(rays.map((r) => r.length));
    run.handRays.push(rays.map((r, i) => !opts.transparentHand && r.length < SELF_RAY_LENGTH && Math.abs(handOnly[i].length - r.length) < 1e-9));
    run.objRays.push(objOnly.map((r) => r.length < SELF_RAY_LENGTH));
  };
  let n = 0;
  for (; n < 5000; n++) {
    look();
    if (record && n % every === 0) snap(n * SELF_DT);
    for (let i = 0; i < SELF_RAYS; i++) ns.externalInputs[i] = (InputGain * (SELF_RAY_LENGTH - rays[i].length)) / SELF_RAY_LENGTH;
    const [sr, sl] = opts.lesionArm ? [0, 0] : armSensors(arm);
    for (let k = 0; k < 6; k++) ns.externalInputs[FIRST_INTER + k] = c.armW[k] * sr + c.armW[5 - k] * sl;
    ns.eulerStep(SELF_DT);
    arm += SELF_DT * SELF_ARM_GAIN * (ns.outputs[N - 2] - ns.outputs[N - 1]);
    if (arm > ARM_LIMIT) arm = ARM_LIMIT; else if (arm < -ARM_LIMIT) arm = -ARM_LIMIT;
    obj.cx += SELF_DT * vx; obj.cy += SELF_DT * -SELF_FALL;
    if (Math.hypot(obj.cx, obj.cy) <= SELF_ARM) break;
  }
  const phi = Math.atan2(obj.cx, obj.cy);
  run.finalArm = arm; run.finalObj = phi; run.error = Math.abs(arm - phi);
  if (record) { look(); snap((n + 1) * SELF_DT); }
  return run;
}

/** 30 evaluation trials: offsets −24, 0, 24 × 5 crossing angles over ±π/8 × the arm starting at either edge of vision. */
export const SELF_EVAL_TRIALS: SelfTrial[] = (() => {
  const out: SelfTrial[] = [];
  for (const arm0 of [-VISION_EDGE, VISION_EDGE]) for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) out.push({ x0: -24 + 24 * i, phi: -VISION_EDGE + (2 * VISION_EDGE * j) / 4, arm0 });
  return out;
})();

export function randomSelfTrials(n: number, seed: number): SelfTrial[] {
  const rs = new RandomState(seed);
  return Array.from({ length: n }, () => ({ x0: rs.uniformRandom(-24, 24), phi: rs.uniformRandom(-VISION_EDGE, VISION_EDGE), arm0: rs.uniformRandom(-VISION_EDGE, VISION_EDGE) }));
}

export function selfScore(c: SelfController, trials: SelfTrial[] = SELF_EVAL_TRIALS, opts: SelfOptions = {}): number {
  let s = 0;
  for (const t of trials) s += 1 - Math.min(runSelf(c, t, opts).error, Pi / 4) / (Pi / 4);
  return s / trials.length;
}

