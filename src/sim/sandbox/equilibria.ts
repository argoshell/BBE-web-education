// Equilibria of a sandbox model, and how they move and change as one parameter is varied.
//
// For a flow x' = f(x) an equilibrium is a zero of f, and it is stable when every eigenvalue of the Jacobian has a
// negative real part. For a map x(t+1) = F(x) it is a fixed point, a zero of F(x) - x, stable when every eigenvalue
// of the Jacobian lies inside the unit circle. Both are found by Newton's method from many starts, with the exact
// Jacobian the model compiles to (model.ts).
//
// Branches are followed by pseudo-arclength continuation (the method of the site's CTRNN analysis, src/sim/analysis/
// dynamics.ts, here for any model), with the points where stability changes located by bisection:
//   fold       a real eigenvalue through zero where the branch turns back (saddle-node)
//   branch     a real eigenvalue through zero where the branch does not turn: another branch crosses here
//              (transcritical, or a pitchfork seen from the branch that carries on)
//   hopf       a complex pair through the imaginary axis: a rhythm is born or dies
//   flip       (maps) an eigenvalue through -1: period doubling
//   torus      (maps) a complex pair through the unit circle (Neimark-Sacker)
//
// Time is frozen at `t` for a model whose equations mention it. Events are not part of this analysis.

import { RandomState } from '../core/random';
import { determinant, eigenvalues, solveLinear, type Complex } from '../analysis/linalg';
import type { Model } from './model';

export type Stability = 'stable' | 'unstable' | 'saddle' | 'nonhyperbolic';
export type PointType = 'node' | 'spiral' | 'mixed';

const ZERO_TOL = 1e-7;

/** How far each eigenvalue is on the unstable side: its real part (flow), or its modulus less one (map). */
const margin = (kind: Model['kind'], e: Complex) => (kind === 'flow' ? e.re : Math.hypot(e.re, e.im) - 1);

export function stabilityOf(kind: Model['kind'], ev: Complex[]): Stability {
  if (ev.some((e) => Math.abs(margin(kind, e)) < ZERO_TOL)) return 'nonhyperbolic';
  if (ev.every((e) => margin(kind, e) < 0)) return 'stable';
  if (ev.every((e) => margin(kind, e) > 0)) return 'unstable';
  return 'saddle';
}

export function typeOf(ev: Complex[]): PointType {
  if (ev.every((e) => Math.abs(e.im) < ZERO_TOL)) return 'node';
  if (ev.every((e) => Math.abs(e.im) >= ZERO_TOL)) return 'spiral';
  return 'mixed';
}

export const unstableCount = (kind: Model['kind'], ev: Complex[]) => ev.filter((e) => margin(kind, e) > 0).length;

export interface Equilibrium {
  x: Float64Array;
  eigenvalues: Complex[];
  stability: Stability;
  type: PointType;
  /** The number of unstable directions. */
  unstable: number;
  /** The auxiliary quantities there. */
  aux: Float64Array;
  /** An event's condition holds here, so a run would jump away. */
  jumps: boolean;
}

/** The function whose zeros are wanted, and its Jacobian. */
function residual(m: Model, p: ArrayLike<number>, t: number, x: ArrayLike<number>, out: Float64Array): Float64Array {
  m.rhs(x, p, t, out);
  if (m.kind === 'map') for (let i = 0; i < out.length; i++) out[i] -= x[i];
  return out;
}
function residualJacobian(m: Model, p: ArrayLike<number>, t: number, x: ArrayLike<number>, J: Float64Array): Float64Array {
  const n = m.states.length;
  m.jacobian(x, p, t, J);
  if (m.kind === 'map') for (let i = 0; i < n; i++) J[i * n + i] -= 1;
  return J;
}
const norm = (v: ArrayLike<number>) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * v[i]; return Math.sqrt(s); };

export function classify(m: Model, p: ArrayLike<number>, x: Float64Array, t = 0): Equilibrium {
  const n = m.states.length, ev = eigenvalues(m.jacobian(x, p, t, new Float64Array(n * n)), n);
  return {
    x, eigenvalues: ev, stability: stabilityOf(m.kind, ev), type: typeOf(ev), unstable: unstableCount(m.kind, ev),
    aux: m.auxAt(x, p, t, new Float64Array(m.aux.length)), jumps: m.events.some((e) => e.cond(x, p, t) !== 0),
  };
}

