// A six-legged insect after Beer & Gallagher (1992) and Beer (1995, AI 72, Fig. 4-5). Beer's hexapod code is not
// among the published sources, so this is a reconstruction from the papers' description, built from the same leg
// model as the one-legged walker (LeggedAgent.cpp):
//   - six legs, each with a foot that is up or down and a single joint; one sensor per leg measures its angle;
//   - a supporting leg pushes the body; a lifted leg swings;
//   - "The body can only move when it is stably supported, that is, when the polygon formed by the supporting feet
//     contains the body's center of mass."
//   - each leg is run by a copy of the same 5-neuron circuit (foot, push = backward swing, forward swing, and two
//     interneurons), every neuron getting a weighted leg-angle input; copies are coupled across the body and along
//     each side by symmetric connections between corresponding neurons (Beer's 50 free parameters).
// Choices the papers don't fix, made here: the legs' positions on the body; the body is pushed by the average force
// of its supporting legs (so the body moves like the one-legged walker's body under any one of them, and putting
// more feet down buys no extra push); a body that loses support stops (vx = 0), as the single leg's body does with
// its foot up. Two extensions for the explorable, not in Beer's model:
// a slope (a constant force along the ground) and growth (all lengths scaled).

import { CTRNN, type CTRNNParams } from '../../core/ctrnn';
import type { RandomState } from '../../core/random';
import { defaultBody, Leg, type LegBodyParams } from '../legged/body';

export const LEGS = ['L1', 'L2', 'L3', 'R1', 'R2', 'R3'] as const;
export const NUM_LEGS = 6;
export const LEG_NEURONS = 5;
/** Leg index helpers: side 0 = left, 1 = right; segment 0 = front, 1 = middle, 2 = back. */
export const legIndex = (side: number, seg: number) => side * 3 + seg;
export const sideOf = (l: number) => (l < 3 ? 0 : 1);
export const segOf = (l: number) => l % 3;

/**
 * How a leg's neurons drive it, as in LeggedAgent.cpp: 'step' (Step and the sensor variant: neuron 1 foot, 2 push,
 * 3 swing, any further neurons interneurons), 'two' (Step2: neuron 1 foot and push, 2 swing) or 'one' (Step1: one
 * neuron does everything; above 0.5 the foot is down and it pushes, below it swings).
 */
export type LegMapping = 'step' | 'two' | 'one';

export interface InsectController {
  /** The leg circuit, shared by all six legs (any size; Beer's insect used 5 neurons). */
  leg: CTRNNParams;
  /** Defaults to 'step'. */
  mapping?: LegMapping;
  /** Leg-angle sensor weights, one per leg neuron (input = weight * angle / forward limit; the 1-neuron leg uses 5). */
  sensorWeights: number[];
  /** Neuron k of a leg <-> neuron k of the opposite leg in the same segment. */
  cross: number[];
  /** Neuron k of a leg <-> neuron k of the next leg along the same side. */
  inter: number[];
}

export interface InsectBody {
  leg: LegBodyParams;
  /** Leg joints along the body (front, middle, back), relative to the center of mass. */
  segmentX: [number, number, number];
  /** Joints' distance from the body's midline. */
  halfWidth: number;
}

export const defaultInsectBody: InsectBody = { leg: defaultBody, segmentX: [18, 0, -18], halfWidth: 5 };

/** Every length scaled by `g` (an insect that has grown); muscle strength scaled by `strength` (default 1). */
export function grownBody(g: number, strength = 1, base = defaultInsectBody): InsectBody {
  const l = base.leg;
  return {
    leg: { ...l, legLength: l.legLength * g, jointHeight: l.jointHeight * g, instabilityDistance: l.instabilityDistance * g, maxLegForce: l.maxLegForce * strength, maxTorque: l.maxTorque * strength },
    segmentX: base.segmentX.map((x) => x * g) as [number, number, number],
    halfWidth: base.halfWidth * g,
  };
}

