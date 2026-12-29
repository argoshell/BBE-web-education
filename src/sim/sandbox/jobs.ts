// The sandbox's background jobs. A compiled model holds closures and cannot cross to a worker, so each job takes
// the model's text and the parameter values and compiles there (the last few texts are remembered).

import { spectrum } from '../analysis/oscillation';
import { findLimitCycle, findPeriodicOrbit, followCycle, lyapunov, type CycleBranch, type LimitCycle, type Lyapunov, type PeriodicOrbit } from './cycles';
import { bifurcationList, equilibriumBranches, findEquilibria, type Branch, type Equilibrium, type NamedBifurcation } from './equilibria';
import { compileCached } from './model';
import { basins, orbitDiagram, planeData, saddleManifolds, type BasinSpec, type Basins, type Manifold, type OrbitDiagram, type OrbitSpec, type PlaneData, type PlaneSpec } from './portrait';
import { runModel, startOf, type Run } from './run';

/** What every job is told about the model: its text and the current values of its parameters. */
export interface ModelRef { text: string; p: number[] }

/** A start: one value for each state, null to keep the model's own. */
export type Start = (number | null)[] | null;
const startArray = (x0: Start) => (x0 ? x0.map((v) => (v === null ? NaN : v)) : null);

export interface SeriesStats {
  /** For each state, then each auxiliary quantity: the period and swing over the second half of the run (NaN where
   *  it does not swing). */
  period: number[];
  amplitude: number[];
  min: number[];
  max: number[];
}

export interface RunResult extends Run { stats: SeriesStats }

/** The swing and period of each recorded series over the second half of a run. The period is the mean time between
 *  upward crossings of the middle of the swing (over the last five at most); a swing too small to tell from rounding
 *  is not a rhythm. */
export function statsOf(run: Run): SeriesStats {
  const from = Math.floor(run.t.length / 2), out: SeriesStats = { period: [], amplitude: [], min: [], max: [] }, t = run.t;
  for (const x of [...run.states, ...run.aux]) {
    let min = Infinity, max = -Infinity;
    for (let i = from; i < x.length; i++) { if (x[i] < min) min = x[i]; if (x[i] > max) max = x[i]; }
    const amplitude = max - min;
    let period = NaN;
    if (Number.isFinite(amplitude) && amplitude > 1e-7 * (1 + Math.abs(max) + Math.abs(min))) {
      const mid = (min + max) / 2, crossings: number[] = [];
      for (let i = Math.max(from, 1); i < x.length; i++)
        if (x[i - 1] < mid && x[i] >= mid) crossings.push(t[i - 1] + ((mid - x[i - 1]) / (x[i] - x[i - 1])) * (t[i] - t[i - 1]));
      if (crossings.length >= 3) {
        const k = Math.min(5, crossings.length - 1);
        period = (crossings[crossings.length - 1] - crossings[crossings.length - 1 - k]) / k;
      }
    }
    out.period.push(period); out.amplitude.push(Number.isFinite(amplitude) ? amplitude : NaN); out.min.push(min); out.max.push(max);
  }
  return out;
}

export interface BranchResult {
  branches: Branch[];
  bifurcations: NamedBifurcation[];
  cycles: CycleBranch[];
  /** True if the search for rhythms ran out of its time allowance. */
  partial: boolean;
}

export type CycleResult = { kind: 'cycle'; cycle: LimitCycle } | { kind: 'orbit'; orbit: PeriodicOrbit } | { kind: 'none'; why: string };

export interface LyapunovResult {
  lyap: Lyapunov;
  /** The distance between two runs that start a hair apart, sample by sample. */
  apart: { t: Float64Array; d: Float64Array };
  start: Float64Array;
}

/** Equilibria across a parameter, the points where they change, and (for a flow that makes its own time) the
 *  rhythms across it: looked for at a few values of the parameter and just past each Hopf point, then followed. */
export function branchDiagram(a: ModelRef & { k: number; range: [number, number]; box: [number, number][]; starts: number[][]; x0: number[]; cycles: boolean; budgetMs?: number; t?: number }): BranchResult {
  const m = compileCached(a.text), [lo, hi] = a.range;
  const branches = equilibriumBranches(m, a.p, a.k, lo, hi, { box: a.box, starts: a.starts, tries: 48, t: a.t });
  const bifurcations = bifurcationList(branches, hi - lo);
  const cycles: CycleBranch[] = [];
  let partial = false;
  if (a.cycles && m.kind === 'flow' && m.autonomous) {
    const t0 = Date.now(), budget = a.budgetMs ?? 12000, q = Float64Array.from(a.p), h = Math.min(m.settings.step, 0.05);
    const known = (lambda: number, c: LimitCycle) => cycles.some((b) => b.points.some((pt, i) => {
      const prev = b.points[i - 1];
      if (!prev || (lambda - prev.lambda) * (lambda - pt.lambda) > 0) return false;
      return Math.abs(pt.period - c.period) < 0.1 * c.period && pt.max.every((v, s) => Math.abs(v - c.max[s]) < 0.1 * (1e-9 + Math.abs(c.max[s] - c.min[s])) + 1e-6);
    }));
    const seeds = Array.from({ length: 7 }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / 7);
    for (const b of bifurcations) if (b.kind === 'hopf') seeds.push(b.lambda - 0.02 * (hi - lo), b.lambda + 0.02 * (hi - lo));
    search: for (const lambda of seeds) {
      if (Date.now() - t0 > budget) { partial = true; break; }
      if (lambda < lo || lambda > hi) continue;
      q[a.k] = lambda;
      // From the run's own start, and from a nudge off each equilibrium that is not stable there
      const starts: ArrayLike<number>[] = [a.x0];
      for (const e of findEquilibria(m, q, { box: a.box, tries: 12 })) if (e.stability !== 'stable') starts.push(Float64Array.from(e.x, (v, i) => v + 1e-3 * (1 + Math.abs(v)) * (i % 2 ? -1 : 1)));
      for (const x0 of starts) {
        const c = findLimitCycle(m, q, x0, { settle: m.settings.duration, maxPeriod: Math.max(500, m.settings.duration), h });
        if (!c || c.neutral || known(lambda, c)) continue;
        cycles.push(followCycle(m, a.p, a.k, c, lambda, lo, hi, { steps: 80, h }));
        if (Date.now() - t0 > budget) { partial = true; break search; }
      }
    }
  }
  return { branches, bifurcations, cycles, partial };
}

