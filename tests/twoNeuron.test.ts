// The equations of "Two-neuron parameter space", each checked against the circuit's own simulation and against the
// numbers the page states.

import { describe, expect, it } from 'vitest';
import { activeBiasRange, centerCrossingBiases, centerEigenvalues, circuitAt, classifyTwoNeuron, foldWidth, lineDiagram } from '../src/sim/analysis/biasMap';
import { circuitPeriod, circuitTerms } from '../src/sim/analysis/neuron1d';
import { PlaneSlice } from '../src/sim/analysis/phasePlane';
import { centerOutlook, foldEnds, foldPassage, pushTest, reach, equilibriumTests } from '../src/sim/analysis/twoNeuron';
import { CTRNN, type CTRNNParams } from '../src/sim/core/ctrnn';

const MAIN = { weights: [7, -5, 5, 7], taus: [1, 1] };
const centered = (w: number[], taus = [1, 1]) => { const [t1, t2] = centerCrossingBiases(w); return circuitAt({ weights: w, taus }, t1, t2); };
const pair = (w: number, c: number, same: boolean) => [w, same ? c : -c, c, w];

describe('what a small push does near an equilibrium', () => {
  it('T and D are the sum and the product of the growth rates of the circuit’s own equations, whatever the time constants and gains', () => {
    const circuits: CTRNNParams[] = [
      circuitAt(MAIN, -6, -1), circuitAt(MAIN, -8, -1), circuitAt(MAIN, -10, 3), centered([6.5, 1, 1, 6.5]),
      { size: 2, taus: [0.7, 2.5], biases: [-3.1, -4.2], gains: [1.4, 0.8], weights: [6, 2.5, -3, 5.5] },
      { size: 2, taus: [2, 0.5], biases: [-6, -1], gains: [1, 1], weights: [7, -5, 5, 7] },
    ];
    let seen = 0;
    for (const c of circuits) {
      const rests = equilibriumTests(c);
      // The same equilibria, with the same verdicts, as the search the phase planes use
      const fixed = new PlaneSlice({ circuit: c, i: 0, j: 1, space: 'output', outputs: [0, 0], inputs: [0, 0], xRange: [0, 1], yRange: [0, 1] }).fixedPoints(10);
      expect(rests.length).toBe(fixed.length);
      for (const r of rests) {
        seen++;
        const f = fixed.find((q) => Math.hypot(q.x - r.o[0], q.y - r.o[1]) < 1e-9)!;
        expect(f, 'the same point').toBeDefined();
        expect(r.fate).toBe(f.kind === 'saddle' ? 'saddle' : f.stable ? 'stable' : 'unstable');
        // The rates of the two neurons are 0 there, and how they change with a small push gives the same two numbers
        const h = 1e-5, rate = (y: number[]) => circuitTerms(c, y).map((t) => t.rate);
        expect(Math.hypot(...rate(r.y))).toBeLessThan(1e-7);
        const J = [0, 1].map((i) => [0, 1].map((j) => { const p = [...r.y], m = [...r.y]; p[j] += h; m[j] -= h; return (rate(p)[i] - rate(m)[i]) / (2 * h); }));
        expect(r.T).toBeCloseTo(J[0][0] + J[1][1], 6);
        expect(r.D).toBeCloseTo(J[0][0] * J[1][1] - J[0][1] * J[1][0], 6);
        expect(r.a[0]).toBeCloseTo(J[0][0], 6);
        expect(r.a[1]).toBeCloseTo(J[1][1], 6);
        expect(r.loop).toBeCloseTo(J[0][1] * J[1][0], 6);
        // The growth rates add up to T and multiply to D (counting the turning)
        expect(r.growth[0] + r.growth[1]).toBeCloseTo(r.T, 10);
        expect(r.growth[0] * r.growth[1] + r.turn * r.turn).toBeCloseTo(r.D, 10);
      }
    }
    expect(seen).toBeGreaterThan(15);
  });

  it('a push from the middle of part 1’s oscillator grows at 0.125 and turns at 0.25, as its aside works out, and the simulation does the same', () => {
    const c = centered([4.5, -1, 1, 4.5]), [r] = equilibriumTests(c);
    expect(equilibriumTests(c)).toHaveLength(1);
    expect(r.o[0]).toBeCloseTo(0.5, 9);
    expect(r.growth).toEqual([0.125, 0.125]);
    expect(r.turn).toBeCloseTo(0.25, 12);
    expect(r.fate).toBe('unstable');
    const net = new CTRNN(2);
    net.setParams(c);
    net.setNeuronState(0, r.y[0] + 1e-4); net.setNeuronState(1, r.y[1]);
    const t = 8, dt = 0.001;
    for (let k = 0; k < Math.round(t / dt); k++) net.eulerStep(dt);
    const d = [net.states[0] - r.y[0], net.states[1] - r.y[1]];
    expect(Math.log(Math.hypot(d[0], d[1]) / 1e-4) / t).toBeCloseTo(0.125, 2);
    // Neuron 2 inhibits... the turn is from neuron 1 toward less of neuron 2: w12 = -1 lowers d2 while d1 is positive
    expect(Math.abs(Math.atan2(d[1], d[0])) / t).toBeCloseTo(0.25, 2);
  });

  it('where two equilibria merge D is 0, and where a rhythm is born small T is 0: the two lines of step 2', () => {
    // Step 2's first line: theta2 = -1, theta1 from -12 to 0. Four folds, none of them a Hopf point
    const L = lineDiagram(MAIN, [-12, -1], [0, -1], 8), folds = L.folds.map((s) => -12 + 12 * s);
    expect(folds.map((f) => Number(f.toFixed(2)))).toEqual([-8.4, -7.74, -4.26, -3.6]);
    expect(L.hopfs).toEqual([]);
    for (const [k, f] of folds.entries()) {
      // On the side with three equilibria, a hair from the fold: the two about to merge have D next to 0, one on each side of it
      const inside = k % 2 === 0 ? f + 2e-4 : f - 2e-4, rests = equilibriumTests(circuitAt(MAIN, inside, -1));
      expect(rests).toHaveLength(3);
      const ds = rests.map((r) => r.D).sort((a, b) => Math.abs(a) - Math.abs(b));
      expect(Math.abs(ds[0])).toBeLessThan(0.03);
      expect(Math.abs(ds[1])).toBeLessThan(0.03);
      expect(ds[0] * ds[1]).toBeLessThan(0);
      expect(Math.abs(ds[2])).toBeGreaterThan(0.1);
      // and on the other side they are gone
      expect(equilibriumTests(circuitAt(MAIN, k % 2 === 0 ? f - 2e-4 : f + 2e-4, -1))).toHaveLength(1);
    }
    // Step 2's second line: the drive of part 1 added to both biases. One fold, then a Hopf point at a drive of 0.973
    const Dr = lineDiagram(MAIN, [-8.5, -3.5], [-5.5, -0.5], 8), drive = Dr.hopfs.map((s) => 3 * s);
    expect(drive).toHaveLength(1);
    expect(drive[0]).toBeCloseTo(0.973, 3);
    const before = equilibriumTests(circuitAt(MAIN, -8.5 + drive[0] - 0.01, -3.5 + drive[0] - 0.01)), after = equilibriumTests(circuitAt(MAIN, -8.5 + drive[0] + 0.01, -3.5 + drive[0] + 0.01));
    expect([before.length, after.length]).toEqual([1, 1]);
    expect(before[0].T).toBeLessThan(0);
    expect(after[0].T).toBeGreaterThan(0);
    expect(before[0].D).toBeGreaterThan(0.1);
    expect([before[0].fate, after[0].fate]).toEqual(['stable', 'unstable']);
  });

  it('a rhythm born at a Hopf point starts at the pace 2 pi / sqrt(D): 14.7 on the drive line, and 14.8 is measured just past it, where the rhythm is still small', () => {
    const I = 3 * lineDiagram(MAIN, [-8.5, -3.5], [-5.5, -0.5], 8).hopfs[0], [r] = equilibriumTests(circuitAt(MAIN, -8.5 + I, -3.5 + I));
    expect(Math.abs(r.T)).toBeLessThan(1e-3);
    expect(r.D).toBeCloseTo(0.183, 3);
    expect(Math.sqrt(r.D)).toBeCloseTo(0.428, 3);
    expect((2 * Math.PI) / Math.sqrt(r.D)).toBeCloseTo(14.7, 1);
    expect(r.turn).toBeCloseTo(Math.sqrt(r.D), 3);
    expect(I).toBeCloseTo(0.973, 3);
    // Just past it the rhythm is small and its period close to that (the numbers in the page's aside). Near a Hopf
    // point the rhythm is approached slowly, hence the long run
    const at = (drive: number) => circuitAt(MAIN, -8.5 + drive, -3.5 + drive);
    const swing = (drive: number) => {
      const net = CTRNN.fromParams(at(drive));
      let lo = 1, hi = 0;
      for (let k = 0; k < 600000; k++) { net.eulerStep(0.01); if (k > 500000) { lo = Math.min(lo, net.outputs[0]); hi = Math.max(hi, net.outputs[0]); } }
      return hi - lo;
    };
    expect(Math.abs(circuitPeriod(at(0.975), { T: 6000, transient: 5000, dt: 0.01 }) - 14.8)).toBeLessThan(0.1);
    expect(swing(0.975)).toBeLessThan(0.1);
    expect(swing(0.975)).toBeGreaterThan(0.02);
    // By a drive of 1 it has grown to a swing of about a quarter of the output's range, and slowed a little
    expect(Math.abs(circuitPeriod(at(1), { T: 1500, transient: 1000, dt: 0.01 }) - 15.4)).toBeLessThan(0.1);
    expect(swing(1)).toBeGreaterThan(0.2);
    expect(swing(1)).toBeLessThan(0.32);
  });
});

