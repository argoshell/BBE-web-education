// Systems for part 3 of the Design for a Brain walkthrough (Ashby, 2nd edition, chapters 6 to 9): parameters and
// fields, stability as a function of a parameter, and the Homeostat. Unlike chapters 4 and 5, these chapters lean on
// equations Ashby prints in his appendix (S. 19/11, 20/9, 20/10, 21/8, 21/12, 22/6), and those are used as printed.
// What he does not give (time-scale, self-feedback settings, the uniselectors' actual values) is ours and marked so.

import { RandomState } from '../core/random';
import { rk4Step, rk4Work, type Flow } from './ashby';
import { coalFalls, coalWarmth, FIRE, hearthFlow, SKIN_LIMITS, type FireAnimal, type FireParams } from './ashby2';

// ---------------------------------------------------------------- the pendulum at two lengths (S. 6/3, Table 6/3/1)

/**
 * Four lines of behaviour of a pendulum, as printed: x the angle from the vertical (degrees), y the angular velocity
 * (degrees per second), a reading every 0.05 s. One cell is blank on the printed page.
 */
export const TABLE_6_3_1 = {
  dt: 0.05,
  lines: [
    { length: 40, x: [0, null, 14, 20, 25, 28, 29], y: [147, 142, 129, 108, 80, 48, 12] },
    { length: 40, x: [14, 20, 25, 28, 29, 29, 27], y: [129, 108, 80, 48, 12, -24, -58] },
    { length: 60, x: [0, 7, 14, 21, 26, 31, 34], y: [147, 144, 135, 121, 101, 78, 51] },
    { length: 60, x: [21, 26, 31, 34, 36, 36, 35], y: [121, 101, 78, 51, 23, -6, -36] },
  ] as { length: number; x: (number | null)[]; y: number[] }[],
};

/**
 * The pendulum's flow for small swings, with its length a parameter: x the angle from the vertical, y its rate of
 * change (any one unit of angle for both). Table 6/3/1 agrees with this form, not with the exact pendulum's.
 */
export const smallSwingFlow = (length: number, g = 981): Flow => (s, out) => { out[0] = s[1]; out[1] = -(g / length) * s[0]; };

// ---------------------------------------------------------------- a field that depends on a parameter (S. 6/7, 21/8)

/** Ashby's example for Figure 21/8/1: dx1/dt = -x1 + a x2, dx2/dt = x1 - x2 + 1. */
export const parameterFlow = (a: number): Flow => (s, out) => { out[0] = -s[0] + a * s[1]; out[1] = s[0] - s[1] + 1; };
/** Its state of equilibrium, which exists for every a except 1. It is stable when a is below 1. */
export const parameterEquilibrium = (a: number): [number, number] | null => (Math.abs(1 - a) < 1e-9 ? null : [a / (1 - a), 1 / (1 - a)]);

// ---------------------------------------------------------------- equilibria of part and whole (S. 6/8 to 6/10)

/**
 * Two parts of one variable each, joined both ways (ours; the book argues this in words). Part A's variable x moves
 * toward the value of y; part B's variable y moves toward 2 tanh 2x. Each part, given the other's state, has one
 * state at which it rests.
 */
export const partARests = (y: number) => y;
export const partBRests = (x: number) => 2 * Math.tanh(2 * x);
export const vetoFlow: Flow = (s, out) => { out[0] = partARests(s[1]) - s[0]; out[1] = partBRests(s[0]) - s[1]; };
/** How far a state is from being one at which the part does not change (its speed there). */
export const vetoSpeeds = (x: number, y: number): [number, number] => [Math.abs(partARests(y) - x), Math.abs(partBRests(x) - y)];
/** The states of equilibrium of the whole: where both parts rest. The middle one is unstable. */
export function vetoEquilibria(): [number, number][] {
  let x = 2;
  for (let k = 0; k < 60; k++) x = partBRests(x);
  return [[-x, -x], [0, 0], [x, x]];
}

// ---------------------------------------------------------------- the rule of trial and error (S. 7/7, 7/23)

/**
 * Ashby's two conditions on the step-mechanisms (S. 7/7) in a form a simulation can run: they change when the
 * essential variables pass outside their limits (the critical states are met, S. 7/23), they change again after every
 * `patience` seconds spent outside, and they do not change while the essential variables are within limits.
 */
