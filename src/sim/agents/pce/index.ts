// The perceptual crossing experiment as a lab agent: two agents on a ring (body.ts, a port of Sangati & Fukushima's
// PCE Simulation Toolkit), either identical clones or two different agents, evolved to stay close.

import type { AgentModule } from '../../agent';
import { Recorder, type ChannelSpec, type Recording } from '../../core/recording';
import { decodePce, genomeSize, PceWorld, RING, ringDist, runPce, STEPS, type PceAgentParams } from './body';
import presets from './presets.json';

export type PceMode = 'clones' | 'pair';

export interface PceState {
  mode: PceMode;
  agents: [PceAgentParams, PceAgentParams];
  /** Which of the toolkit's 30 trial setups (starting positions of agents and objects) to run. */
  trial: number;
  noShadow: boolean;
}

export interface PceEvoConfig {
  mode: PceMode;
  neurons: number;
  aggregate: 'min' | 'mean';
  /** Number of the 30 trial setups used in evaluation (the first k). */
  trials: number;
  noShadow: boolean;
}

interface PresetFile { trials: { positions: number[][]; objects: number[][] }; agents: Record<string, { neurons: number; genotypes: number[][]; performance: number }> }
const P = presets as unknown as PresetFile;
export const PCE_TRIALS = P.trials;
export const trialSetup = (t: number) => ({ pos: P.trials.positions[t] as [number, number], obj: P.trials.objects[t] as [number, number] });

const NAMES: Record<string, { name: string; mode: PceMode; note: string }> = {
  cs1_3n: { name: 'Clones, 3 neurons (CS1, seed 24)', mode: 'clones', note: 'Perpetual crossers whose neural states synchronize after they meet.' },
  cs1_4n: { name: 'Clones, 4 neurons (CS1, seed 23)', mode: 'clones', note: 'After meeting, these clones can end up travelling together, their states diverging.' },
  cs2_1n: { name: 'Two agents, 1 neuron each (CS2, seed 3)', mode: 'pair', note: 'A complementary pair: one slow, one fast, catching and waiting.' },
};

function fromPreset(key: string): PceState {
  const a = P.agents[key], m = NAMES[key].mode;
  return { mode: m, agents: [decodePce(a.genotypes[0], a.neurons), decodePce(a.genotypes[m === 'clones' ? 0 : 1], a.neurons)], trial: 22, noShadow: false };
}

export function pceChannels(s: PceState): ChannelSpec[] {
  const out: ChannelSpec[] = [
    { key: 'dist', label: 'distance between agents', group: 'Body' },
    { key: 'x1', label: 'agent 1 position', group: 'Body', range: [0, RING] },
    { key: 'x2', label: 'agent 2 position', group: 'Body', range: [0, RING] },
    { key: 'v1', label: 'agent 1 velocity', group: 'Body' },
    { key: 'v2', label: 'agent 2 velocity', group: 'Body' },
    { key: 'sig1', label: 'agent 1 touch', group: 'Touch', range: [0, 1] },
    { key: 'sig2', label: 'agent 2 touch', group: 'Touch', range: [0, 1] },
    { key: 'src1', label: 'agent 1 touching (1 agent, 2 shadow, 3 object)', group: 'Touch', range: [0, 3] },
    { key: 'src2', label: 'agent 2 touching (1 agent, 2 shadow, 3 object)', group: 'Touch', range: [0, 3] },
  ];
  for (let a = 1; a <= 2; a++) {
    const n = s.agents[a - 1].n;
    for (let i = 1; i <= n; i++) out.push({ key: `a${a}o${i}`, label: `agent ${a} n${i} output`, group: `Agent ${a} neurons`, range: [0, 1] });
    for (let i = 1; i <= n; i++) out.push({ key: `a${a}y${i}`, label: `agent ${a} n${i} state`, group: `Agent ${a} neurons` });
    for (let i = 1; i <= n; i++) out.push({ key: `a${a}I${i}`, label: `agent ${a} n${i} sensory input`, group: `Agent ${a} neurons` });
    out.push({ key: `a${a}mL`, label: `agent ${a} left motor`, group: `Agent ${a} motors` }, { key: `a${a}mR`, label: `agent ${a} right motor`, group: `Agent ${a} motors` });
  }
  return out;
}

const SRC = { agent: 1, shadow: 2, object: 3 } as const;