describe('slowing to a stop at a fold', () => {
  it('the time through the bottleneck is pi / sqrt(a b past): 5.48 / sqrt(past) at the edge of step 2’s rhythm band, which the measured periods follow', () => {
    const p = foldPassage(circuitAt(MAIN, -7.76, -1), 0, [6.2, 6.05])!;
    expect(p).not.toBeNull();
    expect(p.theta).toBeCloseTo(-7.7446, 4);
    expect(p.a * p.b).toBeCloseTo(0.329, 3);
    expect(p.time(1)).toBeCloseTo(5.48, 2);
    // The two equilibria that merge there, just before they do
    const rests = equilibriumTests(circuitAt(MAIN, p.theta - 1e-4, -1));
    expect(rests.filter((r) => Math.hypot(r.y[0] - p.y[0], r.y[1] - p.y[1]) < 0.05).map((r) => r.fate).sort()).toEqual(['saddle', 'stable']);
    // Measured periods a distance `past` beyond the fold: the rest of the loop adds about 4 to the formula's time
    const measured = (past: number) => circuitPeriod(circuitAt(MAIN, p.theta + past, -1), { T: 250 + 7 * p.time(past), transient: 200, dt: 0.01 });
    const P = [0.08, 0.02, 0.005].map(measured), rest = P.map((v, k) => v - p.time([0.08, 0.02, 0.005][k]));
    // The numbers in the page's aside
    expect(p.time(0.02)).toBeCloseTo(38.7, 1);
    expect(p.time(0.005)).toBeCloseTo(77.5, 1);
    expect(Math.abs(P[1] - 42.8)).toBeLessThan(0.15);
    expect(Math.abs(P[2] - 81.6)).toBeLessThan(0.15);
    for (const v of rest) { expect(v).toBeGreaterThan(3.3); expect(v).toBeLessThan(4.6); }
    // Four times closer, and the wait in the bottleneck doubles
    expect((P[2] - P[1]) / (P[1] - P[0])).toBeGreaterThan(1.9);
    expect((P[2] - P[1]) / (P[1] - P[0])).toBeLessThan(2.1);
  });
});