/** Newton's method from x0, with the step halved while it does not bring the residual down. Null if it fails. */
export function newton(m: Model, p: ArrayLike<number>, x0: ArrayLike<number>, t = 0, maxIter = 80): Float64Array | null {
  const n = m.states.length, x = Float64Array.from(x0), r = new Float64Array(n), J = new Float64Array(n * n), trial = new Float64Array(n), rt = new Float64Array(n);
  let rn = norm(residual(m, p, t, x, r));
  for (let it = 0; it < maxIter; it++) {
    if (!Number.isFinite(rn)) return null;
    residualJacobian(m, p, t, x, J);
    let d = solveLinear(J, r, n);
    if (!d) {
      // A singular Jacobian (a line of equilibria, or a state that never changes): take the damped least-squares step
      const A = new Float64Array(n * n), b = new Float64Array(n);
      let scale = 0;
      for (let i = 0; i < n * n; i++) scale += J[i] * J[i];
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) { let s = 0; for (let k = 0; k < n; k++) s += J[k * n + i] * J[k * n + j]; A[i * n + j] = s; }
        A[i * n + i] += 1e-10 * (1 + scale);
        let s = 0;
        for (let k = 0; k < n; k++) s += J[k * n + i] * r[k];
        b[i] = s;
      }
      d = solveLinear(A, b, n);
      if (!d) return null;
    }
    let lam = 1, ok = false, tn = rn;
    for (let h = 0; h < 12; h++) {
      for (let i = 0; i < n; i++) trial[i] = x[i] - lam * d[i];
      tn = norm(residual(m, p, t, trial, rt));
      if (Number.isFinite(tn) && (tn < rn || tn === 0)) { ok = true; break; }
      lam /= 2;
    }
    // The size the residual's terms have here: what "zero" has to be judged against
    const xn = norm(x), tolR = 1e-11 * (1 + norm(J) * (1 + xn));
    if (!ok) return rn <= tolR ? x : null;
    const moved = lam * norm(d);
    x.set(trial); r.set(rt); rn = tn;
    // Done when the residual is at rounding level and the last step was tiny. (A residual that only shrinks because
    // x runs off, as for x' = 1/x, never takes a tiny step.)
    if (rn === 0 || (rn <= tolR && moved <= 1e-7 * (1 + xn))) return x;
  }
  return null;
}

export interface FindOptions {
  /** Points to start Newton from (the states of a run, for example). */
  starts?: ArrayLike<number>[];
  /** For each state, the range in which to scatter random starts. */
  box?: [number, number][];
  /** The number of random starts. */
  tries?: number;
  seed?: number;
  t?: number;
  /** Stop looking after this many have been found (a model can have a whole line of them). */
  max?: number;
}

/** All the equilibria (or fixed points) found, classified, in order of their first state. */
export function findEquilibria(m: Model, p: ArrayLike<number> = m.p0, o: FindOptions = {}): Equilibrium[] {
  const n = m.states.length, t = o.t ?? 0, rng = new RandomState(o.seed ?? 1), found: Float64Array[] = [], max = o.max ?? 60;
  const box = o.box ?? m.states.map(() => [-10, 10] as [number, number]);
  const add = (x0: ArrayLike<number>) => {
    if (found.length >= max) return;
    const x = newton(m, p, x0, t);
    if (!x || !x.every(Number.isFinite)) return;
    if (found.some((y) => y.every((v, i) => Math.abs(v - x[i]) < 1e-6 * (1 + Math.abs(v))))) return;
    found.push(x);
  };
  for (const s of o.starts ?? []) add(s);
  const tries = o.tries ?? 64, x0 = new Float64Array(n);
  for (let k = 0; k < tries; k++) {
    for (let i = 0; i < n; i++) x0[i] = rng.uniformRandom(box[i][0], box[i][1]);
    add(x0);
  }
  return found.map((x) => classify(m, p, x, t)).sort((a, b) => { for (let i = 0; i < n; i++) if (a.x[i] !== b.x[i]) return a.x[i] - b.x[i]; return 0; });
}

// ------------------------------------------------------------------ continuation in one parameter

