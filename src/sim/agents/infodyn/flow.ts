// The information-theoretic curves and maps of Beer & Williams (2015), Figures 2-4 and 8-10, from an ensemble.
// Every quantity is normalized by the entropy of the stimulus variable, so it runs from 0 to 1 (as in the paper).

import {
  average, defaultAsh, entropies, entropyX, gainSpecific, joint1, joint2, specific, synergy, transferSpecific, type AshOptions,
} from '../../analysis/infoflow';
import { rangeOf, slice, type Ensemble } from './ensemble';

function stimulus(e: Ensemble, key: string) {
  const s = e.stimuli[key];
  if (!s) throw new Error(`no stimulus ${key}`);
  return { index: s.index, nx: s.values.length };
}

/** p(x) and H(X) of a stimulus variable. */
export function stimulusEntropy(e: Ensemble, key: string): number {
  const { index, nx } = stimulus(e, key);
  const px = new Float64Array(nx);
  for (const i of index) px[i] += 1 / index.length;
  return entropyX(px);
}

/** I(X; E(t)) / H(X) at every sample (Figures 2, 4, 5). */
export function infoCurve(e: Ensemble, key: string, ch: number, o: AshOptions = defaultAsh): Float64Array {
  return specificMap(e, key, ch, o).total;
}

/** I(X = x; E(t)) / H(X) for every x and sample (Figures 3A, 9B, 10B), and their average I(X; E(t)) / H(X). */
export function specificMap(e: Ensemble, key: string, ch: number, o: AshOptions = defaultAsh): { map: Float64Array[]; total: Float64Array } {
  const { index, nx } = stimulus(e, key), range = rangeOf(e, ch), h = stimulusEntropy(e, key);
  const buf = new Float64Array(e.members), map: Float64Array[] = [], total = new Float64Array(e.t.length);
  for (let k = 0; k < e.t.length; k++) {
    const j = joint1(index, nx, slice(e, ch, k, buf), range, o);
    const s = specific(j).map((v) => v / h);
    map.push(s);
    total[k] = Math.max(0, average(j.px, s));
  }
  return { map, total };
}

/** Specific information gain IG(X = x; E(t)) / H(X) between successive samples (Figure 3B). */
export function gainMap(e: Ensemble, key: string, ch: number, o: AshOptions = defaultAsh): Float64Array[] {
  const { map } = specificMap(e, key, ch, o);
  return map.map((now, k) => (k === 0 ? now.map(() => 0) : gainSpecific(map[k - 1], now)));
}

/**
 * Specific information transfer IT(X = x; S(t-1) -> Z(t)) / H(X) from a source channel to a target channel between
 * successive samples (Figure 3C).
 */
export function transferMap(e: Ensemble, key: string, source: number, target: number, o: AshOptions = defaultAsh): Float64Array[] {
  const { index, nx } = stimulus(e, key), h = stimulusEntropy(e, key);
  const rs = rangeOf(e, source), rt = rangeOf(e, target);
  const zNow = new Float64Array(e.members), zPrev = new Float64Array(e.members), sPrev = new Float64Array(e.members);
  const out: Float64Array[] = [new Float64Array(nx)];
  for (let k = 1; k < e.t.length; k++) {
    slice(e, target, k, zNow); slice(e, target, k - 1, zPrev); slice(e, source, k - 1, sPrev);
    const a = specific(joint1(index, nx, zNow, rt, o)), b = specific(joint1(index, nx, zPrev, rt, o));
    const pair = specific(joint2(index, nx, zPrev, rt, sPrev, rs, o));
    out.push(transferSpecific(a, b, pair).map((v) => v / h));
  }
  return out;
}

/** H(E(t)), H(E(t) | X) and their difference I(X; E(t)), each over H(X) (Figure 8A). */
export function entropyCurves(e: Ensemble, key: string, ch: number, o: AshOptions = defaultAsh) {
  const { index, nx } = stimulus(e, key), range = rangeOf(e, ch), h = stimulusEntropy(e, key);
  const buf = new Float64Array(e.members), hY = new Float64Array(e.t.length), hYgX = new Float64Array(e.t.length);
  for (let k = 0; k < e.t.length; k++) {
    const r = entropies(joint1(index, nx, slice(e, ch, k, buf), range, o));
    hY[k] = r.hY / h; hYgX[k] = r.hYgivenX / h;
  }
  return { hY, hYgivenX: hYgX, mi: hY.map((v, k) => Math.max(0, v - hYgX[k])) };
}

/** Synergy ISyn(X; A(t), B(t)) / H(X) at every sample: information available only in the two together (Figure 5C). */
export function synergyCurve(e: Ensemble, key: string, a: number, b: number, o: AshOptions = defaultAsh): Float64Array {
  const { index, nx } = stimulus(e, key), h = stimulusEntropy(e, key), ra = rangeOf(e, a), rb = rangeOf(e, b);
  const va = new Float64Array(e.members), vb = new Float64Array(e.members), out = new Float64Array(e.t.length);
  for (let k = 0; k < e.t.length; k++) {
    slice(e, a, k, va); slice(e, b, k, vb);
    out[k] = Math.max(0, synergy(joint1(index, nx, va, ra, o), joint1(index, nx, vb, rb, o), joint2(index, nx, va, ra, vb, rb, o))) / h;
  }
  return out;
}
