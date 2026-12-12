// The experiments of Di Paolo (2000) §5 on an evolved robot: long-term stability, left/right inversion of the
// sensors, time to adaptation against time of inversion (Figure 5), the gain disruptions of §5.3, and the control
// with plasticity switched off at the moment of the disruption. Worker-safe: plain data in and out.
//
// The paper judges phototaxis and adaptation by eye from plots of the distance to the source. The operational
// definitions used here (all choices, listed in docs/PLAN.md):
//  - a source is HELD when the robot spends at least half of its presentation within 4 body radii of it (the radius
//    of the paper's fitness term F_P);
//  - a robot is long-term STABLE when at least 90% of the sources are held in each quarter of a long run;
//  - after a disruption the robot has ADAPTED at the first source that starts `run` (10) held sources in a row, and
//    the TIME TO ADAPTATION is the time from the disruption to the appearance of that source (0 when the very next
//    source already starts such a run: the disruption did not break phototaxis).

import { NEURONS, PhotoSim, type RobotParams, type SourceSummary, type WorldConfig } from './model';

/** A change applied at the moment a new source appears. Fields left out keep their current value. */
export interface Disruption {
  /** Exchange the sensors left/right (visual inversion). */
  swap?: boolean;
  /** Factors on the motor gains [left, right] and on the sensor gains [left, right] (1 = unchanged). */
  motorFactor?: [number, number];
  sensorFactor?: [number, number];
  /** false freezes all weights from this moment (the control without plasticity). */
  plastic?: boolean;
}

export interface LifetimeEvent extends Disruption {
  /** Apply at the first change of source at or after this time ... */
  atTime?: number;
  /** ... or when this source (0-based) appears. */
  atSource?: number;
}

export interface LifetimeOptions {
  world: WorldConfig;
  seed: number;
  /** Number of sources presented. */
  sources: number;
  events?: LifetimeEvent[];
  /** Keep a trace with one sample per this many time units (0 or absent: none). */
  traceEvery?: number;
  /** Keep the 64 weights at the end of every source. */
  keepWeights?: boolean;
}

export interface LifetimeTrace {
  /** Time at the end of each window. */
  t: Float64Array;
  /** Distance to the current source at the end of each window, and its largest value within the window. */
  dist: Float64Array;
  maxDist: Float64Array;
  /** Mean firing rate of each neuron over each window: z[neuron][window]. */
  z: Float64Array[];
  /** Mean fraction of neurons with p = 0 over each window. */
  homeo: Float64Array;
}

export interface Lifetime {
  sources: SourceSummary[];
  /** For each event, the index of the source at which it was applied (-1: the run ended first) and the time. */
  applied: { source: number; time: number }[];
  /** Weights at the start of the run and at the end of every source: (sources + 1) rows of 64, row-major. */
  weights?: Float64Array;
  trace?: LifetimeTrace;
}

/** Set the simulation's run-time switches from a disruption. */
export function applyDisruption(sim: PhotoSim, d: Disruption): void {
  if (d.swap !== undefined) sim.swapped = d.swap;
  if (d.motorFactor) sim.motorFactor = [d.motorFactor[0], d.motorFactor[1]];
  if (d.sensorFactor) sim.sensorFactor = [d.sensorFactor[0], d.sensorFactor[1]];
  if (d.plastic !== undefined) sim.net.plastic = d.plastic;
}

