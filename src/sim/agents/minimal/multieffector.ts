// The agent of Williams & Beer (2013), "Environmental feedback drives multiple behaviors from the same neural circuit"
// (ECAL 2013, pp. 268-275): a circular agent at the bottom of the world catches falling circles with two sets of
// effectors, wheels (a pure horizontal force) and a single leg with a foot, under three motor conditions: wheels only
// (leg lesioned), walking only (wheels lesioned) and walking and wheels. One fixed circuit, with no signal telling it which
// condition it is in. No code was published; this follows the paper's Methods section, with the assumptions listed in
// `multiAssumptions`. Coordinates: x to the right, y up, the agent's centre at the origin.

import { mapSearchParameter } from '../../core/tsearch';

export const MULTI_BODY = 30;
export const MULTI_RAYS = 7;
export const MULTI_RAY_LENGTH = 220;
/** The rays span π/3 (the fraction is damaged in the copy on hand, but the denominator reads 3). */
export const MULTI_VISUAL_ANGLE = Math.PI / 3;
export const MULTI_OBJECT = 40;
export const MULTI_FALL_SPEED = 1;
export const MULTI_DT = 0.1;
/** Horizontal offsets of the circles: [−150, 150]. */
export const MULTI_MAX_OFFSET = 150;
/** The circle's lower edge starts this far above the agent's top: the rays' reach. */
export const MULTI_START_GAP = 220;
export const MULTI_FALL_TIME = MULTI_START_GAP / MULTI_FALL_SPEED;
export const MULTI_STEPS = Math.round(MULTI_FALL_TIME / MULTI_DT);

export const WHEEL_FORCE = 6;
export const LEG_FORCE = 8;
export const LEG_TORQUE = 5;
export const LEG_OMEGA = 5;
export const LEG_LIMIT = Math.PI / 4;
export const LEG_LENGTH = 15;
export const FRICTION = 1;

export const multiAssumptions = [
  'Body diameter 30; 7 rays of length 220 spread evenly over π/3, starting at the body\'s edge; each reads (220 − length) / 220, as in the categorical perception agents the paper says this part follows.',
  'Circles of diameter 40 start with their lower edge 220 above the agent\'s top (the rays\' reach) and fall at 1 until it reaches the agent\'s top, 220 time units; the score is (150 − min(d, 150)) / 150 with d the horizontal distance then.',
  'Motion is overdamped, as in the relational categorization agent of the same group: the body\'s velocity is the net force of wheels and leg, less a friction of 1 (no motion unless the force exceeds 1).',
  'Wheels: force 6 (R − L) from a left and a right motor neuron. Leg (after Beer\'s legged agent, made two-way): with the foot down (foot neuron above 0.5) it pushes the body with force 8 (SL − SR) and the foot stays planted, the leg stretching so that its angle follows the body; with the foot up the body gets no force from it and the leg swings with angular acceleration 5 (SR − SL), up to the paper\'s maximum angular velocity of 5. The paper\'s "maximum torque of 5" is read as that acceleration.',
  'The leg\'s angle stays within ±π/4: with the foot down, the body cannot move past the point where the leg reaches either limit (its velocity drops to 0 there). The leg is 15 long, Beer\'s legged agent\'s length; the hip is at the body\'s centre.',
  'A lesioned effector does nothing: without wheels their force is 0; without the leg the foot stays up and the leg does not move.',
  'The circuit: the 7 rays feed 7 fully interconnected interneurons, which feed 5 motor neurons (left and right wheel, left and right swing, foot) with no connections among the motor neurons; gains are 1. The layout is mirror symmetric (rays, interneurons and the left and right motor pairs mirror each other; the foot neuron is its own mirror): 82 parameters, time constants in [1, 20], biases and weights in [−16, 16].',
  'Search: this site\'s TSearch, not the paper\'s genetic algorithm, staged as in the paper (walking only until 90%, then all three conditions).',
];

// ------------------------------------------------------------------ circuit

export const INTER = 7;
export const MOTORS = 5;
export const NEURONS = INTER + MOTORS;
/** Motor neuron indices within the circuit. */
export const M_WL = INTER, M_WR = INTER + 1, M_SL = INTER + 2, M_SR = INTER + 3, M_FOOT = INTER + 4;

