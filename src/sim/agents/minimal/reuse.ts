// One feed-forward network, three jobs: the multifunctional networks of Benson, Candadai & Izquierdo (2020), "Neural reuse
// in multifunctional neural networks for control tasks" (Artificial Life 2020, pp. 210-218). Ten inputs (three from a
// pendulum, four from a cart and pole, three from a leg), two hidden layers of five rectified units shared by the tasks, and
// five outputs (one torque, one force, three for the leg). While one task runs, the other tasks' inputs read 0.
// This is the site's own implementation, from the paper and from the standard equations of its three tasks (the pendulum of
// OpenAI Gym, the cart and pole of Barto, Sutton & Anderson 1983, the leg of Beer & Gallagher 1999), with the numbers the
// paper leaves out taken from the authors' published code (github.com/edizquierdo/BensonAlife2020, which has no license, so
// none of it is here); tests/reuse.test.ts checks it. Uses detExp, detSin and detCos, so every JavaScript engine gives the
// same trajectories.

import { detCos, detExp, detSin } from '../../core/detmath';

export type ReuseTask = 'pendulum' | 'pole' | 'leg';
export const REUSE_TASKS: readonly ReuseTask[] = ['pendulum', 'pole', 'leg'];

export const N_IN = 10, N_H = 5, N_HIDDEN = 10, N_OUT = 5;
/** Where each task's inputs and outputs are. */
export const TASK_IN: Record<ReuseTask, readonly [number, number]> = { pendulum: [0, 3], pole: [3, 7], leg: [7, 10] };
export const TASK_OUT: Record<ReuseTask, readonly [number, number]> = { pendulum: [0, 1], pole: [1, 2], leg: [2, 5] };
/** 50 + 25 + 25 weights and 5 + 5 + 5 biases. The paper counts 115. */
export const REUSE_GENES = 115;
export const REUSE_RANGE = 15;

export interface ReuseNet { ih: Float64Array; hh: Float64Array; ho: Float64Array; b1: Float64Array; b2: Float64Array; bo: Float64Array }

/** Genes scaled by 15: weights row by row (from, then to), then biases. */
export function decodeReuse(g: ArrayLike<number>): ReuseNet {
  let k = 0;
  const take = (n: number) => Float64Array.from({ length: n }, () => g[k++] * REUSE_RANGE);
  return { ih: take(N_IN * N_H), hh: take(N_H * N_H), ho: take(N_H * N_OUT), b1: take(N_H), b2: take(N_H), bo: take(N_OUT) };
}

/** A hidden unit (0-4 first layer, 5-9 second) held at a fixed activity. */
export interface Lesion { unit: number; value: number }

/** The network's activity: inputs, hidden (0-4, 5-9) and outputs, the last in (-1, 1). */
export class ReuseBrain {
  net: ReuseNet;
  input = new Float64Array(N_IN);
  hidden = new Float64Array(N_HIDDEN);
  out = new Float64Array(N_OUT);
  lesion: Lesion | null;
  constructor(net: ReuseNet, lesion: Lesion | null = null) { this.net = net; this.lesion = lesion; }
  step(): void {
    const { ih, hh, ho, b1, b2, bo } = this.net, { input, hidden, out, lesion } = this;
    for (let j = 0; j < N_H; j++) {
      let s = b1[j];
      for (let i = 0; i < N_IN; i++) s += input[i] * ih[i * N_H + j];
      hidden[j] = s > 0 ? s : 0;
    }
    if (lesion && lesion.unit < N_H) hidden[lesion.unit] = lesion.value;
    for (let j = 0; j < N_H; j++) {
      let s = b2[j];
      for (let i = 0; i < N_H; i++) s += hidden[i] * hh[i * N_H + j];
      hidden[N_H + j] = s > 0 ? s : 0;
    }
    if (lesion && lesion.unit >= N_H) hidden[lesion.unit] = lesion.value;
    for (let j = 0; j < N_OUT; j++) {
      let s = bo[j];
      for (let i = 0; i < N_H; i++) s += hidden[N_H + i] * ho[i * N_OUT + j];
      out[j] = 2 / (1 + detExp(-s)) - 1;
    }
  }
}

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

/** A body doing one task. `start` holds the two quantities the paper varies; `reward` builds up the trial's raw score. */
export interface ReuseBody {
  task: ReuseTask;
  dt: number;
  steps: number;
  /** Write what the body senses into the network's inputs. */
  sense(input: Float64Array): void;
  /** Act on the network's outputs for one step. */
  act(out: Float64Array): void;
  /** The trial's score so far, scaled as in the paper: about 0 to 1. */
  score(): number;
}

/** Pendulum angle from upright, wrapped to [-pi, pi). */
export const upright = (a: number) => { const t = 2 * Math.PI, m = (a + Math.PI) % t; return (m < 0 ? m + t : m) - Math.PI; };

export class PendulumBody implements ReuseBody {
  task = 'pendulum' as const;
  dt = 0.05; steps = 200;
  angle: number; omega: number; torque = 0; cost = 0;
  constructor(angle: number, omega: number) { this.angle = angle; this.omega = omega; }
  sense(u: Float64Array): void { u[0] = detCos(this.angle); u[1] = detSin(this.angle); u[2] = this.omega; }
  act(o: Float64Array): void {
    const u = clamp(2 * o[0], -2, 2), up = upright(this.angle), dt = this.dt;
    this.torque = u;
    this.cost += dt * (up * up + 0.1 * this.omega * this.omega + 0.001 * u * u);
    this.omega += dt * (-15 * detSin(this.angle + Math.PI) + 3 * u);
    this.angle += dt * this.omega;
    this.omega = clamp(this.omega, -8, 8);
  }
  score(): number { return (7.65 - this.cost / 10) / 7; }
}

