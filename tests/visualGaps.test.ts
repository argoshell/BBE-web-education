// The visual categorizer's module, ensembles and page analyses (src/sim/agents/visual), where the review by fault injection
// found nothing checking them: the genome layout, the recorded trial against the C++ fixture, the default trial set, the
// stimulus groups of the information ensembles, the ray inputs and end points of the figures, and the velocity field's grid.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BodySize, InputGain, MaxRayLength, NumRays, VisualAngle, VisualObject, type Ray } from '../src/sim/agents/visual/body';
import { decodeVisual, defaultTrials, genes, runTrial, trialOffsets, visualAgent, type VisualRanges } from '../src/sim/agents/visual';
import { visualEnsemble } from '../src/sim/agents/visual/ensemble';
import { CATCH_DISTANCE, categorizer, rayEnds, rayInputs, START_Y, steadyVelocity, switchGrid, switchTrial, trialPath, velocityField } from '../src/sim/agents/visual/explore';
import { CTRNN } from '../src/sim/core/ctrnn';
import { maxRelErr } from './helpers';

interface FixtureTrial { steps: number; agentX0: number; objectX: number; agentX: number[]; objectY: number[]; rays: number[]; outputs: number[][]; finalDistance: number }
const ref = JSON.parse(readFileSync(new URL('./fixtures/visual.json', import.meta.url), 'utf8')) as Record<string, FixtureTrial>;

// ---------------------------------------------------------------- genome

// The layout as the source's comment and Beer (2003, section 2) give it, written out again here: seven ray neurons that
// share one time constant, bias and gain; five interneurons and two motor neurons with a time constant and a bias each
// (gain 1); connections ray -> inter, inter -> inter and inter -> motor only. With bilateral symmetry a neuron and its
// mirror image (ray k <-> ray 8 - k, inter k <-> inter 6 - k, motor 1 <-> motor 2) share their parameters, and so do a
// connection and its mirror image.
const RAYS = [0, 1, 2, 3, 4, 5, 6], INTERS = [7, 8, 9, 10, 11], MOTOR = [12, 13], SIZE = 14;
const mirrorOf = (i: number) => (i <= 6 ? 6 - i : i <= 11 ? 18 - i : 25 - i);
const allowed = (from: number, to: number) => (RAYS.includes(from) && INTERS.includes(to)) || (INTERS.includes(from) && INTERS.includes(to)) || (INTERS.includes(from) && MOTOR.includes(to));
const RANGES: VisualRanges = { tau: [1, 2], bias: [-5, 5], weight: [-7, 7], gain: [1, 5] };
/** A different gene value for every gene, none of them mapping to a default (tau 1, bias 0, gain 1, weight 0). */
const distinctGenome = (n: number) => Array.from({ length: n }, (_, k) => -0.9 + (1.7 * (k + 0.37)) / n);
/** mapSearchParameter for a gene in [-1, 1]: linear from the low end of the range to the high end. */
const mapped = (g: number, [lo, hi]: [number, number]) => lo + ((g + 1) / 2) * (hi - lo);

