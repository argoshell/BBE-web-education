// Genotype of Di Paolo (2000) §4.3: "All real-valued parameters are encoded in a real-valued vector (size = 146 for
// 8 neurons), each component encoding a single parameter in the neural network. These components belong to the range
// [0,1], and are linearly scaled to the range corresponding to the parameter encoded (with the exception of gain
// values which are exponentially scaled). ... The rules of plastic change are encoded in an integer genotype of
// length 64".
//
// 146 = 64 weights + 64 rates of change + 8 time constants + 8 biases + 2 gains (motors, sensors).
// Choice: the order of the genes (the paper gives only the total): weights, rates, time constants, biases, motor
// gain, sensor gain; connections in the repo's order, from * 8 + to.

import type { RandomState } from '../../core/random';
import { BIAS_RANGE, ETA_RANGE, TAU_RANGE, WEIGHT_RANGE, type PlasticNetParams } from './network';
import { GAIN_RANGE, NEURONS, type GainMode, type RobotParams } from './model';

const N = NEURONS;
export const CONNECTIONS = N * N;
export const REAL_GENES = 2 * CONNECTIONS + 2 * N + 2;
export const RULE_GENES = CONNECTIONS;
export const GENE = { weights: 0, etas: CONNECTIONS, taus: 2 * CONNECTIONS, biases: 2 * CONNECTIONS + N, motorGain: 2 * CONNECTIONS + 2 * N, sensorGain: 2 * CONNECTIONS + 2 * N + 1 };

export interface Genotype {
  /** 146 values in [0, 1]. */
  real: number[];
  /** 64 rule numbers (0-3), one per connection. */
  rules: number[];
}

const lin = (g: number, r: [number, number]) => r[0] + g * (r[1] - r[0]);
const unlin = (v: number, r: [number, number]) => (v - r[0]) / (r[1] - r[0]);
/** Exponential scaling of the gains: 0.01 at g = 0, 10 at g = 1. */
export const gainFromGene = (g: number) => GAIN_RANGE[0] * Math.pow(GAIN_RANGE[1] / GAIN_RANGE[0], g);
export const geneFromGain = (gain: number) => Math.log(gain / GAIN_RANGE[0]) / Math.log(GAIN_RANGE[1] / GAIN_RANGE[0]);

export function decodeGenotype(g: Genotype, gainMode: GainMode = 'genetic'): RobotParams {
  const r = g.real;
  const net: PlasticNetParams = {
    size: N,
    weights: Array.from({ length: CONNECTIONS }, (_, k) => lin(r[GENE.weights + k], WEIGHT_RANGE)),
    etas: Array.from({ length: CONNECTIONS }, (_, k) => lin(r[GENE.etas + k], ETA_RANGE)),
    taus: Array.from({ length: N }, (_, i) => lin(r[GENE.taus + i], TAU_RANGE)),
    biases: Array.from({ length: N }, (_, i) => lin(r[GENE.biases + i], BIAS_RANGE)),
    rules: g.rules.slice(0, RULE_GENES),
  };
  return { net, motorGain: gainFromGene(r[GENE.motorGain]), sensorGain: gainFromGene(r[GENE.sensorGain]), gainMode };
}

/** The genotype a robot decodes from (for hand-built robots and tests). */
export function encodeRobot(p: RobotParams): Genotype {
  const real = new Array<number>(REAL_GENES).fill(0);
  for (let k = 0; k < CONNECTIONS; k++) {
    real[GENE.weights + k] = unlin(p.net.weights[k], WEIGHT_RANGE);
    real[GENE.etas + k] = unlin(p.net.etas[k], ETA_RANGE);
  }
  for (let i = 0; i < N; i++) {
    real[GENE.taus + i] = unlin(p.net.taus[i], TAU_RANGE);
    real[GENE.biases + i] = unlin(p.net.biases[i], BIAS_RANGE);
  }
  real[GENE.motorGain] = geneFromGain(p.motorGain);
  real[GENE.sensorGain] = geneFromGain(p.sensorGain);
  return { real, rules: p.net.rules.slice() };
}

export function randomGenotype(rs: RandomState, alleles: number): Genotype {
  const real = Array.from({ length: REAL_GENES }, () => rs.uniformRandom(0, 1));
  const rules = Array.from({ length: RULE_GENES }, () => Math.min(alleles - 1, Math.floor(rs.uniformRandom(0, alleles))));
  return { real, rules };
}

export const neuronNames = ['ML', 'MR', 'SL', 'SR', 'N5', 'N6', 'N7', 'N8'];

export function realGeneLabels(): string[] {
  const out: string[] = [];
  for (let from = 0; from < N; from++) for (let to = 0; to < N; to++) out.push(`w ${neuronNames[from]}→${neuronNames[to]}`);
  for (let from = 0; from < N; from++) for (let to = 0; to < N; to++) out.push(`η ${neuronNames[from]}→${neuronNames[to]}`);
  for (let i = 0; i < N; i++) out.push(`τ ${neuronNames[i]}`);
  for (let i = 0; i < N; i++) out.push(`b ${neuronNames[i]}`);
  out.push('motor gain', 'sensor gain');
  return out;
}

export function ruleGeneLabels(): string[] {
  const out: string[] = [];
  for (let from = 0; from < N; from++) for (let to = 0; to < N; to++) out.push(`rule ${neuronNames[from]}→${neuronNames[to]}`);
  return out;
}

// ---- the site's search vector (TSearch: every entry in [-1, 1])

/** Length of the search vector: the 146 reals, then the 64 rule genes as reals. */
export const SEARCH_GENES = REAL_GENES + RULE_GENES;

/**
 * A TSearch vector to a genotype: the first 146 entries map linearly from [-1, 1] to [0, 1]; each of the last 64 is
 * cut into `alleles` equal intervals of [-1, 1] that select the rule.
 */
export function genotypeFromSearch(v: ArrayLike<number>, alleles = 4): Genotype {
  const clip01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const real = Array.from({ length: REAL_GENES }, (_, k) => clip01((v[k] + 1) / 2));
  const rules = Array.from({ length: RULE_GENES }, (_, k) => Math.min(alleles - 1, Math.floor(clip01((v[REAL_GENES + k] + 1) / 2) * alleles)));
  return { real, rules };
}

/** A search vector that decodes to the genotype (rule genes at the middle of their interval). */
export function searchFromGenotype(g: Genotype, alleles = 4): number[] {
  return [...g.real.map((x) => 2 * x - 1), ...g.rules.map((r) => (2 * (r + 0.5)) / alleles - 1)];
}
