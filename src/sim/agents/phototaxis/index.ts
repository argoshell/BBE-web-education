// Homeostatic adaptation: the phototaxis robot of Di Paolo (2000), "Homeostatic adaptation to inversion of the
// visual field and other sensorimotor disruptions" (From Animals to Animats 6, pp. 440-449), as a lab agent.
// No code was published; the model follows the paper (network.ts, body.ts, model.ts), the paper's genetic algorithm
// is in ga.ts (command line: scripts/evolve-phototaxis.ts) and its experiments in experiments.ts. The choices made
// where the paper is silent are listed in `assumptions` and in docs/PLAN.md.

import type { AgentModule } from '../../agent';
import type { CTRNNParams } from '../../core/ctrnn';
import type { RandomState } from '../../core/random';
import { Recorder, type ChannelSpec, type Recording } from '../../core/recording';
import { applyDisruption, type LifetimeEvent } from './experiments';
import { decodeGenotype, genotypeFromSearch, neuronNames, realGeneLabels, ruleGeneLabels, SEARCH_GENES, type Genotype } from './genome';
import { defaultEval, defaultWorld, fitnessTerms, FIG3_WEIGHTS, ML, MR, NEURONS, PhotoSim, robotFitness, type EvalConfig, type FitnessWeights, type GainMode, type RobotParams, type SourceSummary, type WorldConfig } from './model';
import presetsJson from './presets.json';

export * from './body';
export * from './network';
export * from './model';
export * from './genome';
export * from './experiments';
export * from './life';

export const assumptions = [
  'Damping: δ = 1 − |w|/8, the simplest factor that is linear in the weight and vanishes at both limits. The paper says only "a linear damping factor"; Di Paolo (2003) describes it as depending on the weight\'s position alone.',
  'Noise: "mean 0.25, range 0.25" (sensors) and "mean 0, range 0.25" (motors) are read as uniform on [mean − range, mean + range], drawn at every time step.',
  'Shadows: a sensor accepts light from every direction and is dark exactly when the straight line to the source passes through the body. The paper gives no angle of acceptance.',
  'The pair of sensors is turned as a whole by up to ±5° per evaluation, so the sensors stay 120° apart.',
  'A new source appears 50 to 100 away from where the robot is at that moment.',
  'Rules: all four (R0 to R3) are alleles; the paper also says "three possible alleles".',
  'Weights start at their genetic values at the beginning of every evaluation and are never reset between sources; cell potentials start at 0.',
  'Neuron roles: 1 and 2 drive the left and right motor (Figure 8); 3 and 4 as the left and right sensory neurons is a labelling chosen here.',
  'F_H counts a neuron as homeostatic at a time step when its plastic facilitation p is 0 at that step; all 8 neurons count.',
  'The genetic algorithm\'s selection, replacement and mutation size are not given in the paper; see ga.ts.',
];

/** What `simulate` runs: a series of sources with optional disruptions at changes of source. */
export interface PhotoRun {
  seed: number;
  sources: number;
  events: LifetimeEvent[];
  /** Record every k-th Euler step (5 steps = 1 time unit). */
  sampleEvery: number;
  /** Which weights to record: those into the two motor neurons (Figure 8), all 64, or none. */
  recordWeights: 'motors' | 'all' | 'none';
}

export interface PhotoState {
  robot: RobotParams;
  world: WorldConfig;
  run: PhotoRun;
  /** Fitness weights used for the summary (and as the default for evolution). */
  weights: FitnessWeights;
}

export interface PhotoEvoConfig {
  eval: EvalConfig;
  gainMode: GainMode;
  /** 4: rules R0-R3; 3: R0-R2. */
  alleles: number;
}

// ------------------------------------------------------------------ presets (evolved with scripts/evolve-phototaxis.ts)

