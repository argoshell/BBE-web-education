// Rhythms of a sandbox model: limit cycles of a flow by Newton shooting (the period and the Floquet multipliers
// that say whether the cycle attracts), periodic orbits of a map, how a cycle changes with a parameter, and
// Lyapunov exponents (how fast nearby states part).
//
// The shooting follows the site's CTRNN analysis (src/sim/analysis/dynamics.ts), here for any model: the state and
// the variational equations dM/dt = J(x) M are integrated together by classical Runge-Kutta, with the exact Jacobian.

import { RandomState } from '../core/random';
import { eigenvalues, solveLinear, type Complex } from '../analysis/linalg';
import type { Model } from './model';

/** Runge-Kutta for the state and, if asked, a matrix of tangent vectors carried along by the flow. */
export class Flow {
  readonly n: number;
  private m: Model;
  private p: ArrayLike<number>;
  private k: Float64Array[];
  private km: Float64Array[];
  private xs: Float64Array;
  private ms: Float64Array;
  private J: Float64Array;
  private cols = 0;
  /** A model that mentions t is integrated with time running from `t0`. */
  t0: number;
  constructor(m: Model, p: ArrayLike<number>, t0 = 0) {
    this.m = m; this.p = p; this.t0 = t0;
    const n = (this.n = m.states.length);
    this.k = [0, 1, 2, 3].map(() => new Float64Array(n));
    this.km = [];
    this.xs = new Float64Array(n);
    this.ms = new Float64Array(0);
    this.J = new Float64Array(n * n);
  }
  field(x: ArrayLike<number>, out = new Float64Array(this.n), t = this.t0): Float64Array { return this.m.rhs(x, this.p, t, out); }
  private deriv(x: Float64Array, M: Float64Array | null, t: number, fx: Float64Array, fm: Float64Array | null) {
    const { n, J } = this;
    if (!M || !fm) { this.m.rhs(x, this.p, t, fx); return; }
    this.m.rhsAndJacobian(x, this.p, t, fx, J);
    const c = this.cols;
    for (let i = 0; i < n; i++)
      for (let q = 0; q < c; q++) {
        let s = 0;
        for (let j = 0; j < n; j++) s += J[i * n + j] * M[j * c + q];
        fm[i * c + q] = s;
      }
  }
  /** Advance x (and the n-by-cols matrix M, row-major) in place over time T in steps of about |h|. T may be negative. */
  run(x: Float64Array, M: Float64Array | null, T: number, h: number): void {
    const n = this.n, steps = Math.max(1, Math.ceil(Math.abs(T / h) - 1e-9)), dt = T / steps;
    const [k1, k2, k3, k4] = this.k, xs = this.xs;
    if (M) {
      this.cols = M.length / n;
      if (this.ms.length !== M.length) { this.ms = new Float64Array(M.length); this.km = [0, 1, 2, 3].map(() => new Float64Array(M.length)); }
    }
    const [m1, m2, m3, m4] = M ? this.km : [null, null, null, null], ms = this.ms, len = M ? M.length : 0;
    let t = this.t0;
    for (let s = 0; s < steps; s++) {
      this.deriv(x, M, t, k1, m1);
      for (let i = 0; i < n; i++) xs[i] = x[i] + 0.5 * dt * k1[i];
      if (M) for (let i = 0; i < len; i++) ms[i] = M[i] + 0.5 * dt * m1![i];
      this.deriv(xs, M && ms, t + 0.5 * dt, k2, m2);
      for (let i = 0; i < n; i++) xs[i] = x[i] + 0.5 * dt * k2[i];
      if (M) for (let i = 0; i < len; i++) ms[i] = M[i] + 0.5 * dt * m2![i];
      this.deriv(xs, M && ms, t + 0.5 * dt, k3, m3);
      for (let i = 0; i < n; i++) xs[i] = x[i] + dt * k3[i];
      if (M) for (let i = 0; i < len; i++) ms[i] = M[i] + dt * m3![i];
      this.deriv(xs, M && ms, t + dt, k4, m4);
      for (let i = 0; i < n; i++) x[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
      if (M) for (let i = 0; i < len; i++) M[i] += (dt / 6) * (m1![i] + 2 * m2![i] + 2 * m3![i] + m4![i]);
      t = this.t0 + (s + 1) * dt;
    }
    this.t0 = t;
  }
  /** The state after time T from x0, with the matrix that carries small changes of x0 to changes of the result. */
  withMonodromy(x0: ArrayLike<number>, T: number, h: number): { x: Float64Array; M: Float64Array } {
    const n = this.n, x = Float64Array.from(x0), M = new Float64Array(n * n), t0 = this.t0;
    for (let i = 0; i < n; i++) M[i * n + i] = 1;
    this.run(x, M, T, h);
    this.t0 = t0;
    return { x, M };
  }
}

export interface LimitCycle {
  /** A point on the cycle. */
  x: Float64Array;
  period: number;
  /** Floquet multipliers, largest first, the trivial one (1) among them. */
  multipliers: Complex[];
  /** Every other multiplier is inside the unit circle: nearby states are drawn onto the cycle. */
  stable: boolean;
  /** Another multiplier sits on the unit circle (to rounding): the orbit is one of a family, as around a center. */
  neutral: boolean;
  /** Found by watching a run come back to where it was, not by solving for it: the equations jump (an `if`), so
   *  the linearization round the cycle does not exist and there are no multipliers. Its period is good to about a
   *  step. */
  approximate?: boolean;
  /** The lowest and highest value of each state, and of each auxiliary quantity, around the cycle. */
  min: Float64Array;
  max: Float64Array;
  auxMin: Float64Array;
  auxMax: Float64Array;
  /** States around one period: orbit[k][i] is state i at sample k (the last sample closes the loop). */
  orbit: Float64Array[];
}

export interface CycleOptions {
  /** How long to let the run settle before looking for a return. */
  settle?: number;
  /** The integration step. */
  h?: number;
  /** The longest period looked for. */
  maxPeriod?: number;
  /** Run time backward, where a cycle that repels (in the plane) attracts. */
  reverse?: boolean;
  /** Samples kept around the cycle. */
  samples?: number;
  /** A first guess of the period, which skips the search by simulation: x0 is then taken to be on or near the cycle. */
  period?: number;
  /** States beyond this size count as escaped. */
  bound?: number;
}

const abs = (c: Complex) => Math.hypot(c.re, c.im);

/** The multipliers without the trivial one (the one closest to 1). */
export function nontrivial(ms: Complex[]): Complex[] {
  let k = 0;
  ms.forEach((m, i) => { if (Math.hypot(m.re - 1, m.im) < Math.hypot(ms[k].re - 1, ms[k].im)) k = i; });
  return ms.filter((_, i) => i !== k);
}

/** Find a limit cycle near where the flow goes from x0. Null if there is none to be found that way (it settles to
 *  an equilibrium, escapes, or does not come back within maxPeriod). */
/** Whether the equations jump somewhere along the path of length T from z: a step across which the rates change by
 *  an amount that stays as the step is cut down to nothing. (Across a smooth stretch, however steep, the change
 *  shrinks with the step.) The steps with the largest changes are the ones examined. */
function jumpsOn(flow: Flow, z: Float64Array, T: number, hf: number, n: number): boolean {
  const steps = Math.max(2, Math.min(200000, Math.round(T / hf))), h = T / steps, q = z.slice(), prev = z.slice(), f0 = new Float64Array(n), f1 = new Float64Array(n);
  const top: { d: number; a: Float64Array; b: Float64Array }[] = [], half = new Float64Array(n), fh = new Float64Array(n);
  let most = 0;
  flow.t0 = 0;
  flow.field(q, f0, 0);
  for (let k = 0; k < steps; k++) {
    prev.set(q);
    flow.run(q, null, h, hf);
    if (!q.every(Number.isFinite)) return false;
    flow.field(q, f1, 0);
    // (the rates half way along as well: a switch can be thrown and thrown back within one step)
    for (let i = 0; i < n; i++) half[i] = 0.5 * (prev[i] + q[i]);
    flow.field(half, fh, 0);
    let d = 0;
    for (let i = 0; i < n; i++) { d = Math.max(d, Math.abs(f1[i] - f0[i]), Math.abs(fh[i] - f0[i]), Math.abs(f1[i] - fh[i])); most = Math.max(most, Math.abs(f1[i])); }
    if (top.length < 8 || d > top[top.length - 1].d) { top.push({ d, a: prev.slice(), b: q.slice() }); top.sort((u, v) => v.d - u.d); if (top.length > 8) top.pop(); }
    f0.set(f1);
  }
  const fa = new Float64Array(n), fb = new Float64Array(n), fm = new Float64Array(n), mid = new Float64Array(n);
  const gap = (u: Float64Array, v: Float64Array) => { let d = 0; for (let i = 0; i < n; i++) d = Math.max(d, Math.abs(u[i] - v[i])); return d; };
  for (const s of top) {
    if (!(s.d > 1e-9 * (1 + most))) continue;
    const a = s.a.slice(), b = s.b.slice();
    flow.field(a, fa, 0); flow.field(b, fb, 0);
    for (let it = 0; it < 40; it++) {
      for (let i = 0; i < n; i++) mid[i] = 0.5 * (a[i] + b[i]);
      flow.field(mid, fm, 0);
      if (gap(fa, fm) >= gap(fm, fb)) { b.set(mid); fb.set(fm); } else { a.set(mid); fa.set(fm); }
    }
    if (gap(fa, fb) > 0.25 * s.d) return true;
  }
  return false;
}

export function findLimitCycle(m: Model, p: ArrayLike<number>, x0: ArrayLike<number>, o: CycleOptions = {}): LimitCycle | null {
  if (m.kind !== 'flow') return null;
  const n = m.states.length, hf = Math.abs(o.h ?? Math.min(m.settings.step, 0.01)), h = o.reverse ? -hf : hf, dir = Math.sign(h);
  const bound = o.bound ?? 1e6, flow = new Flow(m, p);
  const x = Float64Array.from(x0);
  const ok = (v: Float64Array) => v.every((a) => Math.abs(a) < bound);
  let T0 = o.period ?? NaN;
  const ref = x.slice(), normal = new Float64Array(n);
  if (!Number.isFinite(T0)) {
    const settle = o.settle ?? 200, chunk = Math.max(hf, settle / 20);
    const was = new Float64Array(n), rate = new Float64Array(n);
    for (let t = 0; t < settle; t += chunk) {
      was.set(x);
      flow.run(x, null, dir * Math.min(chunk, settle - t), hf);
      if (!ok(x)) return null;
      // At rest to the last digit: the rest of the run would repeat this stretch exactly
      if (m.autonomous && x.every((v, i) => v === was[i]) && Math.hypot(...flow.field(x, rate)) <= 1e-9) return null;
    }
    ref.set(x);
  }
  flow.t0 = 0;
  flow.field(ref, normal);
  if (o.reverse) for (let i = 0; i < n; i++) normal[i] = -normal[i];
  const speed = Math.hypot(...normal);
  if (!(speed > 1e-9)) return null; // at rest
  const side = (q: Float64Array) => { let s = 0; for (let i = 0; i < n; i++) s += normal[i] * (q[i] - ref[i]); return s; };
  if (!Number.isFinite(T0)) {
    // Returns to the section through the settled point, across the flow, in the direction it left
    const maxT = o.maxPeriod ?? 500, q: Float64Array = ref.slice();
    const dist = (a: Float64Array) => { let d = 0; for (let i = 0; i < n; i++) d += (a[i] - ref[i]) ** 2; return Math.sqrt(d); };
    let t = 0, prev = 0, far = 0;
    // An orbit can cross the section elsewhere too: a return is a crossing close to where it started. A rhythm with
    // several loops to its turn comes back close after each loop and closest after the whole turn, so several
    // returns are watched and the first of the closest is taken. (Taking the first return of all would hand Newton
    // the unstable one-loop cycle that lies beside a doubled rhythm.)
    const returns: { T: number; d: number }[] = [], before = new Float64Array(n), cross = new Float64Array(n);
    while (t < maxT && returns.length < 8 && (!returns.length || t < 8.5 * returns[0].T)) {
      before.set(q);
      flow.run(q, null, h, hf);
      t += hf;
      if (!ok(q)) { if (returns.length) break; return null; }
      const s = side(q), dq = dist(q);
      if (dq > far) far = dq;
      if (t > 5 * hf && prev < 0 && s >= 0 && dq < 0.25 * far) {
        // How close it comes is measured on the section itself (the step after the crossing overshoots it by a
        // different amount each time round)
        const w = -prev / (s - prev);
        for (let i = 0; i < n; i++) cross[i] = before[i] + w * (q[i] - before[i]);
        const dc = dist(cross);
        returns.push({ T: t - hf + hf * w, d: dc });
        if (dc < 1e-6 * far) break;
      }
      prev = s;
    }
    if (!returns.length) return null;
    const least = Math.min(...returns.map((r) => r.d));
    T0 = returns.find((r) => r.d <= Math.max(3 * least, 1e-9 * far))!.T;
  }
  // Newton on (x, T), in forward time: the orbit closes, and x stays on the section
  if (o.reverse) for (let i = 0; i < n; i++) normal[i] = -normal[i];
  flow.t0 = 0;
  const z = ref.slice(), res = new Float64Array(n + 1), fT = new Float64Array(n);
  let T = T0, best = Infinity, failed = false;
  for (let it = 0; it < 40; it++) {
    const { x: xT, M } = flow.withMonodromy(z, T, hf);
    flow.field(xT, fT, 0);
    for (let i = 0; i < n; i++) res[i] = xT[i] - z[i];
    res[n] = side(z);
    // Closed to a part in 10^10 of the distance traveled round the loop (a small loop has to close as well, for
    // its size, as a large one), or as far as rounding lets it
    const err = Math.hypot(...res), length = Math.hypot(...fT) * T;
    if (err < 1e-10 * length + 1e-14 * (1 + Math.hypot(...z))) break;
    if (it > 5 && err > 0.5 * best) break;
    best = Math.min(best, err);
    const A = new Float64Array((n + 1) * (n + 1));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) A[i * (n + 1) + j] = M[i * n + j] - (i === j ? 1 : 0);
      A[i * (n + 1) + n] = fT[i];
    }
    for (let j = 0; j < n; j++) A[n * (n + 1) + j] = normal[j];
    const d = solveLinear(A, res, n + 1);
    if (!d) { failed = true; break; }
    for (let i = 0; i < n; i++) z[i] -= d[i];
    T -= d[n];
    // A runaway trial period would make the next integration take for ever
    if (!(T > 0.2 * T0) || T > 3 * T0 || !ok(z)) { failed = true; break; }
  }
  let closure = Infinity, size = 0, M: Float64Array = new Float64Array(n * n);
  if (!failed) {
    // The loop may have been closed after several turns (the run was still closing in when its returns were
    // watched): its period is the shortest time after which it is back
    const back = new Float64Array(n), scale = 1 + Math.hypot(...z);
    const offAfter = (time: number) => { back.set(z); flow.t0 = 0; flow.run(back, null, time, hf); let off = 0; for (let i = 0; i < n; i++) off = Math.max(off, Math.abs(back[i] - z[i])); return off; };
    const whole = offAfter(T);
    for (let k = 8; k >= 2; k--) if (offAfter(T / k) < 1e-6 * scale + 100 * whole) { T /= k; break; }
    const end = flow.withMonodromy(z, T, hf);
    M = end.M; closure = 0;
    for (let i = 0; i < n; i++) { closure = Math.max(closure, Math.abs(end.x[i] - z[i])); size = Math.max(size, Math.abs(z[i])); }
  }
  let approximate = false;
  // (Followed from a neighboring rhythm, equations without jumps need no such rescue: there Newton fails because the
  // rhythm is gone or far off, and whoever is following it lets a run settle next)
  if (closure > 1e-6 * (1 + size) && m.continuous && o.period) return null;
  if (closure > 1e-6 * (1 + size) || !m.continuous && jumpsOn(flow, z, T, hf, n)) {
    // Newton needs the flow to depend smoothly on where it starts. Where the equations jump it does not (and where
    // Newton closes the loop all the same, the linearization round it leaves out what happens at the jumps, so its
    // multipliers would be wrong). The cycle, if the run is on one, is then read off the run itself: successive
    // returns to the section that agree.
    if (o.reverse) return null;
    const q: Float64Array = ref.slice(), at: number[] = [], pts: Float64Array[] = [], before = new Float64Array(n);
    let t = 0, prev = 0, far = 0;
    flow.t0 = 0;
    while (t < 6.5 * T0 && at.length < 6) {
      before.set(q);
      flow.run(q, null, hf, hf);
      t += hf;
      if (!ok(q)) return null;
      const sd = side(q);
      let dq = 0;
      for (let i = 0; i < n; i++) dq += (q[i] - ref[i]) ** 2;
      dq = Math.sqrt(dq);
      if (dq > far) far = dq;
      if (t > 5 * hf && prev < 0 && sd >= 0 && dq < 0.25 * far) { const f = -prev / (sd - prev); at.push(t - hf + hf * f); pts.push(Float64Array.from(q, (v, i) => before[i] + f * (v - before[i]))); }
      prev = sd;
    }
    const k = at.length;
    if (k < 4) return null;
    const T1 = at[k - 1] - at[k - 2], T2 = at[k - 2] - at[k - 3];
    let apart = 0;
    for (let i = 0; i < n; i++) apart = Math.max(apart, Math.abs(pts[k - 1][i] - pts[k - 2][i]));
    if (Math.abs(T1 - T2) > 2 * hf + 1e-3 * T1 || apart > 2e-3 * far) return null;
    z.set(pts[k - 1]); T = T1; approximate = true; closure = 0;
    size = Math.max(...Array.from(z, Math.abs));
  }
  // A "cycle" a few steps long is the step's doing (a switch chattering about the value at which it is thrown), not
  // a rhythm of the equations
  if (T < 16 * hf) return null;
  // Not a cycle if the state barely moves in one "period": that is an equilibrium
  if (Math.hypot(...flow.field(z, fT, 0)) * T < 1e-6 * (1 + size)) return null;
  const multipliers = approximate ? [] : eigenvalues(M, n).sort((a, b) => abs(b) - abs(a));
  const others = nontrivial(multipliers).map(abs);
  // (A cycle read off the run is one the run was drawn to)
  const neutral = !approximate && others.some((v) => Math.abs(v - 1) < 1e-6), stable = approximate || others.every((v) => v < 1 - 1e-6);
  const samples = o.samples ?? 240, orbit: Float64Array[] = [], pt = z.slice(), nAux = m.aux.length;
  const min = Float64Array.from(z), max = Float64Array.from(z), a = new Float64Array(nAux), auxMin = new Float64Array(nAux).fill(Infinity), auxMax = new Float64Array(nAux).fill(-Infinity);
  // Extremes are taken on the integration grid, not the thinned samples, so that a sharp peak is not cut
  const perSample = Math.max(1, Math.ceil(T / samples / hf));
  flow.t0 = 0;
  for (let k = 0; k <= samples; k++) {
    orbit.push(pt.slice());
    if (k === samples) break;
    for (let s = 0; s < perSample; s++) {
      flow.run(pt, null, T / samples / perSample, hf);
      for (let i = 0; i < n; i++) { if (pt[i] < min[i]) min[i] = pt[i]; if (pt[i] > max[i]) max[i] = pt[i]; }
      if (nAux) { m.auxAt(pt, p, 0, a); for (let i = 0; i < nAux; i++) { if (a[i] < auxMin[i]) auxMin[i] = a[i]; if (a[i] > auxMax[i]) auxMax[i] = a[i]; } }
    }
  }
  // A loop that does not close to within a millionth of its own size is a slow spiral onto an equilibrium
  let swing = 0;
  for (let i = 0; i < n; i++) swing = Math.max(swing, max[i] - min[i]);
  if (closure > 1e-7 * swing + 1e-12 * (1 + size)) return null;
  return { x: z, period: T, multipliers, stable, neutral, min, max, auxMin, auxMax, orbit, ...(approximate ? { approximate } : {}) };
}

