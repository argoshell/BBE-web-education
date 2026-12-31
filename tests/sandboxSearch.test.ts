// The sandbox's searches on the cases that are hard for them: equations that go flat, that jump, that repeat in an
// angle, curves that cross, and turning points at the edge of a sweep. Each case here once gave a wrong answer (found
// while the library's models were being written and checked), so each is pinned.

import { describe, expect, it } from 'vitest';
import { findLimitCycle } from '../src/sim/sandbox/cycles';
import { bifurcationList, equilibriumBranches, findEquilibria } from '../src/sim/sandbox/equilibria';
import { compileModel } from '../src/sim/sandbox/model';
import { sandboxJobs } from '../src/sim/sandbox/jobs';
import { basins } from '../src/sim/sandbox/portrait';
import { runModel } from '../src/sim/sandbox/run';

const round = (v: number, d = 9) => Math.round(v * 10 ** d) / 10 ** d + 0;

describe('sandbox searches: resting states', () => {
  it('a rate that only dies away far off is not a resting state', () => {
    // y' is never zero, but it is 0.001 at large |x|, where Newton's steps become enormous
    expect(findEquilibria(compileModel("x' = y\ny' = 0.001 + exp(-x^2)"))).toEqual([]);
    expect(findEquilibria(compileModel("x' = exp(-x)"), [], { box: [[-5, 50]] })).toEqual([]);
  });

  it('a stretch where nothing changes is not a crowd of resting states', () => {
    // x does not change anywhere below 1 (a wall), so every (x, 0) there is a resting state; the isolated one is at
    // (2, 0). A few of the stretch are kept, to show it is there, and they do not crowd the other out.
    const m = compileModel("x' = if(x > 1, 2 - x, 0)\ny' = -y");
    const found = findEquilibria(m, [], { box: [[-5, 5], [-5, 5]], tries: 96 });
    expect(found.filter((e) => e.stability === 'stable').map((e) => [round(e.x[0]), round(e.x[1])])).toEqual([[2, 0]]);
    const rest = found.filter((e) => e.stability !== 'stable');
    expect(rest).toHaveLength(4);
    for (const e of rest) { expect(e.stability).toBe('nonhyperbolic'); expect(e.x[0]).toBeLessThanOrEqual(1); expect(round(e.x[1])).toBe(0); }
    const one = findEquilibria(compileModel("x' = if(x > 1, 2 - x, 0)"), [], { box: [[-5, 5]] });
    expect(one.filter((e) => e.stability === 'stable').map((e) => round(e.x[0]))).toEqual([2]);
    expect(one).toHaveLength(5);
  });

  it('nothing is reported from far outside the region asked about', () => {
    const m = compileModel("x' = sin(x)");
    const found = findEquilibria(m, [], { box: [[-1, 1]], tries: 200 }).map((e) => round(e.x[0]));
    expect(found).toEqual([0]);
    // With no region given, the default one (-10 to 10)
    expect(findEquilibria(m, [], { tries: 200 }).map((e) => round(e.x[0], 6))).toEqual([-3, -2, -1, 0, 1, 2, 3].map((k) => round(k * Math.PI, 6)));
  });

  it('one state: every change of sign is found, however narrow its range of starts', () => {
    // A step a thousandth wide at 0: the resting state inside it is reached by Newton from almost nowhere
    const m = compileModel("x' = 2/(1 + exp(-1000*x)) - 1 - x");
    const found = findEquilibria(m, [], { box: [[-3, 3]] });
    expect(found.map((e) => [round(e.x[0], 6), e.stability])).toEqual([[-1, 'stable'], [0, 'unstable'], [1, 'stable']]);
    // Where exp overflows inside the quotient, the slope is that of -x alone, not NaN
    expect(found[0].eigenvalues[0].re).toBeCloseTo(-1, 12);
    expect(found[1].eigenvalues[0].re).toBeCloseTo(499, 6);
    expect(Array.from(m.jacobian([-1], [], 0, new Float64Array(1)))).toEqual([-1]);
    // Asked for the given starts only, nothing else is looked for
    expect(findEquilibria(m, [], { box: [[-3, 3]], starts: [[0.9]], tries: 0 }).map((e) => round(e.x[0], 6))).toEqual([1]);
  });

  it('saturated units far from their thresholds: the state is followed to where the equations bend', () => {
    // A center-crossing pair, searched over a region four times too wide: random starts are nearly all on the flats,
    // and the one resting state is unstable, so following the flow alone circles it
    const m = compileModel("y1' = -y1 + 7*sigma(y1 - 6) + 5*sigma(y2 - 1)\ny2' = -y2 - 5*sigma(y1 - 6) + 7*sigma(y2 - 1)");
    const found = findEquilibria(m, [], { box: [[-20, 20], [-20, 20]] });
    expect(found.map((e) => [round(e.x[0]), round(e.x[1]), e.stability])).toEqual([[6, 1, 'unstable']]);
    // The same in a bistable neuron, where the flats lead to the two outer resting states and the middle one is
    // met by the sign change
    const one = compileModel("y' = -y + 8*sigma(y - 4)");
    expect(findEquilibria(one, [], { box: [[-40, 40]] }).map((e) => e.stability)).toEqual(['stable', 'unstable', 'stable']);
  });
});

