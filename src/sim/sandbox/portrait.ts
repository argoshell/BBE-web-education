// Pictures of a sandbox model's state space: where each state stands still in a plane (nullclines), which way the
// flow points, the curves that run into and out of a saddle, which starts end on which attractor (basins), and what
// the long-run behavior looks like as one parameter is swept (an orbit diagram).
//
// A plane is two of the model's states, with the others held at given values. With more than two states that is a
// slice, exact only for the held values; the pictures say so on the page.

import { RandomState } from '../core/random';
import type { Model } from './model';
import { Flow } from './cycles';
import type { Equilibrium } from './equilibria';
import { Stepper } from './run';

export interface PlaneSpec {
  /** The states on the horizontal and vertical axes. */
  i: number;
  j: number;
  /** A full state: where the other states are held. */
  at: ArrayLike<number>;
  xr: [number, number];
  yr: [number, number];
  /** Cells along each axis for the nullclines. */
  res?: number;
  /** Arrows along each axis. */
  arrows?: number;
  t?: number;
}

export interface PlaneData {
  /** Segments x1, y1, x2, y2, ... along which state i (nullX) or state j (nullY) does not change. */
  nullX: Float32Array;
  nullY: Float32Array;
  /** The rate of change of (i, j) at the centers of an arrows-by-arrows grid, row by row from the bottom. */
  arrows: number;
  u: Float32Array;
  v: Float32Array;
}

/** The zero contour of g on a grid, as line segments. A sign change across a jump of g (an `if` in the model) is
 *  not a zero: a segment is kept only if g is small at its middle. */
