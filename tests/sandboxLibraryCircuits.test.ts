// The circuits of the sandbox's library: each entry against the site's own implementation of the same circuit (the
// same integrator and step, so the trajectories agree to rounding), the facts pinned elsewhere in these tests
// (Dynamica, the papers, the pages' claims), and every statement the entry makes about what will be seen.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CTRNN, type CTRNNParams } from '../src/sim/core/ctrnn';
import { RandomState } from '../src/sim/core/random';
import { beerCpg, chielCpg, leggedAgent } from '../src/sim/agents/legged';
import { applyModulation, CHIEL_CPG3, nmBase, nmSpeed } from '../src/sim/agents/legged/neuromod';
import { oscillatorAgent, runOutputs, simpleOscillator } from '../src/sim/agents/oscillator';
import { TsWorld, tsDist, type TsOptions } from '../src/sim/agents/timescale/body';
import { ADAPT_RADIUS, envCorner, UltrastableNet } from '../src/sim/agents/ultrastable/model';
import { paperFigure4 } from '../src/sim/agents/ultrastable/presets';
import { classifyTwoNeuron } from '../src/sim/analysis/biasMap';
import { findLimitCycle as siteLimitCycle } from '../src/sim/analysis/dynamics';
import { heldRhythms, LB, ONE_NEURON_THRESHOLD, PAIR_HP, PAIRS, PlasticCircuit, UB } from '../src/sim/analysis/homeorhythm';
import type { Complex } from '../src/sim/analysis/linalg';
import { equilibria1D, foldInputs } from '../src/sim/analysis/neuron1d';
import { evenSchedule, repeatKernel, runSeq } from '../src/sim/analysis/sequence';
import { pairTrace, tsPair, WORLD_START } from '../src/sim/analysis/timescale';
import { findLimitCycle, findPeriodicOrbit, followCycle, nontrivial } from '../src/sim/sandbox/cycles';
import { bifurcationList, classify, equilibriumBranches, findEquilibria } from '../src/sim/sandbox/equilibria';
import {
  circuitEntries, FOLD_RHYTHM, HOMEOSTATIC_DT, LONE_NEURON, MEMORY_NEURON, NEEDS_PAIR, TOGGLE, TOGGLE_GAP, TOGGLE_LEAD, ULTRASTABLE_ENV,
} from '../src/sim/sandbox/library/circuits';
import { compileModel, type Model } from '../src/sim/sandbox/model';
import { basins, orbitDiagram } from '../src/sim/sandbox/portrait';
import { runModel, type Run } from '../src/sim/sandbox/run';
import { explorables } from '../src/ui/explore/catalog';
import { DRIVEN_OSCILLATOR } from '../src/ui/explore/ctrnn/circuits';
import { labs } from '../src/ui/labs/catalog';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const dynamica: any = JSON.parse(readFileSync(new URL('./fixtures/dynamica.json', import.meta.url), 'utf8'));

const entry = (id: string) => circuitEntries.find((e) => e.id === id)!;
const model = (id: string) => compileModel(entry(id).text);
const withP = (m: Model, set: Record<string, number>) => {
  const p = Float64Array.from(m.p0);
  for (const [k, v] of Object.entries(set)) { expect(m.indexOfParam(k), k).toBeGreaterThanOrEqual(0); p[m.indexOfParam(k)] = v; }
  return p;
};
const abs = (c: Complex) => Math.hypot(c.re, c.im);
const FULL = 1e7;
/** Largest difference between two series, relative to their size. */
const worst = (a: ArrayLike<number>, b: ArrayLike<number>, n = Math.min(a.length, b.length)) => { let w = 0; for (let i = 0; i < n; i++) w = Math.max(w, Math.abs(a[i] - b[i]) / (1 + Math.abs(b[i]))); return w; };
const aux = (m: Model, run: Run, name: string) => { expect(m.aux.indexOf(name), name).toBeGreaterThanOrEqual(0); return run.aux[m.aux.indexOf(name)]; };
const state = (m: Model, run: Run, name: string) => { expect(m.indexOfState(name), name).toBeGreaterThanOrEqual(0); return run.states[m.indexOfState(name)]; };
const span = (a: ArrayLike<number>, from = 0, to = a.length): [number, number] => { let lo = Infinity, hi = -Infinity; for (let k = from; k < to; k++) { if (a[k] < lo) lo = a[k]; if (a[k] > hi) hi = a[k]; } return [lo, hi]; };
/** Times at which a series rises through a level, from sample `from` on. */
const rises = (t: ArrayLike<number>, a: ArrayLike<number>, level = 0.5, from = 1) => { const out: number[] = []; for (let k = Math.max(1, from); k < a.length; k++) if (a[k - 1] < level && a[k] >= level) out.push(t[k]); return out; };
const meanGap = (u: number[]) => (u[u.length - 1] - u[0]) / (u.length - 1);
const bif = (m: Model, p: ArrayLike<number>, name: string, lo: number, hi: number, box: [number, number][]) =>
  bifurcationList(equilibriumBranches(m, p, m.indexOfParam(name), lo, hi, { box }), hi - lo);

/** The site's CTRNN stepped with its own Euler step from y0: the states at every step. */
function native(c: CTRNNParams, y0: ArrayLike<number>, steps: number, h: number, inputs: number[] = [], before?: (net: CTRNN) => void): Float64Array[] {
  const net = CTRNN.fromParams(c);
  before?.(net);
  for (let i = 0; i < c.size; i++) { net.externalInputs[i] = inputs[i] ?? 0; net.setNeuronState(i, y0[i]); }
  const out = Array.from({ length: c.size }, () => new Float64Array(steps + 1));
  for (let k = 0; k <= steps; k++) { for (let i = 0; i < c.size; i++) out[i][k] = net.states[i]; net.eulerStep(h); }
  return out;
}

