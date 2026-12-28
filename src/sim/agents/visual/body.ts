// Port of the visual categorization agent (VisualAgent.cpp, VisualObject.h; Matthew Setzler's
// implementation of Beer 2003 in EvolutionaryAgents v1.2), plus the variant used by Izquierdo's
// VisuallyGuidedAgent tasks (GuidedAgent, Aperture; bottom of file). Indices are 0-based.
//
// The agent sits at y = 0 and moves horizontally. Seven rays fan upward over a 30° visual
// angle; each ray's input to sensory neuron i is InputGain * (MaxRayLength - length) / MaxRayLength.
// Neurons 13 and 14 (indices 12, 13) drive velocity: vx = VelGain * (o13 - o14).

import { CTRNN } from '../../core/ctrnn';
import type { RandomState } from '../../core/random';

export const Pi = 3.1415926535897;
export const BodySize = 30.0;
export const EnvWidth = 400.0;
export const MaxRayLength = 220.0;
export const InputGain = 10.0;
export const VisualAngle = Pi / 6;
export const VelGain = 5;
export const NumRays = 7;

export interface Ray {
  m: number;
  b: number;
  startX: number;
  startY: number;
  length: number;
}

/**
 * Circles and lines are the shapes of VisualObject.h. Diamonds (squares on a corner, `size` the length of a side) and the
 * hybrids between a circle and a diamond are this site's additions after Beer (2003), who evolved and analyzed a
 * circle/diamond discriminator; they are checked in tests/diamond.test.ts.
 */
export type ObjectShape = 'circle' | 'line' | 'diamond' | 'hybrid';

/** Beer (2003)'s hybrid in polar form: R(θ; α) = (1 − α)·R_circle + α·R_diamond(θ), 0 a circle and 1 a diamond. */
export function hybridRadius(theta: number, alpha: number, size: number): number {
  const diamond = size / Math.SQRT2 / (Math.abs(Math.cos(theta)) + Math.abs(Math.sin(theta)));
  return (1 - alpha) * (size / 2) + alpha * diamond;
}

export class VisualObject {
  shape: ObjectShape;
  cx: number;
  cy: number;
  vy: number;
  size: number;
  /** For a hybrid: 0 a circle, 1 a diamond. */
  alpha = 0;

  constructor(shape: ObjectShape, ix = 0.0, iy = 275.0, vy = -3.0, size = 30.0) {
    this.shape = shape;
    this.cx = ix;
    this.cy = iy;
    this.vy = vy;
    this.size = size;
  }

  step(dt: number): void {
    this.cy += dt * this.vy;
  }

  /** Shorten the ray if it hits this object (assumes the agent looks up at it). */
  rayIntersection(ray: Ray): void {
    if (this.shape === 'line') this.lineIntersection(ray);
    else if (this.shape === 'diamond') this.diamondIntersection(ray);
    else if (this.shape === 'hybrid') this.hybridIntersection(ray);
    else this.circleIntersection(ray);
  }

  /** Unit direction of a ray, pointing up from its start. */
  private static direction(ray: Ray): [number, number] {
    if (ray.m === Infinity) return [0, 1];
    const n = Math.sqrt(1 + ray.m * ray.m), s = ray.m > 0 ? 1 : -1;
    return [s / n, (s * ray.m) / n];
  }