describe('sandbox searches: across a parameter', () => {
  it('a turning point just inside the end of the range is found', () => {
    // x' = r + 3x - x^3 has turning points at r = -2 (x = 1) and r = 2 (x = -1). Over 1.9 to 9 the three-way stretch
    // (1.9 to 2) lies between the end of the range and the first value in the middle at which curves are sought.
    const m = compileModel("x' = r + 3*x - x^3\nr = 0");
    const list = bifurcationList(equilibriumBranches(m, m.p0, 0, 1.9, 9, { box: [[-5, 5]] }), 7.1);
    expect(list.map((b) => b.kind)).toEqual(['fold']);
    expect(list[0].lambda).toBeCloseTo(2, 9);
    expect(list[0].x[0]).toBeCloseTo(-1, 6);
    const other = bifurcationList(equilibriumBranches(m, m.p0, 0, -9, -1.9, { box: [[-5, 5]] }), 7.1);
    expect(other.map((b) => [b.kind, round(b.lambda, 8), round(b.x[0], 5)])).toEqual([['fold', -2, 1]]);
  });

  it('a crossing is located to rounding from either of the curves through it', () => {
    // Along the curve that is not a straight line, a trial point put back "on the curve" close to the crossing can
    // land on the other curve, which used to leave an error of 4e-4 here
    const logistic = compileModel('x(t+1) = r*x*(1 - x)\nr = 2');
    for (const b of equilibriumBranches(logistic, logistic.p0, 0, 0.5, 3.8, { box: [[-1.5, 1.5]] })) {
      const cross = b.bifurcations.filter((q) => q.kind === 'branch');
      expect(cross).toHaveLength(1);
      expect(cross[0].lambda).toBeCloseTo(1, 9);
      expect(cross[0].x[0]).toBeCloseTo(0, 9);
    }
    const trans = compileModel("x' = r*x - x^2\nr = 1");
    const bs = equilibriumBranches(trans, trans.p0, 0, -2, 2, { box: [[-3, 3]] });
    expect(bs).toHaveLength(2);
    for (const b of bs) { expect(b.bifurcations).toHaveLength(1); expect(Math.abs(b.bifurcations[0].lambda)).toBeLessThan(1e-9); expect(Math.abs(b.bifurcations[0].x[0])).toBeLessThan(1e-9); }
    // Two states, the crossing away from the origin and the curves not along the axes
    const two = compileModel("x' = (r - 1)*(x - 2) - (x - 2)^2 + (y - x)\ny' = x - y\nr = 0");
    const list = bifurcationList(equilibriumBranches(two, two.p0, 0, -1, 3, { box: [[-4, 6], [-4, 6]] }), 4);
    expect(list.map((b) => b.kind)).toEqual(['transcritical']);
    expect(list[0].lambda).toBeCloseTo(1, 8);
    expect(Array.from(list[0].x, (v) => round(v, 7))).toEqual([2, 2]);
  });

  it('in a system that repeats in an angle, a pitchfork is not taken for a crossing with its neighbor’s copy', () => {
    // Relative phase with its second harmonic: alternation (phi = pi) loses stability at b = 1/4, where two new
    // resting states split off to either side. Every copy 2 pi along does the same.
    const m = compileModel("phi' = -sin(phi) - 2*b*sin(2*phi)\nb = 1 in 0..1");
    for (const box of [[[-10, 10]], [[-40, 40]]] as [number, number][][]) {
      const list = bifurcationList(equilibriumBranches(m, m.p0, 0, 0, 1, { box, starts: [[2.8]], tries: 48 }), 1);
      expect(list.length).toBeGreaterThan(1);
      expect(list.filter((q) => q.kind === 'transcritical')).toEqual([]);
      const here = list.find((q) => Math.abs(q.x[0] - Math.PI) < 1e-6);
      expect(here?.kind).toBe('pitchfork');
      expect(here?.lambda).toBeCloseTo(0.25, 9);
      for (const q of list) { expect(q.lambda).toBeCloseTo(0.25, 9); expect(Math.abs(Math.cos(q.x[0]) + 1)).toBeLessThan(1e-9); }
    }
  });
});

