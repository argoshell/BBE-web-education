// Computations read as dynamical systems, and a dynamical system read as a computation, for the explorable "A computer
// as a dynamical system" (Beer 2023, section 2): Euclid's algorithm as an iterated map on pairs of integers, Newton's
// method for z^3 = 1 as an iterated map on the complex plane, and the logistic map at r = 4 read out as symbols.
// Checked in tests/computer.test.ts.

// ------------------------------------------------------------------ Euclid's algorithm

/** One step of Euclid's algorithm, (a, b) -> (b, a mod b); a state with b = 0 is a fixed point. */
export const euclidStep = (a: number, b: number): [number, number] => (b === 0 ? [a, 0] : [b, a % b]);

/** The orbit from (a, b) until it reaches a fixed point (included). */
export function euclidOrbit(a: number, b: number): [number, number][] {
  const out: [number, number][] = [[a, b]];
  while (b !== 0) { [a, b] = euclidStep(a, b); out.push([a, b]); }
  return out;
}

/** Steps to the fixed point (a transient's length): the number of divisions the algorithm makes. */
export function euclidSteps(a: number, b: number): number {
  let n = 0;
  while (b !== 0) { [a, b] = [b, a % b]; n++; }
  return n;
}

export const gcd = (a: number, b: number) => euclidOrbit(a, b).at(-1)![0];

/** The starts (a, b) with 1 <= a, b <= N that take the most steps. */
export function slowestStarts(N: number): { steps: number; starts: [number, number][] } {
  let best = -1, starts: [number, number][] = [];
  for (let a = 1; a <= N; a++) for (let b = 1; b <= N; b++) {
    const s = euclidSteps(a, b);
    if (s > best) { best = s; starts = [[a, b]]; } else if (s === best) starts.push([a, b]);
  }
  return { steps: best, starts };
}

// ------------------------------------------------------------------ Newton's method for z^3 = 1

/** The three cube roots of 1. */
export const ROOTS: [number, number][] = [[1, 0], [-0.5, Math.sqrt(3) / 2], [-0.5, -Math.sqrt(3) / 2]];

/** One Newton step for f(z) = z^3 - 1: z -> z - (z^3 - 1) / (3 z^2) = (2 z^3 + 1) / (3 z^2). */
export function newtonStep(x: number, y: number): [number, number] {
  const x2 = x * x - y * y, y2 = 2 * x * y; // z^2
  const x3 = x2 * x - y2 * y, y3 = x2 * y + y2 * x; // z^3
  const nx = 2 * x3 + 1, ny = 2 * y3, dx = 3 * x2, dy = 3 * y2;
  const d = dx * dx + dy * dy;
  if (d === 0) return [Number.NaN, Number.NaN];
  return [(nx * dx + ny * dy) / d, (ny * dx - nx * dy) / d];
}

export interface NewtonRun { root: number; steps: number; path: [number, number][] }

/** Iterate from a starting guess until within `tol` of a root (its index) or `maxIter` steps (root -1). */
export function newtonRun(x: number, y: number, tol = 1e-6, maxIter = 100): NewtonRun {
  const path: [number, number][] = [[x, y]];
  for (let k = 0; k <= maxIter; k++) {
    for (let r = 0; r < 3; r++) if (Math.hypot(x - ROOTS[r][0], y - ROOTS[r][1]) < tol) return { root: r, steps: k, path };
    if (k === maxIter) break;
    [x, y] = newtonStep(x, y);
    if (!Number.isFinite(x)) break;
    path.push([x, y]);
  }
  return { root: -1, steps: maxIter, path };
}

export interface NewtonMap { n: number; extent: number; root: Int8Array; steps: Uint8Array }

/** Which root each starting guess on an n x n grid over [-extent, extent]^2 finds, and in how many steps; row 0 is the
 * top (largest imaginary part). */
export function newtonMap(n: number, extent: number, tol = 1e-6, maxIter = 60): NewtonMap {
  const root = new Int8Array(n * n), steps = new Uint8Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    let x = -extent + ((j + 0.5) * 2 * extent) / n, y = extent - ((i + 0.5) * 2 * extent) / n;
    let r = -1, k = 0;
    for (; k <= maxIter; k++) {
      if ((x - 1) * (x - 1) + y * y < tol * tol) { r = 0; break; }
      if ((x + 0.5) * (x + 0.5) + (y - ROOTS[1][1]) * (y - ROOTS[1][1]) < tol * tol) { r = 1; break; }
      if ((x + 0.5) * (x + 0.5) + (y + ROOTS[1][1]) * (y + ROOTS[1][1]) < tol * tol) { r = 2; break; }
      if (k === maxIter) break;
      [x, y] = newtonStep(x, y);
      if (!Number.isFinite(x)) break;
    }
    root[i * n + j] = r;
    steps[i * n + j] = Math.min(255, k);
  }
  return { n, extent, root, steps };
}

// ------------------------------------------------------------------ the logistic map, read as symbols

/** The logistic map at r = 4, x -> 4 x (1 - x). */
export const logistic = (x: number) => 4 * x * (1 - x);

/** Its orbit from x0, n + 1 points. */
export function logisticOrbit(x0: number, n: number): number[] {
  const out = [x0];
  for (let k = 0; k < n; k++) out.push(logistic(out[k]));
  return out;
}

/** The symbol of a point: L left of 1/2, R right of it. */
export const symbolOf = (x: number) => (x < 0.5 ? 'L' : 'R');

/** The first n symbols of the orbit from x0. */
export const symbols = (x0: number, n: number) => logisticOrbit(x0, n - 1).map(symbolOf).join('');

/** How many leading symbols two starts share. */
export function sharedSymbols(x0: number, y0: number, max = 60): number {
  let x = x0, y = y0;
  for (let k = 0; k < max; k++) {
    if (symbolOf(x) !== symbolOf(y)) return k;
    x = logistic(x); y = logistic(y);
  }
  return max;
}

/** The interval of starts whose first symbols are `word` (they form one interval, since the map is conjugate to the
 * tent map; its width shrinks about by half with each symbol). Found by bisection on the conjugacy
 * x = sin^2(pi theta / 2), where the tent map's symbols are the Gray code of theta's binary digits. */
export function symbolInterval(word: string): [number, number] {
  // In tent-map coordinates, theta in [0, 1]: L means theta < 1/2; the tent map flips the order after an R
  let lo = 0, hi = 1, flipped = false;
  for (const ch of word) {
    const mid = (lo + hi) / 2;
    const left = (ch === 'L') !== flipped;
    if (left) hi = mid; else lo = mid;
    if (ch === 'R') flipped = !flipped;
  }
  const toX = (t: number) => Math.sin((Math.PI * t) / 2) ** 2;
  return [toX(lo), toX(hi)];
}