export interface CyclePoint {
  lambda: number;
  period: number;
  x: Float64Array;
  min: Float64Array;
  max: Float64Array;
  auxMin: Float64Array;
  auxMax: Float64Array;
  stable: boolean;
  /** The size of the largest multiplier other than the trivial one. */
  leading: number;
}

export interface CycleBranch {
  points: CyclePoint[];
  /** Why each end stopped: the parameter's range ended, or no cycle could be found a step further (it ended in a
   *  Hopf point, a fold of cycles, or a collision with a saddle). */
  ends: ['range' | 'lost', 'range' | 'lost'];
}

export interface CycleBranchOptions extends CycleOptions {
  /** The number of parameter values across the range. */
  steps?: number;
}

/** Follow a cycle as a parameter changes, each step starting the search from the cycle before. Steps are halved
 *  (down to a sixteenth) where the cycle is lost, so the branch ends close to where the cycle does. */
export function followCycle(m: Model, p: ArrayLike<number>, k: number, start: LimitCycle, lambda0: number, lmin: number, lmax: number, o: CycleBranchOptions = {}): CycleBranch {
  const q = Float64Array.from(p), dl = (lmax - lmin) / (o.steps ?? 60);
  const point = (lambda: number, c: LimitCycle): CyclePoint => ({
    lambda, period: c.period, x: c.x, min: c.min, max: c.max, auxMin: c.auxMin, auxMax: c.auxMax, stable: c.stable, leading: Math.max(0, ...nontrivial(c.multipliers).map(abs)),
  });
  const go = (dir: number): { pts: CyclePoint[]; end: 'range' | 'lost' } => {
    const pts: CyclePoint[] = [];
    let c = start, l = lambda0, step = dl;
    let last: { l: number; c: LimitCycle } | null = null;
    for (let guard = 0; guard < 2000; guard++) {
      const edge = dir > 0 ? lmax : lmin;
      if (Math.abs(edge - l) < 1e-12 * (1 + Math.abs(edge))) return { pts, end: 'range' };
      const next = dir > 0 ? Math.min(lmax, l + step) : Math.max(lmin, l - step);
      q[k] = next;
      // Newton from where the last two cycles are heading, then from the last cycle itself, then (if both fail) by
      // letting the run settle from it
      const near = (x: ArrayLike<number>, period: number): LimitCycle | null => {
        const f = findLimitCycle(m, q, x, { ...o, period, settle: 0, reverse: false });
        return f && Math.abs(f.period - c.period) <= 0.5 * c.period ? f : null;
      };
      let c2: LimitCycle | null = null;
      if (last && !c.approximate && !last.c.approximate) {
        const w = (next - l) / (l - last.l), from = last.c;
        c2 = near(c.x.map((v, i) => v + w * (v - from.x[i])), Math.max(0.5 * c.period, c.period + w * (c.period - from.period)));
      }
      c2 ??= near(c.x, c.period);
      if (!c2 && c.stable) {
        c2 = findLimitCycle(m, q, c.x, { ...o, settle: Math.max(20 * c.period, o.settle ?? 0), maxPeriod: 3 * c.period, reverse: false });
        if (c2 && Math.abs(c2.period - c.period) > 0.5 * c.period) c2 = null;
      }
      if (!c2) {
        step /= 2;
        if (step < dl / 16) return { pts, end: 'lost' };
        continue;
      }
      last = { l, c };
      c = c2; l = next;
      pts.push(point(l, c));
      step = Math.min(dl, step * 2);
    }
    return { pts, end: 'lost' };
  };
  const back = go(-1), fwd = go(1);
  return { points: [...back.pts.reverse(), point(lambda0, start), ...fwd.pts], ends: [back.end, fwd.end] };
}