export interface BranchPoint {
  lambda: number;
  x: Float64Array;
  stability: Stability;
  unstable: number;
}

export type BifurcationKind = 'fold' | 'branch' | 'hopf' | 'flip' | 'torus';

export interface Bifurcation {
  kind: BifurcationKind;
  lambda: number;
  x: Float64Array;
  /** At a Hopf point, the period of the rhythm born there (2 pi over the imaginary part). */
  period?: number;
}

export interface Branch {
  points: BranchPoint[];
  bifurcations: Bifurcation[];
}

/** A model with one of its parameters set free. */
class Family {
  readonly n: number;
  private p: Float64Array;
  private J: Float64Array;
  readonly m: Model;
  readonly k: number;
  readonly t: number;
  constructor(m: Model, p: ArrayLike<number>, k: number, t: number) {
    this.m = m; this.k = k; this.t = t;
    this.n = m.states.length;
    this.p = Float64Array.from(p);
    this.J = new Float64Array(this.n * this.n);
  }
  at(lambda: number): Float64Array { this.p[this.k] = lambda; return this.p; }
  /** The (n + 1) x (n + 1) matrix [G_x | G_lambda] with `last` as its bottom row, and the residual G. */
  system(x: ArrayLike<number>, lambda: number, last: ArrayLike<number>, G: Float64Array | null): Float64Array {
    const { n, m, t } = this, p = this.at(lambda), A = new Float64Array((n + 1) * (n + 1)), col = new Float64Array(n);
    residualJacobian(m, p, t, x, this.J);
    m.dparam(x, p, t, this.k, col);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) A[i * (n + 1) + j] = this.J[i * n + j];
      A[i * (n + 1) + n] = col[i];
    }
    for (let j = 0; j <= n; j++) A[n * (n + 1) + j] = last[j];
    if (G) residual(m, p, t, x, G);
    return A;
  }
  jac(x: ArrayLike<number>, lambda: number): Float64Array { return this.m.jacobian(x, this.at(lambda), this.t, new Float64Array(this.n * this.n)); }
  eig(x: ArrayLike<number>, lambda: number): Complex[] { return eigenvalues(this.jac(x, lambda), this.n); }
  point(x: Float64Array, lambda: number): BranchPoint {
    const ev = this.eig(x, lambda);
    return { lambda, x: x.slice(), stability: stabilityOf(this.m.kind, ev), unstable: unstableCount(this.m.kind, ev) };
  }
  /** det of the residual's Jacobian: zero where an eigenvalue is 0 (flow) or 1 (map). */
  det(x: ArrayLike<number>, lambda: number): number { return determinant(residualJacobian(this.m, this.at(lambda), this.t, x, new Float64Array(this.n * this.n)), this.n); }
  /** det(J + I): zero where a map's eigenvalue is -1. */
  detFlip(x: ArrayLike<number>, lambda: number): number {
    const J = this.jac(x, lambda);
    for (let i = 0; i < this.n; i++) J[i * this.n + i] += 1;
    return determinant(J, this.n);
  }
  /** The margin of the complex pair nearest the stability boundary (NaN if there is no complex pair). */
  pair(x: ArrayLike<number>, lambda: number): { margin: number; im: number } {
    const ev = this.eig(x, lambda).filter((e) => Math.abs(e.im) > 1e-9);
    if (!ev.length) return { margin: NaN, im: NaN };
    const e = ev.reduce((a, b) => (Math.abs(margin(this.m.kind, b)) < Math.abs(margin(this.m.kind, a)) ? b : a));
    return { margin: margin(this.m.kind, e), im: Math.abs(e.im) };
  }
}

/** The unit tangent of the curve of equilibria at (x, lambda), pointing along `prev` if given. */
function tangent(f: Family, x: Float64Array, lambda: number, prev?: Float64Array): Float64Array | null {
  const n = f.n, last = prev ?? Float64Array.from({ length: n + 1 }, (_, i) => (i === n ? 1 : 0));
  const rhs = new Float64Array(n + 1);
  rhs[n] = 1;
  const t = solveLinear(f.system(x, lambda, last, null), rhs, n + 1);
  if (!t || !t.every(Number.isFinite)) return null;
  const s = norm(t);
  return s > 0 ? t.map((v) => v / s) : null;
}