describe('sandbox searches: rhythms where the equations jump', () => {
  // A heater switched fully on below the setting and off above it, felt through three lags: it can never rest
  const relay = "# relay\nH' = (if(K < 1, 3, 0) - H)/0.5\nM' = H - M\nK' = M - K\nH(0) = 0\nM(0) = 0\nK(0) = 0\nstep 0.002\nduration 80";

  it('a relay’s rhythm is read off the run, and said to be approximate', () => {
    const m = compileModel(relay), run = runModel(m, { maxSamples: 1e9 });
    const end = Float64Array.from(run.states, (s) => s[s.length - 1]);
    const c = findLimitCycle(m, m.p0, end);
    expect(c).not.toBeNull();
    expect(c!.approximate).toBe(true);
    expect(c!.multipliers).toEqual([]);
    expect(c!.stable).toBe(true);
    expect(c!.neutral).toBe(false);
    // The period, independently: the spacing of K's upward crossings of the setting over the end of the run
    const K = run.states[2], ups: number[] = [];
    for (let k = Math.floor(K.length / 2); k < K.length; k++) if (K[k - 1] < 1 && K[k] >= 1) ups.push(run.t[k - 1] + ((run.t[k] - run.t[k - 1]) * (1 - K[k - 1])) / (K[k] - K[k - 1]));
    expect(ups.length).toBeGreaterThan(5);
    const period = (ups[ups.length - 1] - ups[0]) / (ups.length - 1);
    expect(Math.abs(c!.period - period)).toBeLessThan(2 * m.settings.step);
    // It swings round the setting, and a run from its point comes back after one period
    expect(c!.period).toBeGreaterThan(1);
    expect(c!.min[2]).toBeLessThan(0.99);
    expect(c!.max[2]).toBeGreaterThan(1.01);
    const again = runModel(m, { x0: c!.x, duration: c!.period, maxSamples: 1e9 });
    again.states.forEach((s, i) => expect(Math.abs(s[s.length - 1] - c!.x[i])).toBeLessThan(5e-3 * (c!.max[i] - c!.min[i])));
  });

  it('a smooth rhythm is still solved for exactly, and a relay that comes to rest has none', () => {
    const vdp = compileModel("x' = y\ny' = (1 - x^2)*y - x");
    const c = findLimitCycle(vdp, [], [2, 0]);
    expect(c!.approximate).toBeUndefined();
    expect(c!.multipliers).toHaveLength(2);
    expect(c!.period).toBeCloseTo(6.663287, 5);
    // With fewer lags the state comes to the value at which the switch is thrown and stays, the switch chattering
    // every step or two: that is the step's doing, not a rhythm
    for (const text of ["H' = (if(K < 1, 3, 0) - H)/0.5\nK' = H - K\nstep 0.002\nduration 60", "K' = if(K < 1, 3, 0) - K\nstep 0.002\nduration 30"]) {
      const still = compileModel(text), run = runModel(still, { maxSamples: 1e9 });
      expect(findLimitCycle(still, [], Float64Array.from(run.states, (st) => st[st.length - 1]))).toBeNull();
    }
  });
});

