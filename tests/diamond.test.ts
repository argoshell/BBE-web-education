// The shapes this site adds to the visual agent's world after Beer (2003): diamonds and the hybrids between a circle and a
// diamond (src/sim/agents/visual/body.ts). There is no C++ for them, so they are checked against geometry.

import { describe, expect, it } from 'vitest';
import { hybridRadius, MaxRayLength, VisualObject, type Ray } from '../src/sim/agents/visual/body';
import { CTRNN } from '../src/sim/core/ctrnn';
import { decodeVisual, defaultVisualRanges, genes, runTrial, trialShapes, visualAgent } from '../src/sim/agents/visual';
import { categorizer } from '../src/sim/agents/visual/explore';

/** A ray from (x0, 0) at an angle from vertical, as the agent's rays are held. */
function ray(x0: number, theta: number): Ray {
  const vertical = Math.abs(theta) < 1e-7;
  const m = vertical ? Infinity : 1 / Math.tan(theta);
  return { m, b: vertical ? 0 : -m * x0, startX: x0, startY: 0, length: MaxRayLength };
}
const hit = (o: VisualObject, r: Ray) => { o.rayIntersection(r); return r.length; };
const obj = (shape: 'circle' | 'diamond' | 'hybrid', x: number, y: number, alpha = 0) => { const o = new VisualObject(shape, x, y, -3, 30); o.alpha = alpha; return o; };

describe('diamonds and hybrids', () => {
  const H = 30 / Math.SQRT2;

  it('a diamond with sides of 30 is 42.43 wide and tall', () => {
    expect(2 * H).toBeCloseTo(42.43, 2);
    // Straight up from below its center: the bottom corner
    expect(hit(obj('diamond', 0, 100), ray(0, 0))).toBeCloseTo(100 - H, 9);
    // Straight up 10 to the side: the lower edge, 10 higher
    expect(hit(obj('diamond', 0, 100), ray(10, 0))).toBeCloseTo(100 - H + 10, 9);
    expect(hit(obj('diamond', 0, 100), ray(-10, 0))).toBeCloseTo(100 - H + 10, 9);
    // Just past a side corner it is missed
    expect(hit(obj('diamond', 0, 100), ray(H - 0.01, 0))).toBeLessThan(101);
    expect(hit(obj('diamond', 0, 100), ray(H + 0.01, 0))).toBe(MaxRayLength);
  });

  it('a slanted ray meets a diamond where a fine march along it first enters |x| + |y| ≤ h', () => {
    for (const [x0, theta, cx, cy] of [[0, 0.2, 20, 120], [5, -0.26, -30, 150], [0, 0.1, 30, 200], [-3, 0.15, 0, 60], [0, -0.05, 10, 30]]) {
      const r = ray(x0, theta), got = hit(obj('diamond', cx, cy), r);
      let want = MaxRayLength;
      for (let s = 0; s < MaxRayLength; s += 0.001) {
        const x = x0 + s * Math.sin(theta), y = s * Math.cos(theta);
        if (Math.abs(x - cx) + Math.abs(y - cy) <= H) { want = s; break; }
      }
      if (want === MaxRayLength) expect(got).toBe(MaxRayLength); else expect(Math.abs(got - want)).toBeLessThan(0.002);
    }
  });

  it('the hybrid is the circle at 0 and the diamond at 1, and lies between them in between', () => {
    expect(hybridRadius(0.3, 0, 30)).toBe(15);
    expect(hybridRadius(0, 1, 30)).toBeCloseTo(H, 12);
    expect(hybridRadius(Math.PI / 4, 1, 30)).toBeCloseTo(15, 12);
    for (const [x0, theta, cx, cy] of [[0, 0.2, 20, 120], [5, -0.26, -30, 150], [0, 0, 4, 90], [-3, 0.15, 0, 60], [0, -0.05, 10, 30], [0, 0.26, 60, 200]]) {
      const circle = hit(obj('circle', cx, cy), ray(x0, theta)), diamond = hit(obj('diamond', cx, cy), ray(x0, theta));
      expect(Math.abs(hit(obj('hybrid', cx, cy, 0), ray(x0, theta)) - circle)).toBeLessThan(1e-6);
      expect(Math.abs(hit(obj('hybrid', cx, cy, 1), ray(x0, theta)) - diamond)).toBeLessThan(1e-6);
      const half = hit(obj('hybrid', cx, cy, 0.5), ray(x0, theta));
      if (circle < MaxRayLength && diamond < MaxRayLength) { expect(half).toBeGreaterThanOrEqual(Math.min(circle, diamond) - 1e-6); expect(half).toBeLessThanOrEqual(Math.max(circle, diamond) + 1e-6); }
    }
  });
});

describe('trials with diamonds', () => {
  it('a trial set avoids lines unless it says diamonds', () => {
    expect(trialShapes({ count: 10, range: 50, vy: -3, size: 30 })).toEqual(['circle', 'line']);
    expect(trialShapes({ count: 24, range: 50, vy: -3, size: 30, other: 'diamond' })).toEqual(['circle', 'diamond']);
  });

  it('the symmetric genome has the 47 parameters of Beer (1996), and the sensors’ bias can have its own range', () => {
    expect(genes(true).length).toBe(47);
    const g = new Array(47).fill(0.5);
    expect(decodeVisual(g, true, defaultVisualRanges).biases[0]).toBeCloseTo(2.5, 12);
    const c = decodeVisual(g, true, { ...defaultVisualRanges, sensorBias: [-10, 0] });
    expect(c.biases[0]).toBeCloseTo(-2.5, 12);
    expect(c.biases[6]).toBeCloseTo(-2.5, 12);
    // The other neurons keep the common range
    expect(c.biases[7]).toBeCloseTo(2.5, 12);
  });

  it('a hybrid at 0 and at 1 gives the same trial as a circle and a diamond, and fitness with diamonds is a mean of trial scores', () => {
    const ns = CTRNN.fromParams(categorizer), t = { offset: 20, vy: -3, size: 30 };
    expect(runTrial(ns, { ...t, shape: 'hybrid', alpha: 0 }, 0.1)).toBeCloseTo(runTrial(ns, { ...t, shape: 'circle' }, 0.1), 3);
    expect(runTrial(ns, { ...t, shape: 'hybrid', alpha: 1 }, 0.1)).toBeCloseTo(runTrial(ns, { ...t, shape: 'diamond' }, 0.1), 3);
    const evo = { symmetric: true, ranges: defaultVisualRanges, trials: { count: 4, range: 50, vy: -3, size: 30, other: 'diamond' as const }, dt: 0.1, maxDistance: 45 };
    const f = visualAgent.evaluate(new Array(47).fill(0.1), evo, null as never);
    expect(f).toBeGreaterThanOrEqual(0);
    expect(f).toBeLessThanOrEqual(1);
  });
});
