// Analyses for the "Referential communication" explorable (Williams, Beer & Gasser 2008) on this site's evolved
// sender/receiver pairs: trajectories, the paper's generalization plots (where the receiver ends for each target), its
// two free-condition strategies, and this site's own test of when the exchange is over (cutting the agents' view of
// each other part way through a trial).

import presets from '../agents/minimal/refPresets.json';
import {
  arc, decodeRef, REF_CONDITIONS, REF_OFFSETS, REF_RANGE, refTargets, runRef, SENDER_LIMIT, wrapAngle,
  type RefCondition, type RefPair,
} from '../agents/minimal/referential';

export interface RefPreset { seed: number; fitness: number; genome: number[] }
const PRESETS = presets as unknown as { best: Record<RefCondition, number>; agents: Record<RefCondition, RefPreset[]> };

export const refSeeds = (cond: RefCondition) => PRESETS.agents[cond].map((a) => a.seed);
export const bestRef = (cond: RefCondition) => PRESETS.best[cond];
export const refPreset = (cond: RefCondition, seed = bestRef(cond)) => PRESETS.agents[cond].find((a) => a.seed === seed)!;

const cache = new Map<string, RefPair>();
export function refPair(cond: RefCondition, seed = bestRef(cond)): RefPair {
  const key = `${cond}-${seed}`;
  let p = cache.get(key);
  if (!p) { p = decodeRef(refPreset(cond, seed).genome); cache.set(key, p); }
  return p;
}

export const CONDITION_LABEL: Record<RefCondition, string> = { free: 'sender free', discrete: 'four targets', continuum: 'ten targets' };

/** The range of targets a condition is tested over: the whole circle, or the half opposite the sender's region. */
export function targetRange(cond: RefCondition): [number, number] {
  return cond === 'free' ? [0, 2 * Math.PI] : [Math.PI / 2, (3 * Math.PI) / 2];
}

/** n evenly spaced targets over the condition's range (the free range is open at 2π). */
export function targetGrid(cond: RefCondition, n: number): number[] {
  const [a, b] = targetRange(cond);
  return cond === 'free' ? Array.from({ length: n }, (_, k) => a + ((b - a) * k) / n) : Array.from({ length: n }, (_, k) => a + ((b - a) * k) / (n - 1));
}

/** n evenly spaced starting offsets over [−3π/32, 3π/32], skipping 0 (the agents never start on top of each other). */
export function offsetGrid(n: number): number[] {
  const m = (3 * Math.PI) / 32;
  return Array.from({ length: n }, (_, k) => -m + (2 * m * k) / (n - 1)).filter((o) => Math.abs(o) > 1e-9);
}

/**
 * Where the receiver ends for each of n targets (the paper's Figures 5 and 8), for each of the six evolved offsets, and
 * the mean score over targets × offsets on a finer grid of both (the paper used 10,000 random trials).
 */
export function generalization(cond: RefCondition, n: number, seed = bestRef(cond)) {
  const p = refPair(cond, seed), targets = targetGrid(cond, n);
  const finals = REF_OFFSETS.map((o) => targets.map((t) => runRef(p, cond, t, o).final));
  const scores = REF_OFFSETS.map((o) => targets.map((t) => runRef(p, cond, t, o).score));
  // How step-like it is: the share of neighbouring targets between which the receiver's mean end moves less than a
  // third as far as the target does
  const mean = targets.map((_, i) => finals.reduce((a, r) => a + r[i], 0) / finals.length);
  let flat = 0;
  for (let i = 1; i < mean.length; i++) if (Math.abs(mean[i] - mean[i - 1]) < (targets[i] - targets[i - 1]) / 3) flat++;
  return { seed, targets, offsets: REF_OFFSETS, finals, scores, flat: flat / (mean.length - 1), mean: scores.flat().reduce((a, b) => a + b, 0) / (scores.length * targets.length) };
}

/** Mean score over an n × m grid of targets and offsets (unseen ones included). */
export function testScore(cond: RefCondition, n: number, m: number, seed = bestRef(cond)): number {
  const p = refPair(cond, seed), targets = targetGrid(cond, n), offsets = offsetGrid(m);
  let sum = 0;
  for (const t of targets) for (const o of offsets) sum += runRef(p, cond, t, o).score;
  return sum / (targets.length * offsets.length);
}

/** The score of a receiver that ignores the sender and parks at angle `at`, over the condition's evolved targets. */
export function parkedScore(cond: RefCondition, at: number): number {
  const ts = refTargets(cond);
  return ts.reduce((s, t) => s + 1 - (2 * arc(at, t)) / (2 * Math.PI), 0) / ts.length;
}

/**
 * How a pair coordinates, measured over the evolved targets and offsets: the fraction of time the agents sense each
 * other; how much the sender's resting place relative to the target varies (small for "sit and wait"); and the time of
 * the last contact.
 */
export function strategy(cond: RefCondition, seed = bestRef(cond)) {
  const p = refPair(cond, seed);
  let contact = 0, steps = 0, lastContact = 0;
  const rel: number[] = [];
  for (const t of refTargets(cond)) for (const o of REF_OFFSETS) {
    const r = runRef(p, cond, t, o, {}, true, 5);
    r.contact.forEach((c, k) => { if (c) { contact++; lastContact = Math.max(lastContact, r.t[k]); } steps++; });
    // Sender's signed offset from the target at the end, in (−π, π]
    let d = wrapAngle(r.sender[r.sender.length - 1] - t);
    if (d > Math.PI) d -= 2 * Math.PI;
    rel.push(d);
  }
  const mean = rel.reduce((a, b) => a + b, 0) / rel.length;
  const spread = Math.sqrt(rel.reduce((a, b) => a + (b - mean) ** 2, 0) / rel.length);
  return { contact: contact / steps, senderOffset: mean, senderSpread: spread, lastContact };
}

/** Every stored pair of a condition: fitness, test score, and its strategy measures. */
export function pairTable(cond: RefCondition, n: number, m: number) {
  return refSeeds(cond).map((seed) => ({ seed, fitness: refPreset(cond, seed).fitness, test: testScore(cond, n, m, seed), ...strategy(cond, seed) }));
}

/**
 * This site's own test: cut the agents' view of each other at each of `times` and score the evolved targets and
 * offsets. Once the score stops depending on it, the receiver's course is settled.
 */
export function blinding(cond: RefCondition, times: number[], seed = bestRef(cond)) {
  const p = refPair(cond, seed), ts = refTargets(cond);
  const score = (blindAt: number | undefined) => {
    let s = 0;
    for (const t of ts) for (const o of REF_OFFSETS) s += runRef(p, cond, t, o, blindAt === undefined ? {} : { blindAt }).score;
    return s / (ts.length * REF_OFFSETS.length);
  };
  return { cond, times, score: times.map((t) => score(t)), normal: score(undefined) };
}

export const timeGrid = (step: number, end = 90) => Array.from({ length: Math.floor(end / step) + 1 }, (_, k) => k * step);
export { REF_CONDITIONS, REF_RANGE, SENDER_LIMIT };
