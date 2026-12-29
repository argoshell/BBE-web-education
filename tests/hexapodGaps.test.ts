// Pieces of the six-legged insect that the walking tests in insect.test.ts leave open: the hills it walks over, the
// support polygon, growing in place, the genome's ranges and the share of a run spent without support.
import { describe, expect, it } from 'vitest';
import { defaultInsectBody, hullContains, Insect, NUM_LEGS, type InsectController } from '../src/sim/agents/hexapod/body';
import { decodeInsect, defaultInsectRun, evaluateInsect, INSECT_GENOME_SIZE, makeInsect } from '../src/sim/agents/hexapod/insect';
import insectJson from '../src/sim/agents/hexapod/insectWalker.json';
import { HILL_WAVELENGTH, hillHeight, hillSlope } from '../src/sim/agents/hexapod/terrain';
import { decodeGenome, defaultRanges } from '../src/sim/agents/legged/walker';
import { RandomState } from '../src/sim/core/random';

const evolved = (insectJson as unknown as { controller: InsectController }).controller;

describe('rolling hills (terrain.ts)', () => {
  const L = HILL_WAVELENGTH, rad = (deg: number) => (deg * Math.PI) / 180;

  it('the slope is steepest a quarter of the way along a hill, where it is exactly the stated number of degrees', () => {
    for (const deg of [5, 20, 35]) {
      // sin = 1 at a quarter wavelength and -1 at three quarters: atan(tan(deg)) = deg, uphill then downhill
      expect(hillSlope(L / 4, deg)).toBeCloseTo(rad(deg), 12);
      expect(hillSlope((3 * L) / 4, deg)).toBeCloseTo(-rad(deg), 12);
      // flat in the valleys and on the crests
      for (const x of [0, L / 2, L]) expect(Math.abs(hillSlope(x, deg))).toBeLessThan(1e-12);
      // nowhere steeper than that
      let steepest = 0;
      for (let x = 0; x <= L; x += L / 720) steepest = Math.max(steepest, Math.abs(hillSlope(x, deg)));
      expect(steepest).toBeCloseTo(rad(deg), 12);
    }
  });

  it('slope and height repeat once per wavelength', () => {
    for (const x of [-50, 13, 77.5, 201, 333]) {
      expect(hillSlope(x + L, 20)).toBeCloseTo(hillSlope(x, 20), 12);
      expect(hillHeight(x + L, 20)).toBeCloseTo(hillHeight(x, 20), 9);
      // and not sooner: half a wavelength on, the ground tilts the other way
      expect(hillSlope(x + L / 2, 20)).toBeCloseTo(-hillSlope(x, 20), 12);
    }
  });

  it('the drawn height is the ground the slope describes: its derivative is the tangent of the slope', () => {
    const h = 1e-4;
    for (const deg of [10, 20]) for (let x = -40; x <= 400; x += 23) {
      const rise = (hillHeight(x + h, deg) - hillHeight(x - h, deg)) / (2 * h); // central difference, error ~ h^2
      expect(rise).toBeCloseTo(Math.tan(hillSlope(x, deg)), 7);
    }
  });

  it('valleys at 0 and one wavelength, the crest halfway, at a height that follows from the steepest slope', () => {
    // integrating tan(deg) sin(2 pi x / L) from the valley to the crest gives tan(deg) L / pi
    const deg = 20, rise = (Math.tan(rad(deg)) * L) / Math.PI;
    expect(hillHeight(L / 2, deg) - hillHeight(0, deg)).toBeCloseTo(rise, 9);
    // centered on zero: the crest is as far above as the valley is below
    expect(hillHeight(L / 2, deg)).toBeCloseTo(-hillHeight(0, deg), 9);
    expect(hillHeight(L / 2, deg)).toBeGreaterThan(0);
    expect(Math.abs(hillHeight(L / 4, deg))).toBeLessThan(1e-9);
  });
});

