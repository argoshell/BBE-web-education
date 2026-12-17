// Computations as dynamical systems, for the explorable "A computer as a dynamical system" (Beer 2023, section 2).

import { describe, expect, it } from 'vitest';
import {
  euclidOrbit, euclidStep, euclidSteps, gcd, newtonMap, newtonRun, newtonStep, ROOTS, sharedSymbols, slowestStarts, symbolInterval, symbols,
} from '../src/sim/analysis/computer';

describe('Euclid\'s algorithm as an iterated map', () => {
  it('carries every start to a fixed point (gcd, 0), whose value is the output', () => {
    for (let a = 0; a <= 60; a++) for (let b = 0; b <= 60; b++) {
      if (a === 0 && b === 0) continue;
      const end = euclidOrbit(a, b).at(-1)!;
      expect(end[1]).toBe(0);
      expect(euclidStep(end[0], end[1])).toEqual(end);
      let x = a, y = b;
      while (y) [x, y] = [y, x % y];
      expect(end[0]).toBe(x);
    }
    expect(gcd(84, 36)).toBe(12);
  });

  it('runs longest from consecutive Fibonacci numbers (Lamé)', () => {
    expect(euclidSteps(55, 34)).toBe(8);
    expect(slowestStarts(60)).toEqual({ steps: 9, starts: [[34, 55]] });
    expect(slowestStarts(100)).toEqual({ steps: 10, starts: [[55, 89]] });
  });
});

describe('Newton\'s method for z^3 = 1 as an iterated map', () => {
  it('has the three roots as fixed points', () => {
    for (const [x, y] of ROOTS) {
      const [u, v] = newtonStep(x, y);
      expect(u).toBeCloseTo(x, 12);
      expect(v).toBeCloseTo(y, 12);
    }
  });

  it('splits the plane into three basins, two of them mirror images', () => {
    const m = newtonMap(240, 2);
    const count = [0, 0, 0, 0];
    for (const r of m.root) count[r + 1]++;
    expect(count[0]).toBe(0);
    expect(count[2]).toBe(count[3]);
    expect(count[1]).toBeGreaterThan(count[2]);
    // The positive real axis goes to 1
    for (const x of [0.2, 0.7, 1.5, 3]) expect(newtonRun(x, 0).root).toBe(0);
  });

  it('is slow from starts near the origin and near the basins\' borders', () => {
    expect(newtonRun(1.5, 0.3).steps).toBeLessThan(8);
    expect(newtonRun(0.03, 0.015).steps).toBeGreaterThanOrEqual(20);
    const m = newtonMap(300, 2);
    let slow = 0;
    for (const s of m.steps) if (s >= 15) slow++;
    expect(slow / m.steps.length).toBeGreaterThan(0.005);
    expect(slow / m.steps.length).toBeLessThan(0.05);
  });
});

describe('the logistic map read as symbols', () => {
  it('gives each word of symbols one interval of starts, about half as wide per symbol', () => {
    const words = ['L', 'R'];
    for (let k = 1; k < 8; k++) for (const w of [...words]) words.push(w + 'L', w + 'R');
    for (const w of words) {
      const [a, b] = symbolInterval(w);
      expect(b).toBeGreaterThan(a);
      for (const t of [0.1, 0.5, 0.9]) expect(symbols(a + t * (b - a), w.length)).toBe(w);
      // Widths shrink like 2^-n, up to the stretching near the ends
      expect(b - a).toBeLessThan(2.5 * 2 ** -w.length * Math.PI);
    }
  });

  it('keeps two starts together for about 3.3 symbols per decimal digit they share', () => {
    for (const x0 of [0.1, 0.3, 0.62, 0.9]) {
      const s9 = sharedSymbols(x0, x0 + 1e-9), s12 = sharedSymbols(x0, x0 + 1e-12);
      expect(s9).toBeGreaterThanOrEqual(25);
      expect(s9).toBeLessThanOrEqual(34);
      expect(s12).toBeGreaterThan(s9 + 5);
      expect(sharedSymbols(x0, x0 + 1e-10, 200)).toBeGreaterThanOrEqual(28);
    }
  });
});
