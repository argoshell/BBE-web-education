// "Meeting at different speeds": this site's analysis of a perceptual crossing pair it evolved on the model of Severino,
// Winkler & Barwich (2025) (src/sim/agents/timescale/body.ts). The pair stays together by a shared rhythm at the edge of
// each other's sensor; the rhythm needs the other to answer the agent's moves about as much and about as fast as the agent
// itself does. Claims checked in tests/timescaleExplore.test.ts; the sweeps are in timescaleData.json
// (scripts/timescale-data.ts).

import { detExp } from '../core/detmath';
import type { CTRNNParams } from '../core/ctrnn';
import { decodeTs, tsDist, tsSensor, TsWorld, TS_SPEED, TS_RING, type TsCircuit, type TsRates } from '../agents/timescale/body';
import { TS_PRESETS } from '../agents/timescale/presets';
import { findEquilibria } from './equilibria';

export const tsPair: TsCircuit = decodeTs(TS_PRESETS[0].genes);
export const tsPairB: TsCircuit = decodeTs(TS_PRESETS[1].genes);

const sigma = (x: number) => 1 / (1 + detExp(-x));
const asCtrnn = (c: TsCircuit): CTRNNParams => ({ size: 3, taus: [...c.taus], biases: [...c.biases], gains: [1, 1, 1], weights: [...c.w] });

export interface TsRestPoint { s: number; v: number; n3: number; stable: boolean }

/** Where the circuit would rest with its sensor held at each of n values from 0 to 1: its velocity there and the third neuron's output. */
export function tsEquilibria(c: TsCircuit, n = 81): TsRestPoint[] {
  const p = asCtrnn(c), out: TsRestPoint[] = [];
  for (let k = 0; k < n; k++) {
    const s = k / (n - 1);
    for (const e of findEquilibria(p, [...c.sensorW].map((g) => g * s), [], 40, 3))
      out.push({ s, v: TS_SPEED * (e.outputs[1] - e.outputs[0]), n3: e.outputs[2], stable: e.stable });
  }
  return out;
}

/** The second neuron is the slow one (time constant 9.8 against 1.4 and 1.9); in the rhythm its output stays about here. */
export const SLOW_HELD = 0.09;

/**
 * Where the two fast neurons rest with the slow one held at `held` and the sensor at each of n readings, found by letting them
 * settle from a low and from a high start: one state for most readings, two in a narrow band near 0.74.
 */
export function tsFastRest(c: TsCircuit, held = SLOW_HELD, n = 81): TsRestPoint[] {
  const relax = (s: number, y0: number, y2: number): [number, number] => {
    for (let k = 0; k < 20000; k++) {
      const o0 = sigma(y0 + c.biases[0]), o2 = sigma(y2 + c.biases[2]);
      y0 += (0.05 / c.taus[0]) * (-y0 + c.w[0] * o0 + c.w[3] * held + c.w[6] * o2 + c.sensorW[0] * s);
      y2 += (0.05 / c.taus[2]) * (-y2 + c.w[2] * o0 + c.w[5] * held + c.w[8] * o2 + c.sensorW[2] * s);
    }
    return [sigma(y0 + c.biases[0]), sigma(y2 + c.biases[2])];
  };
  const out: TsRestPoint[] = [];
  for (let k = 0; k < n; k++) {
    const s = k / (n - 1), a = relax(s, -5, -5), b = relax(s, 5, 15);
    out.push({ s, v: TS_SPEED * (held - a[0]), n3: a[1], stable: true });
    if (Math.abs(a[1] - b[1]) > 1e-3) out.push({ s, v: TS_SPEED * (held - b[0]), n3: b[1], stable: true });
  }
  return out;
}

export interface PairTrace {
  t: number[];
  /** How far the second agent is ahead of the first round the ring, between -300 and 300. */
  gap: number[];
  /** For each agent: sensor, velocity in its own forward direction, and third neuron. */
  s: [number[], number[]];
  v: [number[], number[]];
  n3: [number[], number[]];
  /** The first agent's slow (second) neuron. */
  n2: number[];
  /** When the first agent's sensor first read over a half (NaN: never). */
  met: number;
  /** Within 2 of each other for the whole of the last 100 time units. */
  together: boolean;
}

const signedGap = (a: number, b: number) => { let d = b - a; if (d > TS_RING / 2) d -= TS_RING; if (d < -TS_RING / 2) d += TS_RING; return d; };

/** Two agents with nothing else on the ring, starting `gap` apart; the second lives at `rates`. */
export function pairTrace(c: TsCircuit, rates: TsRates, gap = 100, T = 600, every = 0.25): PairTrace {
  const w = new TsWorld(c, [300 - gap / 2, 300 + gap / 2], { noShadow: true, noObject: true, partner: rates });
  const r: PairTrace = { t: [], gap: [], s: [[], []], v: [[], []], n3: [[], []], n2: [], met: NaN, together: true };
  const dt = 0.01, n = Math.round(every / dt), steps = Math.round(T / dt);
  for (let k = 0; k < steps; k++) {
    w.step(dt);
    if (Number.isNaN(r.met) && w.s[0] > 0.5) r.met = w.t;
    if (w.t > T - 100 && tsDist(w.pos[0], w.pos[1]) > 2) r.together = false;
    if (k % n) continue;
    r.t.push(w.t); r.gap.push(signedGap(w.pos[0], w.pos[1])); r.n2.push(w.o[1]);
    for (const a of [0, 1] as const) { r.s[a].push(w.s[a]); r.v[a].push(TS_SPEED * (w.o[3 * a + 1] - w.o[3 * a])); r.n3[a].push(w.o[3 * a + 2]); }
  }
  return r;
}

