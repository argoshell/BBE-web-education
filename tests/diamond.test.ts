// The shapes this site adds to the visual agent's world after Beer (2003): diamonds and the hybrids between a circle and a
// diamond (src/sim/agents/visual/body.ts). There is no C++ for them, so they are checked against geometry.

import { describe, expect, it } from 'vitest';
import { hybridRadius, MaxRayLength, VisualObject, type Ray } from '../src/sim/agents/visual/body';
import { CTRNN } from '../src/sim/core/ctrnn';
import { decodeVisual, defaultVisualRanges, genes, runTrial, trialShapes, visualAgent } from '../src/sim/agents/visual';
import { categorizer } from '../src/sim/agents/visual/explore';
import { RandomState } from '../src/sim/core/random';
import { trialScore } from '../src/sim/agents/visual';
import type { CTRNNParams } from '../src/sim/core/ctrnn';
import type { ObjectShape } from '../src/sim/agents/visual/body';
import presets from '../src/sim/agents/visual/evolvedPresets.json';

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

  it('a hybrid at 0 and at 1 gives the same trial as a circle and a diamond', () => {
    const ns = CTRNN.fromParams(categorizer), t = { offset: 20, vy: -3, size: 30 };
    expect(runTrial(ns, { ...t, shape: 'hybrid', alpha: 0 }, 0.1)).toBeCloseTo(runTrial(ns, { ...t, shape: 'circle' }, 0.1), 3);
    expect(runTrial(ns, { ...t, shape: 'hybrid', alpha: 1 }, 0.1)).toBeCloseTo(runTrial(ns, { ...t, shape: 'diamond' }, 0.1), 3);
  });

  it('fitness with diamonds is the mean score over circles to catch and diamonds to avoid, not lines', () => {
    const trials = { count: 4, range: 50, vy: -3, size: 30 };
    const evo = (other: 'line' | 'diamond') => ({ symmetric: true, ranges: defaultVisualRanges, trials: { ...trials, other }, dt: 0.1, maxDistance: 45 });
    // A genome whose agent moves (a different value for every gene)
    const g = Float64Array.from({ length: 47 }, (_, k) => -0.9 + (1.7 * (k + 0.37)) / 47);
    const ns = CTRNN.fromParams(decodeVisual(g, true, defaultVisualRanges));
    // By hand: 1 - d for each circle and d for each object to avoid, d = min(|final offset|, 45) / 45, at offsets -50, -16.7, 16.7, 50
    const mean = (other: ObjectShape) => {
      let total = 0;
      for (const offset of [-50, -50 / 3, 50 / 3, 50]) for (const shape of ['circle', other] as const)
        total += trialScore(shape, runTrial(ns, { shape, offset, vy: -3, size: 30 }, 0.1), 45);
      return total / 8;
    };
    const withDiamonds = visualAgent.evaluate(g, evo('diamond'), null as never), withLines = visualAgent.evaluate(g, evo('line'), null as never);
    expect(withDiamonds).toBeCloseTo(mean('diamond'), 12);
    expect(withLines).toBeCloseTo(mean('line'), 12);
    // The two differ for this agent (by 1.4e-4, against the 1e-12 of the comparisons above), so the shape to avoid is not ignored
    expect(Math.abs(withDiamonds - withLines)).toBeGreaterThan(1e-5);
    expect(trialScore('diamond', 9, 45)).toBeCloseTo(0.2, 12);
    expect(trialScore('circle', 9, 45)).toBeCloseTo(0.8, 12);
    expect(trialScore('line', -60, 45)).toBe(1);
  });
});

// Beer (2003) reports, for his best circle/diamond agent: 99.83% on the 24 evaluation trials and 97.08% on 10,000 random
// ones (section 4); width as the feature that decides (section 5); performance that falls sharply when the interneurons
// respond faster (section 7.1). His circuit is not printed, so these are checked on agents evolved here by his protocol
// (scripts/evolve-categorizer.ts; measured in full by scripts/categorizer-report.ts).
describe('the circle/diamond agents evolved here, against the figures of Beer (2003)', () => {
  const agents = (presets as { name: string; fitness: number; circuit: CTRNNParams }[]).filter((p) => p.name.includes('diamond'));
  const OFFSETS = Array.from({ length: 24 }, (_, k) => -50 + (100 * k) / 23);
  const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
  const run = (c: CTRNNParams) => { const ns = CTRNN.fromParams(c); return (shape: ObjectShape, offset: number, size = 30) => runTrial(ns, { shape, offset, vy: -3, size }, 0.1); };
  const evalScore = (c: CTRNNParams) => { const dx = run(c); return mean((['circle', 'diamond'] as const).flatMap((s) => OFFSETS.map((o) => trialScore(s, dx(s, o), 45)))); };

  it('five agents, each over 99.5% on the 24 evaluation offsets a shape', () => {
    expect(agents.length).toBe(5);
    for (const a of agents) { const f = evalScore(a.circuit); expect(f).toBeGreaterThan(0.995); expect(Math.abs(f - a.fitness)).toBeLessThan(0.002); }
  });

  it('between 95% and 98% on random trials, the best within half a point of the paper’s 97.08%', () => {
    const scores = agents.map((a) => {
      const dx = run(a.circuit), rs = new RandomState(7), s: number[] = [];
      for (let k = 0; k < 1500; k++) for (const shape of ['circle', 'diamond'] as const) s.push(trialScore(shape, dx(shape, rs.uniformRandom(-50, 50)), 45));
      return mean(s);
    });
    for (const v of scores) { expect(v).toBeGreaterThan(0.945); expect(v).toBeLessThan(0.985); }
    expect(Math.max(...scores)).toBeGreaterThan(0.9658);
  }, 120000);

  it('all go by width: a circle as wide as a diamond is avoided, a diamond as wide as a circle is caught', () => {
    for (const a of agents) {
      const dx = run(a.circuit);
      expect(mean(OFFSETS.map((o) => trialScore('circle', dx('circle', o, 30 * Math.SQRT2), 45)))).toBeLessThan(0.2);
      expect(mean(OFFSETS.map((o) => trialScore('circle', dx('diamond', o, 30 / Math.SQRT2), 45)))).toBeGreaterThan(0.8);
    }
  });

  it('all lose performance when the interneurons respond twice as fast', () => {
    for (const a of agents) expect(evalScore({ ...a.circuit, taus: a.circuit.taus.map((t, i) => (i >= 7 && i <= 11 ? t / 2 : t)) })).toBeLessThan(0.9);
  });

  it('the circle/line agent of the Categorization page is well short of that: under 75% on random circles', () => {
    const dx = run(categorizer), rs = new RandomState(7), s: number[] = [];
    for (let k = 0; k < 1500; k++) s.push(trialScore('circle', dx('circle', rs.uniformRandom(-50, 50)), 45));
    expect(mean(s)).toBeLessThan(0.75);
    expect(mean(s)).toBeGreaterThan(0.64);
  }, 60000);
});
