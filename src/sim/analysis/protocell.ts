// The protocell of McShaffrey & Beer (2023), "Decomposing viability space" (ALIFE 2023, 357-364; the reduced model of
// McShaffrey & Beer 2022): two metabolites, each made from its own food with the other as catalyst, both decaying, with
// viability limits imposed from outside (each metabolite at least 0.1, their sum at most 20).
//
//   dM1/dt = vmax * M2^h / (K^h + M2^h) * F1 - kd * M1
//   dM2/dt = vmax * M1^h / (K^h + M1^h) * F2 - kd * M2
//
// Their parameters: vmax 0.04, K 4, h 3, F1 28, F2 6, kd 0.05. Everything here is plain numerics (RK4, bisection),
// checked against the paper's equilibria and mortality point in tests/protocell.test.ts.

export interface ProtoParams {
  vmax: number; K: number; h: number; F1: number; F2: number; kd: number;
  /** Viability limits: each metabolite at least `lo`, their sum at most `hi`. */
  lo: number; hi: number;
}

export const PROTO_DEFAULTS: ProtoParams = { vmax: 0.04, K: 4, h: 3, F1: 28, F2: 6, kd: 0.05, lo: 0.1, hi: 20 };

const hill = (p: ProtoParams, x: number) => { const a = Math.pow(Math.max(0, x), p.h); return a / (Math.pow(p.K, p.h) + a); };
const dHill = (p: ProtoParams, x: number) => {
  if (x <= 0) return 0;
  const Kh = Math.pow(p.K, p.h), a = Math.pow(x, p.h);
  return (p.h * Kh * a) / (x * (Kh + a) ** 2);
};

export function deriv(p: ProtoParams, m1: number, m2: number): [number, number] {
  return [p.vmax * hill(p, m2) * p.F1 - p.kd * m1, p.vmax * hill(p, m1) * p.F2 - p.kd * m2];
}

/** One RK4 step of length dt (negative to run backward in time). */
export function rk4(p: ProtoParams, m1: number, m2: number, dt: number): [number, number] {
  const [a1, a2] = deriv(p, m1, m2);
  const [b1, b2] = deriv(p, m1 + (dt / 2) * a1, m2 + (dt / 2) * a2);
  const [c1, c2] = deriv(p, m1 + (dt / 2) * b1, m2 + (dt / 2) * b2);
  const [d1, d2] = deriv(p, m1 + dt * c1, m2 + dt * c2);
  return [m1 + (dt / 6) * (a1 + 2 * b1 + 2 * c1 + d1), m2 + (dt / 6) * (a2 + 2 * b2 + 2 * c2 + d2)];
}

export const viable = (p: ProtoParams, m1: number, m2: number) => m1 >= p.lo && m2 >= p.lo && m1 + m2 <= p.hi;

export interface Equilibrium { m1: number; m2: number; kind: 'stable' | 'saddle'; viable: boolean }

/**
 * The equilibria. At one, M1 = (vmax F1 / kd) hill(M2) and M2 = (vmax F2 / kd) hill(M1), so M2 is a root of
 * g(M2) = (vmax F2 / kd) hill((vmax F1 / kd) hill(M2)) - M2, found by scanning and bisection. Stability from the
 * Jacobian [[-kd, a], [b, -kd]], whose eigenvalues are -kd +- sqrt(ab).
 */
export function equilibria(p: ProtoParams): Equilibrium[] {
  const c1 = (p.vmax * p.F1) / p.kd, c2 = (p.vmax * p.F2) / p.kd;
  const g = (m2: number) => c2 * hill(p, c1 * hill(p, m2)) - m2;
  const roots = [0];
  const top = c2 + 1, n = 4000;
  let x0 = 1e-6, g0 = g(x0);
  for (let i = 1; i <= n; i++) {
    const x1 = (top * i) / n, g1 = g(x1);
    if (g0 === 0) roots.push(x0);
    else if (g0 * g1 < 0) {
      let a = x0, b = x1;
      for (let k = 0; k < 80; k++) { const m = (a + b) / 2; if (g(a) * g(m) <= 0) b = m; else a = m; }
      roots.push((a + b) / 2);
    }
    x0 = x1; g0 = g1;
  }
  return roots.map((m2) => {
    const m1 = c1 * hill(p, m2);
    const ab = p.vmax * p.F1 * dHill(p, m2) * p.vmax * p.F2 * dHill(p, m1);
    return { m1, m2, kind: Math.sqrt(ab) > p.kd ? 'saddle' : 'stable', viable: viable(p, m1, m2) };
  });
}

