// Lab module for Beer & Williams (2015): the relational categorization agent analysed with information theory and
// dynamical systems theory (model.ts), with the evolved agents the lab analyses (presets.json).

import type { AgentModule } from '../../agent';
import { Recorder, type ChannelSpec, type Recording } from '../../core/recording';
import {
  decode, DT, fitness, GENOME_SIZE, INTER, InfoAgent, makeObject, MOTOR, NEURONS, RAYS, STAGE_STEPS, trialScore,
  type InfoNet,
} from './model';
import presetFile from './presets.json';

export interface InfoDynState {
  net: InfoNet;
  trial: { cue: number; probe: number };
}

/** Nothing to configure: the paper's task and ranges. */
export type InfoDynEvo = Record<string, never>;

export const NEURON_NAMES = ['N1', 'N2', 'N3', 'ML', 'MR'];

export interface InfoPreset {
  id: string;
  name: string;
  note: string;
  /** passive: hardly moves during the cue stage; active: moves in both stages. */
  strategy: 'passive' | 'active';
  seed: number;
  fitness: number;
  /** Mean score and share categorized correctly on 1,000 random pairs (sizes at least 5 apart). */
  random: { mean: number; correct: number };
  /** Largest distance moved during any evaluation cue stage. */
  cueMove: number;
  /** How the evolved network's interneurons were renumbered (new k is old perm[k]), so roles match the paper's. */
  perm: number[];
  mirrored: boolean;
  command: string;
  genome: number[];
}

export const infoPresets = presetFile as InfoPreset[];

const DEFAULT_TRIAL = { cue: 40, probe: 30 };

export function presetNet(id: string): InfoNet {
  const p = infoPresets.find((x) => x.id === id);
  if (!p) throw new Error(`no preset ${id}`);
  return decode(p.genome);
}

/** The full 5-neuron circuit (row-major by source) and the external input to each neuron from the sensors. */
export function fullCircuit(net: InfoNet) {
  const w = new Array(NEURONS * NEURONS).fill(0);
  for (let j = 0; j < INTER; j++) {
    for (let i = 0; i < INTER; i++) w[j * NEURONS + i] = net.interW[j * INTER + i];
    for (let m = 0; m < MOTOR; m++) w[j * NEURONS + INTER + m] = net.motorW[j * MOTOR + m];
  }
  return { size: NEURONS, taus: net.taus.slice(), biases: net.biases.slice(), gains: new Array(NEURONS).fill(1), weights: w };
}

export function sensorInput(net: InfoNet, s: ArrayLike<number>, i: number): number {
  if (i >= INTER) return 0;
  let v = 0;
  for (let j = 0; j < RAYS; j++) v += net.sensorW[j * INTER + i] * s[j];
  return v;
}

export function simulateInfoDyn(st: InfoDynState): Recording {
  const keys = ['x', 'objY', 'objSize', 'stage', 'gap'];
  for (let j = 1; j <= RAYS; j++) keys.push(`s${j}`);
  for (let i = 1; i <= NEURONS; i++) keys.push(`o${i}`, `y${i}`, `I${i}`);
  const rec = new Recorder(keys);
  const agent = new InfoAgent(st.net);
  const push = (t: number, stage: number, objY: number, z: number) => {
    const v: Record<string, number> = { x: agent.x, objY, objSize: z, stage, gap: objY - 15 };
    for (let j = 0; j < RAYS; j++) v[`s${j + 1}`] = agent.s[j];
    for (let i = 0; i < NEURONS; i++) { v[`o${i + 1}`] = agent.o[i]; v[`y${i + 1}`] = agent.n[i]; v[`I${i + 1}`] = sensorInput(st.net, agent.s, i); }
    rec.push(t, v);
  };
  let t = 0;
  for (const [stage, z] of [[0, st.trial.cue], [1, st.trial.probe]] as const) {
    const obj = makeObject(z);
    agent.sense(obj);
    if (stage === 0) push(0, 0, obj.cy - z, z);
    for (let k = 0; k < STAGE_STEPS; k++) {
      agent.step(obj);
      obj.step(DT);
      t += DT;
      push(t, stage, obj.cy - z, z);
    }
  }
  return rec.finish({ finalDx: agent.x, score: trialScore(st.trial.cue, st.trial.probe, agent.x) });
}

export const infodynAgent: AgentModule<InfoDynState, InfoDynEvo> = {
  id: 'infodyn',
  name: 'Information and dynamics in relational categorization',
  citation: 'Beer & Williams (2015) Information processing and dynamics in minimally cognitive agents. Cognitive Science 39: 1-38.',

  defaultParams: () => ({ net: infoPresets.length ? decode(infoPresets[0].genome) : decode(new Float64Array(GENOME_SIZE)), trial: { ...DEFAULT_TRIAL } }),
  presets: infoPresets.map((p) => ({
    name: `${p.name} (${p.fitness.toFixed(3)})`,
    description: p.note,
    params: (): InfoDynState => ({ net: decode(p.genome), trial: { ...DEFAULT_TRIAL } }),
  })),

  simulate: simulateInfoDyn,

  channels: () => {
    const out: ChannelSpec[] = [
      { key: 'x', label: 'agent position x', group: 'Body' },
      { key: 'gap', label: 'height of the object', group: 'Body' },
    ];
    for (let j = 1; j <= RAYS; j++) out.push({ key: `s${j}`, label: `S${j}`, group: 'Sensors', range: [0, 1] });
    for (let i = 0; i < NEURONS; i++) out.push({ key: `o${i + 1}`, label: `${NEURON_NAMES[i]} output`, group: 'Neuron outputs', range: [0, 1] });
    for (let i = 0; i < NEURONS; i++) out.push({ key: `y${i + 1}`, label: `${NEURON_NAMES[i]} state`, group: 'Neuron states' });
    for (let i = 0; i < INTER; i++) out.push({ key: `I${i + 1}`, label: `${NEURON_NAMES[i]} sensory input`, group: 'Neuron inputs' });
    return out;
  },

  circuitView: (s) => ({
    circuit: fullCircuit(s.net),
    outputKey: (i) => `o${i + 1}`,
    stateKey: (i) => `y${i + 1}`,
    inputKey: (i) => `I${i + 1}`,
    name: (i) => NEURON_NAMES[i],
    colorSlot: (i) => i + 1,
  }),

  defaultEvoConfig: () => ({}),
  genomeSize: () => GENOME_SIZE,
  decode: (g) => ({ net: decode(g), trial: { ...DEFAULT_TRIAL } }),
  evaluate: (g) => fitness(decode(g)),
  genomeLabels: () => {
    const L: string[] = [];
    for (const n of NEURON_NAMES) L.push(`τ${n}`);
    for (const n of NEURON_NAMES) L.push(`θ${n}`);
    for (let j = 1; j <= RAYS; j++) for (let i = 0; i < INTER; i++) L.push(`S${j}→${NEURON_NAMES[i]}`);
    for (let j = 0; j < INTER; j++) for (let i = 0; i < INTER; i++) L.push(`${NEURON_NAMES[j]}→${NEURON_NAMES[i]}`);
    for (let j = 0; j < INTER; j++) for (let m = 0; m < MOTOR; m++) L.push(`${NEURON_NAMES[j]}→${NEURON_NAMES[INTER + m]}`);
    return L;
  },
};