/** One robot's life over a series of sources, with disruptions applied at changes of source. */
export function runLifetime(robot: RobotParams, o: LifetimeOptions): Lifetime {
  const sim = new PhotoSim(robot, o.world, o.seed);
  const events = o.events ?? [];
  const applied = events.map(() => ({ source: -1, time: NaN }));
  const nW = sim.net.w.length;
  const weights = o.keepWeights ? new Float64Array((o.sources + 1) * nW) : undefined;
  weights?.set(sim.net.w, 0);
  // Trace windows
  const every = o.traceEvery && o.traceEvery > 0 ? Math.max(1, Math.round(o.traceEvery / o.world.dt)) : 0;
  const tT: number[] = [], tD: number[] = [], tMax: number[] = [], tH: number[] = [];
  const tZ: number[][] = Array.from({ length: NEURONS }, () => []);
  const zSum = new Float64Array(NEURONS);
  let hSum = 0, dMax = 0, inWindow = 0;
  const onStep = every ? (s: PhotoSim) => {
    for (let i = 0; i < NEURONS; i++) zSum[i] += s.net.z[i];
    hSum += s.net.homeostaticCount();
    if (s.dist > dMax) dMax = s.dist;
    if (++inWindow === every) {
      tT.push(s.time); tD.push(s.distance()); tMax.push(dMax); tH.push(hSum / (every * NEURONS));
      for (let i = 0; i < NEURONS; i++) { tZ[i].push(zSum[i] / every); zSum[i] = 0; }
      hSum = 0; dMax = 0; inWindow = 0;
    }
  } : undefined;

  const sources: SourceSummary[] = [];
  for (let k = 0; k < o.sources; k++) {
    events.forEach((e, i) => {
      if (applied[i].source >= 0) return;
      if (e.atSource !== undefined ? k >= e.atSource : sim.time >= (e.atTime ?? 0)) {
        applyDisruption(sim, e);
        applied[i] = { source: k, time: sim.time };
      }
    });
    sources.push(sim.runSource(onStep));
    weights?.set(sim.net.w, (k + 1) * nW);
  }
  const out: Lifetime = { sources, applied };
  if (weights) out.weights = weights;
  if (every) out.trace = { t: Float64Array.from(tT), dist: Float64Array.from(tD), maxDist: Float64Array.from(tMax), z: tZ.map((a) => Float64Array.from(a)), homeo: Float64Array.from(tH) };
  return out;
}

// ------------------------------------------------------------------ operational definitions

/** Fraction of a source's presentation the robot must spend near it for the source to count as held. */
export const HELD_NEAR = 0.5;
/** Held sources in a row that count as (re)established phototaxis. */
export const ADAPTED_RUN = 10;
/** Share of held sources, in every quarter of a long run, that counts as long-term stable. */
export const STABLE_SHARE = 0.9;

export const isHeld = (s: SourceSummary): boolean => s.near >= HELD_NEAR;

export function heldFraction(sources: SourceSummary[], from = 0, to = sources.length): number {
  let c = 0;
  for (let k = from; k < to; k++) if (isHeld(sources[k])) c++;
  return to > from ? c / (to - from) : NaN;
}

/** Index of the first source at or after `from` that starts `run` held sources in a row (-1: none). */
export function firstSustained(sources: SourceSummary[], from: number, run = ADAPTED_RUN): number {
  let streak = 0;
  for (let k = from; k < sources.length; k++) {
    streak = isHeld(sources[k]) ? streak + 1 : 0;
    if (streak === run) return k - run + 1;
  }
  return -1;
}

/**
 * A looser reading of "adapted", closer to judging distance plots by eye (the paper's Figure 9 counts a run with
 * missed sources afterwards): a source is approached when the robot ends its presentation at less than a fifth of
 * the distance it started from (1 - D_f / D_i > 0.8, as in F_D), and phototaxis is back at the first source that
 * starts a window of 10 with at least 8 approached.
 */
export const APPROACHED = 0.8;
export const LOOSE_WINDOW = 10;
export const LOOSE_NEED = 8;

export const isApproached = (s: SourceSummary): boolean => s.di > 0 && 1 - s.df / s.di > APPROACHED;

/** Index of the first source at or after `from` that starts a window of LOOSE_WINDOW with LOOSE_NEED approached (-1: none). */
export function firstMostlyApproached(sources: SourceSummary[], from: number): number {
  for (let k = from; k + LOOSE_WINDOW <= sources.length; k++) {
    let c = 0;
    for (let j = k; j < k + LOOSE_WINDOW; j++) if (isApproached(sources[j])) c++;
    if (c >= LOOSE_NEED) return k;
  }
  return -1;
}

// ------------------------------------------------------------------ §5.1 long-term stability

export interface StabilityResult {
  sources: number;
  held: number;
  /** Held fraction in each quarter of the run. */
  quarters: [number, number, number, number];
  stable: boolean;
  /** Mean over sources of the time near the source and of the homeostatic fraction. */
  near: number;
  homeo: number;
  /** Mean absolute difference between the final and the initial (genetic) weights. */
  weightDrift: number;
}