/** The whole circuit: six copies of the leg circuit plus the coupling. Neuron k of leg l is l * m + k (m = leg size). */
export function insectCircuit(c: InsectController): CTRNNParams {
  const m = c.leg.size, n = NUM_LEGS * m;
  const taus: number[] = [], biases: number[] = [], gains: number[] = [];
  const weights = new Array(n * n).fill(0);
  for (let l = 0; l < NUM_LEGS; l++) {
    for (let k = 0; k < m; k++) { taus.push(c.leg.taus[k]); biases.push(c.leg.biases[k]); gains.push(c.leg.gains[k]); }
    for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) weights[(l * m + a) * n + (l * m + b)] = c.leg.weights[a * m + b];
  }
  const link = (l1: number, l2: number, w: number[]) => {
    for (let k = 0; k < m; k++) { weights[(l1 * m + k) * n + (l2 * m + k)] = w[k]; weights[(l2 * m + k) * n + (l1 * m + k)] = w[k]; }
  };
  for (let seg = 0; seg < 3; seg++) link(legIndex(0, seg), legIndex(1, seg), c.cross);
  for (let side = 0; side < 2; side++) for (let seg = 0; seg < 2; seg++) link(legIndex(side, seg), legIndex(side, seg + 1), c.inter);
  return { size: n, taus, biases, gains, weights };
}

/** Is (px, py) inside (or on) the convex hull of the points? */
export function hullContains(pts: [number, number][], px: number, py: number): boolean {
  if (pts.length < 3) return false;
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [], upper: [number, number][] = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  if (hull.length < 3) return false;
  for (let i = 0; i < hull.length; i++) if (cross(hull[i], hull[(i + 1) % hull.length], [px, py]) < -1e-12) return false;
  return true;
}

// Buffers for the per-step support test, so it does not allocate
const sx = new Float64Array(NUM_LEGS), sy = new Float64Array(NUM_LEGS), hx = new Float64Array(2 * NUM_LEGS), hy = new Float64Array(2 * NUM_LEGS);
const fx = new Float64Array(NUM_LEGS), fy = new Float64Array(NUM_LEGS);
const crossAt = (ox: number, oy: number, ax: number, ay: number, bx: number, by: number) => (ax - ox) * (by - oy) - (ay - oy) * (bx - ox);

/** hullContains for the first n points of (xs, ys), n <= NUM_LEGS: the same chain and cross products, on the buffers. */
function hullContainsXY(xs: ArrayLike<number>, ys: ArrayLike<number>, n: number, px: number, py: number): boolean {
  if (n < 3) return false;
  for (let i = 0; i < n; i++) { // insertion sort by (x, y)
    const x = xs[i], y = ys[i];
    let j = i - 1;
    while (j >= 0 && (sx[j] > x || (sx[j] === x && sy[j] > y))) { sx[j + 1] = sx[j]; sy[j + 1] = sy[j]; j--; }
    sx[j + 1] = x; sy[j + 1] = y;
  }
  let k = 0;
  for (let i = 0; i < n; i++) { // lower chain
    while (k >= 2 && crossAt(hx[k - 2], hy[k - 2], hx[k - 1], hy[k - 1], sx[i], sy[i]) <= 0) k--;
    hx[k] = sx[i]; hy[k] = sy[i]; k++;
  }
  const base = k - 1; // drop the lower chain's last point; the upper chain starts there
  k = base;
  for (let i = n - 1; i >= 0; i--) {
    while (k - base >= 2 && crossAt(hx[k - 2], hy[k - 2], hx[k - 1], hy[k - 1], sx[i], sy[i]) <= 0) k--;
    hx[k] = sx[i]; hy[k] = sy[i]; k++;
  }
  const h = k - 1; // drop the repeated first point
  if (h < 3) return false;
  for (let i = 0; i < h; i++) {
    const j = i + 1 === h ? 0 : i + 1;
    if (crossAt(hx[i], hy[i], hx[j], hy[j], px, py) < -1e-12) return false;
  }
  return true;
}

