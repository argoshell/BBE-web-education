// The sandbox's model language: meaning. `compileModel` takes the text of a model (see lang.ts for what can be
// written), works out which names are states, parameters and auxiliary quantities, and returns functions that
// evaluate the model: its right-hand side, its exact Jacobian (by forward-mode differentiation of the same
// formulas, not by differences), its derivative with respect to any parameter, its starting state, and its events.
//
// A name defined by a plain number is a parameter (a slider); one defined by a formula is an auxiliary quantity,
// recomputed from the states whenever it is needed; one with x' = … or x(t+1) = … is a state. Statement order does
// not matter. Indexed names (y[1], w[2, 3]) are separate scalars: `for` loops and sums are unrolled when the model is
// compiled, so their ends must be whole numbers known in advance (a parameter used this way cannot be changed
// without compiling again, and is marked `structural`).
//
// Worker-safe: no DOM. A compiled model holds closures, so it cannot cross to a worker: send the text and the
// parameter values, and compile there (`compileCached`).

import { sigmoid } from '../core/ctrnn';
import { RandomState } from '../core/random';
import { ModelError, parseModel, type Expr, type Loop, type Statement, type Target } from './lang';

export interface ParamInfo {
  /** As written in the model: `mu`, `tau[2]`, `w[1, 3]`. */
  name: string;
  value: number;
  min: number;
  max: number;
  /** The name without its indices, and the indices (counted from 1). */
  base: string;
  idx: number[];
  /** Used as the end of a range or as an index: changing it means compiling the model again. */
  structural: boolean;
  line: number;
}

export interface ModelSettings { method: 'euler' | 'rk4'; step: number; duration: number }

/** After every step, an event whose condition holds makes the states jump. There is no hidden memory: what happens
 *  next depends only on the state, so a model with events is still a dynamical system (a condition that stays true
 *  after its own jump fires again on the next step; write the guard so that the jump ends it, as in
 *  `when y < 0 and v < 0: v = -0.9*v`). */
export interface ModelEvent {
  /** The condition, as a number (not zero = true), at a state. */
  cond: (x: ArrayLike<number>, p: ArrayLike<number>, t: number) => number;
  /** Apply the jumps to x in place (all new values are computed from the state before the jump). */
  apply: (x: Float64Array, p: ArrayLike<number>, t: number, rng: RandomState) => void;
  line: number;
}

export interface Model {
  title: string;
  /** A flow (x' = f) or a map (x(t+1) = f). */
  kind: 'flow' | 'map';
  states: string[];
  aux: string[];
  params: ParamInfo[];
  /** The parameters' values as written. */
  p0: Float64Array;
  settings: ModelSettings;
  events: ModelEvent[];
  /** Conditions that end a run (not zero = stop). */
  stops: { cond: (x: ArrayLike<number>, p: ArrayLike<number>, t: number) => number; line: number }[];
  /** True if a start or a jump draws random numbers. */
  random: boolean;
  /** True if no equation, auxiliary quantity or event depends on t itself. */
  autonomous: boolean;
  /** True if the equations use nothing that jumps (a condition, `if`, `step`, `floor`, …): the rates change without
   *  breaks as the state does. */
  continuous: boolean;
  /** dx/dt for a flow, the next x for a map. `out` must not be `x`. */
  rhs: (x: ArrayLike<number>, p: ArrayLike<number>, t: number, out: Float64Array) => Float64Array;
  /** The auxiliary quantities at a state, in the order of `aux`. */
  auxAt: (x: ArrayLike<number>, p: ArrayLike<number>, t: number, out: Float64Array) => Float64Array;
  /** J[i * n + j] = d rhs_i / d x_j. */
  jacobian: (x: ArrayLike<number>, p: ArrayLike<number>, t: number, J: Float64Array) => Float64Array;
  /** Both at once, for less than one after the other. */
  rhsAndJacobian: (x: ArrayLike<number>, p: ArrayLike<number>, t: number, out: Float64Array, J: Float64Array) => void;
  /** d rhs / d p_k. */
  dparam: (x: ArrayLike<number>, p: ArrayLike<number>, t: number, k: number, out: Float64Array) => Float64Array;
  /** The starting state. */
  init: (p: ArrayLike<number>, rng: RandomState, out: Float64Array) => Float64Array;
  indexOfState: (name: string) => number;
  indexOfParam: (name: string) => number;
}

// ---- evaluation: closures over a context; the `dv` form also leaves a derivative in `c.d`

class Ctx {
  x: ArrayLike<number> = [];
  p: ArrayLike<number> = [];
  a: Float64Array;
  da: Float64Array;
  t = 0;
  d = 0;
  /** The state (or parameter) the derivative is being taken with respect to, or -1. */
  sx = -1;
  sp = -1;
  rng: RandomState | null = null;
  constructor(nAux: number) { this.a = new Float64Array(nAux); this.da = new Float64Array(nAux); }
}
type Ev = (c: Ctx) => number;

interface Node {
  ev: Ev;
  /** Returns the value and leaves the derivative in c.d. */
  dv: Ev;
  /** The value, if it is the same everywhere. */
  c: number | null;
  /** Depends on a state or on t (directly or through an auxiliary quantity). */
  dyn: boolean;
  /** Draws a random number. */
  rnd: boolean;
  /** Set if the node only reads one number: a parameter, or an auxiliary quantity already computed. */
  reads?: { of: 'p' | 'a'; i: number };
  /** Set if the node is a parameter times an auxiliary quantity (a weight times an output). */
  product?: { p: number; a: number };
}

