// The sandbox library's models of this site's explorables: each is run against the site's own implementation, its
// known facts are found again with the sandbox's analysis, and every statement its entry makes is checked.

import { describe, expect, it } from 'vitest';
import { equilibrium as jointEquilibrium, joint, muscle } from '../src/sim/analysis/body';
import { drive, holdTauDot } from '../src/sim/analysis/braking';
import { euclidOrbit, euclidSteps, gcd, logisticOrbit, newtonMap, newtonRun, newtonStep, ROOTS, sharedSymbols, slowestStarts, symbols } from '../src/sim/analysis/computer';
import { antiPhaseStable, freeAmplitude, orbit, OSC_DEFAULTS, oscStep, predictedSwitch, relativePhase, relaxPhase, startState, wrap, type OscState } from '../src/sim/analysis/laws';
import type { Complex } from '../src/sim/analysis/linalg';
import { Colony, DECAY, settled, tumbleRate } from '../src/sim/analysis/metabolism';
import { equilibria as protoEquilibria, portrait as protoPortrait, PROTO_DEFAULTS, survivalMap, trajectory, viable } from '../src/sim/analysis/protocell';
import { findLimitCycle, findPeriodicOrbit, lyapunov, nontrivial } from '../src/sim/sandbox/cycles';
import { bifurcationList, equilibriumBranches, findEquilibria } from '../src/sim/sandbox/equilibria';
import { explorableEntries } from '../src/sim/sandbox/library/explorables';
import { compileModel, type Model } from '../src/sim/sandbox/model';
import { basins, saddleManifolds } from '../src/sim/sandbox/portrait';
import { runModel, startOf, type Run } from '../src/sim/sandbox/run';
import { explorableById } from '../src/ui/explore/catalog';

const entry = (id: string) => explorableEntries.find((e) => e.id === id)!;
const model = (id: string) => compileModel(entry(id).text);
const withP = (m: Model, set: Record<string, number>) => {
  const p = Float64Array.from(m.p0);
  for (const [k, v] of Object.entries(set)) { expect(m.indexOfParam(k), k).toBeGreaterThanOrEqual(0); p[m.indexOfParam(k)] = v; }
  return p;
};
const abs = (c: Complex) => Math.hypot(c.re, c.im);
const rel = (a: number, b: number) => Math.abs(a - b) / (1 + Math.abs(b));
const state = (m: Model, run: Run, name: string) => { expect(m.indexOfState(name), name).toBeGreaterThanOrEqual(0); return run.states[m.indexOfState(name)]; };
const aux = (m: Model, run: Run, name: string) => { expect(m.aux.indexOf(name), name).toBeGreaterThanOrEqual(0); return run.aux[m.aux.indexOf(name)]; };
const range = (v: ArrayLike<number>, from = 0, to = v.length) => { let lo = Infinity, hi = -Infinity; for (let i = from; i < to; i++) { if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i]; } return [lo, hi]; };
/** Every step kept, so that sample k is step k. */
const ALL = { maxSamples: 1e7 };

