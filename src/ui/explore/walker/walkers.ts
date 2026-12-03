// The walkers used by the walking explorable: Beer's evolved 5-neuron CPG (cpg.ns) and walkers evolved by this
// site's TSearch port (evolvedPresets.json; the mixed pattern generator in mixedWalker.json).

import presetsJson from '../../../sim/agents/legged/evolvedPresets.json';
import mixedJson from '../../../sim/agents/legged/mixedWalker.json';
import { beerCpg } from '../../../sim/agents/legged';
import { defaultBody, type LegBodyParams } from '../../../sim/agents/legged/body';
import { defaultRun, simulateWalker, type WalkerParams } from '../../../sim/agents/legged/walker';
import type { CTRNNParams } from '../../../sim/core/ctrnn';

interface Preset { name: string; controller: WalkerParams['controller']; circuit: CTRNNParams; sensorWeights: number[] }
const PRESETS = presetsJson as unknown as Preset[];
const byController = (c: string) => PRESETS.find((p) => p.controller === c)!;

export type WalkerId = 'beer' | 'cpg2' | 'reflex1' | 'reflex3' | 'mixed';
const mixed = mixedJson as unknown as Preset;
/** Beer's three kinds of pattern generator (1995): reflexive (needs its sensor), central (has no sensor and needs none), mixed (has a rhythm of its own, tuned by its sensor). */
export type PatternKind = 'RPG' | 'CPG' | 'MPG';
export const KIND_NAMES: Record<PatternKind, string> = { RPG: 'reflexive', CPG: 'central', MPG: 'mixed' };

export interface WalkerInfo { label: string; short: string; neurons: number; kind: PatternKind; sensor: boolean; params: (body?: LegBodyParams) => WalkerParams }

/** The walkers on the page, in order of size. Object key order is the order of every walker list on the page. */
export const WALKERS: Record<WalkerId, WalkerInfo> = {
  reflex1: { label: '1-neuron RPG (reflexive, with a leg-angle sensor)', short: '1-neuron RPG', neurons: 1, kind: 'RPG', sensor: true, params: (body = defaultBody) => ({ controller: 'one', circuit: byController('one').circuit, sensorWeights: [0], body }) },
  cpg2: { label: '2-neuron CPG (central, no sensor)', short: '2-neuron CPG', neurons: 2, kind: 'CPG', sensor: false, params: (body = defaultBody) => ({ controller: 'two', circuit: byController('two').circuit, sensorWeights: [0, 0], body }) },
  reflex3: { label: '3-neuron RPG (reflexive, with a leg-angle sensor)', short: '3-neuron RPG', neurons: 3, kind: 'RPG', sensor: true, params: (body = defaultBody) => ({ controller: 'sensor', circuit: byController('sensor').circuit, sensorWeights: byController('sensor').sensorWeights, body }) },
  beer: { label: "5-neuron CPG (Beer's walker; central, no sensor)", short: '5-neuron CPG', neurons: 5, kind: 'CPG', sensor: false, params: (body = defaultBody) => ({ controller: 'cpg', circuit: beerCpg, sensorWeights: [0, 0, 0, 0, 0], body }) },
  mixed: { label: '5-neuron MPG (mixed, with a leg-angle sensor)', short: '5-neuron MPG', neurons: 5, kind: 'MPG', sensor: true, params: (body = defaultBody) => ({ controller: 'sensor', circuit: mixed.circuit, sensorWeights: mixed.sensorWeights, body }) },
};

export const WALKER_IDS = Object.keys(WALKERS) as WalkerId[];

/** Average speed over the standard 220-time-unit run (the fitness used in evolution). */
export const speedOf = (p: WalkerParams) => simulateWalker(p, defaultRun).summary.avgVelocity;


let speedTable: Record<WalkerId, { intact: number; cut: number }> | null = null;
/** Every walker's speed over the standard run, with its sensor and with it cut (computed once). */
export function standardSpeeds(): Record<WalkerId, { intact: number; cut: number }> {
  speedTable ??= Object.fromEntries(WALKER_IDS.map((id) => [id, { intact: speedOf(WALKERS[id].params()), cut: speedOf({ ...WALKERS[id].params(), sensorCut: true }) }])) as Record<WalkerId, { intact: number; cut: number }>;
  return speedTable;
}

export interface BodyChange { force: number; torque: number; range: number; legs: number }
export const NORMAL_BODY: BodyChange = { force: 1, torque: 1, range: defaultBody.forwardAngleLimit, legs: 1 };

/** A leg body changed by the reader: muscle strength (push and swing), swing strength alone, swing range, leg length. */
export function changedBody(c: BodyChange): LegBodyParams {
  return {
    ...defaultBody,
    maxLegForce: defaultBody.maxLegForce * c.force, maxTorque: defaultBody.maxTorque * c.torque,
    forwardAngleLimit: c.range, backwardAngleLimit: -c.range,
    legLength: defaultBody.legLength * c.legs, jointHeight: defaultBody.jointHeight * c.legs, instabilityDistance: defaultBody.instabilityDistance * c.legs,
  };
}
