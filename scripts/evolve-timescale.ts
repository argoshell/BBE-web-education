// Evolves perceptual crossing agents for the timescale explorable (src/sim/agents/timescale/body.ts), after Severino,
// Winkler & Barwich (2025): one seed per call, printing one JSON line.
//   npx tsx scripts/evolve-timescale.ts <seed> [generations = 150]
// Searches that are still stuck after 40 generations stop there: most settle near 0.93 or 0.94 and never leave.

import { defaultSearchConfig, localEvaluator, TSearch } from '../src/sim/core/tsearch';
import { decodeTs, tsFitness, TS_CLOSE, TS_CONDITIONS, TS_GENES, TS_OBJECTS, TS_RING, TS_SHADOW, TS_SPEED, TS_STARTS, TS_T, TS_TRANSIENT, type TsCircuit, type TsOptions } from '../src/sim/agents/timescale/body';

const seed = Number(process.argv[2]), generations = Number(process.argv[3] ?? 150);
/** Below this change per step in every neuron, a circuit counts as settled. */
const SETTLED = 1e-7;
const HALF = TS_RING / 2;
/** The searches take steps of 0.1; the winners are scored again at the model's 0.01. */
const TS_EVO_DT = 0.1;
const tsWrap = (x: number) => (x >= TS_RING ? x - TS_RING : x < 0 ? x + TS_RING : x);
const tsScore = (d: number) => 1 - (d - TS_CLOSE) / (HALF - TS_CLOSE);
const dist = (u: number, v: number) => { let d = Math.abs(u - v); if (d > TS_RING) d -= TS_RING; return d > HALF ? TS_RING - d : d; };

/**
 * The score of one trial as runTs gives it (to about 1e-6), several times faster: written out for three neurons, and
 * jumping over the stretches in which neither agent feels anything and both circuits have settled, when both move at
 * constant speed until something comes within reach. Math.exp here: the winners are scored again with runTs.
 */
function quick(c: TsCircuit, p: readonly [number, number], opts: TsOptions, dt: number): number {
  const steps = Math.round(TS_T / dt), from = Math.round(TS_TRANSIENT / dt), E = Math.exp;
  const t0 = dt / c.taus[0], t1 = dt / c.taus[1], t2 = dt / c.taus[2];
  const [b0, b1, b2] = c.biases, [g0, g1, g2] = c.sensorW, [w00, w01, w02, w10, w11, w12, w20, w21, w22] = c.w;
  let xa = p[0], xb = p[1], a0 = 0, a1 = 0, a2 = 0, c0 = 0, c1 = 0, c2 = 0, sum = 0;
  let A0 = 1 / (1 + E(-b0)), A1 = 1 / (1 + E(-b1)), A2 = 1 / (1 + E(-b2)), C0 = A0, C1 = A1, C2 = A2;
  for (let k = 0; k < steps; k++) {
    let da = dist(xa, xb), db = da;
    if (!opts.noShadow) { da = Math.min(da, dist(xa, xb + TS_SHADOW)); db = Math.min(db, dist(xb, xa + TS_SHADOW)); }
    if (!opts.noObject) { da = Math.min(da, dist(xa, TS_OBJECTS[0])); db = Math.min(db, dist(xb, TS_OBJECTS[1])); }
    const sa = da > 8 ? 0 : 1 / (1 + E(8 * (da - 1))), sb = db > 8 ? 0 : 1 / (1 + E(8 * (db - 1)));
    const d0 = t0 * (-a0 + w00 * A0 + w10 * A1 + w20 * A2 + g0 * sa), d1 = t1 * (-a1 + w01 * A0 + w11 * A1 + w21 * A2 + g1 * sa), d2 = t2 * (-a2 + w02 * A0 + w12 * A1 + w22 * A2 + g2 * sa);
    const e0 = t0 * (-c0 + w00 * C0 + w10 * C1 + w20 * C2 + g0 * sb), e1 = t1 * (-c1 + w01 * C0 + w11 * C1 + w21 * C2 + g1 * sb), e2 = t2 * (-c2 + w02 * C0 + w12 * C1 + w22 * C2 + g2 * sb);
    a0 += d0; a1 += d1; a2 += d2; c0 += e0; c1 += e1; c2 += e2;
    A0 = 1 / (1 + E(-a0 - b0)); A1 = 1 / (1 + E(-a1 - b1)); A2 = 1 / (1 + E(-a2 - b2));
    C0 = 1 / (1 + E(-c0 - b0)); C1 = 1 / (1 + E(-c1 - b1)); C2 = 1 / (1 + E(-c2 - b2));
    const va = TS_SPEED * (A1 - A0) * dt, vb = -TS_SPEED * (C1 - C0) * dt;
    xa = tsWrap(xa + va); xb = tsWrap(xb + vb);
    if (k >= from) sum += Math.max(TS_CLOSE, dist(xa, xb));
    const near = Math.min(da, db);
    if (near > 9.5 && d0 * d0 + d1 * d1 + d2 * d2 + e0 * e0 + e1 * e1 + e2 * e2 < SETTLED * SETTLED) {
      // The gap to anything closes at no more than the two speeds together
      const closing = Math.abs(va) + Math.abs(vb);
      let n = Math.min(closing > 0 ? Math.floor((near - 8.5) / closing) : steps, steps - 1 - k);
      if (k < from) n = Math.min(n, from - 1 - k);
      if (n > 1) {
        if (k >= from) for (let j = 1; j <= n; j++) sum += Math.max(TS_CLOSE, dist(tsWrap(xa + j * va), tsWrap(xb + j * vb)));
        xa = tsWrap(xa + n * va); xb = tsWrap(xb + n * vb); k += n;
      }
    }
  }
  return tsScore(sum / (steps - from));
}

const fitness = (g: ArrayLike<number>) => {
  const c = decodeTs(g);
  let t = 0;
  TS_STARTS.forEach((p, i) => { t += quick(c, p, TS_CONDITIONS[i % 3], TS_EVO_DT); });
  return t / TS_STARTS.length;
};

const t0 = Date.now();
// A child replaces its parent when it scores at least as well (the paper): TSearch's hill-climbing reproduction
const S = new TSearch({ ...defaultSearchConfig, vectorSize: TS_GENES, populationSize: 96, maxGenerations: generations, seed, reproduction: (process.argv[4] ?? 'hill') as 'hill' | 'ga', mutationVariance: 0.05, crossoverProbability: 0.5 }, localEvaluator(fitness));
await S.run((g) => !(g.gen === 40 && S.bestPerf < 0.955));
const genes = Array.from(S.bestVector, (v) => Number(v.toFixed(5))), c = decodeTs(genes);
const good = S.bestPerf > 0.97;
console.log(JSON.stringify({ seed, best: Number(S.bestPerf.toFixed(5)), coarse: good ? Number(tsFitness(c, TS_EVO_DT).toFixed(5)) : null, exact: good ? Number(tsFitness(c).toFixed(5)) : null, seconds: Math.round((Date.now() - t0) / 1000), ring: TS_RING, genes: good ? genes : undefined }));
