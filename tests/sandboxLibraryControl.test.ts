// The control tasks of the sandbox's library. The entries built on this site's bodies (cart and pole, pendulum,
// one-legged walker) are run beside the site's own classes from the same start, step for step; the others are
// checked against closed forms or an independent implementation; and every statement an entry makes is checked.

import { describe, expect, it } from 'vitest';
import { beerCpg, chielCpg } from '../src/sim/agents/legged';
import { defaultBody } from '../src/sim/agents/legged/body';
import { defaultRun, simulateWalker } from '../src/sim/agents/legged/walker';
import { decodeReuse, PendulumBody, PoleBody, reuseStarts, runReuse, type ReuseBody } from '../src/sim/agents/minimal/reuse';
import presets from '../src/sim/agents/minimal/reusePresets.json';
import type { CTRNNParams } from '../src/sim/core/ctrnn';
import { bifurcationList, classify, equilibriumBranches, findEquilibria } from '../src/sim/sandbox/equilibria';
import { controlEntries, POLE_GAINS, POLE_PRESET, poleNetworkText, walkerText } from '../src/sim/sandbox/library/control';
import { compileModel, type Model } from '../src/sim/sandbox/model';
import { basins } from '../src/sim/sandbox/portrait';
import { runModel, type Run } from '../src/sim/sandbox/run';
import { explorableById } from '../src/ui/explore/catalog';
import { labById } from '../src/ui/labs/catalog';

const entry = (id: string) => controlEntries.find((e) => e.id === id)!;
const model = (id: string) => compileModel(entry(id).text);
const withP = (m: Model, set: Record<string, number>) => {
  const p = Float64Array.from(m.p0);
  for (const [k, v] of Object.entries(set)) { expect(m.indexOfParam(k), k).toBeGreaterThanOrEqual(0); p[m.indexOfParam(k)] = v; }
  return p;
};
const state = (m: Model, run: Run, name: string) => { expect(m.indexOfState(name), name).toBeGreaterThanOrEqual(0); return run.states[m.indexOfState(name)]; };
const aux = (m: Model, run: Run, name: string) => { expect(m.aux.indexOf(name), name).toBeGreaterThanOrEqual(0); return run.aux[m.aux.indexOf(name)]; };
/** Difference relative to the size of the site's value. */
const rel = (a: number, b: number) => Math.abs(a - b) / (1 + Math.abs(b));
const maxAbs = (a: ArrayLike<number>) => { let w = 0; for (let i = 0; i < a.length; i++) w = Math.max(w, Math.abs(a[i])); return w; };
const signChanges = (a: ArrayLike<number>, upTo = a.length) => { let n = 0; for (let k = 1; k < upTo; k++) if (Math.sign(a[k]) !== Math.sign(a[k - 1])) n++; return n; };
const peaks = (y: ArrayLike<number>) => { const out: number[] = []; for (let k = 1; k < y.length - 1; k++) if (y[k] > y[k - 1] && y[k] >= y[k + 1]) out.push(y[k]); return out; };
const LIMIT = (12 * Math.PI) / 180;

/** The site's cart and pole pushed by `force(body)` at each step, against a sandbox run from the same start: the
 *  largest difference in x, v, angle and omega over the run (up to where the sandbox run stopped). */
function poleAgainstSite(run: Run, start: number[], force: (b: PoleBody) => number): number {
  const b = new PoleBody(start[2], start[3], start[0], start[1]), o = new Float64Array(5);
  let worst = 0;
  for (let k = 1; k < run.t.length; k++) {
    o[1] = force(b) / 10;
    b.act(o);
    worst = Math.max(worst, rel(run.states[0][k], b.x), rel(run.states[1][k], b.v), rel(run.states[2][k], b.angle), rel(run.states[3][k], b.omega));
  }
  return worst;
}