export function simulatePce(s: PceState): Recording {
  const keys = pceChannels(s).map((c) => c.key).concat(['sh1', 'sh2', 'ob1', 'ob2']);
  const rec = new Recorder(keys);
  const { pos, obj } = trialSetup(s.trial);
  const w = new PceWorld(s.agents, pos, obj, { noShadow: s.noShadow });
  let dist = 0;
  for (let k = 0; k < STEPS; k++) {
    const prev = w.step();
    // Recorded as the toolkit does: positions before the step, with the touches and neural state that produced it
    const v: Record<string, number> = {
      x1: prev[0], x2: prev[1], dist: ringDist(prev[0], prev[1]),
      v1: ((w.pos[0] - prev[0] + RING * 1.5) % RING) - RING / 2, v2: ((w.pos[1] - prev[1] + RING * 1.5) % RING) - RING / 2,
      sig1: w.signal[0], sig2: w.signal[1], src1: w.touch[0] ? SRC[w.touch[0]] : 0, src2: w.touch[1] ? SRC[w.touch[1]] : 0,
      sh1: (prev[0] - 75 + RING) % RING, sh2: (prev[1] - 75 + RING) % RING, ob1: obj[0], ob2: obj[1],
    };
    for (let a = 0; a < 2; a++) {
      const ag = w.agents[a];
      for (let i = 0; i < ag.p.n; i++) { v[`a${a + 1}o${i + 1}`] = ag.outputs[i]; v[`a${a + 1}y${i + 1}`] = ag.states[i]; v[`a${a + 1}I${i + 1}`] = ag.input[i]; }
      v[`a${a + 1}mL`] = ag.motors[0]; v[`a${a + 1}mR`] = ag.motors[1];
    }
    dist += v.dist;
    rec.push(k, v);
  }
  return rec.finish({ score: 1 - dist / STEPS / (RING / 2) });
}

/** Score on every trial setup. */
export function pceTrialScores(s: PceState, trials = 30): number[] {
  return Array.from({ length: trials }, (_, t) => { const { pos, obj } = trialSetup(t); return runPce(s.agents, pos, obj, { noShadow: s.noShadow }).score; });
}

function decodeState(g: ArrayLike<number>, e: PceEvoConfig): PceState {
  const n = e.neurons, size = genomeSize(n);
  const a = decodePce(Array.from(g).slice(0, size), n);
  const b = e.mode === 'clones' ? a : decodePce(Array.from(g).slice(size, 2 * size), n);
  return { mode: e.mode, agents: [a, b], trial: 0, noShadow: e.noShadow };
}

export function pceFitness(s: PceState, e: Pick<PceEvoConfig, 'aggregate' | 'trials'>): number {
  const sc = pceTrialScores(s, e.trials);
  return e.aggregate === 'min' ? Math.min(...sc) : sc.reduce((x, y) => x + y, 0) / sc.length;
}

function labels(n: number, prefix: string): string[] {
  const L = [`${prefix}sensor gain`, `${prefix}sensor bias`];
  for (let i = 1; i <= n; i++) L.push(`${prefix}sensor→n${i}`);
  L.push(`${prefix}τ`, `${prefix}θ`);
  for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) L.push(`${prefix}w n${i}→n${j}`);
  L.push(`${prefix}motor gain`, `${prefix}motor bias`);
  for (let i = 1; i <= n; i++) L.push(`${prefix}n${i}→left`, `${prefix}n${i}→right`);
  return L;
}

export const pceAgent: AgentModule<PceState, PceEvoConfig> = {
  id: 'pce',
  name: 'Perceptual crossing',
  citation: 'Auvray, Lenay & Stewart (2009); model and evolved agents from Sangati & Fukushima (2023), PCE Simulation Toolkit.',
  defaultParams: () => fromPreset('cs1_3n'),
  presets: Object.keys(NAMES).map((k) => ({ name: `${NAMES[k].name} (${P.agents[k].performance.toFixed(3)})`, description: NAMES[k].note, params: () => fromPreset(k) })),
  simulate: simulatePce,
  channels: pceChannels,
  circuitView: (s) => {
    const p = s.agents[0], n = p.n;
    return {
      circuit: { size: n, taus: new Array(n).fill(p.tau), biases: new Array(n).fill(p.bias), gains: new Array(n).fill(1), weights: p.weights },
      outputKey: (i) => `a1o${i + 1}`, stateKey: (i) => `a1y${i + 1}`, inputKey: (i) => `a1I${i + 1}`,
      name: (i) => `n${i + 1}`, colorSlot: (i) => i + 3,
    };
  },
  defaultEvoConfig: (s) => ({ mode: s.mode, neurons: s.agents[0].n, aggregate: 'min', trials: 30, noShadow: s.noShadow }),
  genomeSize: (e) => (e.mode === 'clones' ? 1 : 2) * genomeSize(e.neurons),
  decode: (g, e) => decodeState(g, e),
  evaluate: (g, e) => pceFitness(decodeState(g, e), e),
  genomeLabels: (e) => (e.mode === 'clones' ? labels(e.neurons, '') : [...labels(e.neurons, 'A1 '), ...labels(e.neurons, 'A2 ')]),
};