// ------------------------------------------------------------------ maps

export interface PeriodicOrbit {
  period: number;
  /** The points visited, in order. */
  points: Float64Array[];
  multipliers: Complex[];
  stable: boolean;
}

/** The periodic orbit a map settles to from x0 (period up to maxPeriod), refined by Newton on F^k(x) = x. */
export function findPeriodicOrbit(m: Model, p: ArrayLike<number>, x0: ArrayLike<number>, o: { settle?: number; maxPeriod?: number; tol?: number } = {}): PeriodicOrbit | null {
  if (m.kind !== 'map') return null;
  const n = m.states.length, settle = o.settle ?? 2000, maxPeriod = o.maxPeriod ?? 64, tol = o.tol ?? 1e-7;
  let x: Float64Array = Float64Array.from(x0), y: Float64Array = new Float64Array(n);
  const step = () => { m.rhs(x, p, 0, y); [x, y] = [y, x]; };
  for (let k = 0; k < settle; k++) { step(); if (!x.every(Number.isFinite)) return null; }
  const ref = x.slice();
  let period = 0;
  for (let k = 1; k <= maxPeriod; k++) {
    step();
    if (x.every((v, i) => Math.abs(v - ref[i]) < tol * (1 + Math.abs(v)))) { period = k; break; }
  }
  if (!period) return null;
  // Newton on G(z) = F^k(z) - z, with the product of the Jacobians along the orbit
  const z = ref.slice(), J = new Float64Array(n * n);
  const through = (z0: Float64Array): { end: Float64Array; M: Float64Array; pts: Float64Array[] } => {
    let M: Float64Array = new Float64Array(n * n), cur: Float64Array = z0.slice();
    for (let i = 0; i < n; i++) M[i * n + i] = 1;
    const pts: Float64Array[] = [];
    for (let k = 0; k < period; k++) {
      pts.push(cur.slice());
      m.jacobian(cur, p, 0, J);
      const N = new Float64Array(n * n);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let s = 0; for (let q = 0; q < n; q++) s += J[i * n + q] * M[q * n + j]; N[i * n + j] = s; }
      M = N;
      const nx = new Float64Array(n);
      m.rhs(cur, p, 0, nx);
      cur = nx;
    }
    return { end: cur, M, pts };
  };
  for (let it = 0; it < 30; it++) {
    const { end, M } = through(z);
    const r = Float64Array.from(end, (v, i) => v - z[i]);
    if (Math.hypot(...r) < 1e-13 * (1 + Math.hypot(...z))) break;
    for (let i = 0; i < n; i++) M[i * n + i] -= 1;
    const d = solveLinear(M, r, n);
    if (!d || !d.every(Number.isFinite)) break;
    for (let i = 0; i < n; i++) z[i] -= d[i];
  }
  const { end, M, pts } = through(z);
  if (!end.every((v, i) => Math.abs(v - z[i]) < 1e-8 * (1 + Math.abs(v)))) return null;
  // Newton may have landed on an orbit of a shorter period that divides this one
  for (let k = 1; k < period; k++) if (period % k === 0 && pts[k].every((v, i) => Math.abs(v - pts[0][i]) < 1e-7 * (1 + Math.abs(v)))) return findShorter(m, p, pts[0], k);
  const multipliers = eigenvalues(M, n).sort((a, b) => abs(b) - abs(a));
  return { period, points: pts, multipliers, stable: multipliers.every((c) => abs(c) < 1) };
}

