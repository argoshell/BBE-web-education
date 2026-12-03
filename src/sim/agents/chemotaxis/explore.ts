// Helpers for the "Following a scent" explorable: the evolved worms, lesions, and stimulus experiments run
// on the ported model (WormAgent).

import { RandomState } from '../../core/random';
import { HSP, HST, MaxDist, StepSize, WormAgent, type WormParams } from './body';
import evolvedPresets from './evolvedPresets.json';
import { decodeWorm, defaultRun, defaultTrials, evaluateWorm } from './index';

export const presetWorms: { name: string; fitness: number; worm: WormParams }[] =
  (evolvedPresets as { name: string; fitness: number; size: number; genome: number[] }[]).map((p) => ({ name: p.name, fitness: p.fitness, worm: decodeWorm(p.genome, p.size) }));

export interface Lesion { cutOn?: boolean; cutOff?: boolean }

/** The worm with its ON (ASEL-like) and/or OFF (ASER-like) sensory connections cut. */
export function lesioned(w: WormParams, l: Lesion): WormParams {
  return { ...w, wASEL: l.cutOn ? w.wASEL.map(() => 0) : w.wASEL, wASER: l.cutOff ? w.wASER.map(() => 0) : w.wASER };
}

/** main.cpp's fitness (mean over 4 headings x 2 runs): 1 at the peak, 0 at or beyond the start distance. */
export function wormScore(w: WormParams, seed = 1): number {
  return evaluateWorm(w, defaultTrials, defaultRun, 'taxis', new RandomState(seed));
}

/** A worm placed at (x, y) with heading `orient`, its histories sized for `seconds`. */
export function placeWorm(w: WormParams, x: number, y: number, orient: number, seconds: number, gradSteep: number): WormAgent {
  const a = new WormAgent(w);
  a.initialiseAgent(seconds, StepSize, 10);
  a.resetAgentsBody(orient);
  a.px = x; a.py = y; a.distanceToCentre = Math.hypot(x, y);
  a.resetChemCon(gradSteep);
  // resetChemCon fills the history from distanceToCentre; make it the true concentration at (x, y)
  a.resetAgentIntState(new RandomState(1));
  a.updateChemCon(gradSteep);
  return a;
}

/**
 * Turning response to a step in concentration delivered at a given phase of the head sweep, in a flat
 * environment (after Izquierdo & Beer 2013, Fig. 5): the change in heading over the following two sweeps,
 * relative to the same worm without the step. Phase 0 is the start of the oscillator's cycle (input to the
 * ventral neck motor neuron SMBV rising through zero).
 */
export function phaseResponse(w: WormParams, phase: number, step: number, settle = 60): number {
  const run = (withStep: boolean) => {
    const a = placeWorm(w, 0, 0, 0, settle + 3 * HST + 20, 0);
    const rs = new RandomState(1);
    const tStep = settle + (((phase % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / HSP;
    let o0 = 0;
    for (let t = StepSize, k = 1; t <= tStep + 2 * HST + 1e-9; t += StepSize, k++) {
      a.updateSensors();
      a.step(StepSize, rs, t, 'taxis');
      a.pushConcentration(withStep && t >= tStep ? step : 0);
      if (Math.abs(t - tStep) < StepSize / 2) o0 = a.orient;
      void k;
    }
    return a.orient - o0;
  };
  return run(true) - run(false);
}

export { HST, HSP, MaxDist };

/** Scores of the worm intact and with each sensory lesion (main.cpp's fitness). */
export function lesionScores(w: WormParams): { intact: number; cutOn: number; cutOff: number; both: number } {
  return { intact: wormScore(w), cutOn: wormScore(lesioned(w, { cutOn: true })), cutOff: wormScore(lesioned(w, { cutOff: true })), both: wormScore(lesioned(w, { cutOn: true, cutOff: true })) };
}

/** phaseResponse over n phases for a step up and a step down. */
export function phaseCurves(w: WormParams, step: number, n = 24): { phases: number[]; up: number[]; down: number[] } {
  const phases = Array.from({ length: n + 1 }, (_, k) => (2 * Math.PI * k) / n);
  return { phases, up: phases.map((f) => phaseResponse(w, f, step)), down: phases.map((f) => phaseResponse(w, f, -step)) };
}
