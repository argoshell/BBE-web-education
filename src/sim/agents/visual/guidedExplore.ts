// Analyses for the "Size and affordances" explorable, on the ported visually guided agent (guided.ts): categorization
// curves, holding the agent still while it watches, and a body of a different size (rays starting on a larger circle).

import { CTRNN } from '../../core/ctrnn';
import { Aperture, BodySize, GuidedAgent, GuidedInputGain, MaxRayLength, VisualAngle, VisualObject, type Sensed } from './body';
import { decodeGuided, guidedPresetList, NUMINTER, NUMRAYS, OBJECTHEIGHT, runGuidedTrial, STARTHEIGHT, type GuidedController, type GuidedTask } from './guided';

/** The page's agents: the specialists and the agent evolved on both tasks at once. */
export function guidedAgents(): { size: GuidedController; aperture: GuidedController; both: GuidedController } {
  const by = (t: string) => decodeGuided(guidedPresetList.find((p) => p.task === t)!.genome);
  return { size: by('size'), aperture: by('aperture'), both: by('both') };
}

/** Did the agent end centered on the object or aperture (approach: catch, pass through) rather than away from it? */
export const APPROACH_DISTANCE = 15;

/** Starting offsets used for the page's curves (both sides, never exactly centered). */
export const CURVE_POSITIONS = [-24, -18, -12, -6, -2, 2, 6, 12, 18, 24];

/** An agent whose body has diameter `bodySize`: its rays start on a circle of that size (BodySize = 30 normally). */
class SizedAgent extends GuidedAgent {
  radius: number;
  constructor(ctl: GuidedController, bodySize: number) {
    super(CTRNN.fromParams(ctl.circuit), ctl.sensorWeights, NUMRAYS, NUMINTER);
    this.radius = bodySize / 2;
  }
  override resetRays(): void {
    const n = this.rays.length;
    let theta = -VisualAngle / 2;
    for (let i = 0; i < n; i++) {
      const r = this.rays[i];
      if (Math.abs(theta) < 1e-7) { r.m = Infinity; r.startX = this.cx; r.startY = this.cy + this.radius; }
      else { r.m = 1 / Math.tan(theta); r.startX = this.cx + this.radius * Math.sin(theta); r.startY = this.cy + this.radius * Math.cos(theta); }
      r.b = this.cy - r.m * this.cx;
      r.length = MaxRayLength;
      theta += VisualAngle / (n - 1);
    }
  }
}

export interface TrialOptions {
  /** The agent can see but not move until the object has fallen this fraction of the way (0 = never held). */
  hold?: number;
  /** Body diameter (default 30, the body it was evolved with). */
  bodySize?: number;
  /** Record agent x - object x and the object's height every `every` steps. */
  every?: number;
}

/** One trial that can be stepped (for live figures), with the page's manipulations. Matches runGuidedTrial when
 *  neither is used. */
export class GuidedRun {
  agent: GuidedAgent;
  objects: Sensed[];
  task: GuidedTask;
  pos: number;
  size: number;
  t = 0;
  done = false;
  private fall: (dt: number) => void;
  private heightOf: () => number;
  private holdY: number;

  constructor(ctl: GuidedController, task: GuidedTask, pos: number, size: number, o: TrialOptions = {}) {
    const bodySize = o.bodySize ?? BodySize;
    this.agent = bodySize === BodySize ? new GuidedAgent(CTRNN.fromParams(ctl.circuit), ctl.sensorWeights, NUMRAYS, NUMINTER) : new SizedAgent(ctl, bodySize);
    this.agent.reset(0, 0); this.agent.setPositionX(0);
    this.task = task; this.pos = pos; this.size = size;
    if (task === 'size') { const c = new VisualObject('circle', pos, STARTHEIGHT, -3, size); this.objects = [c]; this.fall = (dt) => c.step(dt); this.heightOf = () => c.cy; }
    else { const ap = new Aperture(pos, size, STARTHEIGHT, -3, OBJECTHEIGHT); this.objects = [ap.left, ap.right]; this.fall = (dt) => ap.step(dt); this.heightOf = () => ap.cy; }
    this.holdY = STARTHEIGHT - (o.hold ?? 0) * (STARTHEIGHT - BodySize);
  }

  get height(): number { return this.heightOf(); }
  /** Agent x minus the object's (or aperture's) center. */
  get offset(): number { return this.agent.cx - this.pos; }