function findShorter(m: Model, p: ArrayLike<number>, x: Float64Array, period: number): PeriodicOrbit | null {
  const n = m.states.length, J = new Float64Array(n * n), pts: Float64Array[] = [];
  let M: Float64Array = new Float64Array(n * n), cur: Float64Array = x.slice();
  for (let i = 0; i < n; i++) M[i * n + i] = 1;
  for (let k = 0; k < period; k++) {
    pts.push(cur.slice());
    m.jacobian(cur, p, 0, J);
    const N = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let s = 0; for (let q = 0; q < n; q++) s += J[i * n + q] * M[q * n + j]; N[i * n + j] = s; }
    M = N;
    cur = m.rhs(cur, p, 0, new Float64Array(n));
  }
  const multipliers = eigenvalues(M, n).sort((a, b) => abs(b) - abs(a));
  return { period, points: pts, multipliers, stable: multipliers.every((c) => abs(c) < 1) };
}

// ------------------------------------------------------------------ Lyapunov exponents

export interface Lyapunov {
  /** The exponents, largest first, per unit of time (per step for a map). */
  exponents: number[];
  /** The running estimate of the largest, for judging whether it has settled: times and values. */
  t: Float64Array;
  largest: Float64Array;
  /** Kaplan-Yorke dimension of the attractor, from the exponents (needs all of them). */
  dimension: number;
  /** False if the run left all bounds before the end. */
  ok: boolean;
}