export const sandboxJobs = {
  'sandbox.run': (a: ModelRef & { x0: Start; seed: number; duration?: number; maxSamples?: number }): RunResult => {
    const m = compileCached(a.text), run = runModel(m, { p: a.p, x0: startArray(a.x0), seed: a.seed, duration: a.duration, maxSamples: a.maxSamples ?? 12000 });
    return { ...run, stats: statsOf(run) };
  },

  /** Several runs from different starts (for the portrait), thinned more than the main run. */
  'sandbox.runs': (a: ModelRef & { starts: number[][]; seed: number; duration?: number; maxSamples?: number }): Run[] => {
    const m = compileCached(a.text);
    return a.starts.map((x0) => runModel(m, { p: a.p, x0, seed: a.seed, duration: a.duration, maxSamples: a.maxSamples ?? 3000, aux: true }));
  },

  'sandbox.equilibria': (a: ModelRef & { starts: number[][]; box: [number, number][]; tries?: number; seed?: number; t?: number }): Equilibrium[] =>
    findEquilibria(compileCached(a.text), a.p, { starts: a.starts, box: a.box, tries: a.tries ?? 96, seed: a.seed ?? 1, t: a.t }),

  /** Nullclines and arrows in a plane, and (for two states) the curves through each saddle. */
  'sandbox.plane': (a: ModelRef & { spec: PlaneSpec; equilibria: Equilibrium[] }): { plane: PlaneData; manifolds: Manifold[] } => {
    const m = compileCached(a.text);
    return { plane: planeData(m, a.p, a.spec), manifolds: saddleManifolds(m, a.p, a.equilibria, a.spec.xr, a.spec.yr) };
  },

  'sandbox.cycle': (a: ModelRef & { x0: number[]; settle?: number; maxPeriod?: number; reverse?: boolean }): CycleResult => {
    const m = compileCached(a.text);
    if (m.kind === 'map') {
      const orbit = findPeriodicOrbit(m, a.p, a.x0, { settle: a.settle, maxPeriod: a.maxPeriod });
      return orbit ? { kind: 'orbit', orbit } : { kind: 'none', why: 'No orbit of a short period attracts this start: the iterates escape, or never repeat.' };
    }
    if (!m.autonomous) return { kind: 'none', why: 'The equations depend on time itself, so a rhythm here is forced from outside. The search is for rhythms a system makes by itself; the spectrum still shows what periods are in the run.' };
    const cycle = findLimitCycle(m, a.p, a.x0, { settle: a.settle ?? m.settings.duration, maxPeriod: a.maxPeriod ?? Math.max(500, m.settings.duration), reverse: a.reverse });
    return cycle ? { kind: 'cycle', cycle }
      : { kind: 'none', why: a.reverse ? 'Running backward from here finds no rhythm.' : 'From here the state settles, escapes, or does not come back round in the time allowed.' };
  },

  'sandbox.branches': branchDiagram,

  /** What the run settles to at each value of a parameter; with `both`, swept up and then down. */
  'sandbox.orbit': (a: ModelRef & { spec: OrbitSpec; both?: boolean }): OrbitDiagram[] => {
    const m = compileCached(a.text);
    return a.both ? [orbitDiagram(m, a.p, { ...a.spec, carry: true, down: false }), orbitDiagram(m, a.p, { ...a.spec, carry: true, down: true })] : [orbitDiagram(m, a.p, a.spec)];
  },

  'sandbox.basins': (a: ModelRef & { spec: BasinSpec }): Basins => basins(compileCached(a.text), a.p, a.spec),

  /** Lyapunov exponents from a start, and how fast two runs a hair apart separate. */
  'sandbox.lyapunov': (a: ModelRef & { x0: Start; seed: number; transient?: number; duration?: number; nudge?: number }): LyapunovResult => {
    const m = compileCached(a.text), start = startOf(m, a.p, startArray(a.x0), a.seed);
    const lyap = lyapunov(m, a.p, start, { transient: a.transient, duration: a.duration });
    // Two runs, the second moved by a part in 10^8 along the first state
    const nudge = a.nudge ?? 1e-8, other = Float64Array.from(start);
    other[0] += nudge * (1 + Math.abs(other[0]));
    const r1 = runModel(m, { p: a.p, x0: start, seed: a.seed, maxSamples: 2000, aux: false }), r2 = runModel(m, { p: a.p, x0: other, seed: a.seed, maxSamples: 2000, aux: false });
    const len = Math.min(r1.t.length, r2.t.length), d = new Float64Array(len);
    for (let k = 0; k < len; k++) { let s = 0; for (let i = 0; i < r1.states.length; i++) s += (r1.states[i][k] - r2.states[i][k]) ** 2; d[k] = Math.sqrt(s); }
    return { lyap, apart: { t: r1.t.slice(0, len), d }, start };
  },

  /** The spectrum of one recorded series (evenly sampled). */
  'sandbox.spectrum': (a: { x: Float64Array; dt: number }) => spectrum(a.x, a.dt, 0),
};