describe('the visual genome', () => {
  it('without symmetry: 87 genes; all seven ray neurons get the three shared genes, every other parameter its own', () => {
    const n = genes(false).length;
    // 3 shared sensor genes + (5 + 2) time constants + (5 + 2) biases + 7*5 + 5*5 + 5*2 connections
    expect(n).toBe(3 + 7 + 7 + 35 + 25 + 10);
    const g = distinctGenome(n), c = decodeVisual(g, false, RANGES);
    for (const s of RAYS) {
      expect(c.taus[s], `tau of ray neuron ${s + 1}`).toBeCloseTo(mapped(g[0], RANGES.tau), 12);
      expect(c.biases[s], `bias of ray neuron ${s + 1}`).toBeCloseTo(mapped(g[1], RANGES.bias), 12);
      expect(c.gains[s], `gain of ray neuron ${s + 1}`).toBeCloseTo(mapped(g[2], RANGES.gain), 12);
    }
    // The other neurons: gain 1, and a time constant and bias that no other neuron has
    const others = [...INTERS, ...MOTOR];
    for (const i of others) expect(c.gains[i]).toBe(1);
    expect(new Set(others.map((i) => c.taus[i])).size).toBe(7);
    expect(new Set(others.map((i) => c.biases[i])).size).toBe(7);
    for (const i of others) { expect(c.taus[i]).not.toBe(c.taus[0]); expect(c.biases[i]).not.toBe(c.biases[0]); }
    // Connections: exactly the allowed ones are set, each from its own gene
    const set: number[] = [];
    for (let from = 0; from < SIZE; from++) for (let to = 0; to < SIZE; to++) {
      const w = c.weights[from * SIZE + to];
      if (allowed(from, to)) { expect(w, `w ${from}->${to}`).not.toBe(0); set.push(w); } else expect(w, `w ${from}->${to}`).toBe(0);
    }
    expect(new Set(set).size).toBe(70);
    // Every decoded value is the image of one gene, and every gene is used once
    const values = [c.taus[0], c.biases[0], c.gains[0], ...others.map((i) => c.taus[i]), ...others.map((i) => c.biases[i]), ...set];
    const images = g.map((x, k) => mapped(x, k === 0 ? RANGES.tau : k === 1 ? RANGES.bias : k === 2 ? RANGES.gain : k < 10 ? RANGES.tau : k < 17 ? RANGES.bias : RANGES.weight));
    expect(values.slice().sort((a, b) => a - b).map((v) => v.toFixed(10))).toEqual(images.slice().sort((a, b) => a - b).map((v) => v.toFixed(10)));
  });

  it('with symmetry: 47 genes, and the decoded circuit is its own mirror image, ray neurons included', () => {
    const n = genes(true).length;
    // Beer (2003): 47 parameters (the count is derived below)
    expect(n).toBe(47);
    const g = distinctGenome(n), c = decodeVisual(g, true, RANGES);
    for (let i = 0; i < SIZE; i++) {
      expect(c.taus[i], `tau ${i}`).toBe(c.taus[mirrorOf(i)]);
      expect(c.biases[i], `bias ${i}`).toBe(c.biases[mirrorOf(i)]);
      expect(c.gains[i], `gain ${i}`).toBe(c.gains[mirrorOf(i)]);
      for (let j = 0; j < SIZE; j++) expect(c.weights[i * SIZE + j], `w ${i}->${j}`).toBe(c.weights[mirrorOf(i) * SIZE + mirrorOf(j)]);
    }
    for (const s of RAYS) {
      expect(c.taus[s]).toBeCloseTo(mapped(g[0], RANGES.tau), 12);
      expect(c.biases[s]).toBeCloseTo(mapped(g[1], RANGES.bias), 12);
      expect(c.gains[s]).toBeCloseTo(mapped(g[2], RANGES.gain), 12);
    }
    // The number of distinct values is the number of mirror classes: 4 taus and 4 biases beyond the sensors', and of the
    // 70 connections 35 + 25 + 10 the classes are (35 + 1) / 2 = 18 (S4->N3 is its own image), (25 + 1) / 2 = 13 (N3->N3)
    // and 10 / 2 = 5: 3 + 8 + 36 = 47.
    const weights = new Set<number>();
    for (let from = 0; from < SIZE; from++) for (let to = 0; to < SIZE; to++) if (allowed(from, to)) { expect(c.weights[from * SIZE + to]).not.toBe(0); weights.add(c.weights[from * SIZE + to]); } else expect(c.weights[from * SIZE + to]).toBe(0);
    expect(weights.size).toBe(18 + 13 + 5);
    expect(new Set([...INTERS, ...MOTOR].map((i) => c.taus[i])).size).toBe(4);
    expect(new Set([...INTERS, ...MOTOR].map((i) => c.biases[i])).size).toBe(4);
  });

  it('each gene moves its own parameters and no others; together the genes reach every free parameter', () => {
    for (const symmetric of [false, true]) {
      const n = genes(symmetric).length, base = distinctGenome(n), c0 = decodeVisual(base, symmetric, RANGES);
      const flat = (c: typeof c0) => [...c.taus, ...c.biases, ...c.gains, ...c.weights];
      const f0 = flat(c0), touched = new Array<number>(f0.length).fill(0);
      for (let k = 0; k < n; k++) {
        const g = base.slice(); g[k] += 0.05;
        const f = flat(decodeVisual(g, symmetric, RANGES));
        let moved = 0;
        f.forEach((v, i) => { if (v !== f0[i]) { touched[i]++; moved++; } });
        expect(moved, `gene ${k}`).toBeGreaterThan(0);
      }
      // 7 * 3 sensor parameters + 7 taus + 7 biases + 70 connections, each moved by exactly one gene
      expect(touched.filter((x) => x === 1).length).toBe(21 + 14 + 70);
      expect(touched.filter((x) => x > 1).length).toBe(0);
    }
  });

  it('the module decodes with the ranges of its configuration, and evaluates the decoded circuit on the configuration’s trials', () => {
    const evo = { symmetric: true, ranges: RANGES, trials: { count: 4, range: 50, vy: -3, size: 30 }, dt: 0.1, maxDistance: 45 };
    const g = Float64Array.from(distinctGenome(47));
    const s = visualAgent.decode(g, evo);
    expect(s.circuit).toEqual(decodeVisual(g, true, RANGES));
    expect(s.trials).toEqual(evo.trials);
    // Fitness by hand: the mean over circles and lines at the four offsets of 1 - d (circle) or d (line), d = min(|dx|, 45) / 45
    const ns = CTRNN.fromParams(s.circuit);
    let total = 0;
    for (const offset of [-50, -50 / 3, 50 / 3, 50]) {
      const dc = Math.min(Math.abs(runTrial(ns, { shape: 'circle', offset, vy: -3, size: 30 }, 0.1)), 45) / 45;
      const dl = Math.min(Math.abs(runTrial(ns, { shape: 'line', offset, vy: -3, size: 30 }, 0.1)), 45) / 45;
      total += 1 - dc + dl;
    }
    expect(visualAgent.evaluate(g, evo, null as never)).toBeCloseTo(total / 8, 12);
    expect(trialOffsets(evo.trials).map((x) => +x.toFixed(9))).toEqual([-50, -16.666666667, 16.666666667, 50]);
  });
});