/** Gram-Schmidt on the columns of the n-by-c matrix M; the logarithms of the lengths taken off are added to `sums`. */
function orthonormalize(M: Float64Array, n: number, c: number, sums: Float64Array | null): void {
  for (let q = 0; q < c; q++) {
    for (let r = 0; r < q; r++) {
      let dot = 0;
      for (let i = 0; i < n; i++) dot += M[i * c + q] * M[i * c + r];
      for (let i = 0; i < n; i++) M[i * c + q] -= dot * M[i * c + r];
    }
    let len = 0;
    for (let i = 0; i < n; i++) len += M[i * c + q] ** 2;
    len = Math.sqrt(len);
    if (!(len > 0)) { len = 1e-300; for (let i = 0; i < n; i++) M[i * c + q] = i === q ? 1 : 0; }
    else for (let i = 0; i < n; i++) M[i * c + q] /= len;
    if (sums) sums[q] += Math.log(len);
  }
}

export interface LyapunovOptions {
  /** Time to run before measuring. */
  transient?: number;
  /** Time over which to measure. */
  duration?: number;
  /** How many exponents (default all). */
  count?: number;
  /** The integration step for a flow (default the model's). */
  h?: number;
  /** Time between re-orthonormalizations of the tangent vectors. */
  renorm?: number;
}