export class Trials {
  private outside = false;
  private due = 0;
  patience: number;
  constructor(patience: number) { this.patience = patience; }
  /** Call at every step: true when the step-mechanisms are to change now. */
  check(isOutside: boolean, t: number): boolean {
    if (!isOutside) { this.outside = false; return false; }
    if (!this.outside) { this.outside = true; this.due = t + this.patience; return true; }
    if (t >= this.due - 1e-9) { this.due += this.patience; return true; }
    return false;
  }
}

// ---------------------------------------------------------------- the kitten with the second feedback (S. 7/5 to 7/11)

/** The ways of behaving the kitten's step-mechanism can give it: the three animals of part 2. */
export const WAYS: FireAnimal[] = ['kitten-reversed', 'kitten-still', 'cat'];

/**
 * Part 2's hearth with one thing added: the kitten's way of behaving is a parameter S, and its skin temperature (the
 * essential variable) acts on S by the rule of `Trials`. A new value is one of the other two ways, picked blindly.
 */
export class LearningKitten {
  /** [x, h, g, c, F]: distance from the fire, the fallen coal (warmth felt, heat, place), the fire's present size. */
  readonly s: Float64Array;
  way: FireAnimal;
  /** The size the fire is being kept at; it burns up or dies down to this over some seconds. */
  fire: number;
  t = 0;
  /** Each change of S: when, and the way of behaving it changed to. */
  readonly changes: { t: number; way: FireAnimal }[] = [];
  private readonly trials: Trials;
  private readonly rng: RandomState;
  private readonly work = rk4Work(5);
  private flow: Flow;
  private flowKey = '';
  private readonly p: FireParams;

  constructor(seed: number, way: FireAnimal = 'kitten-reversed', x0 = 1.6, patience = 10, p: FireParams = FIRE) {
    this.p = p;
    this.way = way;
    this.fire = p.fire;
    this.s = Float64Array.from([x0, 0, 0, 0, p.fire]);
    this.trials = new Trials(patience);
    this.rng = new RandomState(seed);
    this.flow = hearthFlow({ ...p, animal: way });
  }

  skin(): number { const s = this.s; return this.p.room + s[4] / (s[0] * s[0]) + coalWarmth(s[0], s[1], s[3]); }
  inside(): boolean { const k = this.skin(); return k > SKIN_LIMITS[0] && k < SKIN_LIMITS[1]; }
  /** A coal falls out of the fire and lands beside the animal. */
  coal(): void { const c = coalFalls(this.s); for (let i = 0; i < 4; i++) this.s[i] = c[i]; }

  step(dt: number): void {
    const key = `${this.way}|${this.fire}`;
    if (key !== this.flowKey) { this.flow = hearthFlow({ ...this.p, fire: this.fire, animal: this.way }); this.flowKey = key; }
    rk4Step(this.flow, this.s, dt, this.work);
    this.t += dt;
    if (this.trials.check(!this.inside(), this.t)) {
      const others = WAYS.filter((w) => w !== this.way);
      this.way = others[this.rng.uniformRandomInteger(0, others.length - 1)];
      this.changes.push({ t: this.t, way: this.way });
    }
  }

  advance(seconds: number, dt = 0.01): void { for (let k = Math.round(seconds / dt); k > 0; k--) this.step(dt); }
}

// ---------------------------------------------------------------- a system that changes its own field (S. 7/20 to 7/24)

export interface Field2 { a: [number, number, number, number]; c: [number, number] }
/** The flow of one field: the two main variables move as a linear system about the state c. */
export const field2Flow = (f: Field2, rate = 1): Flow => (s, out) => {
  const u = s[0] - f.c[0], v = s[1] - f.c[1];
  out[0] = rate * (f.a[0] * u + f.a[1] * v); out[1] = rate * (f.a[2] * u + f.a[3] * v);
};
/** Whether a field's state of equilibrium is a stable one. */
export const field2Stable = (f: Field2) => f.a[0] + f.a[3] < 0 && f.a[0] * f.a[3] - f.a[1] * f.a[2] > 0;

export interface SeekerConfig {
  /** The values the two main variables can take: [x0, x1, y0, y1]. They stop at the edges. */
  plane: [number, number, number, number];
  /** The region free of critical states: [x0, x1, y0, y1]. Everything outside it is critical. */
  region: [number, number, number, number];
  start: [number, number];
  /** Seconds among the critical states before the step-mechanisms change again. */
  patience: number;
  rate: number;
  seed: number;
  /** Start, as the kitten does, with a field that does not hold the point. */
  firstFails?: boolean;
}

