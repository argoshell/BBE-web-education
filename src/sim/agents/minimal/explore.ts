// Analyses for the "Minimal cognition" explorable: orientation and object persistence (Beer 1996), short-term memory
// (Slocum, Downey & Beer 2000; Gallagher & Beer 1999) and selective attention (Slocum et al. 2000; Goldenberg,
// Garcowski & Beer 2004), on the ported agents of this folder.

import { CTRNN, type CTRNNParams } from '../../core/ctrnn';
import attentionPresets from './attentionPresets.json';
import { BODY_SIZE, ENV_HEIGHT, MovingCircle, ProximityAgent, type Eye, type Fall, type TrialOptions } from './body';
import type { MinimalController } from './common';
import memoryPresets from './memoryPresets.json';
import { attentionArch, attentionBody, categorize, categoryIndex, randomAttentionTrials, START_Y as ATT_START_Y, type AttentionTrial } from './attention';
import { FALL_SPEED, MEMORY_START_Y, memoryArchs, memoryBody, randomMemoryTrials, slocumRanges } from './memory';
import { decode } from './network';
import orientationPresets from './orientationPresets.json';
import { ORIENT_START_Y, orientArchs, orientBody, orientRanges, randomOrientTrials, type OrientTrial } from './orientation';

export type MinimalAgentKey = 'reactive' | 'dynamical' | 'vertical' | 'diagonal' | 'attention';

export interface PageAgent { key: MinimalAgentKey; ctl: MinimalController; eye: Eye; velGain: number; opts: TrialOptions; params: number }

/** The page's agents, from the evolved presets. */
export function minimalAgents(): Record<MinimalAgentKey, PageAgent> {
  const o = orientationPresets as { kind: 'reactive' | 'dynamical'; genome: number[] }[];
  const m = memoryPresets as { task: 'vertical' | 'diagonal'; genome: number[] }[];
  const a = attentionPresets as { inter: number; genome: number[] }[];
  const orient = (k: 'reactive' | 'dynamical'): PageAgent => {
    const arch = orientArchs[k], g = o.find((p) => p.kind === k)!.genome;
    return { key: k, ctl: { arch, circuit: decode(g, arch, orientRanges) }, eye: orientBody.eye, velGain: orientBody.velGain, opts: { startY: ORIENT_START_Y }, params: g.length };
  };
  const mem = (k: 'vertical' | 'diagonal'): PageAgent => {
    const arch = memoryArchs[k], g = m.find((p) => p.task === k)!.genome;
    return { key: k, ctl: { arch, circuit: decode(g, arch, slocumRanges) }, eye: memoryBody.eye, velGain: memoryBody.velGain, opts: { startY: MEMORY_START_Y, blindAfter: 0.1 }, params: g.length };
  };
  const att = a[0], attArch = attentionArch(att.inter);
  return {
    reactive: orient('reactive'), dynamical: orient('dynamical'), vertical: mem('vertical'), diagonal: mem('diagonal'),
    attention: { key: 'attention', ctl: { arch: attArch, circuit: decode(att.genome, attArch, slocumRanges) }, eye: attentionBody.eye, velGain: attentionBody.velGain, opts: { startY: ATT_START_Y }, params: att.genome.length },
  };
}

/** A trial that can be stepped; follows runFalls exactly. */
export class MinimalRun {
  agent: ProximityAgent;
  objects: MovingCircle[];
  active: boolean[];
  t = 0;
  dx: number[];
  blindT = NaN;
  private opts: TrialOptions;
  constructor(circuit: CTRNNParams, eye: Eye, velGain: number, falls: Fall[], opts: TrialOptions = {}) {
    this.agent = new ProximityAgent(CTRNN.fromParams(circuit), eye, velGain);
    this.agent.reset(0);
    this.objects = falls.map((f) => new MovingCircle(f.x, f.y ?? opts.startY ?? ENV_HEIGHT, f.vx, f.vy));
    this.active = this.objects.map(() => true);
    this.dx = this.objects.map(() => NaN);
    this.opts = opts;
  }
  get done(): boolean { return !this.active.some(Boolean); }
  step(dt = 0.1): void {
    if (this.done) return;
    const a = this.agent;
    a.step(dt, this.objects.filter((_, k) => this.active[k]));
    if (this.opts.blindAfter !== undefined && !a.blind && Math.abs(a.cx) >= this.opts.blindAfter) { a.blind = true; this.blindT = this.t + dt; }
    this.objects.forEach((o, k) => {
      if (!this.active[k]) return;
      o.step(dt);
      if (o.cy <= BODY_SIZE / 2) { this.active[k] = false; this.dx[k] = a.cx - o.cx; }
    });
    this.t += dt;
  }
  /** Whether any ray touches object k now (and the agent isn't blind). */
  sees(k: number): boolean { return !this.agent.blind && this.active[k] && this.agent.sees(this.objects[k]); }
}

export interface Path { t: number[]; agentX: number[]; ox: number[][]; oy: number[][]; seen: boolean[][]; blind: boolean[] }

