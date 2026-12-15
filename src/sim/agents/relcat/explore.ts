// Analyses for the "Relational categorization" explorable, on the ported relational categorization agent (body.ts, after
// Williams, Beer & Gasser 2008): where the first circle's size is kept, and what happens when that memory is edited.

import { Circle, decodeNet, defaultRelcatParams, SensorAgent, type RelcatNet } from './body';
import evolvedPresets from './evolvedPresets.json';

const P = defaultRelcatParams;
interface PresetFile { name: string; seed: number; fitness: number; symmetric: boolean; genome: number[] }
const presets = evolvedPresets as PresetFile[];

/** The page's agents: A (seed 4, the best) keeps the size hidden in a saturated neuron; B (seed 1) keeps it in an output. */
export function relcatAgents(): { A: RelcatNet; B: RelcatNet } {
  const by = (seed: number) => { const pr = presets.find((x) => x.seed === seed)!; return decodeNet(pr.genome, P, pr.symmetric); };
  return { A: by(4), B: by(1) };
}

/** Catch when the agent ends within this distance of the second circle's center. */
export const CATCH_DISTANCE = 15;

export interface RelTrialOptions {
  /** At the midpoint (when the second circle appears), set these neuron states (index -> value). */
  setStates?: Record<number, number>;
  /** Record every `every` steps. */
  every?: number;
}

export interface RelSample { phase: 1 | 2; t: number; x: number; ballX: number; ballY: number; ballR: number; gap: number; outputs: number[]; states: number[] }

/** One trial, as body.ts runTrial, with an optional edit of the memory at the midpoint. */
export class RelRun {
  agent: SensorAgent;
  ball: Circle;
  first: number;
  second: number;
  phase: 1 | 2 = 1;
  t = 0;
  done = false;
  /** Neuron states and outputs at the midpoint (after any edit). */
  midStates: number[] = [];
  midOutputs: number[] = [];
  private opts: RelTrialOptions;

  constructor(net: RelcatNet, first: number, second: number, opts: RelTrialOptions = {}) {
    const ix = (P.worldRight - P.worldLeft) / 2, iy = P.worldBottom - P.agentRadius;
    this.agent = new SensorAgent(P, net, ix, iy);
    this.first = first; this.second = second; this.opts = opts;
    const a = this.agent;
    a.setPosition(ix, iy); a.resetRays(); a.ns.initialize(); a.vx = 0;
    this.ball = new Circle(20, ix, P.worldTop, 0, P.objVelocity);
    this.ball.cx = ix; this.ball.cy = iy - (a.radius + a.maxRayLength + first); this.ball.size = first / 2;
    a.initializeRaySensors(this.ball);
  }

  get gap(): number { return this.agent.y - this.agent.radius - this.ball.leadingEdgeY(); }
  get offset(): number { return this.agent.x - this.ball.cx; }
  get caught(): boolean { return this.done && Math.abs(this.offset) < CATCH_DISTANCE; }

  step(): void {
    if (this.done) return;
    const a = this.agent, b = this.ball, dt = P.stepSize;
    if (this.phase === 1) {
      if (b.leadingEdgeY() < a.y - a.radius) {
        b.step(dt); a.initializeRaySensors(b); a.step(dt, true); this.t += dt;
        return;
      }
      // Midpoint: the second circle appears where the first did
      const ix = (P.worldRight - P.worldLeft) / 2, iy = P.worldBottom - P.agentRadius;
      b.cx = ix; b.cy = iy - (a.radius + a.maxRayLength + this.second); b.size = this.second / 2;
      a.resetRays();
      // An edited state also changes that neuron's output, which the next step reads
      for (const [k, v] of Object.entries(this.opts.setStates ?? {})) {
        const i = Number(k);
        a.ns.states[i] = v;
        a.ns.outputs[i] = 1 / (1 + Math.exp(-(a.ns.net.gains[i] * v + a.ns.net.biases[i])));
      }
      this.midStates = Array.from(a.ns.states);
      this.midOutputs = Array.from(a.ns.states, (_, i) => 1 / (1 + Math.exp(-(a.ns.net.gains[i] * a.ns.states[i] + a.ns.net.biases[i]))));
      this.phase = 2;
    }
    if (b.leadingEdgeY() < a.y - a.radius) {
      b.step(dt); a.initializeRaySensors(b); a.step(dt, false); a.clipPosition(P.worldLeft, P.worldRight); this.t += dt;
    } else this.done = true;
  }

  sample(): RelSample {
    const a = this.agent;
    return { phase: this.phase, t: this.t, x: a.x, ballX: this.ball.cx, ballY: this.ball.cy, ballR: this.ball.size, gap: this.gap, outputs: Array.from(a.ns.outputs), states: Array.from(a.ns.states) };
  }
}

/** Run a trial to the end; returns whether the second circle was caught, the midpoint state, and samples if asked. */
export function relTrial(net: RelcatNet, first: number, second: number, opts: RelTrialOptions = {}) {
  const r = new RelRun(net, first, second, opts);
  const samples: RelSample[] = [];
  let k = 0;
  while (!r.done) { r.step(); if (opts.every && k++ % opts.every === 0) samples.push(r.sample()); }
  return { caught: r.caught, finalDx: r.offset, midStates: r.midStates, midOutputs: r.midOutputs, samples };
}

/** Final distance from the second circle for every pair of sizes (first along rows). */
export function relMatrix(net: RelcatNet, sizes: number[], opts: RelTrialOptions = {}): number[][] {
  return sizes.map((f) => sizes.map((s) => Math.abs(relTrial(net, f, s, opts).finalDx)));
}

/** Fraction right over random pairs of sizes in [20, 50] differing by at least `minDiff` (seeded, deterministic). */
export function relAccuracy(net: RelcatNet, n = 400, minDiff = 5, seed = 1): number {
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  let right = 0, done = 0;
  while (done < n) {
    const f = 20 + 30 * rnd(), sec = 20 + 30 * rnd();
    if (Math.abs(f - sec) < minDiff) continue;
    if (relTrial(net, f, sec).caught === sec < f) right++;
    done++;
  }
  return right / n;
}