/** The plane of Ashby's Figure 9/16/1, with the critical states round a region in the middle as in Figure 7/23/1. */
export const SEEKER: SeekerConfig = { plane: [0, 20, 0, 10], region: [4, 16, 2, 8], start: [10, 5], patience: 2.5, rate: 1, seed: 1, firstFails: true };
/** The two regions of Figure 9/16/1. */
export const REGION_A: [number, number, number, number] = [0, 5, 0, 10];
export const REGION_B: [number, number, number, number] = [15, 20, 0, 10];

/**
 * The ultrastable system of S. 7/23 with two main variables (ours in its particulars: Ashby draws four fields and
 * gives no equations for them). Each value of the step-mechanisms gives the main variables one field, drawn at
 * random: a linear field about a state of equilibrium placed anywhere in the plane, each variable by itself stable
 * (S. 20/10), the effects between the two of either sign. The step-mechanisms follow the rule of `Trials`.
 */
export class FieldSeeker {
  readonly x: Float64Array;
  field: Field2;
  /** Fields that have arisen so far, the first included. */
  count = 1;
  /** Where the representative point was at each change of field. */
  readonly changes: { t: number; at: [number, number] }[] = [];
  region: [number, number, number, number];
  t = 0;
  private readonly trials: Trials;
  private readonly rng: RandomState;
  private readonly work = rk4Work(2);
  private flow: Flow;
  private readonly cfg: SeekerConfig;

  constructor(cfg: SeekerConfig) {
    this.cfg = cfg;
    this.x = Float64Array.from(cfg.start);
    this.region = [...cfg.region];
    this.trials = new Trials(cfg.patience);
    this.rng = new RandomState(cfg.seed);
    this.field = this.draw();
    while (cfg.firstFails && this.holds()) this.field = this.draw();
    this.flow = field2Flow(this.field, cfg.rate);
  }

  private draw(): Field2 {
    const r = this.rng, [x0, x1, y0, y1] = this.cfg.plane;
    for (;;) {
      const a: Field2['a'] = [r.uniformRandom(-1, 0), r.uniformRandom(-1, 1), r.uniformRandom(-1, 1), r.uniformRandom(-1, 0)];
      // A field that is all but singular would have the point crawl for minutes; such draws (about 1 in 50) are passed over
      if (Math.abs(a[0] * a[3] - a[1] * a[2]) < 0.02) continue;
      return { a, c: [r.uniformRandom(x0, x1), r.uniformRandom(y0, y1)] };
    }
  }

  inside(): boolean { const [x0, x1, y0, y1] = this.region, x = this.x; return x[0] > x0 && x[0] < x1 && x[1] > y0 && x[1] < y1; }
  /** Whether the field now in force would hold the point: its equilibrium is stable and lies in the region. */
  holds(): boolean { const [x0, x1, y0, y1] = this.region, c = this.field.c; return field2Stable(this.field) && c[0] > x0 && c[0] < x1 && c[1] > y0 && c[1] < y1; }

  step(dt: number): void {
    const x = this.x, [x0, x1, y0, y1] = this.cfg.plane;
    rk4Step(this.flow, x, dt, this.work);
    x[0] = Math.max(x0, Math.min(x1, x[0])); x[1] = Math.max(y0, Math.min(y1, x[1]));
    this.t += dt;
    if (this.trials.check(!this.inside(), this.t)) {
      this.field = this.draw(); this.flow = field2Flow(this.field, this.cfg.rate);
      this.count++; this.changes.push({ t: this.t, at: [x[0], x[1]] });
    }
  }

  advance(seconds: number, dt = 0.01): void { for (let k = Math.round(seconds / dt); k > 0; k--) this.step(dt); }
}

// ---------------------------------------------------------------- stability of dx/dt = A x (S. 20/9, 20/10)

/** Coefficients c1..cn of the characteristic equation L^n + c1 L^(n-1) + ... + cn = 0 (Faddeev-LeVerrier). */
export function charPoly(A: number[][]): number[] {
  const n = A.length, c: number[] = [];
  let M = A.map((r) => [...r]);
  for (let k = 1; k <= n; k++) {
    let tr = 0;
    for (let i = 0; i < n; i++) tr += M[i][i];
    const ck = -tr / k;
    c.push(ck);
    // M <- A (M + ck I)
    const N = M.map((r, i) => r.map((v, j) => v + (i === j ? ck : 0)));
    M = A.map((r) => N[0].map((_, j) => r.reduce((s, v, m) => s + v * N[m][j], 0)));
  }
  return c;
}