const konst = (v: number): Node => ({ ev: () => v, dv: (c) => { c.d = 0; return v; }, c: v, dyn: false, rnd: false });

interface Builtin {
  /** Number of arguments, or [fewest, most]. */
  n: number | [number, number];
  f: (...a: number[]) => number;
  /** Partial derivatives with respect to each argument, given the arguments and the value. Absent: flat (zero). */
  d?: (a: number[], v: number) => number[];
  /** The same for a function of one argument. */
  d1?: (a: number, v: number) => number;
}

const heaviside = (x: number) => (x >= 0 ? 1 : 0);
const BUILTINS: Record<string, Builtin> = {
  sigma: { n: 1, f: sigmoid, d1: (_, v) => v * (1 - v) },
  tanh: { n: 1, f: Math.tanh, d1: (_, v) => 1 - v * v },
  exp: { n: 1, f: Math.exp, d1: (_, v) => v },
  ln: { n: 1, f: Math.log, d1: (a) => 1 / a },
  log10: { n: 1, f: Math.log10, d1: (a) => 1 / (a * Math.LN10) },
  sqrt: { n: 1, f: Math.sqrt, d1: (_, v) => 0.5 / v },
  cbrt: { n: 1, f: Math.cbrt, d1: (_, v) => 1 / (3 * v * v) },
  sin: { n: 1, f: Math.sin, d1: (a) => Math.cos(a) },
  cos: { n: 1, f: Math.cos, d1: (a) => -Math.sin(a) },
  tan: { n: 1, f: Math.tan, d1: (_, v) => 1 + v * v },
  asin: { n: 1, f: Math.asin, d1: (a) => 1 / Math.sqrt(1 - a * a) },
  acos: { n: 1, f: Math.acos, d1: (a) => -1 / Math.sqrt(1 - a * a) },
  atan: { n: 1, f: Math.atan, d1: (a) => 1 / (1 + a * a) },
  sinh: { n: 1, f: Math.sinh, d1: (a) => Math.cosh(a) },
  cosh: { n: 1, f: Math.cosh, d1: (a) => Math.sinh(a) },
  abs: { n: 1, f: Math.abs, d1: (a) => Math.sign(a) },
  sign: { n: 1, f: Math.sign },
  step: { n: 1, f: heaviside },
  floor: { n: 1, f: Math.floor },
  ceil: { n: 1, f: Math.ceil },
  round: { n: 1, f: Math.round },
  atan2: { n: 2, f: Math.atan2, d: ([y, x]) => { const r = x * x + y * y; return [x / r, -y / r]; } },
  // The remainder with the sign of b, from the machine's exact remainder (a - b*floor(a/b) loses the last digit)
  mod: { n: 2, f: (a, b) => { const r = a % b; return (r !== 0 && r < 0 !== b < 0 ? r + b : r) + 0; }, d: ([a, b]) => [1, -Math.floor(a / b)] },
  min: { n: [2, 8], f: Math.min, d: (a, v) => { const k = a.indexOf(v); return a.map((_, i) => (i === k ? 1 : 0)); } },
  max: { n: [2, 8], f: Math.max, d: (a, v) => { const k = a.indexOf(v); return a.map((_, i) => (i === k ? 1 : 0)); } },
  clip: { n: 3, f: (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x), d: ([x, lo, hi]) => (x < lo ? [0, 1, 0] : x > hi ? [0, 0, 1] : [1, 0, 0]) },
};
BUILTINS.sigmoid = BUILTINS.sigma;
BUILTINS['σ'] = BUILTINS.sigma;
BUILTINS.log = BUILTINS.ln;
/** The built-in functions whose value jumps somewhere. */
const JUMPS = new Set(['sign', 'step', 'floor', 'ceil', 'round', 'mod', 'atan2', 'if']);
const CONDITIONS = new Set(['<', '<=', '>', '>=', '==', '!=', 'and', 'or', 'not']);
/** Names with a meaning of their own in a formula: the built-in functions and the ones handled apart. */
export const FUNCTION_NAMES = [...Object.keys(BUILTINS), 'if', 'uniform', 'normal'];

function unary(f: (a: number) => number, d: ((a: number, v: number) => number) | undefined, A: Node): Node {
  if (A.c !== null) return konst(f(A.c));
  const ae = A.ev, ad = A.dv;
  return {
    ev: (c) => f(ae(c)),
    dv: d ? (c) => { const a = ad(c), da = c.d, v = f(a); c.d = da === 0 ? 0 : d(a, v) * da; return v; }
      : (c) => { const v = f(ad(c)); c.d = 0; return v; },
    c: null, dyn: A.dyn, rnd: A.rnd,
  };
}

