// Cells steered by their own metabolism, for the explorable "Behavior from metabolism", after Egbert, Barandiaran & Di Paolo
// (2010), "A minimal model of metabolism-based chemotaxis". A catalyst C makes more of itself from a material M and an energy
// source E, and the more C there is, the more often the cell tumbles. It has no sensor and no goal. Constants are those of
// the paper's Table 1, equations those of its Table 2. Checked in tests/metabolism.test.ts.

import { RandomState } from '../core/random';

/** What a cell takes up: material and energy, a second pair of them, and a poison that binds E. */
export type Chemical = 'M' | 'E' | 'N' | 'F' | 'S';
export const CHEMICALS: Chemical[] = ['M', 'E', 'N', 'F', 'S'];

/** How a chemical is spread over the square from -100 to 100. */
export type Spread =
  | { kind: 'around'; x: number; y: number; peak: number }
  | { kind: 'everywhere'; level: number }
  | { kind: 'strip'; below: number; level: number }
  | { kind: 'alongX' | 'alongY'; level: number };

/** Where each chemical is, and what is added halfway through a trial. */
export interface World { spreads: Partial<Record<Chemical, Spread>>; later?: Partial<Record<Chemical, Spread>> }

export const HALF = 100;
export function level(s: Spread | undefined, x: number, y: number): number {
  if (!s) return 0;
  switch (s.kind) {
    case 'around': return s.peak * Math.exp(-((x - s.x) ** 2 + (y - s.y) ** 2) / 2000);
    case 'everywhere': return s.level;
    case 'strip': return x < s.below ? s.level : 0;
    case 'alongX': return (s.level * (x + HALF)) / (2 * HALF);
    case 'alongY': return (s.level * (y + HALF)) / (2 * HALF);
  }
}

/** Free energies, from Table 1. Every rate follows from them and an activation energy. */
const ENERGY = { E: 200, M: 40, C: 48, MC: 91, W: 10 };
/** The rate of a reaction over a barrier, in the downhill direction, and uphill by a further climb. */
export const rate = (barrier: number, climb = 0): number => Math.exp(-barrier - climb);
/** M + C -> MC climbs 3 in energy; back again it falls. MC + E -> 2C + W falls so far (185) that it never runs backward. */
export const BIND = rate(1, ENERGY.MC - ENERGY.M - ENERGY.C), UNBIND = rate(1), MAKE = rate(0.5), POISON = rate(0.01), DECAY = rate(4);
/** Uptake of every chemical, as a share of its level outside, per time unit. */
export const UPTAKE = 0.2;

/** Speed, and tumbles per time unit: the paper's chance of 0.00001 + 0.01 C in each step of 0.01. */
export const SPEED = 0.05, TUMBLE_BASE = 0.001, TUMBLE_C = 1;
export const tumbleRate = (c: number): number => TUMBLE_BASE + TUMBLE_C * c;
/** The catalyst a cell settles at where M and E are both at a level: each pair taken up makes one more C, and C decays. */
export const settled = (food: number): number => (UPTAKE * food) / DECAY;

/** A trial of 2.5 million steps of 0.01. */
export const TRIAL = 25000;
export const START_LEVEL = 0.05;
export const DT = 0.05;
const LOOK_EVERY = 20;

/** What sets a cell's tumbling: its catalyst, or, for this site's comparisons, a sensor that reads E outside it, either as it
 *  is now or averaged over the last while. Both sensors are set to tumble as often as a cell that has settled there would. */
export type Steering = 'metabolism' | 'sensor' | 'memory';
/** How far back the sensor with a memory averages. */
export const MEMORY = 200;

/** How much of two reactants meets in a step: k a b dt, held below what there is of either. */
const flux = (k: number, a: number, b: number, dt: number) => (k * a * b * dt) / (1 + k * dt * (a + b));

/** A 10 x 10 grid of starting places. */
export const GRID: [number, number][] = Array.from({ length: 100 }, (_, k) => [-90 + 20 * (k % 10), -90 + 20 * Math.floor(k / 10)]);

