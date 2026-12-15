// Analyses for the "Perceptual crossing" explorable on the perceptual crossing port: where the agents' stimulation
// comes from, the "ghost" (replay) condition, and partners swapped between evolved pairs.

import { decodePce, runPce, wrap, type PceAgentParams } from './body';
import presets from './presets.json';

export type PairKey = 'cs1_3n' | 'cs1_4n' | 'cs2_1n';
const P = presets as unknown as { trials: { positions: number[][]; objects: number[][] }; agents: Record<PairKey, { neurons: number; genotypes: number[][]; performance: number }> };

/** The two agents of a published pair (clones for CS1, two different agents for CS2). */
export function pair(key: PairKey): [PceAgentParams, PceAgentParams] {
  const a = P.agents[key];
  return [decodePce(a.genotypes[0], a.neurons), decodePce(a.genotypes[1], a.neurons)];
}
export const trialAt = (t: number) => ({ pos: P.trials.positions[t] as [number, number], obj: P.trials.objects[t] as [number, number] });

/** Share of stimulated steps due to the partner, its shadow and the fixed object, over the 30 trials (both agents). */
export function touchShares(params: [PceAgentParams, PceAgentParams], opts: { noShadow?: boolean } = {}) {
  const c = { agent: 0, shadow: 0, object: 0 };
  let steps = 0, scores = 0;
  for (let t = 0; t < 30; t++) {
    const { pos, obj } = trialAt(t), r = runPce(params, pos, obj, opts);
    for (const tt of r.touches) for (const x of tt) { if (x) c[x]++; steps++; }
    scores += r.score / 30;
  }
  const total = c.agent + c.shadow + c.object;
  return { agent: c.agent / total, shadow: c.shadow / total, object: c.object / total, touching: total / steps, meanScore: scores };
}

/**
 * The ghost condition: record a live trial, then move agent `live` to a new start (shift units along the ring) and
 * let the other agent replay its recorded movements. Compare with a live run from the same shifted start.
 */
export function ghostTest(params: [PceAgentParams, PceAgentParams], ghostIndex: 0 | 1, shift: number, trials = 30) {
  let live = 0, ghost = 0;
  for (let t = 0; t < trials; t++) {
    const { pos, obj } = trialAt(t);
    const rec = runPce(params, pos, obj);
    const recorded = ghostIndex === 0 ? rec.p0 : rec.p1;
    const moved: [number, number] = [...pos] as [number, number];
    const li = 1 - ghostIndex;
    moved[li] = wrap(moved[li] + shift);
    live += runPce(params, moved, obj, { record: false }).score / trials;
    ghost += runPce(params, moved, obj, { ghost: { index: ghostIndex, positions: recorded }, record: false }).score / trials;
  }
  return { live, ghost };
}

/** Mean and worst score over the 30 trials. */
export function scores(params: [PceAgentParams, PceAgentParams], opts: { noShadow?: boolean } = {}) {
  const s = Array.from({ length: 30 }, (_, t) => { const { pos, obj } = trialAt(t); return runPce(params, pos, obj, { ...opts, record: false }).score; });
  return { mean: s.reduce((a, b) => a + b, 0) / 30, min: Math.min(...s), all: s };
}

/**
 * ghostTest with agent 2 as the ghost, plus where agent 1's touches come from when its partner is live or replayed,
 * from one set of runs (the same numbers as ghostTest(params, 1, shift) and ghostTouches(params, shift)).
 */
export function ghostCompare(params: [PceAgentParams, PceAgentParams], shift: number, trials = 30) {
  let live = 0, ghost = 0;
  const out = { live: { agent: 0, shadow: 0, object: 0 }, ghost: { agent: 0, shadow: 0, object: 0 } };
  for (let t = 0; t < trials; t++) {
    const { pos, obj } = trialAt(t), rec = runPce(params, pos, obj);
    const moved: [number, number] = [wrap(pos[0] + shift), pos[1]];
    const runs = { live: runPce(params, moved, obj), ghost: runPce(params, moved, obj, { ghost: { index: 1, positions: rec.p1 } }) };
    live += runs.live.score / trials;
    ghost += runs.ghost.score / trials;
    for (const m of ['live', 'ghost'] as const) for (const tt of runs[m].touches) { const x = tt[0]; if (x) out[m][x]++; }
  }
  const norm = (c: { agent: number; shadow: number; object: number }) => { const s = c.agent + c.shadow + c.object; return { agent: c.agent / s, shadow: c.shadow / s, object: c.object / s }; };
  return { live, ghost, touches: { live: norm(out.live), ghost: norm(out.ghost) } };
}

/** Where agent 1's touches come from when its partner is live or replayed (ghost), with agent 1 started `shift` away. */
export function ghostTouches(params: [PceAgentParams, PceAgentParams], shift: number) {
  return ghostCompare(params, shift).touches;
}
