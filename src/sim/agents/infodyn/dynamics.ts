// Dynamical analysis of Beer & Williams (2015), Section 4: the interneurons as a 3-dimensional CTRNN driven by the
// sensors. In the quasistatic approximation the sensor inputs are frozen at their values at some moment, giving an
// autonomous system whose equilibria, stability and basins explain where the driven trajectories head (Figure 7).

import { equilibriumPoints, field, type EquilibriumPoint } from '../../analysis/dynamics';
import type { CTRNNParams } from '../../core/ctrnn';
import { DT, InfoAgent, INTER, makeObject, MOTOR, RAYS, runCue, STAGE_STEPS, STAGE_TIME, VEL_GAIN, type InfoNet } from './model';

/** The interneurons alone: N1-N3 with their time constants, biases and weights (gains 1: o = sigma(n + theta)). */
export function interCircuit(net: InfoNet): CTRNNParams {
  return { size: INTER, taus: net.taus.slice(0, INTER), biases: net.biases.slice(0, INTER), gains: new Array(INTER).fill(1), weights: net.interW.slice() };
}

/** Sensor input to each interneuron for sensor outputs s. */
export function interInputs(net: InfoNet, s: ArrayLike<number>): number[] {
  return Array.from({ length: INTER }, (_, i) => {
    let v = 0;
    for (let j = 0; j < RAYS; j++) v += net.sensorW[j * INTER + i] * s[j];
    return v;
  });
}

/** Equilibria of the interneurons with the sensors frozen at s. */
export function frozenEquilibria(net: InfoNet, s: ArrayLike<number>, starts: Float64Array[] = []): EquilibriumPoint[] {
  return equilibriumPoints(interCircuit(net), interInputs(net, s), starts, 48);
}

/** Where the frozen system takes a state: Euler steps of h until it stops moving (or T time units pass). */
export function settle(c: CTRNNParams, I: ArrayLike<number>, y0: ArrayLike<number>, T = 400, h = 0.1): Float64Array {
  const y = Float64Array.from(y0), f = new Float64Array(c.size);
  for (let k = 0; k * h < T; k++) {
    field(c, I, y, f);
    let speed = 0;
    for (let i = 0; i < c.size; i++) { y[i] += h * f[i]; speed = Math.max(speed, Math.abs(f[i])); }
    if (speed < 1e-6) break;
  }
  return y;
}

/** Index of the stable equilibrium nearest a state (-1 when there is none). */
export function nearestStable(stable: EquilibriumPoint[], y: ArrayLike<number>): number {
  let best = -1, bd = Infinity;
  stable.forEach((e, k) => {
    let d = 0;
    for (let i = 0; i < y.length; i++) d += (e.y[i] - y[i]) ** 2;
    if (d < bd) { bd = d; best = k; }
  });
  return best;
}

export interface BasinMap {
  /** Plane through `at` spanned by interneurons a and b (0-based), over these state ranges. */
  a: number;
  b: number;
  ra: [number, number];
  rb: [number, number];
  n: number;
  /** For each cell (row b, column a), the stable equilibrium its state settles to: 0 or 1 by N1 output, -1 if none. */
  cells: Int8Array;
  stable: { y: number[]; o1: number }[];
  saddles: { y: number[] }[];
}

/** Basins of the frozen system on a plane through a state (Figure 7C). Stable points are numbered by N1's output. */
export function basinMap(net: InfoNet, s: ArrayLike<number>, at: ArrayLike<number>, a: number, b: number, ra: [number, number], rb: [number, number], n = 40): BasinMap {
  const c = interCircuit(net), I = interInputs(net, s);
  const eq = frozenEquilibria(net, s, [Float64Array.from(at)]);
  const stable = eq.filter((e) => e.stability === 'stable').sort((p, q) => p.outputs[0] - q.outputs[0]);
  const cells = new Int8Array(n * n).fill(-1), y0 = Float64Array.from(at);
  for (let r = 0; r < n; r++)
    for (let q = 0; q < n; q++) {
      y0[a] = ra[0] + ((q + 0.5) / n) * (ra[1] - ra[0]);
      y0[b] = rb[0] + ((r + 0.5) / n) * (rb[1] - rb[0]);
      cells[r * n + q] = nearestStable(stable, settle(c, I, y0));
    }
  return {
    a, b, ra, rb, n, cells,
    stable: stable.map((e) => ({ y: Array.from(e.y), o1: e.outputs[0] })),
    saddles: eq.filter((e) => e.stability === 'saddle').map((e) => ({ y: Array.from(e.y) })),
  };
}

/** The velocity once the motor neurons settle, for interneuron outputs o. */
export function restingVelocity(net: InfoNet, o: ArrayLike<number>): number {
  const m = [0, 1].map((k) => {
    let input = 0;
    for (let j = 0; j < INTER; j++) input += net.motorW[j * MOTOR + k] * o[j];
    return 1 / (1 + Math.exp(-(input + net.biases[INTER + k])));
  });
  return VEL_GAIN * (m[0] - m[1]);
}

export interface ProbeRace {
  /** Sample times (from the start of the trial). */
  t: number[];
  probes: number[];
  /** Per probe, per sample: interneuron states. */
  states: number[][][];
  /**
   * Per probe, per sample: the agent's velocity at the stable point the current state settles to under the frozen
   * inputs (with the motor neurons at rest there too): where the agent is heading if nothing changed.
   */
  heading: number[][];
  /** Per probe, per sample: the number of stable equilibria of the frozen system. */
  nStable: number[][];
  finalDx: number[];
  /** Per probe, per sample: the agent's position. */
  xs: number[][];
}

/**
 * The probe stage from one cue size (Figure 7): for each probe size, the interneuron trajectory and, at each sample,
 * where the frozen system would take the current state. Bistability opens two destinations; on which side of the
 * basin boundary a trajectory is when the inputs change decides the response (the "race").
 */
export function probeRace(net: InfoNet, cue: number, probes: number[], every = 5): ProbeRace {
  const c = interCircuit(net), agent = new InfoAgent(net), start = runCue(net, cue, agent);
  const t: number[] = [];
  for (let k = 0; k <= STAGE_STEPS; k += every) t.push(STAGE_TIME + k * DT);
  const out: ProbeRace = { t, probes, states: [], heading: [], nStable: [], finalDx: [], xs: [] };
  for (const z of probes) {
    agent.n.set(start.n); agent.x = start.x;
    for (let i = 0; i < agent.o.length; i++) agent.o[i] = 1 / (1 + Math.exp(-(agent.n[i] + net.biases[i])));
    const obj = makeObject(z), states: number[][] = [], heading: number[] = [], nStable: number[] = [], xs: number[] = [];
    const sample = () => {
      agent.sense(obj);
      const I = interInputs(net, agent.s), y = agent.n.slice(0, INTER);
      const eq = equilibriumPoints(c, I, [Float64Array.from(y)], 24).filter((e) => e.stability === 'stable');
      const end = settle(c, I, y);
      const k = nearestStable(eq, end);
      states.push(Array.from(y));
      xs.push(agent.x);
      heading.push(k >= 0 ? restingVelocity(net, eq[k].outputs) : NaN);
      nStable.push(eq.length);
    };
    sample();
    for (let k = 1; k <= STAGE_STEPS; k++) {
      agent.step(obj);
      obj.step(DT);
      if (k % every === 0) sample();
    }
    out.states.push(states); out.heading.push(heading); out.nStable.push(nStable); out.finalDx.push(agent.x); out.xs.push(xs);
  }
  return out;
}