/** Lyapunov exponents by carrying an orthonormal frame of tangent vectors along the run (Benettin's method): the
 *  frame is stretched by the linearized dynamics and squared up again at intervals, and the logarithms of the
 *  stretches are averaged. Events are not included: for a model with jumps this describes the flow between them. */
export function lyapunov(m: Model, p: ArrayLike<number>, x0: ArrayLike<number>, o: LyapunovOptions = {}): Lyapunov {
  const n = m.states.length, c = Math.min(n, o.count ?? n), isMap = m.kind === 'map';
  const h = isMap ? 1 : o.h ?? m.settings.step, dtUnit = isMap ? m.settings.step : 1;
  const transient = o.transient ?? (isMap ? 1000 : 100), duration = o.duration ?? (isMap ? 20000 : 1000);
  const renorm = isMap ? 1 : Math.max(h, o.renorm ?? Math.max(h, Math.min(1, duration / 1000)));
  const flow = new Flow(m, p), x = Float64Array.from(x0), J = new Float64Array(n * n);
  let y: Float64Array = new Float64Array(n);
  const stepMap = (M: Float64Array | null) => {
    if (M) {
      m.jacobian(x, p, 0, J);
      const N = new Float64Array(n * c);
      for (let i = 0; i < n; i++) for (let q = 0; q < c; q++) { let s = 0; for (let j = 0; j < n; j++) s += J[i * n + j] * M[j * c + q]; N[i * c + q] = s; }
      M.set(N);
    }
    m.rhs(x, p, 0, y);
    x.set(y);
  };
  const finite = () => x.every((v) => Math.abs(v) < 1e12);
  // Transient
  if (isMap) for (let k = 0; k < transient && finite(); k++) stepMap(null);
  else for (let t = 0; t < transient && finite(); t += 1) flow.run(x, null, Math.min(1, transient - t), h);
  // A frame with no special directions: one lined up with the coordinates can sit inside an invariant plane for ever
  const M = new Float64Array(n * c), sums = new Float64Array(c), rng = new RandomState(12345);
  for (let i = 0; i < n * c; i++) M[i] = rng.uniformRandom(-1, 1);
  orthonormalize(M, n, c, null);
  const intervals = Math.max(1, Math.round(duration / renorm)), keepEvery = Math.max(1, Math.floor(intervals / 400));
  const ts: number[] = [], big: number[] = [];
  let elapsed = 0, ok = finite();
  y = new Float64Array(n);
  for (let k = 0; k < intervals && ok; k++) {
    if (isMap) stepMap(M); else flow.run(x, M, renorm, h);
    elapsed += isMap ? dtUnit : renorm;
    if (!finite() || !M.every(Number.isFinite)) { ok = false; break; }
    orthonormalize(M, n, c, sums);
    if ((k + 1) % keepEvery === 0 || k === intervals - 1) { ts.push(elapsed); big.push(sums[0] / elapsed); }
  }
  const exponents = Array.from(sums, (s) => (elapsed > 0 ? s / elapsed : NaN)).sort((a, b) => b - a);
  // Kaplan-Yorke: the number of exponents whose running sum stays positive, plus the fraction the next one allows
  let dimension = NaN;
  if (c === n && ok) {
    let s = 0, j = 0;
    while (j < n && s + exponents[j] >= 0) { s += exponents[j]; j++; }
    dimension = j === n ? n : j + s / Math.abs(exponents[j]);
  }
  return { exponents, t: Float64Array.from(ts), largest: Float64Array.from(big), dimension, ok };
}