// ---------------------------------------------------------------- the recorded trial against the C++

describe('a recorded trial (simulateVisual)', () => {
  const names = Object.keys(ref).filter((k) => k !== 'circuit' && ref[k].agentX0 === 0);

  it('follows VisualAgent.cpp sample by sample: agent, object, every ray and every neuron output', () => {
    expect(names.length).toBe(10);
    for (const name of names) {
      const f = ref[name], shape = name.startsWith('line') ? 'line' as const : 'circle' as const;
      const rec = visualAgent.simulate({ ...visualAgent.defaultParams(), trial: { shape, offset: f.objectX, vy: -3, size: 30 } });
      const ch = rec.channels;
      // Sample 0 is the start; sample k + 1 follows step k of the fixture
      expect(rec.t.length, name).toBe(f.steps + 1);
      expect(ch.agentX[0]).toBe(0);
      expect(ch.objectY[0]).toBe(275);
      expect(maxRelErr(ch.agentX.subarray(1), f.agentX), name).toBeLessThan(1e-9);
      expect(maxRelErr(ch.objectY.subarray(1), f.objectY), name).toBeLessThan(1e-12);
      for (let i = 0; i < 14; i++) expect(maxRelErr(ch[`o${i + 1}`].subarray(1), f.outputs[i]), `${name} o${i + 1}`).toBeLessThan(1e-9);
      // The fixture's ray lengths were taken before each step: those of samples 0 .. steps - 1
      for (let r = 0; r < NumRays; r++) {
        const want = Array.from({ length: f.steps }, (_, k) => f.rays[k * NumRays + r]);
        expect(maxRelErr(ch[`ray${r + 1}`].subarray(0, f.steps), want), `${name} ray${r + 1}`).toBeLessThan(1e-9);
      }
      expect(rec.summary.finalDx).toBeCloseTo(f.finalDistance, 9);
      // The channels derived from those
      for (let k = 0; k < rec.t.length; k++) {
        expect(ch.objectX[k]).toBe(f.objectX);
        expect(ch.relX[k]).toBe(ch.agentX[k] - f.objectX);
      }
      for (let k = 0; k < rec.t.length; k++) expect(Math.abs(rec.t[k] - 0.1 * k)).toBeLessThan(1e-9);
    }
  });

  it('holds each neuron’s state and input beside its output: o = σ(g (y + θ)), a ray neuron’s input is 10 (220 − ray) / 220 from the sample before, vx = 5 (o13 − o14)', () => {
    const p = visualAgent.defaultParams(), rec = visualAgent.simulate({ ...p, trial: { shape: 'circle', offset: 7, vy: -3, size: 30 } });
    const ch = rec.channels, c = p.circuit;
    let seen = 0;
    for (let k = 1; k < rec.t.length; k++) {
      for (let i = 0; i < 14; i++) expect(Math.abs(ch[`o${i + 1}`][k] - 1 / (1 + Math.exp(-c.gains[i] * (ch[`y${i + 1}`][k] + c.biases[i]))))).toBeLessThan(1e-12);
      for (let r = 0; r < 7; r++) {
        const want = (10 * (220 - ch[`ray${r + 1}`][k - 1])) / 220;
        expect(Math.abs(ch[`I${r + 1}`][k] - want)).toBeLessThan(1e-12);
        if (want > 0) seen++;
      }
      for (let i = 7; i < 14; i++) expect(ch[`I${i + 1}`][k]).toBe(0);
      expect(Math.abs(ch.vx[k] - 5 * (ch.o13[k] - ch.o14[k]))).toBeLessThan(1e-12);
    }
    expect(seen).toBeGreaterThan(1000);
  });

  it('the default trial set falls at the speed of the C++ example, and the presets evolved on "the default trial set" carry it', () => {
    // VisualObject's fall in the fixture: 0.3 per step of 0.1
    const f = ref.circleMain, speed = (f.objectY[1] - f.objectY[0]) / 0.1;
    expect(speed).toBeCloseTo(-3, 9);
    expect(defaultTrials.vy).toBe(Math.round(speed));
    expect(visualAgent.defaultParams().trials).toEqual(defaultTrials);
    // The two circle/line presets were evolved with scripts/evolve.ts on the default set (the comment in index.ts), which
    // was stored with them
    const circleLine = visualAgent.presets.filter((q) => q.name.includes('symmetric categorizer'));
    expect(circleLine.length).toBe(2);
    for (const q of circleLine) expect(q.params().trials).toEqual(defaultTrials);
    expect(visualAgent.defaultEvoConfig(visualAgent.defaultParams()).trials).toEqual(defaultTrials);
  });

  it('a trial ends when the object is no longer above the top of the body: at fall speed 5 that is exactly 520 steps', () => {
    // 0.5 per step is exact in binary, so the object is at exactly 275 - 0.5 k: above 15 (BodySize / 2) for k < 520 and at
    // 15 for k = 520, where the C++ loop (`PositionY() > BodySize / 2`, native/harness/visual_fixtures.cpp) stops.
    const rec = visualAgent.simulate({ ...visualAgent.defaultParams(), trial: { shape: 'circle', offset: 10, vy: -5, size: 30 } });
    expect(rec.t.length).toBe(521);
    expect(rec.channels.objectY[520]).toBe(BodySize / 2);
  });
});