const POLE_LIMIT = (12 * Math.PI) / 180, CART_LIMIT = 2.4;

export class PoleBody implements ReuseBody {
  task = 'pole' as const;
  dt = 0.05; steps = 200;
  x: number; v: number; angle: number; omega: number; force = 0; up = 0;
  constructor(angle: number, omega: number, x = 0, v = 0) { this.angle = angle; this.omega = omega; this.x = x; this.v = v; }
  sense(u: Float64Array): void { u[3] = this.x; u[4] = this.v; u[5] = this.angle; u[6] = this.omega; }
  act(o: Float64Array): void {
    const force = 10 * o[1], c = detCos(this.angle), s = detSin(this.angle), dt = this.dt, total = 1.1, ml = 0.05;
    this.force = force;
    const tmp = (force + ml * this.omega * this.omega * s) / total;
    const alpha = (9.8 * s - c * tmp) / (0.5 * (4 / 3 - (0.1 * c * c) / total)), acc = tmp - (ml * alpha * c) / total;
    this.x += dt * this.v; this.v += dt * acc; this.angle += dt * this.omega; this.omega += dt * alpha;
    if (!this.fallen()) this.up += dt;
  }
  fallen(): boolean { return Math.abs(this.x) > CART_LIMIT || Math.abs(this.angle) > POLE_LIMIT; }
  score(): number { return this.up / 10; }
}

const LEG = 15, HIP = 12.5, SWING = Math.PI / 6;
/** Distance per time unit that scores 1. */
export const LEG_BEST = 0.627;

export class LegBody implements ReuseBody {
  task = 'leg' as const;
  dt = 0.1; steps = 2200;
  x = 0; v = 0; angle: number; omega: number; foot = 0;
  footX = 0; footY = HIP + LEG;
  constructor(angle: number, omega: number) { this.angle = angle; this.omega = omega; }
  sense(u: Float64Array): void { u[7] = this.angle; u[8] = this.omega; u[9] = this.foot; }
  act(o: Float64Array): void {
    const dt = this.dt, forward = 0.025 * (o[3] + 1), backward = 0.025 * (o[4] + 1), f = forward - backward;
    this.foot = o[2] > 0 ? 1 : 0;
    // A planted leg pushes the body, except further past its limits
    const pushes = this.foot === 1 && !(this.angle < -SWING && f >= 0) && !(this.angle > SWING && f <= 0);
    if (pushes) this.v = clamp(this.v + dt * f, -6, 6);
    this.x += dt * this.v;
    if (this.foot === 1) {
      const a = Math.atan2(this.footX - this.x, this.footY - HIP);
      this.omega = (a - this.angle) / dt; this.angle = a;
    } else {
      this.v = 0;
      this.omega = clamp(this.omega + 0.5 * dt * (backward - forward), -1, 1);
      this.angle += dt * this.omega;
      if (this.angle < -SWING) { this.angle = -SWING; this.omega = 0; }
      if (this.angle > SWING) { this.angle = SWING; this.omega = 0; }
      this.footX = this.x + LEG * detSin(this.angle); this.footY = HIP + LEG * detCos(this.angle);
    }
    // Too far ahead of its foot, the body stops
    if (this.x - this.footX > 20) this.v = 0;
  }
  score(): number { return this.x / (this.steps * this.dt) / LEG_BEST; }
}

/** Where a trial starts: an angle, its rate, and for the cart its position and speed. */
export type ReuseStart = readonly [angle: number, omega: number, x?: number, v?: number];

export function makeBody(task: ReuseTask, s: ReuseStart): ReuseBody {
  return task === 'pendulum' ? new PendulumBody(s[0], s[1]) : task === 'pole' ? new PoleBody(s[0], s[1], s[2], s[3]) : new LegBody(s[0], s[1]);
}

const span = (r: number, n: number) => Array.from({ length: n }, (_, i) => -r + (2 * r * i) / (n - 1));
const RANGE: Record<ReuseTask, readonly [number, number]> = { pendulum: [Math.PI, 1], pole: [0.05, 0.05], leg: [Math.PI / 6, 1] };

/** n by n starting angles and rates; the pole's tests also start the cart at x and v of ±0.05 (`cart`). */
export function reuseStarts(task: ReuseTask, n: number, cart = false): ReuseStart[] {
  const [a, w] = RANGE[task], out: ReuseStart[] = [];
  for (const p of span(a, n)) for (const q of span(w, n)) {
    if (task === 'pole' && cart) for (const x of [-0.05, 0.05]) for (const v of [-0.05, 0.05]) out.push([p, q, x, v]);
    else out.push([p, q]);
  }
  return out;
}

/** Runs one trial; `each` sees the brain and body after every step. */
export function runReuse(net: ReuseNet, task: ReuseTask, start: ReuseStart, lesion: Lesion | null = null, each?: (b: ReuseBrain, body: ReuseBody, step: number) => void): number {
  const brain = new ReuseBrain(net, lesion), body = makeBody(task, start);
  for (let k = 0; k < body.steps; k++) { body.sense(brain.input); brain.step(); body.act(brain.out); each?.(brain, body, k); }
  return body.score();
}

/** Mean score over the starts, never below 0. */
export function taskScore(net: ReuseNet, task: ReuseTask, starts: readonly ReuseStart[], lesion: Lesion | null = null): number {
  let s = 0;
  for (const q of starts) s += runReuse(net, task, q, lesion);
  return Math.max(0, s / starts.length);
}
