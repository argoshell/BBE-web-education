// Systems for part 2 of the Design for a Brain walkthrough (Ashby, 2nd edition, chapters 4 and 5): stability as a
// property of a region of a field, feedback and its polarity, goal-seeking, the stability of wholes, and adaptation
// as stability. Ashby gives no equations in these chapters. Every system here is the simplest ordinary one that does
// what his text describes, and the pages say so.

import { rk4Step, rk4Work, type Flow } from './ashby';

// ---------------------------------------------------------------- a ball on a corrugated surface (S. 4/3, 4/8)

/**
 * Height of the surface at lateral distance x: troughs at even x, ridges at odd x. With enough friction to neglect
 * momentum (Ashby's condition) the ball's distance is state-determined on its own and moves downhill.
 */
export const surfaceHeight = (x: number) => 0.5 * (1 - Math.cos(Math.PI * x));
export const surfaceFlow: Flow = (s, out) => { out[0] = -Math.sin(Math.PI * s[0]); };

/**
 * Ashby's test (S. 4/8) for a region of a one-variable field: it is stable when every line of behaviour that starts
 * inside it stays inside it. For an interval that holds exactly when the field does not point outward at either end.
 */
export function intervalStable(flow: Flow, a: number, b: number): boolean {
  const out = new Float64Array(1);
  flow([a], out); const atA = out[0];
  flow([b], out); const atB = out[0];
  return atA >= -1e-12 && atB <= 1e-12;
}

