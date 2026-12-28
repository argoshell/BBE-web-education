// Measures a circle/diamond discriminator against what Beer (2003) reports for his best agent: one JSON line per genome.
//   npx tsx scripts/categorizer-report.ts <file with lines from scripts/evolve-categorizer.ts> [seed ...]
// The paper's figures: 99.83% on the 24 evaluation trials and 97.08% on 10,000 random ones (§4); narrow dips near the
// midline (Fig. 3); a category boundary near α = 0.3 between circle and diamond, with a second peak near 0.85 (Fig. 6);
// width as the cue (Fig. 7); a region of the steady-state field where the agent stands still, which traps circles
// (Plate 1); performance that falls sharply when the interneurons are made faster (§7.1).

import { readFileSync } from 'node:fs';
import { CTRNN, type CTRNNParams } from '../src/sim/core/ctrnn';
import { RandomState } from '../src/sim/core/random';
import { decodeVisual, defaultVisualRanges, runTrial, trialScore } from '../src/sim/agents/visual';
import type { ObjectShape } from '../src/sim/agents/visual/body';
import { restingDrifts, velocityField } from '../src/sim/agents/visual/explore';

const lines = readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.trim().startsWith('{')).map((l) => JSON.parse(l));
const want = process.argv.slice(3).map(Number);
const r4 = (v: number) => Number(v.toFixed(4));
const OFFSETS24 = Array.from({ length: 24 }, (_, k) => -50 + (100 * k) / 23);

function report(c: CTRNNParams) {
  const ns = CTRNN.fromParams(c);
  const dx = (shape: ObjectShape, offset: number, extra: { size?: number; alpha?: number } = {}, net = ns) => runTrial(net, { shape, offset, vy: -3, size: extra.size ?? 30, alpha: extra.alpha }, 0.1);
  const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
  // §4: the evaluation trials and random ones
  const evalScore = mean((['circle', 'diamond'] as const).flatMap((s) => OFFSETS24.map((o) => trialScore(s, dx(s, o), 45))));
  const rs = new RandomState(7), random = { circle: [] as number[], diamond: [] as number[] };
  for (let k = 0; k < 5000; k++) for (const s of ['circle', 'diamond'] as const) random[s].push(trialScore(s, dx(s, rs.uniformRandom(-50, 50)), 45));
  // Fig. 3: where along the starting offsets performance dips
  const fine = Array.from({ length: 201 }, (_, k) => -50 + k / 2);
  const dips = (s: 'circle' | 'diamond') => fine.filter((o) => trialScore(s, dx(s, o), 45) < 0.5);
  // Fig. 6: mean catch performance (1 − d) over the 24 offsets as the shape goes from circle to diamond
  const alphas = Array.from({ length: 21 }, (_, k) => k / 20);
  const catchAt = alphas.map((alpha) => r4(mean(OFFSETS24.map((o) => trialScore('circle', dx('hybrid', o, { alpha }), 45)))));
  const boundary = (() => { for (let k = 1; k < alphas.length; k++) if (catchAt[k - 1] >= 0.5 && catchAt[k] < 0.5) return r4(alphas[k - 1] + (0.05 * (catchAt[k - 1] - 0.5)) / (catchAt[k - 1] - catchAt[k])); return null; })();
  // Fig. 7: is it width? Circles as wide as a diamond, and diamonds as wide as a circle
  const wide = Math.SQRT2 * 30;
  const width = {
    circleAtDiamondWidth: r4(mean(OFFSETS24.map((o) => trialScore('circle', dx('circle', o, { size: wide }), 45)))),
    diamondAtCircleWidth: r4(mean(OFFSETS24.map((o) => trialScore('circle', dx('diamond', o, { size: 30 / Math.SQRT2 }), 45)))),
  };
  // §7.1: neuronal inertia. Interneurons made twice as fast, and half as fast
  const scaled = (k: number) => { const n2 = CTRNN.fromParams({ ...c, taus: c.taus.map((t, i) => (i >= 7 && i <= 11 ? t * k : t)) }); return r4(mean((['circle', 'diamond'] as const).flatMap((s) => OFFSETS24.map((o) => trialScore(s, dx(s, o, {}, n2), 45))))); };
  // Plate 1: the steady-state field. Share of in-view positions near the midline (|x| < 10) where the agent would stand still
  const still = (shape: ObjectShape) => { const f = velocityField(c, shape, 56, 40, 70); let n = 0, z = 0, multi = 0, all = 0; f.vx.forEach((v, i) => { if (!f.visible[i]) return; all++; if (f.multi[i]) multi++; if (Math.abs(f.xs[i % 56]) < 10) { n++; if (Math.abs(v) < 0.05) z++; } }); return { stillNearMidline: r4(z / n), multistable: r4(multi / all) }; };
  // Midline crossings on circle trials (the paper's agent scans across the object several times)
  const crossings = mean(OFFSETS24.map((o) => { let n = 0, last = 0; runTrial(ns, { shape: 'circle', offset: o, vy: -3, size: 30 }, 0.1, (a, ob) => { const s = Math.sign(ob.cx - a.cx); if (s && last && s !== last) n++; if (s) last = s; }); return n; }));
  return {
    eval24: r4(evalScore), random: { circle: r4(mean(random.circle)), diamond: r4(mean(random.diamond)), both: r4(mean([...random.circle, ...random.diamond])) },
    dips: { circle: dips('circle').length / 2, diamond: dips('diamond').length / 2, circleAt: dips('circle').slice(0, 12) },
    catchByAlpha: catchAt, boundary, width, tausHalf: scaled(0.5), tausDouble: scaled(2), rest: restingDrifts(c),
    field: { circle: still('circle'), diamond: still('diamond') }, crossings: r4(crossings),
  };
}

for (const l of lines) {
  if (!l.genome || (want.length && !want.includes(l.seed))) continue;
  const ranges = { ...defaultVisualRanges, ...(l.sensorBias ? { sensorBias: l.sensorBias } : {}) };
  console.log(JSON.stringify({ seed: l.seed, fitness: l.fitness, ...report(decodeVisual(l.genome, true, ranges)) }));
}
