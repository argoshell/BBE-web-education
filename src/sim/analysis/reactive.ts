// Reactive and dynamical agents: Beer's (1996) visually guided orientation, taken apart. A feedforward agent's action is a
// function of what it senses now; the dynamical agent's two motor neurons, left alone when the object is out of view, form
// a two-neuron circuit whose slow direction is the agent's speed. The agents are this site's evolved presets (see
// src/sim/agents/minimal/orientation.ts); the analysis and the bouncing world are the site's own. Checked in
// tests/reactive.test.ts.

import { BODY_SIZE, MovingCircle, ProximityAgent } from '../agents/minimal/body';
import { minimalAgents, runPath, type PageAgent, type Path } from '../agents/minimal/explore';
import { ORIENT_START_Y, randomOrientTrials, type OrientTrial } from '../agents/minimal/orientation';
import { CTRNN, type CTRNNParams } from '../core/ctrnn';

const sig = (x: number) => 1 / (1 + Math.exp(-x));
const logit = (o: number) => Math.log(o / (1 - o));

export type OrientKey = 'reactive' | 'dynamical';

export function orientAgent(key: OrientKey): PageAgent {
  return minimalAgents()[key];
}

/** The agent with its motor neurons' cross connections (both ways, kept symmetric) set to `wc`. */
export function withCross(p: PageAgent, wc: number): PageAgent {
  const c = structuredClone(p.ctl.circuit), N = c.size, m1 = N - 2, m2 = N - 1;
  c.weights[m1 * N + m2] = wc;
  c.weights[m2 * N + m1] = wc;
  return { ...p, ctl: { ...p.ctl, circuit: c } };
}

export interface DarkMotors {
  /** Self and cross weights, bias and time constant of the (symmetric) motor pair. */
  ws: number; wc: number; b: number; tau: number;
  /** Constant input from the sensors at rest. */
  I: number;
  /** The symmetric equilibrium's state and outputs: the agent at rest. */
  y: number; o: number;
  /** Time constants of the speed (o1 − o2) and of the sum (o1 + o2) near rest; Infinity or negative past the pitchfork. */
  memory: number; settle: number;
  /** Whether the rest point has lost stability to two asymmetric states (the agent keeps going in the dark). */
  latched: boolean;
}

/** The motor pair with nothing in view: each sensor settles to its bias, and feeds the motors a constant input. */
export function darkMotors(c: CTRNNParams): DarkMotors {
  const N = c.size, m1 = N - 2, m2 = N - 1;
  let I = 0;
  for (let s = 0; s < N - 2; s++) I += c.weights[s * N + m1] * sig(c.gains[s] * c.biases[s]);
  const ws = c.weights[m1 * N + m1], wc = c.weights[m2 * N + m1], b = c.biases[m1], tau = c.taus[m1];
  let lo = -60, hi = 60;
  for (let k = 0; k < 200; k++) { const y = (lo + hi) / 2; if (y - (ws + wc) * sig(y + b) - I > 0) hi = y; else lo = y; }
  const y = (lo + hi) / 2, o = sig(y + b), d = o * (1 - o);
  const lamA = (-1 + (ws - wc) * d) / tau, lamS = (-1 + (ws + wc) * d) / tau;
  return { ws, wc, b, tau, I, y, o, memory: -1 / lamA, settle: -1 / lamS, latched: lamA > 0 };
}