describe('sandbox library: control', () => {
  it('every entry compiles, runs, and opens with names the model has', () => {
    expect(new Set(controlEntries.map((e) => e.id)).size).toBe(controlEntries.length);
    expect(controlEntries.length).toBe(8);
    for (const e of controlEntries) {
      expect(e.group, e.id).toBe('control');
      expect(e.id, e.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      const m = compileModel(e.text);
      expect(m.title.length, e.id).toBeGreaterThan(3);
      const run = runModel(m);
      // The mountain car's run ends at its goal; every other run lasts its whole duration
      expect(run.end, e.id).toBe(e.id === 'mountain-car' ? 'stop' : 'end');
      expect(Array.from(run.final).every(Number.isFinite), e.id).toBe(true);
      const names = new Set([...m.states, ...m.aux]);
      for (const k of ['x', 'y', 'of'] as const) if (e.open?.[k]) expect(names.has(e.open[k]!), `${e.id} ${k}`).toBe(true);
      for (const s of e.open?.series ?? []) expect(names.has(s), `${e.id} ${s}`).toBe(true);
      if (e.open?.param) expect(m.indexOfParam(e.open.param), e.id).toBeGreaterThanOrEqual(0);
      expect(e.tryIt.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.tryIt.length, e.id).toBeLessThanOrEqual(4);
      // From this site (and then the page exists), or from somewhere else (and then it says where)
      expect(Boolean(e.from) !== Boolean(e.source), e.id).toBe(true);
      if (e.from) expect(e.from.kind === 'lab' ? Boolean(labById(e.from.id)) : explorableById.has(e.from.id), e.id).toBe(true);
    }
  });

  it('cart-pole-free: the site’s cart and pole step for step; the pole falls; Euler adds energy and RK4 does not', () => {
    const m = model('cart-pole-free');
    expect(m.settings).toEqual({ method: 'euler', step: 0.05, duration: 10 });
    // Several starts (x, v, angle, omega), with no force and with a constant one, for the site's 200 steps
    for (const start of [[0, 0, 0.05, 0], [0.01, -0.02, -0.05, 0.05], [-0.05, 0.05, 0.02, -0.03], [0, 0, 0.2, 0]])
      for (const F of [0, 3]) {
        const run = runModel(m, { p: withP(m, { F }), x0: start });
        expect(run.t.length).toBe(201);
        expect(poleAgainstSite(run, start, () => F)).toBeLessThan(1e-9);
      }
    // The comparison can fail: the same model run by RK4 is a different trajectory
    const start = [0, 0, 0.05, 0];
    expect(poleAgainstSite(runModel(m, { x0: start, method: 'rk4' }), start, () => 0)).toBeGreaterThan(1e-2);

    // It falls: past the site's 12 degrees at t = 0.6, and all the way round
    const run = runModel(m), angle = state(m, run, 'angle');
    const fell = Array.from(angle).findIndex((a) => Math.abs(a) > LIMIT);
    expect(run.t[fell]).toBeCloseTo(0.6, 9);
    expect(maxAbs(angle)).toBeGreaterThan(4 * Math.PI);
    const stopped = runModel(compileModel(`${entry('cart-pole-free').text}\nstop when abs(angle) > 12*pi/180\n`));
    expect(stopped.end).toBe('stop');
    expect(stopped.tFinal).toBeCloseTo(0.6, 9);

    // Energy: 0.49 at the start; Euler's steps of 0.05 raise it to 2.4, RK4 at 0.01 keeps it to six digits
    const E = aux(m, run, 'E');
    expect(E[0]).toBeCloseTo(0.489, 3);
    expect(E[E.length - 1]).toBeGreaterThan(2.3);
    expect(E[E.length - 1]).toBeLessThan(2.45);
    const fine = runModel(m, { method: 'rk4', step: 0.01 }), E4 = aux(m, fine, 'E'), a4 = state(m, fine, 'angle');
    expect((Math.max(...E4) - Math.min(...E4)) / E4[0]).toBeLessThan(1e-6);
    // ... so the pole swings between its start and the same height on the other side, and never goes over
    expect(Math.min(...a4)).toBeCloseTo(0.05, 9);
    expect(Math.max(...a4)).toBeGreaterThan(2 * Math.PI - 0.0501);
    expect(Math.max(...a4)).toBeLessThan(2 * Math.PI - 0.05 + 1e-6);
  });

  it('cart-pole-feedback: the site’s body under the linear rule; upright is stable for the equation and for its Euler steps', () => {
    const m = model('cart-pole-feedback'), k = ['k1', 'k2', 'k3', 'k4'].map((n) => m.p0[m.indexOfParam(n)]);
    expect(k).toEqual([...POLE_GAINS]);
    const F = (b: PoleBody) => Math.max(-10, Math.min(10, k[0] * b.x + k[1] * b.v + k[2] * b.angle + k[3] * b.omega));
    // Starts that are saved (600 steps each) and one that is lost with the force at its limit (compared up to the stop)
    let clipped = false;
    for (const start of [[0, 0, 0.1, 0], [0.3, -0.2, 0.15, 0.5], [-1, 0.5, -0.2, 1], [0, 0, 0, 1.5]]) {
      const run = runModel(m, { x0: start });
      expect(poleAgainstSite(run, start, F)).toBeLessThan(1e-9);
      expect(run.end).toBe(start[3] === 1.5 ? 'stop' : 'end');
      if (maxAbs(aux(m, run, 'F')) === 10) clipped = true;
    }
    expect(clipped).toBe(true);

    // Upright: stable as a flow, and every eigenvalue's Euler multiplier 1 + h lambda inside the unit circle
    const up = classify(m, m.p0, new Float64Array(4));
    expect(up.stability).toBe('stable');
    expect(up.eigenvalues.map((e) => [Math.round(e.re * 100) / 100, Math.round(Math.abs(e.im) * 100) / 100])).toEqual([[-2.19, 2.41], [-2.19, 2.41], [-1.47, 0.74], [-1.47, 0.74]]);
    for (const e of up.eigenvalues) expect(Math.hypot(1 + 0.05 * e.re, 0.05 * e.im)).toBeLessThan(0.95);
    // What the table of equilibria shows: upright, and at most the pole hanging down far along the track
    const eq = findEquilibria(m);
    expect(eq.filter((e) => e.stability === 'stable').map((e) => maxAbs(e.x) < 1e-9)).toEqual([true]);
    for (const e of eq) if (maxAbs(e.x) > 1e-9) { expect(Math.cos(e.x[2])).toBeCloseTo(-1, 9); expect(Math.abs(e.x[0])).toBeGreaterThan(40); }

    // The run as it opens: the cart drives under the pole (to 0.26) and both come back
    const run = runModel(m), x = state(m, run, 'x');
    expect(Math.max(...x)).toBeCloseTo(0.2625, 3);
    expect(Math.min(...x)).toBeGreaterThan(-0.01);
    expect(maxAbs(run.final)).toBeLessThan(1e-12);
  });

  it('cart-pole-feedback: the basin of upright is a slanted band between the site’s limits', () => {
    const m = model('cart-pole-feedback'), o = entry('cart-pole-feedback').open!, res = 24;
    expect([o.x, o.y]).toEqual(['angle', 'omega']);
    const b = basins(m, m.p0, { i: m.indexOfState('angle'), j: m.indexOfState('omega'), at: [0, 0, 0, 0], xr: o.xr!, yr: o.yr!, res });
    // One attractor, at rest upright; the other starts are stopped at a limit
    expect(b.attractors.length).toBe(1);
    expect(b.attractors[0].kind).toBe('point');
    expect(Math.max(maxAbs(b.attractors[0].lo), maxAbs(b.attractors[0].hi))).toBeLessThan(1e-9);
    expect(b.escaped / (res * res)).toBeGreaterThan(0.3);
    expect(b.escaped / (res * res)).toBeLessThan(0.6);
    // Slanted: leaning one way and turning the same way is lost, leaning one way and turning back is saved
    const cell = (angle: number, omega: number) => b.cls[Math.floor(((omega - o.yr![0]) / (o.yr![1] - o.yr![0])) * res) * res + Math.floor(((angle - o.xr![0]) / (o.xr![1] - o.xr![0])) * res)];
    expect([cell(0.15, 1.5), cell(-0.15, -1.5), cell(0.15, -1), cell(-0.15, 1), cell(0, 0.1)]).toEqual([-1, -1, 0, 0, 0]);
    // The two starts the entry names
    const saved = runModel(m, { x0: [0, 0, 0.2, -1] }), lost = runModel(m, { x0: [0, 0, 0.15, 1] });
    expect(saved.end).toBe('end');
    expect(maxAbs(saved.final)).toBeLessThan(1e-9);
    expect([lost.end, lost.steps]).toEqual(['stop', 2]);
  });

  it('cart-pole-feedback: lowering the gain on the lean ends in a Hopf bifurcation, sooner for the Euler steps', () => {
    const m = model('cart-pole-feedback'), o = entry('cart-pole-feedback').open!;
    expect(o.param).toBe('k3');
    // As the view looks for them (anywhere), and then near upright only
    const all = bifurcationList(equilibriumBranches(m, m.p0, m.indexOfParam('k3'), o.range![0], o.range![1]), 60);
    const list = bifurcationList(equilibriumBranches(m, m.p0, m.indexOfParam('k3'), o.range![0], o.range![1], { box: [[-3, 3], [-1, 1], [-0.3, 0.3], [-1, 1]] }), 60);
    expect(list.map((b) => b.kind)).toEqual(['hopf']);
    expect(list[0].lambda).toBeCloseTo(19.4647, 3);
    expect(list[0].period).toBeCloseTo(2.59, 2);
    expect(maxAbs(list[0].x)).toBeLessThan(1e-9);
    // The wider search adds the same point a full turn round, and the pole hanging down with a Hopf point at 13.2
    expect(all.some((b) => maxAbs(b.x) < 1e-9)).toBe(true);
    expect(all.some((b) => Math.cos(b.x[2]) < 0)).toBe(true);
    for (const b of all) {
      expect(b.kind).toBe('hopf');
      expect(Math.abs(Math.cos(b.x[2]))).toBeCloseTo(1, 9);
      expect(b.lambda).toBeCloseTo(Math.cos(b.x[2]) > 0 ? 19.4647 : 13.2144, 3);
    }
    // The same boundary for the Euler map of step 0.05: the largest |1 + h lambda| crosses 1 at k3 = 20.9
    const mult = (k3: number) => Math.max(...classify(m, withP(m, { k3 }), new Float64Array(4)).eigenvalues.map((e) => Math.hypot(1 + 0.05 * e.re, 0.05 * e.im)));
    let lo = 19.5, hi = 30;
    for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (mult(mid) > 1) lo = mid; else hi = mid; }
    expect(hi).toBeCloseTo(20.89, 2);
    // Between the two, at k3 = 20: Euler falls at t = 6.2, RK4 stays up and settles
    const p = withP(m, { k3: 20 }), euler = runModel(m, { p }), rk4 = runModel(m, { p, method: 'rk4', duration: 300 });
    expect([euler.end, euler.stopLine]).toEqual(['stop', m.stops[1].line]);
    expect(euler.tFinal).toBeCloseTo(6.2, 9);
    expect(rk4.end).toBe('end');
    expect(maxAbs(rk4.final)).toBeLessThan(1e-6);
    expect(runModel(m, { p, method: 'rk4' }).end).toBe('end');
    // Below the Hopf point the pole wobbles its way out, even when integrated well: it swings through upright eight times or more before it passes 12 degrees
    const below = runModel(m, { p: withP(m, { k3: 19 }), method: 'rk4', step: 0.01, duration: 200 });
    expect([below.end, below.stopLine]).toEqual(['stop', m.stops[1].line]);
    expect(signChanges(state(m, below, 'angle'))).toBeGreaterThanOrEqual(8);
    // Above the Euler boundary, the site's own steps hold it
    expect(runModel(m, { p: withP(m, { k3: 22 }), duration: 300 }).end).toBe('end');
  });

  it('cart-pole-evolved: the site’s network and body, step for step over every start the site tests', () => {
    const nets = presets as { genes: number[] }[], net = decodeReuse(nets[POLE_PRESET].genes), m = model('cart-pole-evolved');
    expect(entry('cart-pole-evolved').text).toBe(poleNetworkText(net));
    expect(m.settings).toEqual({ method: 'euler', step: 0.05, duration: 10 });
    const against = (other: typeof net, start: readonly [number, number, number?, number?]) => {
      const run = runModel(m, { x0: [start[2] ?? 0, start[3] ?? 0, start[0], start[1]] }), F = aux(m, run, 'F');
      expect(run.t.length).toBe(201);
      let worst = 0;
      runReuse(other, 'pole', start, null, (_, body: ReuseBody, k) => {
        const b = body as PoleBody;
        worst = Math.max(worst, rel(run.states[0][k + 1], b.x), rel(run.states[1][k + 1], b.v), rel(run.states[2][k + 1], b.angle), rel(run.states[3][k + 1], b.omega), rel(F[k], b.force));
      });
      return worst;
    };
    // Angle and rate at -0.05, 0, 0.05 with the cart at rest at the center, and then with the cart at ±0.05 moving at ±0.05
    const starts = [...reuseStarts('pole', 3), ...reuseStarts('pole', 3, true)];
    expect(starts.length).toBe(45);
    for (const s of starts) expect(against(net, s)).toBeLessThan(1e-9);
    // Another of the site's networks does something else: the text holds this one
    expect(against(decodeReuse(nets[POLE_PRESET + 1].genes), [0.05, 0])).toBeGreaterThan(1e-3);
    // The builder is right for the other networks too
    const other = decodeReuse(nets[4].genes), m4 = compileModel(poleNetworkText(other)), run4 = runModel(m4, { x0: [0, 0, 0.05, -0.05] });
    let worst = 0;
    runReuse(other, 'pole', [0.05, -0.05], null, (_, body, k) => { worst = Math.max(worst, rel(run4.states[2][k + 1], (body as PoleBody).angle), rel(run4.states[0][k + 1], (body as PoleBody).x)); });
    expect(worst).toBeLessThan(1e-9);
  });

  it('cart-pole-evolved: full force nearly all the time, a cart that wanders, and the linear rule in its place', () => {
    const e = entry('cart-pole-evolved'), m = compileModel(e.text), run = runModel(m), F = aux(m, run, 'F');
    expect(run.end).toBe('end');
    expect(maxAbs(state(m, run, 'angle'))).toBeLessThan(0.051);
    expect(Math.min(...Array.from(F, Math.abs))).toBeGreaterThan(9);
    expect(signChanges(F)).toBeGreaterThan(100);
    expect(run.final[0]).toBeCloseTo(0.52, 2);
    // Over a longer run the cart leaves the track, from the start as written and from starts beside it
    expect(e.text).toContain('\nduration 10\n');
    const long = compileModel(e.text.replace('\nduration 10\n', '\nduration 300\n'));
    for (const d of [0, 1e-9, 1e-3, -0.02, 0.03]) {
      const r = runModel(long, { x0: [0, 0, 0.05 + d, 0] });
      expect([r.end, r.stopLine], String(d)).toEqual(['stop', long.stops[0].line]);
      expect(Math.abs(r.final[0])).toBeGreaterThan(2.4);
      expect(r.tFinal).toBeGreaterThan(20);
    }
    // The linear rule of the entry before, put in place of the network
    const rule = `F = clip(${POLE_GAINS[0]}*x + ${POLE_GAINS[1]}*v + ${POLE_GAINS[2]}*angle + ${POLE_GAINS[3]}*omega, -10, 10)`;
    expect(e.tryIt[2].text).toContain(rule);
    expect(e.text).toContain('\nF = 10*out\n');
    const lin = compileModel(e.text.replace('\nF = 10*out\n', `\n${rule}\n`)), r = runModel(lin);
    expect(r.end).toBe('end');
    expect(maxAbs(r.final)).toBeLessThan(1e-5);
    expect(maxAbs(aux(lin, r, 'F'))).toBeCloseTo(1.5, 9);
  });

  it('pendulum-swing-up: the site’s pendulum step for step under the torques of the run', () => {
    const m = model('pendulum-swing-up');
    expect(m.kind).toBe('map');
    expect(m.settings.step).toBe(m.p0[m.indexOfParam('h')]);
    let hitLimit = false;
    // From hanging, from the starts the site uses (angle within pi, rate within 1), and from a rate near the limit of 8
    for (const start of [[Math.PI, 0], [3, 0.5], [-2, -1], [0.3, 0], [1, 7.9], [-Math.PI, 1]]) {
      const run = runModel(m, { x0: start }), u = aux(m, run, 'u');
      expect(run.t.length).toBe(401);
      const b = new PendulumBody(start[0], start[1]), o = new Float64Array(5);
      let worst = 0;
      for (let k = 0; k + 1 < run.t.length; k++) {
        // The site's body takes its torque as 2 times an output
        o[0] = u[k] / 2;
        b.act(o);
        expect(b.torque).toBe(u[k]);
        worst = Math.max(worst, rel(run.states[0][k + 1], b.angle), rel(run.states[1][k + 1], b.omega));
      }
      expect(worst).toBeLessThan(1e-9);
      expect(maxAbs(u)).toBeLessThanOrEqual(2);
      if (maxAbs(run.states[1]) === 8) hitLimit = true;
    }
    expect(hitLimit).toBe(true);
  });

  it('pendulum-swing-up: pumps its way to the top and holds; every start ends upright', () => {
    const m = model('pendulum-swing-up');
    /** When it is upright and still for good, and how often it changed direction before that. */
    const settled = (run: Run) => {
      const a = run.states[0], w = run.states[1];
      let k = a.length - 1;
      while (k >= 0 && Math.abs(Math.sin(a[k] / 2)) < 0.01 && Math.abs(w[k]) < 0.01) k--;
      return { at: k + 1 < a.length ? run.t[k + 1] : Infinity, turns: signChanges(w, k + 2) };
    };
    const run = runModel(m), s = settled(run), E = aux(m, run, 'E');
    expect(s.at).toBeGreaterThan(4);
    expect(s.at).toBeLessThanOrEqual(4.5);
    expect(s.turns).toBe(4);
    expect(run.final[0]).toBeCloseTo(2 * Math.PI, 9);
    expect(Math.abs(run.final[1])).toBeLessThan(1e-9);
    expect(E[0]).toBeCloseTo(-30, 12);
    expect(Math.abs(E[E.length - 1])).toBeLessThan(1e-9);
    // A weaker motor takes more swings; a still weaker one gets to the top but cannot hold it there
    const weak = settled(runModel(m, { p: withP(m, { umax: 0.5 }) }));
    expect(weak.turns).toBe(11);
    expect(weak.at).toBeGreaterThan(10.5);
    expect(weak.at).toBeLessThan(11.5);
    const tooWeak = runModel(m, { p: withP(m, { umax: 0.25 }), duration: 400 }), late = Array.from(tooWeak.states[0].slice(-2000), Math.cos);
    expect(settled(tooWeak).at).toBe(Infinity);
    expect(Math.max(...late)).toBeGreaterThan(0.95);
    expect(Math.min(...late)).toBeLessThan(-0.9);

    // Basins over the window the entry opens with: three colors, all of them upright, a full turn apart
    const o = entry('pendulum-swing-up').open!;
    const b = basins(m, m.p0, { i: 0, j: 1, at: [0, 0], xr: o.xr!, yr: o.yr!, res: 32 });
    expect(b.escaped).toBe(0);
    expect(b.attractors.map((a) => a.kind)).toEqual(['point', 'point', 'point']);
    expect(b.attractors.map((a) => Math.round((a.lo[0] / (2 * Math.PI)) * 1e6) / 1e6 + 0).sort((p, q) => p - q)).toEqual([-1, 0, 1]);
    for (const a of b.attractors) { expect(maxAbs([a.lo[1], a.hi[1]])).toBeLessThan(1e-9); expect(a.count).toBeGreaterThan(100); }

    // Fixed points near the top: upright (stable) between the two leans the motor can just hold (saddles)
    const eq = findEquilibria(m, m.p0, { box: [[-1, 1], [-1, 1]] }), lean = Math.asin((3 * 2) / 15);
    expect(eq.map((e) => e.stability)).toEqual(['saddle', 'stable', 'saddle']);
    expect(eq[0].x[0]).toBeCloseTo(-lean, 9);
    expect(eq[2].x[0]).toBeCloseTo(lean, 9);
    expect(lean).toBeCloseTo(0.41, 2);
    for (const z of eq[1].eigenvalues) expect(Math.hypot(z.re, z.im)).toBeCloseTo(0.84, 2);
    // And the rows the table adds near hanging: 2.73 rad from upright
    expect(findEquilibria(m).some((e) => Math.abs(Math.abs(e.x[0]) - (Math.PI - lean)) < 1e-6)).toBe(true);
    expect(Math.PI - lean).toBeCloseTo(2.73, 2);
  });

  it('mountain-car: the standard benchmark; pumping reaches the goal, pushing toward it does not', () => {
    const m = model('mountain-car');
    expect(m.kind).toBe('map');
    // The benchmark's step written out here, with either policy
    const reference = (pump: boolean, power: number, steps: number) => {
      const xs = [-0.5], vs = [0];
      let x = -0.5, v = 0;
      for (let k = 0; k < steps && x < 0.45; k++) {
        const u = pump && v < 0 ? -1 : 1;
        v = Math.min(0.07, Math.max(-0.07, v + power * u - 0.0025 * Math.cos(3 * x)));
        x = Math.min(0.6, Math.max(-1.2, x + v));
        if (x === -1.2 && v < 0) v = 0;
        xs.push(x); vs.push(v);
      }
      return { xs, vs };
    };
    const compare = (run: Run, ref: { xs: number[]; vs: number[] }) => {
      expect(run.t.length).toBe(ref.xs.length);
      let worst = 0;
      for (let k = 0; k < ref.xs.length; k++) worst = Math.max(worst, Math.abs(run.states[0][k] - ref.xs[k]), Math.abs(run.states[1][k] - ref.vs[k]));
      return worst;
    };
    const run = runModel(m);
    expect(compare(run, reference(true, 0.0015, 1000))).toBeLessThan(1e-12);
    expect([run.end, run.steps]).toEqual(['stop', 106]);
    expect(run.final[0]).toBeGreaterThanOrEqual(0.45);
    // On the way it climbs to -0.08, and rolls back to the wall on the other slope
    const xs = run.states[0], turns: number[] = [];
    for (let k = 1; k + 1 < xs.length; k++) if ((xs[k] - xs[k - 1]) * (xs[k + 1] - xs[k]) < 0) turns.push(xs[k]);
    expect(turns.length).toBe(2);
    expect(turns[0]).toBeCloseTo(-0.083, 3);
    expect(turns[1]).toBe(-1.2);

    // Always pushing toward the goal: rocks between -0.5 and -0.08 for 20000 steps
    const p0 = withP(m, { pump: 0 }), stuck = runModel(m, { p: p0, duration: 20000 });
    expect(compare(stuck, reference(false, 0.0015, 20000))).toBeLessThan(1e-9);
    expect(stuck.end).toBe('end');
    expect(Math.max(...stuck.states[0])).toBeCloseTo(-0.083, 3);
    expect(Math.min(...stuck.states[0])).toBeCloseTo(-0.5, 3);
    // A stronger engine can drive straight up: not at 0.0018, in 58 steps at 0.002
    expect(runModel(m, { p: withP(m, { pump: 0, power: 0.0018 }), duration: 20000 }).end).toBe('end');
    const strong = runModel(m, { p: withP(m, { pump: 0, power: 0.002 }) });
    expect([strong.end, strong.steps]).toEqual(['stop', 58]);

    // Basins: pushing toward the goal leaves an island of starts that never arrive; pumping leaves none
    const o = entry('mountain-car').open!, res = 24, spec = { i: 0, j: 1, at: [0, 0], xr: o.xr!, yr: o.yr!, res };
    const b0 = basins(m, p0, spec), b1 = basins(m, m.p0, spec);
    expect(b1.escaped).toBe(res * res);
    expect(b0.escaped).toBeGreaterThan(0.7 * res * res);
    expect(b0.escaped).toBeLessThan(res * res - 20);
    const cell = (x: number, v: number) => b0.cls[Math.floor(((v - o.yr![0]) / (o.yr![1] - o.yr![0])) * res) * res + Math.floor(((x - o.xr![0]) / (o.xr![1] - o.xr![0])) * res)];
    expect(cell(-0.5, 0.001)).toBeGreaterThanOrEqual(0);
    // The island lies inside the window: every start on its edge arrives
    for (let k = 0; k < res; k++) for (const c of [k, (res - 1) * res + k, k * res, k * res + res - 1]) expect(b0.cls[c]).toBe(-1);
  });

  it('bouncing-ball: flights shrink by the restitution, heights by its square, and the bounces end in finite time', () => {
    const m = model('bouncing-ball'), g = m.p0[m.indexOfParam('g')];
    for (const e of [0.8, 0.5]) {
      const run = runModel(m, { p: withP(m, { e }) }), times = run.events.map((ev) => ev.t);
      // The first fall takes sqrt(2/g); the bounce is seen at the end of the step in which it happens
      expect(times[0] - Math.sqrt(2 / g)).toBeGreaterThanOrEqual(0);
      expect(times[0] - Math.sqrt(2 / g)).toBeLessThan(0.001 + 1e-12);
      // Each flight is e times the one before (to the step that times them), while flights last a tenth of a time unit or more
      const flights = times.slice(1).map((t, i) => t - times[i]).filter((f) => f > 0.1);
      expect(flights.length).toBeGreaterThanOrEqual(e === 0.8 ? 9 : 3);
      expect(flights[0]).toBeCloseTo(2 * e * Math.sqrt(2 / g), 2);
      for (let i = 1; i < flights.length; i++) expect(Math.abs(flights[i] / flights[i - 1] - e)).toBeLessThan(0.012);
      // Each rise reaches e^2 of the last height: the bounce keeps the energy exactly
      const tops = peaks(run.states[0]).slice(0, 6);
      tops.forEach((h, i) => expect(h).toBeCloseTo(Math.pow(e, 2 * (i + 1)), 5));
      // All the flights together take sqrt(2/g) (1 + e)/(1 - e): 4.07 for e = 0.8. After that the ball lies still
      const zeno = (Math.sqrt(2 / g) * (1 + e)) / (1 - e);
      let last = 0;
      for (let k = 0; k < run.t.length; k++) if (run.states[0][k] > 1e-4) last = run.t[k];
      expect(last).toBeLessThan(zeno);
      expect(last).toBeGreaterThan(zeno - 0.1);
      expect(Array.from(run.final)).toEqual([0, 0]);
      expect(Math.min(...run.states[0])).toBeGreaterThanOrEqual(0);
      if (e === 0.8) expect(zeno).toBeCloseTo(4.07, 2);
    }
    // With e = 1 it comes back to its height every time
    const forever = runModel(m, { p: withP(m, { e: 1 }), duration: 50, maxSamples: 60000 }), tops = peaks(forever.states[0]);
    expect(tops.length).toBe(55);
    for (const h of tops) expect(h).toBeCloseTo(1, 5);
  });

  it('thermostat-hysteresis: a relay oscillator with the period of its two exponential approaches', () => {
    const m = model('thermostat-hysteresis'), h = m.settings.step;
    const cycle = (set: Record<string, number>, duration = 5) => {
      const p = withP(m, set), v = (n: string) => p[m.indexOfParam(n)];
      const run = runModel(m, { p, duration });
      const on = run.events.filter((e) => e.k === 0).map((e) => e.t), off = run.events.filter((e) => e.k === 1).map((e) => e.t);
      const hot = v('outside') + v('heater');
      const tOn = v('tau') * Math.log((hot - v('low')) / (hot - v('high'))), tOff = v('tau') * Math.log((v('high') - v('outside')) / (v('low') - v('outside')));
      return { run, on, off, tOn, tOff };
    };
    const c = cycle({});
    expect(c.tOn + c.tOff).toBeCloseTo(0.6684, 4);
    expect(c.on.length).toBeGreaterThanOrEqual(6);
    // Each switch is seen at the end of the step that crosses its threshold, so a period is at most a few steps long
    for (let i = 2; i < c.on.length; i++) {
      expect(c.on[i] - c.on[i - 1] - (c.tOn + c.tOff)).toBeGreaterThan(0);
      expect(c.on[i] - c.on[i - 1] - (c.tOn + c.tOff)).toBeLessThan(3.5 * h);
      expect(Math.abs(c.off[i - 1] - c.on[i - 1] - c.tOn)).toBeLessThan(2.5 * h);
    }
    expect(c.tOn / (c.tOn + c.tOff)).toBeCloseTo(0.6, 2);
    // Once warm it stays between the thresholds, to the overshoot of one step
    const T = Array.from(c.run.states[0]).filter((_, k) => c.run.t[k] > c.off[0]);
    expect(Math.min(...T)).toBeGreaterThan(19 - 0.01);
    expect(Math.min(...T)).toBeLessThan(19);
    expect(Math.max(...T)).toBeLessThan(21 + 0.01);
    expect(Math.max(...T)).toBeGreaterThan(21);
    // The heater's state only ever holds 0 or 1
    expect(new Set(c.run.states[1])).toEqual(new Set([0, 1]));
    // The same closed form with other numbers
    const d = cycle({ outside: 0, tau: 1, heater: 30, low: 18, high: 22 }, 8);
    expect(d.tOn + d.tOff).toBeGreaterThan(0.5);
    for (let i = 2; i < d.on.length; i++) expect(Math.abs(d.on[i] - d.on[i - 1] - (d.tOn + d.tOff))).toBeLessThan(3.5 * h);
    // A narrow band: ten times as many switches, and a room that stays within 0.11 of 20
    const narrow = cycle({ low: 19.9, high: 20.1 });
    expect(narrow.tOn + narrow.tOff).toBeCloseTo(0.0667, 4);
    expect(narrow.on.length / c.on.length).toBeGreaterThan(8);
    expect(narrow.on.length / c.on.length).toBeLessThan(11);
    for (let k = 0; k < narrow.run.t.length; k++) if (narrow.run.t[k] > narrow.off[0]) expect(Math.abs(narrow.run.states[0][k] - 20)).toBeLessThan(0.11);
    // A heater too weak to reach the upper threshold stays on; a warm day switches it off once
    const weak = cycle({ heater: 15 }, 30), warm = cycle({ outside: 25 }, 30);
    expect([weak.on.length, weak.off.length]).toEqual([1, 0]);
    expect(weak.run.final[0]).toBeCloseTo(20, 4);
    expect(weak.run.final[1]).toBe(1);
    expect([warm.on.length, warm.off.length]).toEqual([1, 1]);
    expect(warm.run.final[0]).toBeCloseTo(25, 4);
    expect(warm.run.final[1]).toBe(0);
  });

  /** A sandbox walker beside the site's, sample by sample: every body variable, the neurons' states and outputs. */
  function walkerAgainstSite(c: CTRNNParams, duration: number) {
    const rec = simulateWalker({ controller: 'cpg', circuit: c, sensorWeights: new Array(c.size).fill(0), body: { ...defaultBody } }, { ...defaultRun, duration });
    const m = compileModel(walkerText(c, defaultBody, defaultRun.dt, duration)), run = runModel(m);
    expect(run.t.length).toBe(rec.t.length);
    const pairs: [Float64Array, Float64Array][] = (['cx', 'vx', 'angle', 'omega', 'footX', 'footY'] as const).map((k) => [state(m, run, k), rec.channels[k]]);
    pairs.push([state(m, run, 'foot'), rec.channels.footState]);
    for (let i = 1; i <= c.size; i++) pairs.push([state(m, run, `y[${i}]`), rec.channels[`y${i}`]], [aux(m, run, `o[${i}]`), rec.channels[`o${i}`]]);
    let worst = 0;
    for (const [ours, theirs] of pairs) for (let k = 0; k < theirs.length; k++) worst = Math.max(worst, rel(ours[k], theirs[k]));
    return { m, run, rec, worst };
  }

  it('one-legged-walker: the site’s walker sample for sample, with the three-neuron circuit and with Beer’s five', () => {
    const three = walkerAgainstSite(chielCpg, 220);
    expect(entry('one-legged-walker').text).toBe(walkerText(chielCpg));
    expect(three.run.t.length).toBe(2202);
    expect(three.worst).toBeLessThan(1e-9);
    expect(three.run.final[three.m.indexOfState('cx')] / 220).toBeCloseTo(three.rec.summary.avgVelocity, 12);
    // The lab's default run: the average velocity pinned in tests/walker.test.ts
    const five = walkerAgainstSite(beerCpg, 200);
    expect(five.run.t.length).toBe(2002);
    expect(five.worst).toBeLessThan(1e-9);
    expect(five.run.final[five.m.indexOfState('cx')] / 200).toBeCloseTo(0.6148865077875117, 12);
    // The comparison can fail: a body with a slightly longer leg walks somewhere else
    const longer = runModel(three.m, { p: withP(three.m, { legLength: 15.1 }) });
    expect(Math.abs(longer.final[three.m.indexOfState('cx')] - three.rec.channels.cx[2201])).toBeGreaterThan(1e-3);
  });

  it('one-legged-walker: a step every 45.5 time units; a cut connection stops it; slower neurons halve its pace', () => {
    const m = model('one-legged-walker');
    const walk = (set: Record<string, number>) => {
      const run = runModel(m, { p: withP(m, set) }), foot = state(m, run, 'foot'), cx = state(m, run, 'cx');
      const downs: number[] = [], ups: number[] = [];
      let whileUp = 0;
      for (let k = 1; k < foot.length; k++) {
        if (foot[k] === 1 && foot[k - 1] === 0) downs.push(run.t[k]);
        if (foot[k] === 0 && foot[k - 1] === 1) ups.push(run.t[k]);
        if (foot[k] === 0) whileUp += cx[k] - cx[k - 1];
      }
      return { run, downs, ups, whileUp, cx: cx[cx.length - 1] };
    };
    const w = walk({});
    expect(w.downs.length).toBe(5);
    for (let i = 2; i < w.downs.length; i++) expect(Math.abs(w.downs[i] - w.downs[i - 1] - 45.5)).toBeLessThan(0.11);
    expect(w.cx).toBeCloseTo(121.9, 1);
    // The body moves while the foot is down and all but stands while the leg swings
    expect(w.whileUp).toBeLessThan(1);
    // Without the connection from the foot neuron to the forward-swing neuron the foot comes down once and stays
    const cut = walk({ 'w[1, 3]': 0 }), f = cut.run.final;
    expect(cut.downs.map((t) => Math.round(t * 10) / 10)).toEqual([12.9]);
    expect(cut.ups).toEqual([]);
    expect(cut.cx).toBeCloseTo(27.6, 1);
    expect(f[m.indexOfState('cx')] - f[m.indexOfState('footX')]).toBeGreaterThan(20);
    expect(f[m.indexOfState('vx')]).toBe(0);
    const cxs = state(m, cut.run, 'cx');
    expect(cxs[cxs.length - 1]).toBe(cxs[cxs.length - 500]);
    // Every time constant doubled: a step every 91, less than half the ground
    const slow = walk(Object.fromEntries([1, 2, 3].map((i) => [`tau[${i}]`, 2 * m.p0[m.indexOfParam(`tau[${i}]`)]])));
    expect(slow.downs.length).toBe(3);
    for (let i = 1; i < slow.downs.length; i++) expect(Math.abs(slow.downs[i] - slow.downs[i - 1] - 91)).toBeLessThan(1);
    expect(slow.cx).toBeLessThan(w.cx / 2);
    expect(slow.cx).toBeGreaterThan(w.cx / 3);
  });
});