/** The same test done the long way: follow lines of behaviour from `n` states spread over the interval. */
export function intervalStableBySimulation(flow: Flow, a: number, b: number, n = 41, T = 30, dt = 0.01): boolean {
  const work = rk4Work(1), s = new Float64Array(1);
  for (let k = 0; k < n; k++) {
    s[0] = a + ((b - a) * k) / (n - 1);
    for (let t = 0; t < T; t += dt) {
      rk4Step(flow, s, dt, work);
      if (s[0] < a - 1e-6 || s[0] > b + 1e-6) return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------- the cube (S. 4/1, 4/5, Figure 4/5/1)

/**
 * A uniform cube of side `side` (m) rocking on one of its lower edges without slipping: x is the angle of its face to
 * the horizontal (positive when it stands on one edge, negative on the opposite one), y the rate of change. It
 * balances on an edge at 45 degrees. When the face comes down flat it does not bounce: the state goes to rest.
 */
export const CUBE = { side: 1, g: 9.81 };
export const cubeK = (c = CUBE) => (3 * c.g) / (2 * Math.SQRT2 * c.side);
const QUARTER = Math.PI / 4;

/** Energy per unit moment of inertia: what a line of behaviour keeps until the face lands. */
export const cubeEnergy = (x: number, y: number, c = CUBE) => 0.5 * y * y + cubeK(c) * (Math.sin(Math.abs(x) + QUARTER) - Math.SQRT1_2);

/** The push (rad/s) that, given to the cube resting on its face, just carries it up to balance on an edge. */
export const cubeTippingPush = (c = CUBE) => Math.sqrt(2 * cubeK(c) * (1 - Math.SQRT1_2));

export interface CubeLine { line: number[][]; end: 'rest' | 'over' | 'moving' }

/**
 * The cube's line of behaviour from (x, y), a state every `dt`, until it comes to rest on its face ('rest'), goes
 * over onto the next face ('over': the angle passes 90 degrees) or `T` runs out.
 */
export function cubeLine(x0: number, y0: number, dt = 0.01, T = 6, c = CUBE): CubeLine {
  const k = cubeK(c), sub = 8, h = dt / sub;
  let x = x0, y = y0;
  const line: number[][] = [[x, y]];
  if (x === 0 && y === 0) return { line, end: 'rest' };
  // Which edge the cube is on: fixed until it lands
  const side = x !== 0 ? Math.sign(x) : Math.sign(y);
  const acc = (q: number) => -side * k * Math.cos(Math.abs(q) + QUARTER);
  for (let t = 0; t < T - 1e-9; t += dt) {
    for (let j = 0; j < sub; j++) {
      // Velocity Verlet: keeps the energy of the rocking cube steady
      const a0 = acc(x), xn = x + y * h + 0.5 * a0 * h * h, yn = y + 0.5 * (a0 + acc(xn)) * h;
      if (xn * side <= 0) { line.push([0, yn], [0, 0]); return { line, end: 'rest' }; }
      x = xn; y = yn;
      if (Math.abs(x) >= Math.PI / 2) { line.push([x, y]); return { line, end: 'over' }; }
    }
    line.push([x, y]);
  }
  return { line, end: 'moving' };
}

// ---------------------------------------------------------------- Watt's governor as a ring (S. 4/1, 4/5, 4/12, 4/14)

/**
 * Three variables, each the departure of a quantity from its usual value: x the speed of the engine, y the distance
 * between the weights, z the flow of steam. Ashby gives the ring (speed -> weights -> steam -> speed) and the order
 * of events; the equations are ours: each variable follows the one before it in the ring with a lag.
 */
export interface GovernorParams {
  /** How strongly a change is passed once round the ring. */
  strength: number;
  /** +1 for a link assembled as designed, -1 for one put in backwards: speed->weights, weights->steam, steam->speed. */
  links: [number, number, number];
  /** Variables held fixed by the experimenter (S. 4/12): their rates are zero. */
  clamp?: [boolean, boolean, boolean];
}

export const GOVERNOR: GovernorParams = { strength: 3, links: [1, 1, 1] };

export function governorFlow(p: GovernorParams = GOVERNOR): Flow {
  const [a, b, c] = p.links, g = Math.cbrt(p.strength), cl = p.clamp ?? [false, false, false];
  return (s, out) => {
    out[0] = cl[0] ? 0 : c * g * s[2] - s[0];
    out[1] = cl[1] ? 0 : a * g * s[0] - s[1];
    // As designed, wider weights close the throttle: the one link that reverses the change
    out[2] = cl[2] ? 0 : -b * g * s[1] - s[2];
  };
}

/**
 * Whether the ring returns to its resting state after a small disturbance. A change passed once round comes back
 * multiplied by -strength x (product of the links): the ring is stable when that number lies between -8 and 1.
 */
export function governorStable(p: GovernorParams): boolean {
  const loop = -p.strength * p.links[0] * p.links[1] * p.links[2];
  return loop < 1 && loop > -8;
}

/** Largest departure of any variable at time T after a unit push to the engine's speed. */
export function governorAfter(p: GovernorParams, T = 40, dt = 0.01): number {
  const flow = governorFlow(p), s = Float64Array.from([1, 0, 0]), work = rk4Work(3);
  for (let t = 0; t < T; t += dt) rk4Step(flow, s, dt, work);
  return Math.max(Math.abs(s[0]), Math.abs(s[1]), Math.abs(s[2]));
}

/**
 * The experiment of S. 4/12 for one pair: with the third variable held fixed, start `from` at two different values
 * and record what `to` does each time. There is an immediate effect from -> to when the two records differ.
 */
export function immediateEffect(p: GovernorParams, from: number, to: number, T = 4, dt = 0.02): { runs: number[][]; differs: boolean } {
  const third = 3 - from - to, clamp: [boolean, boolean, boolean] = [false, false, false];
  clamp[third] = true;
  const flow = governorFlow({ ...p, clamp }), work = rk4Work(3);
  const runs = [1, -1].map((start) => {
    const s = new Float64Array(3); s[from] = start;
    const rec = [s[to]];
    for (let t = 0; t < T - 1e-9; t += dt) { rk4Step(flow, s, dt, work); rec.push(s[to]); }
    return rec;
  });
  const gap = Math.max(...runs[0].map((v, k) => Math.abs(v - runs[1][k])));
  return { runs, differs: gap > 1e-6 };
}

// ---------------------------------------------------------------- a thermostat (S. 4/6, 4/7, 4/10, 4/16)

/**
 * A bath held by an on-off heater: T the water's temperature, H how hot the element is, K the temperature of the
 * capsule that works the switch (Ashby's gas thermostat senses with a capsule). Element and capsule each follow with
 * a lag, which is what makes the bath end in a small steady swing and not at a point. Time is in minutes. `reversed`
 * is the thermostat of S. 4/7 with a component put in backwards: it heats when the capsule is already too warm.
 * All numbers are ours.
 */
export interface ThermostatParams { setting: number; reversed: boolean; room: number; power: number; elementLag: number; bathLag: number; capsuleLag: number }
export const THERMOSTAT: ThermostatParams = { setting: 37, reversed: false, room: 20, power: 40, elementLag: 0.5, bathLag: 6, capsuleLag: 0.15 };

/** State: [T, H, K]. */
export function thermostatFlow(p: ThermostatParams = THERMOSTAT): Flow {
  return (s, out) => {
    const cold = s[2] < p.setting, on = p.reversed ? !cold : cold;
    out[0] = (s[1] - (s[0] - p.room)) / p.bathLag;
    out[1] = ((on ? p.power : 0) - s[1]) / p.elementLag;
    out[2] = (s[0] - s[2]) / p.capsuleLag;
  };
}

/** Lowest and highest water temperature between minutes `from` and `to`, starting with water and capsule at `T0` and the element at `H0`. */
export function thermostatRange(p: ThermostatParams, T0: number, H0: number, from: number, to: number, dt = 0.005): [number, number] {
  const flow = thermostatFlow(p), s = Float64Array.from([T0, H0, T0]), work = rk4Work(3);
  let lo = Infinity, hi = -Infinity;
  for (let t = 0; t < to; t += dt) {
    rk4Step(flow, s, dt, work);
    if (t >= from) { lo = Math.min(lo, s[0]); hi = Math.max(hi, s[0]); }
  }
  return [lo, hi];
}

// ---------------------------------------------------------------- joining systems (S. 4/18)

/**
 * Two one-variable systems, each stable alone (left to itself each returns to zero), joined so that y acts on x with
 * strength `yOnX` and x on y with strength `xOnY`. The whole is stable only while yOnX * xOnY < 1.
 */
export const joinedFlow = (yOnX: number, xOnY: number): Flow => (s, out) => { out[0] = -s[0] + yOnX * s[1]; out[1] = -s[1] + xOnY * s[0]; };
export const joinedStable = (yOnX: number, xOnY: number) => yOnX * xOnY < 1;

// ---------------------------------------------------------------- homeostasis: body temperature (S. 5/3, 5/4, 5/10)

/**
 * Temperature of the body's core in surroundings at `air` degrees. Heat is made at a basal rate and lost in
 * proportion to the difference from the air; with the mechanisms working, shivering adds heat as the core falls below
 * normal and sweating removes it as the core rises above. One time unit is roughly an hour. The numbers are ours and
 * are only meant to behave in the right way.
 */
export interface BodyParams { air: number; regulated: boolean; normal: number; basal: number; gain: number; maxShiver: number; maxSweat: number }
export const BODY: BodyParams = { air: 28, regulated: true, normal: 37, basal: 9, gain: 20, maxShiver: 25, maxSweat: 20 };
/** The limits outside which the body is in danger (our round numbers). */
export const BODY_LIMITS: [number, number] = [35, 40];

/** Heat added by shivering (positive) or removed by sweating (negative) at core temperature T. */
export function bodyEffort(T: number, p: BodyParams = BODY): number {
  if (!p.regulated) return 0;
  const err = p.normal - T;
  return err >= 0 ? Math.min(p.maxShiver, p.gain * err) : -Math.min(p.maxSweat, -p.gain * err);
}

export const bodyFlow = (p: BodyParams = BODY): Flow => (s, out) => { out[0] = p.basal + bodyEffort(s[0], p) - (s[0] - p.air); };

/** The core temperature the body settles at in air of the given temperature. */
export function bodySettles(p: BodyParams): number {
  const flow = bodyFlow(p), s = Float64Array.from([p.normal]), work = rk4Work(1);
  for (let t = 0; t < 60; t += 0.005) rk4Step(flow, s, 0.005, work);
  return s[0];
}

// ---------------------------------------------------------------- the cat and the fire (S. 1/17, 5/6)

/**
 * One variable: the animal's distance from the fire (m). Its skin is warmed by the room and by the fire, less the
 * further away it sits. The adult cat moves away when its skin is too warm and nearer when too cool. Two of the
 * kitten's possible first ways of behaving: the same reaction the wrong way round, and no reaction at all.
 */
export type FireAnimal = 'cat' | 'kitten-reversed' | 'kitten-still';
export interface FireParams { fire: number; animal: FireAnimal; room: number; comfort: number; quickness: number }
export const FIRE: FireParams = { fire: 30, animal: 'cat', room: 15, comfort: 33, quickness: 0.05 };
/** Skin temperatures between which the animal is neither chilled nor burned (ours). */
export const SKIN_LIMITS: [number, number] = [26, 40];
/** The nearest and furthest the animal can get: the hearth and the far wall. */
export const FIRE_ROOM: [number, number] = [0.4, 5];

export const skinTemperature = (x: number, p: FireParams = FIRE) => p.room + p.fire / (x * x);

/**
 * A coal that has fallen out of the fire. Lying `reach` metres from the animal it warms the skin by up to `heat`
 * degrees, less from further off; the warmth is felt within about `warmUp` seconds and dies away over `cools`.
 */
export const COAL = { reach: 0.5, heat: 14, warmUp: 1, cools: 8 };
/** Degrees the coal adds to the skin of an animal at distance x from the fire, the coal lying at distance c with warmth h. */
export const coalWarmth = (x: number, h: number, c: number) => (h * COAL.reach * COAL.reach) / Math.max(COAL.reach, Math.abs(x - c)) ** 2;

function hearthStep(s: ArrayLike<number>, out: Float64Array | number[], sign: number, p: FireParams, fire: number) {
  const v = sign * p.quickness * (p.room + fire / (s[0] * s[0]) + coalWarmth(s[0], s[1], s[3]) - p.comfort);
  // The hearth and the far wall stop it
  out[0] = (s[0] <= FIRE_ROOM[0] && v < 0) || (s[0] >= FIRE_ROOM[1] && v > 0) ? 0 : Math.max(-1.5, Math.min(1.5, v));
  out[1] = (s[2] - s[1]) / COAL.warmUp;
  out[2] = -s[2] / COAL.cools;
  out[3] = 0;
}
const animalSign = (a: FireAnimal) => (a === 'cat' ? 1 : a === 'kitten-reversed' ? -1 : 0);

/**
 * State: [x, h, g, c]. x is the animal's distance from the fire; c where a fallen coal lies; g the coal's heat, which
 * dies away; h the warmth of it that has reached the skin. With no coal, h = g = 0.
 */
export function fireFlow(p: FireParams = FIRE): Flow {
  const sign = animalSign(p.animal);
  return (s, out) => hearthStep(s, out, sign, p, p.fire);
}

/**
 * The same hearth with the fire itself a variable. State: [x, h, g, c, F], F being the fire's present size, which
 * burns up or dies down toward p.fire over about `lag` seconds.
 */
export function hearthFlow(p: FireParams = FIRE, lag = 6): Flow {
  const sign = animalSign(p.animal);
  return (s, out) => { hearthStep(s, out, sign, p, s[4]); out[4] = (p.fire - s[4]) / lag; };
}

/** The state just after a coal falls out and lands on the fire side of the animal. */
export const coalFalls = (s: ArrayLike<number>): number[] => [s[0], s[1], s[2] + COAL.heat, Math.max(0.1, s[0] - COAL.reach)];

/** Where the cat comes to rest: the distance at which its skin is at the temperature it seeks. */
export const catRestingDistance = (p: FireParams = FIRE) => Math.sqrt(p.fire / (p.comfort - p.room));

// ---------------------------------------------------------------- the roundabout return (S. 5/12, Figure 5/12/1)

/**
 * A stable system of two variables whose lines of behaviour do not go straight home. y is free to move quickly only
 * while x is far out (as a gear can be changed only with the clutch pressed), and x goes out whenever y is away from
 * its resting value. So after a displacement of y, x first travels away from its own resting value X, past it if it
 * started on the other side, waits there while y returns, and only then comes back. The machine is ours: Ashby
 * draws the line (A to B to C to R) and says only that something in the construction must require it.
 */
export const ROUNDABOUT = { X: 2, Y: 1, far: 5 };
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const roundaboutFlow: Flow = (s, out) => {
  const { X, Y, far } = ROUNDABOUT, dy = s[1] - Y;
  const away = clamp01((Math.abs(dy) - 0.02) / 0.03);       // is y off its resting value?
  const free = clamp01((s[0] - (far - 0.4)) / 0.3);         // is x far enough out to let y move?
  out[0] = 2 * (X + (far - X) * away - s[0]);
  out[1] = -2.5 * free * dy - Math.max(-0.06, Math.min(0.06, dy));
};