/** The cross weight at which the dark motor pair's rest point loses stability (a pitchfork): found by bisection. */
export function pitchforkCross(p: PageAgent, lo = -12, hi = 0): number {
  const latched = (wc: number) => darkMotors(withCross(p, wc).ctl.circuit).latched;
  if (!latched(lo) || latched(hi)) return NaN;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (latched(m)) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/** Motor 1's nullcline in output space: for each o1, the o2 at which neuron 1 is at rest (NaN outside (0, 1)). */
export function nullcline(m: DarkMotors, o1: number): number {
  const y1 = logit(o1) - m.b;
  const o2 = (y1 - m.ws * o1 - m.I) / m.wc;
  return o2 > 0 && o2 < 1 ? o2 : NaN;
}

export interface DarkPoint { o1: number; o2: number; stable: boolean }

/** Equilibria of the dark motor pair, in outputs: where each neuron's nullcline meets its mirror image. */
export function darkEquilibria(m: DarkMotors, n = 4000): DarkPoint[] {
  const g = (o1: number) => { const o2 = nullcline(m, o1); return Number.isNaN(o2) ? NaN : nullcline(m, o2) - o1; };
  const out: DarkPoint[] = [];
  let prevX = NaN, prevG = NaN;
  for (let k = 1; k < n; k++) {
    const x = k / n, v = g(x);
    if (Number.isFinite(v) && Number.isFinite(prevG) && (v === 0 || Math.sign(v) !== Math.sign(prevG))) {
      let lo = prevX, hi = x, glo = prevG;
      for (let j = 0; j < 60; j++) { const mid = (lo + hi) / 2, gm = g(mid); if (Math.sign(gm) === Math.sign(glo)) { lo = mid; glo = gm; } else hi = mid; }
      const o1 = (lo + hi) / 2, o2 = nullcline(m, o1);
      // Jacobian of (y1, y2) at the point; stable if both eigenvalues are negative
      const d1 = o1 * (1 - o1), d2 = o2 * (1 - o2);
      const a = -1 + m.ws * d1, bb = m.wc * d2, c = m.wc * d1, d = -1 + m.ws * d2;
      const tr = a + d, det = a * d - bb * c;
      out.push({ o1, o2, stable: tr < 0 && det > 0 });
    }
    prevX = x; prevG = v;
  }
  return out;
}

/** A trajectory of the dark motor pair from outputs (o1, o2), every `every` steps. */
export function darkTrajectory(m: DarkMotors, o1: number, o2: number, T = 30, dt = 0.05, every = 4): { o1: number[]; o2: number[] } {
  let y1 = logit(o1) - m.b, y2 = logit(o2) - m.b;
  const a: number[] = [o1], b: number[] = [o2];
  const steps = Math.round(T / dt);
  for (let s = 1; s <= steps; s++) {
    const p1 = sig(y1 + m.b), p2 = sig(y2 + m.b);
    const d1 = (-y1 + m.ws * p1 + m.wc * p2 + m.I) / m.tau, d2 = (-y2 + m.ws * p2 + m.wc * p1 + m.I) / m.tau;
    y1 += dt * d1; y2 += dt * d2;
    if (s % every === 0) { a.push(sig(y1 + m.b)); b.push(sig(y2 + m.b)); }
  }
  return { o1: a, o2: b };
}

export const FAST_TRIALS: OrientTrial[] = [
  { x: -39, vx: -4.7, vy: -0.9 },
  { x: 30, vx: 5, vy: -1.2 },
  { x: 0, vx: -5, vy: -0.8 },
];

export interface Chase {
  path: Path;
  /** Speed of the agent at each recorded time. */
  speed: number[];
  /** Motor outputs at each recorded time. */
  o1: number[]; o2: number[];
  /** Start of the longest stretch with the object out of view before it landed, and when it came back into view (NaN if never). */
  lostAt: number; regainedAt: number;
  dx: number;
}

/** One orientation trial with the agent's motor outputs and the moment it lost sight of the object. */
export function chase(p: PageAgent, trial: OrientTrial, every = 2): Chase {
  const { path, dx } = runPath(p, [{ x: trial.x, vx: trial.vx, vy: trial.vy, y: ORIENT_START_Y }], every);
  // Rerun to read the motors (runPath records positions only); same steps, so same times
  const a = new ProximityAgent(CTRNN.fromParams(p.ctl.circuit), p.eye, p.velGain);
  a.reset(0);
  const o = new MovingCircle(trial.x, ORIENT_START_Y, trial.vx, trial.vy);
  const N = p.ctl.circuit.size, speed: number[] = [0], o1: number[] = [a.nervousSystem.outputs[N - 2]], o2: number[] = [a.nervousSystem.outputs[N - 1]];
  for (let n = 1; n < path.t.length * every + every; n++) {
    a.step(0.1, [o]); o.step(0.1);
    if (n % every === 0) { speed.push(a.vx); o1.push(a.nervousSystem.outputs[N - 2]); o2.push(a.nervousSystem.outputs[N - 1]); }
    if (o.cy <= BODY_SIZE / 2) break;
  }
  speed.length = o1.length = o2.length = Math.min(speed.length, path.t.length);
  // The longest stretch out of view after first sight (brief gaps between rays don't count)
  let lostAt = NaN, regainedAt = NaN, best = 0, start = -1, seenOnce = false;
  const seen = path.seen[0], last = seen.length - 1;
  for (let k = 0; k <= last; k++) {
    const out = k < last && seenOnce && !seen[k];
    if (seen[k]) seenOnce = true;
    if (out && start < 0) start = k;
    if (!out && start >= 0) {
      const len = path.t[k] - path.t[start];
      if (len > best) { best = len; lostAt = path.t[start]; regainedAt = k < last ? path.t[k] : NaN; }
      start = -1;
    }
  }
  return { path, speed, o1, o2, lostAt, regainedAt, dx: dx[0] };
}

export type World = 'stop' | 'bounce';

/** One trial's miss, in a world where objects stop at the walls (Beer 1996) or bounce off them (the site's variation). */
export function missIn(p: PageAgent, trial: OrientTrial, world: World): number {
  const a = new ProximityAgent(CTRNN.fromParams(p.ctl.circuit), p.eye, p.velGain);
  a.reset(0);
  const o = new MovingCircle(trial.x, ORIENT_START_Y, trial.vx, trial.vy);
  for (let n = 0; n < 50000; n++) {
    a.step(0.1, [o]); o.step(0.1);
    if (world === 'bounce' && Math.abs(o.cx) >= 200) o.vx = -o.vx;
    if (o.cy <= BODY_SIZE / 2) return a.cx - o.cx;
  }
  return NaN;
}

/** Fast and shallow random trials (as on the Out of sight page): objects that soon leave the field of view. */
export function fastTrials(n = 100, seed = 5): OrientTrial[] {
  return randomOrientTrials(2000, seed).filter((t) => Math.abs(t.vx) >= 3 && Math.abs(t.vy) <= 1.5).slice(0, n);
}

/** How many of the trials the agent catches (misses by less than 15, about half the body) in each world. */
export function catches(p: PageAgent, trials: OrientTrial[]): Record<World, number> {
  let stop = 0, bounce = 0;
  for (const t of trials) {
    if (Math.abs(missIn(p, t, 'stop')) < 15) stop++;
    if (Math.abs(missIn(p, t, 'bounce')) < 15) bounce++;
  }
  return { stop, bounce };
}

/** Catches for the reactive agent, the evolved dynamical agent, and the dynamical agent with cross weight `wc`. */
export function catchTable(wc: number, n = 100): { n: number; reactive: Record<World, number>; evolved: Record<World, number>; changed: Record<World, number> } {
  const trials = fastTrials(n), d = orientAgent('dynamical');
  return { n: trials.length, reactive: catches(orientAgent('reactive'), trials), evolved: catches(d, trials), changed: catches(withCross(d, wc), trials) };
}

export interface BlindRun { t: number[]; speed: number[]; o1: number[]; o2: number[]; agentX: number[]; objX: number[]; dx: number;
  /** Speed when the eyes close, and the time after that until the speed first falls below half of it (NaN if it never does). */
  v0: number; halfTime: number }

/** A trial in which the agent's eyes close for good at time `blindAt` (its sensors then read nothing). */
export function blindRun(p: PageAgent, trial: OrientTrial, blindAt: number, every = 2): BlindRun {
  const a = new ProximityAgent(CTRNN.fromParams(p.ctl.circuit), p.eye, p.velGain);
  a.reset(0);
  const o = new MovingCircle(trial.x, ORIENT_START_Y, trial.vx, trial.vy);
  const N = p.ctl.circuit.size, r: BlindRun = { t: [0], speed: [0], o1: [a.nervousSystem.outputs[N - 2]], o2: [a.nervousSystem.outputs[N - 1]], agentX: [0], objX: [o.cx], dx: NaN, v0: NaN, halfTime: NaN };
  for (let n = 1; n < 50000; n++) {
    const t = n * 0.1;
    a.step(0.1, [o]); o.step(0.1);
    if (!a.blind && t >= blindAt - 1e-9) { a.blind = true; r.v0 = a.vx; }
    if (a.blind && Number.isNaN(r.halfTime) && Math.abs(a.vx) < Math.abs(r.v0) / 2) r.halfTime = t - blindAt;
    if (n % every === 0) { r.t.push(t); r.speed.push(a.vx); r.o1.push(a.nervousSystem.outputs[N - 2]); r.o2.push(a.nervousSystem.outputs[N - 1]); r.agentX.push(a.cx); r.objX.push(o.cx); }
    if (o.cy <= BODY_SIZE / 2) { r.dx = a.cx - o.cx; break; }
  }
  return r;
}
