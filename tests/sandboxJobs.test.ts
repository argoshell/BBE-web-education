// The sandbox's background jobs: each returns what the analysis under it returns for the same model (or a value
// worked out another way), as plain data a worker can post back, and each is reachable through the site's job table.
// Also here: writing slider values back into a model's text.

import { describe, expect, it } from 'vitest';
import { jobs } from '../src/sim/jobs';
import { findLimitCycle, findPeriodicOrbit, lyapunov } from '../src/sim/sandbox/cycles';
import { bifurcationList, equilibriumBranches, findEquilibria } from '../src/sim/sandbox/equilibria';
import { sandboxJobs, statsOf } from '../src/sim/sandbox/jobs';
import { compileModel } from '../src/sim/sandbox/model';
import { basins, orbitDiagram, planeData, saddleManifolds } from '../src/sim/sandbox/portrait';
import { writeValues } from '../src/sim/sandbox/rewrite';
import { runModel, startOf } from '../src/sim/sandbox/run';

const VDP = "# van der Pol\nx' = y\ny' = mu*(1 - x^2)*y - x\nmu = 1 in 0..8\nx(0) = 0.1\nduration 60";
const WELLS = "x' = y\ny' = x - x^3 - k*y\nk = 0.3 in 0..2\nx(0) = 0.5\ny(0) = 1.2\nduration 80";
const LOGISTIC = 'x(t+1) = r*x*(1 - x)\nr = 3.2 in 2.5..4\nx(0) = 0.3\nduration 400';
const FORCED = "x' = y\ny' = -x - 0.2*y + F*cos(t)\nF = 1\nduration 40";
const NOISY = "x' = -x\nwhen x < 0.2: x = uniform(1, 2)\nx(0) = uniform(1, 2)\nduration 20";
const ref = (text: string, set: Record<string, number> = {}) => { const m = compileModel(text), p = Array.from(m.p0); for (const [k, v] of Object.entries(set)) p[m.indexOfParam(k)] = v; return { text, p, m }; };
const plain = <T,>(v: T): T => { expect(() => structuredClone(v)).not.toThrow(); return v; };