// ---------------------------------------------------------------- hybrids

describe('a hybrid shape over the agent', () => {
  /** A ray from (x0, 0) at an angle from vertical, as the agent's rays are held. */
  const ray = (x0: number, theta: number): Ray => {
    const vertical = Math.abs(theta) < 1e-7, m = vertical ? Infinity : 1 / Math.tan(theta);
    return { m, b: vertical ? 0 : -m * x0, startX: x0, startY: 0, length: MaxRayLength };
  };
  const hit = (alpha: number, cx: number, cy: number, r: Ray) => { const o = new VisualObject('hybrid', cx, cy, -3, 30); o.alpha = alpha; o.rayIntersection(r); return r.length; };

  it('a ray that starts inside the shape has length 0, never a negative length', () => {
    // Near landing the object's center is within its own radius of where the rays start (the top of the body)
    for (const alpha of [0, 0.3, 0.5, 1]) {
      expect(hit(alpha, 0, 5, ray(0, 0))).toBe(0);
      expect(hit(alpha, 3, 4, ray(0, 0.2))).toBe(0);
      expect(hit(alpha, -2, -6, ray(0, -0.1))).toBe(0);
    }
  });

  it('a ray that starts inside the enclosing circle but outside the shape meets it where the diamond’s closed form says', () => {
    // A diamond with sides 30 has |x| + |y| <= 21.21; its enclosing circle has radius 21.21. From 13 to the side of and 13
    // below its center (18.4 from it, outside the diamond) a vertical ray enters at |y| = 21.21 - 13: after 13 - 8.21 = 4.79.
    const want = 13 - (30 / Math.SQRT2 - 13);
    expect(hit(1, 13, 13, ray(0, 0))).toBeCloseTo(want, 6);
    const d = new VisualObject('diamond', 13, 13, -3, 30), r = ray(0, 0);
    d.rayIntersection(r);
    expect(r.length).toBeCloseTo(want, 9);
  });
});