/** Many cells in one world. They don't affect the world or one another. */
export class Colony {
  readonly n: number;
  t = 0;
  readonly x: Float64Array; readonly y: Float64Array; readonly angle: Float64Array;
  /** Each cell's step along its heading. */
  private readonly dx: Float64Array; private readonly dy: Float64Array;
  /** Inside each cell: the catalyst, free and bound to M or to N, and what it has taken up. */
  readonly c: Float64Array; readonly mc: Float64Array; readonly nc: Float64Array;
  readonly inside: Record<Chemical, Float64Array>;
  /** What sets each cell's tumbling now, in units of catalyst. */
  readonly drive: Float64Array;
  /** What a sensor with a memory holds. */
  private readonly held: Float64Array;
  private readonly around: Record<Chemical, Float64Array>;
  private readonly rs: RandomState;
  private world: World;
  private readonly steering: Steering;
  private untilLook = 0;
  private poisonedBefore = false;
  /** Whether what comes later has been added. */
  added = false;

  constructor(world: World, seed = 1, steering: Steering = 'metabolism', starts: [number, number][] = GRID) {
    const n = (this.n = starts.length), arr = (v = 0) => new Float64Array(n).fill(v);
    const each = () => Object.fromEntries(CHEMICALS.map((k) => [k, arr()])) as Record<Chemical, Float64Array>;
    this.world = world; this.steering = steering; this.rs = new RandomState(seed);
    this.x = Float64Array.from(starts, (s) => s[0]); this.y = Float64Array.from(starts, (s) => s[1]);
    this.angle = Float64Array.from({ length: n }, () => this.rs.uniformRandom(0, 2 * Math.PI));
    this.dx = this.angle.map((a) => SPEED * DT * Math.cos(a)); this.dy = this.angle.map((a) => SPEED * DT * Math.sin(a));
    this.c = arr(START_LEVEL); this.mc = arr(); this.nc = arr(); this.held = arr(START_LEVEL); this.drive = arr(START_LEVEL);
    this.inside = each(); this.around = each();
    const has = (k: Chemical) => world.spreads[k] !== undefined;
    // Cells start with a little of what they live on; where M lies only in a strip, they start with none (Experiment 5).
    if (has('M') && world.spreads.M!.kind !== 'strip') { this.inside.M.fill(START_LEVEL); this.mc.fill(START_LEVEL); }
    if (has('N')) { this.inside.N.fill(START_LEVEL); this.nc.fill(START_LEVEL); }
    for (const k of ['E', 'F'] as const) if (has(k)) this.inside[k].fill(START_LEVEL);
  }
  /** The world as it is now. */
  now(): World['spreads'] { return this.added ? { ...this.world.spreads, ...this.world.later } : this.world.spreads; }
  /** Change the world under the cells. */
  setWorld(w: World) { this.world = w; this.untilLook = 0; for (const k of CHEMICALS) this.around[k].fill(0); }
  addNow() { this.added = true; this.untilLook = 0; }
  run(T: number) { const steps = Math.round(T / DT); for (let k = 0; k < steps; k++) this.step(); }

  private look() {
    const w = this.now();
    for (const k of CHEMICALS) { const s = w[k], a = this.around[k]; if (s) for (let i = 0; i < this.n; i++) a[i] = level(s, this.x[i], this.y[i]); }
  }
  step() {
    if (!this.added && this.world.later && this.t >= TRIAL / 2) this.addNow();
    if (this.untilLook-- <= 0) { this.look(); this.untilLook = LOOK_EVERY - 1; }
    const { x, y, dx, dy, c, mc, nc, rs, drive, held, steering } = this, { M, E, N, F, S } = this.inside, a = this.around;
    const up = UPTAKE * DT, keep = 1 / (1 + DECAY * DT), go = SPEED * DT;
    const second = this.world.spreads.N !== undefined, poisoned = this.now().S !== undefined || this.poisonedBefore;
    this.poisonedBefore = poisoned;
    for (let i = 0; i < this.n; i++) {
      M[i] += up * a.M[i]; E[i] += up * a.E[i];
      if (poisoned) {
        S[i] += up * a.S[i];
        const p = flux(POISON, S[i], E[i], DT); S[i] -= p; E[i] -= p;
      }
      const b1 = flux(BIND, M[i], c[i], DT) - UNBIND * mc[i] * DT; M[i] -= b1; c[i] -= b1; mc[i] += b1;
      const m1 = flux(MAKE, mc[i], E[i], DT); mc[i] -= m1; E[i] -= m1; c[i] += 2 * m1;
      if (second) {
        N[i] += up * a.N[i]; F[i] += up * a.F[i];
        const b2 = flux(BIND, N[i], c[i], DT) - UNBIND * nc[i] * DT; N[i] -= b2; c[i] -= b2; nc[i] += b2;
        const m2 = flux(MAKE, nc[i], F[i], DT); nc[i] -= m2; F[i] -= m2; c[i] += 2 * m2;
      }
      c[i] *= keep;
      if (steering === 'memory') held[i] += (DT / MEMORY) * (settled(a.E[i]) - held[i]);
      drive[i] = steering === 'metabolism' ? c[i] : steering === 'sensor' ? settled(a.E[i]) : held[i];
      const r = tumbleRate(drive[i]) * DT;
      if (rs.uniformRandom(0, 1) < r / (1 + r)) {
        const to = (this.angle[i] = rs.uniformRandom(0, 2 * Math.PI)); dx[i] = go * Math.cos(to); dy[i] = go * Math.sin(to);
      } else {
        const nx = x[i] + dx[i], ny = y[i] + dy[i];
        x[i] = nx > HALF ? HALF : nx < -HALF ? -HALF : nx; y[i] = ny > HALF ? HALF : ny < -HALF ? -HALF : ny;
      }
    }
    this.t += DT;
  }
}