describe('the fold of one neuron', () => {
  it('its width is w r - 2 ln((1 + r) / (1 - r)) with r = sqrt(1 - 4 / w), and its ends are where the saturation lines come from', () => {
    expect(foldEnds(4)).toBeNull();
    expect(foldEnds(3)).toBeNull();
    for (const w of [4.2, 5, 6.5, 7, 9, 12, 16]) {
      const f = foldEnds(w)!;
      expect(f.width).toBeCloseTo(foldWidth(w), 10);
      expect(f.hi - f.lo).toBeCloseTo(f.width, 10);
      expect(f.r).toBeCloseTo(Math.sqrt(1 - 4 / w), 12);
      // The saturation lines of step 7 are these ends, moved by what the other neuron can send
      for (const wIn of [-5, -1, 2, 6]) {
        const [off, on] = activeBiasRange(w, wIn);
        expect(off).toBeCloseTo(f.lo - Math.max(0, wIn), 10);
        expect(on).toBeCloseTo(f.hi - Math.min(0, wIn), 10);
      }
    }
    // The numbers in the page: part 1's self-weight 7, and Beer 1995's Fig. 7A
    const f7 = foldEnds(7)!;
    expect([f7.lo, f7.hi, f7.width].map((v) => Number(v.toFixed(2)))).toEqual([-4.22, -2.78, 1.45]);
    expect(foldEnds(6.5)!.width).toBeCloseTo(1.13, 2);
    expect(foldEnds(6.5)!.r).toBeCloseTo(0.62, 2);
    expect(f7.r).toBeCloseTo(0.65, 2);
  });

  it('folds wider than the ranges they must span guarantee nine equilibria at the center; nine first appear a little before that', () => {
    const guarantee = (c: number) => { let a = 4.0001, b = 40; for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (foldEnds(m)!.width < c) a = m; else b = m; } return (a + b) / 2; };
    expect(guarantee(1)).toBeCloseTo(6.28755, 5);   // the boundary Beer (1995) gives for a cross-weight of 1
    expect(guarantee(5)).toBeCloseTo(11.74, 2);
    const firstNine = (c: number, same: boolean) => { let a = 4.05 + (same ? c : 0), b = 20; for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (classifyTwoNeuron(centered(pair(m, c, same))).equilibria === 9) b = m; else a = m; } return b; };
    for (const same of [true, false]) for (const c of [0.5, 1, 2, 5]) {
      const g = guarantee(c), first = firstNine(c, same);
      for (const w of [g + 0.01, g + 0.5, g + 3]) expect(classifyTwoNeuron(centered(pair(w, c, same))).equilibria, `${same} ${c} ${w}`).toBe(9);
      expect(first).toBeLessThan(g);
      expect(first).toBeGreaterThan(g - 0.7);
    }
    // The page's numbers: with both exciting at a cross-weight of 1 (Beer's Fig. 7A family) nine appear from 5.73 on; with one exciting and one inhibiting, from 6.14
    expect(firstNine(1, true)).toBeCloseTo(5.73, 2);
    expect(firstNine(1, false)).toBeCloseTo(6.14, 2);
    expect(firstNine(5, false)).toBeCloseTo(11.73, 2);
    const k = classifyTwoNeuron(centered(pair(6, 1, true)));
    expect([k.equilibria, k.stable]).toEqual([9, 4]);
    expect(foldEnds(6)!.width).toBeLessThan(1);
  });
});