export class Insect {
  cx = 0;
  vx = 0;
  legs: Leg[] = Array.from({ length: NUM_LEGS }, () => new Leg());
  nervousSystem: CTRNN;
  body: InsectBody;
  sensorWeights: number[];
  mapping: LegMapping;
  /** Neurons per leg. */
  legSize: number;
  /** 0 cuts all six leg-angle sensors. */
  sensorScale = 1;
  /** Slope of the ground in radians (uphill positive): a constant force of maxLegForce * sin(slope). */
  slope = 0;
  /** Whether the body was supported on the last step. */
  stable = false;
  /** Number of steps on which the body had no support (it "fell"). */
  falls = 0;

  constructor(c: InsectController, body: InsectBody = defaultInsectBody) {
    this.nervousSystem = CTRNN.fromParams(insectCircuit(c));
    this.sensorWeights = c.sensorWeights;
    this.mapping = c.mapping ?? 'step';
    this.legSize = c.leg.size;
    this.body = body;
  }

  side(l: number) { return sideOf(l) === 0 ? -1 : 1; }

  /** Random leg angles and small random neuron states (identical legs would otherwise stay in lockstep forever). */
  reset(rs: RandomState): void {
    const b = this.body.leg;
    this.cx = 0; this.vx = 0; this.falls = 0;
    for (let l = 0; l < NUM_LEGS; l++) {
      const leg = this.legs[l];
      leg.footState = 0;
      leg.angle = rs.uniformRandom(b.backwardAngleLimit, b.forwardAngleLimit);
      leg.omega = leg.forwardForce = leg.backwardForce = 0;
      leg.jointX = this.cx + this.body.segmentX[segOf(l)];
      leg.jointY = this.side(l) * this.body.halfWidth;
      leg.footX = leg.jointX + b.legLength * Math.sin(leg.angle);
      leg.footY = leg.jointY + this.side(l) * b.legLength * Math.cos(leg.angle);
    }
    this.nervousSystem.randomizeCircuitState(-0.1, 0.1, rs);
  }

  /** All six legs in the one-legged walker's starting state (leg fully forward, foot up, neurons at rest). */
  resetLikeSingleLeg(): void {
    const b = this.body.leg;
    this.cx = 0; this.vx = 0; this.falls = 0;
    for (let l = 0; l < NUM_LEGS; l++) {
      const leg = this.legs[l];
      leg.footState = 0; leg.angle = b.forwardAngleLimit; leg.omega = leg.forwardForce = leg.backwardForce = 0;
      leg.jointX = this.cx + this.body.segmentX[segOf(l)];
      leg.jointY = this.side(l) * this.body.halfWidth;
      leg.footX = leg.jointX + b.legLength * Math.sin(leg.angle);
      leg.footY = leg.jointY + this.side(l) * b.legLength * Math.cos(leg.angle);
    }
    for (let i = 0; i < this.nervousSystem.size; i++) this.nervousSystem.setNeuronState(i, 0);
  }

  /** Grow (or shrink) in place: every length scaled to `g` times normal; each leg keeps its angle. */
  resize(g: number): void {
    const body = grownBody(g, this.body.leg.maxLegForce / defaultInsectBody.leg.maxLegForce);
    this.body = body;
    for (let l = 0; l < NUM_LEGS; l++) {
      const leg = this.legs[l], s = this.side(l);
      leg.jointX = this.cx + body.segmentX[segOf(l)];
      leg.jointY = s * body.halfWidth;
      leg.footX = leg.jointX + body.leg.legLength * Math.sin(leg.angle);
      leg.footY = leg.jointY + s * body.leg.legLength * Math.cos(leg.angle);
    }
  }

  /** Force from one supporting leg, with the angle limits as one-way constraints (as LeggedAgent's "new" model). */
  private legForce(leg: Leg): number {
    const b = this.body.leg, f = leg.forwardForce - leg.backwardForce;
    if (leg.footState !== 1) return 0;
    if ((leg.angle >= b.backwardAngleLimit && leg.angle <= b.forwardAngleLimit) || (leg.angle < b.backwardAngleLimit && f < 0) || (leg.angle > b.forwardAngleLimit && f > 0)) return f;
    return 0;
  }