/** Of 12 starting gaps from 40 to 260, how many pairs are together in the last 100 of 1600 time units. */
export const LOCK_GAPS = [40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260];
export function lockedCount(c: TsCircuit, rates: TsRates, gaps: readonly number[] = LOCK_GAPS): number {
  let n = 0;
  for (const g of gaps) {
    const w = new TsWorld(c, [300 - g / 2, 300 + g / 2], { noShadow: true, noObject: true, partner: rates });
    let ok = true;
    for (let k = 0; k < 160000 && ok; k++) { w.step(0.01); if (k > 150000 && tsDist(w.pos[0], w.pos[1]) > 2) ok = false; }
    if (ok) n++;
  }
  return n;
}

export interface SoloRun {
  t: number[];
  /** The agent's place and the thing's, along a line. */
  x: number[];
  thing: number[];
  s: number[];
  v: number[];
  n3: number[];
  /** The slow (second) neuron. */
  n2: number[];
  /** Time from first coming within 2 of the thing to last being within 2 of it. */
  held: number;
  /** Still within 2 of it at the end. */
  stays: boolean;
  /** Times the sensor rose over a half. */
  contacts: number;
  met: number;
}

/**
 * One agent and one thing on a line. The thing appears 30 ahead once the circuit has settled. For every step the agent takes
 * forward, the thing takes `answer` steps toward it (and back when the agent backs off): 0 is a fixed object, 1 a partner
 * that mirrors the agent exactly. It also drifts toward the agent at `drift`, as the shadow of a partner that feels nothing does.
 */
export function soloRun(c: TsCircuit, answer: number, drift = 0, T = 400, every = 0.25): SoloRun {
  const y = [0, 0, 0], o = [...c.biases].map((b) => sigma(b)), inp = [0, 0, 0], SETTLE = 80, dt = 0.01, n = Math.round(every / dt);
  const r: SoloRun = { t: [], x: [], thing: [], s: [], v: [], n3: [], n2: [], held: 0, stays: false, contacts: 0, met: NaN };
  let x = 0, X = NaN, first = NaN, last = NaN, was = false;
  const steps = Math.round((T + SETTLE) / dt);
  for (let k = 0; k < steps; k++) {
    const t = k * dt - SETTLE;
    if (t >= 0 && Number.isNaN(X)) { x = 0; X = 30; }
    const d = Number.isNaN(X) ? Infinity : Math.abs(X - x), s = d > 40 ? 0 : tsSensor(d);
    for (let i = 0; i < 3; i++) inp[i] = s * c.sensorW[i] + o[0] * c.w[i] + o[1] * c.w[3 + i] + o[2] * c.w[6 + i];
    for (let i = 0; i < 3; i++) y[i] += (dt / c.taus[i]) * (inp[i] - y[i]);
    for (let i = 0; i < 3; i++) o[i] = sigma(y[i] + c.biases[i]);
    const v = TS_SPEED * (o[1] - o[0]);
    x += dt * v;
    if (!Number.isNaN(X)) X -= dt * (answer * v + drift);
    if (t < 0) continue;
    if (s > 0.5 && !was) { r.contacts++; if (Number.isNaN(r.met)) r.met = t; }
    was = s > 0.5;
    if (d < 2) { if (Number.isNaN(first)) first = t; last = t; }
    if (k % n === 0) { r.t.push(t); r.x.push(x); r.thing.push(X); r.s.push(s); r.v.push(v); r.n3.push(o[2]); r.n2.push(o[1]); }
  }
  r.held = Number.isNaN(first) ? 0 : last - first;
  r.stays = last > T - 1;
  return r;
}

export interface WorldTrace {
  t: number[];
  /** Each agent's place on the ring; shadows are 48 further round, the fixed objects at TS_OBJECTS. */
  x: [number[], number[]];
  together: boolean;
  /** What each agent was touching longest in the last 100 time units: 0 nothing, 1 the partner, 2 its shadow, 3 its fixed object. */
  ends: [number, number];
}

/** The whole world of the task (both shadows and both fixed objects) with the second agent at `rate` times the first's pace. */
export function worldTrace(c: TsCircuit, rate: number, start: readonly [number, number] = WORLD_START, T = 700, every = 0.5): WorldTrace {
  const w = new TsWorld(c, start, { partner: { brain: rate, body: rate } }), dt = 0.01, n = Math.round(every / dt), steps = Math.round(T / dt);
  const r: WorldTrace = { t: [], x: [[], []], together: true, ends: [0, 0] }, touch = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let k = 0; k < steps; k++) {
    w.step(dt);
    if (w.t > T - 100) {
      if (tsDist(w.pos[0], w.pos[1]) > 2) r.together = false;
      for (const a of [0, 1]) touch[a][w.s[a] > 0.5 ? w.nearest[a] : 0] += dt;
    }
    if (k % n === 0) { r.t.push(w.t); r.x[0].push(w.pos[0]); r.x[1].push(w.pos[1]); }
  }
  for (const a of [0, 1] as const) { let best = 0; for (let j = 1; j < 4; j++) if (touch[a][j] > touch[a][best]) best = j; r.ends[a] = best; }
  return r;
}

/** Where the two start in the opening figure. */
export const WORLD_START: readonly [number, number] = [350, 50];
