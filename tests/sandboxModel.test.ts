// The sandbox's model language: what is read, what the names mean, and that the compiled functions (value, exact
// Jacobian, derivative with respect to a parameter) are right. Derivatives are checked against central differences;
// values against the same formulas written in TypeScript.

import { describe, expect, it } from 'vitest';
import { sigmoid } from '../src/sim/core/ctrnn';
import { RandomState } from '../src/sim/core/random';
import { ModelError, parseModel } from '../src/sim/sandbox/lang';
import { compileModel, FUNCTION_NAMES, type Model } from '../src/sim/sandbox/model';

/** The value of an expression in x, y (states) and a, b (parameters). */
function value(expr: string, x = 0.7, y = -1.3, a = 2, b = 0.5): number {
  const m = compileModel(`x' = ${expr}\ny' = 0\na = 2\nb = 0.5`);
  const p = Float64Array.from(m.p0);
  p[m.indexOfParam('a')] = a; p[m.indexOfParam('b')] = b;
  return m.rhs([x, y], p, 3, new Float64Array(2))[0];
}

function errorOf(text: string): ModelError {
  try { compileModel(text); } catch (e) { if (e instanceof ModelError) return e; throw e; }
  throw new Error(`no error for:\n${text}`);
}

/** Largest difference between the exact Jacobian and central differences, relative to the entries' size. */
function jacobianError(m: Model, x: number[], p: ArrayLike<number> = m.p0, t = 0.4): number {
  const n = x.length, J = m.jacobian(x, p, t, new Float64Array(n * n)), fp = new Float64Array(n), fm = new Float64Array(n);
  let worst = 0;
  for (let j = 0; j < n; j++) {
    const e = 1e-6 * Math.max(1, Math.abs(x[j])), xp = x.slice(), xm = x.slice();
    xp[j] += e; xm[j] -= e;
    m.rhs(xp, p, t, fp); m.rhs(xm, p, t, fm);
    for (let i = 0; i < n; i++) {
      const d = (fp[i] - fm[i]) / (2 * e);
      worst = Math.max(worst, Math.abs(J[i * n + j] - d) / (1 + Math.abs(d)));
    }
  }
  return worst;
}

function dparamError(m: Model, x: number[], t = 0.4): number {
  const n = x.length, out = new Float64Array(n), fp = new Float64Array(n), fm = new Float64Array(n);
  let worst = 0;
  for (let k = 0; k < m.params.length; k++) {
    const e = 1e-6 * Math.max(1, Math.abs(m.p0[k])), pp = Float64Array.from(m.p0), pm = Float64Array.from(m.p0);
    pp[k] += e; pm[k] -= e;
    m.dparam(x, m.p0, t, k, out); m.rhs(x, pp, t, fp); m.rhs(x, pm, t, fm);
    for (let i = 0; i < n; i++) {
      const d = (fp[i] - fm[i]) / (2 * e);
      worst = Math.max(worst, Math.abs(out[i] - d) / (1 + Math.abs(d)));
    }
  }
  return worst;
}