  supported(): boolean {
    let n = 0;
    for (let l = 0; l < NUM_LEGS; l++) {
      const leg = this.legs[l];
      if (leg.footState === 1) { fx[n] = leg.footX; fy[n] = leg.footY; n++; }
    }
    return hullContainsXY(fx, fy, n, this.cx, 0);
  }

  /**
   * One time step. `motor`, if given, replaces the nervous system: it sets each leg's foot state and forces (for
   * hand-designed comparison gaits).
   */
  step(dt: number, motor?: (insect: Insect) => void): void {
    const ns = this.nervousSystem, b = this.body.leg, m = this.legSize;
    if (motor) motor(this);
    else {
      for (let l = 0; l < NUM_LEGS; l++) {
        const a = (this.sensorScale * this.legs[l].angle) / b.forwardAngleLimit;
        for (let k = 0; k < m; k++) ns.externalInputs[l * m + k] = this.sensorWeights[k] * a;
      }
      ns.eulerStep(dt);
      for (let l = 0; l < NUM_LEGS; l++) {
        const leg = this.legs[l], o = l * m, out = ns.outputs;
        if (this.mapping === 'one') {
          // Step1: the other force keeps its last value, as in the C++
          const v = out[o];
          if (v > 0.5) { leg.footState = 1; leg.omega = 0; leg.forwardForce = 2 * (v - 0.5) * b.maxLegForce; }
          else { leg.footState = 0; leg.backwardForce = 2 * (0.5 - v) * b.maxLegForce; }
          continue;
        }
        if (out[o] > 0.5) { leg.footState = 1; leg.omega = 0; } else leg.footState = 0;
        if (this.mapping === 'two') { leg.forwardForce = out[o] * b.maxLegForce; leg.backwardForce = out[o + 1] * b.maxLegForce; }
        else { leg.forwardForce = out[o + 1] * b.maxLegForce; leg.backwardForce = out[o + 2] * b.maxLegForce; }
      }
    }
    this.stable = this.supported();
    if (this.stable) {
      let f = 0, n = 0;
      for (const leg of this.legs) if (leg.footState === 1) { f += this.legForce(leg); n++; }
      this.vx += dt * (f / n - b.maxLegForce * Math.sin(this.slope));
      if (this.vx < -b.maxVelocity) this.vx = -b.maxVelocity;
      if (this.vx > b.maxVelocity) this.vx = b.maxVelocity;
    } else { this.vx = 0; this.falls++; }
    this.cx += dt * this.vx;
    for (let l = 0; l < NUM_LEGS; l++) {
      const leg = this.legs[l], s = this.side(l);
      leg.jointX = this.cx + this.body.segmentX[segOf(l)];
      if (leg.footState === 1) {
        const angle = Math.atan2(leg.footX - leg.jointX, s * (leg.footY - leg.jointY));
        leg.omega = (angle - leg.angle) / dt;
        leg.angle = angle;
      } else {
        leg.omega += dt * b.maxTorque * (leg.backwardForce - leg.forwardForce);
        if (leg.omega < -b.maxOmega) leg.omega = -b.maxOmega;
        if (leg.omega > b.maxOmega) leg.omega = b.maxOmega;
        leg.angle += dt * leg.omega;
        if (leg.angle < b.backwardAngleLimit) { leg.angle = b.backwardAngleLimit; leg.omega = 0; }
        if (leg.angle > b.forwardAngleLimit) { leg.angle = b.forwardAngleLimit; leg.omega = 0; }
        leg.footX = leg.jointX + b.legLength * Math.sin(leg.angle);
        leg.footY = leg.jointY + s * b.legLength * Math.cos(leg.angle);
      }
    }
    // A foot trailing too far behind its joint stalls the body (the single leg's instability rule, per leg)
    for (const leg of this.legs) if (leg.footState === 1 && leg.jointX - leg.footX > b.instabilityDistance) this.vx = 0;
  }
}