function zeroContour(g: Float64Array, nx: number, ny: number, x0: number, dx: number, y0: number, dy: number, value: (x: number, y: number) => number): Float32Array {
  const out: number[] = [];
  const edge = (xa: number, ya: number, va: number, xb: number, yb: number, vb: number): [number, number] => { const s = va / (va - vb); return [xa + s * (xb - xa), ya + s * (yb - ya)]; };
  for (let r = 0; r < ny; r++)
    for (let c = 0; c < nx; c++) {
      const a = g[r * (nx + 1) + c], b = g[r * (nx + 1) + c + 1], d = g[(r + 1) * (nx + 1) + c], e = g[(r + 1) * (nx + 1) + c + 1];
      if (!(Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(d) && Number.isFinite(e))) continue;
      const xa = x0 + c * dx, xb = xa + dx, ya = y0 + r * dy, yb = ya + dy;
      const pts: [number, number][] = [];
      if (a > 0 !== b > 0) pts.push(edge(xa, ya, a, xb, ya, b));
      if (b > 0 !== e > 0) pts.push(edge(xb, ya, b, xb, yb, e));
      if (d > 0 !== e > 0) pts.push(edge(xa, yb, d, xb, yb, e));
      if (a > 0 !== d > 0) pts.push(edge(xa, ya, a, xa, yb, d));
      const big = Math.max(Math.abs(a), Math.abs(b), Math.abs(d), Math.abs(e));
      const keep = (p: [number, number], q: [number, number]) => {
        const mid = value((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
        if (Number.isFinite(mid) && Math.abs(mid) <= 0.3 * big) out.push(p[0], p[1], q[0], q[1]);
      };
      if (pts.length === 2) keep(pts[0], pts[1]);
      else if (pts.length === 4) {
        // A saddle in the cell: join the crossings so that the pairs go round the corners the center does not share
        const center = (a + b + d + e) / 4;
        if (center > 0 === a > 0) { keep(pts[0], pts[1]); keep(pts[2], pts[3]); } else { keep(pts[0], pts[3]); keep(pts[1], pts[2]); }
      }
    }
  return Float32Array.from(out);
}

export function planeData(m: Model, p: ArrayLike<number>, s: PlaneSpec): PlaneData {
  const n = m.states.length, res = s.res ?? 120, na = s.arrows ?? 21, t = s.t ?? 0, isMap = m.kind === 'map';
  const x = Float64Array.from(s.at), f = new Float64Array(n);
  const [xa, xb] = s.xr, [ya, yb] = s.yr, dx = (xb - xa) / res, dy = (yb - ya) / res;
  // For a map, "does not change" is F(x) = x
  const rate = (px: number, py: number, k: number) => { x[s.i] = px; x[s.j] = py; m.rhs(x, p, t, f); return isMap ? f[k] - x[k] : f[k]; };
  const gi = new Float64Array((res + 1) * (res + 1)), gj = new Float64Array((res + 1) * (res + 1));
  for (let r = 0; r <= res; r++)
    for (let c = 0; c <= res; c++) {
      x[s.i] = xa + c * dx; x[s.j] = ya + r * dy;
      m.rhs(x, p, t, f);
      gi[r * (res + 1) + c] = isMap ? f[s.i] - x[s.i] : f[s.i];
      gj[r * (res + 1) + c] = isMap ? f[s.j] - x[s.j] : f[s.j];
    }
  const nullX = zeroContour(gi, res, res, xa, dx, ya, dy, (px, py) => rate(px, py, s.i));
  const nullY = zeroContour(gj, res, res, xa, dx, ya, dy, (px, py) => rate(px, py, s.j));
  const u = new Float32Array(na * na), v = new Float32Array(na * na);
  for (let r = 0; r < na; r++)
    for (let c = 0; c < na; c++) {
      x[s.i] = xa + ((c + 0.5) * (xb - xa)) / na; x[s.j] = ya + ((r + 0.5) * (yb - ya)) / na;
      m.rhs(x, p, t, f);
      u[r * na + c] = isMap ? f[s.i] - x[s.i] : f[s.i];
      v[r * na + c] = isMap ? f[s.j] - x[s.j] : f[s.j];
    }
  return { nullX, nullY, arrows: na, u, v };
}

export interface Manifold {
  /** Which equilibrium (its index in the list given). */
  of: number;
  /** Trajectories leave along the unstable curve and arrive along the stable one. */
  kind: 'stable' | 'unstable';
  /** x1, y1, x2, y2, ... */
  points: Float32Array;
}

/** For a flow of two states: the curves through each saddle, followed until they leave the (enlarged) window, come
 *  to rest, or run out of time. The stable ones divide the plane between attractors. */
export function saddleManifolds(m: Model, p: ArrayLike<number>, eqs: Equilibrium[], xr: [number, number], yr: [number, number], o: { h?: number; maxTime?: number } = {}): Manifold[] {
  if (m.kind !== 'flow' || m.states.length !== 2) return [];
  const out: Manifold[] = [], J = new Float64Array(4), flow = new Flow(m, p), f = new Float64Array(2);
  const w = xr[1] - xr[0], hgt = yr[1] - yr[0], h = o.h ?? Math.min(m.settings.step, 0.01), maxTime = o.maxTime ?? 400;
  const inside = (x: Float64Array) => x[0] > xr[0] - 0.5 * w && x[0] < xr[1] + 0.5 * w && x[1] > yr[0] - 0.5 * hgt && x[1] < yr[1] + 0.5 * hgt;
  eqs.forEach((e, k) => {
    if (e.stability !== 'saddle') return;
    m.jacobian(e.x, p, 0, J);
    for (const ev of e.eigenvalues) {
      const l = ev.re;
      // An eigenvector of [[a, b], [c, d]] for l: (b, l - a), or (l - d, c) if that one vanishes
      let vx = J[1], vy = l - J[0];
      if (Math.hypot(vx, vy) < 1e-12) { vx = l - J[3]; vy = J[2]; }
      const len = Math.hypot(vx, vy);
      if (!(len > 0)) continue;
      vx /= len; vy /= len;
      for (const sign of [1, -1]) {
        const x = Float64Array.of(e.x[0] + sign * 1e-4 * w * vx, e.x[1] + sign * 1e-4 * hgt * vy), pts: number[] = [e.x[0], e.x[1], x[0], x[1]];
        const dir = l > 0 ? 1 : -1;
        let lastX = x[0], lastY = x[1];
        for (let t = 0; t < maxTime; t += h) {
          flow.t0 = 0;
          flow.run(x, null, dir * h, h);
          if (!x.every(Number.isFinite) || !inside(x)) break;
          if (Math.hypot((x[0] - lastX) / w, (x[1] - lastY) / hgt) > 2e-3) { pts.push(x[0], x[1]); lastX = x[0]; lastY = x[1]; }
          flow.field(x, f, 0);
          // Come to rest at another equilibrium
          if (t > 1 && Math.hypot(f[0] / w, f[1] / hgt) < 1e-7) break;
          if (pts.length > 40000) break;
        }
        pts.push(x[0], x[1]);
        out.push({ of: k, kind: l > 0 ? 'unstable' : 'stable', points: Float32Array.from(pts.filter(Number.isFinite)) });
      }
    }
  });
  return out;
}

export interface Attractor {
  /** A resting state, or something that keeps moving (a cycle or a stranger thing). */
  kind: 'point' | 'moving';
  /** The lowest and highest value of each state once settled. */
  lo: Float64Array;
  hi: Float64Array;
  /** How many of the starts ended here. */
  count: number;
}

export interface Basins {
  res: number;
  /** For each cell, row by row from the bottom: the index of the attractor reached, or -1 if the run escaped or
   *  was stopped. */
  cls: Int16Array;
  attractors: Attractor[];
  escaped: number;
}

export interface BasinSpec extends Omit<PlaneSpec, 'res' | 'arrows'> {
  res?: number;
  /** How long each run settles before its long-run behavior is measured (default: the model's duration). */
  settle?: number;
  /** How long it is then watched. */
  watch?: number;
  seed?: number;
  /** Stable resting states already known: a run that has come very close to one, and is still closing in, is
   *  taken to end there without being run to the end (used only where time and events play no part). */
  rests?: ArrayLike<number>[];
}

/** Run the model (as it is run on the page: its own method, step, events and stop conditions) from every cell of a
 *  grid and sort the starts by where they end: runs are grouped when the ranges their states move over agree to
 *  within a few percent of the largest swing seen. */
export function basins(m: Model, p: ArrayLike<number>, s: BasinSpec, onRow?: (done: number, of: number) => void): Basins {
  const n = m.states.length, res = s.res ?? 48, h = m.settings.step, stepper = new Stepper(m, p), rng = new RandomState(s.seed ?? 1);
  const settle = Math.max(1, Math.round((s.settle ?? m.settings.duration) / h)), watch = Math.max(2, Math.round((s.watch ?? (s.settle ?? m.settings.duration) / 4) / h));
  const cls = new Int16Array(res * res).fill(-1), attractors: Attractor[] = [], x = new Float64Array(n), prev = new Float64Array(n), lo = new Float64Array(n), hi = new Float64Array(n);
  const hasEvents = m.events.length > 0, hasStops = m.stops.length > 0, t0 = s.t ?? 0;
  const ok = () => { for (let i = 0; i < n; i++) if (!(Math.abs(x[i]) < 1e9)) return false; return true; };
  // The scale against which "the same" is judged: the window for the plotted states; for the others, the range
  // they are seen to cover over whole runs, transients included (their long-run values alone can be arbitrarily
  // close together and still be the same ending not yet reached)
  const scale = Float64Array.from({ length: n }, (_, i) => (i === s.i ? s.xr[1] - s.xr[0] : i === s.j ? s.yr[1] - s.yr[0] : 1e-9));
  const seenLo = new Float64Array(n).fill(Infinity), seenHi = new Float64Array(n).fill(-Infinity);
  const rests = m.autonomous && !hasEvents && !hasStops ? s.rests ?? [] : [];
  let escaped = 0;
  for (let r = 0; r < res; r++) {
    for (let c = 0; c < res; c++) {
      x.set(s.at);
      x[s.i] = s.xr[0] + ((c + 0.5) * (s.xr[1] - s.xr[0])) / res; x[s.j] = s.yr[0] + ((r + 0.5) * (s.yr[1] - s.yr[0])) / res;
      let alive = true, k = 0, rest = false, closing = -1, gap = Infinity;
      prev.set(x);
      for (; k < settle && alive; k++) {
        stepper.step(x, t0 + k * h);
        if (hasEvents) stepper.jump(x, t0 + (k + 1) * h, rng);
        if (!ok() || (hasStops && stepper.stopped(x, t0 + (k + 1) * h) >= 0)) alive = false;
        // At rest already: nothing more will happen (only safe when time does not enter the equations)
        if (alive && (k + 1) % 64 === 0) for (let i = 0; i < n; i++) { if (x[i] < seenLo[i]) seenLo[i] = x[i]; if (x[i] > seenHi[i]) seenHi[i] = x[i]; scale[i] = Math.max(scale[i], seenHi[i] - seenLo[i]); }
        if (alive && rests.length && (k + 1) % 64 === 0) {
          // Within a thousandth of the window of a stable resting state, and nearer than at the last look
          let which = -1, d = Infinity;
          for (let e = 0; e < rests.length; e++) { let de = 0; for (let i = 0; i < n; i++) de = Math.max(de, Math.abs(x[i] - rests[e][i]) / scale[i]); if (de < d) { d = de; which = e; } }
          if (d < 1e-3 && which === closing && d < gap) { x.set(rests[which]); rest = true; break; }
          closing = d < 1e-3 ? which : -1; gap = d;
        }
        if (alive && m.autonomous && (k + 1) % 64 === 0) {
          let moved = 0;
          for (let i = 0; i < n; i++) moved = Math.max(moved, Math.abs(x[i] - prev[i]) / (1e-12 + Math.abs(x[i]) + scale[i]));
          if (moved < 1e-11) { rest = true; break; }
          prev.set(x);
        }
      }
      if (!alive) { escaped++; continue; }
      lo.set(x); hi.set(x);
      if (!rest) for (let w = 0; w < watch && alive; w++, k++) {
        stepper.step(x, t0 + k * h);
        if (hasEvents) stepper.jump(x, t0 + (k + 1) * h, rng);
        if (!ok() || (hasStops && stepper.stopped(x, t0 + (k + 1) * h) >= 0)) { alive = false; break; }
        for (let i = 0; i < n; i++) { if (x[i] < lo[i]) lo[i] = x[i]; if (x[i] > hi[i]) hi[i] = x[i]; }
      }
      if (!alive) { escaped++; continue; }
      for (let i = 0; i < n; i++) scale[i] = Math.max(scale[i], hi[i] - lo[i], 1e-3 * Math.abs(hi[i]));
      let which = -1, best = Infinity;
      for (let a = 0; a < attractors.length; a++) {
        let d = 0;
        for (let i = 0; i < n; i++) d = Math.max(d, Math.abs(lo[i] - attractors[a].lo[i]) / scale[i], Math.abs(hi[i] - attractors[a].hi[i]) / scale[i]);
        if (d < best) { best = d; which = a; }
      }
      if (which < 0 || (best > 0.04 && attractors.length < 24)) {
        let swing = 0;
        for (let i = 0; i < n; i++) swing = Math.max(swing, (hi[i] - lo[i]) / scale[i]);
        attractors.push({ kind: swing < 1e-4 ? 'point' : 'moving', lo: lo.slice(), hi: hi.slice(), count: 0 });
        which = attractors.length - 1;
      }
      attractors[which].count++;
      cls[r * res + c] = which;
    }
    onRow?.(r + 1, res);
  }
  return { res, cls, attractors, escaped };
}

export interface OrbitSpec {
  /** The parameter swept. */
  k: number;
  lo: number;
  hi: number;
  /** How many values of it. */
  n?: number;
  /** What is plotted: a state or an auxiliary quantity. */
  of: { kind: 'state' | 'aux'; index: number };
  /** Time (or steps, for a map) to let each run settle, and then to watch. */
  settle?: number;
  watch?: number;
  /** The most points kept for each value of the parameter. */
  keep?: number;
  /** Start each run where the last one ended, following an attractor as the parameter moves (otherwise every run
   *  starts from x0). */
  carry?: boolean;
  /** Sweep from hi down to lo: with `carry`, the two directions differ where two attractors coexist. */
  down?: boolean;
  x0: ArrayLike<number>;
  seed?: number;
}

export interface OrbitDiagram {
  lambda: Float32Array;
  value: Float32Array;
  /** 0: a value at rest; 1: a peak; 2: a trough; 3: an iterate of a map. */
  kind: Uint8Array;
}

/** The long-run values of one quantity at each value of a parameter. For a map, its iterates once settled; for a
 *  flow, the peaks and troughs of the quantity (one point where it comes to rest). Period doubling shows as the
 *  points splitting in two; chaos as a smear. */
export function orbitDiagram(m: Model, p: ArrayLike<number>, s: OrbitSpec, onStep?: (done: number, of: number) => void): OrbitDiagram {
  const n = m.states.length, count = s.n ?? 200, isMap = m.kind === 'map', h = m.settings.step, q = Float64Array.from(p), rng = new RandomState(s.seed ?? 1);
  const settle = Math.max(0, Math.round((s.settle ?? (isMap ? 500 : m.settings.duration)) / h)), watch = Math.max(3, Math.round((s.watch ?? (isMap ? 200 : m.settings.duration)) / h));
  const keep = s.keep ?? (isMap ? 200 : 60), aux = new Float64Array(m.aux.length);
  const ls: number[] = [], vs: number[] = [], ks: number[] = [];
  const x = Float64Array.from(s.x0), stepper = new Stepper(m, q), hasEvents = m.events.length > 0;
  const read = (t: number) => (s.of.kind === 'state' ? x[s.of.index] : m.auxAt(x, q, t, aux)[s.of.index]);
  const ok = () => { for (let i = 0; i < n; i++) if (!(Math.abs(x[i]) < 1e9)) return false; return true; };
  for (let c = 0; c < count; c++) {
    const lambda = s.lo + ((s.hi - s.lo) * (s.down ? count - 1 - c : c)) / Math.max(1, count - 1);
    q[s.k] = lambda;
    if (!s.carry || !ok()) x.set(s.x0);
    let k = 0, alive = true;
    for (; k < settle && alive; k++) { stepper.step(x, k * h); if (hasEvents) stepper.jump(x, (k + 1) * h, rng); alive = ok(); }
    if (alive) {
      let a = read(k * h), b = a, kept = 0, lo = a, hi = a;
      const before = ls.length;
      for (let w = 0; w < watch && alive && kept < keep; w++, k++) {
        stepper.step(x, k * h);
        if (hasEvents) stepper.jump(x, (k + 1) * h, rng);
        alive = ok();
        if (!alive) break;
        const v = read((k + 1) * h);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
        if (isMap) { ls.push(lambda); vs.push(v); ks.push(3); kept++; }
        else if (w >= 1 && ((b > a && b >= v) || (b < a && b <= v)) && b !== v) {
          // A turning point between three samples: the top of the parabola through them
          const den = a - 2 * b + v, top = den !== 0 ? b - ((a - v) * (a - v)) / (8 * den) : b;
          ls.push(lambda); vs.push(top); ks.push(b > a ? 1 : 2); kept++;
        }
        a = b; b = v;
      }
      // Turning points of no size are rounding on a state at rest: report the resting value once
      if (!isMap && alive && (ls.length === before || hi - lo < 1e-9 * (1 + Math.abs(hi)))) { ls.length = vs.length = ks.length = before; ls.push(lambda); vs.push(b); ks.push(0); }
    }
    onStep?.(c + 1, count);
  }
  return { lambda: Float32Array.from(ls), value: Float32Array.from(vs), kind: Uint8Array.from(ks) };
}