describe('sandbox language: arithmetic', () => {
  it('binds as mathematics does', () => {
    expect(value('1 + 2*3')).toBe(7);
    expect(value('(1 + 2)*3')).toBe(9);
    expect(value('1 - 2 - 3')).toBe(-4);
    expect(value('8/4/2')).toBe(1);
    expect(value('-2^2')).toBe(-4);
    expect(value('(-2)^2')).toBe(4);
    expect(value('2^3^2')).toBe(512);
    expect(value('2^-1')).toBe(0.5);
    expect(value('2*-3')).toBe(-6);
    expect(value('--3')).toBe(3);
    expect(value('+3 - +2')).toBe(1);
    expect(value('1e3 + 2.5e-1 + .5')).toBe(1000.75);
    expect(value('6/2*3')).toBe(9);
    expect(value('2*x^2', 3)).toBe(18);
    expect(value('-x^2', 3)).toBe(-9);
  });

  it('reads states, parameters, time and pi', () => {
    expect(value('x + 10*y + 100*a + 1000*b')).toBeCloseTo(0.7 - 13 + 200 + 500, 12);
    expect(value('t')).toBe(3);
    expect(value('pi')).toBe(Math.PI);
  });

  it('compares and combines conditions, giving 1 or 0', () => {
    expect(value('x > 0')).toBe(1);
    expect(value('x < 0')).toBe(0);
    expect(value('x >= 0.7')).toBe(1);
    expect(value('x <= 0.69')).toBe(0);
    expect(value('a == 2')).toBe(1);
    expect(value('a != 2')).toBe(0);
    expect(value('x > 0 and y > 0')).toBe(0);
    expect(value('x > 0 or y > 0')).toBe(1);
    expect(value('not x > 0')).toBe(0);
    expect(value('not (x > 0 and y > 0)')).toBe(1);
    // "and" binds tighter than "or"
    expect(value('1 > 0 or 1 > 0 and 0 > 1')).toBe(1);
    expect(value('1 + (x > 0)*2')).toBe(3);
  });

  it('if evaluates only the side it takes', () => {
    expect(value('if(x > 0, 5, 7)')).toBe(5);
    expect(value('if(x < 0, 5, 7)')).toBe(7);
    expect(value('if(y > 0, sqrt(y), 0)')).toBe(0);
    expect(value('if(y > 0, 1/0, 3) + 1')).toBe(4);
  });

  it('every built-in function gives the value of its definition', () => {
    const x = 0.7, y = -1.3;
    const cases: [string, number][] = [
      ['sigma(x)', sigmoid(x)], ['sigmoid(y)', sigmoid(y)], ['σ(x)', 1 / (1 + Math.exp(-x))], ['tanh(x)', Math.tanh(x)], ['exp(y)', Math.exp(y)],
      ['ln(x)', Math.log(x)], ['log(x)', Math.log(x)], ['log10(x)', Math.log10(x)], ['sqrt(x)', Math.sqrt(x)], ['cbrt(y)', Math.cbrt(y)],
      ['sin(x)', Math.sin(x)], ['cos(x)', Math.cos(x)], ['tan(x)', Math.tan(x)], ['asin(x)', Math.asin(x)], ['acos(x)', Math.acos(x)], ['atan(y)', Math.atan(y)],
      ['sinh(x)', Math.sinh(x)], ['cosh(x)', Math.cosh(x)], ['abs(y)', 1.3], ['sign(y)', -1], ['sign(0)', 0], ['step(y)', 0], ['step(x)', 1], ['step(0)', 1],
      ['floor(y)', -2], ['ceil(y)', -1], ['round(x)', 1], ['atan2(y, x)', Math.atan2(y, x)], ['mod(7, 3)', 1], ['mod(-1, 3)', 2], ['mod(7.5, 2)', 1.5],
      ['min(x, y)', y], ['max(x, y)', x], ['min(3, 1, 2)', 1], ['max(3, 1, 2, 5)', 5], ['clip(x, 0, 0.5)', 0.5], ['clip(y, -1, 1)', -1], ['clip(x, 0, 1)', x],
    ];
    for (const [text, want] of cases) expect(value(text), text).toBeCloseTo(want, 14);
    // Every name the language claims has a case above (the two random ones are tested with starts)
    const tested = new Set(cases.map(([s]) => s.slice(0, s.indexOf('('))));
    for (const name of FUNCTION_NAMES) if (!['if', 'uniform', 'normal'].includes(name)) expect(tested.has(name), name).toBe(true);
  });

  it('accepts the typographic forms a pasted formula carries', () => {
    expect(value('2 − 3')).toBe(-1);
    expect(value('2 · 3')).toBe(6);
    expect(value('2 × 3')).toBe(6);
    const m = compileModel('x′ = -x\ny’ = x');
    expect(m.states).toEqual(['x', 'y']);
  });
});