  step(dt = 0.1): void {
    if (this.done) return;
    // The fall ends where the original's does (the object reaches BodySize above the agent)
    if (this.heightOf() <= BodySize) { this.done = true; return; }
    this.agent.step(dt, this.objects);
    if (this.heightOf() > this.holdY) { this.agent.cx = 0; this.agent.vx = 0; }
    this.fall(dt);
    this.t += dt;
    if (this.heightOf() <= BodySize) this.done = true;
  }
}

/** A trial with the page's manipulations. Returns the final distance and, if asked, the path. */
export function guidedTrial(ctl: GuidedController, task: GuidedTask, pos: number, size: number, o: TrialOptions = {}): { d: number; path: [number, number][] } {
  if ((o.bodySize ?? BodySize) === BodySize && !o.hold && !o.every) return { d: runGuidedTrial(ctl, { task, pos, size }, 0.1), path: [] };
  const r = new GuidedRun(ctl, task, pos, size, o);
  const path: [number, number][] = [];
  let k = 0;
  while (!r.done) { r.step(0.1); if (o.every && k++ % o.every === 0) path.push([r.offset, r.height]); }
  return { d: Math.abs(r.offset), path };
}

/** What the agent sees with the object (circle of diameter `size`, or aperture of width `size`) at (x, y) relative to
 *  it: each ray's end point and its input (0 when the ray touches nothing). */
export function guidedView(task: GuidedTask, x: number, y: number, size: number): { ends: [number, number][]; inputs: number[] } {
  const a = new GuidedAgent(new CTRNN(NUMINTER + 2), new Array(NUMRAYS * NUMINTER).fill(0), NUMRAYS, NUMINTER);
  a.reset(0, 0); a.setPositionX(0);
  const objs: Sensed[] = task === 'size' ? [new VisualObject('circle', x, y, -3, size)] : (() => { const ap = new Aperture(x, size, y, -3, OBJECTHEIGHT); return [ap.left, ap.right]; })();
  return rayView(a, objs);
}

/** Ray end points and inputs of an agent for these objects (rays reset to the agent's position first). */
export function rayView(a: GuidedAgent, objs: readonly Sensed[]): { ends: [number, number][]; inputs: number[] } {
  a.resetRays();
  const n = a.rays.length;
  return a.rays.reduce((acc, r, i) => {
    const ray = { ...r };
    for (const o of objs) o.rayIntersection(ray);
    const theta = -VisualAngle / 2 + (i * VisualAngle) / (n - 1);
    acc.ends.push([ray.startX + ray.length * Math.sin(theta), ray.startY + ray.length * Math.cos(theta)]);
    acc.inputs.push((GuidedInputGain * (MaxRayLength - ray.length)) / MaxRayLength);
    return acc;
  }, { ends: [] as [number, number][], inputs: [] as number[] });
}

/** Fraction of starting positions in which the agent approaches (catches, passes through), for each size. */
export function approachCurve(ctl: GuidedController, task: GuidedTask, sizes: number[], o: TrialOptions = {}): number[] {
  return sizes.map((size) => CURVE_POSITIONS.filter((pos) => guidedTrial(ctl, task, pos, size, o).d < APPROACH_DISTANCE).length / CURVE_POSITIONS.length);
}

/** The size at which the agent switches from one response to the other (first size where the curve crosses 1/2). */
export function boundary(sizes: number[], curve: number[]): number {
  for (let k = 1; k < sizes.length; k++) if ((curve[k - 1] - 0.5) * (curve[k] - 0.5) <= 0 && curve[k - 1] !== curve[k]) {
    const f = (0.5 - curve[k - 1]) / (curve[k] - curve[k - 1]);
    return sizes[k - 1] + f * (sizes[k] - sizes[k - 1]);
  }
  return NaN;
}

/** Proportion of correct responses over the curve positions and the sizes 20..40 (not 30): the right response is
 *  catch small circles / pass wide gaps. */
export function correctFraction(ctl: GuidedController, task: GuidedTask, o: TrialOptions = {}): number {
  const body = o.bodySize ?? BodySize;
  let right = 0, n = 0;
  for (let size = 20; size <= 40; size += 1) {
    if (size === body) continue;
    const small = size < body;
    for (const pos of CURVE_POSITIONS) {
      const approach = guidedTrial(ctl, task, pos, size, o).d < APPROACH_DISTANCE;
      if (approach === (task === 'size' ? small : !small)) right++;
      n++;
    }
  }
  return right / n;
}
