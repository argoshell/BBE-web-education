// Running a sandbox model: forward Euler or classical Runge–Kutta for a flow, iteration for a map, with the model's
// events and stop conditions applied after every step.
//
// Euler is the site's own: every state is advanced from the old values (x += h f(x)), so a circuit written out as
// equations and run with `method euler` follows the site's CTRNN step for step. Time is k times the step, not a
// running sum, so a long run does not drift.

import { RandomState } from '../core/random';
import type { Model } from './model';

export type Method = 'euler' | 'rk4';

/** Advances a state in place, one step at a time. Holds its own work arrays. */
export class Stepper {
  readonly n: number;
  readonly h: number;
  readonly method: Method;
  private model: Model;
  private p: ArrayLike<number>;
  private k1: Float64Array; private k2: Float64Array; private k3: Float64Array; private k4: Float64Array; private xs: Float64Array;
  constructor(model: Model, p: ArrayLike<number>, h = model.settings.step, method: Method = model.settings.method) {
    this.model = model; this.p = p; this.h = h; this.method = method;
    const n = (this.n = model.states.length);
    this.k1 = new Float64Array(n); this.k2 = new Float64Array(n); this.k3 = new Float64Array(n); this.k4 = new Float64Array(n); this.xs = new Float64Array(n);
  }
  /** One step from time t, without events. */
  step(x: Float64Array, t: number): void {
    const { model, p, n, h, k1, k2, k3, k4, xs } = this;
    if (model.kind === 'map') { model.rhs(x, p, t, k1); x.set(k1); return; }
    if (this.method === 'euler') {
      model.rhs(x, p, t, k1);
      for (let i = 0; i < n; i++) x[i] += h * k1[i];
      return;
    }
    model.rhs(x, p, t, k1);
    for (let i = 0; i < n; i++) xs[i] = x[i] + 0.5 * h * k1[i];
    model.rhs(xs, p, t + 0.5 * h, k2);
    for (let i = 0; i < n; i++) xs[i] = x[i] + 0.5 * h * k2[i];
    model.rhs(xs, p, t + 0.5 * h, k3);
    for (let i = 0; i < n; i++) xs[i] = x[i] + h * k3[i];
    model.rhs(xs, p, t + h, k4);
    for (let i = 0; i < n; i++) x[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  }
  /** Apply the model's events at (x, t). Returns a bit for each event that fired (events past the 30th share the last bit). */
  jump(x: Float64Array, t: number, rng: RandomState): number {
    const ev = this.model.events;
    let fired = 0;
    for (let k = 0; k < ev.length; k++) if (ev[k].cond(x, this.p, t) !== 0) { ev[k].apply(x, this.p, t, rng); fired |= 1 << Math.min(k, 30); }
    return fired;
  }
  /** The index of the first stop condition that holds at (x, t), or -1. */
  stopped(x: ArrayLike<number>, t: number): number {
    const st = this.model.stops;
    for (let k = 0; k < st.length; k++) if (st[k].cond(x, this.p, t) !== 0) return k;
    return -1;
  }
}

export interface RunOptions {
  /** Parameter values (default: as written in the model). */
  p?: ArrayLike<number>;
  /** Where to start: one value for each state, NaN to keep the model's own start for that state. */
  x0?: ArrayLike<number> | null;
  duration?: number;
  step?: number;
  method?: Method;
  /** Seed for random starts and jumps. */
  seed?: number;
  /** The most samples to keep (the run is thinned evenly to fit); the last step is always kept. */
  maxSamples?: number;
  /** Time at the start. */
  t0?: number;
  /** Record the auxiliary quantities too (default true). */
  aux?: boolean;
}

export interface Run {
  t: Float64Array;
  /** states[i][k]: state i at sample k. Sample 0 is the start. */
  states: Float64Array[];
  aux: Float64Array[];
  /** Each time an event fired, up to the first 2000: the time and the event's index. */
  events: { t: number; k: number }[];
  /** Why the run ended: it reached its duration, a stop condition held, or a state left all bounds. */
  end: 'end' | 'stop' | 'diverged';
  /** The line of the stop condition that ended it, or 0. */
  stopLine: number;
  steps: number;
  /** One sample is kept every this many steps. */
  every: number;
  final: Float64Array;
  tFinal: number;
}

const BLOWN = 1e12;
const finite = (x: Float64Array) => { for (let i = 0; i < x.length; i++) if (!(Math.abs(x[i]) < BLOWN)) return false; return true; };

/** The state a run starts from. */
export function startOf(model: Model, p: ArrayLike<number> = model.p0, x0: ArrayLike<number> | null = null, seed = 1): Float64Array {
  const x = model.init(p, new RandomState(seed), new Float64Array(model.states.length));
  if (x0) for (let i = 0; i < x.length; i++) if (i < x0.length && Number.isFinite(x0[i])) x[i] = x0[i];
  return x;
}

/** The number of steps in a run of the given length. */
export function stepsIn(duration: number, h: number): number {
  return Math.max(1, Math.round(duration / h));
}

export function runModel(model: Model, o: RunOptions = {}): Run {
  const p = o.p ?? model.p0, n = model.states.length, nAux = model.aux.length;
  const h = model.kind === 'map' ? model.settings.step : o.step ?? model.settings.step;
  const steps = stepsIn(o.duration ?? model.settings.duration, h), t0 = o.t0 ?? 0;
  const every = Math.max(1, Math.ceil(steps / (o.maxSamples ?? 20000)));
  const seed = o.seed ?? 1, rng = new RandomState(seed);
  const x = model.init(p, rng, new Float64Array(n));
  if (o.x0) for (let i = 0; i < n; i++) if (i < o.x0.length && Number.isFinite(o.x0[i])) x[i] = o.x0[i];
  const stepper = new Stepper(model, p, h, o.method ?? model.settings.method);
  const cap = Math.floor(steps / every) + 2, wantAux = o.aux !== false;
  const ts = new Float64Array(cap), xs = model.states.map(() => new Float64Array(cap)), as = model.aux.map(() => new Float64Array(wantAux ? cap : 0));
  const a = new Float64Array(nAux), events: { t: number; k: number }[] = [];
  let m = 0;
  const keep = (t: number) => {
    ts[m] = t;
    for (let i = 0; i < n; i++) xs[i][m] = x[i];
    if (wantAux && nAux) { model.auxAt(x, p, t, a); for (let i = 0; i < nAux; i++) as[i][m] = a[i]; }
    m++;
  };
  keep(t0);
  let end: Run['end'] = 'end', stopLine = 0, k = 0, t = t0;
  const s0 = stepper.stopped(x, t0);
  if (s0 >= 0) { end = 'stop'; stopLine = model.stops[s0].line; }
  else for (k = 1; k <= steps; k++) {
    stepper.step(x, t);
    t = t0 + k * h;
    if (model.events.length) {
      const fired = stepper.jump(x, t, rng);
      if (fired && events.length < 2000) for (let e = 0; e < model.events.length; e++) if (fired & (1 << Math.min(e, 30))) events.push({ t, k: e });
    }
    if (!finite(x)) { end = 'diverged'; keep(t); break; }
    const s = model.stops.length ? stepper.stopped(x, t) : -1;
    if (s >= 0) { end = 'stop'; stopLine = model.stops[s].line; keep(t); break; }
    if (k % every === 0 || k === steps) keep(t);
  }
  return {
    t: ts.slice(0, m), states: xs.map((v) => v.slice(0, m)), aux: as.map((v) => (wantAux ? v.slice(0, m) : v)), events, end, stopLine,
    steps: Math.min(k, steps), every, final: x, tFinal: t,
  };
}

/** Advance x in place by `steps` steps (with events), returning false if it leaves all bounds or a stop holds. */
export function advance(stepper: Stepper, x: Float64Array, t0: number, steps: number, rng: RandomState, hasEvents: boolean, hasStops = false): boolean {
  const h = stepper.h;
  for (let k = 0; k < steps; k++) {
    stepper.step(x, t0 + k * h);
    if (hasEvents) stepper.jump(x, t0 + (k + 1) * h, rng);
    if (!finite(x)) return false;
    if (hasStops && stepper.stopped(x, t0 + (k + 1) * h) >= 0) return false;
  }
  return true;
}