describe('sandbox language: statements', () => {
  it('tells states, parameters and auxiliary quantities apart, whatever the order of the lines', () => {
    const m = compileModel(`
      # Title of the model
      y' = z - b*y       // uses z, defined below
      z = 2*o + c
      o = sigma(x)
      x' = -a*x
      a = 2 in 0..10
      b = -3
      c = 0
      x(0) = 1.5
    `);
    expect(m.title).toBe('Title of the model');
    expect(m.kind).toBe('flow');
    expect(m.states).toEqual(['y', 'x']);
    expect(m.params.map((p) => p.name)).toEqual(['a', 'b', 'c']);
    expect(m.params.map((p) => [p.min, p.max])).toEqual([[0, 10], [-6, 0], [-1, 1]]);
    // z depends on o, so o is computed first
    expect(m.aux).toEqual(['o', 'z']);
    const out = m.rhs([0.25, 0.5], m.p0, 0, new Float64Array(2));
    expect(out[0]).toBeCloseTo(2 * sigmoid(0.5) + 0 - -3 * 0.25, 14);
    expect(out[1]).toBe(-1);
    expect(Array.from(m.auxAt([0.25, 0.5], m.p0, 0, new Float64Array(2)))).toEqual([sigmoid(0.5), 2 * sigmoid(0.5)]);
    expect(Array.from(m.init(m.p0, new RandomState(1), new Float64Array(2)))).toEqual([0, 1.5]);
    expect(m.autonomous).toBe(true);
    expect(m.random).toBe(false);
  });

  it('a parameter can be written as arithmetic on numbers; a formula in other names is auxiliary', () => {
    const m = compileModel("x' = k*x + w + q\nk = -2*pi/3\nw = sqrt(2)\nr = 2\nq = r^2");
    expect(m.params.map((p) => p.name)).toEqual(['k', 'w', 'r']);
    expect(m.p0[0]).toBeCloseTo((-2 * Math.PI) / 3, 15);
    expect(m.p0[1]).toBe(Math.SQRT2);
    expect(m.aux).toEqual(['q']);
    expect(m.rhs([0], m.p0, 0, new Float64Array(1))[0]).toBeCloseTo(Math.SQRT2 + 4, 14);
  });

  it('lists, tables, loops and sums unroll to scalars counted from 1', () => {
    const m = compileModel(`
      N = 3
      tau = [1, 2, 4]
      w = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
      k[i] = 0.5 for i in 1..N
      y[i]' = (sum(j in 1..N, w[j, i]*y[j]) - k[i]*y[i]) / tau[i] for i in 1..N
      y(0) = [1, 10, 100]
    `);
    expect(m.states).toEqual(['y[1]', 'y[2]', 'y[3]']);
    expect(m.params.map((p) => p.name)).toEqual(['N', 'tau[1]', 'tau[2]', 'tau[3]', 'w[1, 1]', 'w[1, 2]', 'w[1, 3]', 'w[2, 1]', 'w[2, 2]', 'w[2, 3]', 'w[3, 1]', 'w[3, 2]', 'w[3, 3]', 'k[1]', 'k[2]', 'k[3]']);
    expect(m.params[0].structural).toBe(true);
    expect(m.params[1].structural).toBe(false);
    expect(m.params[5]).toMatchObject({ base: 'w', idx: [1, 2], value: 2 });
    const y = [1, 10, 100];
    expect(Array.from(m.init(m.p0, new RandomState(1), new Float64Array(3)))).toEqual(y);
    const out = m.rhs(y, m.p0, 0, new Float64Array(3));
    // w[j, i] is from j to i: column i of the table feeds state i
    expect(out[0]).toBeCloseTo((1 * 1 + 4 * 10 + 7 * 100 - 0.5 * 1) / 1, 12);
    expect(out[1]).toBeCloseTo((2 * 1 + 5 * 10 + 8 * 100 - 0.5 * 10) / 2, 12);
    expect(out[2]).toBeCloseTo((3 * 1 + 6 * 10 + 9 * 100 - 0.5 * 100) / 4, 12);
  });

  it('indices can be computed, nested loops and products work, and a loop can be empty', () => {
    const m = compileModel(`
      N = 4
      x[i]' = x[mod(i, N) + 1] - x[i] for i in 1..N
      p = prod(i in 1..N, x[i])
      s = sum(i in 1..N, sum(j in i..N, 1))
      e = 1 + sum(i in 1..0, x[i])
      q[i, j] = i*10 + j for i in 1..2, j in 1..2
      z' = p + s + e + q[2, 1]
    `);
    const x = [2, 3, 5, 7, 0], out = m.rhs(x, m.p0, 0, new Float64Array(5));
    expect(Array.from(out.slice(0, 4))).toEqual([1, 2, 2, -5]);
    expect(out[4]).toBe(210 + 10 + 1 + 21);
    expect(m.params.map((p) => p.name)).toEqual(['N']);
  });

  it('functions of the reader’s own take arguments and see the model’s names', () => {
    const m = compileModel(`
      hill(x, K) = x^h/(K^h + x^h)
      twice(f) = 2*f
      h = 3
      a' = twice(hill(a, 2)) - a
    `);
    expect(m.rhs([4], m.p0, 0, new Float64Array(1))[0]).toBeCloseTo((2 * 64) / (8 + 64) - 4, 14);
    expect(jacobianError(m, [1.7])).toBeLessThan(1e-8);
  });

  it('a map gives the next value, and its settings default to one step at a time', () => {
    const m = compileModel('x(t+1) = r*x*(1 - x)\nr = 4\nx(0) = 0.2');
    expect(m.kind).toBe('map');
    expect(m.settings).toEqual({ method: 'euler', step: 1, duration: 100 });
    expect(m.rhs([0.2], m.p0, 0, new Float64Array(1))[0]).toBeCloseTo(0.64, 15);
  });

  it('settings: method, step and duration', () => {
    expect(compileModel("x' = -x").settings).toEqual({ method: 'rk4', step: 0.01, duration: 100 });
    expect(compileModel("x' = -x\nmethod euler\nstep 0.1\nduration 2*pi").settings).toEqual({ method: 'euler', step: 0.1, duration: 2 * Math.PI });
    // The same words still work as names when they are given a value
    const m = compileModel("x' = -step*x\nstep = 3");
    expect(m.params[0].name).toBe('step');
    expect(m.settings.step).toBe(0.01);
  });

  it('starts can use parameters and random draws; the same seed gives the same start', () => {
    const m = compileModel("x' = -x\ny' = -y\nz' = 0\na = 3\nx(0) = 2*a\ny(0) = uniform(-0.5, 0.5)\nz(0) = normal(10, 0.1)");
    expect(m.random).toBe(true);
    const s1 = m.init(m.p0, new RandomState(7), new Float64Array(3)), s2 = m.init(m.p0, new RandomState(7), new Float64Array(3)), s3 = m.init(m.p0, new RandomState(8), new Float64Array(3));
    expect(Array.from(s1)).toEqual(Array.from(s2));
    expect(s1[0]).toBe(6);
    expect(Math.abs(s1[1])).toBeLessThanOrEqual(0.5);
    expect(Math.abs(s1[2] - 10)).toBeLessThan(1);
    expect(s3[1]).not.toBe(s1[1]);
    // The draws are the site's own generator, in the order of the states
    const rs = new RandomState(7);
    expect(s1[1]).toBe(rs.uniformRandom(-0.5, 0.5));
    expect(s1[2]).toBe(rs.gaussianRandom(10, 0.01));
  });

  it('events jump states from the values before the jump; stop conditions are read', () => {
    const m = compileModel("x' = 1\ny' = 0\nwhen x > 1: x = y, y = x\nstop when y > 5 or t > 100");
    expect(m.events.length).toBe(1);
    const x = Float64Array.of(2, 7);
    expect(m.events[0].cond(x, m.p0, 0)).toBe(1);
    m.events[0].apply(x, m.p0, 0, new RandomState(1));
    expect(Array.from(x)).toEqual([7, 2]);
    expect(m.events[0].cond([0.5, 0], m.p0, 0)).toBe(0);
    expect(m.stops[0].cond([0, 6], m.p0, 0)).toBe(1);
    expect(m.stops[0].cond([0, 1], m.p0, 0)).toBe(0);
    expect(m.stops[0].cond([0, 1], m.p0, 101)).toBe(1);
    expect(m.autonomous).toBe(false);
  });

  it('a statement can run over several lines inside brackets, and several can share a line', () => {
    const m = compileModel("x' = (a +\n  b +\n  1)\na = 1; b = 2");
    expect(m.rhs([0], m.p0, 0, new Float64Array(1))[0]).toBe(4);
  });

  it('knows whether time appears', () => {
    expect(compileModel("x' = -x").autonomous).toBe(true);
    expect(compileModel("x' = -x + sin(t)").autonomous).toBe(false);
    expect(compileModel("x' = -x + u\nu = if(t < 5, 1, 0)").autonomous).toBe(false);
    // A function's own argument named t is not time
    expect(compileModel("f(t) = 2*t\nx' = f(x)").autonomous).toBe(true);
  });
});