describe('the support polygon (hullContains and the buffer version the insect uses each step)', () => {
  type Pt = [number, number];
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  /**
   * An independent test of the same thing: a point is in the convex hull of a set that is not all on one line exactly
   * when it lies in (or on the edge of) a triangle of three of its points (Caratheodory's theorem).
   */
  const inSomeTriangle = (pts: Pt[], p: Pt) => {
    for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) for (let c = b + 1; c < pts.length; c++) {
      const area = cross(pts[a], pts[b], pts[c]);
      if (area === 0) continue;
      const s = Math.sign(area);
      if (s * cross(pts[a], pts[b], p) >= 0 && s * cross(pts[b], pts[c], p) >= 0 && s * cross(pts[c], pts[a], p) >= 0) return true;
    }
    return false;
  };
  /** Insect.supported() with feet down at these points and the center of mass at (px, py). */
  const supported = (pts: Pt[], px: number, py: number) => {
    const ins = new Insect(evolved);
    ins.cx = px;
    for (let l = 0; l < NUM_LEGS; l++) {
      const leg = ins.legs[l];
      if (l < pts.length) { leg.footState = 1; leg.footX = pts[l][0]; leg.footY = pts[l][1] - py; } else leg.footState = 0;
    }
    return ins.supported();
  };

  it('three points on one vertical line: the points must be ordered by x first, then y', () => {
    // The hull is the triangle (2,0), (3,0), (3,3); (3,1) lies on its vertical edge. The point (2.5, 1) is inside:
    // above y = 0, left of x = 3 and below the edge y = 3 (x - 2) = 1.5. (1.5, 1) is left of every point.
    const pts: Pt[] = [[3, 1], [3, 3], [3, 0], [2, 0]];
    expect(hullContains(pts, 2.5, 1)).toBe(true);
    expect(hullContains(pts, 2.5, 2)).toBe(false);
    expect(hullContains(pts, 1.5, 1)).toBe(false);
    expect(supported(pts, 2.5, 1)).toBe(true);
    expect(supported(pts, 2.5, 2)).toBe(false);
  });

  it('a shallow corner still counts: a flat triangle of unit size contains the points inside it', () => {
    // (0.5, -0.2) is halfway down the triangle (0,0), (1,0), (0.5,-0.4), whose area is only 0.2
    const tri: Pt[] = [[0, 0], [0.5, -0.4], [1, 0]];
    expect(hullContains(tri, 0.5, -0.2)).toBe(true);
    expect(hullContains(tri, 0.5, -0.5)).toBe(false);
    expect(hullContains(tri, 0.5, 0.1)).toBe(false);
    expect(supported(tri, 0.5, -0.2)).toBe(true);
    expect(supported(tri, 0.5, -0.5)).toBe(false);
  });

  it('agrees with the triangle test, and the two versions with each other, for 400 sets of 3 to 6 points on a grid', () => {
    // Whole-number coordinates make every cross product exact, and put many points in line with each other
    const rs = new RandomState(11);
    let inside = 0, outside = 0;
    for (let trial = 0; trial < 400; trial++) {
      const n = 3 + (trial % 4);
      const pts: Pt[] = Array.from({ length: n }, () => [rs.uniformRandomInteger(0, 4), rs.uniformRandomInteger(0, 4)]);
      for (let x = -0.5; x <= 4.5; x += 0.5) for (let y = -0.5; y <= 4.5; y += 0.5) {
        const want = inSomeTriangle(pts, [x, y]);
        if (hullContains(pts, x, y) !== want) throw new Error(`hullContains(${JSON.stringify(pts)}, ${x}, ${y}) should be ${want}`);
        if (supported(pts, x, y) !== want) throw new Error(`supported() with feet at ${JSON.stringify(pts)} and the body at (${x}, ${y}) should be ${want}`);
        if (want) inside++; else outside++;
      }
    }
    expect(inside).toBeGreaterThan(5000);
    expect(outside).toBeGreaterThan(5000);
  });
});

describe('growing in place (Insect.resize)', () => {
  it('every length is scaled and each leg keeps its angle, whether its foot is up or down', () => {
    const ins = makeInsect(evolved, { ...defaultInsectRun, seed: 3 });
    for (let k = 0; k < 400; k++) ins.step(0.1);
    const down = ins.legs.filter((leg) => leg.footState === 1).length;
    expect(down).toBeGreaterThan(0);
    expect(down).toBeLessThan(NUM_LEGS);
    const angles = ins.legs.map((leg) => leg.angle), cx = ins.cx, g = 1.3, b = defaultInsectBody;
    ins.resize(g);
    expect(ins.body.leg.legLength).toBeCloseTo(b.leg.legLength * g, 12);
    expect(ins.body.halfWidth).toBeCloseTo(b.halfWidth * g, 12);
    expect(ins.cx).toBe(cx);
    for (let l = 0; l < NUM_LEGS; l++) {
      const leg = ins.legs[l], side = l < 3 ? -1 : 1;
      expect(leg.angle).toBe(angles[l]);
      expect(leg.jointX).toBeCloseTo(cx + b.segmentX[l % 3] * g, 12);
      expect(leg.jointY).toBeCloseTo(side * b.halfWidth * g, 12);
      // the foot is one (new) leg length from the joint, in the direction of the leg's angle: the angle the step
      // reads back from a planted foot is the one the leg had
      expect(Math.hypot(leg.footX - leg.jointX, leg.footY - leg.jointY)).toBeCloseTo(b.leg.legLength * g, 9);
      expect(Math.atan2(leg.footX - leg.jointX, side * (leg.footY - leg.jointY))).toBeCloseTo(angles[l], 12);
    }
  });
});