export interface MultiController {
  /** Time constants, biases: interneurons 0-6, then the motor neurons WL, WR, SL, SR, foot. */
  taus: Float64Array;
  biases: Float64Array;
  /** sensorW[ray * INTER + j]: ray to interneuron j. */
  sensorW: Float64Array;
  /** w[from * NEURONS + to]; only interneuron rows are nonzero. */
  w: Float64Array;
}

const mirrorRay = (i: number) => MULTI_RAYS - 1 - i;
const mirrorNeuron = (i: number) => {
  if (i < INTER) return INTER - 1 - i;
  if (i === M_WL) return M_WR;
  if (i === M_WR) return M_WL;
  if (i === M_SL) return M_SR;
  if (i === M_SR) return M_SL;
  return M_FOOT;
};

type Slot = { kind: 'tau' | 'bias'; i: number } | { kind: 'sensor'; i: number } | { kind: 'w'; i: number };

interface Layout { slots: Slot[][]; labels: string[] }

/** Every parameter, grouped into mirror orbits: one gene per orbit. */
function buildLayout(): Layout {
  const seen = new Set<string>();
  const slots: Slot[][] = [];
  const labels: string[] = [];
  const name = (i: number) => (i < INTER ? `N${i + 1}` : ['WL', 'WR', 'SL', 'SR', 'Foot'][i - INTER]);
  const add = (a: Slot, b: Slot, label: string) => {
    const ka = `${a.kind}${a.i}`;
    if (seen.has(ka)) return;
    seen.add(ka);
    seen.add(`${b.kind}${b.i}`);
    slots.push(ka === `${b.kind}${b.i}` ? [a] : [a, b]);
    labels.push(label);
  };
  for (let i = 0; i < NEURONS; i++) add({ kind: 'tau', i }, { kind: 'tau', i: mirrorNeuron(i) }, `τ ${name(i)}`);
  for (let i = 0; i < NEURONS; i++) add({ kind: 'bias', i }, { kind: 'bias', i: mirrorNeuron(i) }, `θ ${name(i)}`);
  for (let r = 0; r < MULTI_RAYS; r++) for (let j = 0; j < INTER; j++)
    add({ kind: 'sensor', i: r * INTER + j }, { kind: 'sensor', i: mirrorRay(r) * INTER + mirrorNeuron(j) }, `w S${r + 1}→${name(j)}`);
  for (let f = 0; f < INTER; f++) for (let t = 0; t < NEURONS; t++)
    add({ kind: 'w', i: f * NEURONS + t }, { kind: 'w', i: mirrorNeuron(f) * NEURONS + mirrorNeuron(t) }, `w ${name(f)}→${name(t)}`);
  return { slots, labels };
}

const LAYOUT = buildLayout();

export function multiGenomeSize(): number {
  return LAYOUT.slots.length;
}

export function multiGenomeLabels(): string[] {
  return LAYOUT.labels.slice();
}

/** Genes in [−1, 1] → circuit: time constants in [1, 20], biases and weights in [−16, 16]. */
export function decodeMulti(g: ArrayLike<number>): MultiController {
  const c: MultiController = {
    taus: new Float64Array(NEURONS), biases: new Float64Array(NEURONS),
    sensorW: new Float64Array(MULTI_RAYS * INTER), w: new Float64Array(NEURONS * NEURONS),
  };
  LAYOUT.slots.forEach((orbit, k) => {
    for (const s of orbit) {
      if (s.kind === 'tau') c.taus[s.i] = mapSearchParameter(g[k], 1, 20, 1);
      else if (s.kind === 'bias') c.biases[s.i] = mapSearchParameter(g[k], -16, 16);
      else if (s.kind === 'sensor') c.sensorW[s.i] = mapSearchParameter(g[k], -16, 16);
      else c.w[s.i] = mapSearchParameter(g[k], -16, 16);
    }
  });
  return c;
}

// ------------------------------------------------------------------ body and world

export type MultiCondition = 'wheels' | 'walking' | 'both';
export const MULTI_CONDITIONS: MultiCondition[] = ['wheels', 'walking', 'both'];
export const hasWheels = (c: MultiCondition) => c !== 'walking';
export const hasLeg = (c: MultiCondition) => c !== 'wheels';

export interface MultiOptions {
  /** Switch to another condition at this time. */
  switchTo?: MultiCondition;
  switchAt?: number;
  /** Remove the circle from view at this time (it keeps falling, unseen). */
  removeAt?: number;
  /** Drive the effectors with these recorded motor outputs (5 per step) instead of the circuit. */
  playback?: Float64Array;
}