/** Eigenvectors at an equilibrium: stable (eigenvalue -kd - s) and unstable (-kd + s), with s = sqrt(ab). */
function eigenvectors(p: ProtoParams, e: Equilibrium) {
  const a = p.vmax * p.F1 * dHill(p, e.m2), b = p.vmax * p.F2 * dHill(p, e.m1), s = Math.sqrt(a * b);
  const norm = (x: number, y: number): [number, number] => { const l = Math.hypot(x, y); return [x / l, y / l]; };
  return { stable: norm(a, -s), unstable: norm(a, s) };
}

/** A trajectory as flat [m1, m2, m1, m2, ...] points every `dt`, until `T` or until it stops being viable (that last
 * point included) or, with `stopOutside` false, leaves the [0, 30] square. */
export function trajectory(p: ProtoParams, m1: number, m2: number, T: number, dt = 0.1, stopOutside = true): { pts: number[]; died: number | null } {
  const pts = [m1, m2];
  if (stopOutside && !viable(p, m1, m2)) return { pts, died: 0 };
  for (let t = 0; t < T - 1e-9; t += Math.abs(dt)) {
    [m1, m2] = rk4(p, m1, m2, dt);
    pts.push(m1, m2);
    if (stopOutside && !viable(p, m1, m2)) return { pts, died: t + Math.abs(dt) };
    if (!stopOutside && (m1 < -1 || m2 < -1 || m1 > 30 || m2 > 30)) break;
  }
  return { pts, died: null };
}

/** How long a protocell started at (m1, m2) stays viable, up to T. Stops early once it has settled near a viable
 * stable equilibrium (it can no longer die). */
export function survivalTime(p: ProtoParams, m1: number, m2: number, T: number, dt = 0.1, sinks: Equilibrium[] = equilibria(p)): number {
  if (!viable(p, m1, m2)) return 0;
  const safe = sinks.filter((e) => e.kind === 'stable' && e.viable);
  for (let t = 0; t < T - 1e-9; t += dt) {
    [m1, m2] = rk4(p, m1, m2, dt);
    if (!viable(p, m1, m2)) return t + dt;
    for (const e of safe) if (Math.abs(m1 - e.m1) + Math.abs(m2 - e.m2) < 1e-3) return T;
  }
  return T;
}

export interface SurvivalMap {
  n: number;
  /** Extent of both axes: [0, size]. */
  size: number;
  T: number;
  /** Survival time / T for the initial condition at the centre of each cell, row-major with row 0 at M2 = 0. */
  score: Float32Array;
}

/** Survival scores over an n x n grid of initial conditions in [0, size]^2 (McShaffrey & Beer 2023, Figure 2). */
export function survivalMap(p: ProtoParams, n: number, T = 200, size = 20, dt = 0.1): SurvivalMap {
  const score = new Float32Array(n * n), eq = equilibria(p);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const m1 = ((j + 0.5) * size) / n, m2 = ((i + 0.5) * size) / n;
    score[i * n + j] = survivalTime(p, m1, m2, T, dt, eq) / T;
  }
  return { n, size, T, score };
}

export type LimitKind = 'recovery' | 'fatality';
export interface Limit {
  name: 'M1 low' | 'M2 low' | 'lysis';
  /** End points of the limit segment. */
  from: [number, number];
  to: [number, number];
  /** Alternating stretches along it, as fractions of its length. */
  stretches: { from: number; to: number; kind: LimitKind }[];
  /** Mortality points: where the flow is tangent to the limit. */
  mortality: [number, number][];
}