/** Newton back onto the curve, staying on the plane through (x0, l0) across `dir`. */
function correct(f: Family, x0: Float64Array, l0: number, dir: Float64Array, tol = 1e-11): { x: Float64Array; lambda: number } | null {
  const n = f.n, x = x0.slice(), r = new Float64Array(n + 1), G = new Float64Array(n);
  let l = l0;
  for (let it = 0; it < 25; it++) {
    const A = f.system(x, l, dir, G);
    for (let i = 0; i < n; i++) r[i] = G[i];
    let c = dir[n] * (l - l0);
    for (let j = 0; j < n; j++) c += dir[j] * (x[j] - x0[j]);
    r[n] = c;
    const d = solveLinear(A, r, n + 1);
    if (!d || !d.every(Number.isFinite)) return null;
    for (let i = 0; i < n; i++) x[i] -= d[i];
    l -= d[n];
    if (norm(d) < tol * (1 + norm(x))) return { x, lambda: l };
  }
  return null;
}

export interface FollowOptions {
  /** The arclength step to start with (default: a hundredth of the parameter's range). */
  step?: number;
  maxSteps?: number;
  /** Stop when any state goes beyond this size. */
  bound?: number;
  t?: number;
}

/** Follow the branch of equilibria through (x0, lambda0) both ways until the parameter leaves [lmin, lmax]. */
export function followBranch(m: Model, p: ArrayLike<number>, k: number, x0: Float64Array, lambda0: number, lmin: number, lmax: number, o: FollowOptions = {}): Branch {
  const f = new Family(m, p, k, o.t ?? 0), n = f.n, h0 = o.step ?? (lmax - lmin) / 100, maxSteps = o.maxSteps ?? 3000, bound = o.bound ?? 1e4;
  const go = (dir: number): BranchPoint[] => {
    const pts: BranchPoint[] = [];
    let x: Float64Array = x0.slice(), l = lambda0, h = h0;
    let t = tangent(f, x, l);
    if (!t) return pts;
    if (dir < 0) t = t.map((v) => -v);
    for (let s = 0; s < maxSteps; s++) {
      const xp = Float64Array.from(x, (v, i) => v + h * t![i]);
      const c = correct(f, xp, l + h * t[n], t);
      // Too far, or the corrector slid a long way along the curve: try a shorter step
      const far = c ? Math.hypot(norm(Float64Array.from(c.x, (v, i) => v - x[i])), c.lambda - l) : Infinity;
      if (!c || far > 2 * h) {
        h /= 2;
        if (h < 1e-7 * h0) break;
        continue;
      }
      const tn = tangent(f, c.x, c.lambda, t);
      if (!tn) break;
      // A sharp turn means the step jumped to another part of the curve
      let dot = 0;
      for (let i = 0; i <= n; i++) dot += tn[i] * t[i];
      if (dot < 0.5 && h > 1e-4 * h0) { h /= 2; continue; }
      x = c.x; l = c.lambda; t = tn;
      pts.push(f.point(x, l));
      if (l < lmin || l > lmax || x.some((v) => Math.abs(v) > bound)) break;
      h = Math.min(h * 1.3, h0 * 2);
    }
    return pts;
  };
  const back = go(-1).reverse(), fwd = go(1);
  const all = [...back, f.point(x0, lambda0), ...fwd];
  const q = Float64Array.from(p);
  const onCurve = (x: Float64Array, lambda: number) => { q[k] = lambda; return newton(m, q, x, o.t ?? 0) ?? x; };
  return { points: clip(all, lmin, lmax, onCurve), bifurcations: detect(f, all).filter((b) => b.lambda >= lmin && b.lambda <= lmax) };
}