describe('sandbox library: explorables', () => {
  it('every entry compiles, runs to its end, comes from a page of the site, and opens with names the model has', () => {
    expect(new Set(explorableEntries.map((e) => e.id)).size).toBe(explorableEntries.length);
    expect(explorableEntries.length).toBe(11);
    for (const e of explorableEntries) {
      expect(e.group, e.id).toBe('explorables');
      expect(e.id, e.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      const m = compileModel(e.text);
      expect(m.title.length, e.id).toBeGreaterThan(3);
      const run = runModel(m);
      // The braking car's run ends when it does; every other default run goes its whole length
      expect(run.end, e.id).toBe(e.id === 'braking' ? 'stop' : 'end');
      expect(e.from?.kind, e.id).toBe('explorable');
      expect(explorableById.has(e.from!.id), `${e.id} from ${e.from!.id}`).toBe(true);
      const names = new Set([...m.states, ...m.aux]);
      for (const k of ['x', 'y', 'of'] as const) if (e.open?.[k]) expect(names.has(e.open[k]!), `${e.id} ${k}`).toBe(true);
      for (const s of e.open?.series ?? []) expect(names.has(s), `${e.id} series ${s}`).toBe(true);
      if (e.open?.param) expect(m.indexOfParam(e.open.param), e.id).toBeGreaterThanOrEqual(0);
      expect(e.tryIt.some((t) => t.view === e.open?.view), `${e.id} opens on a view it has something to say about`).toBe(true);
      expect(e.tryIt.length, e.id).toBeGreaterThanOrEqual(2);
      // Parameters start inside their sliders' ranges
      for (const q of m.params) expect(q.value >= q.min && q.value <= q.max, `${e.id} ${q.name}`).toBe(true);
    }
  });

  // ------------------------------------------------------------------ laws

  it('kepler-orbit: the site’s leapfrog path, what Newton’s law conserves, and Kepler’s ellipse and period', () => {
    const m = model('kepler-orbit');
    // The site integrates by leapfrog (second order), which the sandbox does not have. Its Runge-Kutta path at the
    // same step lies within 2e-4 of the site's over one orbit, and within 2e-6 of the site's at a tenth of the step:
    // the difference is the leapfrog's own error, falling a hundredfold as it should.
    for (const v0 of [0.6, 0.8, 1, 1.2]) {
      const site = orbit(v0), fine = orbit(v0, 0.0002), run = runModel(m, { p: withP(m, { v0 }), duration: site.period! + 0.1, ...ALL });
      const x = state(m, run, 'x'), y = state(m, run, 'y'), n = site.pts.length / 2;
      expect(fine.pts.length).toBe(site.pts.length);
      expect(run.t.length).toBeGreaterThan(10 * (n - 1));
      let w = 0, wFine = 0;
      // The site keeps a point every 0.02, ten of the sandbox's steps
      for (let k = 0; k < n; k++) {
        w = Math.max(w, Math.hypot(x[10 * k] - site.pts[2 * k], y[10 * k] - site.pts[2 * k + 1]));
        wFine = Math.max(wFine, Math.hypot(x[10 * k] - fine.pts[2 * k], y[10 * k] - fine.pts[2 * k + 1]));
      }
      expect(w, `v0 ${v0}`).toBeLessThan(2e-4);
      expect(wFine, `v0 ${v0}`).toBeLessThan(2e-6);
      expect(w / wFine).toBeGreaterThan(50);
      // Energy as the site computes it from the launch speed, and Kepler's third law for the period
      expect(aux(m, run, 'energy')[0]).toBeCloseTo(site.energy, 12);
      expect(aux(m, run, 'period')[0]).toBeCloseTo(site.period!, 10);
      // The planet is back at (1, 0), moving up, after one period: the first upward crossing of y = 0 past the start
      let T = NaN;
      for (let i = 5; i < y.length; i++) if (y[i - 1] < 0 && y[i] >= 0 && x[i] > 0) { T = run.t[i - 1] + (0.002 * -y[i - 1]) / (y[i] - y[i - 1]); break; }
      expect(Math.abs(T - site.period!) / site.period!).toBeLessThan(1e-6);
    }
    // The default run: five orbits with energy and angular momentum flat, on the ellipse r = p / (1 - e cos(theta))
    const run = runModel(m, ALL), e = aux(m, run, 'energy'), s = aux(m, run, 'swept'), r = aux(m, run, 'r'), x = state(m, run, 'x'), y = state(m, run, 'y');
    expect(e[0]).toBeCloseTo(0.8 * 0.8 / 2 - 1, 14);
    expect(s[0]).toBeCloseTo(0.8, 14);
    expect(range(e)[1] - range(e)[0]).toBeLessThan(1e-9);
    expect(range(s)[1] - range(s)[0]).toBeLessThan(1e-10);
    expect(aux(m, run, 'period')[0]).toBeCloseTo(3.96, 2);
    const pp = 0.64, ecc = 1 - 0.64;
    for (let i = 0; i < r.length; i += 7) expect(Math.abs(r[i] - pp / (1 - ecc * Math.cos(Math.atan2(y[i], x[i]))))).toBeLessThan(1e-7);
    // The sun is at a focus, not the center: nearest and farthest distances are a (1 - e) and a (1 + e)
    expect(range(r)[0]).toBeCloseTo(0.64 / 1.36, 6);
    expect(range(r)[1]).toBeCloseTo(1, 9);
    // v0 = 1: a circle
    const circle = aux(m, runModel(m, { p: withP(m, { v0: 1 }), ...ALL }), 'r');
    expect(range(circle)[1] - range(circle)[0]).toBeLessThan(1e-9);
    // v0 = 1.2: a larger orbit and a longer period, by the third law
    const big = runModel(m, { p: withP(m, { v0: 1.2 }), duration: 1 });
    expect(aux(m, big, 'a')[0]).toBeCloseTo(1.79, 2);
    expect(aux(m, big, 'period')[0]).toBeCloseTo(14.99, 2);
    expect(aux(m, big, 'period')[0]).toBeCloseTo(2 * Math.PI * Math.pow(aux(m, big, 'a')[0], 1.5), 12);
    // v0 = 1.5: unbound, as the site says; r only grows
    const esc = runModel(m, { p: withP(m, { v0: 1.5 }), ...ALL }), re = aux(m, esc, 'r');
    expect(orbit(1.5).bound).toBe(false);
    expect(orbit(1.4).bound).toBe(true);
    expect(aux(m, esc, 'energy')[0]).toBeCloseTo(0.125, 12);
    expect(aux(m, esc, 'period')[0]).toBe(0);
    expect(esc.end).toBe('end');
    for (let i = 1; i < re.length; i++) expect(re[i]).toBeGreaterThan(re[i - 1]);
    expect(re[re.length - 1]).toBeGreaterThan(8);
  });

  it('hkb-phase: the site’s relaxation step for step, alternation stable only while b/a > 1/4, and the pitchfork there', () => {
    const m = model('hkb-phase');
    // relaxPhase is Runge-Kutta at step 0.01, as here; it reports where phi is after time T, wrapped to (-pi, pi]
    for (const [phi0, a, b] of [[2.8, 1, 0.8], [2.8, 1, 0.2], [Math.PI - 0.3, 1, 0.5], [1, 1.5, 0.3], [4, 0.7, 0.9]]) {
      const run = runModel(m, { p: withP(m, { a, b }), x0: [phi0], ...ALL });
      for (const T of [0.05, 0.5, 1, 2, 5, 10, 20, 40]) {
        // The number of steps the site's loop takes for this T
        let n = 0;
        for (let t = 0; t < T - 1e-12; t += 0.01) n++;
        const want = relaxPhase(phi0, a, b, T), got = wrap(run.states[0][n]);
        // Compared round the circle, since pi and -pi are the same phase
        expect(Math.hypot(Math.cos(got) - Math.cos(want), Math.sin(got) - Math.sin(want)), `${phi0} ${a} ${b} ${T}`).toBeLessThan(1e-11);
      }
    }
    // The entry's runs
    expect(runModel(m).final[0]).toBeCloseTo(Math.PI, 9);
    expect(runModel(m, { p: withP(m, { b: 0.2 }) }).final[0]).toBeCloseTo(0, 9);
    // Stability of phi = 0 and phi = pi on both sides of b/a = 1/4, against the site's rule
    for (const ratio of [0.1, 0.2, 0.24, 0.26, 0.5, 1]) for (const a of [1, 1.6]) {
      const b = ratio * a, eq = findEquilibria(m, withP(m, { a, b }), { starts: [[0], [Math.PI]], tries: 0 });
      const at0 = eq.find((e) => Math.abs(e.x[0]) < 1e-9)!, atPi = eq.find((e) => Math.abs(e.x[0] - Math.PI) < 1e-9)!;
      expect(at0.stability).toBe('stable');
      expect(atPi.stability).toBe(ratio > 0.25 ? 'stable' : 'unstable');
      expect(antiPhaseStable(a, b)).toBe(atPi.stability === 'stable');
      expect(atPi.eigenvalues[0].re).toBeCloseTo(a - 4 * b, 12);
      expect(at0.eigenvalues[0].re).toBeCloseTo(-a - 4 * b, 12);
    }
    // What the table of equilibria holds between 0 and 2 pi
    const between = (p: Float64Array) => findEquilibria(m, p, { box: [[-0.5, 6.8]], tries: 200 }).filter((e) => e.x[0] > -0.1 && e.x[0] < 6.3).map((e) => [Math.round(e.x[0] * 100) / 100 + 0, e.stability, Math.round(e.eigenvalues[0].re * 1e6) / 1e6]);
    expect(between(m.p0)).toEqual([[0, 'stable', -4.2], [1.89, 'unstable', expect.any(Number)], [3.14, 'stable', -2.2], [4.39, 'unstable', expect.any(Number)], [6.28, 'stable', -4.2]]);
    expect(between(withP(m, { b: 0.2 }))).toEqual([[0, 'stable', -1.8], [3.14, 'unstable', 0.2], [6.28, 'stable', -1.8]]);
    // Over b: the branch at pi changes stability at b = 1/4, where a second branch touches it from the side of larger
    // b only. Followed from these three starts alone, the sandbox names the point a pitchfork.
    const kb = m.indexOfParam('b');
    const branches = equilibriumBranches(m, m.p0, kb, 0, 1, { starts: [[3.1], [2.2], [4.1]], tries: 0 });
    const list = bifurcationList(branches, 1);
    expect(list.map((q) => q.kind)).toEqual(['pitchfork']);
    expect(list[0].lambda).toBeCloseTo(0.25, 9);
    expect(list[0].x[0]).toBeCloseTo(Math.PI, 9);
    const onPi = branches.flatMap((q) => q.points).filter((q) => Math.abs(q.x[0] - Math.PI) < 1e-9 && Math.abs(q.lambda - 0.25) > 1e-3);
    const side = branches.flatMap((q) => q.points).filter((q) => Math.abs(q.x[0] - Math.PI) > 0.05);
    expect(onPi.length).toBeGreaterThan(20);
    for (const q of onPi) expect(q.stability).toBe(q.lambda > 0.25 ? 'stable' : 'unstable');
    expect(side.length).toBeGreaterThan(40);
    expect(side.some((q) => q.x[0] < Math.PI) && side.some((q) => q.x[0] > Math.PI)).toBe(true);
    for (const q of side) {
      expect(q.lambda).toBeGreaterThan(0.25);
      expect(q.stability).toBe('unstable');
      // cos(phi) = -a / (4 b)
      expect(Math.cos(q.x[0])).toBeCloseTo(-1 / (4 * q.lambda), 9);
    }
    // At b = 1 they have moved most of the way to pi/2 and 3 pi/2
    const far = side.filter((q) => q.lambda > 0.999).map((q) => q.x[0]);
    expect(Math.min(...far)).toBeCloseTo(Math.acos(-0.25), 2);
    expect(Math.max(...far)).toBeCloseTo(2 * Math.PI - Math.acos(-0.25), 2);
    // With the sandbox's default search the same point is found at phi = pi (there it is given another name, because
    // copies of the branches a whole turn away are counted as its neighbors; reported, not pinned here)
    const wide = bifurcationList(equilibriumBranches(m, m.p0, kb, 0, 1), 1).filter((q) => Math.abs(q.x[0] - Math.PI) < 1e-6);
    expect(wide.length).toBe(1);
    expect(wide[0].lambda).toBeCloseTo(0.25, 9);
    expect(['pitchfork', 'transcritical', 'branch']).toContain(wide[0].kind);
  });

  it('hkb-oscillators: the site’s step, and alternation that attracts at slow tempos only while swinging together always does', () => {
    const m = model('hkb-oscillators'), P = OSC_DEFAULTS;
    const ph = m.aux.indexOf('phase');
    // The same Runge-Kutta step as the site's, from the site's own start
    for (const [w, phi0] of [[1, 3.04], [1.5, 0.5], [0.8, 2]]) {
      const p = withP(m, { w, phi0 }), q = { ...P, w1: w, w2: w };
      let s: OscState = startState(q, phi0);
      expect(Array.from(startOf(m, p))).toEqual(s.map((v) => expect.closeTo(v, 14)));
      const run = runModel(m, { p, duration: 60, ...ALL });
      let worst = 0, worstPhase = 0;
      for (let k = 0; k <= 6000; k++) {
        for (let i = 0; i < 4; i++) worst = Math.max(worst, rel(run.states[i][k], s[i]));
        // The phase read off as the site reads it, compared round the circle
        const f = relativePhase(q, s), g = run.aux[ph][k];
        worstPhase = Math.max(worstPhase, Math.hypot(Math.cos(f) - Math.cos(g), Math.sin(f) - Math.sin(g)));
        expect(g >= -Math.PI / 2 && g < 1.5 * Math.PI).toBe(true);
        s = oscStep(q, s, 0.01);
      }
      expect(worst, `w ${w}`).toBeLessThan(1e-9);
      expect(worstPhase, `w ${w}`).toBeLessThan(1e-9);
    }
    // The alternating rhythm lies in the mirror plane x2 = -x1, which the equations keep; found there by shooting,
    // its multipliers say whether it attracts. The together rhythm lies in x2 = x1.
    const cycle = (w: number, sign: number) => {
      const p = withP(m, { w }), r = freeAmplitude(P, w), f = runModel(m, { p, x0: [r, 0, sign * r, 0], duration: 100, aux: false }).final;
      return findLimitCycle(m, p, [f[0], f[1], sign * f[0], sign * f[1]], { settle: 0, h: 0.01, maxPeriod: 30 })!;
    };
    const lead = (w: number, sign: number) => { const c = cycle(w, sign); expect(Math.abs(c.x[2] - sign * c.x[0])).toBeLessThan(1e-9); return { stable: c.stable, lead: abs(nontrivial(c.multipliers)[0]), period: c.period }; };
    expect(lead(0.6, -1).stable).toBe(true);
    expect(lead(1.17, -1)).toMatchObject({ stable: true });
    const past = lead(1.2, -1), fast = lead(1.5, -1);
    expect(past.stable).toBe(false);
    expect(past.lead).toBeGreaterThan(1.005);
    expect(fast.lead).toBeCloseTo(1.22, 2);
    expect(lead(1.5, 1).stable).toBe(true);
    expect(lead(0.6, 1).stable).toBe(true);
    // The switch found, between 1.17 and 1.2 ("about 1.18"), against the tempo that averaging predicts
    expect(predictedSwitch(P)).toBeCloseTo(Math.sqrt(4 / 3), 12);
    expect(Math.abs(1.185 - predictedSwitch(P)!)).toBeLessThan(0.05);
    // The entry's runs. w = 1: alternation holds, the two mirror each other
    const slow = runModel(m, ALL), sp = slow.aux[ph];
    expect(sp[sp.length - 1]).toBeCloseTo(Math.PI, 3);
    for (let k = 30000; k < sp.length; k += 97) expect(Math.abs(slow.states[0][k] + slow.states[2][k])).toBeLessThan(1e-3);
    // w = 1.5: the phase leaves pi, is near 0 by about t = 55, and stays
    const quick = runModel(m, { p: withP(m, { w: 1.5 }), ...ALL }), qp = quick.aux[ph];
    const near = quick.t[Array.from(qp).findIndex((v) => Math.abs(v) < 0.5)];
    expect(near).toBeGreaterThan(45);
    expect(near).toBeLessThan(65);
    expect(Math.max(...Array.from(qp.slice(20000)).map(Math.abs))).toBeLessThan(0.01);
    // From phi0 = 0.5 the phase goes to 0 at any tempo
    for (const w of [0.6, 1, 2]) {
      const r = runModel(m, { p: withP(m, { w, phi0: 0.5 }), duration: 200 }), f = r.aux[ph];
      expect(Math.abs(f[f.length - 1]), `w ${w}`).toBeLessThan(1e-3);
    }
    // The rhythm each run settles on, found as the rhythm view finds it (from the model's start, settling for the
    // model's duration)
    const asViewed = { settle: m.settings.duration, maxPeriod: 500 };
    const anti = findLimitCycle(m, m.p0, startOf(m), asViewed)!;
    expect(anti.period).toBeCloseTo(6.24, 2);
    expect(anti.stable).toBe(true);
    expect(abs(nontrivial(anti.multipliers)[0])).toBeCloseTo(0.82, 2);
    expect(Math.abs(anti.x[0] + anti.x[2])).toBeLessThan(1e-6);
    const p15 = withP(m, { w: 1.5 }), together = findLimitCycle(m, p15, startOf(m, p15), asViewed)!;
    expect(together.period).toBeCloseTo(4.15, 2);
    expect(together.stable).toBe(true);
    expect(Math.abs(together.x[0] - together.x[2])).toBeLessThan(1e-6);
  });

  // ------------------------------------------------------------------ viability

  it('protocell: the site’s trajectories and deaths exactly, the paper’s equilibria, the saddle’s curve, and who survives', () => {
    const m = model('protocell'), P = PROTO_DEFAULTS;
    const stopLine = m.stops[0].line;
    // The same Runge-Kutta step as the site's: identical paths, and death at the same step
    for (const [a, b] of [[6, 2], [6, 3], [3, 2], [1, 19.5], [10, 9], [16, 3], [2, 8], [5, 2.4], [0.05, 3], [12, 7.5]]) {
      const site = trajectory(P, a, b, 400), run = runModel(m, { x0: [a, b], ...ALL }), n = site.pts.length / 2;
      expect(run.t.length, `${a}, ${b}`).toBe(n);
      let worst = 0;
      for (let k = 0; k < n; k++) worst = Math.max(worst, rel(run.states[0][k], site.pts[2 * k]), rel(run.states[1][k], site.pts[2 * k + 1]));
      expect(worst, `${a}, ${b}`).toBeLessThan(1e-9);
      expect(run.end).toBe(site.died === null ? 'end' : 'stop');
      if (site.died !== null) { expect(run.tFinal).toBeCloseTo(site.died, 9); expect(run.stopLine).toBe(stopLine); expect(viable(P, run.final[0], run.final[1])).toBe(false); }
    }
    // The equilibria of McShaffrey & Beer (2023), as the site finds them by bisection
    const eq = findEquilibria(m, m.p0, { box: [[0, 20], [0, 20]] }), site = protoEquilibria(P);
    expect(eq.map((e) => e.stability)).toEqual(['stable', 'saddle', 'stable']);
    expect(site.map((e) => e.kind)).toEqual(['stable', 'saddle', 'stable']);
    eq.forEach((e, i) => { expect(e.x[0]).toBeCloseTo(site[i].m1, 9); expect(e.x[1]).toBeCloseTo(site[i].m2, 9); });
    expect([eq[1].x[0], eq[1].x[1]]).toEqual([expect.closeTo(4.00785, 4), expect.closeTo(2.40706, 4)]);
    expect([eq[2].x[0], eq[2].x[1]]).toEqual([expect.closeTo(13.8108, 3), expect.closeTo(4.68615, 4)]);
    expect([eq[1].x[0], eq[1].x[1], eq[2].x[0], eq[2].x[1]].map((v) => Math.round(v * 100) / 100)).toEqual([4.01, 2.41, 13.81, 4.69]);
    // The curve into the saddle is the site's separatrix
    const sep = protoPortrait(P).separatrix, man = saddleManifolds(m, m.p0, eq, [0, 20], [0, 20]).filter((q) => q.kind === 'stable');
    expect(man.length).toBe(2);
    const toPolyline = (px: number, py: number, poly: number[]) => {
      let best = Infinity;
      for (let i = 0; i + 3 < poly.length; i += 2) {
        const ax = poly[i], ay = poly[i + 1], dx = poly[i + 2] - ax, dy = poly[i + 3] - ay, L = dx * dx + dy * dy;
        const s = L > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
        best = Math.min(best, Math.hypot(px - ax - s * dx, py - ay - s * dy));
      }
      return best;
    };
    for (const q of man) {
      let checked = 0;
      for (let i = 0; i < q.points.length; i += 2) {
        const x = q.points[i], y = q.points[i + 1];
        // The site follows its curves as far as the square from -1 to 30
        if (x < -0.9 || y < -0.9 || x > 29 || y > 29) continue;
        expect(Math.min(...sep.map((s) => toPolyline(x, y, s)))).toBeLessThan(1e-3);
        checked++;
      }
      expect(checked).toBeGreaterThan(100);
    }
    // The entry's runs: (3, 2) runs low, (10, 9) is on the living side but passes the upper limit
    const low = runModel(m, { x0: [3, 2] }), over = runModel(m, { x0: [10, 9] });
    expect([low.end, over.end]).toEqual(['stop', 'stop']);
    expect(low.tFinal).toBeCloseTo(77.5, 9);
    expect(low.final[1]).toBeLessThan(P.lo);
    expect(low.final[0]).toBeGreaterThan(P.lo);
    expect(over.tFinal).toBeCloseTo(3.8, 9);
    expect(over.final[0] + over.final[1]).toBeGreaterThan(P.hi);
    // Without the limits, which side of the saddle's curve a start is on decides between the two resting states
    const free = compileModel(entry('protocell').text.replace(/^stop when.*$/m, ''));
    expect(free.stops.length).toBe(0);
    expect(runModel(free, { x0: [10, 9] }).final[0]).toBeCloseTo(13.81, 2);
    expect(runModel(free, { x0: [3, 2] }).final[0]).toBeLessThan(1e-4);
    const res = 20, spec = { i: 0, j: 1, at: [0, 0], xr: [0, 20] as [number, number], yr: [0, 20] as [number, number], res };
    const sides = basins(free, free.p0, { ...spec, settle: 200, watch: 2 });
    expect(sides.attractors.length).toBe(2);
    const livingSide = sides.attractors.findIndex((a) => a.lo[0] > 10);
    // With them, as the basins view runs it: one attractor, a resting state at the living equilibrium
    const b = basins(m, m.p0, spec);
    expect(b.attractors.length).toBe(1);
    expect(b.attractors[0].kind).toBe('point');
    expect(b.attractors[0].lo[0]).toBeCloseTo(13.81, 2);
    expect(b.attractors[0].lo[1]).toBeCloseTo(4.69, 2);
    // The survivors are exactly the site's (its survival map over the same grid and time)
    const sm = survivalMap(P, res, 400, 20, 0.1);
    let dyingSide = 0, overshoot = 0;
    for (let k = 0; k < res * res; k++) {
      const alive = b.cls[k] >= 0, m1 = ((k % res) + 0.5) * 20 / res, m2 = (Math.floor(k / res) + 0.5) * 20 / res;
      expect(alive, `${m1}, ${m2}`).toBe(sm.score[k] === 1);
      if (sides.cls[k] !== livingSide) { expect(alive).toBe(false); dyingSide++; }
      else if (!alive && viable(P, m1, m2)) overshoot++;
    }
    expect(b.attractors[0].count).toBeGreaterThan(80);
    expect(b.attractors[0].count).toBeLessThan(res * res / 2);
    expect(dyingSide).toBeGreaterThan(10);
    // Starts that are alive and on the living side, and still die
    expect(overshoot).toBeGreaterThan(20);
    // Over F2 (the range the entry opens with): the living state and the saddle meet in a fold
    const list = bifurcationList(equilibriumBranches(m, m.p0, m.indexOfParam('F2'), 0, 20, { box: [[0, 40], [0, 40]] }), 20);
    expect(list.map((q) => q.kind)).toEqual(['fold']);
    expect(list[0].lambda).toBeCloseTo(4.56, 2);
    // The same from the search the page makes (a box that reaches below zero, and the run's start)
    const asViewed = { box: [[-10, 22], [-10, 10]] as [number, number][], starts: [[6, 2]] };
    expect(bifurcationList(equilibriumBranches(m, m.p0, m.indexOfParam('F2'), 0, 20, { ...asViewed, tries: 48 }), 20).map((q) => [q.kind, Math.round(q.lambda * 100) / 100])).toEqual([['fold', 4.56]]);
    expect(findEquilibria(m, m.p0, { ...asViewed, tries: 96 }).map((e) => e.stability)).toEqual(['stable', 'saddle', 'stable']);
    expect(findEquilibria(m, withP(m, { F2: 4.5 }), { box: [[0, 20], [0, 20]] }).map((e) => [Math.round(e.x[0] * 1e12) / 1e12 + 0, Math.round(e.x[1] * 1e12) / 1e12 + 0, e.stability])).toEqual([[0, 0, 'stable']]);
    expect(findEquilibria(m, withP(m, { F2: 4.6 }), { box: [[0, 20], [0, 20]] }).map((e) => e.stability)).toEqual(['stable', 'saddle', 'stable']);
  });

  // ------------------------------------------------------------------ braking

  it('braking: the site’s car as its step shrinks, tau-dot held, and rest at the obstacle only at -1/2', () => {
    const m = model('braking');
    const contact = m.stops[0].line, rest = m.stops[1].line;
    const d0 = (k: number) => ((k + 1) * 20 * 20) / 60;
    const runs = new Map<number, Run>();
    for (const k of [-0.9, -0.7, -0.5, -0.3, -0.1]) {
      const run = runModel(m, { p: withP(m, { k }), ...ALL });
      runs.set(k, run);
      const z = state(m, run, 'z'), v = state(m, run, 'v');
      // The site holds the braking fixed over each step (first order); the sandbox integrates the equations by
      // Runge-Kutta. Against the site's own drive() at its step of 0.005 the car's place and speed agree to 0.015
      // (m, m/s); at a hundredth of that step, to 0.00015: the difference is the site's step, and goes with it.
      const law = (_t: number, zz: number, vv: number) => ((k + 1) * vv * vv) / Math.max(zz, 1e-9);
      for (const [dt, tol] of [[0.005, 0.015], [0.00005, 0.00015]]) {
        const site = drive(60, 20, law, 8, dt), per = Math.round(0.005 / dt);
        let wz = 0, wv = 0, n = 0;
        // The site keeps every fourth step; the last sample of each is its end, compared below
        for (let j = 0; j < run.t.length - 1; j++) {
          if ((j * per) % 4) continue;
          const i = (j * per) / 4;
          if (i >= site.t.length - 1) break;
          expect(site.t[i]).toBeCloseTo(run.t[j], 6);
          wz = Math.max(wz, Math.abs(z[j] - site.z[i])); wv = Math.max(wv, Math.abs(v[j] - site.v[i])); n++;
        }
        expect(n).toBeGreaterThan(dt < 0.001 ? 600 : 150);
        expect(wz, `k ${k} dt ${dt}`).toBeLessThan(tol);
        expect(wv, `k ${k} dt ${dt}`).toBeLessThan(tol);
      }
      // How it ends, against the site's holdTauDot at the page's settings
      const site = holdTauDot(60, 20, k, 8);
      expect(run.end).toBe('stop');
      expect(run.stopLine, `k ${k}`).toBe(site.end.crashed ? contact : rest);
      expect(Math.abs(run.tFinal - site.t[site.t.length - 1])).toBeLessThan(0.03);
      if (site.end.crashed) expect(Math.abs(run.final[1] - site.end.speed)).toBeLessThan(0.06);
      else expect(Math.abs(run.final[0] - site.end.gap)).toBeLessThan(1e-3);
      // tau-dot is held at k for as long as the brakes can give what that takes
      const td = aux(m, run, 'taudot'), d = aux(m, run, 'd');
      for (let i = 0; i < td.length; i++) if (d[i] < 8) expect(td[i]).toBeCloseTo(k, 9);
      expect(Math.max(...d) >= 8).toBe(site.saturated);
      // and until then the path in the plane of z and v is v = 20 (z / 60)^(k + 1)
      for (let i = 0; i < td.length; i += 5) if (d[i] < 8) expect(Math.abs(v[i] - 20 * Math.pow(z[i] / 60, k + 1))).toBeLessThan(1e-4);
    }
    // k = -1/2: constant braking, rest at the obstacle
    const half = runs.get(-0.5)!, dh = aux(m, half, 'd');
    expect(runModel(m).final[0]).toBe(half.final[0]);
    // (to a part in a million until the last half meter, where z and v are both nearly 0, and to 0.005 after)
    for (let i = 0; i < dh.length; i++) expect(Math.abs(dh[i] - 10 / 3)).toBeLessThan(half.states[0][i] > 0.5 ? 1e-6 : 0.005);
    expect(dh[0]).toBeCloseTo(3.33, 2);
    expect(half.stopLine).toBe(rest);
    expect(half.tFinal).toBeCloseTo(5.99, 2);
    expect(half.final[0]).toBeGreaterThan(0);
    expect(half.final[0]).toBeLessThan(1e-3);
    // k = -0.3: harder at first, easing off, a creep to rest about a centimeter short
    const easy = runs.get(-0.3)!, de = aux(m, easy, 'd');
    expect(de[0]).toBeCloseTo(4.67, 2);
    expect(de[0]).toBeCloseTo(d0(-0.3), 12);
    for (let i = 1; i < de.length; i++) expect(de[i]).toBeLessThan(de[i - 1]);
    expect(de[de.length - 1]).toBeLessThan(0.2);
    expect(easy.stopLine).toBe(rest);
    expect(easy.tFinal).toBeCloseTo(9.2, 1);
    expect(easy.final[0]).toBeGreaterThan(0.008);
    expect(easy.final[0]).toBeLessThan(0.015);
    // k = -0.7: gentle at first, growing to the brakes' limit at 3.9 s, then tau-dot falls toward -1 and the car hits
    const hard = runs.get(-0.7)!, dd = aux(m, hard, 'd'), th = aux(m, hard, 'taudot');
    expect(dd[0]).toBeCloseTo(2, 12);
    expect(hard.t[Array.from(dd).findIndex((x) => x >= 8)]).toBeCloseTo(3.9, 1);
    expect(th[th.length - 2]).toBeLessThan(-0.95);
    expect(th[th.length - 2]).toBeGreaterThan(-1);
    expect(hard.stopLine).toBe(contact);
    expect(hard.final[1]).toBeCloseTo(4.4, 1);
  });

  // ------------------------------------------------------------------ the body

  it('muscle-filter: the site’s Euler step sample for sample, and what each time constant lets through', () => {
    const m = model('muscle-filter');
    const u = (run: Run) => aux(m, run, 'u');
    // With numbers that binary floating point holds exactly (a step of 1/2048 s, 32 pulses a second, each 1/128 s
    // wide), the site's muscle() and the model agree to rounding at every step. The site reads the activation after
    // each step, so its sample k is the model's step 4k + 1.
    const o = { period: 1, rate: 32, width: 1 / 128, T: 4, dt: 1 / 2048 };
    for (const tau of [0.005, 0.01, 0.25]) {
      const site = muscle(tau, o), run = runModel(m, { p: withP(m, { tau, period: o.period, rate: o.rate, width: o.width }), step: o.dt, duration: o.T, ...ALL });
      expect(run.t.length).toBe(8193);
      let worst = 0, on = 0;
      for (let k = 0; k < site.t.length; k++) {
        expect(u(run)[4 * k]).toBe(site.drive[k]);
        if (site.drive[k]) on++;
        worst = Math.max(worst, rel(run.states[0][4 * k + 1], site.force[k]));
      }
      expect(on).toBe(256);
      expect(worst, `tau ${tau}`).toBeLessThan(1e-12);
    }
    // With the page's decimal numbers (a step of 0.0005 s, 25 pulses a second, each 0.008 s wide) a pulse edge can
    // fall exactly on a step, and there JavaScript's % (the exact remainder) and the sandbox's mod (a - b floor(a/b))
    // round differently: the drive differs at a handful of the 8000 steps (16 as of writing), each a pulse edge moved
    // by one step, and the force by no more than three steps' worth of drive. The site's own measures of the result
    // agree to 0.02.
    const measures = (a: Float64Array) => {
      // As in the site's muscle(): the last burst runs from 3 s to 3.5 s; step i leaves its activation in a[i + 1]
      let onSum = 0, onN = 0, offSum = 0, offN = 0, hi = -Infinity, lo = Infinity;
      for (let i = 0; i < 8000; i++) {
        const t = i * 0.0005, v = a[i + 1];
        if (t >= 3.5 - 1 / 8 && t < 3.5) { onSum += v; onN++; }
        if (t >= 4 - 1 / 8) { offSum += v; offN++; }
        if (t >= 3.5 - 1 / 25 && t < 3.5) { hi = Math.max(hi, v); lo = Math.min(lo, v); }
      }
      return { rhythm: onSum / onN - offSum / offN, ripple: (hi - lo) / (onSum / onN) };
    };
    const runs = new Map<number, Run>();
    let last = { rhythm: Infinity, ripple: Infinity };
    for (const tau of [0.005, 0.01, 0.05, 0.25, 1]) {
      const site = muscle(tau), run = runModel(m, { p: withP(m, { tau }), ...ALL });
      runs.set(tau, run);
      expect(run.t.length).toBe(8001);
      let differ = 0, worst = 0;
      for (let k = 0; k < site.t.length; k++) {
        if (u(run)[4 * k] !== site.drive[k]) { differ++; expect(Math.abs(u(run)[4 * k] - site.drive[k])).toBeCloseTo(5, 12); }
        worst = Math.max(worst, Math.abs(run.states[0][4 * k + 1] - site.force[k]));
      }
      expect(differ, `tau ${tau}`).toBeLessThanOrEqual(20);
      expect(worst, `tau ${tau}`).toBeLessThan(3 * 5 * 0.0005 / tau);
      const q = measures(run.states[0]);
      expect(Math.abs(q.rhythm - site.rhythm), `tau ${tau}`).toBeLessThan(0.02);
      expect(Math.abs(q.ripple - site.ripple), `tau ${tau}`).toBeLessThan(0.02);
      // A slower muscle passes less of the pulses, and in the end less of the bursts
      expect(q.ripple).toBeLessThan(last.ripple);
      expect(q.rhythm).toBeLessThan(last.rhythm + 0.03);
      last = q;
    }
    // The drive is pulses of height 1 / (width rate) = 5, 16 steps of every 80 through the first half of each second
    // (13 pulses, give or take a step at an edge), and nothing through the second half
    const drive = u(runs.get(0.01)!);
    let sum = 0;
    for (let i = 0; i < 1000; i++) { expect(drive[i] === 0 || Math.abs(drive[i] - 5) < 1e-12).toBe(true); sum += drive[i]; }
    expect(Math.abs(sum / 5 - 13 * 16)).toBeLessThanOrEqual(2);
    expect(range(drive, 1000, 2000)).toEqual([0, 0]);
    // The entry's three time constants: the force late in the last burst (3.25 to 3.5 s) and over the last second
    const late = (tau: number) => range(runs.get(tau)!.states[0], 6500, 7001), cycle = (tau: number) => range(runs.get(tau)!.states[0], 6000, 8001);
    expect(late(0.01)).toEqual([expect.closeTo(0.10, 2), expect.closeTo(2.85, 2)]);
    expect(cycle(0.01)[0]).toBeLessThan(1e-9);
    expect(late(0.25)).toEqual([expect.closeTo(0.67, 2), expect.closeTo(0.95, 2)]);
    expect(cycle(0.25)[0]).toBeCloseTo(0.12, 2);
    expect(cycle(1)).toEqual([expect.closeTo(0.37, 2), expect.closeTo(0.64, 2)]);
    expect(runModel(m).final[0]).toBe(runs.get(0.01)!.final[0]);
  });

  it('joint-spring: the damped spring in closed form, the site’s joint as its step shrinks, and stiffness from co-contraction', () => {
    const m = model('joint-spring');
    const B = 4, I = 1, PUSH = 120;
    /** The angle a time s after the push, from the equation solved by hand. */
    const exact = (flex: number, ext: number, s: number) => {
      const { angle, stiffness } = jointEquilibrium(flex, ext), K = 40 * stiffness, g = B / (2 * I), w2 = K / I - g * g;
      const shape = w2 > 0 ? Math.sin(Math.sqrt(w2) * s) / Math.sqrt(w2) : w2 < 0 ? Math.sinh(Math.sqrt(-w2) * s) / Math.sqrt(-w2) : s;
      return angle + (PUSH / I) * Math.exp(-g * s) * shape;
    };
    const deflection = new Map<string, number>();
    for (const [flex, ext] of [[0.5, 0.5], [0.25, 0.75], [3, 3], [1, 3], [0.1, 0.1], [0.05, 0.05]]) {
      const p = withP(m, { flex, ext }), run = runModel(m, { p, ...ALL }), a = state(m, run, 'angle'), eq = jointEquilibrium(flex, ext);
      expect(a[0]).toBeCloseTo(eq.angle, 12);
      expect(aux(m, run, 'rest')[0]).toBeCloseTo(eq.angle, 12);
      expect(aux(m, run, 'K')[0]).toBeCloseTo(40 * eq.stiffness, 12);
      let worst = 0;
      for (let k = 0; k < a.length; k++) worst = Math.max(worst, Math.abs(a[k] - exact(flex, ext, run.t[k])));
      expect(worst, `${flex}, ${ext}`).toBeLessThan(1e-6);
      deflection.set(`${flex},${ext}`, Math.max(...Array.from(a, (v) => Math.abs(v - eq.angle))));
      // The site knocks the limb at 0.5 s and steps by a semi-implicit Euler rule (first order), keeping the angle
      // after every fifth step: its sample at time t holds the angle a time t + dt - 0.5 after the push. At its own
      // step of 0.002 it is within 0.2 degrees of the closed form (0.1 at the page's activations), and so of the
      // model; at a hundredth of that step, within 0.002.
      for (const [dt, tol] of [[0.002, 0.2], [0.00002, 0.002]]) {
        const site = joint(flex, ext, PUSH, { dt });
        expect(site.eq).toBeCloseTo(eq.angle, 12);
        let off = 0, n = 0;
        for (let k = 0; k < site.t.length; k++) {
          const s = site.t[k] + dt - 0.5;
          if (s < dt / 2 || s > 3.5) continue;
          off = Math.max(off, Math.abs(site.angle[k] - exact(flex, ext, s))); n++;
        }
        expect(n).toBeGreaterThan(300);
        expect(off, `${flex}, ${ext} dt ${dt}`).toBeLessThan(tol);
        // and directly, where the site's samples fall on the model's steps
        if (dt === 0.002) {
          let direct = 0;
          for (let k = 50; 5 * k + 1 - 250 < a.length; k++) direct = Math.max(direct, Math.abs(site.angle[k] - a[5 * k + 1 - 250]));
          expect(direct).toBeLessThan(flex === 0.5 ? 0.1 : tol);
          expect(Math.abs(site.maxDeflection - deflection.get(`${flex},${ext}`)!)).toBeLessThan(0.2);
        }
      }
      // The resting state and its eigenvalues, -b/2I +- i sqrt(K/I - (b/2I)^2)
      const found = findEquilibria(m, p, { box: [[-90, 90], [-50, 50]] });
      expect(found.length).toBe(1);
      expect([found[0].x[0], found[0].x[1]]).toEqual([expect.closeTo(eq.angle, 9), expect.closeTo(0, 9)]);
      expect(found[0].stability).toBe('stable');
      const w2 = 40 * eq.stiffness - 4;
      expect(found[0].type).toBe(w2 > 1e-9 ? 'spiral' : 'node');
      for (const ev of found[0].eigenvalues) { expect(ev.re).toBeCloseTo(-2, w2 > 1e-9 ? 9 : 4); expect(Math.abs(ev.im)).toBeCloseTo(Math.sqrt(Math.max(0, w2)), w2 > 1e-9 ? 9 : 4); }
    }
    // The entry's statements
    const run = runModel(m), a = state(m, run, 'angle');
    expect(deflection.get('0.5,0.5')).toBeCloseTo(12.5, 1);
    expect(Math.abs(run.final[0])).toBeLessThan(0.1);
    // Each swing past rest is smaller than the one before
    const peaks: number[] = [];
    for (let k = 1; k < a.length - 1; k++) if (Math.abs(a[k]) > Math.abs(a[k - 1]) && Math.abs(a[k]) >= Math.abs(a[k + 1])) peaks.push(Math.abs(a[k]));
    expect(peaks.length).toBeGreaterThanOrEqual(5);
    for (let k = 1; k < peaks.length; k++) expect(peaks[k]).toBeLessThan(0.5 * peaks[k - 1]);
    const ev = findEquilibria(m, m.p0, { box: [[-90, 90], [-50, 50]] })[0].eigenvalues;
    expect(ev.map((c) => [c.re, Math.abs(c.im)])).toEqual([[expect.closeTo(-2, 9), expect.closeTo(6, 9)], [expect.closeTo(-2, 9), expect.closeTo(6, 9)]]);
    expect(jointEquilibrium(0.25, 0.75).angle).toBeCloseTo(30, 12);
    expect(deflection.get('0.25,0.75')).toBeCloseTo(deflection.get('0.5,0.5')!, 9);
    expect(deflection.get('3,3')).toBeCloseTo(6.4, 1);
    expect(Math.sqrt(40 * 6 - 4)).toBeCloseTo(15.4, 1);
  });

  // ------------------------------------------------------------------ computations as maps

  it('logistic-map: the site’s orbit and symbols bit for bit, ln 2, and the road to chaos over r', () => {
    const m = model('logistic-map');
    const run = runModel(m);
    expect(Array.from(run.states[0])).toEqual(logisticOrbit(0.2, 100));
    for (const x0 of [0.2, 0.3141, 0.77]) {
      const r = runModel(m, { x0: [x0], duration: 60 });
      expect(Array.from(r.states[0])).toEqual(logisticOrbit(x0, 60));
      expect(Array.from(aux(m, r, 'symbol'), (v) => (v ? 'R' : 'L')).join('')).toBe(symbols(x0, 61));
    }
    expect(Array.from(aux(m, run, 'symbol').slice(0, 12), (v) => (v ? 'R' : 'L')).join(' ')).toBe('L R R L R R R L L R L R');
    // It wanders over the whole interval and does not repeat
    expect(range(run.states[0])[0]).toBeLessThan(0.01);
    expect(range(run.states[0])[1]).toBeGreaterThan(0.99);
    expect(new Set(run.states[0]).size).toBe(101);
    // Sensitivity: the exponent, and two starts a billionth apart
    expect(lyapunov(m, m.p0, [0.2], { duration: 100000 }).exponents[0]).toBeCloseTo(Math.LN2, 2);
    expect(Math.LN2).toBeCloseTo(0.693, 3);
    // (the chaos view moves the second start by a part in 10^8 of 1 + |x|)
    const x1 = 0.2 + 1e-8 * 1.2, other = runModel(m, { x0: [x1] });
    expect(Array.from(run.states[0]).findIndex((v, k) => Math.abs(v - other.states[0][k]) > 0.1)).toBe(24);
    // and their symbols part where the site's count says
    const sa = aux(m, run, 'symbol'), sb = aux(m, other, 'symbol');
    expect(Array.from(sa).findIndex((v, k) => v !== sb[k])).toBe(sharedSymbols(0.2, x1));
    expect(sharedSymbols(0.2, x1)).toBeGreaterThan(20);
    // Over r: exchange of stability at 1, period doubling at 3 (the range the entry opens with starts later, at 2.5)
    const list = bifurcationList(equilibriumBranches(m, m.p0, 0, 0, 4), 4);
    expect(list.map((q) => q.kind)).toEqual(['transcritical', 'flip']);
    expect(Math.abs(list[0].lambda - 1)).toBeLessThan(2e-3);
    expect(list[1].lambda).toBeCloseTo(3, 9);
    expect(list[1].x[0]).toBeCloseTo(2 / 3, 9);
    expect(bifurcationList(equilibriumBranches(m, m.p0, 0, 2.5, 4), 1.5).map((q) => [q.kind, Math.round(q.lambda * 1e6) / 1e6])).toEqual([['flip', 3]]);
    const settled1 = findEquilibria(m, [2.5], { box: [[-0.5, 1.5]] });
    expect(settled1.map((e) => [Math.round(e.x[0] * 1e9) / 1e9 + 0, e.stability])).toEqual([[0, 'unstable'], [1 - 1 / 2.5, 'stable']]);
    expect(findEquilibria(m, [0.5], { box: [[-0.5, 0.5]], starts: [[0]] }).find((e) => Math.abs(e.x[0]) < 1e-9)!.stability).toBe('stable');
    expect(findPeriodicOrbit(m, [2.5], [0.2])!.period).toBe(1);
    expect(findPeriodicOrbit(m, [3.2], [0.2])!.period).toBe(2);
    expect(findPeriodicOrbit(m, [3.5], [0.2])!.period).toBe(4);
    for (const r of [3.9, 4]) {
      expect(findPeriodicOrbit(m, [r], [0.2])).toBeNull();
      expect(lyapunov(m, [r], [0.2], { duration: 5000 }).exponents[0]).toBeGreaterThan(0.3);
    }
  });

  it('newton-basins: the site’s step bit for bit, three superstable roots, and the site’s map of which guess finds which', () => {
    const m = model('newton-basins');
    for (const [x0, y0] of [[0.4, 0.9], [-1, 0.1], [0.3, -0.2], [1.7, 1.1]]) {
      const run = runModel(m, { x0: [x0, y0] });
      let x = x0, y = y0;
      for (let k = 0; k <= 30; k++) { expect([run.states[0][k], run.states[1][k]]).toEqual([x, y]); [x, y] = newtonStep(x, y); }
    }
    // The entry's run: thrown about, then onto the root at (-0.5, 0.866), which it has to six places at step 17
    const run = runModel(m), site = newtonRun(0.4, 0.9);
    expect(site.root).toBe(1);
    expect(site.steps).toBe(17);
    const dist = Array.from(run.t, (_, k) => Math.hypot(run.states[0][k] - ROOTS[1][0], run.states[1][k] - ROOTS[1][1]));
    expect(dist.findIndex((d) => d < 1e-6)).toBe(17);
    expect(dist.filter((d) => d > 0.3).length).toBeGreaterThanOrEqual(12);
    expect(Math.min(...run.states[0])).toBeCloseTo(-2.69, 2);
    expect([run.final[0], run.final[1]]).toEqual([expect.closeTo(-0.5, 12), expect.closeTo(0.866, 3)]);
    // The last steps square the error (times |z''/2z'| = 1 at a root of z^3 = 1): the correct digits double
    for (const k of [15, 16]) { expect(dist[k + 1]).toBeLessThan(2 * dist[k] * dist[k]); expect(dist[k + 1]).toBeGreaterThan(0.5 * dist[k] * dist[k]); }
    // Fixed points: the three cube roots of 1, each with both eigenvalues 0
    const eq = findEquilibria(m, m.p0, { box: [[-2, 2], [-2, 2]] });
    expect(eq.length).toBe(3);
    for (const [rx, ry] of ROOTS) {
      const e = eq.find((q) => Math.hypot(q.x[0] - rx, q.x[1] - ry) < 1e-9)!;
      expect(e, `root ${rx}, ${ry}`).toBeTruthy();
      expect(e.stability).toBe('stable');
      for (const ev of e.eigenvalues) expect(abs(ev)).toBeLessThan(1e-9);
    }
    // Basins as the entry opens them, against the site's own picture (whose rows run from the top)
    const res = 60, b = basins(m, m.p0, { i: 0, j: 1, at: [0, 0], xr: [-2, 2], yr: [-2, 2], res }), theirs = newtonMap(res, 2);
    expect(b.attractors.length).toBe(3);
    expect(b.escaped).toBe(0);
    expect(b.attractors.every((a) => a.kind === 'point')).toBe(true);
    const rootOf = b.attractors.map((a) => ROOTS.findIndex(([rx, ry]) => Math.hypot(a.lo[0] - rx, a.lo[1] - ry) < 1e-9));
    expect([...rootOf].sort()).toEqual([0, 1, 2]);
    const origin = new Set<number>();
    for (let r = 0; r < res; r++) for (let c = 0; c < res; c++) {
      expect(rootOf[b.cls[r * res + c]]).toBe(theirs.root[(res - 1 - r) * res + c]);
      if (Math.hypot(-2 + ((c + 0.5) * 4) / res, -2 + ((r + 0.5) * 4) / res) < 0.3) origin.add(b.cls[r * res + c]);
    }
    // About a third each, a little more for the root at 1; all three meet at the origin
    const share = (root: number) => b.attractors[rootOf.indexOf(root)].count / (res * res);
    expect(share(0)).toBeCloseTo(0.36, 2);
    expect(share(1)).toBeCloseTo(0.32, 2);
    expect(share(2)).toBe(share(1));
    expect(origin.size).toBe(3);
    // Interleaved: along a row, the basin changes far more often than the three times a simple split would give
    let changes = 0;
    for (let r = 0; r < res; r++) for (let c = 1; c < res; c++) if (b.cls[r * res + c] !== b.cls[r * res + c - 1]) changes++;
    expect(changes).toBeGreaterThan(4 * res);
  });

  it('euclid: the site’s orbit for every start up to 100, with the answer and the count of divisions', () => {
    const m = model('euclid');
    const run = runModel(m);
    expect(Array.from(run.t, (_, k) => [run.states[0][k], run.states[1][k]]).slice(0, 4)).toEqual([[84, 36], [36, 12], [12, 0], [12, 0]]);
    expect(Array.from(run.final)).toEqual([12, 0, 2]);
    expect(gcd(84, 36)).toBe(12);
    for (const [a, b] of [[84, 36], [55, 34], [36, 84], [1071, 462], [7, 0], [100, 1]]) {
      const r = runModel(m, { x0: [a, b, 0], duration: 20 }), want = euclidOrbit(a, b);
      want.forEach(([wa, wb], k) => expect([r.states[0][k], r.states[1][k]]).toEqual([wa, wb]));
      // n counts up to the number of divisions and then stops with the rest
      expect(Array.from(r.states[2])).toEqual(Array.from(r.t, (_, k) => Math.min(k, want.length - 1)));
    }
    expect(Array.from(runModel(m, { x0: [55, 34, 0] }).final)).toEqual([1, 0, 8]);
    expect(euclidSteps(55, 34)).toBe(8);
    expect(Array.from(runModel(m, { x0: [36, 84, 0] }).final)).toEqual([12, 0, 3]);
    // Every start up to 100: the site's answer and count within the entry's 12 steps; the slowest is (55, 89)
    let most = 0, slowest: number[][] = [];
    for (let a = 1; a <= 100; a++) for (let b = 1; b <= 100; b++) {
      const f = runModel(m, { x0: [a, b, 0], aux: false }).final;
      if (f[0] !== gcd(a, b) || f[1] !== 0 || f[2] !== euclidSteps(a, b)) throw new Error(`Euclid from (${a}, ${b}) ends at ${Array.from(f)}`);
      if (f[2] > most) { most = f[2]; slowest = [[a, b]]; } else if (f[2] === most) slowest.push([a, b]);
    }
    expect([most, slowest]).toEqual([10, [[55, 89]]]);
    expect(slowestStarts(100)).toEqual({ steps: 10, starts: [[55, 89]] });
  });

  // ------------------------------------------------------------------ metabolism

  it('metabolism-cell: one of the site’s cells step for step, and the catalyst it settles at', () => {
    const m = model('metabolism-cell');
    const names = ['M', 'E', 'MC', 'C'];
    expect(m.states).toEqual(names);
    const C = (run: Run) => state(m, run, 'C');
    const runs = new Map<string, Run>();
    for (const [Mout, Eout] of [[1, 1], [0.3, 0.3], [0.5, 1], [1, 0.5], [0.2, 0.9]]) {
      const run = runModel(m, { p: withP(m, { Mout, Eout }), ...ALL });
      runs.set(`${Mout},${Eout}`, run);
      expect(run.t.length).toBe(12001);
      // One cell of the site's colony, in a world where both levels are the same everywhere: it swims and tumbles,
      // but what it takes up does not depend on where it is
      const co = new Colony({ spreads: { M: { kind: 'everywhere', level: Mout }, E: { kind: 'everywhere', level: Eout } } }, 1, 'metabolism', [[0, 0]]);
      let worst = 0;
      for (let k = 0; k <= 12000; k++) {
        const site = [co.inside.M[0], co.inside.E[0], co.mc[0], co.c[0]];
        for (let i = 0; i < 4; i++) worst = Math.max(worst, rel(run.states[i][k], site[i]));
        if (k === 6000) expect(aux(m, run, 'tumbles')[k]).toBeCloseTo(tumbleRate(co.c[0]), 12);
        co.step();
      }
      expect(co.t).toBeCloseTo(run.tFinal + 0.05, 6);
      expect(worst, `${Mout}, ${Eout}`).toBeLessThan(1e-9);
    }
    // Both levels at 1: C settles at uptake * level / decay = 10.92
    const full = runs.get('1,1')!;
    expect(C(runModel(m))[12000]).toBe(C(full)[12000]);
    expect(settled(1)).toBeCloseTo(10.92, 2);
    expect(C(full)[0]).toBe(0.05);
    expect(C(full)[4000]).toBeCloseTo(10.89, 2);
    expect(C(full)[12000]).toBeCloseTo(settled(1), 4);
    expect(Math.abs(C(full)[12000] - C(full)[10000])).toBeLessThan(1e-3);
    expect(aux(m, full, 'tumbles')[12000]).toBeCloseTo(10.92, 2);
    expect(C(runs.get('0.3,0.3')!)[12000]).toBeCloseTo(settled(0.3), 3);
    // With equal uptake of both, M + MC - E does not change: every M taken up is matched by an E
    for (const k of [0, 3000, 12000]) expect(full.states[0][k] + full.states[2][k] - full.states[1][k]).toBeCloseTo(0.05, 9);
    // M scarce: C at half, E piles up unused
    const lessM = runs.get('0.5,1')!;
    expect(C(lessM)[12000]).toBeCloseTo(5.46, 2);
    expect(Math.abs(C(lessM)[12000] - settled(0.5))).toBeLessThan(0.005);
    expect(state(m, lessM, 'E')[12000]).toBeCloseTo(61, 0);
    expect(state(m, lessM, 'M')[12000]).toBeLessThan(2);
    // E scarce: M piles up and holds catalyst as MC; free C stays below what the scarcer food would give
    const lessE = runs.get('1,0.5')!;
    expect(state(m, lessE, 'M')[12000]).toBeCloseTo(50, 0);
    expect(state(m, lessE, 'MC')[12000]).toBeCloseTo(10, 0);
    expect(C(lessE)[12000]).toBeCloseTo(4.5, 1);
    for (const k of [6000, 8000, 10000, 12000]) expect(Math.abs(C(lessE)[k] - 4.5)).toBeLessThan(0.05);
    expect(state(m, lessE, 'E')[12000]).toBeLessThan(0.1);
    // Without food the catalyst halves every ln 2 / decay = 37.8
    const starve = runModel(m, { p: withP(m, { Mout: 0, Eout: 0 }), x0: [0, 0, 0, 10], duration: 100, ...ALL });
    expect(starve.t[Array.from(C(starve)).findIndex((v) => v <= 5)]).toBeCloseTo(Math.log(2) / DECAY, 0);
  });
});