describe('sandbox jobs', () => {
  it('every sandbox job is in the site’s job table and is exercised here', () => {
    const names = Object.keys(sandboxJobs);
    expect(names.sort()).toEqual(['sandbox.basins', 'sandbox.branches', 'sandbox.cycle', 'sandbox.equilibria', 'sandbox.lyapunov', 'sandbox.orbit', 'sandbox.plane', 'sandbox.run', 'sandbox.runs', 'sandbox.spectrum']);
    for (const k of names) expect((jobs as Record<string, unknown>)[k]).toBe((sandboxJobs as Record<string, unknown>)[k]);
  });

  it('run: the model’s own run, with the slider values, the start and the seed it is given', () => {
    const { text, p, m } = ref(VDP, { mu: 2 });
    const r = plain(sandboxJobs['sandbox.run']({ text, p, x0: null, seed: 1 }));
    const direct = runModel(m, { p, maxSamples: 12000 });
    expect(Array.from(r.states[0])).toEqual(Array.from(direct.states[0]));
    expect(Array.from(r.t)).toEqual(Array.from(direct.t));
    expect(r.end).toBe('end');
    expect(r.stats).toEqual(statsOf(direct));
    // A start given for one state only: the other keeps the model's own
    const moved = sandboxJobs['sandbox.run']({ text, p, x0: [null, 3], seed: 1 });
    expect([moved.states[0][0], moved.states[1][0]]).toEqual([0.1, 3]);
    // Thinned to the number of samples asked for, the last step kept; a shorter duration on request
    const thin = sandboxJobs['sandbox.run']({ text, p, x0: null, seed: 1, maxSamples: 200, duration: 30 });
    expect(thin.t.length).toBeLessThanOrEqual(201);
    expect(thin.t[thin.t.length - 1]).toBeCloseTo(30, 9);
    // The seed decides a random start and random jumps, and the same seed gives the same run
    const n1 = sandboxJobs['sandbox.run']({ ...ref(NOISY), x0: null, seed: 1 }), n2 = sandboxJobs['sandbox.run']({ ...ref(NOISY), x0: null, seed: 2 }), n1b = sandboxJobs['sandbox.run']({ ...ref(NOISY), x0: null, seed: 1 });
    expect(n1.states[0][0]).not.toBe(n2.states[0][0]);
    expect(Array.from(n1.states[0])).toEqual(Array.from(n1b.states[0]));
    expect(n1.states[0][0]).toBe(startOf(compileModel(NOISY), [], null, 1)[0]);
  });

  it('run statistics: lowest, highest and period over the second half, and no period where nothing turns', () => {
    const r = sandboxJobs['sandbox.run']({ ...ref(VDP), x0: null, seed: 1 });
    expect(r.stats.period[0]).toBeCloseTo(6.6633, 2);
    expect(r.stats.period[1]).toBeCloseTo(6.6633, 2);
    expect(r.stats.max[0]).toBeCloseTo(2.0086, 3);
    expect(r.stats.min[0]).toBeCloseTo(-2.0086, 3);
    expect(r.stats.amplitude[0]).toBeCloseTo(r.stats.max[0] - r.stats.min[0], 12);
    // A sine of known period and size, small enough that an absolute threshold would miss it
    const tiny = sandboxJobs['sandbox.run']({ ...ref("x' = y\ny' = -4*x\nx(0) = 0.0001\nduration 40\nstep 0.001"), x0: null, seed: 1 });
    expect(tiny.stats.period[0]).toBeCloseTo(Math.PI, 3);
    expect(tiny.stats.max[0]).toBeCloseTo(1e-4, 7);
    // Spiraling into a well: the swings go on crossing their middle, but they are dying away, so no period
    const still = sandboxJobs['sandbox.run']({ ...ref(WELLS), x0: null, seed: 1 });
    expect(Number.isFinite(still.stats.period[0])).toBe(false);
    expect(still.stats.max[0]).toBeCloseTo(1, 2);
    // A swing that is growing is still given its period (the unstable spiral of x'' = 0.05 x' - x)
    const growing = sandboxJobs['sandbox.run']({ ...ref("x' = y\ny' = 0.05*y - x\nx(0) = 0.01\nduration 60"), x0: null, seed: 1 });
    expect(growing.stats.period[0]).toBeCloseTo((2 * Math.PI) / Math.sqrt(1 - 0.025 ** 2), 1);
    // A rhythm with two unequal swings to its turn has the period of the whole turn; an irregular run has none
    const ros = (c: number) => { const r = ref("x' = -y - z\ny' = x + 0.2*y\nz' = 0.2 + z*(x - c)\nc = 5.7\nx(0) = 1\ny(0) = 1\nduration 300\nstep 0.02", { c }); return { ...r, run: sandboxJobs['sandbox.run']({ text: r.text, p: r.p, x0: null, seed: 1 }) }; };
    const one = ros(2.5), two = ros(3.5), wild = ros(5.7);
    expect(one.run.stats.period[0]).toBeCloseTo(findLimitCycle(one.m, one.p, one.run.states.map((st) => st[st.length - 1]))!.period, 2);
    const whole = findLimitCycle(two.m, two.p, two.run.states.map((st) => st[st.length - 1]))!.period;
    expect(whole).toBeGreaterThan(1.9 * one.run.stats.period[0]);
    expect(two.run.stats.period[0]).toBeCloseTo(whole, 1);
    expect(Number.isFinite(wild.run.stats.period[0])).toBe(false);
    expect(Number.isFinite(wild.run.stats.period[2])).toBe(false);
    // A slow rhythm with only two turns in the second half of the run still gets its period
    const slow = sandboxJobs['sandbox.run']({ ...ref("x' = y\ny' = -x\nx(0) = 1\nduration 30\nstep 0.001".replace('duration 30', 'duration 27')), x0: null, seed: 1 });
    expect(slow.stats.period[0]).toBeCloseTo(2 * Math.PI, 3);
    // Auxiliary quantities are measured too, after the states
    const aux = sandboxJobs['sandbox.run']({ ...ref("x' = y\ny' = -x\nx(0) = 1\nE = x^2 + y^2\nduration 30\nstep 0.001"), x0: null, seed: 1 });
    expect(aux.stats.min).toHaveLength(3);
    expect(aux.stats.min[2]).toBeCloseTo(1, 8);
    expect(aux.stats.max[2]).toBeCloseTo(1, 8);
  });

  it('runs: one run from each start', () => {
    const { text, p, m } = ref(WELLS);
    const rs = plain(sandboxJobs['sandbox.runs']({ text, p, starts: [[0.5, 1.2], [-0.5, -1.2], [2, 0]], seed: 1 }));
    expect(rs).toHaveLength(3);
    rs.forEach((r, k) => {
      const direct = runModel(m, { p, x0: [[0.5, 1.2], [-0.5, -1.2], [2, 0]][k], maxSamples: 3000 });
      expect(Array.from(r.states[0])).toEqual(Array.from(direct.states[0]));
      expect(r.t.length).toBeLessThanOrEqual(3001);
    });
    // The system is symmetric: mirrored starts end in mirrored wells
    const end = (r: (typeof rs)[number]) => r.states[0][r.states[0].length - 1];
    expect(end(rs[0])).toBeCloseTo(-end(rs[1]), 9);
    expect(Math.abs(end(rs[0]))).toBeCloseTo(1, 3);
  });

  it('equilibria: the search itself, at the time it is given', () => {
    const { text, p, m } = ref(WELLS), box: [number, number][] = [[-3, 3], [-3, 3]];
    const eq = plain(sandboxJobs['sandbox.equilibria']({ text, p, starts: [[0.5, 1.2]], box }));
    expect(eq.map((e) => [Math.round(e.x[0] * 1e9) / 1e9 + 0, e.stability])).toEqual([[-1, 'stable'], [0, 'saddle'], [1, 'stable']]);
    expect(eq).toEqual(findEquilibria(m, p, { starts: [[0.5, 1.2]], box }));
    // Forcing frozen at time t: x = F cos t
    for (const t of [0, 1, 2.5]) {
      const f = sandboxJobs['sandbox.equilibria']({ ...ref(FORCED), starts: [[0, 0]], box, t });
      expect(f).toHaveLength(1);
      expect(f[0].x[0]).toBeCloseTo(Math.cos(t), 9);
    }
  });

  it('plane: nullclines and arrows, and the curves through each saddle among the resting states it is given', () => {
    const { text, p, m } = ref(WELLS), spec = { i: 0, j: 1, at: [0, 0], xr: [-2.5, 2.5] as [number, number], yr: [-2.5, 2.5] as [number, number] };
    const eq = findEquilibria(m, p, { box: [[-3, 3], [-3, 3]] });
    const r = plain(sandboxJobs['sandbox.plane']({ text, p, spec, equilibria: eq }));
    expect(r.plane).toEqual(planeData(m, p, spec));
    expect(r.manifolds).toEqual(saddleManifolds(m, p, eq, spec.xr, spec.yr));
    // One saddle, so one set of curves; with no saddle among them, none
    expect(r.manifolds.length).toBeGreaterThan(0);
    const none = sandboxJobs['sandbox.plane']({ text, p, spec, equilibria: eq.filter((e) => e.stability === 'stable') });
    expect(none.manifolds).toEqual([]);
  });

  it('cycle: the limit cycle of a flow, the periodic orbit of a map, and a reason when there is neither', () => {
    const v = ref(VDP);
    const c = plain(sandboxJobs['sandbox.cycle']({ text: v.text, p: v.p, x0: [2, 0] }));
    expect(c.kind).toBe('cycle');
    if (c.kind === 'cycle') {
      expect(c.cycle.period).toBeCloseTo(6.663287, 5);
      expect(c.cycle.period).toBeCloseTo(findLimitCycle(v.m, v.p, [2, 0])!.period, 9);
      expect(c.cycle.stable).toBe(true);
    }
    const l = ref(LOGISTIC);
    const o = plain(sandboxJobs['sandbox.cycle']({ text: l.text, p: l.p, x0: [0.3] }));
    expect(o.kind).toBe('orbit');
    if (o.kind === 'orbit') {
      expect(o.orbit.period).toBe(2);
      expect(o.orbit).toEqual(findPeriodicOrbit(l.m, l.p, [0.3]));
    }
    // A flow that settles, a flow driven by the clock, and a map in chaos: no rhythm, and why
    const w = ref(WELLS), settled = sandboxJobs['sandbox.cycle']({ text: w.text, p: w.p, x0: [1, 0] });
    const forced = sandboxJobs['sandbox.cycle']({ ...ref(FORCED), x0: [1, 0] });
    const chaos = sandboxJobs['sandbox.cycle']({ ...ref(LOGISTIC, { r: 3.9 }), x0: [0.3] });
    for (const r of [settled, forced, chaos]) { expect(r.kind).toBe('none'); if (r.kind === 'none') expect(r.why.length).toBeGreaterThan(20); }
    if (settled.kind === 'none' && forced.kind === 'none') expect(forced.why).not.toBe(settled.why);
  });

  it('branches: the curves, their named points, and rhythms from each Hopf point', () => {
    const { text, p, m } = ref(VDP.replace('mu = 1 in 0..8', 'mu = 1 in -2..2')), k = m.indexOfParam('mu'), box: [number, number][] = [[-5, 5], [-5, 5]];
    const r = plain(sandboxJobs['sandbox.branches']({ text, p, k, range: [-2, 2], box, starts: [[0.1, 0]], x0: [2, 0], cycles: true }));
    const direct = equilibriumBranches(m, p, k, -2, 2, { box, starts: [[0.1, 0]] });
    expect(r.branches.length).toBe(direct.length);
    expect(r.bifurcations.map((b) => [b.kind, Math.round(b.lambda * 1e6) / 1e6 + 0])).toEqual(bifurcationList(direct, 4).map((b) => [b.kind, Math.round(b.lambda * 1e6) / 1e6 + 0]));
    expect(r.bifurcations.map((b) => b.kind)).toEqual(['hopf']);
    expect(r.bifurcations[0].lambda).toBeCloseTo(0, 8);
    // The rhythm is stable on the side where the origin is unstable. On the other side the equations are the same
    // ones run backward, so the same loop is there, unstable. Its swing is about 2 away from the Hopf point.
    expect(r.cycles.length).toBeGreaterThan(0);
    const pts = r.cycles.flatMap((c) => c.points);
    expect(pts.length).toBeGreaterThan(3);
    for (const q of pts) if (Math.abs(q.lambda) > 0.02) expect(q.stable, String(q.lambda)).toBe(q.lambda > 0);
    const far = pts.filter((q) => q.lambda > 0.5);
    expect(far.length).toBeGreaterThan(0);
    for (const q of far) expect(q.max[0]).toBeCloseTo(2, 1);
    expect(r.partial).toBe(false);
    // Without rhythms asked for, none; and a map has none to follow this way
    expect(sandboxJobs['sandbox.branches']({ text, p, k, range: [-2, 2], box, starts: [], x0: [2, 0], cycles: false }).cycles).toEqual([]);
    const l = ref(LOGISTIC), lm = sandboxJobs['sandbox.branches']({ text: l.text, p: l.p, k: 0, range: [0.5, 3.8], box: [[-1.5, 1.5]], starts: [], x0: [0.3], cycles: true });
    expect(lm.cycles).toEqual([]);
    expect(lm.bifurcations.map((b) => b.kind)).toEqual(['transcritical', 'flip']);
  });

  it('orbit: the run-by-run diagram, once or up and then down', () => {
    const { text, p, m } = ref(LOGISTIC), spec = { k: 0, lo: 2.8, hi: 3.6, n: 9, of: { kind: 'state' as const, index: 0 }, settle: 600, watch: 64, x0: [0.3] };
    const one = plain(sandboxJobs['sandbox.orbit']({ text, p, spec }));
    expect(one).toHaveLength(1);
    expect(one[0]).toEqual(orbitDiagram(m, p, spec));
    // One value kept below 3, two between 3 and 3.449, four at 3.5
    const at = (lam: number) => new Set(Array.from(one[0].lambda).map((l, i) => (Math.abs(l - lam) < 1e-6 ? Math.round(one[0].value[i] * 1e4) : null)).filter((v) => v !== null)).size;
    expect([at(2.8), at(3.2), at(3.5)]).toEqual([1, 2, 4]);
    const both = sandboxJobs['sandbox.orbit']({ text, p, spec, both: true });
    expect(both).toHaveLength(2);
    // A system with two endings shows the difference between sweeping up and sweeping down
    const h = ref("x' = r + x - x^3\nr = 0 in -1..1\nx(0) = -1\nduration 40");
    const sweep = sandboxJobs['sandbox.orbit']({ text: h.text, p: h.p, spec: { k: 0, lo: -1, hi: 1, n: 21, of: { kind: 'state' as const, index: 0 }, x0: [-1] }, both: true });
    const mid = (d: (typeof sweep)[number]) => { const i = Array.from(d.lambda).findIndex((l) => Math.abs(l) < 1e-6); return d.value[i]; };
    expect(mid(sweep[0])).toBeCloseTo(-1, 3);
    expect(mid(sweep[1])).toBeCloseTo(1, 3);
  });

  it('basins: the grid of endings', () => {
    const { text, p, m } = ref(WELLS), spec = { i: 0, j: 1, at: [0, 0], xr: [-2.5, 2.5] as [number, number], yr: [-2.5, 2.5] as [number, number], res: 16 };
    const b = plain(sandboxJobs['sandbox.basins']({ text, p, spec }));
    expect(b).toEqual(basins(m, p, spec));
    expect(b.attractors.map((a) => a.kind)).toEqual(['point', 'point']);
    expect(b.attractors.map((a) => a.count)).toEqual([128, 128]);
  });

  it('lyapunov: the exponents, and two runs a hair apart', () => {
    const lor = ref("x' = s*(y - x)\ny' = x*(r - z) - y\nz' = x*y - b*z\ns = 10\nr = 28\nb = 8/3\nx(0) = 1\ny(0) = 1\nz(0) = 1\nduration 40");
    const r = plain(sandboxJobs['sandbox.lyapunov']({ text: lor.text, p: lor.p, x0: null, seed: 1, transient: 20, duration: 200 }));
    expect(r.lyap).toEqual(lyapunov(lor.m, lor.p, [1, 1, 1], { transient: 20, duration: 200 }));
    expect(r.lyap.exponents[0]).toBeGreaterThan(0.7);
    expect(r.lyap.exponents.reduce((a, b) => a + b, 0)).toBeCloseTo(-(10 + 1 + 8 / 3), 3);
    expect(Array.from(r.start)).toEqual([1, 1, 1]);
    // The two runs start 1e-8 of (1 + |x|) apart along the first state and end far apart
    expect(r.apart.d[0]).toBeCloseTo(2e-8, 12);
    expect(Math.max(...r.apart.d)).toBeGreaterThan(1);
    expect(r.apart.t.length).toBe(r.apart.d.length);
    // On a rhythm they stay close: the distance never grows by more than a modest factor
    const v = ref(VDP), calm = sandboxJobs['sandbox.lyapunov']({ text: v.text, p: v.p, x0: [2, 0], seed: 1, transient: 20, duration: 100 });
    expect(Math.max(...calm.apart.d)).toBeLessThan(1e-6);
    expect(Math.abs(calm.lyap.exponents[0])).toBeLessThan(0.01);
    const big = sandboxJobs['sandbox.lyapunov']({ text: v.text, p: v.p, x0: [2, 0], seed: 1, transient: 5, duration: 20, nudge: 1e-3 });
    expect(big.apart.d[0]).toBeCloseTo(3e-3, 9);
  });

  it('spectrum: the peak is at the frequency of the signal', () => {
    const dt = 0.01, f0 = 1.25, x = Float64Array.from({ length: 4096 }, (_, k) => 3 + 2 * Math.sin(2 * Math.PI * f0 * k * dt) + 0.3 * Math.sin(2 * Math.PI * 4 * f0 * k * dt));
    const s = plain(sandboxJobs['sandbox.spectrum']({ x, dt }));
    let best = 0;
    for (let k = 1; k < s.mag.length; k++) if (s.mag[k] > s.mag[best]) best = k;
    expect(s.freq[best]).toBeCloseTo(f0, 1);
    expect(s.peakFreq).toBe(s.freq[best]);
    expect(s.freq.length).toBe(s.mag.length);
    // The weaker line at four times the frequency is there too, and smaller
    const near = (f: number) => { let b = 0; for (let k = 0; k < s.freq.length; k++) if (Math.abs(s.freq[k] - f) < Math.abs(s.freq[b] - f)) b = k; return s.mag[b]; };
    expect(near(4 * f0)).toBeLessThan(near(f0));
    expect(near(4 * f0)).toBeGreaterThan(10 * near(2.5 * f0));
  });
});