/** Keep the part inside the range, cutting the segments that cross its ends at the ends. */
function clip(pts: BranchPoint[], lmin: number, lmax: number, onCurve: (x: Float64Array, lambda: number) => Float64Array): BranchPoint[] {
  const out: BranchPoint[] = [], inside = (q: BranchPoint) => q.lambda >= lmin && q.lambda <= lmax;
  const cut = (a: BranchPoint, b: BranchPoint, l: number, like: BranchPoint): BranchPoint => {
    const s = (l - a.lambda) / (b.lambda - a.lambda);
    return { lambda: l, x: onCurve(Float64Array.from(a.x, (v, i) => v + s * (b.x[i] - v)), l), stability: like.stability, unstable: like.unstable };
  };
  for (let i = 0; i < pts.length; i++) {
    const q = pts[i], prev = pts[i - 1];
    if (prev && inside(prev) !== inside(q)) {
      const l = (inside(q) ? prev : q).lambda < lmin ? lmin : lmax;
      out.push(cut(prev, q, l, inside(q) ? q : prev));
    }
    if (inside(q)) out.push(q);
  }
  return out;
}

function detect(f: Family, pts: BranchPoint[]): Bifurcation[] {
  const out: Bifurcation[] = [], kind = f.m.kind;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (a.unstable === b.unstable) continue;
    const real = Math.sign(f.det(a.x, a.lambda)) !== Math.sign(f.det(b.x, b.lambda));
    let what: BifurcationKind, test: (x: Float64Array, l: number) => number;
    if (real) {
      // The branch turns back in the parameter at a fold; where it carries straight on, another branch crosses
      const before = pts[i - 2], after = pts[i + 1];
      const d0 = before ? a.lambda - before.lambda : b.lambda - a.lambda, d1 = after ? after.lambda - b.lambda : b.lambda - a.lambda;
      what = Math.sign(d0) !== Math.sign(d1) || Math.sign(b.lambda - a.lambda) !== Math.sign(d0) ? 'fold' : 'branch';
      test = (x, l) => f.det(x, l);
    } else if (kind === 'map' && Math.sign(f.detFlip(a.x, a.lambda)) !== Math.sign(f.detFlip(b.x, b.lambda))) {
      what = 'flip';
      test = (x, l) => f.detFlip(x, l);
    } else if (Math.abs(a.unstable - b.unstable) === 2) {
      what = kind === 'flow' ? 'hopf' : 'torus';
      test = (x, l) => f.pair(x, l).margin;
    } else continue;
    const loc = locate(f, a, b, test);
    const bif: Bifurcation = { kind: what, lambda: loc.lambda, x: loc.x };
    if (what === 'hopf') bif.period = (2 * Math.PI) / f.pair(loc.x, loc.lambda).im;
    out.push(bif);
  }
  return out;
}

/** Bisection along the segment from a to b on a test function that changes sign, each trial point put back on the curve. */
function locate(f: Family, a: BranchPoint, b: BranchPoint, test: (x: Float64Array, l: number) => number): { x: Float64Array; lambda: number } {
  const n = f.n, dir = Float64Array.from({ length: n + 1 }, (_, i) => (i < n ? b.x[i] - a.x[i] : b.lambda - a.lambda));
  const len = norm(dir);
  const mid = (pa: { x: Float64Array; lambda: number }, pb: { x: Float64Array; lambda: number }) => ({ x: Float64Array.from(pa.x, (v, i) => (v + pb.x[i]) / 2), lambda: (pa.lambda + pb.lambda) / 2 });
  if (!(len > 0)) return mid(a, b);
  for (let i = 0; i <= n; i++) dir[i] /= len;
  const at = (s: number) => correct(f, Float64Array.from(a.x, (v, i) => v + s * (b.x[i] - v)), a.lambda + s * (b.lambda - a.lambda), dir, 1e-13);
  let lo = 0, hi = 1, pLo: { x: Float64Array; lambda: number } = a, pHi: { x: Float64Array; lambda: number } = b, tLo = test(a.x, a.lambda);
  const tHi = test(b.x, b.lambda);
  if (!Number.isFinite(tLo) || !Number.isFinite(tHi) || Math.sign(tLo) === Math.sign(tHi)) return mid(a, b);
  for (let it = 0; it < 60 && hi - lo > 1e-13; it++) {
    const s = (lo + hi) / 2, q = at(s);
    if (!q) break;
    const v = test(q.x, q.lambda);
    if (!Number.isFinite(v)) break;
    if (Math.sign(v) === Math.sign(tLo)) { lo = s; pLo = q; tLo = v; } else { hi = s; pHi = q; }
  }
  return mid(pLo, pHi);
}