describe('sandbox language: errors say what and where', () => {
  const cases: [string, string, RegExp, number][] = [
    ['an undefined name', "x' = -k*x", /“k” is not defined/, 1],
    ['a name defined twice', "x' = -x\na = 1\na = 2", /“a” is defined twice/, 3],
    ['a number and a formula for one name', "x' = -a\na = 1\na = x + 1", /“a” is defined twice/, 3],
    ['two equations for one state', "x' = -x\nx' = x", /“x” has two equations/, 2],
    ['a state that is also defined', "x' = -x\nx = 3", /both a state and a defined quantity/, 1],
    ['a definition in terms of itself', "x' = a\na = b + x\nb = 2*a", /“a” is defined in terms of itself/, 3],
    ['a function in terms of itself', "f(u) = f(u) + 1\nx' = f(x)", /function “f” is defined in terms of itself/, 1],
    ['an unknown function', "x' = foo(x)", /no function “foo”/, 1],
    ['a quantity used as a function', "x' = a(x + 1)\na = 2", /“a” is a quantity, not a function/, 1],
    ['the wrong number of arguments', "x' = sin(x, 2)", /sin takes one argument, not 2/, 1],
    ['a flow and a map at once', "x' = -x\ny(t+1) = y", /either a flow .* or a map/, 2],
    ['no state at all', 'a = 1', /needs at least one state/, 1],
    ['a start for something with no equation', "x' = -x\ny(0) = 1", /start is given for “y”/, 2],
    ['a start that depends on a state', "x' = -x\ny' = 0\ny(0) = x", /can depend on parameters, not on states/, 3],
    ['an index out of range', "y[i]' = -y[i] for i in 1..2\nz' = y[3]", /“y\[3\]” does not exist: y has y\[1\], y\[2\]/, 2],
    ['a list used whole', "y[i]' = -y[i] for i in 1..2\nz' = y", /“y” is a list: write which entry, as in y\[1\]/, 2],
    ['a range end that is not a number of the model', "y[i]' = -y[i] for i in 1..M", /“M” is not a number defined in the model/, 1],
    ['a range end that is not whole', "N = 2.5\ny[i]' = -y[i] for i in 1..N", /has to be a whole number; this is 2.5/, 2],
    ['a random number in an equation', "x' = uniform(0, 1)", /random numbers can be used where a state starts or jumps/, 1],
    ['an event on something that is not a state', "x' = 1\na = 1\nwhen x > 1: a = 0", /an event can only change a state/, 3],
    ['a bad method', "x' = -x\nmethod rk5", /the method is “euler” or “rk4”/, 2],
    ['a step that is not positive', "x' = -x\nstep 0", /step has to be a positive number/, 2],
    ['a stray character', "x' = x ? 1", /“\?” is not something a model can contain/, 1],
    ['an unclosed bracket', "x' = (x + 1", /expected a closing “\)”/, 1],
    ['a missing operand', "x' = x +", /expected a number, a name or “\(” here, found the end of the line/, 1],
    ['a missing equals sign', 'x 3', /expected “=”/, 1],
    ['a reserved name as a target', "t' = 1", /“t” has a meaning of its own/, 1],
    ['a built-in redefined', "sin(x) = x\ny' = 1", /“sin” is already a function of the language/, 1],
    ['a range on a formula', "x' = a\na = x + 1 in 0..2", /follows a formula, so it has no range/, 2],
    ['a backward range', "x' = a\na = 1 in 3..2", /from a smaller number to a larger one/, 2],
    ['a function given without its argument', "x' = sin", /“sin” is a function: give it its argument/, 1],
    ['too large a model', "y[i]' = -y[i] for i in 1..6000", /unrolls to more than 5000/, 1],
  ];
  for (const [what, text, message, line] of cases)
    it(what, () => {
      const e = errorOf(text);
      expect(e.message).toMatch(message);
      expect(e.line).toBe(line);
    });

  it('gives the column of the trouble', () => {
    const e = errorOf("x' = -x\ny' = 2*zz + 1");
    expect([e.line, e.col]).toEqual([2, 8]);
  });

  it('a parse alone does not need the names to mean anything', () => {
    expect(parseModel("x' = undefined_thing").statements.length).toBe(1);
  });
});