  /** The region |x − cx| + |y − cy| ≤ h, h half the diagonal: the nearest of the ray's crossings of its four edges. */
  private diamondIntersection(ray: Ray): void {
    const h = this.size / Math.SQRT2, [ux, uy] = VisualObject.direction(ray), px = ray.startX - this.cx, py = ray.startY - this.cy;
    let best = Infinity;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const along = sx * ux + sy * uy;
      if (along === 0) continue;
      const s = (h - sx * px - sy * py) / along;
      if (s < 0 || s >= best) continue;
      // On this edge only where x and y have the edge's signs
      const x = px + s * ux, y = py + s * uy;
      if (sx * x >= -1e-12 && sy * y >= -1e-12) best = s;
    }
    if (best < ray.length) ray.length = best;
  }

  /** A hybrid has no closed form: the first point along the ray inside R(θ; α), found numerically. */
  private hybridIntersection(ray: Ray): void {
    const [ux, uy] = VisualObject.direction(ray), px = ray.startX - this.cx, py = ray.startY - this.cy;
    // Where the ray is inside the circle that encloses every hybrid
    const R = this.size / Math.SQRT2, b = px * ux + py * uy, disc = b * b - (px * px + py * py - R * R);
    if (disc < 0) return;
    const s0 = Math.max(0, -b - Math.sqrt(disc)), s1 = -b + Math.sqrt(disc);
    if (s1 <= s0) return;
    // The gauge |p| / R(θ) − 1 is below zero inside the shape. Along a line it has one valley (exactly so for a convex
    // shape), so its lowest point is found first: a ray that only clips a corner is then not stepped over.
    const outside = (s: number) => { const x = px + s * ux, y = py + s * uy; return Math.hypot(x, y) / hybridRadius(Math.atan2(y, x), this.alpha, this.size) - 1; };
    if (outside(s0) <= 0) { if (s0 < ray.length) ray.length = s0; return; }
    let a = s0, c = s1;
    for (let i = 0; i < 60; i++) { const m1 = a + (c - a) / 3, m2 = c - (c - a) / 3; if (outside(m1) < outside(m2)) c = m2; else a = m1; }
    const low = (a + c) / 2;
    if (outside(low) > 0) return;
    let lo = s0, hi = low;
    for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (outside(m) > 0) lo = m; else hi = m; }
    if (hi < ray.length) ray.length = hi;
  }

  private lineIntersection(ray: Ray): void {
    const xIntersect = ray.m === Infinity ? ray.startX : (this.cy - ray.b) / ray.m;
    if (Math.abs(this.cx - xIntersect) > this.size / 2.0 || this.cy < 0) return;
    const newLength = Math.sqrt((xIntersect - ray.startX) ** 2 + (this.cy - ray.startY) ** 2);
    if (newLength < ray.length) ray.length = newLength;
  }

  private circleIntersection(ray: Ray): void {
    const { cx, cy, size } = this;
    if (ray.m === Infinity) {
      if (Math.abs(ray.startX - cx) > size / 2) return;
      const xIntersect = ray.startX;
      const A = 1;
      const B = -2 * cy;
      const C = cy ** 2 - (size / 2) ** 2 + (xIntersect - cx) ** 2;
      const disc = B ** 2 - 4 * A * C;
      const yIntersect = (-B - Math.sqrt(disc)) / (2 * A);
      const newLength = Math.abs(yIntersect - ray.startY);
      if (newLength < ray.length) ray.length = newLength;
      return;
    }
    const A = 1 + ray.m ** 2;
    const B = 2 * (ray.m * (ray.b - cy) - cx);
    const C = cx ** 2 + ray.b ** 2 - 2 * ray.b * cy + cy ** 2 - (size / 2) ** 2;
    const disc = B ** 2 - 4 * A * C;
    if (disc < 0) return;
    const x1 = (-B + Math.sqrt(disc)) / (2 * A);
    const y1 = ray.m * x1 + ray.b;
    const d1 = Math.sqrt((x1 - ray.startX) ** 2 + (y1 - ray.startY) ** 2);
    const x2 = (-B - Math.sqrt(disc)) / (2 * A);
    const y2 = ray.m * x2 + ray.b;
    const d2 = Math.sqrt((x2 - ray.startX) ** 2 + (y2 - ray.startY) ** 2);
    const newLength = d1 < d2 ? d1 : d2;
    if (newLength < ray.length) ray.length = newLength;
  }
}

/** A ray of a fan. Its slope and its start offset from the body's center depend only on its angle, so makeRays
 *  computes them once (VisualAgent::ResetRays recomputes the same values every step). */
export interface FanRay extends Ray { dx: number; dy: number }

/** Rays fanned evenly over the visual angle, starting on a circle of the given radius, as VisualAgent::ResetRays does. */
export function makeRays(n: number, radius = BodySize / 2): FanRay[] {
  const rays: FanRay[] = [];
  let theta = -VisualAngle / 2;
  for (let i = 0; i < n; i++) {
    const vertical = Math.abs(theta) < 0.0000001;
    rays.push({
      m: vertical ? Infinity : 1 / Math.tan(theta), b: 0, startX: 0, startY: 0, length: MaxRayLength,
      dx: vertical ? 0 : radius * Math.sin(theta), dy: vertical ? radius : radius * Math.cos(theta),
    });
    theta += VisualAngle / (n - 1);
  }
  return rays;
}

/** The position-dependent part of VisualAgent::ResetRays. */
export function resetRays(rays: FanRay[], cx: number, cy: number): void {
  for (let i = 0; i < rays.length; i++) {
    const ray = rays[i];
    ray.b = cy - ray.m * cx;
    ray.length = MaxRayLength;
    ray.startX = ray.m === Infinity ? cx : cx + ray.dx;
    ray.startY = cy + ray.dy;
  }
}

export class VisualAgent {
  cx = 0;
  cy = 0;
  vx = 0;
  nervousSystem: CTRNN;
  rays: FanRay[] = makeRays(NumRays);

  constructor(ns: CTRNN) {
    this.nervousSystem = ns;
  }

  setPositionX(x: number): void {
    this.cx = x;
    this.resetRays();
  }

  reset(rs: RandomState, ix: number, iy: number, randomize: boolean): void {
    this.cx = ix;
    this.cy = iy;
    this.vx = 0;
    if (randomize) this.nervousSystem.randomizeCircuitState(-0.1, 0.1, rs);
    else this.nervousSystem.randomizeCircuitState(0.0, 0.0, rs);
    this.resetRays();
  }

  resetRays(): void {
    resetRays(this.rays, this.cx, this.cy);
  }