export interface MultiRun {
  /** Score in [0, 1]. */
  perf: number;
  /** Final horizontal distance between agent and circle. */
  distance: number;
  /** All five motor outputs at every step (for playback). */
  motors: Float64Array;
  /** Recorded every `every` steps when asked. */
  t: number[];
  x: number[];
  objX: number;
  objY: number[];
  legAngle: number[];
  foot: number[];
  rays: number[][];
  outputs: number[][];
}

/** The body: position, leg angle and angular velocity, and where the foot was planted. */
export interface BodyState { x: number; legAngle: number; omega: number; footDown: boolean; footX: number; footH: number }

export function newBody(): BodyState {
  return { x: 0, legAngle: 0, omega: 0, footDown: false, footX: 0, footH: LEG_LENGTH };
}

/** Move the body one step under the five motor outputs o[offset..offset+4] (WL, WR, SL, SR, Foot) in condition `cond`. */
export function stepBody(b: BodyState, o: ArrayLike<number>, offset: number, cond: MultiCondition, dt: number): void {
  const wheels = hasWheels(cond), leg = hasLeg(cond);
  let force = wheels ? WHEEL_FORCE * (o[offset + 1] - o[offset + 0]) : 0;
  if (leg) {
    const down = o[offset + 4] > 0.5;
    if (down && !b.footDown) {
      b.footX = b.x + LEG_LENGTH * Math.sin(b.legAngle);
      b.footH = LEG_LENGTH * Math.cos(b.legAngle);
      b.omega = 0;
    }
    b.footDown = down;
    if (down) force += LEG_FORCE * (o[offset + 2] - o[offset + 3]);
  } else b.footDown = false;
  let v = Math.abs(force) <= FRICTION ? 0 : force - Math.sign(force) * FRICTION;
  if (b.footDown) {
    // The planted leg's angle follows the body; the body cannot carry it past either limit.
    const minX = b.footX - b.footH * Math.tan(LEG_LIMIT), maxX = b.footX + b.footH * Math.tan(LEG_LIMIT);
    let nx = b.x + dt * v;
    if (nx > maxX && v > 0) { nx = Math.max(b.x, maxX); v = 0; }
    if (nx < minX && v < 0) { nx = Math.min(b.x, minX); v = 0; }
    b.x = nx;
    b.legAngle = Math.atan2(b.footX - b.x, b.footH);
  } else {
    b.x += dt * v;
    if (leg) {
      b.omega += dt * LEG_TORQUE * (o[offset + 3] - o[offset + 2]);
      if (b.omega > LEG_OMEGA) b.omega = LEG_OMEGA;
      if (b.omega < -LEG_OMEGA) b.omega = -LEG_OMEGA;
      b.legAngle += dt * b.omega;
      if (b.legAngle > LEG_LIMIT) { b.legAngle = LEG_LIMIT; b.omega = 0; }
      if (b.legAngle < -LEG_LIMIT) { b.legAngle = -LEG_LIMIT; b.omega = 0; }
    }
  }
}

const RAY_SIN = new Float64Array(MULTI_RAYS), RAY_COS = new Float64Array(MULTI_RAYS);
for (let i = 0; i < MULTI_RAYS; i++) {
  const th = -MULTI_VISUAL_ANGLE / 2 + (i * MULTI_VISUAL_ANGLE) / (MULTI_RAYS - 1);
  RAY_SIN[i] = Math.sin(th);
  RAY_COS[i] = Math.cos(th);
}

/** Ray i's direction angle from vertical (negative to the left). */
export function multiRayAngle(i: number): number {
  return -MULTI_VISUAL_ANGLE / 2 + (i * MULTI_VISUAL_ANGLE) / (MULTI_RAYS - 1);
}

/** Length of ray i from an agent at (ax, 0) to a circle at (cx, cy), or the full length. */
export function rayLength(i: number, ax: number, cx: number, cy: number): number {
  const r = MULTI_BODY / 2, R = MULTI_OBJECT / 2;
  const sx = ax + r * RAY_SIN[i], sy = r * RAY_COS[i];
  const dx = cx - sx, dy = cy - sy;
  const along = dx * RAY_SIN[i] + dy * RAY_COS[i];
  const perp2 = dx * dx + dy * dy - along * along;
  if (perp2 > R * R) return MULTI_RAY_LENGTH;
  const d = along - Math.sqrt(R * R - perp2);
  if (d < 0 || d > MULTI_RAY_LENGTH) return d < 0 && along > 0 ? 0 : MULTI_RAY_LENGTH;
  return d;
}