export interface PhotoPreset {
  id: string;
  name: string;
  note: string;
  genotype: Genotype;
  gainMode: GainMode;
  /** How it was evolved: the run's settings and the command that reproduces the run. */
  evolved: { seed: number; generations: number; T: number; weights: FitnessWeights; rank: number; command: string; world?: WorldConfig };
  /** Fitness at birth in the run, and re-evaluated (mean - 0.2 std over 50 evaluations of 6 sources). */
  fitness: { birth: number; re: number; fd: number; fp: number; fh: number };
  /** Measurements made with scripts/phototaxis-experiments.ts (see docs/PLAN.md). */
  measured: Record<string, unknown>;
}

export const photoPresets = presetsJson as unknown as PhotoPreset[];

function findPreset(id: string): PhotoPreset {
  const p = photoPresets.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown phototaxis preset ${id}`);
  return p;
}

export function presetRobot(id: string): RobotParams {
  const p = findPreset(id);
  return decodeGenotype(p.genotype, p.gainMode);
}

/** The world a preset was evolved in (its T, and any setting of the run that differs from the defaults). */
export function presetWorld(id: string): WorldConfig {
  const p = findPreset(id), w = p.evolved.world ?? { ...defaultWorld, T: p.evolved.T };
  return { ...w, distance: [...w.distance], intensity: [...w.intensity] };
}

/** The middle of every range, with no plasticity: used only if there is no evolved preset. */
const fallbackRobot = (): RobotParams => decodeGenotype({ real: new Array(146).fill(0.5), rules: new Array(64).fill(3) });

const defaultRun = (): PhotoRun => ({ seed: 1, sources: 6, events: [], sampleEvery: 5, recordWeights: 'motors' });

function stateFor(robot: RobotParams, world: WorldConfig = defaultWorld, events: LifetimeEvent[] = [], sources = 6, weights: FitnessWeights = FIG3_WEIGHTS): PhotoState {
  return { robot, world: { ...world, distance: [...world.distance], intensity: [...world.intensity] }, run: { ...defaultRun(), sources, events }, weights: { ...weights } };
}

const presetState = (p: PhotoPreset, events: LifetimeEvent[] = [], sources = 6): PhotoState =>
  stateFor(decodeGenotype(p.genotype, p.gainMode), presetWorld(p.id), events, sources, p.evolved.weights);

// ------------------------------------------------------------------ simulation

const weightKey = (from: number, to: number) => `w${from + 1}_${to + 1}`;

function recordedWeights(s: PhotoState): [number, number][] {
  const out: [number, number][] = [];
  if (s.run.recordWeights === 'none') return out;
  for (const to of s.run.recordWeights === 'all' ? Array.from({ length: NEURONS }, (_, i) => i) : [ML, MR])
    for (let from = 0; from < NEURONS; from++) out.push([from, to]);
  return out;
}

function channelKeys(s: PhotoState): string[] {
  const keys = ['x', 'y', 'heading', 'dist', 'sx', 'sy', 'source', 'bearing', 'lightL', 'lightR', 'inL', 'inR', 'vL', 'vR', 'homeo', 'swapped', 'plastic'];
  for (let i = 1; i <= NEURONS; i++) keys.push(`o${i}`);
  for (let i = 1; i <= NEURONS; i++) keys.push(`y${i}`);
  for (let i = 1; i <= NEURONS; i++) keys.push(`I${i}`);
  for (let i = 1; i <= NEURONS; i++) keys.push(`p${i}`);
  for (const [from, to] of recordedWeights(s)) keys.push(weightKey(from, to));
  return keys;
}

function wrap(a: number): number {
  return a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
}

export interface PhotoRecording extends Recording {
  /** One record per source presented (plain data). */
  sources?: SourceSummary[];
}

/**
 * A run over `run.sources` sources. Each sample holds the state at the start of an Euler step (position, heading,
 * potentials, firing rates, facilitation, weights) with the sensory currents and motor velocities of that step.
 * Sample 0 is the initial state.
 */
export function simulatePhoto(s: PhotoState): Recording {
  const sim = new PhotoSim(s.robot, s.world, s.run.seed);
  const keys = channelKeys(s), rec = new Recorder(keys), row = new Float64Array(keys.length);
  const ws = recordedWeights(s), every = Math.max(1, Math.round(s.run.sampleEvery));
  const net = sim.net, done = s.run.events.map(() => false);
  const sources: SourceSummary[] = [];
  for (let k = 0; k < s.run.sources; k++) {
    s.run.events.forEach((e, i) => {
      if (done[i]) return;
      if (e.atSource !== undefined ? k >= e.atSource : sim.time >= (e.atTime ?? 0)) { applyDisruption(sim, e); done[i] = true; }
    });
    sim.nextSource();
    while (!sim.sourceDone()) {
      if (sim.steps % every !== 0) { sim.step(); continue; }
      const t = sim.time;
      let c = 0;
      row[c++] = sim.x; row[c++] = sim.y; row[c++] = wrap(sim.heading);
      c++; // dist: set after the step, below
      row[c++] = sim.sx; row[c++] = sim.sy; row[c++] = sim.sourceIndex;
      // Direction to the source relative to the heading (0: straight ahead, positive: to the left)
      row[c++] = wrap(Math.atan2(sim.sy - sim.y, sim.sx - sim.x) - sim.heading);
      const cStep = c;
      c += 6;
      row[c++] = net.homeostaticCount() / NEURONS; row[c++] = sim.swapped ? 1 : 0; row[c++] = net.plastic ? 1 : 0;
      for (let i = 0; i < NEURONS; i++) row[c++] = net.z[i];
      for (let i = 0; i < NEURONS; i++) row[c++] = net.y[i];
      const cIn = c;
      c += NEURONS;
      for (let i = 0; i < NEURONS; i++) row[c++] = net.p[i];
      for (const [from, to] of ws) row[c++] = net.w[from * NEURONS + to];
      sim.step();
      row[3] = sim.dist;
      row[cStep] = sim.lightL; row[cStep + 1] = sim.lightR; row[cStep + 2] = sim.inL; row[cStep + 3] = sim.inR; row[cStep + 4] = sim.vL; row[cStep + 5] = sim.vR;
      for (let i = 0; i < NEURONS; i++) row[cIn + i] = net.input[i];
      rec.pushRow(t, row);
    }
    sources.push(sim.summary());
  }
  const terms = fitnessTerms(sources, s.weights);
  const held = sources.filter((x) => x.near >= 0.5).length / sources.length;
  const out: PhotoRecording = rec.finish({ fitness: terms.fitness, fd: terms.fd, fp: terms.fp, fh: terms.fh, held, sensorOffset: sim.sensorOffset });
  out.sources = sources;
  return out;
}

/** The network with its initial (genetic) weights as a CTRNN, for the generic circuit views. */
export function initialCircuit(robot: RobotParams): CTRNNParams {
  const n = robot.net;
  return { size: n.size, taus: n.taus.slice(), biases: n.biases.slice(), gains: new Array(n.size).fill(1), weights: n.weights.slice() };
}

// ------------------------------------------------------------------ module

export const phototaxisAgent: AgentModule<PhotoState, PhotoEvoConfig> = {
  id: 'phototaxis',
  name: 'Homeostatic adaptation (phototaxis)',
  citation: 'Di Paolo (2000) Homeostatic adaptation to inversion of the visual field and other sensorimotor disruptions. From Animals to Animats 6 (SAB 2000), pp. 440-449. Re-implemented from the paper; no code was published.',

  defaultParams: () => (photoPresets.length ? presetState(photoPresets[0]) : stateFor(fallbackRobot())),

  presets: [
    ...photoPresets.map((p) => ({
      name: `${p.name} (${p.fitness.re.toFixed(3)})`,
      description: p.note,
      params: (): PhotoState => presetState(p),
    })),
    ...photoPresets.map((p) => ({
      name: `${p.name}: sensors swapped at the third source`,
      description: 'The same robot; its two sensors are exchanged when the third source appears.',
      params: (): PhotoState => presetState(p, [{ atSource: 2, swap: true }], 8),
    })),
    {
      name: 'Midpoint genotype (no plasticity)',
      description: 'Every real gene at 0.5 and every rule R3: the centre of each range.',
      params: (): PhotoState => stateFor(fallbackRobot()),
    },
  ],

  simulate: simulatePhoto,

  channels: (s) => {
    const out: ChannelSpec[] = [
      { key: 'x', label: 'x', group: 'Body' },
      { key: 'y', label: 'y', group: 'Body' },
      { key: 'heading', label: 'heading (rad)', group: 'Body', range: [-Math.PI, Math.PI] },
      { key: 'dist', label: 'distance to the source', group: 'Body' },
      { key: 'bearing', label: 'bearing of the source (rad)', group: 'Body', range: [-Math.PI, Math.PI] },
      { key: 'vL', label: 'left motor velocity', group: 'Body' },
      { key: 'vR', label: 'right motor velocity', group: 'Body' },
      { key: 'sx', label: 'source x', group: 'Source' },
      { key: 'sy', label: 'source y', group: 'Source' },
      { key: 'source', label: 'source number', group: 'Source' },
      { key: 'lightL', label: 'light at the left sensor position', group: 'Sensors' },
      { key: 'lightR', label: 'light at the right sensor position', group: 'Sensors' },
      { key: 'inL', label: 'left sensory current', group: 'Sensors' },
      { key: 'inR', label: 'right sensory current', group: 'Sensors' },
      { key: 'swapped', label: 'sensors swapped', group: 'Sensors', range: [0, 1] },
      { key: 'homeo', label: 'fraction of neurons in bounds', group: 'Plasticity', range: [0, 1] },
      { key: 'plastic', label: 'plasticity on', group: 'Plasticity', range: [0, 1] },
    ];
    const nm = (i: number) => neuronNames[i];
    for (let i = 0; i < NEURONS; i++) out.push({ key: `o${i + 1}`, label: `${nm(i)} firing rate`, group: 'Firing rates', range: [0, 1] });
    for (let i = 0; i < NEURONS; i++) out.push({ key: `y${i + 1}`, label: `${nm(i)} potential`, group: 'Potentials' });
    for (let i = 0; i < NEURONS; i++) out.push({ key: `I${i + 1}`, label: `${nm(i)} input`, group: 'Neuron inputs' });
    for (let i = 0; i < NEURONS; i++) out.push({ key: `p${i + 1}`, label: `${nm(i)} plastic facilitation`, group: 'Plasticity', range: [-1, 1] });
    for (const [from, to] of recordedWeights(s)) out.push({ key: weightKey(from, to), label: `w ${nm(from)}→${nm(to)}`, group: 'Weights', range: [-8, 8] });
    return out;
  },

  circuitView: (s) => ({
    circuit: initialCircuit(s.robot),
    outputKey: (i) => `o${i + 1}`,
    stateKey: (i) => `y${i + 1}`,
    inputKey: (i) => `I${i + 1}`,
    name: (i) => neuronNames[i],
  }),

  defaultEvoConfig: (s) => ({ eval: { ...defaultEval, world: { ...s.world, distance: [...s.world.distance], intensity: [...s.world.intensity] }, weights: { ...s.weights } }, gainMode: s.robot.gainMode, alleles: 4 }),
  genomeSize: () => SEARCH_GENES,
  decode: (g, e) => stateFor(decodeGenotype(genotypeFromSearch(g, e.alleles), e.gainMode), e.eval.world, [], 6, e.eval.weights),
  evaluate: (g, e, rs: RandomState) => robotFitness(decodeGenotype(genotypeFromSearch(g, e.alleles), e.gainMode), e.eval, rs).fitness,
  genomeLabels: () => [...realGeneLabels(), ...ruleGeneLabels()],
};