describe('the 50-parameter genome', () => {
  it('uses the ranges of the one-legged walker: time constants from 0.5 to 10, everything else from -16 to 16', () => {
    // The ranges the C++ fixture harness decodes walkers with (native/harness/fixtures.cpp, decodeWalker), which
    // reference.test.ts holds the walker's defaultRanges to
    const lo = decodeInsect(new Float64Array(INSECT_GENOME_SIZE).fill(-1)), mid = decodeInsect(new Float64Array(INSECT_GENOME_SIZE)), hi = decodeInsect(new Float64Array(INSECT_GENOME_SIZE).fill(1));
    const others = (c: InsectController) => [...c.leg.biases, ...c.leg.weights, ...c.sensorWeights, ...c.cross, ...c.inter];
    expect(lo.leg.taus).toEqual([0.5, 0.5, 0.5, 0.5, 0.5]);
    expect(hi.leg.taus).toEqual([10, 10, 10, 10, 10]);
    expect(mid.leg.taus).toEqual([5.25, 5.25, 5.25, 5.25, 5.25]);
    expect(others(lo)).toEqual(new Array(45).fill(-16));
    expect(others(hi)).toEqual(new Array(45).fill(16));
    expect(others(mid)).toEqual(new Array(45).fill(0));
    expect(hi.leg.gains).toEqual([1, 1, 1, 1, 1]);
  });

  it('its first 40 genes are a 5-neuron walker with a sensor, decoded as the walker module decodes them; then cross-body and along-the-side weights', () => {
    const rs = new RandomState(4);
    const g = Float64Array.from({ length: INSECT_GENOME_SIZE }, () => rs.uniformRandom(-1, 1));
    const c = decodeInsect(g), one = decodeGenome(g.subarray(0, 40), { controller: 'sensor', size: 5, ranges: defaultRanges });
    expect(c.leg).toEqual(one.circuit);
    expect(c.sensorWeights).toEqual(one.sensorWeights);
    for (let k = 0; k < 5; k++) {
      expect(c.cross[k]).toBeCloseTo(16 * g[40 + k], 12);
      expect(c.inter[k]).toBeCloseTo(16 * g[45 + k], 12);
    }
  });
});

describe('the share of a run without support (evaluateInsect)', () => {
  const blank = (bias: number): InsectController => ({
    leg: { size: 5, taus: [1, 1, 1, 1, 1], biases: [bias, 0, 0, 0, 0], gains: [1, 1, 1, 1, 1], weights: new Array(25).fill(0) },
    sensorWeights: [0, 0, 0, 0, 0], cross: [0, 0, 0, 0, 0], inter: [0, 0, 0, 0, 0],
  });

  it('an insect that never puts a foot down is unsupported on every step, and goes nowhere', () => {
    // foot neuron held near 0 (bias -16, no inputs): feet stay up, so no step has a support polygon
    const r = evaluateInsect(blank(-16), { ...defaultInsectRun, duration: 30 });
    expect(r.fallen).toBe(1);
    expect(r.speed).toBe(0);
  });

  it('is the number of unsupported steps over the number of steps, for an insect that stands up late', () => {
    // Each foot neuron (time constant 10, bias -3) is charged toward 6 by an interneuron held on: y = 6 (1 - e^(-t/10))
    // passes 3, where the foot goes down, at t = 10 ln 2 = 6.9. Until then no foot is down; after it all six are,
    // around the body, and the equal push and swing forces leave it standing.
    const c = blank(-3);
    c.leg.taus[0] = 10; c.leg.biases[3] = 16; c.leg.weights[3 * 5 + 0] = 6;
    const run = { ...defaultInsectRun, duration: 12, seed: 5 };
    const ins = makeInsect(c, run);
    let steps = 0, unsupported = 0;
    for (let t = 0; t < run.duration; t += run.dt) { ins.step(run.dt); steps++; if (!ins.stable) unsupported++; }
    expect(unsupported).toBeGreaterThan(65);
    expect(unsupported).toBeLessThan(74);
    expect(ins.legs.every((leg) => leg.footState === 1)).toBe(true);
    expect(evaluateInsect(c, run).fallen).toBeCloseTo(unsupported / steps, 12);
  });
});