describe('what a neuron can receive against its fold (step 7)', () => {
  it('says off, on or active exactly where the dashed lines of the map are', () => {
    for (const w of [[7, -5, 5, 7], [6.5, 1, 1, 6.5], [3, -2, 4, 2.5], [12, 6, -3, 5], [-2, 3, 3, 9]]) for (let a = -16; a <= 8; a += 0.37) for (const i of [0, 1] as const) {
      const theta: [number, number] = [a, a * 0.6 - 1], [off, on] = activeBiasRange(w[i * 3], w[i === 0 ? 2 : 1]), r = reach(w, theta, i);
      expect(r.state, `${w} ${a} ${i}`).toBe(theta[i] < off ? 'off' : theta[i] > on ? 'on' : 'active');
      expect(r.fold === null).toBe(w[i * 3] <= 4);
    }
    // The page's numbers for part 1's circuit: the lines are at -9.22 and -2.78 for neuron 1, and -4.22 and 2.22 for neuron 2
    expect(activeBiasRange(7, 5).map((v) => Number(v.toFixed(2)))).toEqual([-9.22, -2.78]);
    expect(activeBiasRange(7, -5).map((v) => Number(v.toFixed(2)))).toEqual([-4.22, 2.22]);
    expect(reach(MAIN.weights, [-10, 3], 0)).toEqual({ range: [-10, -5], fold: [foldEnds(7)!.lo, foldEnds(7)!.hi], state: 'off' });
    expect(reach(MAIN.weights, [-10, 3], 1).range).toEqual([-2, 3]);
    expect(reach(MAIN.weights, [-10, 3], 1).state).toBe('on');
    expect(reach(MAIN.weights, [-6, -1], 0).state).toBe('active');
  });

  it('a neuron that is off or on for good stays there from any start, while the other does what it would alone', () => {
    for (const [theta, expectLow] of [[[-10.5, -1], true], [[-1.5, -1], false]] as [[number, number], boolean][]) {
      expect(reach(MAIN.weights, theta, 0).state).toBe(expectLow ? 'off' : 'on');
      for (const y0 of [[-8, -8], [12, 12], [12, -8], [-8, 12], [3, 3]]) {
        const net = new CTRNN(2);
        net.setParams(circuitAt(MAIN, theta[0], theta[1]));
        net.setNeuronState(0, y0[0]); net.setNeuronState(1, y0[1]);
        for (let k = 0; k < 20000; k++) net.eulerStep(0.01);
        if (expectLow) expect(net.outputs[0]).toBeLessThan(0.2); else expect(net.outputs[0]).toBeGreaterThan(0.8);
      }
    }
  });
});