function nary(b: Builtin, args: Node[]): Node {
  if (args.every((a) => a.c !== null)) return konst(b.f(...args.map((a) => a.c as number)));
  const n = args.length, evs = args.map((a) => a.ev), dvs = args.map((a) => a.dv), d = b.d;
  return {
    ev: n === 2 ? (c) => b.f(evs[0](c), evs[1](c)) : (c) => b.f(...evs.map((e) => e(c))),
    dv: (c) => {
      const a = new Array<number>(n), da = new Array<number>(n);
      for (let i = 0; i < n; i++) { a[i] = dvs[i](c); da[i] = c.d; }
      const v = b.f(...a);
      let s = 0;
      if (d && da.some((x) => x !== 0)) { const part = d(a, v); for (let i = 0; i < n; i++) if (da[i] !== 0) s += part[i] * da[i]; }
      c.d = s;
      return v;
    },
    c: null, dyn: args.some((a) => a.dyn), rnd: args.some((a) => a.rnd),
  };
}

function binary(op: string, A: Node, B: Node): Node {
  const ae = A.ev, be = B.ev, ad = A.dv, bd = B.dv;
  let ev: Ev, dv: Ev;
  const flat = (f: (a: number, b: number) => number): [Ev, Ev] => [(c) => f(ae(c), be(c)), (c) => { const v = f(ad(c), bd(c)); c.d = 0; return v; }];
  // A parameter times or under something, and a weight times an output, are most of what a circuit's equations do:
  // they read their numbers directly instead of through a call each
  const pa = A.reads?.of === 'p' ? A.reads.i : -1, pb = B.reads?.of === 'p' ? B.reads.i : -1, ab = B.reads?.of === 'a' ? B.reads.i : -1;
  switch (op) {
    case '+': ev = (c) => ae(c) + be(c); dv = (c) => { const a = ad(c), da = c.d, b = bd(c); c.d += da; return a + b; }; break;
    case '-': ev = (c) => ae(c) - be(c); dv = (c) => { const a = ad(c), da = c.d, b = bd(c); c.d = da - c.d; return a - b; }; break;
    case '*':
      if (pa >= 0 && ab >= 0) {
        ev = (c) => c.p[pa] * c.a[ab];
        dv = (c) => { const a = c.p[pa], b = c.a[ab], db = c.da[ab]; c.d = (c.sp === pa ? b : 0) + (db === 0 ? 0 : a * db); return a * b; };
        break;
      }
      if (pa >= 0) {
        ev = (c) => c.p[pa] * be(c);
        dv = (c) => { const a = c.p[pa], b = bd(c), db = c.d; c.d = (c.sp === pa ? b : 0) + (db === 0 ? 0 : a * db); return a * b; };
        break;
      }
      ev = (c) => ae(c) * be(c); dv = (c) => { const a = ad(c), da = c.d, b = bd(c), db = c.d; c.d = (da === 0 ? 0 : da * b) + (db === 0 ? 0 : a * db); return a * b; }; break;
    case '/': ev = pb >= 0 ? (c) => ae(c) / c.p[pb] : (c) => ae(c) / be(c); dv = (c) => { const a = ad(c), da = c.d, b = bd(c), db = c.d, v = a / b; c.d = (da === 0 && db === 0) || (v === 0 && !Number.isFinite(b)) ? 0 : (da - v * db) / b; return v; }; break;
    case '^':
      if (B.c === 2) { ev = (c) => { const a = ae(c); return a * a; }; dv = (c) => { const a = ad(c); c.d = c.d === 0 ? 0 : 2 * a * c.d; return a * a; }; }
      else if (B.c !== null) { const n = B.c; ev = (c) => Math.pow(ae(c), n); dv = (c) => { const a = ad(c), da = c.d; c.d = da === 0 ? 0 : n * Math.pow(a, n - 1) * da; return Math.pow(a, n); }; }
      else {
        ev = (c) => Math.pow(ae(c), be(c));
        dv = (c) => { const a = ad(c), da = c.d, b = bd(c), db = c.d, v = Math.pow(a, b); c.d = (da === 0 ? 0 : b * Math.pow(a, b - 1) * da) + (db === 0 ? 0 : v * Math.log(a) * db); return v; };
      }
      break;
    case '<': [ev, dv] = flat((a, b) => (a < b ? 1 : 0)); break;
    case '<=': [ev, dv] = flat((a, b) => (a <= b ? 1 : 0)); break;
    case '>': [ev, dv] = flat((a, b) => (a > b ? 1 : 0)); break;
    case '>=': [ev, dv] = flat((a, b) => (a >= b ? 1 : 0)); break;
    case '==': [ev, dv] = flat((a, b) => (a === b ? 1 : 0)); break;
    case '!=': [ev, dv] = flat((a, b) => (a !== b ? 1 : 0)); break;
    case 'and': [ev, dv] = flat((a, b) => (a !== 0 && b !== 0 ? 1 : 0)); break;
    default: [ev, dv] = flat((a, b) => (a !== 0 || b !== 0 ? 1 : 0)); break;
  }
  if (A.c !== null && B.c !== null) return konst(ev(new Ctx(0)));
  return { ev, dv, c: null, dyn: A.dyn || B.dyn, rnd: A.rnd || B.rnd, ...(op === '*' && pa >= 0 && ab >= 0 ? { product: { p: pa, a: ab } } : {}) };
}