  step(dt: number, object: VisualObject): void {
    this.resetRays();
    const ns = this.nervousSystem;
    for (let i = 0; i < NumRays; i++) {
      object.rayIntersection(this.rays[i]);
      ns.externalInputs[i] = (InputGain * (MaxRayLength - this.rays[i].length)) / MaxRayLength;
    }
    ns.eulerStep(dt);
    this.vx = VelGain * (ns.outputs[12] - ns.outputs[13]);
    this.cx = this.cx + dt * this.vx;
    if (this.cx < -EnvWidth / 2) this.cx = -EnvWidth / 2;
    else if (this.cx > EnvWidth / 2) this.cx = EnvWidth / 2;
  }
}

// ---------------------------------------------------------------------------------------------
// Variant from Eduardo Izquierdo's VisuallyGuidedAgent (with Randall Beer and Matthew Setzler;
// github.com/edizquierdo/VisuallyGuidedAgent). Geometry and objects are the same, but the rays
// are not neurons: each ray's input, (MaxRayLength - length) / MaxRayLength, feeds the interneurons
// through a sensor weight matrix. The CTRNN holds only the interneurons and the two motor neurons,
// and vx = GuidedVelGain * (o[M1] - o[M2]). (Its VisualObject also has a heading angle, always 0 in
// the tasks, which makes its Step identical to the one above.)

export const GuidedInputGain = 1.0;
export const GuidedVelGain = 8.0;

/** Anything the rays can hit. */
export interface Sensed {
  rayIntersection(ray: Ray): void;
}

/**
 * Izquierdo's affordance stimulus: two horizontal line segments (each `segment` wide) falling
 * together and leaving a gap of width `gap` centered at `center`.
 */
export class Aperture implements Sensed {
  left: VisualObject;
  right: VisualObject;
  gap: number;
  center: number;

  constructor(center: number, gap: number, iy: number, vy = -3.0, segment = 30.0) {
    this.center = center;
    this.gap = gap;
    this.right = new VisualObject('line', gap / 2 + segment / 2.0 + center, iy, vy, segment);
    this.left = new VisualObject('line', -(gap / 2) - segment / 2.0 + center, iy, vy, segment);
  }

  get cy(): number {
    return this.left.cy;
  }

  step(dt: number): void {
    this.left.step(dt);
    this.right.step(dt);
  }

  rayIntersection(ray: Ray): void {
    this.left.rayIntersection(ray);
    this.right.rayIntersection(ray);
  }
}

export class GuidedAgent {
  cx = 0;
  cy = 0;
  vx = 0;
  readonly numRays: number;
  readonly numInter: number;
  nervousSystem: CTRNN;
  /** Row-major by ray: sensorWeights[ray * numInter + inter]. */
  sensorWeights: Float64Array;
  /** Ray inputs used on the last step. */
  inputs: Float64Array;
  rays: FanRay[];

  constructor(ns: CTRNN, sensorWeights: ArrayLike<number>, numRays: number, numInter: number) {
    this.nervousSystem = ns;
    this.numRays = numRays;
    this.numInter = numInter;
    this.sensorWeights = Float64Array.from(sensorWeights);
    this.inputs = new Float64Array(numRays);
    this.rays = makeRays(numRays);
  }

  setPositionX(x: number): void {
    this.cx = x;
    this.resetRays();
  }

  /** Reset(ix, iy, 0): neuron states set to 0 (RandomizeCircuitState(0, 0)). */
  reset(ix: number, iy: number): void {
    this.cx = ix;
    this.cy = iy;
    this.vx = 0;
    const ns = this.nervousSystem;
    for (let i = 0; i < ns.size; i++) ns.setNeuronState(i, 0.0);
    this.resetRays();
  }

  resetRays(): void {
    resetRays(this.rays, this.cx, this.cy);
  }

  /** Step (one object) or Step2 (two objects, e.g. an aperture's lines). */
  step(dt: number, objects: readonly Sensed[]): void {
    this.resetRays();
    const ns = this.nervousSystem, nr = this.numRays, ni = this.numInter, sw = this.sensorWeights;
    for (let i = 0; i < nr; i++) {
      for (const o of objects) o.rayIntersection(this.rays[i]);
      this.inputs[i] = (GuidedInputGain * (MaxRayLength - this.rays[i].length)) / MaxRayLength;
    }
    for (let j = 0; j < ni; j++) {
      let net = 0.0;
      for (let i = 0; i < nr; i++) net += sw[i * ni + j] * this.inputs[i];
      ns.externalInputs[j] = net;
    }
    ns.eulerStep(dt);
    const n = ns.size;
    this.vx = GuidedVelGain * (ns.outputs[n - 2] - ns.outputs[n - 1]);
    this.cx = this.cx + dt * this.vx;
    if (this.cx < -EnvWidth / 2) this.cx = -EnvWidth / 2;
    else if (this.cx > EnvWidth / 2) this.cx = EnvWidth / 2;
  }
}