/** Hurwitz's test, which Ashby used on his random matrices: every latent root has a negative real part. */
export function hurwitzStable(A: number[][]): boolean {
  const c = [1, ...charPoly(A)], n = A.length;
  let prev: number[] = [], cur: number[] = [];
  for (let i = 0; i <= n; i += 2) prev.push(c[i]);
  for (let i = 1; i <= n; i += 2) cur.push(c[i]);
  for (let k = 1; k <= n; k++) {
    if (!(cur[0] > 0)) return false;
    const next: number[] = [];
    for (let i = 0; i + 1 < prev.length; i++) next.push(prev[i + 1] - (prev[0] / cur[0]) * (cur[i + 1] ?? 0));
    prev = cur; cur = next;
  }
  return true;
}

/**
 * Fraction of n-variable linear systems that are stable when every effect of one variable on another is drawn evenly
 * between -1 and +1. `self` fixes each variable's effect on itself; left out, that is drawn in the same way.
 */
export function fractionStable(n: number, samples: number, seed: number, self?: number): number {
  const rng = new RandomState(seed);
  let stable = 0;
  for (let s = 0; s < samples; s++) {
    const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j && self !== undefined ? self : rng.uniformRandom(-1, 1))));
    if (hurwitzStable(A)) stable++;
  }
  return stable / samples;
}

// ---------------------------------------------------------------- the Homeostat (chapter 8; S. 19/11, 22/3, 22/6)

/** A unit's relay closes when its needle is more than about 45 degrees from the centre (S. 8/3, 22/6). */
export const CRITICAL = Math.PI / 4;
/** Where a needle meets the end of its trough. The book gives no angle; this is ours. */
export const TRAVEL = 1.25;
/** Positions on each uniselector (S. 8/2). */
export const POSITIONS = 25;
/** Each unit's effect on itself through coil D, set by hand. The book gives no setting; this is ours. */
export const SELF = -0.4;
/** Units of Ashby's reduced time (S. 19/11) per second. The book gives no time-scale; this is ours. */
export const RATE = 2;

export interface HomeostatConfig {
  /** Units in use: 1 to 4. */
  n: number;
  /** hand[i][j]: the effect of unit j on unit i as set by hand (commutator for the sign, potentiometer for the size). */
  hand: number[][];
  /** uni[i][j]: whether that input is switched to unit i's uniselector. */
  uni: boolean[][];
  /** Seconds between tests of the relays: 1 to 10 on the machine, 3 in Ashby's example (S. 8/2). */
  testEvery: number;
  /** How fast the needles move: units of Ashby's reduced time (S. 19/11) per second. */
  rate: number;
  /** Size of the small continual disturbance to each needle (vibration; ours). */
  noise: number;
  /** Seed for the uniselectors' values and the disturbance. */
  seed: number;
}

/**
 * The values wired on one unit's uniselector: for each of the 25 positions, one value for each input, drawn evenly
 * between -1 and +1 (S. 22/6). Ashby took his from Fisher and Yates' table of random numbers; ours come from the
 * site's generator.
 */
export function uniselectorValues(seed: number, unit: number, n: number): number[][] {
  const rng = new RandomState(seed * 7919 + unit * 104729 + 13);
  return Array.from({ length: POSITIONS }, () => Array.from({ length: n }, () => rng.uniformRandom(-1, 1)));
}

/**
 * The Homeostat in Ashby's reduced form (S. 19/11, 22/6): dx_i/dt = sum over j of a_ij x_j, x_i being the deviation
 * of needle i from its central position. Every `testEvery` seconds each unit's relay is tested, and a unit whose
 * needle is beyond the critical angle has its uniselector moved on one position, which changes the values of that
 * unit's inputs. Nothing else changes at a step: the needles carry on from where they are.
 */
export class Homeostat {
  readonly n: number;
  readonly x: Float64Array;
  /** Position of each unit's uniselector. */
  readonly pos: number[];
  readonly hand: number[][];
  readonly uni: boolean[][];
  /** A needle held by the operator's finger, or null. */
  readonly held: (number | null)[];
  /** +1, or -1 when the operator has turned that unit's output leads round, reversing its effect on every other unit. */
  readonly polarity: number[];
  /** Each move of a uniselector: when, and which unit's. */
  readonly marks: { t: number; unit: number }[] = [];
  t = 0;
  testEvery: number;
  private readonly table: number[][][];
  private readonly rng: RandomState;
  private readonly rate: number;
  private readonly noise: number;
  private nextTest: number;
  private readonly k: Float64Array;
  private readonly mid: Float64Array;