/** Normal phototaxis over a long series of sources (the paper uses 100 to 400). */
export function longTermStability(robot: RobotParams, world: WorldConfig, seed: number, sources = 200): StabilityResult {
  const life = runLifetime(robot, { world, seed, sources, keepWeights: true });
  const s = life.sources, q = Math.floor(sources / 4);
  const quarters = [0, 1, 2, 3].map((i) => heldFraction(s, i * q, i === 3 ? sources : (i + 1) * q)) as [number, number, number, number];
  const w = life.weights!, nW = w.length / (sources + 1);
  let drift = 0;
  for (let k = 0; k < nW; k++) drift += Math.abs(w[sources * nW + k] - w[k]);
  return {
    sources,
    held: heldFraction(s),
    quarters,
    stable: Math.min(...quarters) >= STABLE_SHARE,
    near: s.reduce((a, x) => a + x.near, 0) / sources,
    homeo: s.reduce((a, x) => a + x.homeo, 0) / sources,
    weightDrift: drift / nW,
  };
}

// ------------------------------------------------------------------ §5.2, §5.3 disruptions

export interface DisruptionOptions {
  world: WorldConfig;
  seed: number;
  /** The disruption is applied at the first change of source at or after this time. */
  atTime: number;
  /** Sources presented after the disruption. */
  sourcesAfter: number;
  disruption: Disruption;
  run?: number;
  traceEvery?: number;
  keepWeights?: boolean;
}

export interface DisruptionResult {
  /** Source index and time at which the disruption was applied. */
  atSource: number;
  atTime: number;
  /** Held fraction before the disruption. */
  before: number;
  /** Held fraction over the first 10 sources after it (low: a maladaptive period). */
  early: number;
  adapted: boolean;
  /** First source of the sustained run of held sources (-1: never within the run). */
  adaptedSource: number;
  /** Time from the disruption to that source's appearance (NaN: never). 0: phototaxis was not broken. */
  timeToAdaptation: number;
  /** The same under the looser reading (`firstMostlyApproached`): first source, and time from the disruption (NaN: never). */
  looseSource: number;
  looseTime: number;
  /** Held fraction from adaptation to the end of the run (NaN: never adapted). */
  after: number;
  /** Mean distance to the source over the sources between the disruption and adaptation (or the end). */
  maladaptiveDistance: number;
  /** Mean homeostatic fraction before the disruption, between disruption and adaptation, and after adaptation. */
  homeoBefore: number;
  homeoDuring: number;
  homeoAfter: number;
  /** Mean absolute weight change, over the 64 connections, from the disruption to the end of the run. */
  weightChange: number;
  /** Mean time near the source after adaptation (compare with `nearBefore`). */
  nearBefore: number;
  nearAfter: number;
  life?: Lifetime;
}

const mean = (s: SourceSummary[], f: (x: SourceSummary) => number, from: number, to: number): number => {
  let a = 0;
  for (let k = from; k < to; k++) a += f(s[k]);
  return to > from ? a / (to - from) : NaN;
};

/**
 * Normal phototaxis until `atTime`, then a disruption at the next change of source, then `sourcesAfter` more
 * sources. Pass `keepLife` to get the per-source records (and trace) back.
 */
export function disruptionTest(robot: RobotParams, o: DisruptionOptions, keepLife = false): DisruptionResult {
  // Sources before the disruption last at most 1.25 T each, so this many always reach atTime
  const w = o.world, before = Math.ceil(o.atTime / ((1 - w.durationJitter) * w.T)) + 1;
  const life = runLifetime(robot, { world: w, seed: o.seed, sources: before + o.sourcesAfter, events: [{ ...o.disruption, atTime: o.atTime }], traceEvery: o.traceEvery, keepWeights: true });
  const s = life.sources, at = life.applied[0].source, run = o.run ?? ADAPTED_RUN;
  const end = Math.min(s.length, at + o.sourcesAfter);
  const cut = s.slice(0, end);
  const a = firstSustained(cut, at, run);
  const stop = a >= 0 ? a : end;
  const loose = firstMostlyApproached(cut, at);
  const wts = life.weights!, nW = wts.length / (s.length + 1);
  let dw = 0;
  for (let k = 0; k < nW; k++) dw += Math.abs(wts[end * nW + k] - wts[at * nW + k]);
  const out: DisruptionResult = {
    atSource: at,
    atTime: life.applied[0].time,
    before: heldFraction(cut, 0, at),
    early: heldFraction(cut, at, Math.min(end, at + 10)),
    adapted: a >= 0,
    adaptedSource: a,
    timeToAdaptation: a >= 0 ? cut[a].t0 - life.applied[0].time : NaN,
    after: a >= 0 ? heldFraction(cut, a, end) : NaN,
    looseSource: loose,
    looseTime: loose >= 0 ? cut[loose].t0 - life.applied[0].time : NaN,
    maladaptiveDistance: mean(cut, (x) => x.meanDist, at, stop),
    homeoBefore: mean(cut, (x) => x.homeo, 0, at),
    homeoDuring: mean(cut, (x) => x.homeo, at, stop),
    homeoAfter: a >= 0 ? mean(cut, (x) => x.homeo, a, end) : NaN,
    weightChange: dw / nW,
    nearBefore: mean(cut, (x) => x.near, 0, at),
    nearAfter: a >= 0 ? mean(cut, (x) => x.near, a, end) : NaN,
  };
  if (keepLife) {
    if (!o.keepWeights) delete life.weights;
    out.life = life;
  }
  return out;
}

