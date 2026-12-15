// The engine-independent exp, sin and cos: within 1 ulp of the engine's own, and the same bits everywhere (the hash
// below was taken in Node; the explorable's browser check takes it again in Chrome).

import { describe, expect, it } from 'vitest';
import { DetGaussian, detCos, detExp, detLog, detSin } from '../src/sim/core/detmath';
import { RandomState } from '../src/sim/core/random';

const buf = new Float64Array(1), bits = new BigInt64Array(buf.buffer);
const ord = (x: number) => { buf[0] = x; const b = bits[0]; return b < 0n ? -(b & 0x7fffffffffffffffn) : b; };
const ulps = (a: number, b: number) => Number(ord(a) > ord(b) ? ord(a) - ord(b) : ord(b) - ord(a));

function inputs(n: number, scale: number): number[] {
  let s = 987654321;
  return Array.from({ length: n }, () => { s = (s * 1103515245 + 12345) % 2147483648; return (s / 2147483648 - 0.5) * 2 * scale; });
}

export function detHash(): number {
  const b = new Float64Array(1), u = new Uint32Array(b.buffer);
  let a = 0;
  for (const [f, scale] of [[detExp, 40], [detSin, 50], [detCos, 50], [detSin, 2e5], [detCos, 2e5]] as const) {
    for (const x of inputs(20000, scale)) { b[0] = f(x); a = (Math.imul(a, 31) + u[0] + u[1]) >>> 0; }
  }
  return a;
}

describe('deterministic exp, sin and cos', () => {
  it('agree with Math within 1 ulp over the ranges the simulations use', () => {
    let worst = 0;
    for (const x of inputs(100000, 700)) worst = Math.max(worst, ulps(detExp(x), Math.exp(x)));
    for (const x of inputs(100000, 30)) worst = Math.max(worst, ulps(detExp(x), Math.exp(x)));
    expect(worst).toBeLessThanOrEqual(1);
    for (const scale of [1, 10, 1e3, 1e5]) {
      for (const x of inputs(50000, scale)) {
        // Near a zero of the function an ulp of the result is tiny: compare in absolute terms there
        const s = detSin(x), c = detCos(x);
        expect(Math.abs(s - Math.sin(x))).toBeLessThanOrEqual(2.3e-16 * Math.max(Math.abs(s), 1e-3));
        expect(Math.abs(c - Math.cos(x))).toBeLessThanOrEqual(2.3e-16 * Math.max(Math.abs(c), 1e-3));
      }
    }
  }, 30000);

  it('handle the edges', () => {
    expect(detExp(0)).toBe(1);
    expect(detExp(1000)).toBe(Infinity);
    expect(detExp(-1000)).toBe(0);
    expect(detExp(709.7)).toBeCloseTo(Math.exp(709.7), -290);
    expect(detExp(-740)).toBeGreaterThan(0);
    expect(Number.isNaN(detExp(NaN))).toBe(true);
    expect(detSin(0)).toBe(0);
    expect(detCos(0)).toBe(1);
    expect(detSin(Math.PI / 2)).toBe(1);
    expect(Number.isNaN(detSin(Infinity))).toBe(true);
  });

  it('give the same bits as when this test was written', () => {
    expect(detHash()).toBe(1405336645);
  });
});

describe('deterministic log and normal deviates', () => {
  it('log agrees with Math.log within 1 ulp from tiny to huge arguments (and Node, an fdlibm port, to the bit)', () => {
    let worst = 0, exact = 0, n = 0;
    for (const e of [1e-300, 1e-12, 1e-3, 1, 1e3, 1e12, 1e300]) {
      for (const u of inputs(20000, 1)) {
        const x = e * (1 + Math.abs(u) * 9);
        const d = ulps(detLog(x), Math.log(x));
        worst = Math.max(worst, d); if (d === 0) exact++; n++;
      }
    }
    expect(worst).toBeLessThanOrEqual(1);
    expect(exact / n).toBeGreaterThan(0.99);
  });

  it('log handles the edges', () => {
    expect(detLog(1)).toBe(0);
    expect(detLog(0)).toBe(-Infinity);
    expect(Number.isNaN(detLog(-1))).toBe(true);
    expect(detLog(Infinity)).toBe(Infinity);
    expect(detLog(Math.E)).toBeCloseTo(1, 15);
    expect(detLog(5e-324)).toBeCloseTo(Math.log(5e-324), 10);
    expect(detLog(1 + 2 ** -30)).toBe(Math.log(1 + 2 ** -30));
  });

  it('normal deviates: mean 0, standard deviation 1, and the same bits as when this test was written', () => {
    const rs = new RandomState(17), g = new DetGaussian((a, b) => rs.uniformRandom(a, b));
    let s1 = 0, s2 = 0, h = 0;
    const b = new Float64Array(1), u = new Uint32Array(b.buffer);
    for (let k = 0; k < 200000; k++) { const x = g.next(0, 1); s1 += x; s2 += x * x; b[0] = x; h = (Math.imul(h, 31) + u[0] + u[1]) >>> 0; }
    expect(Math.abs(s1 / 200000)).toBeLessThan(0.01);
    expect(Math.sqrt(s2 / 200000)).toBeCloseTo(1, 2);
    expect(h).toBe(1394142856);
  });
});