  constructor(cfg: HomeostatConfig) {
    this.n = cfg.n;
    this.x = new Float64Array(cfg.n);
    this.pos = new Array(cfg.n).fill(0);
    this.hand = cfg.hand.map((r) => [...r]);
    this.uni = cfg.uni.map((r) => [...r]);
    this.held = new Array(cfg.n).fill(null);
    this.polarity = new Array(cfg.n).fill(1);
    this.testEvery = cfg.testEvery;
    this.nextTest = cfg.testEvery;
    this.rate = cfg.rate;
    this.noise = cfg.noise;
    this.table = Array.from({ length: cfg.n }, (_, i) => uniselectorValues(cfg.seed, i, cfg.n));
    this.rng = new RandomState(cfg.seed * 31 + 7);
    this.k = new Float64Array(cfg.n);
    this.mid = new Float64Array(cfg.n);
  }

  /** The effect of unit j on unit i now. */
  a(i: number, j: number): number { return (this.uni[i][j] ? this.table[i][this.pos[i]][j] : this.hand[i][j]) * (i === j ? 1 : this.polarity[j]); }
  matrix(): number[][] { return Array.from({ length: this.n }, (_, i) => Array.from({ length: this.n }, (_, j) => this.a(i, j))); }
  /** Whether the field now in force is a stable one. */
  stable(): boolean { return hurwitzStable(this.matrix()); }
  /** Whether every needle is within the critical angle. */
  inside(): boolean { return this.x.every((v) => Math.abs(v) <= CRITICAL); }

  private slope(x: Float64Array, out: Float64Array) {
    for (let i = 0; i < this.n; i++) { let s = 0; for (let j = 0; j < this.n; j++) s += this.a(i, j) * x[j]; out[i] = s * this.rate; }
  }

  step(dt: number): void {
    const { n, x, k, mid } = this;
    this.slope(x, k);
    for (let i = 0; i < n; i++) mid[i] = x[i] + 0.5 * dt * k[i];
    this.slope(mid, k);
    const jolt = this.noise * Math.sqrt(dt);
    for (let i = 0; i < n; i++) {
      let v = x[i] + dt * k[i] + (jolt ? this.rng.gaussianRandom(0, 1) * jolt : 0);
      const h = this.held[i];
      if (h !== null) v = h;
      x[i] = Math.max(-TRAVEL, Math.min(TRAVEL, v));
    }
    this.t += dt;
    if (this.t >= this.nextTest - 1e-9) {
      this.nextTest += this.testEvery;
      for (let i = 0; i < n; i++) {
        if (Math.abs(x[i]) > CRITICAL && this.uni[i].some(Boolean)) { this.pos[i] = (this.pos[i] + 1) % POSITIONS; this.marks.push({ t: this.t, unit: i }); }
      }
    }
  }

  advance(seconds: number, dt = 0.01): void { for (let k = Math.round(seconds / dt); k > 0; k--) this.step(dt); }
}

/** Ashby's first experiment (S. 8/4, Figure 8/4/1): two units, 1 -> 2 set by hand, 2 -> 1 on unit 1's uniselector. */
export function twoUnitLoop(seed: number, self = SELF, testEvery = 3): HomeostatConfig {
  return { n: 2, hand: [[self, 0], [1, self]], uni: [[false, true], [false, false]], testEvery, rate: RATE, noise: 0.01, seed };
}

/** Two units with both connections set by hand: an ordinary system of two variables, stable or not as set. */
export function twoUnitsByHand(a12: number, a21: number, self = SELF): HomeostatConfig {
  return { n: 2, hand: [[self, a12], [a21, self]], uni: [[false, false], [false, false]], testEvery: 3, rate: RATE, noise: 0.01, seed: 1 };
}

/** All four units, every input from another unit on the uniselectors, each unit's effect on itself set by hand. */
export function fourUnits(seed: number, self = SELF, testEvery = 3): HomeostatConfig {
  const n = 4;
  return {
    n, hand: Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? self : 0))),
    uni: Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i !== j)), testEvery, rate: RATE, noise: 0.01, seed,
  };
}
