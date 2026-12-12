// The engine-independent exp, sin and cos: within 1 ulp of the engine's own, and the same bits everywhere (the hash
// below was taken in Node; the explorable's browser check takes it again in Chrome).

import { describe, expect, it } from 'vitest';
import { detCos, detExp, detSin } from '../src/sim/core/detmath';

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
  });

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
