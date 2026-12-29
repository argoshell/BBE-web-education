// The Ashby entries of the sandbox's library: each is run against the site's own flow (src/sim/analysis/ashby*.ts)
// with the same integrator and step, and each statement its entry makes is checked here.

import { describe, expect, it } from 'vitest';
import {
  BICYCLE, BICYCLE_FALL, bicycleFallTime, bicycleFlow, gustyBicycleFlow, lineOfBehaviour, pendulumFlow, pendulumPeriod, rk4Step, rk4Work, type Flow,
} from '../src/sim/analysis/ashby';
import {
  BODY, bodyEffort, bodyFlow, bodySettles, catRestingDistance, FIRE, FIRE_ROOM, GOVERNOR, governorFlow, governorStable, hearthFlow, joinedFlow, joinedStable,
  surfaceFlow, surfaceHeight, THERMOSTAT, thermostatFlow, thermostatRange, type FireAnimal,
} from '../src/sim/analysis/ashby2';
import { fourUnits, Homeostat, hurwitzStable, RATE, SELF, TRAVEL, twoUnitLoop, twoUnitsByHand, uniselectorValues, vetoEquilibria, vetoFlow } from '../src/sim/analysis/ashby3';
import type { Complex } from '../src/sim/analysis/linalg';
import { findLimitCycle } from '../src/sim/sandbox/cycles';
import { bifurcationList, equilibriumBranches, findEquilibria } from '../src/sim/sandbox/equilibria';
import { ashbyEntries, HOMEOSTAT_FOUR, HOMEOSTAT_LOOP_SEED, homeostatSetting } from '../src/sim/sandbox/library/ashby';
import { compileModel, type Model } from '../src/sim/sandbox/model';
import { basins } from '../src/sim/sandbox/portrait';
import { runModel, startOf, type Run } from '../src/sim/sandbox/run';
import { explorableById } from '../src/ui/explore/catalog';

const entry = (id: string) => ashbyEntries.find((e) => e.id === id)!;
const model = (id: string) => compileModel(entry(id).text);
const withP = (m: Model, set: Record<string, number>) => {
  const p = Float64Array.from(m.p0);
  for (const [k, v] of Object.entries(set)) { expect(m.indexOfParam(k), k).toBeGreaterThanOrEqual(0); p[m.indexOfParam(k)] = v; }
  return p;
};
const bif = (m: Model, p: ArrayLike<number>, name: string, lo: number, hi: number, box?: [number, number][]) =>
  bifurcationList(equilibriumBranches(m, p, m.indexOfParam(name), lo, hi, { box }), hi - lo);
const sorted = (ev: Complex[]) => [...ev].sort((a, b) => a.re - b.re || a.im - b.im);
const auxOf = (m: Model, run: Run, name: string) => run.aux[m.aux.indexOf(name)];
const last = <T,>(a: ArrayLike<T>): T => a[a.length - 1];

interface Against { p?: ArrayLike<number>; x0?: number[]; duration?: number; /** The site's state, if it has more variables, and where the model's states are in it. */ site0?: number[]; pick?: number[] }

/**
 * The entry as it is run on the page (its own method and step) against the site's `lineOfBehaviour` for the same
 * flow: classical Runge-Kutta both, the site taking 4 steps of the model's step for each state it records. Returns
 * the largest difference, relative to 1 + the size of the value, over every recorded state.
 */
function against(m: Model, flow: Flow, o: Against = {}): number {
  expect(m.settings.method).toBe('rk4');
  const h = m.settings.step, p = o.p ?? m.p0, x0 = Array.from(startOf(m, p, o.x0 ?? null));
  const n = Math.round((o.duration ?? m.settings.duration) / h / 4);
  const run = runModel(m, { p, x0, duration: 4 * n * h, maxSamples: 1e9, aux: false });
  const line = lineOfBehaviour(flow, o.site0 ?? x0, 4 * h, n), pick = o.pick ?? x0.map((_, i) => i);
  // A run that a stop condition ended is compared as far as it went
  const kept = Math.floor((run.t.length - 1) / 4);
  expect(kept).toBeGreaterThan(10);
  let worst = 0;
  for (let k = 0; k <= kept; k++) for (let i = 0; i < pick.length; i++) worst = Math.max(worst, Math.abs(run.states[i][4 * k] - line[k][pick[i]]) / (1 + Math.abs(line[k][pick[i]])));
  return worst;
}

/** Times between successive upward crossings of `level` by a recorded quantity. */
function periods(t: ArrayLike<number>, v: ArrayLike<number>, level = 0): number[] {
  const at: number[] = [];
  for (let k = 1; k < v.length; k++) if (v[k - 1] < level && v[k] >= level) at.push(t[k - 1] + ((t[k] - t[k - 1]) * (level - v[k - 1])) / (v[k] - v[k - 1]));
  return at.slice(1).map((u, i) => u - at[i]);
}
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