describe('exact answers at the center (step 5)', () => {
  it('the formula for the center is the two numbers T and D with every slope one quarter', () => {
    for (const w of [[7, -5, 5, 7], [6.5, 1, 1, 6.5], [5, -2, 3, 9], [3, 4, 1, 2], [12, -8, 8, 12], [4.5, -1, 1, 4.5]]) {
      const t = pushTest(centered(w), [0.5, 0.5]), e = centerEigenvalues(w);
      expect(t.slope).toEqual([0.25, 0.25]);
      expect([...t.growth].sort((a, b) => b - a)[0]).toBeCloseTo(Math.max(...e.re), 12);
      expect([...t.growth].sort((a, b) => b - a)[1]).toBeCloseTo(Math.min(...e.re), 12);
      expect(t.turn).toBeCloseTo(Math.abs(e.im[0]), 12);
      expect(t.T).toBeCloseTo((w[0] + w[3]) / 4 - 2, 12);
      expect(t.D).toBeCloseTo((w[0] / 4 - 1) * (w[3] / 4 - 1) - (w[1] * w[2]) / 16, 12);
    }
    // Equal self-weights w, cross-weights -c and +c: growth -1 + w/4, turning c/4
    const t = pushTest(centered(pair(7, 5, false)), [0.5, 0.5]);
    expect(t.growth).toEqual([0.75, 0.75]);
    expect(t.turn).toBe(1.25);
  });

  it('the rhythm born at w = 4 starts with the period 8 pi / c', () => {
    for (const c of [1, 5]) {
      const circuit = centered(pair(4.1, c, false)), y = [(4.1 + c) / 2 + 0.05, (4.1 - c) / 2];
      const period = circuitPeriod(circuit, { T: 1500, transient: 1200, dt: 0.01, y0: y });
      expect(period / ((8 * Math.PI) / c)).toBeGreaterThan(1);
      expect(period / ((8 * Math.PI) / c)).toBeLessThan(1.04);
    }
    expect((8 * Math.PI) / 5).toBeCloseTo(5.03, 2);
  });

  it('on every setting of step 5’s controls the center circuit rests below w = 4, and above it cycles round its one equilibrium or rests at one of four resting states among nine equilibria', () => {
    let narrow = 0;
    for (let c = 1; c <= 8; c += 0.5) for (let w = 2; w <= 16; w += 0.25) {
      const ww = pair(w, c, false), look = centerOutlook(ww), k = classifyTwoNeuron(centered(ww)), at = `w ${w} c ${c}`;
      expect(look.growth[0]).toBeCloseTo(-1 + w / 4, 12);
      expect(look.turn).toBeCloseTo(c / 4, 12);
      expect(look.says, at).toBe(w < 4 ? 'attracts' : w > 4 ? 'repels' : 'edge');
      if (w < 4) expect([k.equilibria, k.stable, k.rhythm], at).toEqual([1, 1, false]);
      if (w > 4) {
        expect([[1, 0, true], [9, 4, false]], at).toContainEqual([k.equilibria, k.stable, k.rhythm]);
        // Folds as wide as the cross-weights make the nine certain; they can arrive a little before
        if (look.fold >= c) expect(k.equilibria, at).toBe(9);
        else if (k.equilibria === 9) { narrow++; expect(look.fold, at).toBeGreaterThan(0.75 * c); }
      }
    }
    expect(narrow).toBeGreaterThan(0);
  });

  it('on every setting of step 6’s controls the center circuit does what its two numbers say', () => {
    for (const same of [false, true]) for (let c = 0.5; c <= 8; c += 0.5) for (let w = 2; w <= 14; w += 0.5) {
      const ww = pair(w, c, same), look = centerOutlook(ww), k = classifyTwoNeuron(centered(ww)), at = `${same ? 'both excite' : 'opposite'} w ${w} c ${c}`;
      expect(look.growth[0]).toBeCloseTo(-1 + w / 4 + (same ? c / 4 : 0), 12);
      expect(look.growth[1]).toBeCloseTo(-1 + w / 4 - (same ? c / 4 : 0), 12);
      expect(look.turn).toBeCloseTo(same ? 0 : c / 4, 12);
      expect(look.fold).toBeCloseTo(foldWidth(w), 10);
      if (look.says === 'edge') continue;   // exactly on a boundary: the smallest change tips it
      if (look.says === 'attracts') expect([k.equilibria, k.rhythm], at).toEqual([1, false]);
      else if (look.says === 'watershed') expect([k.equilibria, k.stable, k.rhythm], at).toEqual([3, 2, false]);
      else if (look.turn > 0) {
        // Pushes grow and turn: a rhythm, unless the folds have become wide enough for nine equilibria
        expect(k.rhythm ? k.equilibria : k.stable, at).toBe(k.rhythm ? 1 : 4);
        if (look.fold < 0.95 * c) expect(k.rhythm, at).toBe(true);
        if (look.fold > c) expect(k.equilibria, at).toBe(9);
      } else {
        expect(k.rhythm, at).toBe(false);
        expect([5, 9], at).toContain(k.equilibria);
        if (look.fold > c) expect(k.equilibria, at).toBe(9);
      }
    }
  });
});