describe('sandbox searches: rhythms with several loops to a turn', () => {
  const text = "x' = -y - z\ny' = x + 0.2*y\nz' = 0.2 + z*(x - c)\nc = 2.5\nx(0) = 1\ny(0) = 1\nduration 400\nstep 0.02";
  const settled = (c: number) => { const m = compileModel(text), run = runModel(m, { p: [c], maxSamples: 1e9 }); return { m, end: Float64Array.from(run.states, (st) => st[st.length - 1]) }; };

  it('the rhythm the run is on is found, not the unstable one-loop cycle beside it', () => {
    // The Rossler system: one loop at c = 2.5, two at 3.5, four at 4. The one-loop cycle is still there past the
    // first doubling, unstable, and the first return to the section lies close to it.
    const one = settled(2.5), two = settled(3.5), four = settled(4);
    const c1 = findLimitCycle(one.m, [2.5], one.end)!, c2 = findLimitCycle(two.m, [3.5], two.end)!, c4 = findLimitCycle(four.m, [4], four.end)!;
    for (const c of [c1, c2, c4]) { expect(c.stable).toBe(true); expect(c.approximate).toBeUndefined(); }
    expect(c2.period / c1.period).toBeGreaterThan(1.9);
    expect(c2.period / c1.period).toBeLessThan(2.2);
    expect(c4.period / c2.period).toBeGreaterThan(1.9);
    expect(c4.period / c2.period).toBeLessThan(2.2);
    // The unstable one-loop cycle at c = 3.5 is still there to be found, from a period given
    const u = findLimitCycle(two.m, [3.5], two.end, { period: c2.period / 2 })!;
    expect(u.stable).toBe(false);
    expect(u.period).toBeCloseTo(c2.period / 2, 0);
    expect(Math.max(...u.multipliers.map((v) => Math.hypot(v.re, v.im)))).toBeGreaterThan(1.05);
  });

  it('a loop closed after several turns is given its shortest period', () => {
    // van der Pol, with Newton started from five times the period
    const m = compileModel("x' = y\ny' = (1 - x^2)*y - x");
    const c = findLimitCycle(m, [], [2, 0], { period: 5 * 6.663287 })!;
    expect(c.period).toBeCloseTo(6.663287, 5);
    expect(c.multipliers).toHaveLength(2);
    expect(Math.min(...c.multipliers.map((v) => Math.hypot(v.re, v.im)))).toBeCloseTo(8.6e-4, 4);
  });
});

describe('sandbox searches: basins', () => {
  it('a state that is not plotted and settles slowly does not split one ending into many', () => {
    // z trails x; over (x, y) every start ends at the origin. z's long-run values differ from start to start by
    // amounts that used to be judged against a scale of 1e-9.
    const m = compileModel("x' = -x\ny' = -y\nz' = x - 0.5*z\nduration 20");
    const b = basins(m, [], { i: 0, j: 1, at: [0, 0, 0], xr: [-1, 1], yr: [-1, 1], res: 12 });
    expect(b.attractors).toHaveLength(1);
    expect(b.attractors[0].count).toBe(144);
    expect(b.escaped).toBe(0);
  });

  it('cutting a run short at a known stable resting state changes no cell', () => {
    const m = compileModel("x' = y\ny' = x - x^3 - 0.3*y\nduration 80");
    const spec = { i: 0, j: 1, at: [0, 0], xr: [-2.5, 2.5] as [number, number], yr: [-2.5, 2.5] as [number, number], res: 20 };
    const plain = basins(m, [], spec);
    const rests = findEquilibria(m, [], { box: [[-3, 3], [-3, 3]] }).filter((e) => e.stability === 'stable').map((e) => e.x);
    expect(rests).toHaveLength(2);
    const quick = basins(m, [], { ...spec, rests });
    // The same two endings, in the order met, and the same cell by cell
    expect(quick.attractors.map((a) => [a.kind, a.count])).toEqual(plain.attractors.map((a) => [a.kind, a.count]));
    expect(Array.from(quick.cls)).toEqual(Array.from(plain.cls));
    quick.attractors.forEach((a, k) => a.lo.forEach((v, i) => expect(v).toBeCloseTo(plain.attractors[k].lo[i], 4)));
    // Not used where a run's fate depends on more than where it is: time, or a jump
    const forced = compileModel("x' = y\ny' = x - x^3 - 0.3*y + 0.2*cos(t)\nduration 40");
    const f1 = basins(forced, [], { ...spec, res: 8 }), f2 = basins(forced, [], { ...spec, res: 8, rests: [[1, 0], [-1, 0]] });
    expect(Array.from(f2.cls)).toEqual(Array.from(f1.cls));
    expect(f2.attractors.map((a) => a.kind)).toEqual(f1.attractors.map((a) => a.kind));
  });
});