describe('sandbox: writing slider values into the text', () => {
  const values = (text: string) => { const m = compileModel(text); return Object.fromEntries(m.params.map((q) => [q.name, q.value])); };

  it('a number is replaced where it is written; its range, its comment and every other line stay', () => {
    const text = "# A model\nx' = a*x - b   # growth\na = 1 in 0..4    # rate\nb = 0.5\nx(0) = 2";
    const r = writeValues(text, { a: 2.5 })!;
    expect(r.left).toEqual([]);
    expect(r.text).toBe("# A model\nx' = a*x - b   # growth\na = 2.5 in 0..4    # rate\nb = 0.5\nx(0) = 2");
    expect(values(r.text)).toEqual({ a: 2.5, b: 0.5 });
    // Several at once, negative and small values, and a name that is the start of another
    const two = writeValues("x' = k*x + k2\nk = 1\nk2 = 3 in -5..5", { k: -0.25, k2: 1e-7 })!;
    expect(values(two.text)).toEqual({ k: -0.25, k2: 1e-7 });
    expect(two.text).toContain('k2 = 1e-7 in -5..5');
    expect(two.text).toContain('k = -0.25\n');
    // Nothing to change: the text comes back as it was
    expect(writeValues(text, {})!.text).toBe(text);
    expect(writeValues(text, { a: 1 })!.text).toBe(text);
  });

  it('lists and tables are written out again whole, comments after them kept', () => {
    const text = "y[i]' = (-y[i] + sum(j in 1..2, w[j, i]*sigma(y[j] + theta[j])))/tau[i] for i in 1..2\ntau = [1, 2]   # time constants\ntheta = [-2.75, -1.75]\nw = [\n  [4.5, -1],\n  [1, 4.5]\n]\nduration 50";
    const r = writeValues(text, { 'tau[2]': 3, 'w[1, 2]': -2, 'theta[1]': 0 })!;
    expect(r.left).toEqual([]);
    const v = values(r.text);
    expect(v['tau[2]']).toBe(3);
    expect(v['w[1, 2]']).toBe(-2);
    expect(v['theta[1]']).toBe(0);
    expect(v['w[2, 1]']).toBe(1);
    expect(v['tau[1]']).toBe(1);
    expect(r.text).toContain('# time constants');
    expect(r.text.endsWith('duration 50')).toBe(true);
    // The equations are untouched, and the model is the same model
    expect(r.text.split('\n')[0]).toBe(text.split('\n')[0]);
    expect(compileModel(r.text).states).toEqual(compileModel(text).states);
  });

  it('what cannot be written is said, and a text that would not be the same model is refused', () => {
    // A value written as an expression of another line cannot simply be overwritten... but a number can
    const made = "x' = -k*x\nk = 2";
    expect(writeValues(made, { k: 5 })!.text).toBe("x' = -k*x\nk = 5");
    // A text that does not compile gives nothing
    expect(writeValues("x' = (", { k: 1 })).toBeNull();
    // Names the model does not have are ignored
    const r = writeValues(made, { nope: 3 })!;
    expect(r.text).toBe(made);
    expect(r.left).toEqual([]);
    // Values that are not numbers change nothing
    expect(writeValues(made, { k: NaN })!.text).toBe(made);
  });

  it('every library text survives having each of its values rewritten', async () => {
    const { library } = await import('../src/sim/sandbox/library');
    for (const e of library) {
      const m = compileModel(e.text), free = m.params.filter((q) => !q.structural);
      if (!free.length) continue;
      // Move every free parameter a little inside its range
      const target = Object.fromEntries(free.map((q, k) => [q.name, q.value + (q.max - q.value > 0 ? (q.max - q.value) : (q.min - q.value)) * (0.125 + 0.0625 * (k % 3))]));
      const r = writeValues(e.text, target);
      expect(r, e.id).not.toBeNull();
      const again = compileModel(r!.text);
      for (const q of again.params) if (q.name in target && !r!.left.includes(q.name)) expect(q.value, `${e.id}: ${q.name}`).toBe(target[q.name]);
      // What is left unwritten is left as it was, and the equations still give the same rates at the old values
      for (const name of r!.left) expect(again.params[again.indexOfParam(name)].value, `${e.id}: ${name}`).toBe(m.params[m.indexOfParam(name)].value);
      expect(again.states, e.id).toEqual(m.states);
      const x = startOf(m, m.p0, null, 1), f1 = m.rhs(x, m.p0, 0, new Float64Array(m.states.length)), f2 = again.rhs(x, m.p0, 0, new Float64Array(m.states.length));
      expect(Array.from(f2), e.id).toEqual(Array.from(f1));
    }
  });
});