describe('sandbox language: derivatives are exact', () => {
  it('the Jacobian of each operator and function matches central differences', () => {
    const exprs = [
      'x + y', 'x - 2*y', 'x*y', 'x/y', 'x^2', 'x^3', 'x^y', '2^x', 'x^-1.5', '-x*y', 'a*x + b*y^2', '(x + y)/(x - y)',
      'sigma(a*(x + b))', 'tanh(x*y)', 'exp(-x^2)', 'ln(x)*y', 'log10(x + 2)', 'sqrt(x + y + 3)', 'cbrt(x)', 'sin(x)*cos(y)', 'tan(x/2)', 'asin(x/2)', 'acos(x/2)',
      'atan(x*y)', 'sinh(x) + cosh(y)', 'abs(y)*x', 'atan2(y, x)', 'atan2(x, y)', 'mod(x, 0.4)*y', 'min(x, y) + max(x, y)*x', 'max(x^2, y^2, x*y)', 'clip(x, 0, 0.5) + clip(y, -1, 0)',
      'if(x > y, x^2, y^3)', 'if(x < y, x^2, y^3)', 'x*(x > 0) + y*step(y)', 'floor(x) + y*round(x)', 'sum(i in 1..3, x^i*y)', 'prod(i in 1..3, x + i*y)', 'x*sin(t) + y*t',
    ];
    for (const e of exprs) {
      const m = compileModel(`x' = ${e}\ny' = (${e})*x - y\na = 1.7\nb = -0.6`);
      for (const pt of [[0.7, -1.3], [1.4, 0.3], [0.31, 0.9]]) expect(jacobianError(m, pt), `${e} at ${pt}`).toBeLessThan(2e-7);
      expect(dparamError(m, [0.7, -1.3]), `d/dp of ${e}`).toBeLessThan(2e-7);
    }
  });

  it('through auxiliary quantities and functions of the reader’s own', () => {
    const m = compileModel(`
      f(u, v) = u^2*v + sigma(u - v)
      o = sigma(g*(x + th))
      q = o*y + f(o, y)
      x' = (-x + w*q + I)/tau
      y' = f(x, q) - y*o
      g = 1.3
      th = -0.4
      w = 5
      I = 0.2
      tau = 2.5
    `);
    for (const pt of [[0.7, -1.3], [-2, 0.4]]) expect(jacobianError(m, pt)).toBeLessThan(1e-7);
    expect(dparamError(m, [0.7, -1.3])).toBeLessThan(1e-7);
  });

  it('a CTRNN written with a sum has the Jacobian of the closed form', () => {
    const m = compileModel(`
      N = 3
      tau = [1, 2.5, 0.7]
      theta = [-2, 1, 0.5]
      g = [1, 1.5, 0.8]
      w = [[4, -1, 2], [1, 5, -3], [0.5, 2, 6]]
      o[i] = sigma(g[i]*(y[i] + theta[i])) for i in 1..N
      y[i]' = (-y[i] + sum(j in 1..N, w[j, i]*o[j])) / tau[i] for i in 1..N
    `);
    const tau = [1, 2.5, 0.7], theta = [-2, 1, 0.5], g = [1, 1.5, 0.8], w = [[4, -1, 2], [1, 5, -3], [0.5, 2, 6]];
    const y = [0.3, -1.1, 2.2], J = m.jacobian(y, m.p0, 0, new Float64Array(9));
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const o = sigmoid(g[j] * (y[j] + theta[j]));
        expect(J[i * 3 + j]).toBeCloseTo((w[j][i] * g[j] * o * (1 - o) - (i === j ? 1 : 0)) / tau[i], 14);
      }
  });

  it('a map’s Jacobian is that of its next-value formulas', () => {
    const m = compileModel('x(t+1) = 1 - a*x^2 + y\ny(t+1) = b*x\na = 1.4\nb = 0.3');
    const J = m.jacobian([0.5, 0.2], m.p0, 0, new Float64Array(4));
    expect(Array.from(J)).toEqual([-1.4, 1, 0.3, 0]);
  });
});