/** A sum of weights times outputs in one loop, added in the order written (so to the same last digit). */
function weightedSum(terms: Node[]): Node {
  const ps = terms.map((x) => x.product!.p), as = terms.map((x) => x.product!.a), n = terms.length;
  return {
    ev: (c) => {
      const p = c.p, a = c.a;
      let s = p[ps[0]] * a[as[0]];
      for (let k = 1; k < n; k++) s += p[ps[k]] * a[as[k]];
      return s;
    },
    dv: (c) => {
      const p = c.p, a = c.a, da = c.da, sp = c.sp;
      let s = 0, d = 0;
      for (let k = 0; k < n; k++) {
        const w = p[ps[k]], o = a[as[k]], dO = da[as[k]], v = w * o, dv = (sp === ps[k] ? o : 0) + (dO === 0 ? 0 : w * dO);
        if (k === 0) { s = v; d = dv; } else { s += v; d += dv; }
      }
      c.d = d;
      return s;
    },
    c: null, dyn: terms.some((x) => x.dyn), rnd: false,
  };
}

// ---- what the names mean

interface Def { expr: Expr; env: Env; line: number; range: [number, number] | null }
/** Loop counters (whole numbers) and, inside a function of the reader's, its arguments. */
type Env = Map<string, number | Node>;

const keyOf = (name: string, idx: number[]) => (idx.length ? `${name}[${idx.join(', ')}]` : name);
const MAX_SCALARS = 5000;