/** Left/right inversion of the sensors at the first change of source at or after `atTime`. */
export function inversionTest(robot: RobotParams, world: WorldConfig, seed: number, atTime: number, sourcesAfter: number, keepLife = false): DisruptionResult {
  return disruptionTest(robot, { world, seed, atTime, sourcesAfter, disruption: { swap: true }, traceEvery: keepLife ? 10 : 0 }, keepLife);
}

/** The control: the same inversion with every weight frozen from that moment. */
export function frozenInversionTest(robot: RobotParams, world: WorldConfig, seed: number, atTime: number, sourcesAfter: number, keepLife = false): DisruptionResult {
  return disruptionTest(robot, { world, seed, atTime, sourcesAfter, disruption: { swap: true, plastic: false }, traceEvery: keepLife ? 10 : 0 }, keepLife);
}

export interface AdaptationPoint {
  /** Requested time of inversion, and the mean and standard deviation of the actual times (a change of source). */
  requested: number;
  time: number;
  timeStd: number;
  runs: number;
  adapted: number;
  /** Mean and standard deviation of the time to adaptation over the runs that adapted (NaN if none). */
  mean: number;
  std: number;
  times: number[];
}

/** Figure 5: time to adaptation against the time of inversion, `seeds.length` runs per point. */
export function adaptationVsInversionTime(robot: RobotParams, world: WorldConfig, times: number[], seeds: number[], sourcesAfter: number): AdaptationPoint[] {
  return times.map((requested) => {
    const rs = seeds.map((seed) => inversionTest(robot, world, seed, requested, sourcesAfter));
    const at = rs.map((r) => r.atTime), ok = rs.filter((r) => r.adapted).map((r) => r.timeToAdaptation);
    const m = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
    const sd = (a: number[]) => (a.length ? Math.sqrt(m(a.map((x) => (x - m(a)) ** 2))) : NaN);
    return { requested, time: m(at), timeStd: sd(at), runs: rs.length, adapted: ok.length, mean: m(ok), std: sd(ok), times: rs.map((r) => r.timeToAdaptation) };
  });
}

/** The gain disruptions of §5.3 (and the 40% reduction of Figure 9). */
export const GAIN_DISRUPTIONS: { name: string; disruption: Disruption }[] = [
  { name: 'right motor -50%', disruption: { motorFactor: [1, 0.5] } },
  { name: 'right motor +50%', disruption: { motorFactor: [1, 1.5] } },
  { name: 'right motor -40% (Fig. 9)', disruption: { motorFactor: [1, 0.6] } },
  { name: 'left motor -50%', disruption: { motorFactor: [0.5, 1] } },
  { name: 'left motor +50%', disruption: { motorFactor: [1.5, 1] } },
  { name: 'right sensor -25%', disruption: { sensorFactor: [1, 0.75] } },
  { name: 'right sensor +50%', disruption: { sensorFactor: [1, 1.5] } },
  { name: 'left sensor -75%', disruption: { sensorFactor: [0.25, 1] } },
  { name: 'left sensor +100%', disruption: { sensorFactor: [2, 1] } },
];

export function gainDisruptionTests(robot: RobotParams, world: WorldConfig, seed: number, atTime: number, sourcesAfter: number): { name: string; result: DisruptionResult }[] {
  return GAIN_DISRUPTIONS.map((g) => ({ name: g.name, result: disruptionTest(robot, { world, seed, atTime, sourcesAfter, disruption: g.disruption }) }));
}