/** The same food, M and E together, around one place. */
export const foodAt = (x: number, y: number): World => ({ spreads: { M: { kind: 'around', x, y, peak: 1 }, E: { kind: 'around', x, y, peak: 1 } } });
/** How far cells spread evenly over the square are from a place, on average. */
export const evenDistance = (x: number, y: number): number => GRID.reduce((s, [a, b]) => s + Math.hypot(a - x, b - y), 0) / GRID.length;

/** What a place is worth to a cell that stays there, as a level of food: the scarcer of M and of the E that poison leaves,
 *  and the same for the second pair. settled() of it is the catalyst such a cell comes to hold. */
export function worth(w: World['spreads'], x: number, y: number): number {
  const l = (k: Chemical) => level(w[k], x, y);
  return Math.min(l('M'), Math.max(0, l('E') - l('S'))) + Math.min(l('N'), l('F'));
}

/** The catalyst in a cell that swims straight across food centered at 0, from -100 to 100, at each unit of the way. */
export function crossing(): { x: number; c: number; settled: number }[] {
  const w = foodAt(0, 0), at = w.spreads.E, out: { x: number; c: number; settled: number }[] = [];
  const co = new Colony(w, 1, 'metabolism', [[-HALF, 0]]), per = Math.round(1 / (SPEED * DT));
  for (let u = -HALF; u <= HALF; u++) {
    out.push({ x: u, c: co.c[0], settled: settled(level(at, u, 0)) });
    for (let k = 0; k < per; k++) { co.x[0] = u + k / per; co.y[0] = 0; co.step(); }
  }
  return out;
}

/** Each cell's distance from a point. */
export const distances = (co: Colony, x: number, y: number): number[] => Array.from(co.x, (v, i) => Math.hypot(v - x, co.y[i] - y));
export function meanSd(v: number[]): { mean: number; sd: number } {
  const mean = v.reduce((s, a) => s + a, 0) / v.length;
  return { mean, sd: Math.sqrt(v.reduce((s, a) => s + (a - mean) ** 2, 0) / v.length) };
}

const at = (x: number, y: number, peak = 1): Spread => ({ kind: 'around', x, y, peak });
const everywhere = (l: number): Spread => ({ kind: 'everywhere', level: l });
/** The worlds of the paper's six experiments, with their published levels and places. */
export const WORLDS = {
  food: foodAt(100, 0),
  plenty: { spreads: { M: at(100, 0), E: at(100, 0), N: everywhere(0.5), F: everywhere(0.5) } },
  two: { spreads: { M: at(100, 100), E: at(100, 100), N: at(100, -100), F: at(100, -100) }, later: { S: everywhere(1) } },
  poison: { spreads: { M: everywhere(0.5), E: everywhere(0.5) }, later: { S: at(100, 0, 5) } },
  history: { spreads: { M: { kind: 'strip', below: -90, level: 1 }, E: at(100, 0) } },
  mixture: { spreads: { M: { kind: 'alongY', level: 0.5 }, E: { kind: 'alongX', level: 0.5 }, S: at(75, 75, 3) } },
} satisfies Record<string, World>;
export type WorldName = keyof typeof WORLDS;