export interface BranchesOptions extends FollowOptions {
  /** The number of parameter values at which to look for equilibria to start from. */
  seeds?: number;
  box?: [number, number][];
  starts?: ArrayLike<number>[];
  tries?: number;
}

/** Every branch of equilibria met in [lmin, lmax]: from each equilibrium found at a few values of the parameter. */
export function equilibriumBranches(m: Model, p: ArrayLike<number>, k: number, lmin: number, lmax: number, o: BranchesOptions = {}): Branch[] {
  const seeds = o.seeds ?? 7, branches: Branch[] = [], q = Float64Array.from(p);
  const onBranch = (lambda: number, x: Float64Array) => branches.some((b) => b.points.some((pt, i) => {
    if (i === 0) return false;
    const a = b.points[i - 1];
    if ((lambda - a.lambda) * (lambda - pt.lambda) > 0) return false;
    const s = Math.abs(pt.lambda - a.lambda) > 1e-12 ? (lambda - a.lambda) / (pt.lambda - a.lambda) : 0;
    return x.every((v, j) => Math.abs(v - (a.x[j] + s * (pt.x[j] - a.x[j]))) < 1e-2 * (1 + Math.abs(v)));
  }));
  for (let s = 0; s < seeds; s++) {
    const lambda = lmin + ((lmax - lmin) * (s + 0.5)) / seeds;
    q[k] = lambda;
    for (const e of findEquilibria(m, q, { box: o.box, starts: o.starts, tries: o.tries ?? 32, seed: s + 1, t: o.t })) {
      if (onBranch(lambda, e.x)) continue;
      const b = followBranch(m, p, k, e.x, lambda, lmin, lmax, o);
      if (b.points.length > 1) branches.push(b);
    }
  }
  return branches;
}

export type NamedKind = BifurcationKind | 'pitchfork' | 'transcritical';
export type NamedBifurcation = Omit<Bifurcation, 'kind'> & { kind: NamedKind };

/** The bifurcations of all branches, once each (a point met from both of the branches through it is listed once),
 *  with a crossing of branches named by what the other branch does there: it crosses too (transcritical), or it
 *  turns back or ends there, so that it lies to one side only (pitchfork). A crossing with no other branch found
 *  near it stays a plain 'branch' point. `range` is the width of the parameter's range, for judging nearness. */
export function bifurcationList(branches: Branch[], range = 1): NamedBifurcation[] {
  const n = branches[0]?.points[0]?.x.length ?? 0, scale = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let lo = Infinity, hi = -Infinity;
    for (const b of branches) for (const q of b.points) { if (q.x[i] < lo) lo = q.x[i]; if (q.x[i] > hi) hi = q.x[i]; }
    scale[i] = Math.max(1e-9, hi - lo);
  }
  const dist = (x: Float64Array, l: number, y: Float64Array, l2: number) => { let d = Math.abs(l - l2) / range; for (let i = 0; i < n; i++) d = Math.max(d, Math.abs(x[i] - y[i]) / scale[i]); return d; };
  const out: NamedBifurcation[] = [];
  branches.forEach((own, bi) => {
    for (const b of own.bifurcations) {
      let kind: NamedKind = b.kind;
      if (kind === 'branch') {
        // What the other curves do in the neighborhood of this point
        for (let oi = 0; oi < branches.length && kind === 'branch'; oi++) {
          if (oi === bi) continue;
          const near = branches[oi].points.filter((q) => dist(q.x, q.lambda, b.x, b.lambda) < 0.06);
          if (!near.length) continue;
          const below = near.some((q) => q.lambda < b.lambda - 1e-4 * range), above = near.some((q) => q.lambda > b.lambda + 1e-4 * range);
          kind = below && above ? 'transcritical' : 'pitchfork';
        }
      }
      const same = out.find((q) => dist(q.x, q.lambda, b.x, b.lambda) < 2e-3);
      if (!same) { out.push({ ...b, kind }); continue; }
      const kinds = new Set<NamedKind>([same.kind, kind]);
      if (kinds.has('pitchfork') || (kinds.has('fold') && kinds.has('branch'))) same.kind = 'pitchfork';
      else if (kinds.has('transcritical')) same.kind = 'transcritical';
    }
  });
  return out.sort((a, b) => a.lambda - b.lambda);
}