// ---------------------------------------------------------------- the information ensemble

describe('the ensemble for the information analysis (visualEnsemble)', () => {
  const s = visualAgent.defaultParams();
  const e = visualEnsemble(s, { perShape: 8 });
  const stim = (key: string) => e.stimuli.find((q) => q.key === key)!;
  // Eight offsets evenly spaced over [-50, 50]: -50, -35.7, -21.4, -7.1, 7.1, 21.4, 35.7, 50
  const offsets = Array.from({ length: 8 }, (_, k) => -50 + (100 * k) / 7);

  it('has the circles first, then the lines, coded 0 and 1; the side and the quarter of the range each object starts in', () => {
    expect(e.trials).toBe(16);
    expect(Array.from(stim('shape').values)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(Array.from(stim('side').values)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1]);
    // Quarters of [-50, 50]: [-50, -25), [-25, 0), [0, 25), [25, 50]; the right end belongs to the last
    expect(Array.from(stim('offset').values)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 0, 0, 1, 1, 2, 2, 3, 3]);
    for (const q of e.stimuli) for (const v of q.values) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(q.categories.length); }
  });

  it('holds each trial as the trial itself runs: the offset at the start, the fixture’s outputs for the trials the C++ ran', () => {
    const relX = e.channels.find((c) => c.key === 'relX')!;
    for (let k = 0; k < 16; k++) {
      expect(relX.data[k][0]).toBeCloseTo(-offsets[k % 8], 12);
      expect(relX.data[k].length).toBe(e.t.length);
    }
    expect(e.t.length).toBe(868);
    expect(e.t[0]).toBe(0);
    expect(e.t[867]).toBeCloseTo(86.7, 9);
    // With seven trials a shape the offsets are -50, -33.3, ..., 0, ..., 50: trial 3 is the fixture's circleC and trial 10 its lineC
    const e7 = visualEnsemble(s, { perShape: 7 });
    for (const [k, name] of [[3, 'circleC'], [10, 'lineC']] as const) {
      const f = ref[name];
      expect(f.objectX).toBe(0);
      for (let i = 0; i < 14; i++) expect(maxRelErr(e7.channels[i + 1].data[k].subarray(1), f.outputs[i]), `${name} o${i + 1}`).toBeLessThan(1e-9);
      expect(e7.channels[1].key).toBe('o1');
    }
  });
});

