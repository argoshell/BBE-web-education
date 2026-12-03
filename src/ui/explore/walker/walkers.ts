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
export const WALKERS: Record<WalkerId, { label: string; short: string; params: (body?: LegBodyParams) => WalkerParams; sensor: boolean }> = {
  beer: { label: "Beer's 5-neuron walker (no sensor)", short: 'CPG', sensor: false, params: (body = defaultBody) => ({ controller: 'cpg', circuit: beerCpg, sensorWeights: [0, 0, 0, 0, 0], body }) },
  cpg2: { label: '2-neuron walker (no sensor)', short: '2-neuron CPG', sensor: false, params: (body = defaultBody) => ({ controller: 'two', circuit: byController('two').circuit, sensorWeights: [0, 0], body }) },
  reflex1: { label: '1-neuron walker with a leg-angle sensor', short: '1-neuron reflexive', sensor: true, params: (body = defaultBody) => ({ controller: 'one', circuit: byController('one').circuit, sensorWeights: [0], body }) },
  reflex3: { label: '3-neuron walker with a leg-angle sensor', short: '3-neuron reflexive', sensor: true, params: (body = defaultBody) => ({ controller: 'sensor', circuit: byController('sensor').circuit, sensorWeights: byController('sensor').sensorWeights, body }) },
  mixed: { label: 'Mixed 5-neuron walker with a leg-angle sensor', short: 'mixed', sensor: true, params: (body = defaultBody) => ({ controller: 'sensor', circuit: mixed.circuit, sensorWeights: mixed.sensorWeights, body }) },
};

/** Average speed over the standard 220-time-unit run (the fitness used in evolution). */
export const speedOf = (p: WalkerParams) => simulateWalker(p, defaultRun).summary.avgVelocity;

