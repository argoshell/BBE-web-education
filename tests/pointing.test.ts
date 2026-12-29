// Pointing finer than the rays (Beer 1996, section 6, on this site's evolved pointers): binary rays point at a handful of
// angles, graded rays to a fraction of a degree, the arm rests where the steady drive on it crosses zero, and the graded
// code only works for objects at arm's length (src/sim/agents/minimal/pointing.ts, src/sim/analysis/pointing.ts).

import { describe, expect, it } from 'vitest';
import presets from '../src/sim/agents/minimal/pointingPresets.json';
import { NEAR_OPTIMAL, OBJECT_MAX, pointAccuracy, pointTrial } from '../src/sim/agents/minimal/pointing';
import { angleGrid, deg, distanceErrors, HIT_RANGE, pointer, rayResponse, restAngles, sweep, tuning } from '../src/sim/analysis/pointing';

const B = pointer('binary'), G = pointer('fixed');

describe('the ray sensors', () => {
  it('near-optimal rays are graded across the object, binary rays answer any hit alike', () => {
    expect(HIT_RANGE[0]).toBeCloseTo(17, 6);
    expect(rayResponse(HIT_RANGE[0], NEAR_OPTIMAL.bias, NEAR_OPTIMAL.gain)).toBeGreaterThan(0.85);
    expect(rayResponse(HIT_RANGE[1], NEAR_OPTIMAL.bias, NEAR_OPTIMAL.gain)).toBeLessThan(0.01);
    const b = B.circuit.biases[0], g = B.circuit.gains[0];
    expect(rayResponse(HIT_RANGE[0], b, g)).toBeGreaterThan(0.99);
    expect(rayResponse(HIT_RANGE[1], b, g)).toBeGreaterThan(0.99);
    expect(rayResponse(220, b, g)).toBeLessThan(0.01);
  });

  it('binary tuning curves are steps; graded ones change smoothly and overlap', () => {
    const angles = angleGrid(101);
    const tb = tuning(B, angles), tg = tuning(G, angles);
    expect(tb.flat().every((v) => v < 0.01 || v > 0.99)).toBe(true);
    expect(tg.flat().filter((v) => v > 0.2 && v < 0.8).length).toBeGreaterThan(100);
    for (const row of tg) for (let k = 1; k < row.length; k++) expect(Math.abs(row[k] - row[k - 1])).toBeLessThan(0.15);
  });
});

describe('pointing', () => {
  it('reproduces the evolved fitness', () => {
    for (const p of presets as { key: 'binary' | 'fixed' | 'found'; fitness: number }[]) expect(pointAccuracy(pointer(p.key))).toBeCloseTo(p.fitness, 9);
  });

  it('comes to rest where the steady drive on the arm crosses zero', () => {
    // (at the extreme angles the arm can end against its stop instead)
    for (const p of [B, G]) for (const a of angleGrid(11).slice(1, -1)) {
      const rest = restAngles(p, a);
      expect(rest).toHaveLength(1);
      expect(Math.abs(deg(pointTrial(p, a).final - rest[0]))).toBeLessThan(0.05);
    }
  });

  it('points at a handful of angles with binary rays and within a fraction of a degree with graded ones', () => {
    const s = sweep(['binary', 'fixed']);
    const err = (k: string) => s.angles.reduce((e, a, i) => e + Math.abs(deg(a - s.finals[k][i])), 0) / s.angles.length;
    const distinct = (k: string) => new Set(s.finals[k].map((x) => deg(x).toFixed(1))).size;
    expect(distinct('binary')).toBeLessThanOrEqual(12);
    expect(err('binary')).toBeGreaterThan(1.5);
    expect(distinct('fixed')).toBeGreaterThanOrEqual(90);
    expect(err('fixed')).toBeLessThan(0.3);
    expect(err('fixed')).toBeLessThan(err('binary') / 5);
  });

  it('can find the graded setting by evolution', () => {
    const f = pointer('found');
    expect(Math.abs(f.circuit.biases[0] - NEAR_OPTIMAL.bias)).toBeLessThan(0.5);
    expect(pointAccuracy(f)).toBeGreaterThan(0.985);
    expect(B.circuit.biases[0]).toBeGreaterThan(-2);
  });
});

describe('the object angles tried', () => {
  it('run evenly from one end of the range to the other, ends included', () => {
    expect(angleGrid(5, 0.8)).toEqual([-0.8, -0.4, 0, 0.4, 0.8].map((v) => expect.closeTo(v, 12)));
    const g = angleGrid(31);
    expect(g.length).toBe(31);
    expect(g[0]).toBe(-OBJECT_MAX);
    expect(g[30]).toBeCloseTo(OBJECT_MAX, 12);
    expect(g[15]).toBeCloseTo(0, 12);
  });
});

describe('objects away from arm’s length', () => {
  it('break the graded code but hardly the binary one', () => {
    const e = distanceErrors(['binary', 'fixed'], [40, 45, 50]);
    // In degrees: at arm's length (45) these are the mean |object angle - final arm angle| of the trials themselves
    for (const [key, p] of [['binary', B], ['fixed', G]] as const) {
      const angles = angleGrid(31);
      const direct = angles.reduce((s, a) => s + Math.abs(deg(a - pointTrial(p, a).final)), 0) / 31;
      expect(e[key][1]).toBeCloseTo(direct, 9);
    }
    // about 2 degrees for binary rays (they point at a handful of angles), 0.2 for graded ones
    expect(e.binary[1]).toBeGreaterThan(1.5);
    expect(e.fixed[1]).toBeGreaterThan(0.1);
    expect(e.fixed[1]).toBeLessThan(0.3);
    expect(e.fixed[0]).toBeGreaterThan(4 * e.fixed[1]);
    expect(e.fixed[2]).toBeGreaterThan(4 * e.fixed[1]);
    expect(e.fixed[0]).toBeGreaterThan(e.binary[0]);
    expect(e.fixed[2]).toBeGreaterThan(e.binary[2]);
    expect(Math.max(...e.binary)).toBeLessThan(3);
  }, 60000);
});