// ---------------------------------------------------------------- figures of the explorable

describe('what the rays report (rayInputs, rayEnds)', () => {
  it('rayInputs is 10 (220 − length) / 220 of the ray lengths the C++ computed, and 0 for every ray with nothing in view', () => {
    for (const name of ['circleB', 'lineB', 'circleD', 'lineE']) {
      const f = ref[name], shape = name.startsWith('line') ? 'line' as const : 'circle' as const;
      let touched = 0;
      // The agent has not moved far in the first steps; use the steps where the fixture gives both positions: before step
      // k the agent is at agentX[k - 1] and the object at objectY[k - 1]
      for (const k of [300, 500, 700, 800, 860]) {
        const lengths = f.rays.slice(k * NumRays, (k + 1) * NumRays);
        const got = rayInputs(shape, f.objectX - f.agentX[k - 1], f.objectY[k - 1]);
        for (let r = 0; r < NumRays; r++) {
          expect(Math.abs(got[r] - (InputGain * (MaxRayLength - lengths[r])) / MaxRayLength), `${name} step ${k} ray ${r + 1}`).toBeLessThan(1e-9);
          if (lengths[r] < MaxRayLength) touched++;
        }
      }
      expect(touched, name).toBeGreaterThan(3);
    }
    expect(rayInputs('circle', 150, 100)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    // Straight overhead at height 100, the middle ray starts at 15 and meets the circle (radius 15) at 85: length 70
    expect(rayInputs('circle', 0, 100)[3]).toBeCloseTo((10 * (220 - 70)) / 220, 12);
  });

  it('rayEnds: a ray that touches a circle ends on it, one that touches a line ends at its height, and one that misses is 220 long', () => {
    const cases: [number, number][] = [[0, 100], [12, 150], [-20, 80], [5, 40]];
    for (const [ox, oy] of cases) {
      const inputs = rayInputs('circle', ox, oy), ends = rayEnds('circle', ox, oy);
      let hits = 0;
      ends.forEach(([x, y], i) => {
        // Every ray leaves the body's edge (radius 15) at its own angle: -15°, -10°, ..., 15° from vertical
        const theta = -VisualAngle / 2 + (i * VisualAngle) / 6;
        expect(Math.atan2(x, y)).toBeCloseTo(theta, 9);
        if (inputs[i] > 0) { hits++; expect(Math.hypot(x - ox, y - oy)).toBeCloseTo(15, 6); } else expect(Math.hypot(x, y)).toBeCloseTo(15 + 220, 9);
      });
      expect(hits).toBeGreaterThan(0);
    }
    const ends = rayEnds('line', 0, 120), inputs = rayInputs('line', 0, 120);
    expect(inputs.filter((v) => v > 0).length).toBeGreaterThan(2);
    ends.forEach(([, y], i) => { if (inputs[i] > 0) expect(y).toBeCloseTo(120, 9); });
  });
});

describe('the steady-state velocity field', () => {
  it('samples the middle of each cell between the body’s top (15) and the starting height (275), row by row from the bottom', () => {
    const f = velocityField(categorizer, 'circle', 4, 2, 40);
    // Two rows over [15, 275]: centers at 15 + 65 and 15 + 195. Four columns over [-40, 40]: -30, -10, 10, 30.
    expect(f.ys).toEqual([80, 210]);
    expect(f.xs).toEqual([-30, -10, 10, 30]);
    expect(START_Y).toBe(275);
    expect(f.vx.length).toBe(8);
    let seen = 0;
    f.ys.forEach((y, j) => f.xs.forEach((x, i) => {
      const k = j * 4 + i, visible = rayInputs('circle', x, y).some((v) => v > 0);
      expect(f.visible[k]).toBe(visible);
      if (visible) { seen++; expect(f.vx[k]).toBe(steadyVelocity(categorizer, 'circle', x, y).vx); } else expect(f.vx[k]).toBe(0);
    }));
    expect(seen).toBeGreaterThanOrEqual(4);
    // Not all the same: the test above would pass for a field that ignored where the object is
    expect(new Set(f.vx.map((v) => v.toFixed(3))).size).toBeGreaterThan(2);
  });

  it('what the rays report is mirrored when the object is: ray k at x reads what ray 8 − k reads at −x', () => {
    for (const shape of ['circle', 'line'] as const) for (const [x, y] of [[12, 60], [-25, 120], [4, 200]]) {
      const a = rayInputs(shape, x, y), b = rayInputs(shape, -x, y).reverse();
      expect(a.some((v) => v > 0)).toBe(true);
      a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));
    }
  });

  it('a trial’s path over the field is the object relative to the agent: it starts at the offset and the top, and ends at the trial’s result', () => {
    const path = trialPath(categorizer, 'circle', 25);
    expect(path[0]).toEqual([25, 275]);
    const dx = runTrial(CTRNN.fromParams(categorizer), { shape: 'circle', offset: 25, vy: -3, size: 30 }, 0.1);
    // runTrial returns agent x - object x; the path holds object x - agent x
    expect(path[path.length - 1][0]).toBeCloseTo(-dx, 12);
    expect(path.length).toBe(868);
    expect(path[path.length - 1][1]).toBeLessThanOrEqual(15);
    expect(path[path.length - 2][1]).toBeGreaterThan(15);
  });

  it('an object that changes shape: never switched it is the trial of the shape it started as, switched at once the trial of the other; the grid has a row per offset', () => {
    const run = (shape: 'circle' | 'line', offset: number) => runTrial(CTRNN.fromParams(categorizer), { shape, offset, vy: -3, size: 30 }, 0.1);
    // A trial lasts 86.7 time units, so a switch at 1000 never happens, and one at 0 happens before the first step
    for (const offset of [-30, 10, 20]) {
      expect(switchTrial(categorizer, 'circle', offset, 1000)).toBe(run('circle', offset));
      expect(switchTrial(categorizer, 'circle', offset, 0)).toBe(run('line', offset));
      expect(switchTrial(categorizer, 'line', offset, 1000)).toBe(run('line', offset));
      expect(switchTrial(categorizer, 'line', offset, 0)).toBe(run('circle', offset));
    }
    // The grid: caught (within CATCH_DISTANCE of the agent at the end) per offset (rows) and switch time (columns).
    // This agent avoids lines and catches the circles from -30 and 20 (ending 5.0 and 0.8 away) but not the one from 10
    // (163.5 away), so the rows differ and a grid indexed the other way round would not pass
    const offsets = [-30, 10, 20], grid = switchGrid(categorizer, 'circle', offsets, [0, 1000]);
    expect(grid).toEqual(offsets.map((off) => [Math.abs(run('line', off)) < CATCH_DISTANCE, Math.abs(run('circle', off)) < CATCH_DISTANCE]));
    expect(grid).toEqual([[false, true], [false, false], [false, true]]);
    expect(CATCH_DISTANCE).toBe(15);
    // The time of the switch matters between the two ends: from offset 20, at 5 it is avoided and at 80 caught (Beer 2003, Fig. 8B)
    expect(switchGrid(categorizer, 'circle', [20], [5, 80])).toEqual([[false, true]]);
  });
});