export function compileModel(text: string): Model {
  const { title, statements } = parseModel(text);
  const err = (msg: string, at: { line: number; col?: number }): never => { throw new ModelError(msg, at.line, at.col ?? 1); };

  const funcs = new Map<string, Extract<Statement, { k: 'func' }>>();
  for (const s of statements) if (s.k === 'func') {
    if (BUILTINS[s.name] || s.name === 'if' || s.name === 'uniform' || s.name === 'normal') err(`“${s.name}” is already a function of the language`, s);
    if (funcs.has(s.name)) err(`the function “${s.name}” is defined twice`, s);
    funcs.set(s.name, s);
  }

  // Plain numbers first: they can be used as the ends of ranges
  const numbers = new Map<string, { value: number; line: number; range: [Expr, Expr] | null; used: boolean }>();
  const literal = (e: Expr): number | null => {
    if (e.k === 'num') return e.v;
    if (e.k === 'ref' && e.name === 'pi' && !e.idx.length) return Math.PI;
    if (e.k === 'un' && e.op === '-') { const v = literal(e.a); return v === null ? null : -v; }
    if (e.k === 'bin' && ['+', '-', '*', '/', '^'].includes(e.op)) {
      const a = literal(e.a), b = literal(e.b);
      if (a === null || b === null) return null;
      return e.op === '+' ? a + b : e.op === '-' ? a - b : e.op === '*' ? a * b : e.op === '/' ? a / b : Math.pow(a, b);
    }
    if (e.k === 'call' && e.fn === 'sqrt' && e.args.length === 1) { const a = literal(e.args[0]); return a === null ? null : Math.sqrt(a); }
    return null;
  };
  for (const s of statements) if (s.k === 'def' && !s.target.idx.length && !s.loops.length) {
    const v = literal(s.rhs);
    if (v !== null) {
      if (numbers.has(s.target.name)) err(`“${s.target.name}” is defined twice`, s.target);
      numbers.set(s.target.name, { value: v, line: s.line, range: s.range, used: false });
    }
  }

  /** A whole number known when the model is compiled (the end of a range, an index). */
  const whole = (e: Expr, env: Env, what: string): number => {
    const go = (x: Expr): number => {
      switch (x.k) {
        case 'num': return x.v;
        case 'ref': {
          const bound = env.get(x.name);
          if (typeof bound === 'number' && !x.idx.length) return bound;
          const n = numbers.get(x.name);
          if (n && !x.idx.length) { n.used = true; return n.value; }
          return err(`${what} has to be a whole number known in advance; “${x.name}” is not a number defined in the model`, x);
        }
        case 'un': if (x.op === '-') return -go(x.a); break;
        case 'bin': {
          const a = go(x.a), b = go(x.b);
          if (x.op === '+') return a + b;
          if (x.op === '-') return a - b;
          if (x.op === '*') return a * b;
          if (x.op === '/') return a / b;
          break;
        }
        case 'call':
          if (x.fn === 'mod' && x.args.length === 2) { const a = go(x.args[0]), b = go(x.args[1]); return a - b * Math.floor(a / b); }
          if ((x.fn === 'min' || x.fn === 'max') && x.args.length === 2) return Math[x.fn](go(x.args[0]), go(x.args[1]));
          break;
        default:
      }
      return err(`${what} has to be a whole number known in advance`, x);
    };
    const v = go(e);
    if (!Number.isInteger(v)) err(`${what} has to be a whole number; this is ${v}`, e);
    return v;
  };

  let scalars = 0;
  const count = (at: { line: number }) => { if (++scalars > MAX_SCALARS) err(`the model unrolls to more than ${MAX_SCALARS} quantities; make its ranges smaller`, at); };
  /** Run `body` once for each combination of the loops' counters. */
  const each = (loops: Loop[], line: number, body: (env: Env) => void) => {
    const go = (k: number, env: Env) => {
      if (k === loops.length) { body(env); return; }
      const lo = whole(loops[k].lo, env, 'the start of a range'), hi = whole(loops[k].hi, env, 'the end of a range');
      if (numbers.has(loops[k].v)) err(`the counting name “${loops[k].v}” is also a number of the model; use another letter`, { line });
      for (let i = lo; i <= hi; i++) go(k + 1, new Map(env).set(loops[k].v, i));
    };
    go(0, new Map());
  };
  const targetKey = (t: Target, env: Env) => keyOf(t.name, t.idx.map((e) => whole(e, env, 'an index')));
  /** The scalars a list stands for: [1, 2] gives name[1], name[2]; nested lists give name[row, column]. */
  const unrollList = (name: string, e: Expr, prefix: number[], out: { key: string; idx: number[]; expr: Expr }[]) => {
    if (e.k !== 'list') { out.push({ key: keyOf(name, prefix), idx: prefix, expr: e }); return; }
    if (!e.items.length) err('a list needs at least one entry', e);
    e.items.forEach((it, i) => unrollList(name, it, [...prefix, i + 1], out));
  };

  const stateNames: string[] = [], stateIndex = new Map<string, number>(), rates = new Map<string, Def>();
  const defs = new Map<string, Def & { base: string; idx: number[] }>(), inits = new Map<string, Def>();
  const bases = new Map<string, 'state' | 'def'>();
  let kind: 'flow' | 'map' | null = null;
  const whens: { s: Extract<Statement, { k: 'when' }>; env: Env }[] = [];
  const stopDefs: { s: Extract<Statement, { k: 'stop' }>; env: Env }[] = [];
  let usesTime = false;
  const settings: ModelSettings = { method: 'rk4', step: 0.01, duration: 100 };
  let stepGiven = false, durationGiven = false;

  for (const s of statements) {
    if (s.k === 'func') continue;
    if (s.k === 'setting') {
      if (s.name === 'method') {
        if (s.word !== 'euler' && s.word !== 'rk4') err(`the method is “euler” or “rk4”, not “${s.word}”`, s);
        settings.method = s.word as 'euler' | 'rk4';
      } else {
        const v = literal(s.value as Expr);
        if (v === null || !(v > 0) || !Number.isFinite(v)) err(`the ${s.name} has to be a positive number`, s);
        if (s.name === 'step') { settings.step = v as number; stepGiven = true; } else { settings.duration = v as number; durationGiven = true; }
      }
      continue;
    }
    if (s.k === 'when') { each(s.loops, s.line, (env) => whens.push({ s, env })); continue; }
    if (s.k === 'stop') { each(s.loops, s.line, (env) => stopDefs.push({ s, env })); continue; }
    if (s.k === 'rate' || s.k === 'next') {
      const k = s.k === 'rate' ? 'flow' : 'map';
      if (kind && kind !== k) err('a model is either a flow (x\' = …) or a map (x(t+1) = …), not both', s.target);
      kind = k;
      if (s.rhs.k === 'list') err('give each entry its own equation, or use “for i in 1..N”', s.rhs);
      each(s.loops, s.line, (env) => {
        const key = targetKey(s.target, env);
        if (rates.has(key)) err(`“${key}” has two equations (lines ${rates.get(key)!.line} and ${s.line})`, s.target);
        if (bases.get(s.target.name) === 'def' || numbers.has(s.target.name)) err(`“${s.target.name}” is both a state and a defined quantity`, s.target);
        bases.set(s.target.name, 'state');
        count(s);
        stateIndex.set(key, stateNames.length); stateNames.push(key);
        rates.set(key, { expr: s.rhs, env, line: s.line, range: null });
      });
      continue;
    }
    if (s.k === 'init') {
      each(s.loops, s.line, (env) => {
        const items: { key: string; idx: number[]; expr: Expr }[] = [];
        if (s.rhs.k === 'list' && !s.target.idx.length) unrollList(s.target.name, s.rhs, [], items);
        else items.push({ key: targetKey(s.target, env), idx: [], expr: s.rhs });
        for (const it of items) {
          if (it.expr.k === 'list') err('a start is one number for each state', it.expr);
          if (inits.has(it.key)) err(`the start of “${it.key}” is given twice (lines ${inits.get(it.key)!.line} and ${s.line})`, s.target);
          inits.set(it.key, { expr: it.expr, env, line: s.line, range: null });
        }
      });
      continue;
    }
    // A definition: a parameter if it is a plain number, an auxiliary quantity otherwise
    if (numbers.has(s.target.name)) {
      if (s.target.idx.length || s.loops.length || numbers.get(s.target.name)!.line !== s.line) err(`“${s.target.name}” is defined twice`, s.target);
      continue;
    }
    each(s.loops, s.line, (env) => {
      const items: { key: string; idx: number[]; expr: Expr }[] = [];
      if (s.rhs.k === 'list') {
        if (s.target.idx.length) err('a list is given to a name without an index', s.target);
        unrollList(s.target.name, s.rhs, [], items);
      } else items.push({ key: targetKey(s.target, env), idx: s.target.idx.map((e) => whole(e, env, 'an index')), expr: s.rhs });
      const range: [number, number] | null = s.range ? [number(s.range[0], env), number(s.range[1], env)] : null;
      for (const it of items) {
        if (defs.has(it.key)) err(`“${it.key}” is defined twice (lines ${defs.get(it.key)!.line} and ${s.line})`, s.target);
        if (bases.get(s.target.name) === 'state') err(`“${s.target.name}” is both a state and a defined quantity`, s.target);
        bases.set(s.target.name, 'def');
        count(s);
        defs.set(it.key, { expr: it.expr, env, line: s.line, range, base: s.target.name, idx: it.idx });
      }
    });
  }
  /** A number known when the model is compiled (the end of a parameter's range). */
  function number(e: Expr, env: Env): number {
    const v = literal(e);
    if (v !== null) return v;
    if (e.k === 'ref' && !e.idx.length) { const n = numbers.get(e.name); if (n) return n.value; const b = env.get(e.name); if (typeof b === 'number') return b; }
    if (e.k === 'un' && e.op === '-') return -number(e.a, env);
    return err('the ends of a range have to be numbers', e);
  }
  if (!kind) err('a model needs at least one state: a line such as x\' = -x (a flow) or x(t+1) = 2*x (a map)', { line: Math.max(1, statements.length ? statements[0].line : 1) });
  for (const [key, d] of inits) if (!stateIndex.has(key)) err(`a start is given for “${key}”, which has no equation`, d);
  if (kind === 'map') { if (!stepGiven) settings.step = 1; settings.method = 'euler'; if (!durationGiven) settings.duration = 100; }

  // ---- parameters: the plain numbers, and every scalar definition whose formula is a number
  const params: ParamInfo[] = [], paramIndex = new Map<string, number>();
  const defaultRange = (v: number): [number, number] => (v > 0 ? [0, 2 * v] : v < 0 ? [2 * v, 0] : [-1, 1]);
  const addParam = (name: string, base: string, idx: number[], value: number, range: [number, number] | null, line: number) => {
    const [min, max] = range ?? defaultRange(value);
    if (!(min < max)) err(`the range of “${name}” has to run from a smaller number to a larger one`, { line });
    paramIndex.set(name, params.length);
    params.push({ name, base, idx, value, min, max, structural: false, line });
  };
  for (const [name, n] of numbers) addParam(name, name, [], n.value, n.range ? [number(n.range[0], new Map()), number(n.range[1], new Map())] : null, n.line);
  const auxKeys: string[] = [];
  for (const [key, d] of defs) {
    const v = literal(d.expr);
    if (v !== null) addParam(key, d.base, d.idx, v, d.range, d.line);
    else { if (d.range) err(`“${key}” follows a formula, so it has no range of its own`, d); auxKeys.push(key); }
  }

  // ---- formulas into closures
  const auxIndex = new Map<string, number>(), auxNodes: Node[] = [], auxOrder: string[] = [], inProgress = new Set<string>();
  const calling: string[] = [];
  /** The states met while compiling the current formula, and the ones each auxiliary quantity depends on in the end
   *  (through others too): a derivative with respect to any other state is zero and need not be worked out. */
  let touched = new Set<number>();
  const auxStates: Set<number>[] = [];
  let jumps = false;
  const known = (name: string) => [...stateIndex.keys(), ...paramIndex.keys(), ...defs.keys()].filter((k) => k === name || k.startsWith(`${name}[`));

  const compile = (e: Expr, env: Env): Node => {
    switch (e.k) {
      case 'num': return konst(e.v);
      case 'list': return err('a list can only be given to a name, as in tau = [1, 2, 3]', e);
      case 'un': {
        const A = compile(e.a, env);
        if (CONDITIONS.has(e.op)) jumps = true;
        if (e.op === 'not') return unary((a) => (a === 0 ? 1 : 0), undefined, A);
        return unary((a) => -a, () => -1, A);
      }
      case 'bin': if (CONDITIONS.has(e.op)) jumps = true; return binary(e.op, compile(e.a, env), compile(e.b, env));
      case 'fold': {
        const lo = whole(e.lo, env, 'the start of a range'), hi = whole(e.hi, env, 'the end of a range');
        let acc: Node = konst(e.op === 'sum' ? 0 : 1);
        const terms: Node[] = [];
        for (let i = lo; i <= hi; i++) {
          count(e);
          const term = compile(e.body, new Map(env).set(e.v, i));
          terms.push(term);
          acc = i === lo ? term : binary(e.op === 'sum' ? '+' : '*', acc, term);
        }
        return e.op === 'sum' && terms.length > 1 && terms.every((x) => x.product) ? weightedSum(terms) : acc;
      }
      case 'call': return call(e, env);
      case 'ref': {
        const bound = env.get(e.name);
        if (bound !== undefined && !e.idx.length) return typeof bound === 'number' ? konst(bound) : bound;
        if (e.name === 't' && !e.idx.length) usesTime = true;
        if (e.name === 't' && !e.idx.length) return { ev: (c) => c.t, dv: (c) => { c.d = 0; return c.t; }, c: null, dyn: true, rnd: false };
        if (e.name === 'pi' && !e.idx.length) return konst(Math.PI);
        const key = keyOf(e.name, e.idx.map((x) => whole(x, env, 'an index')));
        const si = stateIndex.get(key);
        if (si !== undefined) {
          touched.add(si);
          return { ev: (c) => c.x[si], dv: (c) => { c.d = c.sx === si ? 1 : 0; return c.x[si]; }, c: null, dyn: true, rnd: false };
        }
        const pi = paramIndex.get(key);
        if (pi !== undefined) return { ev: (c) => c.p[pi], dv: (c) => { c.d = c.sp === pi ? 1 : 0; return c.p[pi]; }, c: null, dyn: false, rnd: false, reads: { of: 'p', i: pi } };
        if (defs.has(key)) {
          const k = auxOf(key, e), dyn = auxNodes[k].dyn;
          for (const j of auxStates[k]) touched.add(j);
          return { ev: (c) => c.a[k], dv: (c) => { c.d = c.da[k]; return c.a[k]; }, c: null, dyn, rnd: false, reads: { of: 'a', i: k } };
        }
        const like = known(e.name);
        if (like.length && e.idx.length) return err(`“${key}” does not exist: ${e.name} has ${like.length <= 6 ? like.join(', ') : `${like.length} entries, ${like[0]} to ${like[like.length - 1]}`}`, e);
        if (like.length) return err(`“${e.name}” is a list: write which entry, as in ${like[0]}`, e);
        if (funcs.has(e.name) || BUILTINS[e.name]) return err(`“${e.name}” is a function: give it its argument, as in ${e.name}(x)`, e);
        return err(`“${e.name}” is not defined. Give it a value with a line such as “${e.name} = 1”`, e);
      }
    }
  };

  function call(e: Extract<Expr, { k: 'call' }>, env: Env): Node {
    if (JUMPS.has(e.fn)) jumps = true;
    if (e.fn === 'if') {
      if (e.args.length !== 3) err('if takes a condition and two values: if(x > 0, a, b)', e);
      const [C, A, B] = e.args.map((a) => compile(a, env));
      if (C.c !== null) return C.c !== 0 ? A : B;
      // Only the chosen side is evaluated, so if(x > 0, sqrt(x), 0) is safe
      return { ev: (c) => (C.ev(c) !== 0 ? A.ev(c) : B.ev(c)), dv: (c) => (C.ev(c) !== 0 ? A.dv(c) : B.dv(c)), c: null, dyn: C.dyn || A.dyn || B.dyn, rnd: C.rnd || A.rnd || B.rnd };
    }
    if (e.fn === 'uniform' || e.fn === 'normal') {
      if (e.args.length !== 2) err(e.fn === 'uniform' ? 'uniform takes the two ends: uniform(-1, 1)' : 'normal takes the mean and the standard deviation: normal(0, 1)', e);
      const [A, B] = e.args.map((a) => compile(a, env));
      const draw: Ev = e.fn === 'uniform'
        ? (c) => { const a = A.ev(c), b = B.ev(c); return (c.rng as RandomState).uniformRandom(a, b); }
        : (c) => { const m = A.ev(c), s = B.ev(c); return (c.rng as RandomState).gaussianRandom(m, s * s); };
      return { ev: draw, dv: (c) => { const v = draw(c); c.d = 0; return v; }, c: null, dyn: A.dyn || B.dyn, rnd: true };
    }
    const b = BUILTINS[e.fn];
    if (b) {
      const [lo, hi] = typeof b.n === 'number' ? [b.n, b.n] : b.n;
      if (e.args.length < lo || e.args.length > hi) err(`${e.fn} takes ${lo === hi ? (lo === 1 ? 'one argument' : `${lo} arguments`) : `${lo} to ${hi} arguments`}, not ${e.args.length}`, e);
      const args = e.args.map((a) => compile(a, env));
      return args.length === 1 ? unary(b.f, b.d1, args[0]) : nary(b, args);
    }
    const f = funcs.get(e.fn);
    if (!f) return err(stateIndex.has(e.fn) || paramIndex.has(e.fn) || defs.has(e.fn) ? `“${e.fn}” is a quantity, not a function; to multiply, write ${e.fn}*(…)` : `there is no function “${e.fn}”`, e);
    if (e.args.length !== f.params.length) err(`${e.fn} takes ${f.params.length === 1 ? 'one argument' : `${f.params.length} arguments`}, not ${e.args.length}`, e);
    if (calling.includes(e.fn)) err(`the function “${e.fn}” is defined in terms of itself`, e);
    // The function's formula with the arguments put in; it sees the model's names but not the caller's counters
    const inner: Env = new Map();
    f.params.forEach((p, i) => inner.set(p, compile(e.args[i], env)));
    calling.push(e.fn);
    try { return compile(f.rhs, inner); } finally { calling.pop(); }
  }

  /** Compile an auxiliary quantity on first use, so that each is computed after everything it depends on. */
  function auxOf(key: string, at: { line: number; col?: number }): number {
    const have = auxIndex.get(key);
    if (have !== undefined) return have;
    if (inProgress.has(key)) err(`“${key}” is defined in terms of itself`, at);
    inProgress.add(key);
    const d = defs.get(key)!;
    const outer = touched;
    touched = new Set();
    const node = compile(d.expr, d.env), mine = touched;
    touched = outer;
    if (node.rnd) err('random numbers can be used where a state starts or jumps (x(0) = …, when …: x = …), not in a formula that holds at every moment', d);
    inProgress.delete(key);
    const k = auxNodes.length;
    auxIndex.set(key, k); auxNodes.push(node); auxOrder.push(key); auxStates.push(mine);
    return k;
  }
  for (const key of auxKeys) auxOf(key, defs.get(key)!);

  const n = stateNames.length;
  const fStates: Set<number>[] = [];
  const fNodes = stateNames.map((key) => { const d = rates.get(key)!; touched = new Set(); fStates.push(touched); const node = compile(d.expr, d.env); if (node.rnd) err('random numbers can be used where a state starts or jumps, not in an equation', d); return node; });
  // (what follows, starts and events, is not part of the rates)
  const continuous = !jumps;
  touched = new Set();
  const initNodes = stateNames.map((key) => {
    const d = inits.get(key);
    if (!d) return konst(0);
    const node = compile(d.expr, d.env);
    if (node.dyn) err(`the start of “${key}” can depend on parameters, not on states or on t`, d);
    return node;
  });
  const events = whens.map(({ s, env }) => {
    const cond = compile(s.cond, env);
    if (cond.rnd) err('a condition cannot be random', s);
    const sets = s.sets.map((x) => {
      const key = targetKey(x.target, env), si = stateIndex.get(key);
      if (si === undefined) return err(`an event can only change a state; “${key}” is not one (a quantity that only jumps is a state with ${key}' = 0)`, x.target);
      return { si, node: compile(x.rhs, env) };
    });
    return { cond, sets, line: s.line };
  });
  const stops = stopDefs.map(({ s, env }) => {
    const cond = compile(s.cond, env);
    if (cond.rnd) err('a condition cannot be random', s);
    return { cond, line: s.line };
  });
  for (const [name, num] of numbers) if (num.used) params[paramIndex.get(name)!].structural = true;

  const nAux = auxNodes.length, c = new Ctx(nAux);
  const auxEv = auxNodes.map((a) => a.ev), auxDv = auxNodes.map((a) => a.dv), fEv = fNodes.map((f) => f.ev), fDv = fNodes.map((f) => f.dv);
  const at = (x: ArrayLike<number>, p: ArrayLike<number>, t: number) => { c.x = x; c.p = p; c.t = t; for (let k = 0; k < nAux; k++) c.a[k] = auxEv[k](c); };
  const dual = (out: (i: number, d: number) => void) => {
    for (let k = 0; k < nAux; k++) { c.a[k] = auxDv[k](c); c.da[k] = c.d; }
    for (let i = 0; i < n; i++) { fDv[i](c); out(i, c.d); }
  };
  // For each state, the quantities and equations that depend on it
  const auxOn = stateNames.map((_, j) => auxStates.flatMap((s, k) => (s.has(j) ? [k] : []))), fOn = stateNames.map((_, j) => fStates.flatMap((s, i) => (s.has(j) ? [i] : [])));
  /** The Jacobian where `at` has just been. */
  const jacobianHere = (J: Float64Array) => {
    c.sp = -1;
    J.fill(0);
    c.da.fill(0);
    for (let j = 0; j < n; j++) {
      c.sx = j;
      const ks = auxOn[j], is = fOn[j];
      for (let u = 0; u < ks.length; u++) { auxDv[ks[u]](c); c.da[ks[u]] = c.d; }
      for (let u = 0; u < is.length; u++) { fDv[is[u]](c); J[is[u] * n + j] = c.d; }
      for (let u = 0; u < ks.length; u++) c.da[ks[u]] = 0;
    }
    c.sx = -1;
  };
  const scratch = new Float64Array(n);
  return {
    title, kind: kind as 'flow' | 'map', states: stateNames, aux: auxOrder, params, p0: Float64Array.from(params, (p) => p.value), settings,
    random: initNodes.some((x) => x.rnd) || events.some((e) => e.sets.some((x) => x.node.rnd)),
    autonomous: !usesTime, continuous,
    stops: stops.map((s) => ({ line: s.line, cond: (x, p, t) => { at(x, p, t); return s.cond.ev(c); } })),
    rhs(x, p, t, out) { at(x, p, t); for (let i = 0; i < n; i++) out[i] = fEv[i](c); return out; },
    auxAt(x, p, t, out) { at(x, p, t); out.set(c.a); return out; },
    jacobian(x, p, t, J) {
      at(x, p, t);
      jacobianHere(J);
      return J;
    },
    rhsAndJacobian(x, p, t, out, J) { at(x, p, t); for (let i = 0; i < n; i++) out[i] = fEv[i](c); jacobianHere(J); },
    dparam(x, p, t, k, out) {
      c.x = x; c.p = p; c.t = t; c.sx = -1; c.sp = k;
      dual((i, d) => { out[i] = d; });
      c.sp = -1;
      return out;
    },
    init(p, rng, out) {
      // Auxiliary quantities that depend only on parameters are right at any state; the others are not used here
      c.rng = rng;
      at(scratch.fill(0), p, 0);
      for (let i = 0; i < n; i++) out[i] = initNodes[i].ev(c);
      c.rng = null;
      return out;
    },
    events: events.map((e) => ({
      line: e.line,
      cond: (x, p, t) => { at(x, p, t); return e.cond.ev(c); },
      apply: (x, p, t, rng) => {
        c.rng = rng;
        at(x, p, t);
        const v = e.sets.map((s) => s.node.ev(c));
        e.sets.forEach((s, i) => { x[s.si] = v[i]; });
        c.rng = null;
      },
    })),
    indexOfState: (name) => stateIndex.get(name) ?? -1,
    indexOfParam: (name) => paramIndex.get(name) ?? -1,
  };
}

const cache = new Map<string, Model>();
/** Compile, remembering the last few texts (a worker is asked about the same model again and again). */
export function compileCached(text: string): Model {
  let m = cache.get(text);
  if (!m) {
    m = compileModel(text);
    if (cache.size >= 8) cache.delete(cache.keys().next().value as string);
    cache.set(text, m);
  }
  return m;
}
