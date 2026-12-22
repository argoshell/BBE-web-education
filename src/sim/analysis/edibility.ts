// The food edibility task of Phattanasri, Chiel & Beer (2007), "The dynamics of associative learning in evolved model
// circuits", Adaptive Behavior 15(4):377-396, idealized as in their task analysis (section 3): each trial is a smell
// (▲ or ▼), an action (mouth open or closed) and a reinforcement (+ or −). In environment A the ▲ food is edible and the
// ▼ food is not; in B the reverse. The four strategy classes of their analysis are played here as rules, not circuits:
// fixed action, fixed response, the law of effect, and associative learning. Checked in tests/edibility.test.ts.

import { RandomState } from '../core/random';

export type Smell = 'up' | 'down';
export type Env = 'A' | 'B';
export type Action = 'open' | 'closed';

export interface Trial { smell: Smell; env: Env; /** Weight 0: the first trial, and the first after each change of environment. */ free: boolean }

/** The mouth should open for the food that is edible in this environment. */
export const correctAction = (smell: Smell, env: Env): Action => ((smell === 'up') === (env === 'A') ? 'open' : 'closed');

/** A world: the chance a smell is ▲, and the chance the environment changes before each trial after the first. */
export interface World { up: number; change: number }

/** A sequence of trials that starts in environment A. */
export function drawTrials(rs: RandomState, w: World, K: number): Trial[] {
  const out: Trial[] = [];
  let env: Env = 'A';
  for (let k = 0; k < K; k++) {
    let changed = false;
    if (k > 0 && rs.uniformRandom(0, 1) < w.change) { env = env === 'A' ? 'B' : 'A'; changed = true; }
    out.push({ smell: rs.uniformRandom(0, 1) < w.up ? 'up' : 'down', env, free: k === 0 || changed });
  }
  return out;
}

/** A strategy: its first action map and how reinforcement changes it. Each class has two members, mirror images. */
export type StrategyId = 'fixedAction' | 'fixedResponse' | 'lawOfEffect' | 'associative';
export const STRATEGIES: StrategyId[] = ['fixedAction', 'fixedResponse', 'lawOfEffect', 'associative'];
export const STRATEGY_LABEL: Record<StrategyId, string> = {
  fixedAction: 'Fixed action', fixedResponse: 'Fixed response', lawOfEffect: 'Law of effect', associative: 'Association',
};
export const STRATEGY_RULE: Record<StrategyId, string> = {
  fixedAction: 'always the same action, whatever the smell',
  fixedResponse: 'one action for each smell, never changed',
  lawOfEffect: 'repeat a rewarded action, switch after a punished one, ignoring the smell',
  associative: 'one action for each smell; after a punishment, swap them',
};

/** The actions a strategy takes on a sequence. `variant` picks the mirror image (0 or 1). */
export function play(s: StrategyId, variant: 0 | 1, trials: Trial[]): Action[] {
  const flip = (a: Action): Action => (a === 'open' ? 'closed' : 'open');
  let action: Action = variant ? 'closed' : 'open';
  let belief: Env = variant ? 'B' : 'A';
  return trials.map((t) => {
    let a: Action;
    if (s === 'fixedAction') a = action;
    else if (s === 'fixedResponse') a = correctAction(t.smell, variant ? 'B' : 'A');
    else if (s === 'lawOfEffect') a = action;
    else a = correctAction(t.smell, belief);
    const rewarded = a === correctAction(t.smell, t.env);
    if (s === 'lawOfEffect' && !rewarded) action = flip(action);
    if (s === 'associative' && !rewarded) belief = belief === 'A' ? 'B' : 'A';
    return a;
  });
}

/** Share of trials right, not counting the first trial and the first after each change (the paper weights them 0). */
export function score(trials: Trial[], actions: Action[]): number {
  let n = 0, ok = 0;
  trials.forEach((t, k) => { if (!t.free) { n++; if (actions[k] === correctAction(t.smell, t.env)) ok++; } });
  return n ? ok / n : 1;
}

export interface StrategyScore { id: StrategyId; variant: 0 | 1; score: number }

/** Each class's better member, averaged over `count` random sequences of K trials: what evolution could settle on. */
export function strategyScores(w: World, K: number, count: number, seed: number): StrategyScore[] {
  const rs = new RandomState(seed);
  const seqs = Array.from({ length: count }, () => drawTrials(rs, w, K));
  return STRATEGIES.map((id) => {
    const mean = (v: 0 | 1) => seqs.reduce((a, t) => a + score(t, play(id, v, t)), 0) / count;
    const m0 = mean(0), m1 = mean(1);
    return m1 > m0 ? { id, variant: 1, score: m1 } : { id, variant: 0, score: m0 };
  });
}