/** Run a trial and record its path every `every` steps. */
export function runPath(p: PageAgent, falls: Fall[], every = 3): { path: Path; dx: number[]; blindT: number } {
  const r = new MinimalRun(p.ctl.circuit, p.eye, p.velGain, falls, p.opts);
  const path: Path = { t: [], agentX: [], ox: falls.map(() => []), oy: falls.map(() => []), seen: falls.map(() => []), blind: [] };
  let k = 0;
  const rec = () => {
    path.t.push(r.t); path.agentX.push(r.agent.cx); path.blind.push(r.agent.blind);
    r.objects.forEach((o, j) => { path.ox[j].push(r.active[j] ? o.cx : NaN); path.oy[j].push(r.active[j] ? o.cy : NaN); path.seen[j].push(r.sees(j)); });
  };
  rec();
  while (!r.done) { r.step(); if (++k % every === 0 || r.done) rec(); }
  return { path, dx: r.dx, blindT: r.blindT };
}

// ------------------------------------------------------------------ orientation and object persistence

const orientFall = (t: OrientTrial): Fall => ({ x: t.x, vx: t.vx, vy: t.vy, y: ORIENT_START_Y });

/** Orientation outcome on random trials: mean miss, catches (|dx| < 15), and catches among trials in which the object
 *  left the field of view before landing ("persistence" trials). */
export function orientStats(p: PageAgent, n = 200, seed = 7) {
  let miss = 0, caught = 0, lost = 0, caughtLost = 0;
  for (const t of randomOrientTrials(n, seed)) {
    const { path, dx } = runPath(p, [orientFall(t)], 1);
    const s = path.seen[0];
    const first = s.indexOf(true), wasLost = first >= 0 && s.slice(first).some((v, i) => !v && Number.isFinite(path.ox[0][first + i]));
    miss += Math.abs(dx[0]) / n;
    const c = Math.abs(dx[0]) < 15;
    if (c) caught++;
    if (wasLost) { lost++; if (c) caughtLost++; }
  }
  return { meanMiss: miss, caught: caught / n, lost, caughtLost };
}

/** Speed of the agent from the moment it stops seeing the object until the object lands (mean |vx|), per trial. */
export function speedWhileUnseen(p: PageAgent, t: OrientTrial): number {
  const r = new MinimalRun(p.ctl.circuit, p.eye, p.velGain, [orientFall(t)], p.opts);
  let seenOnce = false, sum = 0, n = 0;
  while (!r.done) {
    r.step();
    const s = r.sees(0);
    if (s) seenOnce = true;
    else if (seenOnce && r.active[0]) { sum += Math.abs(r.agent.vx); n++; }
  }
  return n ? sum / n : NaN;
}

// ------------------------------------------------------------------ short-term memory

/** Final agent and object positions for random memory trials (Slocum et al. 2000, Fig. 9 / 11). */
export function memoryAccuracy(p: PageAgent, task: 'vertical' | 'diagonal', n = 120, seed = 3) {
  return randomMemoryTrials(task, n, seed).map((t) => {
    const r = new MinimalRun(p.ctl.circuit, p.eye, p.velGain, [{ x: t.x, vx: t.vx, vy: -FALL_SPEED }], p.opts);
    while (!r.done) r.step();
    const objX = r.agent.cx - r.dx[0];
    return { x: t.x, vx: t.vx, agentX: r.agent.cx, objX, blindT: r.blindT };
  });
}

/** The agent's velocity over a memory trial, and when it went blind. */
export function memoryVelocity(p: PageAgent, x: number, vx = 0): { t: number[]; v: number[]; blindT: number } {
  const r = new MinimalRun(p.ctl.circuit, p.eye, p.velGain, [{ x, vx, vy: -FALL_SPEED }], p.opts);
  const t: number[] = [], v: number[] = [];
  while (!r.done) { r.step(); t.push(r.t); v.push(r.agent.vx); }
  return { t, v, blindT: r.blindT };
}

// ------------------------------------------------------------------ selective attention

/** Fraction of each category (neither, passing only, permanence only, both) and the mean score in each. */
export function attentionStats(p: PageAgent, n = 300, seed = 11) {
  const trials = randomAttentionTrials(n, seed);
  const sums = [0, 0, 0, 0], counts = [0, 0, 0, 0];
  for (const t of trials) {
    const idx = categoryIndex(categorize(t));
    const r = new MinimalRun(p.ctl.circuit, p.eye, p.velGain, attFalls(t), p.opts);
    while (!r.done) r.step();
    const score = Math.max(0, (200 - (Math.abs(r.dx[0]) + Math.abs(r.dx[1]))) / 200);
    sums[idx] += score; counts[idx]++;
  }
  return { counts, scores: sums.map((s, i) => (counts[i] ? s / counts[i] : NaN)), overall: sums.reduce((a, b) => a + b, 0) / n };
}

export function attFalls(t: AttentionTrial): Fall[] {
  return [{ x: t.x1, vx: t.vx1, vy: -t.vy1, y: ATT_START_Y }, { x: t.x2, vx: t.vx2, vy: -t.vy2, y: ATT_START_Y }];
}

/** Persistence on fast, shallow trials (sideways speed at least 3, falling at most 1.5): catches and speed while unseen. */
export function persistenceStats(p: PageAgent, n = 100, seed = 5) {
  const trials = randomOrientTrials(2000, seed).filter((t) => Math.abs(t.vx) >= 3 && Math.abs(t.vy) <= 1.5).slice(0, n);
  let caught = 0, sp = 0, m = 0;
  for (const t of trials) {
    const { dx } = runPath(p, [orientFall(t)], 5);
    if (Math.abs(dx[0]) < 15) caught++;
    const s = speedWhileUnseen(p, t);
    if (Number.isFinite(s)) { sp += s; m++; }
  }
  return { n: trials.length, caught, unseenSpeed: sp / m };
}
