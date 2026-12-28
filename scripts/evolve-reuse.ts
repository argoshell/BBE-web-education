// Evolves networks that swing up a pendulum, balance a pole and walk on one leg (src/sim/agents/minimal/reuse.ts), after
// Benson, Candadai & Izquierdo (2020): one seed per call, printing one JSON line.
//   npx tsx scripts/evolve-reuse.ts <seed> [tournaments = 50000]
// A steady-state "microbial" genetic algorithm (Harvey 2009): pick two of a population of 50, copy about half of the
// winner's genes into the loser, change every gene of the loser a little, score it again. Fitness is the product of the
// three tasks' scores over 9 starts each, as in the paper.

import { RandomState } from '../src/sim/core/random';
import { decodeReuse, reuseStarts, REUSE_GENES, REUSE_TASKS, taskScore } from '../src/sim/agents/minimal/reuse';

const seed = Number(process.argv[2]), tournaments = Number(process.argv[3] ?? 50000);
const POP = 50, CROSS = 0.5, MUTATION_SD = 0.05;
const starts = REUSE_TASKS.map((t) => reuseStarts(t, 3)), rs = new RandomState(seed);

function fitness(g: ArrayLike<number>): number {
  const net = decodeReuse(g);
  let f = 1;
  // The leg's trials are by far the longest: skip them when the others already score nothing
  for (let t = 0; t < 3 && f > 0; t++) f *= taskScore(net, REUSE_TASKS[t], starts[t]);
  return f;
}

const t0 = Date.now();
const pop = Array.from({ length: POP }, () => Float64Array.from({ length: REUSE_GENES }, () => rs.uniformRandom(-1, 1)));
const fit = pop.map(fitness);
for (let k = 0; k < tournaments; k++) {
  const a = rs.uniformRandomInteger(0, POP - 1), b = (a + rs.uniformRandomInteger(1, POP - 1)) % POP;
  const [win, lose] = fit[a] > fit[b] ? [a, b] : [b, a], g = pop[lose], w = pop[win];
  for (let i = 0; i < REUSE_GENES; i++) {
    if (rs.uniformRandom(0, 1) < CROSS) g[i] = w[i];
    g[i] += rs.gaussianRandom(0, MUTATION_SD * MUTATION_SD);
  }
  fit[lose] = fitness(g);
}
const best = fit.indexOf(Math.max(...fit)), genes = Array.from(pop[best], (v) => Number(v.toFixed(5))), net = decodeReuse(genes);
// Scored again from 100 starts a task (400 for the pole, whose cart also starts off center)
const scores = fit[best] > 0.7 ? REUSE_TASKS.map((t) => Number(taskScore(net, t, reuseStarts(t, 10, true)).toFixed(5))) : null;
console.log(JSON.stringify({ seed, best: Number(fit[best].toFixed(5)), scores, seconds: Math.round((Date.now() - t0) / 1000), genes: scores ? genes : undefined }));