/** The three viability limits, split into stretches where the flow points back in (recovery) or out (fatality), with the
 * mortality points between them (McShaffrey & Beer 2023, Figure 4). */
export function limits(p: ProtoParams): Limit[] {
  const lo = p.lo, hi = p.hi;
  // Each limit: parametrised by u in [0, 1], with the outward component of the flow
  const defs: { name: Limit['name']; at: (u: number) => [number, number]; out: (m1: number, m2: number) => number }[] = [
    { name: 'M1 low', at: (u) => [lo, lo + u * (hi - 2 * lo)], out: (a, b) => -deriv(p, a, b)[0] },
    { name: 'M2 low', at: (u) => [lo + u * (hi - 2 * lo), lo], out: (a, b) => -deriv(p, a, b)[1] },
    { name: 'lysis', at: (u) => [lo + u * (hi - 2 * lo), hi - lo - u * (hi - 2 * lo)], out: (a, b) => { const [x, y] = deriv(p, a, b); return x + y; } },
  ];
  return defs.map(({ name, at, out }) => {
    const f = (u: number) => { const [a, b] = at(u); return out(a, b); };
    const N = 2000, stretches: Limit['stretches'] = [], mortality: [number, number][] = [];
    let start = 0, prev = f(0);
    for (let k = 1; k <= N; k++) {
      const u = k / N, v = f(u);
      if (prev * v < 0) {
        let a = (k - 1) / N, b = u;
        for (let it = 0; it < 80; it++) { const m = (a + b) / 2; if (f(a) * f(m) <= 0) b = m; else a = m; }
        const r = (a + b) / 2;
        stretches.push({ from: start, to: r, kind: prev > 0 ? 'fatality' : 'recovery' });
        mortality.push(at(r));
        start = r;
      }
      prev = v;
    }
    stretches.push({ from: start, to: 1, kind: prev > 0 ? 'fatality' : 'recovery' });
    return { name, from: at(0), to: at(1), stretches, mortality };
  });
}

export interface Portrait {
  eq: Equilibrium[];
  /** The saddle's stable manifold (the separatrix between the two basins), both branches, as flat point lists. */
  separatrix: number[][];
  /** The saddle's unstable manifold, both branches. */
  unstable: number[][];
  limits: Limit[];
  /** Backward trajectories from the mortality points that end up at a viable stable equilibrium (mortality boundaries). */
  mortalityBoundaries: number[][];
}

export function portrait(p: ProtoParams): Portrait {
  const eq = equilibria(p);
  const separatrix: number[][] = [], unstable: number[][] = [];
  for (const e of eq.filter((x) => x.kind === 'saddle')) {
    const v = eigenvectors(p, e);
    for (const sgn of [1, -1]) {
      separatrix.push(trajectory(p, e.m1 + sgn * 1e-4 * v.stable[0], e.m2 + sgn * 1e-4 * v.stable[1], 400, -0.05, false).pts);
      unstable.push(trajectory(p, e.m1 + sgn * 1e-4 * v.unstable[0], e.m2 + sgn * 1e-4 * v.unstable[1], 400, 0.05, false).pts);
    }
  }
  const lims = limits(p);
  const sinks = eq.filter((x) => x.kind === 'stable' && x.viable);
  const mortalityBoundaries: number[][] = [];
  for (const l of lims) for (const [a, b] of l.mortality) {
    // Only mortality points whose future stays viable bound a region of survivors
    if (survivalTime(p, a + (l.name === 'lysis' ? -1e-9 : 1e-9), b, 2000, 0.05, eq) < 2000 || !sinks.length) continue;
    // Backward in time until it leaves the viability region
    const back: number[] = [a, b];
    let m1 = a, m2 = b;
    for (let t = 0; t < 2000; t += 0.05) {
      [m1, m2] = rk4(p, m1, m2, -0.05);
      back.push(m1, m2);
      if (!viable(p, m1, m2)) break;
    }
    mortalityBoundaries.push(back);
  }
  return { eq, separatrix, unstable, limits: lims, mortalityBoundaries };
}