describe('time constants', () => {
  it('move no equilibrium and keep the sign of D, and the ratio of step 6’s aside carries T through 0', () => {
    for (const [w, th] of [[[7, -5, 5, 7], [-6, -1]], [[5.5, -1, 1, 5.5], [-3.1, -2.3]], [[6.5, 1, 1, 6.5], [-3.2, -4.4]], [[4.5, -1, 1, 4.5], [-2.75, -1.75]]] as [number[], number[]][]) {
      const base = equilibriumTests(circuitAt({ weights: w, taus: [1, 1] }, th[0], th[1]));
      for (const ratio of [0.2, 0.5, 2, 5]) {
        const slow = equilibriumTests(circuitAt({ weights: w, taus: [1, ratio] }, th[0], th[1]));
        expect(slow.length).toBe(base.length);
        slow.forEach((r, k) => {
          expect(r.o[0]).toBeCloseTo(base[k].o[0], 8); expect(r.o[1]).toBeCloseTo(base[k].o[1], 8);
          expect(r.D * ratio).toBeCloseTo(base[k].D, 8);
          expect(r.T).toBeCloseTo(base[k].a[0] + base[k].a[1] / ratio, 8);
        });
      }
      // Where one neuron's own rate is positive and the other's negative, the ratio -(w22 s2 - 1) / (w11 s1 - 1) makes T = 0
      for (const r of base) {
        const own = [w[0] * r.slope[0] - 1, w[3] * r.slope[1] - 1];
        if (own[0] * own[1] >= 0) continue;
        const ratio = -own[1] / own[0], [q] = equilibriumTests(circuitAt({ weights: w, taus: [1, ratio] }, th[0], th[1])).filter((x) => Math.hypot(x.o[0] - r.o[0], x.o[1] - r.o[1]) < 1e-6);
        expect(Math.abs(q.T)).toBeLessThan(1e-9);
        expect(Math.sign(q.D)).toBe(Math.sign(r.D));
      }
    }
    // The page's example: part 1's weights at theta = (-7.5, -2.5). Neuron 1's own rate is positive and neuron 2's negative; with equal time
    // constants the circuit cycles, and making neuron 2 faster (ratio 0.73) stops it
    const w = [7, -5, 5, 7], at = (ratio: number) => circuitAt({ weights: w, taus: [1, ratio] }, -7.5, -2.5);
    const equal = equilibriumTests(at(1));
    expect(equal.length).toBe(1);
    expect(equal[0].a.map((v) => Number(v.toFixed(2)))).toEqual([0.52, -0.38]);
    expect(equal[0].T).toBeCloseTo(0.14, 2);
    expect(equal[0].D).toBeCloseTo(0.28, 2);
    expect(equal[0].fate).toBe('unstable');
    expect(0.38 / 0.52).toBeCloseTo(0.73, 2);
    expect(-equal[0].a[1] / equal[0].a[0]).toBeCloseTo(0.73, 2);
    expect(classifyTwoNeuron(at(1)).rhythm).toBe(true);
    expect(Math.abs(circuitPeriod(at(1), { T: 1500, transient: 1000, dt: 0.01 }) - 15.4)).toBeLessThan(0.1);
    // The two settings of step 8's control on either side of it
    const [fast] = equilibriumTests(at(0.7)), [slow] = equilibriumTests(at(0.8));
    expect([fast.fate, Number(fast.T.toFixed(2)), Number(fast.D.toFixed(2))]).toEqual(['stable', -0.02, 0.41]);
    expect(slow.fate).toBe('unstable');
    expect(slow.T).toBeGreaterThan(0.04);
    expect([classifyTwoNeuron(at(0.7)).rhythm, classifyTwoNeuron(at(0.8)).rhythm]).toEqual([false, true]);
    // No rhythm is left beside the resting state, from far away or from nearby
    expect(circuitPeriod(at(0.7), { T: 3000, transient: 2500, dt: 0.01 })).toBeNaN();
    expect(circuitPeriod(at(0.7), { T: 3000, transient: 2500, dt: 0.01, y0: [fast.y[0] + 0.01, fast.y[1]] })).toBeNaN();
  });
});