describe('sandbox searches: rhythms across a parameter', () => {
  const across = (text: string, param: string, range: [number, number], box: [number, number][], x0: number[]) => {
    const m = compileModel(text);
    return sandboxJobs['sandbox.branches']({ text, p: Array.from(m.p0), k: m.indexOfParam(param), range, box, starts: [x0], x0, cycles: true, budgetMs: 60000 });
  };

  it('one family of rhythms is followed once, also where it changes fast', () => {
    // Out of its Hopf point at b = 2 the Brusselator's rhythm grows like a square root: neighbors on the branch
    // differ by more than a tenth, and the rhythm found beside the Hopf point was taken for a second family
    const r = across("x' = 1 - (b + 1)*x + x^2*y\ny' = b*x - x^2*y\nb = 3 in 0..4\nx(0) = 1\ny(0) = 1\nduration 100", 'b', [0, 4], [[0, 6], [0, 8]], [1.2, 3]);
    expect(r.partial).toBe(false);
    expect(r.bifurcations.map((b) => [b.kind, round(b.lambda, 6)])).toEqual([['hopf', 2]]);
    expect(r.cycles).toHaveLength(1);
    expect(r.cycles[0].points[0].lambda).toBeLessThan(2.01);
    expect(r.cycles[0].ends).toEqual(['lost', 'range']);
  });

  it('two families that live side by side are both kept', () => {
    // In polar form r' = -r (r^2 - 1)(r^2 - 4)(r^2 - 9)/36, angle' = a: rhythms at r = 1 and r = 3 attract, whatever a is
    const r = across("x' = -x*(x^2 + y^2 - 1)*(x^2 + y^2 - 4)*(x^2 + y^2 - 9)/36 - a*y\ny' = -y*(x^2 + y^2 - 1)*(x^2 + y^2 - 4)*(x^2 + y^2 - 9)/36 + a*x\na = 1 in 0.5..2\nduration 60", 'a', [0.5, 2], [[-4, 4], [-4, 4]], [3.5, 0]);
    expect(r.cycles.map((c) => round(c.points[0].max[0], 2)).sort()).toEqual([1, 3]);
    for (const c of r.cycles) for (const pt of c.points) expect(pt.period).toBeCloseTo((2 * Math.PI) / pt.lambda, 5);
  });

  it('a model says whether its rates can jump, and gives rates and derivatives together as it does apart', () => {
    const continuous = (rhs: string) => compileModel(`x' = ${rhs}`).continuous;
    for (const f of ['-x + tanh(x)', 'max(x, 0) - x', 'abs(x)', 'clip(x, 0, 1)']) expect(continuous(f), f).toBe(true);
    for (const f of ['if(x > 0, -1, 1)', 'step(x)', 'sign(x)', 'floor(x)', 'mod(x, 1)', '(x > 1) - x']) expect(continuous(f), f).toBe(false);
    expect(compileModel("x' = 1\nwhen x > 1: x = 0").continuous).toBe(true);
    const m = compileModel("w = [1.5, -2; 0.7, 3]\no[i] = sigma(y[i] + 0.3) for i in 1..2\ny[i]' = -y[i] + sum(j in 1..2, w[j, i]*o[j]) for i in 1..2".replace('[1.5, -2; 0.7, 3]', '[[1.5, -2], [0.7, 3]]'));
    const y = [0.4, -1.2], f = new Float64Array(2), J = new Float64Array(4), o = y.map((v) => 1 / (1 + Math.exp(-(v + 0.3)))), w = [[1.5, -2], [0.7, 3]];
    m.rhsAndJacobian(y, m.p0, 0, f, J);
    expect(Array.from(f)).toEqual(Array.from(m.rhs(y, m.p0, 0, new Float64Array(2))));
    expect(Array.from(J)).toEqual(Array.from(m.jacobian(y, m.p0, 0, new Float64Array(4))));
    for (let i = 0; i < 2; i++) {
      expect(f[i]).toBeCloseTo(-y[i] + w[0][i] * o[0] + w[1][i] * o[1], 14);
      for (let j = 0; j < 2; j++) expect(J[i * 2 + j]).toBeCloseTo((i === j ? -1 : 0) + w[j][i] * o[j] * (1 - o[j]), 14);
      const d = m.dparam(y, m.p0, 0, m.indexOfParam(`w[1, ${i + 1}]`), new Float64Array(2));
      expect(d[i]).toBeCloseTo(o[0], 14); expect(d[1 - i]).toBe(0);
    }
  });
});

describe('sandbox language: the remainder', () => {
  it('mod is the machine’s exact remainder, moved to the sign of the divisor', () => {
    const at = (a: number, b: number) => { const m = compileModel(`x' = mod(a, b)\na = ${a}\nb = ${b}`); return m.rhs([0], m.p0, 0, new Float64Array(1))[0]; };
    // a - b*floor(a/b) would give -8.9e-16 for the first of these
    expect(at(5.3, 0.1)).toBe(5.3 % 0.1);
    expect(at(7, 3)).toBe(1);
    expect(at(-1, 3)).toBe(2);
    expect(at(-7.5, 2)).toBe(0.5);
    expect(at(7.5, -2)).toBe(-0.5);
    expect(at(-6, 3)).toBe(0);
    for (const a of [0.7, 12.34, -0.05, 1e-3, 99.99]) { const v = at(a, 0.1); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(0.1); }
  });
});