describe('sandbox library: the Ashby entries as a set', () => {
  it('every entry compiles, runs to its end, and opens with names the model has', () => {
    expect(new Set(ashbyEntries.map((e) => e.id)).size).toBe(ashbyEntries.length);
    const views = ['series', 'portrait', 'equilibria', 'rhythm', 'bifurcation', 'basins', 'chaos'];
    for (const e of ashbyEntries) {
      expect(e.id).toMatch(/^ashby-[a-z-]+$/);
      expect(e.group).toBe('explorables');
      expect(explorableById.has(e.from!.id), e.id).toBe(true);
      const m = compileModel(e.text);
      expect(m.kind).toBe('flow');
      expect(m.title.length, e.id).toBeGreaterThan(10);
      const run = runModel(m);
      expect(run.end, e.id).toBe('end');
      expect(run.tFinal, e.id).toBeCloseTo(m.settings.duration, 9);
      const names = new Set([...m.states, ...m.aux]);
      for (const k of ['x', 'y', 'of'] as const) if (e.open?.[k]) expect(names.has(e.open[k]!), `${e.id} ${k}`).toBe(true);
      for (const s of e.open?.series ?? []) expect(names.has(s), `${e.id} ${s}`).toBe(true);
      if (e.open?.param) {
        const q = m.params[m.indexOfParam(e.open.param)];
        expect(q, e.id).toBeTruthy();
        expect(e.open.range![0]).toBeGreaterThanOrEqual(q.min); expect(e.open.range![1]).toBeLessThanOrEqual(q.max);
      }
      // Every slider's range holds its value
      for (const q of m.params) { expect(q.value, `${e.id} ${q.name}`).toBeGreaterThanOrEqual(q.min); expect(q.value, `${e.id} ${q.name}`).toBeLessThanOrEqual(q.max); }
      expect(e.tryIt.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.tryIt.length, e.id).toBeLessThanOrEqual(4);
      for (const s of e.tryIt) expect(views).toContain(s.view);
      // Prose is typeset: no straight quotes
      for (const s of [e.title, e.about, e.differs ?? '', ...e.tryIt.map((x) => x.text)]) expect(s, e.id).not.toMatch(/['"]/);
    }
  });
});

describe('sandbox library: Ashby part 1', () => {
  it('pendulum: the site’s flow step for step, with and without friction', () => {
    const m = model('ashby-pendulum');
    expect(against(m, pendulumFlow())).toBeLessThan(1e-12);
    expect(against(m, pendulumFlow(0.7), { p: withP(m, { friction: 0.7 }), x0: [1.2, 0] })).toBeLessThan(1e-12);
    // The site's own test of the period (tests/ashby.test.ts): steps of 0.00025 from a swing of 0.05
    const fine = runModel(m, { x0: [0.05, 0], step: 0.00025, duration: 3, maxSamples: 1e9 }), site = lineOfBehaviour(pendulumFlow(), [0.05, 0], 0.001, 3000);
    for (let k = 0; k <= 3000; k += 50) { expect(fine.states[0][4 * k]).toBe(site[k][0]); expect(fine.states[1][4 * k]).toBe(site[k][1]); }
    // The comparison can fail: another length is another run
    expect(against(m, pendulumFlow(0, { length: 41, g: 981 }))).toBeGreaterThan(1e-4);
  });

  it('pendulum: small swings take 1.2687 s; wide ones longer; friction makes hanging still attract', () => {
    const m = model('ashby-pendulum'), T0 = pendulumPeriod();
    expect(T0).toBeCloseTo(1.2687, 4);
    // (Newton may also land on the same two states a turn further round: only those in the window are kept)
    const eq = findEquilibria(m, m.p0, { box: [[-4, 4], [-5, 5]] }).filter((e) => Math.abs(e.x[0]) < 4);
    expect(eq.map((e) => [Math.round(e.x[0] * 1e6) / 1e6 + 0, e.stability])).toEqual([[-3.141593, 'saddle'], [0, 'nonhyperbolic'], [3.141593, 'saddle']]);
    // Hanging still: a pair of eigenvalues on the imaginary axis, whose size gives the period of small swings
    const hang = sorted(eq[1].eigenvalues);
    expect(Math.abs(hang[1].re)).toBeLessThan(1e-12);
    expect((2 * Math.PI) / hang[1].im).toBeCloseTo(T0, 10);
    expect(hang[1].im).toBeCloseTo(4.95, 2);
    // As run: a swing of 0.05 rad, lengthened by the factor 1 + A^2 / 16 of the pendulum's series
    const run = runModel(m);
    expect(mean(periods(run.t, run.states[1]))).toBeCloseTo(T0 * (1 + 0.05 ** 2 / 16), 6);
    expect(mean(periods(run.t, run.states[1]))).toBeCloseTo(1.269, 3);
    const wide = runModel(m, { x0: [2.5, 0] });
    expect(mean(periods(wide.t, wide.states[1]))).toBeCloseTo(2.08, 2);
    // The rhythm view's search: the loop through the start, one of a family
    const lc = findLimitCycle(m, m.p0, startOf(m))!;
    expect(lc.period).toBeCloseTo(1.269, 3);
    expect(Math.abs(lc.period - T0 * (1 + 0.05 ** 2 / 16))).toBeLessThan(1e-6);
    expect([lc.stable, lc.neutral]).toEqual([false, true]);
    // With friction
    const p = withP(m, { friction: 0.7 }), damped = findEquilibria(m, p, { box: [[-1, 1], [-1, 1]] });
    expect(damped.length).toBe(1);
    expect([damped[0].stability, damped[0].type]).toEqual(['stable', 'spiral']);
    expect(damped[0].eigenvalues[0].re).toBeCloseTo(-0.35, 10);
    expect(Math.abs(damped[0].eigenvalues[0].im)).toBeCloseTo(4.94, 2);
    expect(findLimitCycle(m, p, startOf(m))).toBeNull();
    const end = runModel(m, { p, x0: [1.2, 0] }).final;
    expect(Math.hypot(end[0], end[1] / hang[1].im)).toBeLessThan(0.05);
  });

  it('bicycle: the site’s flow step for step, closed and cut, and the same falls', () => {
    const m = model('ashby-bicycle');
    expect(m.p0[m.indexOfParam('fall')]).toBe(BICYCLE_FALL);
    expect(Array.from(startOf(m))).toEqual([0, 0.5, 0]);
    expect(against(m, bicycleFlow())).toBeLessThan(1e-12);
    const cuts: Record<string, number>[] = [{ senses: 0 }, { muscles: 0 }, { gain: 0.5 }, { gain: 4.5 }, { lag: 0.35 }, { rateGain: 0.2 }, { speed: 2, height: 1.2, wheelbase: 1.1 }];
    for (const cut of cuts) {
      const p = withP(m, cut), site = { ...BICYCLE, ...cut };
      expect(against(m, bicycleFlow(site), { p }), JSON.stringify(cut)).toBeLessThan(1e-12);
      // The run ends where the site's rider has fallen (the site tests the lean before a step, the sandbox after it)
      const run = runModel(m, { p, duration: 20 }), fell = bicycleFallTime(site, [0, 0.5, 0], 20, m.settings.step);
      expect(run.end, JSON.stringify(cut)).toBe('stop');
      expect(run.tFinal).toBeCloseTo(fell!, 9);
      expect(Math.abs(last(run.states[0]))).toBeGreaterThan(BICYCLE_FALL);
    }
    expect(against(m, bicycleFlow({ ...BICYCLE, gain: 2.02 }))).toBeGreaterThan(1e-4);
  });

  it('bicycle: upright is stable between a pitchfork at g wheelbase / speed^2 and a Hopf point at rateGain / lag', () => {
    const m = model('ashby-bicycle'), box: [number, number][] = [[-1.4, 1.4], [-1, 1], [-3, 3]];
    // As set: back to upright after the push; upright stable, and two leaning states far past the limit
    expect(Math.hypot(...runModel(m).final)).toBeLessThan(1e-6);
    const eq = findEquilibria(m, m.p0, { box });
    expect(eq.map((e) => [Math.round(e.x[0] * 100) / 100 + 0, e.stability])).toEqual([[-1.35, 'saddle'], [0, 'stable'], [1.35, 'saddle']]);
    // Cut either action: down within 0.7 s
    for (const cut of ['senses', 'muscles']) { const run = runModel(m, { p: withP(m, { [cut]: 0 }) }); expect(run.end).toBe('stop'); expect(run.tFinal).toBeLessThan(0.7); expect(run.tFinal).toBeGreaterThan(0.6); }
    // Across the gain, on the upright branch (other branches lean far beyond a fall)
    const branches = equilibriumBranches(m, m.p0, m.indexOfParam('gain'), 0, 6, { box });
    const upright = bifurcationList(branches, 6).filter((b) => Math.abs(b.x[0]) < BICYCLE_FALL);
    expect(upright.map((b) => b.kind)).toEqual(['pitchfork', 'hopf']);
    const a = BICYCLE.g / BICYCLE.height, b = BICYCLE.speed ** 2 / (BICYCLE.wheelbase * BICYCLE.height);
    expect(upright[0].lambda).toBeCloseTo(a / b, 6);
    expect(upright[0].lambda).toBeCloseTo(0.613, 3);
    expect(upright[1].lambda).toBeCloseTo(BICYCLE.rateGain / BICYCLE.lag, 9);
    expect(upright[1].lambda).toBeCloseTo(4, 9);
    expect(upright[1].period).toBeCloseTo((2 * Math.PI) / Math.sqrt((b * BICYCLE.rateGain) / BICYCLE.lag - a), 8);
    expect(upright[1].period).toBeCloseTo(0.85, 2);
    let seen = 0;
    for (const br of branches) for (const q of br.points) {
      if (Math.hypot(...q.x) > 1e-6 || Math.abs(q.lambda - a / b) < 0.02 || Math.abs(q.lambda - 4) < 0.02) continue;
      expect(q.stability === 'stable', `gain ${q.lambda}`).toBe(q.lambda > a / b && q.lambda < 4);
      seen++;
    }
    expect(seen).toBeGreaterThan(40);
    // Past the Hopf point: each swing wider than the last, until the fall 9 s after the push
    const weave = runModel(m, { p: withP(m, { gain: 4.5 }) }), lean = weave.states[0], peaks: number[] = [];
    for (let k = 1; k + 1 < lean.length; k++) if (lean[k] > lean[k - 1] && lean[k] >= lean[k + 1]) peaks.push(lean[k]);
    expect(weave.end).toBe('stop');
    expect(weave.tFinal).toBeCloseTo(9, 1);
    expect(peaks.length).toBeGreaterThan(8);
    for (let k = 1; k < peaks.length; k++) expect(peaks[k]).toBeGreaterThan(1.15 * peaks[k - 1]);
    // Across the hands' lag: one Hopf point, at rateGain / gain
    const lag = bif(m, m.p0, 'lag', 0.02, 0.6, box);
    expect(lag.map((q) => q.kind)).toEqual(['hopf']);
    expect(lag[0].lambda).toBeCloseTo(BICYCLE.rateGain / BICYCLE.gain, 9);
    expect(lag[0].lambda).toBeCloseTo(0.3, 9);
    expect(runModel(m, { p: withP(m, { lag: 0.35 }), duration: 20 }).end).toBe('stop');
    expect(runModel(m, { p: withP(m, { lag: 0.25 }), duration: 20 }).end).toBe('end');
  });

  it('bicycle in the wind: the site’s gusts (its time is a fourth state there), and what cutting the loop does', () => {
    const m = model('ashby-bicycle-wind'), wind = { site0: [0, 0, 0, 0], pick: [0, 1, 2] };
    expect(m.autonomous).toBe(false);
    // The site adds up its time step by step and the sandbox multiplies, so the two differ by rounding only
    expect(against(m, gustyBicycleFlow(), wind)).toBeLessThan(1e-9);
    expect(against(m, gustyBicycleFlow(BICYCLE, 0.3), { ...wind, p: withP(m, { gust: 0.3 }) })).toBeLessThan(1e-9);
    expect(against(m, gustyBicycleFlow(BICYCLE, 0.16), wind)).toBeGreaterThan(1e-5);
    const run = runModel(m), deg = 180 / Math.PI;
    let most = 0;
    for (const v of run.states[0]) most = Math.max(most, Math.abs(v) * deg);
    expect(most).toBeLessThan(0.4);
    expect(most).toBeGreaterThan(0.3);
    const falls = (set: Record<string, number>, site: typeof BICYCLE) => {
      const p = withP(m, set), r = runModel(m, { p });
      expect(against(m, gustyBicycleFlow(site), { ...wind, p })).toBeLessThan(1e-9);
      expect(r.end).toBe('stop');
      return r.tFinal;
    };
    const noSenses = falls({ senses: 0 }, { ...BICYCLE, senses: 0 }), noMuscles = falls({ muscles: 0 }, { ...BICYCLE, muscles: 0 });
    const crossed = falls({ gain: -2, rateGain: -0.6 }, { ...BICYCLE, gain: -2, rateGain: -0.6 });
    expect(noSenses).toBeCloseTo(1.6, 1);
    expect(noMuscles).toBe(noSenses);
    expect(crossed).toBeCloseTo(0.9, 1);
    expect(crossed).toBeLessThan(noSenses);
  });
});

describe('sandbox library: Ashby part 2', () => {
  it('ball: from 0.9 to the trough at 0, from 1.1 to the trough at 2; troughs stable, ridges unstable', () => {
    const m = model('ashby-ball');
    for (const x0 of [0.9, 1.1, -0.9, 2.95]) expect(against(m, surfaceFlow, { x0: [x0] })).toBeLessThan(1e-12);
    expect(runModel(m).final[0]).toBeCloseTo(0, 9);
    expect(runModel(m, { x0: [1.1] }).final[0]).toBeCloseTo(2, 9);
    expect(runModel(m, { x0: [1] }).final[0]).toBe(1);
    expect(runModel(m, { x0: [1.001] }).final[0]).toBeCloseTo(2, 9);
    const run = runModel(m, { x0: [1.1] }), height = auxOf(m, run, 'height');
    for (let k = 0; k < run.t.length; k += 100) expect(height[k]).toBe(surfaceHeight(run.states[0][k]));
    const eq = findEquilibria(m, m.p0, { box: [[-1.4, 3.4]] }).filter((e) => e.x[0] > -1.4 && e.x[0] < 3.4);
    expect(eq.map((e) => [Math.round(e.x[0] * 1e9) / 1e9 + 0, e.stability])).toEqual([[-1, 'unstable'], [0, 'stable'], [1, 'unstable'], [2, 'stable'], [3, 'unstable']]);
    for (const e of eq) expect(e.eigenvalues[0].re).toBeCloseTo(e.stability === 'stable' ? -Math.PI : Math.PI, 9);
  });

  it('governor: the site’s ring step for step, and stable exactly while the loop number is between -8 and 1', () => {
    const m = model('ashby-governor');
    expect(against(m, governorFlow())).toBeLessThan(1e-12);
    expect(against(m, governorFlow({ strength: 3.03, links: [1, 1, 1] }))).toBeGreaterThan(1e-4);
    for (const strength of [0.5, 3, 5, 7.9, 8.1, 12]) for (const a of [1, -1]) for (const b of [1, -1]) for (const c of [1, -1]) {
      const site = { strength, links: [a, b, c] as [number, number, number] }, p = withP(m, { strength, a, b, c });
      const eq = findEquilibria(m, p);
      expect(eq.length).toBe(1);
      expect(Math.hypot(...eq[0].x)).toBeLessThan(1e-12);
      expect(eq[0].stability === 'stable', `${strength} ${a} ${b} ${c}`).toBe(governorStable(site));
      expect(eq[0].aux[m.aux.indexOf('loop')]).toBe(-strength * a * b * c);
      if (strength === 5) expect(against(m, governorFlow(site), { p, duration: 10 })).toBeLessThan(1e-12);
    }
    // As set
    const run = runModel(m), speed = run.states[0];
    const peak = (i: number, sign: number) => { let best = 0, at = 0; for (let k = 0; k < 400; k++) if (sign * run.states[i][k] > best) { best = sign * run.states[i][k]; at = k; } return at; };
    expect(peak(1, 1)).toBeGreaterThan(0);
    expect(peak(2, -1)).toBeGreaterThan(peak(1, 1));
    expect(Math.min(...speed)).toBeLessThan(-0.3);
    expect(Math.hypot(...run.final)).toBeLessThan(1e-4);
    const ev = sorted(findEquilibria(m)[0].eigenvalues);
    expect(ev[0].re).toBeCloseTo(-2.44, 2);
    expect(ev[2].re).toBeCloseTo(-0.28, 2); expect(ev[2].im).toBeCloseTo(1.25, 2);
    expect(ev[0].re).toBeCloseTo(-1 - Math.cbrt(GOVERNOR.strength), 10);
  });

  it('governor: too strong a correction ends in a Hopf point at 8; a link reversed, in a real eigenvalue at 1', () => {
    const m = model('ashby-governor');
    const designed = bif(m, m.p0, 'strength', 0.5, 12);
    expect(designed.map((b) => b.kind)).toEqual(['hopf']);
    expect(designed[0].lambda).toBeCloseTo(8, 9);
    expect(designed[0].period).toBeCloseTo((2 * Math.PI) / Math.sqrt(3), 9);
    expect(designed[0].period).toBeCloseTo(3.63, 2);
    // Hunting with growing swings past it
    const hunt = runModel(m, { p: withP(m, { strength: 10 }), duration: 100 });
    expect(Math.abs(hunt.final[1])).toBeGreaterThan(100);
    expect(periods(hunt.t, hunt.states[0]).length).toBeGreaterThan(20);
    for (const link of ['a', 'b', 'c']) {
      const p = withP(m, { [link]: -1 }), reversed = bif(m, p, 'strength', 0.5, 12);
      // A real eigenvalue through zero on a branch that carries straight on: the sandbox's plain 'branch' point
      expect(reversed.map((b) => b.kind), link).toEqual(['branch']);
      expect(reversed[0].lambda).toBeCloseTo(1, 9);
    }
    const p = withP(m, { b: -1 }), away = runModel(m, { p }), eq = findEquilibria(m, p)[0];
    expect(eq.stability).toBe('saddle');
    expect(eq.eigenvalues.filter((e) => e.re > 0).map((e) => [e.im, Math.round(e.re * 1e4) / 1e4])).toEqual([[0, 0.4422]]);
    expect(Math.min(...away.states[0])).toBeGreaterThan(0.5);
    expect(away.final[0]).toBeGreaterThan(1e6);
  });

  it('thermostat: the site’s relay step for step, the same swing, and its period', () => {
    const m = model('ashby-thermostat');
    expect(Array.from(startOf(m))).toEqual([37, 17, 37]);
    expect(against(m, thermostatFlow())).toBeLessThan(1e-12);
    expect(against(m, thermostatFlow({ ...THERMOSTAT, setting: 45 }), { p: withP(m, { setting: 45 }) })).toBeLessThan(1e-12);
    expect(against(m, thermostatFlow({ ...THERMOSTAT, reversed: true }), { p: withP(m, { reversed: 1 }), x0: [37.1, 17, 37.1] })).toBeLessThan(1e-12);
    expect(against(m, thermostatFlow({ ...THERMOSTAT, capsuleLag: 0.16 }))).toBeGreaterThan(1e-3);
    // The site's measure of the swing (thermostatRange: minutes 60 to 120) on the sandbox's run
    const long = runModel(m, { duration: 120, maxSamples: 1e9 }), T = long.states[0], K = long.states[2], h = m.settings.step;
    let lo = Infinity, hi = -Infinity;
    for (let k = Math.round(60 / h) + 1; k < T.length; k++) { lo = Math.min(lo, T[k]); hi = Math.max(hi, T[k]); }
    const [siteLo, siteHi] = thermostatRange(THERMOSTAT, 37, 17, 60, 120, h);
    expect(lo).toBeCloseTo(siteLo, 9); expect(hi).toBeCloseTo(siteHi, 9);
    expect(lo).toBeCloseTo(36.54, 2); expect(hi).toBeCloseTo(37.6, 2);
    // The period, from the capsule's upward passages through the setting: the same on the site's flow, stepped by
    // the site's own Runge-Kutta, and close to what a step ten times finer gives
    const s = Float64Array.from([37, 17, 37]), work = rk4Work(3), flow = thermostatFlow(), ts = new Float64Array(T.length), Ks = new Float64Array(T.length);
    for (let k = 0; k < T.length; k++) { ts[k] = k * h; Ks[k] = s[2]; rk4Step(flow, s, h, work); }
    const ours = periods(long.t, K, THERMOSTAT.setting), theirs = periods(ts, Ks, THERMOSTAT.setting);
    expect(ours.length).toBeGreaterThan(60);
    expect(ours).toEqual(theirs);
    const settled = ours.slice(10);
    expect(mean(settled)).toBeCloseTo(1.69, 2);
    // The switch falls on a step, so single periods differ by up to a step or two
    for (const q of settled) expect(Math.abs(q - mean(settled))).toBeLessThan(3 * h);
    const fine = runModel(m, { duration: 60, step: h / 10, maxSamples: 1e9 });
    expect(Math.abs(mean(periods(fine.t, fine.states[2], THERMOSTAT.setting).slice(10)) - mean(settled))).toBeLessThan(h);
    // As run for an hour, the heater goes on and off once a period (counted once the first ten minutes have passed)
    const run = runModel(m), on = auxOf(m, run, 'on');
    let switchedOn = 0, lo1 = Infinity, hi1 = -Infinity;
    for (let k = 1; k < on.length; k++) { if (k > Math.round(10 / h) && on[k] === 1 && on[k - 1] === 0) switchedOn++; expect(on[k] === 0 || on[k] === 1).toBe(true); }
    for (let k = Math.round(10 / h); k < run.t.length; k++) { lo1 = Math.min(lo1, run.states[0][k]); hi1 = Math.max(hi1, run.states[0][k]); }
    expect(Math.abs(switchedOn - 50 / 1.69)).toBeLessThan(1);
    expect(lo1).toBeCloseTo(36.54, 2); expect(hi1).toBeCloseTo(37.6, 2);
  });

  it('thermostat: the swing follows the setting; no equilibrium, until a reversed component makes two', () => {
    const m = model('ashby-thermostat'), box: [number, number][] = [[0, 80], [0, 60], [0, 80]], h = m.settings.step;
    const moved = runModel(m, { p: withP(m, { setting: 45 }) });
    let lo = Infinity, hi = -Infinity;
    for (let k = Math.round(30 / h); k < moved.t.length; k++) { lo = Math.min(lo, moved.states[0][k]); hi = Math.max(hi, moved.states[0][k]); }
    expect(lo).toBeCloseTo(44.36, 2); expect(hi).toBeCloseTo(45.41, 2);
    expect(moved.states[0][0]).toBe(37);
    expect(findEquilibria(m, m.p0, { box })).toEqual([]);
    expect(findEquilibria(m)).toEqual([]);
    const p = withP(m, { reversed: 1 }), eq = findEquilibria(m, p, { box });
    expect(eq.map((e) => [...Array.from(e.x, (v) => Math.round(v * 1e6) / 1e6 + 0), e.stability])).toEqual([[20, 0, 20, 'stable'], [60, 40, 60, 'stable']]);
    expect(THERMOSTAT.room + THERMOSTAT.power).toBe(60);
    expect(runModel(m, { p, x0: [36.9, NaN, 36.9] }).final[0]).toBeCloseTo(20, 2);
    expect(runModel(m, { p, x0: [37.1, NaN, 37.1] }).final[0]).toBeCloseTo(60, 2);
  });

  it('joined systems: the site’s flow step for step, and stable exactly while the product of the strengths is below 1', () => {
    const m = model('ashby-joined');
    const [yOnX, xOnY] = [m.p0[m.indexOfParam('yOnX')], m.p0[m.indexOfParam('xOnY')]];
    expect(yOnX * xOnY).toBeCloseTo(0.8, 12);
    expect(against(m, joinedFlow(yOnX, xOnY))).toBeLessThan(1e-12);
    expect(against(m, joinedFlow(xOnY, yOnX))).toBeGreaterThan(1e-3);
    for (const [a, b] of [[0, 0], [0.5, 0.5], [2, 0.4], [3, -3], [-2, 2], [0, 3], [2, 0.6], [1.5, 1.5], [-2, -2], [3, 0.5]]) {
      const p = withP(m, { yOnX: a, xOnY: b }), eq = findEquilibria(m, p);
      expect(eq.length).toBe(1);
      expect(eq[0].stability === 'stable', `${a} ${b}`).toBe(joinedStable(a, b));
      expect(against(m, joinedFlow(a, b), { p, duration: 5 })).toBeLessThan(1e-12);
    }
    const ev = sorted(findEquilibria(m)[0].eigenvalues);
    expect(ev.map((e) => Math.round(e.re * 100) / 100)).toEqual([-1.89, -0.11]);
    const list = bif(m, m.p0, 'xOnY', -3, 3);
    expect(list.map((b) => b.kind)).toEqual(['branch']);
    expect(list[0].lambda).toBeCloseTo(1 / yOnX, 9);
    expect(list[0].lambda).toBeCloseTo(0.5, 9);
    const away = runModel(m, { p: withP(m, { xOnY: 0.6 }) });
    expect(away.final[0]).toBeGreaterThan(5); expect(away.final[1]).toBeGreaterThan(3);
    expect(runModel(m, { p: withP(m, { xOnY: 0.6 }), duration: 200 }).final[0]).toBeGreaterThan(1e6);
    const spiral = findEquilibria(m, withP(m, { yOnX: 3, xOnY: -3 }))[0];
    expect([spiral.stability, spiral.type]).toEqual(['stable', 'spiral']);
    expect(sorted(spiral.eigenvalues).map((e) => [Math.round(e.re * 1e9) / 1e9, Math.round(e.im * 1e9) / 1e9])).toEqual([[-1, -3], [-1, 3]]);
  });

  it('body temperature: the site’s flow step for step; 37 in air at 28, and where it settles in other air', () => {
    const m = model('ashby-body-temperature');
    for (const air of [28, 5, 45, -5, 52]) for (const regulated of [true, false]) {
      const site = { ...BODY, air, regulated }, p = withP(m, { air, regulated: regulated ? 1 : 0 });
      expect(against(m, bodyFlow(site), { p, x0: [39] }), `${air} ${regulated}`).toBeLessThan(1e-12);
      const eq = findEquilibria(m, p, { box: [[-20, 80]] });
      expect(eq.length).toBe(1);
      expect(eq[0].x[0]).toBeCloseTo(bodySettles(site), 9);
      expect(eq[0].aux[m.aux.indexOf('effort')]).toBeCloseTo(bodyEffort(eq[0].x[0], site), 9);
      expect(eq[0].eigenvalues[0].re).toBeCloseTo(regulated && air > 1.75 && air < 49 ? -21 : -1, 9);
    }
    expect(against(m, bodyFlow({ ...BODY, gain: 21 }), { x0: [39] })).toBeGreaterThan(1e-4);
    expect(runModel(m).final[0]).toBe(37);
    expect(runModel(m, { x0: [39] }).final[0]).toBeCloseTo(37, 9);
    expect(findEquilibria(m, m.p0, { box: [[-20, 80]] })[0].x[0]).toBeCloseTo(37, 10);
    const cold = runModel(m, { p: withP(m, { air: 5 }) }), hot = runModel(m, { p: withP(m, { air: 45 }) });
    expect(cold.final[0]).toBeCloseTo(35.9, 2);
    expect(last(auxOf(m, cold, 'effort'))).toBeCloseTo(21.9, 2);
    expect(hot.final[0]).toBeCloseTo(37.81, 2);
  });

  it('body temperature across the air: one stable branch, nearly level between its two corners', () => {
    const m = model('ashby-body-temperature'), k = m.indexOfParam('air');
    const branches = equilibriumBranches(m, m.p0, k, -10, 55, { box: [[-20, 80]] });
    expect(branches.length).toBe(1);
    expect(bifurcationList(branches, 65)).toEqual([]);
    const pts = branches[0].points;
    expect(pts[0].lambda).toBe(-10); expect(last(pts).lambda).toBe(55);
    expect(pts.every((q) => q.stability === 'stable')).toBe(true);
    // The corners: where shivering and sweating reach their limits
    const coldCorner = BODY.normal - BODY.maxShiver / BODY.gain, hotCorner = BODY.normal + BODY.maxSweat / BODY.gain;
    expect([coldCorner, hotCorner]).toEqual([35.75, 38]);
    expect([coldCorner - BODY.basal - BODY.maxShiver, hotCorner - BODY.basal + BODY.maxSweat]).toEqual([1.75, 49]);
    for (const q of pts) {
      const T = q.x[0];
      if (q.lambda < 1.75) expect(T).toBeCloseTo(q.lambda + BODY.basal + BODY.maxShiver, 8);
      else if (q.lambda > 49) expect(T).toBeCloseTo(q.lambda + BODY.basal - BODY.maxSweat, 8);
      else { expect(T).toBeGreaterThanOrEqual(35.75 - 1e-9); expect(T).toBeLessThanOrEqual(38 + 1e-9); }
    }
    for (const q of pts.filter((_, i) => i % 6 === 0)) expect(q.x[0]).toBeCloseTo(bodySettles({ ...BODY, air: q.lambda }), 8);
    expect(pts.filter((q) => q.lambda > 1.75 && q.lambda < 49).length).toBeGreaterThan(20);
    // With the mechanisms out of action
    const loose = equilibriumBranches(m, withP(m, { regulated: 0 }), k, -10, 55, { box: [[-20, 80]] });
    expect(loose.length).toBe(1);
    for (const q of loose[0].points) expect(q.x[0]).toBeCloseTo(q.lambda + 9, 9);
  });

  it('cat and fire: the site’s hearth step for step, for the cat and for both kittens', () => {
    const m = model('ashby-cat-and-fire');
    expect(Array.from(startOf(m))).toEqual([2, FIRE.fire]);
    // The site's state is [x, h, g, c, F]: with no coal fallen, h, g and c stay at 0
    const hearth = (x: number, F: number) => ({ site0: [x, 0, 0, 0, F], pick: [0, 4], x0: [x, F] });
    const ways: [FireAnimal, number][] = [['cat', 1], ['kitten-reversed', -1], ['kitten-still', 0]];
    for (const [animal, way] of ways) for (const fire of [10, 30, 80]) for (const x of [0.6, 1.25, 1.35, 2, 4.5]) {
      const p = withP(m, { way, fire });
      expect(against(m, hearthFlow({ ...FIRE, animal, fire }), { p, ...hearth(x, 30) }), `${animal} ${fire} ${x}`).toBeLessThan(1e-12);
    }
    expect(against(m, hearthFlow({ ...FIRE, comfort: 33.3 }), hearth(2, 30))).toBeGreaterThan(1e-4);
    expect(against(m, hearthFlow(FIRE, 7), { p: withP(m, { fire: 80 }), ...hearth(2, 30) })).toBeGreaterThan(1e-4);
  });

  it('cat and fire: the cat rests where its skin is at the temperature it seeks; the kitten ends at a wall', () => {
    const m = model('ashby-cat-and-fire'), room: [number, number][] = [[FIRE_ROOM[0], FIRE_ROOM[1]], [0, 100]];
    const inRoom = (p: ArrayLike<number>) => findEquilibria(m, p, { box: room }).filter((e) => e.x[0] > FIRE_ROOM[0] && e.x[0] < FIRE_ROOM[1]);
    for (const fire of [10, 30, 80]) {
      const eq = inRoom(withP(m, { fire })), rest = catRestingDistance({ ...FIRE, fire });
      expect(eq.length).toBe(1);
      expect(eq[0].x[0]).toBeCloseTo(rest, 10);
      expect(eq[0].x[0]).toBeCloseTo(Math.sqrt(fire / (FIRE.comfort - FIRE.room)), 10);
      expect(eq[0].x[1]).toBeCloseTo(fire, 10);
      expect(eq[0].stability).toBe('stable');
      expect(eq[0].aux[m.aux.indexOf('skin')]).toBeCloseTo(FIRE.comfort, 10);
    }
    const run = runModel(m);
    expect(run.final[0]).toBeCloseTo(1.291, 3);
    expect(last(auxOf(m, run, 'skin'))).toBeCloseTo(33, 6);
    const big = runModel(m, { p: withP(m, { fire: 80 }) });
    expect(big.final[0]).toBeCloseTo(2.108, 3);
    expect(last(auxOf(m, big, 'skin'))).toBeCloseTo(33, 3);
    expect(big.states[1][Math.round(3 / m.settings.step)]).toBeLessThan(55);
    // Across the fire's size: the branch in the room is the square root, with the skin at 33 all along it
    const branches = equilibriumBranches(m, m.p0, m.indexOfParam('fire'), 10, 80, { box: room }).filter((b) => b.points.every((q) => q.x[0] > 0));
    expect(branches.length).toBe(1);
    const pts = branches[0].points;
    expect(pts[0].lambda).toBe(10); expect(last(pts).lambda).toBe(80);
    expect(pts[0].x[0]).toBeCloseTo(0.745, 3); expect(last(pts).x[0]).toBeCloseTo(2.108, 3);
    for (const q of pts) { expect(q.x[0]).toBeCloseTo(Math.sqrt(q.lambda / 18), 9); expect(FIRE.room + q.x[1] / q.x[0] ** 2).toBeCloseTo(33, 9); expect(q.stability).toBe('stable'); }
    // The kitten that moves the wrong way
    const p = withP(m, { way: -1 }), kitten = inRoom(p);
    expect(kitten.map((e) => e.stability)).toEqual(['saddle']);
    expect(kitten[0].x[0]).toBeCloseTo(catRestingDistance(FIRE), 10);
    const far = runModel(m, { p });
    expect(far.final[0]).toBeCloseTo(FIRE_ROOM[1], 1);
    expect(last(auxOf(m, far, 'skin'))).toBeCloseTo(16.2, 1);
    expect(far.states[0][far.t.length - 1]).toBe(far.states[0][far.t.length - 1000]);
    expect(runModel(m, { p, x0: [1, NaN] }).final[0]).toBeCloseTo(FIRE_ROOM[0], 1);
    // And the one that takes no notice
    expect(runModel(m, { p: withP(m, { way: 0 }) }).final[0]).toBe(2);
  });
});

describe('sandbox library: Ashby part 3', () => {
  it('part and whole: the site’s flow step for step; three equilibria, the middle one a saddle', () => {
    const m = model('ashby-part-and-whole');
    expect(Array.from(m.p0)).toEqual([2, 2]);
    for (const x0 of [[-0.4, 2.3], [2.5, -1], [0.2, 0.1], [-2, 2.4], [0.5, -2]]) expect(against(m, vetoFlow, { x0 })).toBeLessThan(1e-12);
    expect(against(m, vetoFlow, { p: withP(m, { steep: 2.02 }) })).toBeGreaterThan(1e-4);
    const eq = findEquilibria(m, m.p0, { box: [[-3, 3], [-3, 3]] }), site = vetoEquilibria();
    expect(eq.length).toBe(3);
    eq.forEach((e, i) => { expect(e.x[0]).toBeCloseTo(site[i][0], 9); expect(e.x[1]).toBeCloseTo(site[i][1], 9); });
    expect(eq.map((e) => [e.stability, e.type])).toEqual([['stable', 'node'], ['saddle', 'node'], ['stable', 'node']]);
    expect(eq[2].x[0]).toBeCloseTo(1.9987, 4);
    expect(sorted(eq[1].eigenvalues).map((e) => Math.round(e.re * 1e9) / 1e9)).toEqual([-3, 1]);
    // The start as set ends at the upper state though x begins negative
    expect(startOf(m)[0]).toBeLessThan(0);
    expect(runModel(m).final[0]).toBeCloseTo(site[2][0], 9);
  });

  it('part and whole: two basins of equal size; one equilibrium until top x steep passes 1', () => {
    const m = model('ashby-part-and-whole'), res = 16;
    const b = basins(m, m.p0, { i: 0, j: 1, at: [0, 0], xr: [-3, 3], yr: [-3, 3], res });
    expect(b.escaped).toBe(0);
    expect(b.attractors.map((a) => [a.kind, a.count])).toEqual([['point', res * res / 2], ['point', res * res / 2]]);
    expect(b.attractors.map((a) => Math.round(a.lo[0] * 1e4) / 1e4).sort((x, y) => x - y)).toEqual([-1.9987, 1.9987]);
    // The boundary is not the line x = 0: some starts with x > 0 end at the lower state
    let crossed = 0;
    for (let r = 0; r < res; r++) for (let c = res / 2; c < res; c++) if (b.attractors[b.cls[r * res + c]].lo[0] < 0) crossed++;
    expect(crossed).toBeGreaterThan(10);
    const list = bif(m, m.p0, 'steep', 0, 4, [[-3, 3], [-3, 3]]);
    expect(list.map((q) => q.kind)).toEqual(['pitchfork']);
    expect(list[0].lambda).toBeCloseTo(0.5, 6);
    const below = findEquilibria(m, withP(m, { steep: 0.4 }), { box: [[-3, 3], [-3, 3]] });
    expect(below.map((e) => e.stability)).toEqual(['stable']);
    expect(findEquilibria(m, withP(m, { steep: 0.6 }), { box: [[-3, 3], [-3, 3]] }).length).toBe(3);
  });

  /** The site's Homeostat with nothing on its uniselectors and no vibration: the needles' states at each step. */
  function needles(A: number[][], x0: ArrayLike<number>, h: number, steps: number): Float64Array[] {
    const n = A.length, machine = new Homeostat({ n, hand: A, uni: A.map((r) => r.map(() => false)), testEvery: 3, rate: RATE, noise: 0, seed: 1 });
    machine.x.set(x0);
    const out = Array.from({ length: n }, () => new Float64Array(steps + 1));
    for (let k = 0; k <= steps; k++) { for (let i = 0; i < n; i++) out[i][k] = machine.x[i]; machine.step(h); }
    expect(machine.marks.length).toBe(0);
    return out;
  }
  /** The largest difference between a sandbox run at step h and the site's machine at the same step. The site
   *  advances the needles by a midpoint rule, which the sandbox does not have: the two agree to second order in h. */
  function offBy(m: Model, p: ArrayLike<number>, A: number[][], h: number, duration: number): number {
    const run = runModel(m, { p, step: h, duration, maxSamples: 1e9 }), site = needles(A, startOf(m, p), h, run.t.length - 1);
    let worst = 0;
    for (let i = 0; i < A.length; i++) for (let k = 0; k < run.t.length; k++) worst = Math.max(worst, Math.abs(run.states[i][k] - site[i][k]));
    return worst;
  }
  const matrixOf = (m: Model, p: ArrayLike<number>, n: number, name = 'a') => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => p[m.indexOfParam(`${name}[${i + 1}, ${j + 1}]`)]));

  it('Homeostat, two units: the site’s machine with its uniselector held, to second order in the step', () => {
    const m = model('ashby-homeostat-field'), A = matrixOf(m, m.p0, 2);
    // The setting is the page's: unit 2 acts on unit 1 through position 1 of unit 1's uniselector
    const cfg = twoUnitLoop(HOMEOSTAT_LOOP_SEED), page = new Homeostat(cfg);
    expect(A).toEqual(page.matrix());
    expect(A[0][1]).toBe(uniselectorValues(HOMEOSTAT_LOOP_SEED, 0, 2)[0][1]);
    expect([m.p0[m.indexOfParam('rate')], m.p0[m.indexOfParam('travel')], A[0][0]]).toEqual([cfg.rate, TRAVEL, SELF]);
    // Midpoint against Runge-Kutta: 3e-5 at the entry's step, a hundred times less at a tenth of it
    const coarse = offBy(m, m.p0, A, 0.01, 20), fine = offBy(m, m.p0, A, 0.001, 20);
    expect(m.settings.step).toBe(0.01);
    expect(coarse).toBeLessThan(3e-5);
    expect(fine).toBeLessThan(3e-7);
    expect(coarse / fine).toBeGreaterThan(80); expect(coarse / fine).toBeLessThan(120);
    // An unstable setting, needles running to the ends of their troughs and held there, in both
    const p = withP(m, { 'a[2, 1]': -1 }), B = matrixOf(m, p, 2);
    expect(offBy(m, p, B, 0.001, 20)).toBeLessThan(1e-4);
    expect(offBy(m, withP(m, { 'a[2, 1]': -1, 'a[1, 2]': 0.3 }), B, 0.001, 20)).toBeGreaterThan(0.1);
  });

  it('Homeostat, two units: stable or not as Hurwitz’s test says; reversed by hand, restored three positions on', () => {
    const m = model('ashby-homeostat-field'), values = uniselectorValues(HOMEOSTAT_LOOP_SEED, 0, 2).map((r) => r[1]);
    const stable = (a12: number, a21: number) => { const eq = findEquilibria(m, withP(m, { 'a[1, 2]': a12, 'a[2, 1]': a21 })); expect(eq.length).toBe(1); return eq[0].stability === 'stable'; };
    for (const a12 of [-0.9, -0.6, -0.3, 0.1, 0.3, 0.9, ...values.slice(0, 6)]) for (const a21 of [-1, -0.5, 0.5, 1]) {
      expect(stable(a12, a21), `${a12} ${a21}`).toBe(hurwitzStable([[SELF, a12], [a21, SELF]]));
      expect(stable(a12, a21)).toBe(a12 * a21 < SELF * SELF);
    }
    // As set: needle 2 pushed up, needle 1 swings down, both return
    const run = runModel(m), eq = findEquilibria(m)[0];
    expect(Array.from(startOf(m))).toEqual([0, 0.5]);
    expect(Math.min(...run.states[0])).toBeLessThan(-0.15);
    expect(Math.max(...run.states[0])).toBeLessThan(0.05);
    expect(Math.hypot(...run.final)).toBeLessThan(1e-9);
    expect(run.events.length).toBe(0);
    expect([eq.stability, eq.type]).toEqual(['stable', 'spiral']);
    expect(eq.eigenvalues[0].re).toBeCloseTo(-0.8, 10);
    expect(Math.abs(eq.eigenvalues[0].im)).toBeCloseTo(1.55, 2);
    // The commutator reversed: a saddle, and the needles at the ends of their troughs
    const reversed = findEquilibria(m, withP(m, { 'a[2, 1]': -1 }))[0];
    expect(reversed.stability).toBe('saddle');
    expect(Array.from(runModel(m, { p: withP(m, { 'a[2, 1]': -1 }) }).final, Math.abs)).toEqual([TRAVEL, TRAVEL]);
    // The values the entry prints for the next three positions, as a reader would type them
    const printed = /hold (-?[\d.]+), (-?[\d.]+), (-?[\d.]+)/.exec(entry('ashby-homeostat-field').text)!.slice(1).map(Number);
    expect(printed).toEqual(values.slice(1, 4).map((v) => Math.round(v * 100) / 100));
    expect(printed).toEqual([-0.42, -0.78, 0.63]);
    expect(entry('ashby-homeostat-field').tryIt[2].text).toContain('−0.42, then −0.78, then 0.63');
    expect(printed.map((v) => stable(v, -1))).toEqual([false, false, true]);
    for (const v of printed.slice(0, 2)) expect(Array.from(runModel(m, { p: withP(m, { 'a[2, 1]': -1, 'a[1, 2]': v }) }).final, Math.abs)).toEqual([TRAVEL, TRAVEL]);
    const restored = runModel(m, { p: withP(m, { 'a[2, 1]': -1, 'a[1, 2]': printed[2] }) });
    expect(Math.max(...restored.states[0])).toBeGreaterThan(0.15);
    expect(Math.min(...restored.states[0])).toBeGreaterThan(-0.05);
    expect(Math.hypot(...restored.final)).toBeLessThan(1e-9);
    // It is where the site's machine itself goes: three steps of unit 1's uniselector after the reversal
    const machine = new Homeostat(twoUnitLoop(HOMEOSTAT_LOOP_SEED));
    machine.advance(10); machine.hand[1][0] *= -1; machine.advance(60);
    expect(machine.pos[0]).toBe(3);
    expect(machine.a(0, 1)).toBe(values[3]);
    expect(machine.stable()).toBe(true);
    // Across the uniselector's value with the commutator as set
    const list = bif(m, m.p0, 'a[1, 2]', -1, 1);
    expect(list.map((b) => b.kind)).toEqual(['branch']);
    expect(list[0].lambda).toBeCloseTo(0.16, 9);
    // And set by hand as on the page's first figure
    for (const [a12, a21] of [[-0.8, 0.8], [0.8, 0.8]]) expect(offBy(m, withP(m, { 'a[1, 2]': a12, 'a[2, 1]': a21 }), new Homeostat(twoUnitsByHand(a12, a21)).matrix(), 0.001, 10)).toBeLessThan(1e-5);
  });

  it('Homeostat, four units: the two settings are the page’s machine as switched on and as it came to rest', () => {
    const m = model('ashby-homeostat-four'), two = (A: number[][]) => A.map((r) => r.map((v) => Math.round(v * 100) / 100));
    const first = matrixOf(m, m.p0, 4, 'first'), found = matrixOf(m, m.p0, 4, 'last');
    expect(first).toEqual(homeostatSetting(HOMEOSTAT_FOUR.first)); expect(found).toEqual(homeostatSetting(HOMEOSTAT_FOUR.last));
    const machine = new Homeostat(fourUnits(HOMEOSTAT_FOUR.seed));
    expect(machine.pos).toEqual(HOMEOSTAT_FOUR.first);
    expect(two(machine.matrix())).toEqual(first);
    expect(machine.stable()).toBe(false);
    machine.advance(100);
    expect(machine.pos).toEqual(HOMEOSTAT_FOUR.last);
    expect(two(machine.matrix())).toEqual(found);
    expect(machine.stable() && machine.inside()).toBe(true);
    // Its search took two tests of the relays
    expect(new Set(machine.marks.map((k) => Math.round(k.t)))).toEqual(new Set([6, 9]));
    // Rounding the values to two decimals does not change which is stable
    expect([hurwitzStable(first), hurwitzStable(found)]).toEqual([false, true]);
    // The switch picks the setting
    const at = (p: ArrayLike<number>) => { const a = findEquilibria(m, p)[0].aux; return Array.from({ length: 4 }, (_, i) => Array.from({ length: 4 }, (_, j) => a[m.aux.indexOf(`a[${i + 1}, ${j + 1}]`)])); };
    expect(at(m.p0)).toEqual(found); expect(at(withP(m, { found: 0 }))).toEqual(first);
  });

  it('Homeostat, four units: the first field is unstable and the last stable, as Hurwitz’s test says; the site’s machine to second order', () => {
    const m = model('ashby-homeostat-four'), p0 = withP(m, { found: 0 });
    const first = matrixOf(m, m.p0, 4, 'first'), found = matrixOf(m, m.p0, 4, 'last');
    const coarse = offBy(m, m.p0, found, 0.01, 20), fine = offBy(m, m.p0, found, 0.001, 20);
    expect(coarse).toBeLessThan(1e-4);
    expect(coarse / fine).toBeGreaterThan(80); expect(coarse / fine).toBeLessThan(120);
    // The unstable setting, with the needles meeting the ends of their troughs: a small difference grows until they do
    expect(offBy(m, p0, first, 0.001, 20)).toBeLessThan(1e-3);
    expect(offBy(m, p0, found, 0.001, 20)).toBeGreaterThan(0.5);
    const eq1 = findEquilibria(m)[0], eq0 = findEquilibria(m, p0)[0];
    expect(eq1.stability === 'stable').toBe(hurwitzStable(found));
    expect(eq0.stability === 'stable').toBe(hurwitzStable(first));
    expect([eq1.stability, eq0.stability, eq0.unstable]).toEqual(['stable', 'saddle', 1]);
    expect(sorted(eq1.eigenvalues).map((e) => [Math.round(e.re * 100) / 100, Math.round(Math.abs(e.im) * 100) / 100])).toEqual([[-1.1, 0.52], [-1.1, 0.52], [-0.5, 2.33], [-0.5, 2.33]]);
    expect(Math.max(...eq0.eigenvalues.map((e) => e.re))).toBeCloseTo(1.92, 2);
    // As run
    const run = runModel(m);
    expect(Math.max(...run.states.map((s) => Math.max(...s.map(Math.abs))))).toBeGreaterThan(0.3);
    expect(Math.hypot(...run.final)).toBeLessThan(1e-6);
    const away = runModel(m, { p: p0 }), atEnd = (k: number) => away.states.filter((s) => Math.abs(s[k]) === TRAVEL).length;
    expect(atEnd(Math.round(5 / m.settings.step))).toBe(3);
    expect(atEnd(away.t.length - 1)).toBe(3);
    for (let i = 0; i < 4; i++) expect(away.states[i][away.t.length - 1]).toBeCloseTo(away.states[i][away.t.length - 500], 6);
  });
});
