// Ensembles of trials for Beer & Williams' (2015) analyses: the cue stage over a range of cue sizes, and the probe
// stage over pairs of sizes. Both stages last the same time for every size, so trials line up in real time.
// Recorded every `every` Euler steps (and at the start of the stage): sensor outputs, neuron states and outputs, and
// the agent's position. Also recorded at full resolution: the state at which each ray first meets the object (the
// discontinuities of Figure 6).

import {
  DT, InfoAgent, INTER, makeObject, MIN_DIFFERENCE, NEURONS, RAYS, runCue, SIZE_MAX, SIZE_MIN, STAGE_STEPS, STAGE_TIME,
  type InfoNet,
} from './model';

/** Channels: S1..S7 (sensor outputs), O1..O5 (neuron outputs N1, N2, N3, ML, MR), Y1..Y5 (neuron states), X. */
export const CHANNELS = [
  ...Array.from({ length: RAYS }, (_, j) => `S${j + 1}`),
  ...Array.from({ length: NEURONS }, (_, i) => `O${i + 1}`),
  ...Array.from({ length: NEURONS }, (_, i) => `Y${i + 1}`),
  'X',
] as const;
export type Channel = string;
export const chS = (j: number) => j, chO = (i: number) => RAYS + i, chY = (i: number) => RAYS + NEURONS + i, chX = RAYS + 2 * NEURONS;
const NCH = CHANNELS.length;

export interface Ensemble {
  /** Sample times since the start of the trial. */
  t: Float64Array;
  members: number;
  /** data[channel][member * t.length + k] */
  data: Float64Array[];
  /** Stimulus variables: an index per member into `values`. */
  stimuli: Record<string, { index: Int32Array; values: number[] }>;
}

export function sizesBetween(n: number): number[] {
  return Array.from({ length: n }, (_, k) => SIZE_MIN + ((SIZE_MAX - SIZE_MIN) * k) / (n - 1));
}

function sampleTimes(t0: number, every: number): Float64Array {
  const ks: number[] = [0];
  for (let k = every; k <= STAGE_STEPS; k += every) ks.push(k);
  if (ks[ks.length - 1] !== STAGE_STEPS) ks.push(STAGE_STEPS);
  return Float64Array.from(ks, (k) => t0 + k * DT);
}

function record(a: InfoAgent, out: Float64Array[], m: number, T: number, k: number): void {
  const at = m * T + k;
  for (let j = 0; j < RAYS; j++) out[chS(j)][at] = a.s[j];
  for (let i = 0; i < NEURONS; i++) { out[chO(i)][at] = a.o[i]; out[chY(i)][at] = a.n[i]; }
  out[chX][at] = a.x;
}

/** Where each bilateral pair of rays first meets the cue (Figure 6): the step and the interneuron states then. */
export interface Crossing { pair: number; size: number; t: number; state: number[] }

export interface CueEnsemble extends Ensemble { crossings: Crossing[] }

/** The cue stage for each cue size: all members start from rest at the same state. */
export function cueEnsemble(net: InfoNet, sizes = sizesBetween(61), every = 5): CueEnsemble {
  const t = sampleTimes(0, every), T = t.length, M = sizes.length;
  const data = Array.from({ length: NCH }, () => new Float64Array(M * T));
  const agent = new InfoAgent(net), crossings: Crossing[] = [];
  sizes.forEach((z, m) => {
    agent.reset();
    agent.sense(null);
    record(agent, data, m, T, 0);
    const obj = makeObject(z);
    const seen = new Array(4).fill(false);
    let k = 1;
    for (let step = 1; step <= STAGE_STEPS; step++) {
      agent.step(obj);
      obj.step(DT);
      // pairs from the center out: S4, S3/S5, S2/S6, S1/S7 (the ray outputs of this step)
      for (let p = 0; p < 4; p++) {
        if (seen[p] || agent.s[3 - p] <= 0) continue;
        seen[p] = true;
        crossings.push({ pair: p, size: z, t: step * DT, state: Array.from(agent.n.slice(0, INTER)) });
      }
      if (k < T && Math.abs(t[k] - step * DT) < 1e-9) record(agent, data, m, T, k++);
    }
  });
  return { t, members: M, data, crossings, stimuli: { cue: { index: Int32Array.from(sizes, (_, i) => i), values: sizes } } };
}

/**
 * The probe stage for each pair of sizes at least 5 apart, each starting from the end of its cue stage.
 * Stimuli: cue and probe size, and the relation (0: probe smaller, catch; 1: larger, avoid).
 */
export function probeEnsemble(net: InfoNet, sizes = sizesBetween(31), every = 5): Ensemble {
  const pairs: [number, number][] = [];
  for (let i = 0; i < sizes.length; i++) for (let j = 0; j < sizes.length; j++) if (Math.abs(sizes[i] - sizes[j]) >= MIN_DIFFERENCE - 1e-9) pairs.push([i, j]);
  const t = sampleTimes(STAGE_TIME, every), T = t.length, M = pairs.length;
  const data = Array.from({ length: NCH }, () => new Float64Array(M * T));
  const agent = new InfoAgent(net);
  const ends = sizes.map((z) => runCue(net, z, agent));
  pairs.forEach(([i, j], m) => {
    const c = ends[i];
    agent.n.set(c.n); agent.x = c.x;
    for (let q = 0; q < NEURONS; q++) agent.o[q] = 1 / (1 + Math.exp(-(agent.n[q] + net.biases[q])));
    agent.sense(null);
    record(agent, data, m, T, 0);
    const obj = makeObject(sizes[j]);
    let k = 1;
    for (let step = 1; step <= STAGE_STEPS; step++) {
      agent.step(obj);
      obj.step(DT);
      if (k < T && Math.abs(t[k] - STAGE_TIME - step * DT) < 1e-9) record(agent, data, m, T, k++);
    }
  });
  return {
    t, members: M, data,
    stimuli: {
      cue: { index: Int32Array.from(pairs, (p) => p[0]), values: sizes },
      probe: { index: Int32Array.from(pairs, (p) => p[1]), values: sizes },
      relation: { index: Int32Array.from(pairs, ([i, j]) => (sizes[j] < sizes[i] ? 0 : 1)), values: [0, 1] },
    },
  };
}

/** The values of one channel across members at sample k. */
export function slice(e: Ensemble, ch: number, k: number, out = new Float64Array(e.members)): Float64Array {
  const T = e.t.length, d = e.data[ch];
  for (let m = 0; m < e.members; m++) out[m] = d[m * T + k];
  return out;
}

/** Positions within this distance of the drop line are resolved by the histograms; farther ones count at the edge. */
export const X_RANGE = 200;

/**
 * The grid of possible values a channel is measured on: [0, 1] for outputs and sensors, +-X_RANGE for the position
 * (so that a passive agent's drift of a fraction of a unit carries no information), and the ensemble's own range for
 * neuron states, which are not used in the information measures.
 */
export function rangeOf(e: Ensemble, ch: number): [number, number] {
  if (ch < RAYS + NEURONS) return [0, 1];
  if (ch === chX) return [-X_RANGE, X_RANGE];
  let lo = Infinity, hi = -Infinity;
  for (const v of e.data[ch]) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!(hi > lo)) return [lo - 1, lo + 1];
  const pad = (hi - lo) * 0.02;
  return [lo - pad, hi + pad];
}
