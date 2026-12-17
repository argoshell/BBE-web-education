// Analysis for "Telling your hand from the world" (Slocum, Downey & Beer 2000, §4): what the rays report and which hits are
// the agent's own hand, the arm's path under the paper's two manipulations (arm angle sensors cut, hand transparent) and one
// of this site's (the hand seen mirrored, where the arm isn't), all twelve evolved agents under each, and catching accuracy.

import {
  decodeSelf, randomSelfTrials, runSelf, VISION_EDGE, type SelfController, type SelfOptions, type SelfRun, type SelfTrial,
} from '../agents/minimal/selfnonself';
import presets from '../agents/minimal/selfPresets.json';

export type SelfCondition = 'intact' | 'cut' | 'transparent' | 'mirror';
export const CONDITIONS: SelfCondition[] = ['intact', 'cut', 'transparent', 'mirror'];
export const conditionOptions: Record<SelfCondition, SelfOptions> = {
  intact: {}, cut: { lesionArm: true }, transparent: { transparentHand: true }, mirror: { mirrorHand: true },
};

export const BEST_SEED = presets.best;
export const SELF_SEEDS = presets.agents.map((a) => a.seed);

const cache = new Map<number, SelfController>();
export function selfAgent(seed = BEST_SEED): SelfController {
  let c = cache.get(seed);
  if (!c) {
    const a = presets.agents.find((x) => x.seed === seed);
    if (!a) throw new Error(`no self/nonself agent ${seed}`);
    c = decodeSelf(a.genome);
    cache.set(seed, c);
  }
  return c;
}

export const deg = (r: number) => (r * 180) / Math.PI;

/** Fractions of recorded steps in which the hand's image is nearest on some ray, and in which it hides the object from a
 *  ray that would otherwise see it. */
export function handInView(run: SelfRun): { inView: number; hiding: number } {
  let inView = 0, hiding = 0;
  const n = run.handRays.length;
  for (let k = 0; k < n; k++) {
    const h = run.handRays[k], o = run.objRays[k];
    if (h.some(Boolean)) inView++;
    if (h.some((x, i) => x && o[i])) hiding++;
  }
  return { inView: inView / n, hiding: hiding / n };
}

/** Trials for the arm-path figure: objects that all end at `phi` (the paper's Figure 7 uses the midline), from five offsets,
 *  with the arm starting at either edge of vision. */
export function bundleTrials(phi = 0): SelfTrial[] {
  return [-VISION_EDGE, VISION_EDGE].flatMap((arm0) => [-24, -12, 0, 12, 24].map((x0) => ({ x0, phi, arm0 })));
}

export interface Bundle { t: number[]; paths: number[][]; arm0: number[]; meanError: number }

/** The arm's angle (degrees) over time in each bundle trial, padded to the longest with its last value. */
export function bundle(cond: SelfCondition, seed = BEST_SEED, phi = 0): Bundle {
  const c = selfAgent(seed);
  const trials = bundleTrials(phi);
  const runs = trials.map((tr) => runSelf(c, tr, conditionOptions[cond], true, 2));
  const len = Math.max(...runs.map((r) => r.arm.length));
  const t = runs.find((r) => r.arm.length === len)!.t;
  return {
    t,
    paths: runs.map((r) => Array.from({ length: len }, (_, k) => deg(r.arm[Math.min(k, r.arm.length - 1)]))),
    arm0: trials.map((tr) => tr.arm0),
    meanError: deg(runs.reduce((a, r) => a + r.error, 0) / runs.length),
  };
}

export interface ConditionRow { seed: number; errors: Record<SelfCondition, number> }

/** Mean final error (degrees) of every agent under every condition, on `n` random trials. */
export function conditionTable(n: number, seed = 77): ConditionRow[] {
  const trials = randomSelfTrials(n, seed);
  return SELF_SEEDS.map((s) => {
    const c = selfAgent(s);
    const errors = {} as Record<SelfCondition, number>;
    for (const cond of CONDITIONS) errors[cond] = deg(trials.reduce((a, tr) => a + runSelf(c, tr, conditionOptions[cond]).error, 0) / n);
    return { seed: s, errors };
  });
}

export interface Accuracy { objDeg: number[]; mean: number[]; sd: number[]; /** Mean |hand − object| over all the trials (°). */ meanError: number }

/** Final hand angle against final object angle (as in the paper's Figure 6): for each of `n` crossing angles, the mean and
 *  standard deviation over offsets −24..24 and arm starts at the left edge, the centre and the right edge. */
export function accuracy(n: number, cond: SelfCondition = 'intact', seed = BEST_SEED): Accuracy {
  const c = selfAgent(seed);
  const out: Accuracy = { objDeg: [], mean: [], sd: [], meanError: 0 };
  let err = 0;
  for (let i = 0; i < n; i++) {
    const phi = -VISION_EDGE + (2 * VISION_EDGE * i) / (n - 1);
    const finals: number[] = [];
    for (const arm0 of [-VISION_EDGE, 0, VISION_EDGE]) for (const x0 of [-24, -12, 0, 12, 24]) finals.push(deg(runSelf(c, { x0, phi, arm0 }, conditionOptions[cond]).finalArm));
    const m = finals.reduce((a, b) => a + b, 0) / finals.length;
    for (const f of finals) err += Math.abs(f - deg(phi)) / (finals.length * n);
    out.objDeg.push(deg(phi));
    out.mean.push(m);
    out.sd.push(Math.sqrt(finals.reduce((a, b) => a + (b - m) ** 2, 0) / finals.length));
  }
  out.meanError = err;
  return out;
}