describe('the search for equilibria', () => {
  it('counts an equilibrium where three are merging once, not once for every start that reaches it', () => {
    // Both neurons excite each other and the center has a growth rate of exactly 0: -1 + w/4 + c/4 or -1 + w/4 - c/4
    for (const [w, c, n] of [[3, 1, 1], [5, 1, 3], [3.5, 0.5, 1], [4.5, 0.5, 3], [2, 2, 1], [6, 2, 3], [11.5, 7.5, 3]]) {
      const k = classifyTwoNeuron(centered(pair(w, c, true)));
      expect(k.equilibria, `${w} ${c}`).toBe(n);
      expect(k.rhythm).toBe(false);
    }
    // and equilibria that are merely close together are still told apart
    const fold = foldPassage(circuitAt(MAIN, -7.76, -1), 0, [6.2, 6.05])!.theta;
    for (const [before, apart] of [[1e-6, 0.01], [1e-8, 0.001]]) {
      const near = equilibriumTests(circuitAt(MAIN, fold - before, -1)).sort((p, q) => p.y[0] - q.y[0]);
      expect(near.map((r) => r.fate)).toEqual(['stable', 'saddle', 'unstable']);
      expect(Math.hypot(near[0].y[0] - near[1].y[0], near[0].y[1] - near[1].y[1])).toBeLessThan(apart);
    }
  });
});