describe('sandbox library: circuits', () => {
  it('every entry compiles, runs to its end, comes from a page of the site, and opens with names the model has', () => {
    expect(new Set(circuitEntries.map((e) => e.id)).size).toBe(circuitEntries.length);
    expect(circuitEntries.length).toBe(11);
    for (const e of circuitEntries) {
      expect(e.group).toBe('circuits');
      expect(e.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      const m = compileModel(e.text);
      expect(m.title.length, e.id).toBeGreaterThan(3);
      const run = runModel(m);
      expect(run.end, e.id).toBe('end');
      for (const s of run.final) expect(Number.isFinite(s), e.id).toBe(true);
      const names = new Set([...m.states, ...m.aux]);
      for (const k of ['x', 'y', 'of'] as const) if (e.open?.[k]) expect(names.has(e.open[k]!), `${e.id} ${k}`).toBe(true);
      for (const s of e.open?.series ?? []) expect(names.has(s), `${e.id} series ${s}`).toBe(true);
      if (e.open?.x) { expect(m.indexOfState(e.open.x), e.id).toBeGreaterThanOrEqual(0); expect(m.indexOfState(e.open.y!), e.id).toBeGreaterThanOrEqual(0); }
      if (e.open?.param) expect(m.indexOfParam(e.open.param), e.id).toBeGreaterThanOrEqual(0);
      expect(e.tryIt.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.tryIt.length, e.id).toBeLessThanOrEqual(4);
      expect(e.from, e.id).toBeTruthy();
      const known = e.from!.kind === 'lab' ? labs.map((l) => l.id) : explorables.map((x) => x.id);
      expect(known, e.id).toContain(e.from!.id);
      // Prose is typeset: no straight quotes
      for (const s of [e.title, e.about, e.differs ?? '', e.source ?? '', ...e.tryIt.map((q) => q.text)]) expect(s, e.id).not.toMatch(/['"]/);
    }
  });

  it('osc-two-neurons: the lab’s run, Dynamica’s equilibrium, period and Hopf points', () => {
    const m = model('osc-two-neurons'), osc = dynamica.oscillator;
    expect({ size: 2, ...osc.circuit }).toEqual(simpleOscillator);
    // The lab's own run: its settings are the entry's, and its outputs are the entry's outputs
    const lab = oscillatorAgent.defaultParams().run;
    expect([m.settings.method, m.settings.step, m.settings.duration]).toEqual([lab.integrator, lab.dt, lab.duration]);
    const run = runModel(m, { seed: lab.seed, maxSamples: FULL }), site = runOutputs(simpleOscillator, lab);
    expect(run.t.length).toBe(site.t.length);
    for (const i of [0, 1]) expect(worst(aux(m, run, `o[${i + 1}]`), site.outputs[i], run.t.length)).toBeLessThan(1e-9);
    // And the site's CTRNN class stepped from the same start
    const rs = new RandomState(lab.seed), y0 = [rs.uniformRandom(-0.5, 0.5), rs.uniformRandom(-0.5, 0.5)];
    const want = native(simpleOscillator, y0, run.steps, lab.dt);
    for (const i of [0, 1]) expect(worst(run.states[i], want[i], run.steps + 1)).toBeLessThan(1e-9);

    // Series: swing 0.19 to 0.81, once every 29
    const from = run.t.findIndex((t) => t >= lab.transient), o1 = aux(m, run, 'o[1]');
    for (const name of ['o[1]', 'o[2]']) { const [lo, hi] = span(aux(m, run, name), from); expect(lo).toBeCloseTo(0.19, 2); expect(hi).toBeCloseTo(0.81, 2); }
    expect(meanGap(rises(run.t, o1, 0.5, from))).toBeCloseTo(29, 1);

    // Equilibria: one, at (2.75, 1.75), an unstable spiral with eigenvalues 0.125 +- 0.25i
    const eq = findEquilibria(m);
    expect(eq.length).toBe(1);
    expect(Array.from(eq[0].x)).toEqual([expect.closeTo(2.75, 9), expect.closeTo(1.75, 9)]);
    expect([eq[0].stability, eq[0].type]).toEqual(['unstable', 'spiral']);
    for (const l of eq[0].eigenvalues) { expect(l.re).toBeCloseTo(0.125, 9); expect(Math.abs(l.im)).toBeCloseTo(0.25, 9); }
    expect(Array.from(eq[0].aux)).toEqual([expect.closeTo(0.5, 9), expect.closeTo(0.5, 9)]);

    // Rhythm: Dynamica's period; the second multiplier is 0.002
    const lc = findLimitCycle(m, m.p0, run.final, { settle: 20, maxPeriod: 200, h: 0.005 })!;
    expect(Math.abs(lc.period - 28.999906588) / lc.period).toBeLessThan(1e-7);
    expect(Math.abs(lc.period - osc.limitCycle.period) / lc.period).toBeLessThan(1e-7);
    expect(lc.stable).toBe(true);
    expect(abs(nontrivial(lc.multipliers)[0])).toBeCloseTo(0.002, 4);
    // Every start ends on it
    for (const x0 of [[-5, -5], [10, 10], [2.8, 1.8], [0, 8]]) expect(Math.abs(findLimitCycle(m, m.p0, x0, { settle: 300, maxPeriod: 200, h: 0.02 })!.period - lc.period), `${x0}`).toBeLessThan(1e-5);

    // Bifurcation over theta[1], across the range the entry opens with: two Hopf points, stable outside them
    const [lo, hi] = entry('osc-two-neurons').open!.range!, k = m.indexOfParam('theta[1]');
    const branches = equilibriumBranches(m, m.p0, k, lo, hi, { box: [[-20, 20], [-20, 20]] }), list = bifurcationList(branches, hi - lo);
    expect(list.map((b) => b.kind)).toEqual(['hopf', 'hopf']);
    expect(list[0].lambda).toBeCloseTo(-3.0016133301879058, 9);
    expect(list[1].lambda).toBeCloseTo(-2.4983866698120942, 9);
    for (const q of branches.flatMap((b) => b.points)) {
      if (Math.abs(q.lambda - list[0].lambda) < 0.01 || Math.abs(q.lambda - list[1].lambda) < 0.01) continue;
      expect(q.stability, `theta[1] = ${q.lambda}`).toBe(q.lambda > list[0].lambda && q.lambda < list[1].lambda ? 'unstable' : 'stable');
    }
    // The rhythm runs from one Hopf point to the other, from nothing to nothing, largest in the middle
    const cycles = followCycle(m, m.p0, k, findLimitCycle(m, m.p0, run.final, { settle: 20, maxPeriod: 200, h: 0.05 })!, simpleOscillator.biases[0], lo, hi, { steps: 110, h: 0.05 });
    const pts = cycles.points, swing = (q: typeof pts[0]) => q.auxMax[0] - q.auxMin[0], mid = pts.reduce((a, b) => (swing(b) > swing(a) ? b : a));
    expect(cycles.ends).toEqual(['lost', 'lost']);
    expect(Math.abs(pts[0].lambda - list[0].lambda)).toBeLessThan(0.01);
    expect(Math.abs(pts[pts.length - 1].lambda - list[1].lambda)).toBeLessThan(0.01);
    expect(swing(pts[0])).toBeLessThan(0.15 * swing(mid));
    expect(swing(pts[pts.length - 1])).toBeLessThan(0.15 * swing(mid));
    expect(Math.abs(mid.lambda - (list[0].lambda + list[1].lambda) / 2)).toBeLessThan(0.08);
  });

  it('one-neuron: the page’s switch, its three resting states and its folds (Dynamica’s for w = 8)', () => {
    const m = model('one-neuron'), box: [number, number][] = [[-10, 15]];
    expect(MEMORY_NEURON).toEqual({ size: 1, taus: [1], biases: [-3], gains: [1], weights: [6] });
    // The site's CTRNN, without and with an input
    for (const I of [0, 0.7]) {
      const run = runModel(m, { p: withP(m, { I }), x0: [0.5] });
      expect(worst(run.states[0], native(MEMORY_NEURON, [0.5], run.steps, m.settings.step, [I])[0], run.steps + 1)).toBeLessThan(1e-9);
    }
    // Equilibria: the page's own (0.42 and 5.58 stable, 3 unstable)
    const eq = findEquilibria(m, m.p0, { box }), site = equilibria1D({ tau: 1, w: 6, theta: -3, I: 0 });
    expect(eq.map((e) => e.stability)).toEqual(['stable', 'unstable', 'stable']);
    eq.forEach((e, k) => { expect(e.x[0]).toBeCloseTo(site[k].y, 8); expect(site[k].stable).toBe(e.stability === 'stable'); });
    expect(eq.map((e) => Math.round(e.x[0] * 100) / 100)).toEqual([0.42, 3, 5.58]);
    expect(eq.map((e) => Math.round(e.aux[0] * 100) / 100)).toEqual([0.07, 0.5, 0.93]);
    expect(eq[1].x[0]).toBeCloseTo(3, 9); // the center-crossing point of tests/neuron1d.test.ts
    // Without a self-connection the neuron rests at its input (tests/neuron1d.test.ts)
    const plain = findEquilibria(m, withP(m, { w: 0, theta: 0, I: 1.7 }), { box });
    expect(plain.map((e) => [e.x[0], e.stability])).toEqual([[expect.closeTo(1.7, 9), 'stable']]);

    // Series: which side of 3 decides; with I = 0.5 only the high state is left
    expect(runModel(m, { x0: [2.9] }).final[0]).toBeCloseTo(eq[0].x[0], 3);
    expect(runModel(m, { x0: [3.1] }).final[0]).toBeCloseTo(eq[2].x[0], 3);
    expect(findEquilibria(m, withP(m, { I: 0.5 }), { box }).length).toBe(1);
    const high = findEquilibria(m, withP(m, { I: 0.5 }), { box })[0], climb = runModel(m, { p: withP(m, { I: 0.5 }) });
    expect([high.stability, Math.round(high.x[0] * 100) / 100]).toEqual(['stable', 6.28]);
    expect(climb.states[0][0]).toBe(0);
    expect(Math.abs(climb.final[0] - high.x[0])).toBeLessThan(0.05);

    // Bifurcation over I: an S with two folds, where the site's formula puts them
    const [lo, hi] = entry('one-neuron').open!.range!;
    const branches = equilibriumBranches(m, m.p0, m.indexOfParam('I'), lo, hi, { box }), folds = bifurcationList(branches, hi - lo);
    expect(branches.length).toBe(1);
    expect(folds.map((b) => b.kind)).toEqual(['fold', 'fold']);
    foldInputs({ w: 6, theta: -3 })!.forEach((v, k) => expect(folds[k].lambda).toBeCloseTo(v, 9));
    expect(folds.map((b) => Math.round(b.lambda * 1000) / 1000)).toEqual([-0.415, 0.415]);
    for (const I of [-1, -0.3, 0.3, 1]) expect(findEquilibria(m, withP(m, { I }), { box }).filter((e) => e.stability === 'stable').length).toBe(Math.abs(I) < 0.415 ? 2 : 1);
    // With w = 8 and theta = -4: Dynamica's folds
    const eight = bif(m, withP(m, { w: 8, theta: -4 }), 'I', lo, hi, box);
    expect(eight.map((b) => b.kind)).toEqual(['fold', 'fold']);
    expect(eight[0].lambda).toBeCloseTo(-1.0656799507, 9);
    expect(eight[1].lambda).toBeCloseTo(1.0656799507, 9);
    for (const t of dynamica.selfExcitingBranches.bifurcations as { parameters: number[] }[]) expect(eight.some((b) => Math.abs(b.lambda - t.parameters[0]) < 1e-9)).toBe(true);

    // Below a self-weight of 4: no folds and one resting state, whatever the input and the bias
    for (const theta of [-4, -1.95, 0]) expect(bif(m, withP(m, { w: 3.9, theta }), 'I', lo, hi, box)).toEqual([]);
    for (const w of [-6, 0, 3.9]) for (const theta of [-4, -2, 0, 2]) for (const I of [-3, 0, 3]) expect(findEquilibria(m, withP(m, { w, theta, I }), { box }).length, `${w} ${theta} ${I}`).toBe(1);
  });

  it('fold-rhythm: the map page’s circuit, its four folds, and a rhythm that slows without shrinking', () => {
    const m = model('fold-rhythm'), k = m.indexOfParam('theta[1]'), at = (theta: number) => withP(m, { 'theta[1]': theta });
    // What the pages use: weights 7, -5, 5, 7 at the center-crossing biases, on the line theta[2] = -1
    expect(FOLD_RHYTHM).toEqual({ size: 2, taus: [1, 1], biases: [-6, -1], gains: [1, 1], weights: [7, -5, 5, 7] });
    const run = runModel(m), want = native(FOLD_RHYTHM, [1, 1], run.steps, m.settings.step);
    for (const i of [0, 1]) expect(worst(run.states[i], want[i], run.steps + 1)).toBeLessThan(1e-9);

    // Rhythm at the center: the site's analysis agrees, and so does its map of the bias plane
    const lc = findLimitCycle(m, m.p0, run.final, { settle: 20, maxPeriod: 400, h: 0.005 })!;
    const site = siteLimitCycle(FOLD_RHYTHM, [0, 0], Array.from(run.final), { settle: 20, maxPeriod: 400, h: 0.005 })!;
    expect(Math.abs(lc.period - site.period)).toBeLessThan(1e-6);
    expect(lc.period).toBeCloseTo(9.56, 2);
    expect(lc.stable).toBe(true);
    for (const i of [0, 1]) { expect(lc.auxMin[i]).toBeCloseTo(0.015, 3); expect(lc.auxMax[i]).toBeCloseTo(0.985, 3); }
    const kind = classifyTwoNeuron(FOLD_RHYTHM);
    expect([kind.equilibria, kind.rhythm]).toEqual([1, true]);
    expect(findEquilibria(m).map((e) => [e.stability, e.type, ...Array.from(e.x, (v) => Math.round(v * 1e6) / 1e6)])).toEqual([['unstable', 'spiral', 6, 1]]);

    // Bifurcation: the four folds of tests/biasMap.test.ts
    const [lo, hi] = entry('fold-rhythm').open!.range!, folds = bif(m, m.p0, 'theta[1]', lo, hi, [[-20, 20], [-20, 20]]);
    expect(folds.map((b) => b.kind)).toEqual(['fold', 'fold', 'fold', 'fold']);
    [-8.401, -7.745, -4.255, -3.599].forEach((v, i) => expect(Math.abs(folds[i].lambda - v)).toBeLessThan(1e-3));
    // The rhythm lives between the inner two: at every value sampled, swinging inside and at rest outside
    const od = orbitDiagram(m, m.p0, { k, lo, hi, n: 49, of: { kind: 'aux', index: 0 }, x0: [1, 1], settle: 400, watch: 100 });
    const moving = new Map<number, boolean>();
    od.lambda.forEach((l, i) => moving.set(l, (moving.get(l) ?? false) || od.kind[i] !== 0));
    expect(moving.size).toBe(49);
    for (const [l, moves] of moving) expect(moves, `theta[1] = ${l}`).toBe(l > folds[1].lambda && l < folds[2].lambda);

    // Just inside the fold the rhythm is as large and far slower; just outside there is none
    const cycleAt = (theta: number) => findLimitCycle(m, at(theta), [1, 1], { settle: 400, maxPeriod: 2000, h: 0.01 });
    const near = cycleAt(-7.7)!, nearer = cycleAt(-7.74)!;
    expect(near.period).toBeGreaterThan(29); expect(near.period).toBeLessThan(31);
    expect(near.auxMax[0] - near.auxMin[0]).toBeCloseTo(0.9, 2);
    expect(nearer.period).toBeGreaterThan(80); expect(nearer.period).toBeLessThan(90);
    expect(nearer.auxMax[0] - nearer.auxMin[0]).toBeGreaterThan(0.89);
    expect(cycleAt(-7.8)).toBeNull();
    const outside = runModel(m, { p: at(-7.8) }), o1 = aux(m, outside, 'o[1]');
    expect(span(o1, o1.length - 400)[1] - span(o1, o1.length - 400)[0]).toBeLessThan(1e-9);

    // Between two folds: three resting states and no rhythm
    const three = findEquilibria(m, at(-8));
    expect(three.map((e) => `${e.stability} ${e.type}`).sort()).toEqual(['saddle node', 'stable node', 'unstable spiral']);
    const rest = three.find((e) => e.stability === 'stable')!;
    for (const x0 of [[1, 1], [8, -3], [9, 3]]) expect(Array.from(runModel(m, { p: at(-8), x0, duration: 400 }).final)).toEqual([expect.closeTo(rest.x[0], 6), expect.closeTo(rest.x[1], 6)]);
    expect(cycleAt(-8)).toBeNull();

    // The CTRNN page's line through the same point: its biases plus a drive on both neurons. There the rhythm starts
    // at a Hopf point, small at first.
    const [b1, b2] = DRIVEN_OSCILLATOR.biases, drive = (d: number) => withP(m, { 'theta[1]': b1 + d, 'theta[2]': b2 + d });
    expect([DRIVEN_OSCILLATOR.weights, [b1, b2]]).toEqual([FOLD_RHYTHM.weights, [-8.5, -3.5]]);
    expect(Array.from(drive(2.5))).toEqual(Array.from(m.p0));
    const before = findEquilibria(m, drive(0.95)), after = findEquilibria(m, drive(1));
    expect(before.map((e) => `${e.stability} ${e.type}`)).toEqual(['stable spiral']);
    expect(after.map((e) => `${e.stability} ${e.type}`)).toEqual(['unstable spiral']);
    const born = findLimitCycle(m, drive(1), [after[0].x[0] + 0.05, after[0].x[1]], { settle: 1500, maxPeriod: 200, h: 0.02 })!;
    expect(born.stable).toBe(true);
    expect(born.auxMax[0] - born.auxMin[0]).toBeLessThan(0.3);
  });

  it('walker-cpg-five: the walker’s own neuron states, and Dynamica’s period for cpg.ns', () => {
    const m = model('walker-cpg-five'), cpg = dynamica.cpg;
    cpg.circuit.taus.forEach((v: number, i: number) => expect(beerCpg.taus[i]).toBeCloseTo(v, 12));
    const run = runModel(m), want = native(beerCpg, [0, 0, 0, 0, 0], run.steps, m.settings.step);
    // The walker itself, leg and all: its circuit gets nothing back from the leg
    const rec = leggedAgent.simulate(leggedAgent.presets.find((p) => p.name.includes('cpg.ns'))!.params());
    expect(rec.t.length).toBeGreaterThan(2000);
    for (let i = 0; i < 5; i++) {
      expect(worst(run.states[i], want[i], run.steps + 1)).toBeLessThan(1e-9);
      expect(worst(run.states[i], rec.channels[`y${i + 1}`], 2001)).toBeLessThan(1e-9);
    }
    // Series: the foot neuron rises through 0.5 every 44.3 at this step, every 43.8 at a tenth of it
    const long = runModel(m, { duration: 1000, maxSamples: FULL }), fine = runModel(m, { duration: 1000, step: 0.01, maxSamples: FULL });
    expect(meanGap(rises(long.t, aux(m, long, 'o[1]'), 0.5, 1000))).toBeCloseTo(44.3, 1);
    expect(meanGap(rises(fine.t, aux(m, fine, 'o[1]'), 0.5, 10000))).toBeCloseTo(43.8, 1);
    // Rhythm
    const lc = findLimitCycle(m, m.p0, run.final, { settle: 20, maxPeriod: 200, h: 0.005 })!;
    expect(Math.abs(lc.period - 43.759336) / lc.period).toBeLessThan(1e-7);
    expect(Math.abs(lc.period - cpg.limitCycle.period) / lc.period).toBeLessThan(1e-7);
    expect(lc.stable).toBe(true);
    expect(abs(nontrivial(lc.multipliers)[0])).toBeCloseTo(0.005, 3);
    // Equilibria: one saddle, three directions in and a spiral out
    const eq = findEquilibria(m, m.p0, { box: m.states.map(() => [-20, 20]) });
    expect(eq.length).toBe(1);
    expect([eq[0].stability, eq[0].unstable]).toEqual(['saddle', 2]);
    eq[0].x.forEach((v, i) => expect(v).toBeCloseTo(cpg.equilibria[0].point[i], 8));
    const out = eq[0].eigenvalues.filter((l) => l.re > 0);
    for (const l of out) { expect(l.re).toBeCloseTo(0.247, 3); expect(Math.abs(l.im)).toBeCloseTo(0.327, 3); }
  });

  it('walker-cpg-three: the walker’s own states, the site’s period, and the folds of BS from the paper', () => {
    const m = model('walker-cpg-three'), box: [number, number][] = m.states.map(() => [-30, 30]);
    const FT = 0, BS = 1, FS = 2;
    const run = runModel(m), want = native(chielCpg, [0, 0, 0], run.steps, m.settings.step);
    const rec = leggedAgent.simulate(leggedAgent.presets.find((p) => p.name.includes('Chiel'))!.params());
    for (let i = 0; i < 3; i++) {
      expect(worst(run.states[i], want[i], run.steps + 1)).toBeLessThan(1e-9);
      expect(worst(run.states[i], rec.channels[`y${i + 1}`], run.steps + 1)).toBeLessThan(1e-9);
    }
    // Series: a step every 45.5 time units, as in the walker (tests/modules.test.ts)
    const long = runModel(m, { duration: 1000, maxSamples: FULL });
    expect(meanGap(rises(long.t, aux(m, long, 'o[1]'), 0.5, 1000))).toBeCloseTo(45.5, 1);
    // Rhythm: the sandbox and the site's CTRNN analysis find the same cycle
    const lc = findLimitCycle(m, m.p0, run.final, { settle: 20, maxPeriod: 200, h: 0.005 })!;
    const site = siteLimitCycle(chielCpg, [0, 0, 0], Array.from(run.final), { settle: 20, maxPeriod: 200, h: 0.005 })!;
    expect(Math.abs(lc.period - site.period)).toBeLessThan(1e-6);
    expect(lc.period).toBeCloseTo(44.9, 2);
    expect([lc.stable, site.stable]).toEqual([true, true]);

    // BS cut off from the others, over its own input: its folds are the outer two
    const cut = withP(m, { 'w[1, 2]': 0, 'w[3, 2]': 0 }), [lo, hi] = entry('walker-cpg-three').open!.range!;
    const folds = bif(m, cut, 'I[2]', lo, hi, box), [left, right] = foldInputs({ w: chielCpg.weights[BS * 3 + BS], theta: chielCpg.biases[BS] })!;
    expect(folds.map((b) => b.kind)).toEqual(['fold', 'fold', 'fold', 'fold']);
    expect(folds[0].lambda).toBeCloseTo(left, 8); expect(folds[3].lambda).toBeCloseTo(right, 8);
    expect(folds[0].lambda).toBeCloseTo(-2.29819, 4); expect(folds[3].lambda).toBeCloseTo(5.89849, 4);
    // The inner two are not BS's: BS's own equation has no fold there (its state is between its own two folds)
    for (const f of [folds[1], folds[2]]) { expect(f.x[BS]).toBeGreaterThan(Math.min(folds[0].x[BS], folds[3].x[BS])); expect(f.x[BS]).toBeLessThan(Math.max(folds[0].x[BS], folds[3].x[BS])); }
    // What the others send BS in the whole circuit
    expect(chielCpg.weights[FT * 3 + BS]).toBeCloseTo(-3.21, 2); expect(chielCpg.weights[FT * 3 + BS]).toBeLessThan(left);
    expect(chielCpg.weights[FS * 3 + BS]).toBeCloseTo(11.59, 2); expect(chielCpg.weights[FS * 3 + BS]).toBeGreaterThan(right);

    // The weight from FT to BS toward the fold: slower and slower, then stance for good
    const weight = (w: number) => withP(m, { 'w[1, 2]': w });
    const cycleAt = (w: number) => findLimitCycle(m, weight(w), runModel(m, { p: weight(w), duration: 600 }).final, { settle: 200, maxPeriod: 1000, h: 0.02 });
    const slow = cycleAt(-2.6)!, slower = cycleAt(-2.31)!;
    expect(left - -2.31).toBeLessThan(0.02);
    expect(slow.period).toBeCloseTo(72, 0);
    expect(slower.period).toBeGreaterThan(320); expect(slower.period).toBeLessThan(340);
    expect([slow.stable, slower.stable]).toEqual([true, true]);
    expect(cycleAt(-2.29)).toBeNull();
    const stuck = runModel(m, { p: weight(-2.29), duration: 1000 }), o = [1, 2, 3].map((i) => aux(m, stuck, `o[${i}]`)), n = stuck.t.length;
    expect(o[FT][n - 1]).toBeGreaterThan(0.99); expect(o[BS][n - 1]).toBeGreaterThan(0.9); expect(o[FS][n - 1]).toBeLessThan(0.01);
    for (const s of o) expect(span(s, n - 1000)[1] - span(s, n - 1000)[0]).toBeLessThan(1e-6);
    // BS never turns off once it is on
    expect(span(o[BS], 1000)[0]).toBeGreaterThan(0.9);
  });

  it('ultrastable-pair: the site’s Euler run, a search that ends, one that cannot, and the cycle with E at 1', () => {
    const m = model('ultrastable-pair'), box: [number, number][] = [[-5, 15], [-5, 15], [0, 1]];
    const corner = (env: number) => { const c = envCorner(env, 2); return withP(m, { 'corner[1]': c[0], 'corner[2]': c[1] }); };
    expect(Array.from(m.p0.slice(m.indexOfParam('corner[1]'), m.indexOfParam('corner[1]') + 2))).toEqual(envCorner(ULTRASTABLE_ENV, 2));
    expect(m.p0[m.indexOfParam('radius')]).toBe(ADAPT_RADIUS);
    // The site's network in each of the four environments, step for step
    const runs = [0, 1, 2, 3].map((env) => {
      const run = runModel(m, { p: corner(env), duration: 3000, maxSamples: FULL }), net = new UltrastableNet(paperFigure4), n = run.steps + 1;
      net.reset(env);
      const want = [new Float64Array(n), new Float64Array(n), new Float64Array(n)], a = new Float64Array(n);
      for (let k = 0; k < n; k++) { want[0][k] = net.y[0]; want[1][k] = net.y[1]; want[2][k] = net.E; a[k] = net.a; net.step(m.settings.step); }
      for (let i = 0; i < 3; i++) expect(worst(run.states[i], want[i], n), `environment ${env}`).toBeLessThan(1e-9);
      expect(Array.from(aux(m, run, 'a'))).toEqual(Array.from(a));
      return run;
    });
    // When the circuit becomes adapted (0) or loses it (1)
    const switches = (run: Run) => { const a = aux(m, run, 'a'), out: [number, number][] = []; for (let k = 1; k < a.length; k++) if (a[k] !== a[k - 1]) out.push([run.t[k], a[k]]); return out; };
    const rounded = (s: [number, number][]) => s.map(([t, v]) => [Math.round(t), v]);

    // Series, as the entry opens (the corner (1, 1)): adapted from 68 to 108, and for good from 114
    const own = runs[ULTRASTABLE_ENV], n = own.t.length;
    expect(rounded(switches(own))).toEqual([[68, 0], [108, 1], [114, 0]]);
    expect(aux(m, own, 'o[1]')[n - 1]).toBeCloseTo(0.84, 2); expect(aux(m, own, 'o[2]')[n - 1]).toBeCloseTo(0.85, 2);
    expect(own.final[2]).toBeLessThan(1e-9);
    const first = runModel(m);
    expect(switches(first)).toEqual(switches(own)); // all of it within the entry's own duration
    // The corner (1, 0): never settles; adapted for 14 in every 224, with E above 0.17
    const lost = runs[3], sw = switches(lost).filter(([t]) => t > 500);
    expect(sw.length).toBeGreaterThan(20);
    for (let k = 2; k < sw.length; k++) {
      expect(sw[k][0] - sw[k - 2][0]).toBeGreaterThan(223.5); expect(sw[k][0] - sw[k - 2][0]).toBeLessThan(224.5);
      if (sw[k][1] === 1) { expect(sw[k][0] - sw[k - 1][0]).toBeGreaterThan(13.5); expect(sw[k][0] - sw[k - 1][0]).toBeLessThan(14.5); }
    }
    const lowE = span(lost.states[2], 5000)[0];
    expect(lowE).toBeGreaterThan(0.17); expect(lowE).toBeLessThan(0.2);
    // The other two corners are found and kept
    for (const env of [0, 1]) { const s = switches(runs[env]); expect(s.length ? s[s.length - 1][1] : 0).toBe(0); expect(runs[env].final[2]).toBeLessThan(1e-9); }

    // Equilibria: with everything adapted, the three resting states of the paper's Figure 4 and two saddles
    const all = findEquilibria(m, withP(m, { radius: 1.5 }), { box }), io = [m.aux.indexOf('o[1]'), m.aux.indexOf('o[2]')];
    expect(all.map((e) => e.stability).sort()).toEqual(['saddle', 'saddle', 'stable', 'stable', 'stable']);
    const drawn = [[0.0002, 0.114], [0.065, 0.987], [0.8405, 0.852]], near = [[0, 0], [0, 1], [1, 1]];
    all.filter((e) => e.stability === 'stable').forEach((e, k) => {
      expect(e.x[2]).toBe(0);
      io.forEach((j, i) => { expect(e.aux[j]).toBeCloseTo(drawn[k][i], 2); expect(Math.abs(e.aux[j] - near[k][i])).toBeLessThan(0.2); });
    });
    // With nothing adapted: one, which the neurons spiral away from (the red disk of the paper's Figure 4)
    const none = withP(m, { radius: 0 }), one = findEquilibria(m, none, { box });
    expect(one.length).toBe(1);
    expect(one[0].x[2]).toBeCloseTo(1, 12);
    expect(one[0].aux[io[0]]).toBeCloseTo(0.261, 2); expect(one[0].aux[io[1]]).toBeCloseTo(0.312, 2);
    const away = one[0].eigenvalues.filter((l) => l.re > 0);
    expect(away.length).toBe(2);
    for (const l of away) expect(Math.abs(l.im)).toBeGreaterThan(0.05);

    // Rhythm with E at 1: period between 230 and 250 (tests/ultrastable.test.ts), through all four corners' regions
    const free = runModel(m, { p: none, duration: 2500, maxSamples: FULL });
    expect(free.final[2]).toBeCloseTo(1, 12);
    const lc = findLimitCycle(m, none, free.final, { settle: 500, maxPeriod: 1000, h: 0.01 })!;
    expect(lc.period).toBeGreaterThan(230); expect(lc.period).toBeLessThan(250);
    expect(lc.period).toBeCloseTo(241.3, 1);
    expect(lc.stable).toBe(true);
    const a = new Float64Array(m.aux.length);
    for (let env = 0; env < 4; env++) {
      const c = envCorner(env, 2);
      const closest = Math.min(...lc.orbit.map((x) => { m.auxAt(x, none, 0, a); return Math.hypot(a[io[0]] - c[0], a[io[1]] - c[1]); }));
      expect(closest, `corner ${c}`).toBeLessThan(ADAPT_RADIUS);
    }
    // The run itself, at its step of 0.1, takes 249
    expect(meanGap(rises(free.t, aux(m, free, 'o[1]'), 0.5, 5000))).toBeCloseTo(249.4, 0);
  });

  it('homeostatic-neuron: the page’s regulated neuron step for step; it swings above the threshold weight and rests below', () => {
    const m = model('homeostatic-neuron'), io = m.aux.indexOf('o');
    expect([m.settings.method, m.settings.step]).toEqual(['euler', HOMEOSTATIC_DT]);
    // The site's circuit with plasticity on, for a swinging and a settling weight
    for (const w of [LONE_NEURON.weights[0], 3]) {
      const run = runModel(m, { p: withP(m, { w }), maxSamples: FULL }), site = new PlasticCircuit({ ...LONE_NEURON, weights: [w] }, PAIR_HP), n = run.steps + 1;
      const y = new Float64Array(n), b = new Float64Array(n);
      for (let k = 0; k < n; k++) { y[k] = site.y[0]; b[k] = site.bias[0]; site.step(HOMEOSTATIC_DT, true); }
      expect(worst(state(m, run, 'y'), y, n)).toBeLessThan(1e-9);
      expect(worst(state(m, run, 'b'), b, n)).toBeLessThan(1e-9);
    }
    // Series: between 0.01 and 0.99, a turn every 125, the bias between -5.2 and -2.8
    const run = runModel(m, { duration: 1800, maxSamples: FULL }), from = run.t.findIndex((t) => t >= 400), o = run.aux[io];
    expect(span(o, from)).toEqual([expect.closeTo(0.01, 2), expect.closeTo(0.99, 2)]);
    expect(span(state(m, run, 'b'), from)).toEqual([expect.closeTo(-5.2, 1), expect.closeTo(-2.8, 1)]);
    expect(meanGap(rises(run.t, o, 0.5, from))).toBeCloseTo(125, 0);
    // It swings within the entry's own duration too
    const first = runModel(m);
    expect(rises(first.t, first.aux[io]).length).toBeGreaterThanOrEqual(3);

    // The self-weight: at rest in the range up to 4.5, never at rest from 5.5 (tests/homeorhythm.test.ts)
    const late = (w: number) => { const r = runModel(m, { p: withP(m, { w }), duration: 1800 }); return span(r.aux[io], r.t.findIndex((t) => t >= 1500)); };
    for (const w of [0, 2, 3, 4, 4.5]) { const [lo, hi] = late(w); expect(hi - lo, `w ${w}`).toBeLessThan(1e-3); expect(lo).toBeGreaterThanOrEqual(LB); expect(hi).toBeLessThan(UB + 1e-3); }
    expect(late(4.5)[1]).toBeCloseTo(0.73, 2);
    for (const w of [5.5, 6, 8, 12]) { const [lo, hi] = late(w); expect(hi - lo, `w ${w}`).toBeGreaterThan(0.8); }
    // The site's own verdicts at the two weights nearest the threshold
    const siteSwings = (w: number) => { const p = new PlasticCircuit({ ...LONE_NEURON, weights: [w] }, PAIR_HP); p.run(1500, HOMEOSTATIC_DT, true); return p.oscillates(300, HOMEOSTATIC_DT, true); };
    expect([siteSwings(4.5), siteSwings(5.5)]).toEqual([false, true]);

    // Rhythm: period 125, and 232 with the bias twice as slow
    const lc = findLimitCycle(m, m.p0, run.final, { settle: 600, maxPeriod: 500 })!;
    expect(lc.stable).toBe(true);
    expect(lc.period).toBeCloseTo(125.2, 0);
    const slow = withP(m, { tauB: 40 }), lc2 = findLimitCycle(m, slow, run.final, { settle: 1500, maxPeriod: 1000 })!;
    expect(lc2.period).toBeCloseTo(232, 0);

    // Portrait: on the curve where y stands still (y = w o, b = logit(o) - w o), a point is a resting state of the
    // model when the bias stands still too (o in the range), and the neuron can rest there only if no eigenvalue is
    // positive. Above 16/3 no point in the range qualifies; below, the outer parts of the range do.
    expect(ONE_NEURON_THRESHOLD).toBeCloseTo(16 / 3, 12);
    const restable = (w: number, out: number) => {
      const p = withP(m, { w }), x = Float64Array.of(w * out, Math.log(out / (1 - out)) - w * out);
      for (const v of m.rhs(x, p, 0, new Float64Array(2))) expect(Math.abs(v)).toBeLessThan(1e-12);
      return classify(m, p, x).eigenvalues.every((l) => l.re < 1e-9);
    };
    const inRange = Array.from({ length: 49 }, (_, i) => LB + 0.005 + ((UB - LB - 0.01) * i) / 48);
    for (const w of [16 / 3 + 0.01, 5.5, 8, 12]) expect(inRange.some((v) => restable(w, v)), `w ${w}`).toBe(false);
    for (const w of [5.2, 5, 4.5]) { expect(restable(w, LB + 0.005), `w ${w}`).toBe(true); expect(restable(w, UB - 0.005), `w ${w}`).toBe(true); expect(restable(w, 0.5)).toBe(false); }
    expect(inRange.every((v) => restable(3, v))).toBe(true);
    // The state turns just past the folds of that curve, at b = -5.07 and -2.93
    const [foldLo, foldHi] = foldInputs({ w: LONE_NEURON.weights[0], theta: 0 })!, ib = m.indexOfState('b');
    expect([foldLo, foldHi]).toEqual([expect.closeTo(-5.07, 2), expect.closeTo(-2.93, 2)]);
    expect(foldLo - lc.min[ib]).toBeGreaterThan(0); expect(foldLo - lc.min[ib]).toBeLessThan(0.25);
    expect(lc.max[ib] - foldHi).toBeGreaterThan(0); expect(lc.max[ib] - foldHi).toBeLessThan(0.25);
  });

  it('homeostatic-pair: the page’s first pair step for step; a rhythm with the regulation and none without', () => {
    const m = model('homeostatic-pair'), io = m.aux.indexOf('o[1]');
    expect([PAIRS.length, PAIRS[0].circuit]).toEqual([3, NEEDS_PAIR]);
    const run = runModel(m, { duration: 1200, maxSamples: FULL }), site = new PlasticCircuit(NEEDS_PAIR, PAIR_HP), n = run.steps + 1;
    const want = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
    for (let k = 0; k < n; k++) { want[0][k] = site.y[0]; want[1][k] = site.y[1]; want[2][k] = site.bias[0]; site.step(HOMEOSTATIC_DT, true); }
    ['y[1]', 'y[2]', 'b'].forEach((name, i) => expect(worst(state(m, run, name), want[i], n), name).toBeLessThan(1e-9));
    // Series
    const from = run.t.findIndex((t) => t >= 400);
    expect(span(run.aux[io], from)).toEqual([expect.closeTo(0.02, 2), expect.closeTo(1, 2)]);
    expect(span(state(m, run, 'b'), from)).toEqual([expect.closeTo(-3.94, 2), expect.closeTo(-3.1, 2)]);
    expect(meanGap(rises(run.t, run.aux[io], 0.5, from))).toBeCloseTo(48, 0);

    // With the bias held, wherever it is held and wherever the neurons start: rest. The site says the same.
    const grid = [-16, -12, -8, -6, -5, -4, -3.5, -3, -2, 0, 4, 8, 16];
    expect(heldRhythms(NEEDS_PAIR, grid)).toEqual(grid.map(() => null));
    for (const b0 of grid) for (const y0 of [[-10, -10], [10, 10], [10, -10], [-10, 10]]) {
      const held = runModel(m, { p: withP(m, { plastic: 0, b0 }), x0: [...y0, NaN], duration: 260 });
      expect(held.final[2]).toBe(b0);
      const [lo, hi] = span(held.aux[io], held.t.findIndex((t) => t >= 200));
      expect(hi - lo, `b0 ${b0} from ${y0}`).toBeLessThan(0.05);
    }

    // Rhythm: period 48; four times slower plasticity makes it 137 (the site: more than 2.5 times as long)
    const lc = findLimitCycle(m, m.p0, run.final, { settle: 600, maxPeriod: 500 })!;
    expect(lc.stable).toBe(true);
    expect(lc.period).toBeCloseTo(48, 0);
    const slow = findLimitCycle(m, withP(m, { tauB: 80 }), run.final, { settle: 2000, maxPeriod: 1000 })!;
    expect(slow.period).toBeCloseTo(137, 0);
    expect(slow.period / lc.period).toBeGreaterThan(2.5);
  });

  it('sequence-toggle: the page’s run with even triggers; two memories with the trigger off, one state with it on', () => {
    const m = model('sequence-toggle'), io = m.aux.indexOf('o[1]'), box: [number, number][] = m.states.map(() => [-10, 10]);
    expect(m.kind).toBe('map');
    const bits = repeatKernel([1, 0], 4);
    const answers = (gap: number) => {
      const sched = evenSchedule(bits, gap), site = runSeq(TOGGLE, sched, true), run = runModel(m, { p: withP(m, { gap }), duration: sched.end });
      expect(run.steps).toBe(sched.end);
      // The site's outputs after step t are the model's at time t + 1; its trigger at step t is the model's at t
      for (let t = 0; t < sched.end; t++) {
        expect(aux(m, run, 'signal')[t]).toBe(site.trigger[t]);
        for (let i = 0; i < 3; i++) expect(Math.abs(aux(m, run, `o[${i + 1}]`)[t + 1] - site.outputs[t][i])).toBeLessThan(1e-9);
      }
      // o[1] averaged over each trigger: the circuit's answers, which are the site's scores
      const mean = bits.map((_, k) => { let s = 0; for (let q = 1; q <= 10; q++) s += run.aux[io][TOGGLE_LEAD + k * (10 + gap) + q]; return s / 10; });
      mean.forEach((v, k) => expect(bits[k] ? v : 1 - v).toBeCloseTo(site.scores[k], 9));
      return { mean, run };
    };
    // Series, as the entry opens: high, low, high, low; at rest between at 0.999 or 0.014
    expect(evenSchedule(bits, TOGGLE_GAP).end).toBe(m.settings.duration);
    const { mean, run } = answers(TOGGLE_GAP);
    mean.forEach((v, k) => (k % 2 ? expect(v).toBeLessThan(0.1) : expect(v).toBeGreaterThan(0.9)));
    for (let k = 0; k < 8; k++) {
      const at = TOGGLE_LEAD + k * (10 + TOGGLE_GAP), o = run.aux[io], side = k % 2 === 0;
      if (k > 0) expect(o[at]).toBeCloseTo(side ? 0.999 : 0.014, 3);                    // at rest when the trigger comes
      for (let q = 0; q <= 10; q++) expect(o[at + q] > 0.5, `trigger ${k}`).toBe(side); // held all through it
      expect(o[at + 10 + TOGGLE_GAP - 1] > 0.5).toBe(!side);                              // flipped before the next
    }
    // A gap of 8 is too short (two low answers in a row); 150 is not too long
    const short = answers(8).mean.map((v) => v > 0.5);
    expect(short.some((v, k) => k > 0 && !v && !short[k - 1])).toBe(true);
    expect(answers(150).mean.map((v) => v > 0.5)).toEqual(bits.map((b) => b === 1));

    // Equilibria with the trigger off: two memories and a saddle. (At time 0 no pulse is on, so the pulses need not be off.)
    const off = withP(m, { pulses: 0 }), held = (level: number) => withP(m, { pulses: 0, trigger: level });
    for (const p of [off, m.p0]) {
      const eq = findEquilibria(m, p, { box }), stable = eq.filter((e) => e.stability === 'stable').map((e) => e.aux[io]);
      expect(eq.length).toBe(3);
      expect(stable).toEqual([expect.closeTo(0.013, 3), expect.closeTo(0.999, 3)]);
      expect(eq.filter((e) => e.stability === 'saddle').length).toBe(1);
    }
    // With it on: one state, stable, and neither memory
    const on = findEquilibria(m, held(1), { box });
    expect(on.map((e) => e.stability)).toEqual(['stable']);
    expect(on[0].aux[io]).toBeCloseTo(0.09, 2);
    // Each memory has starts of its own
    const b = basins(m, off, { i: 0, j: 1, at: [0, 0, 0], xr: [-6, 6], yr: [-6, 6], res: 12, settle: 400 });
    expect(b.attractors.map((a) => a.kind)).toEqual(['point', 'point']);
    expect(b.escaped).toBe(0);

    // Bifurcation over the trigger's level
    const list = bif(m, off, 'trigger', 0, 1, box);
    expect(list.map((q) => [q.kind, Math.round(q.lambda * 1000) / 1000])).toEqual([['fold', 0.271], ['fold', 0.707], ['fold', 0.757], ['torus', 0.859]]);
    const stableAt = (level: number) => findEquilibria(m, held(level), { box, tries: 200 }).filter((e) => e.stability === 'stable').map((e) => e.aux[io]);
    expect(stableAt(0.69).length).toBe(2);                         // both memories still there
    expect(stableAt(0.72)).toEqual([expect.closeTo(0.006, 3)]);    // the high one has gone
    expect(stableAt(0.8)).toEqual([]);                             // nothing rests
    expect(findEquilibria(m, held(0.8), { box, tries: 200 }).length).toBe(1);
    expect(findPeriodicOrbit(m, held(0.8), [0, 0, 0], { settle: 5000, maxPeriod: 400 })).toBeNull();
    const swinging = runModel(m, { p: held(0.8), duration: 3000 });
    expect(span(swinging.aux[io], 2500)[1] - span(swinging.aux[io], 2500)[0]).toBeGreaterThan(0.5);
    expect(stableAt(0.9).length).toBe(1);
  });

  it('timescale-pair: the site’s world step for step; the pair meets, holds, and loses a partner at another pace', () => {
    const m = model('timescale-pair'), ix = [m.indexOfState('x[1]'), m.indexOfState('x[2]')], iy = m.indexOfState('y[1, 3]'), io3 = m.aux.indexOf('o[1, 3]');
    expect(m.kind).toBe('map');
    const start = (x: readonly number[]) => [NaN, NaN, NaN, NaN, NaN, NaN, x[0], x[1]];
    /** A run of the model beside the site's world, compared at every step. */
    const beside = (set: Record<string, number>, x0: readonly [number, number], opts: TsOptions, duration?: number) => {
      const run = runModel(m, { p: withP(m, set), x0: start(x0), duration, maxSamples: FULL }), w = new TsWorld(tsPair, x0, opts);
      let dx = 0, dy = 0;
      for (let k = 0; k <= run.steps; k++) {
        for (const a of [0, 1]) dx = Math.max(dx, tsDist(run.states[ix[a]][k], w.pos[a]));
        dy = Math.max(dy, Math.abs(run.states[iy][k] - w.y[2]));
        w.step(m.settings.step);
      }
      expect(run.steps).toBe(Math.round((duration ?? m.settings.duration) / m.settings.step));
      expect(dx).toBeLessThan(1e-9); expect(dy).toBeLessThan(1e-9);
      return run;
    };
    /** When the two first come within 2, their least and greatest distance in the last 100 time units, and the period of the third neuron there. */
    const read = (run: Run) => {
      const d = Float64Array.from(run.t, (_, k) => tsDist(run.states[ix[0]][k], run.states[ix[1]][k])), from = run.t.findIndex((t) => t > run.tFinal - 100);
      const ups = rises(run.t, run.aux[io3], 0.5, from);
      return { met: run.t[d.findIndex((v) => v < 2)], gap: span(d, from), period: ups.length > 1 ? meanGap(ups) : NaN };
    };
    expect(Array.from(runModel(m, { duration: 0.01 }).states.slice(6), (s) => s[0])).toEqual([...WORLD_START]);

    // Series, as the entry opens: the page's opening figure
    const world = read(beside({}, WORLD_START, {}));
    expect(world.met).toBeCloseTo(267, 0);
    expect(world.gap[0]).toBeGreaterThan(0.15); expect(world.gap[0]).toBeLessThan(0.25);
    expect(world.gap[1]).toBeGreaterThan(1.35); expect(world.gap[1]).toBeLessThan(1.45);
    expect(world.period).toBeGreaterThan(27.5); expect(world.period).toBeLessThan(29);
    // From the starts of the C++ fixture (tests/timescale.test.ts), for a stretch
    beside({}, [100, 200], {}, 200);

    // Nothing else on the ring, as in the page's figure of the pair alone
    const bare = { shadows: 0, objects: 0 }, none: TsOptions = { noShadow: true, noObject: true };
    const alone = read(beside(bare, [250, 350], none, 600));
    expect(alone.met).toBeCloseTo(84, 0);
    expect(Math.abs(alone.period - world.period)).toBeLessThan(0.1);
    expect(alone.gap[1]).toBeLessThan(1.45);
    expect(pairTrace(tsPair, { brain: 1, body: 1 }).together).toBe(true);

    // A partner twice as fast is kept, with a rhythm of 21; at 2.4 times it is met and lost
    const twice = read(beside({ 'brain[2]': 2, 'body[2]': 2 }, WORLD_START, { partner: { brain: 2, body: 2 } }));
    expect(twice.gap[1]).toBeLessThan(1.45);
    expect(twice.period).toBeCloseTo(21, 0);
    const faster = read(beside({ 'brain[2]': 2.4, 'body[2]': 2.4 }, WORLD_START, { partner: { brain: 2.4, body: 2.4 } }));
    expect(faster.met).toBeLessThan(600);
    expect(faster.gap[1]).toBeGreaterThan(50);
    // Only the neurons faster, or only the body slower: lost
    for (const [set, partner] of [[{ 'brain[2]': 2 }, { brain: 2, body: 1 }], [{ 'body[2]': 0.5 }, { brain: 1, body: 0.5 }]] as const)
      expect(read(beside(set, WORLD_START, { partner })).gap[1]).toBeGreaterThan(50);
  });

  it('neuromodulated-cpg: the site’s modulated circuit step for step; a rhythm from a Hopf point at M = 0.554 to a fold at 1.081', () => {
    const m = model('neuromodulated-cpg'), k = m.indexOfParam('M'), io = m.aux.indexOf('o[1]'), box: [number, number][] = m.states.map(() => [-30, 30]);
    const at = (M: number) => withP(m, { M });
    expect(CHIEL_CPG3.circuit).toEqual(chielCpg);
    // The site sets gains and biases for M before every step (applyModulation); the model writes sigma(M y + theta)
    for (const M of [1, 0.9, 0.6, 1.2]) {
      const run = runModel(m, { p: at(M) });
      const base = nmBase(CTRNN.fromParams(chielCpg)), want = native(chielCpg, [0, 0, 0], run.steps, m.settings.step, [], (net) => applyModulation(net, base, M));
      for (let i = 0; i < 3; i++) expect(worst(run.states[i], want[i], run.steps + 1), `M ${M}`).toBeLessThan(1e-9);
      // Not the unmodulated circuit unless M is 1
      const plain = native(chielCpg, [0, 0, 0], run.steps, m.settings.step);
      if (M !== 1) expect(worst(run.states[0], plain[0], run.steps + 1)).toBeGreaterThan(1e-2);
    }

    // Bifurcation over the range the entry opens with: three folds and a Hopf point
    const [lo, hi] = entry('neuromodulated-cpg').open!.range!, list = bif(m, m.p0, 'M', lo, hi, box);
    expect(list.map((b) => [b.kind, Math.round(b.lambda * 1000) / 1000])).toEqual([['fold', 0.458], ['hopf', 0.554], ['fold', 0.564], ['fold', 1.081]]);
    const [hopf, fold, last] = [list[1].lambda, list[2].lambda, list[3].lambda];
    // The rhythm lives from the Hopf point to the last fold. A run from rest finds it wherever no resting state is
    // stable, which is from the fold at 0.564 on (between the Hopf point and that fold it ends on the second resting state).
    const od = orbitDiagram(m, m.p0, { k, lo, hi, n: 41, of: { kind: 'aux', index: io }, x0: [0, 0, 0], settle: 2500, watch: 500 });
    const moving = new Map<number, boolean>();
    od.lambda.forEach((l, i) => moving.set(l, (moving.get(l) ?? false) || od.kind[i] !== 0));
    expect(moving.size).toBe(41);
    for (const [l, moves] of moving) expect(moves, `M = ${l}`).toBe(l > fold && l < last);
    const cycleAt = (M: number, x0?: number[]) => findLimitCycle(m, at(M), x0 ?? runModel(m, { p: at(M), duration: 800 }).final, { settle: x0 ? 4000 : 100, maxPeriod: 400, h: x0 ? 0.05 : 0.02 });
    for (const M of [0.5, 1.09, 1.2, 1.5]) expect(cycleAt(M), `M ${M}`).toBeNull();
    // Small at the Hopf end (from beside the resting state that has just lost its stability)
    const spiral = findEquilibria(m, at(0.556), { box, tries: 200 }).find((e) => e.eigenvalues.some((l) => l.im !== 0 && l.re > 0))!;
    const small = cycleAt(0.556, Array.from(spiral.x, (v) => v + 0.05))!;
    expect(0.556 - hopf).toBeLessThan(0.002);
    expect(small.stable).toBe(true);
    expect(small.auxMax[io] - small.auxMin[io]).toBeLessThan(0.3);
    // Full size at the fold end, slower and slower on the way
    const one = cycleAt(1)!, slow = cycleAt(1.05)!, slower = cycleAt(1.075)!;
    for (const c of [one, slow, slower]) { expect(c.stable).toBe(true); expect(c.auxMax[io] - c.auxMin[io]).toBeGreaterThan(0.99); }
    expect(one.period).toBeCloseTo(44.9, 1);
    expect(slow.period).toBeCloseTo(68, 0);
    expect(slower.period).toBeCloseTo(149, 0);
    // Shortest near 0.72
    const periods = [0.6, 0.66, 0.72, 0.78, 0.84].map((M) => cycleAt(M)!.period);
    expect(Math.min(...periods)).toBe(periods[2]);
    expect(periods[2]).toBeGreaterThan(27.5); expect(periods[2]).toBeLessThan(28.5);

    // Series at M = 0.56, between the Hopf point and the fold: this run rests on the second resting state; at 0.57 it swings
    const quiet = runModel(m, { p: at(0.56) }), nq = quiet.t.length, oq = [1, 2, 3].map((i) => aux(m, quiet, `o[${i}]`));
    expect(0.56).toBeGreaterThan(hopf); expect(0.56).toBeLessThan(fold);
    for (const s of oq) expect(span(s, nq - 1000)[1] - span(s, nq - 1000)[0]).toBeLessThan(1e-6);
    expect(oq[0][nq - 1]).toBeLessThan(0.01); expect(oq[2][nq - 1]).toBeGreaterThan(0.99);
    expect(findEquilibria(m, at(0.56), { box, tries: 200 }).map((e) => e.stability).sort()).toEqual(['saddle', 'saddle', 'stable']);
    expect(findEquilibria(m, at(0.57), { box, tries: 200 }).map((e) => e.stability)).toEqual(['saddle']);
    const awake = runModel(m, { p: at(0.57) }), oa = aux(m, awake, 'o[1]');
    expect(span(oa, oa.length - 1000)[1] - span(oa, oa.length - 1000)[0]).toBeGreaterThan(0.5);

    // Series at M = 1.1, within the entry's own duration: at rest in stance. The site's walker with this circuit stands still.
    const stuck = runModel(m, { p: at(1.1) }), n = stuck.t.length, o = [1, 2, 3].map((i) => aux(m, stuck, `o[${i}]`));
    expect(o[0][n - 1]).toBeGreaterThan(0.99); expect(o[1][n - 1]).toBeGreaterThan(0.9); expect(o[2][n - 1]).toBeLessThan(0.01);
    for (const s of o) expect(span(s, n - 200)[1] - span(s, n - 200)[0]).toBeLessThan(1e-6);
    const speed = (M: number) => nmSpeed(CHIEL_CPG3, { kind: 'constant', m: M });
    expect(speed(1.1)).toBeLessThan(0.02);
    expect(speed(1)).toBeGreaterThan(0.55);
    // A rhythm is not yet a walk: at 0.9 the circuit cycles and the walker covers about half the ground
    expect(cycleAt(0.9)!.period).toBeCloseTo(32.6, 1);
    expect(speed(0.9) / speed(1)).toBeGreaterThan(0.45); expect(speed(0.9) / speed(1)).toBeLessThan(0.6);
  });
});