export const MULTI_START_Y = MULTI_BODY / 2 + MULTI_START_GAP + MULTI_OBJECT / 2;

/**
 * One trial: a circle at horizontal offset `offset` falls while the agent acts in condition `cond`. With `record`, the
 * trajectory is kept every `every` steps.
 */
export function runMulti(c: MultiController | null, offset: number, cond: MultiCondition, opts: MultiOptions = {}, record = false, every = 5): MultiRun {
  const dt = MULTI_DT, N = NEURONS;
  const y = new Float64Array(N), out = new Float64Array(N), dy = new Float64Array(N), sens = new Float64Array(MULTI_RAYS);
  const motors = new Float64Array(MULTI_STEPS * MOTORS);
  if (c) for (let i = 0; i < N; i++) out[i] = 1 / (1 + Math.exp(-c.biases[i]));
  const body = newBody();
  const run: MultiRun = { perf: 0, distance: 0, motors, t: [], x: [], objX: offset, objY: [], legAngle: [], foot: [], rays: [], outputs: [] };
  let objY = MULTI_START_Y, condition = cond;
  const snap = (step: number, lengths: Float64Array | null) => {
    run.t.push(step * dt);
    run.x.push(body.x);
    run.objY.push(objY);
    run.legAngle.push(body.legAngle);
    run.foot.push(body.footDown ? 1 : 0);
    run.rays.push(lengths ? Array.from(lengths) : new Array(MULTI_RAYS).fill(MULTI_RAY_LENGTH));
    run.outputs.push(Array.from(out.subarray(INTER, N)));
  };
  const lengths = new Float64Array(MULTI_RAYS);
  for (let s = 0; s < MULTI_STEPS; s++) {
    const t = s * dt;
    if (opts.switchTo && opts.switchAt !== undefined && t >= opts.switchAt) condition = opts.switchTo;
    objY -= dt * MULTI_FALL_SPEED;
    const visible = opts.removeAt === undefined || t < opts.removeAt;
    for (let i = 0; i < MULTI_RAYS; i++) {
      lengths[i] = visible ? rayLength(i, body.x, offset, objY) : MULTI_RAY_LENGTH;
      sens[i] = (MULTI_RAY_LENGTH - lengths[i]) / MULTI_RAY_LENGTH;
    }
    if (c) {
      for (let j = 0; j < N; j++) {
        let net = 0;
        if (j < INTER) for (let i = 0; i < MULTI_RAYS; i++) net += c.sensorW[i * INTER + j] * sens[i];
        for (let k = 0; k < INTER; k++) net += c.w[k * N + j] * out[k];
        dy[j] = (net - y[j]) / c.taus[j];
      }
      for (let j = 0; j < N; j++) {
        y[j] += dt * dy[j];
        out[j] = 1 / (1 + Math.exp(-(y[j] + c.biases[j])));
      }
    }
    if (opts.playback) for (let m = 0; m < MOTORS; m++) out[INTER + m] = opts.playback[s * MOTORS + m];
    for (let m = 0; m < MOTORS; m++) motors[s * MOTORS + m] = out[INTER + m];
    stepBody(body, out, INTER, condition, dt);
    if (record && s % every === 0) snap(s, lengths);
  }
  run.distance = Math.abs(body.x - offset);
  run.perf = (MULTI_MAX_OFFSET - Math.min(run.distance, MULTI_MAX_OFFSET)) / MULTI_MAX_OFFSET;
  if (record) snap(MULTI_STEPS, lengths);
  return run;
}

/** The paper's 10 offsets per condition, evenly spaced over [−150, 150]. */
export const MULTI_EVAL_OFFSETS = Array.from({ length: 10 }, (_, i) => -MULTI_MAX_OFFSET + (i * 2 * MULTI_MAX_OFFSET) / 9);

export function multiScore(c: MultiController, conds: MultiCondition[] = MULTI_CONDITIONS, offsets = MULTI_EVAL_OFFSETS): number {
  let sum = 0;
  for (const cond of conds) for (const o of offsets) sum += runMulti(c, o, cond).perf;
  return sum / (conds.length * offsets.length);
}
