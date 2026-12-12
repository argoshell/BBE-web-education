// The genetic algorithm of Di Paolo (2000) §4.3, as far as the paper specifies it:
//
//   "A population of 60 robots is evolved using a steady-state, rank-based genetic algorithm with elitism. ... A
//   global mutation operator is used (Beer, 1996, Di Paolo, 2000) which adds a small random vector to the real-valued
//   genotype each time a mutation occurs. Individual components are not changed if the new value is not within [0,1].
//   The rules of plastic change are encoded in an integer genotype of length 64 with three possibles alleles per loci
//   corresponding to each rule (point mutation is used). The overall mutation rate is chosen so as to have a
//   probability of no mutation of about 70%. Uniform recombination is also used."
//
// Everything else here is a choice (listed in docs/PLAN.md):
//  - Steady state: one generation is `populationSize` births. Each birth picks two parents by linear ranking, makes
//    one child (uniform recombination with probability `crossoverProbability`, otherwise a copy of the first parent;
//    then mutation), evaluates it once, and puts it in the place of an individual picked by inverse linear ranking
//    (the worse, the more likely) among all but the best `elite` individuals. An individual keeps the fitness it was
//    born with (fitness is noisy; nothing is re-evaluated).
//  - To evaluate in parallel, `batch` children are bred from the same population before any of them is inserted.
//    The batch size is part of the configuration, so a run does not depend on the number of workers.
//  - Vector mutation as in Beer (1996): a uniformly random direction with a Gaussian magnitude (standard deviation
//    `mutationSigma` in genotype units), applied with probability `vectorMutationProbability`; point mutation
//    replaces a rule by one of the other rules with probability `ruleMutationRate` per locus. The defaults give each
//    kind a probability sqrt(0.7) of doing nothing, so 70% of children are unmutated.
//  - Rules: the paper lists four (R0-R3, "an integer in the range [0,3]") but says "three possible alleles";
//    `alleles` = 4 uses all four (a point mutation then has three other alleles to choose from), 3 leaves R3 out.

import { RandomState, type RandomStateSnapshot } from '../../core/random';
import { randomGenotype, RULE_GENES, type Genotype } from './genome';
import { drawSeed, type FitnessResult } from './model';

export interface GAConfig {
  populationSize: number;
  batch: number;
  /** Linear ranking: expected share of the best relative to the average (1 = no selection, 2 = the worst never). */
  selectionBias: number;
  crossoverProbability: number;
  vectorMutationProbability: number;
  mutationSigma: number;
  ruleMutationRate: number;
  alleles: number;
  /** Number of top-ranked individuals that are never replaced. */
  elite: number;
  /**
   * Existing individuals re-evaluated with each batch of births (0: none, the default). A re-evaluated individual's
   * fitness becomes the mean over all its evaluations, so lucky scores do not keep an individual on top.
   */
  reevaluate?: number;
  seed: number;
}

export const NO_MUTATION = 0.7;

export const defaultGA: GAConfig = {
  populationSize: 60,
  batch: 5,
  selectionBias: 2,
  crossoverProbability: 0.5,
  vectorMutationProbability: 1 - Math.sqrt(NO_MUTATION),
  mutationSigma: 0.5,
  ruleMutationRate: 1 - Math.pow(NO_MUTATION, 1 / (2 * RULE_GENES)),
  alleles: 4,
  elite: 1,
  seed: 1,
};

export interface Individual extends Genotype {
  id: number;
  /** Birth number (0 .. populationSize - 1 for the initial population). */
  born: number;
  parents: [number, number];
  fit: FitnessResult;
  /** Number of evaluations averaged into `fit` (absent: 1). */
  evals?: number;
}

export interface GenRecord {
  gen: number;
  best: number;
  mean: number;
  /** Terms of the best individual. */
  fd: number;
  fp: number;
  fh: number;
}

export interface EvalJob extends Genotype {
  /** Seed of the RandomState that robotFitness draws the evaluation seeds from. */
  seed: number;
}
export type GAEvaluator = (jobs: EvalJob[]) => Promise<FitnessResult[]>;

export interface GASnapshot {
  config: GAConfig;
  births: number;
  nextId: number;
  rs: RandomStateSnapshot;
  population: Individual[];
  history: GenRecord[];
}

/** Index drawn by linear ranking among n ranks (0 = best): P(i) = (bias - 2 (bias - 1) i / (n - 1)) / n. */
export function linearRankPick(u: number, n: number, bias: number): number {
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc += (bias - (2 * (bias - 1) * i) / Math.max(1, n - 1)) / n;
    if (u < acc) return i;
  }
  return n - 1;
}

/** Uniform recombination: each gene from either parent with probability 1/2. */
export function recombine(a: Genotype, b: Genotype, rs: RandomState): Genotype {
  return {
    real: a.real.map((x, k) => (rs.ran1() < 0.5 ? x : b.real[k])),
    rules: a.rules.map((x, k) => (rs.ran1() < 0.5 ? x : b.rules[k])),
  };
}

/** Add a random vector to the real genes; a component whose new value would leave [0, 1] is not changed. */
export function vectorMutate(real: number[], sigma: number, rs: RandomState): void {
  const v = new Float64Array(real.length);
  rs.randomUnitVector(v);
  const m = rs.gaussianRandom(0, sigma * sigma);
  for (let k = 0; k < real.length; k++) {
    const x = real[k] + m * v[k];
    if (x >= 0 && x <= 1) real[k] = x;
  }
}

/** Point mutation of the rule genes: with probability `rate` per locus, one of the other alleles. */
export function ruleMutate(rules: number[], rate: number, alleles: number, rs: RandomState): void {
  for (let k = 0; k < rules.length; k++)
    if (rs.ran1() < rate) rules[k] = (rules[k] + 1 + Math.min(alleles - 2, Math.floor(rs.ran1() * (alleles - 1)))) % alleles;
}

export class PhotoGA {
  readonly config: GAConfig;
  population: Individual[] = [];
  history: GenRecord[] = [];
  births = 0;
  private nextId = 0;
  private rs: RandomState;
  private readonly evaluate: GAEvaluator;

  private constructor(config: GAConfig, evaluate: GAEvaluator) {
    this.config = config;
    this.evaluate = evaluate;
    this.rs = new RandomState(config.seed);
  }

  /** A new run: a random population, evaluated. */
  static async create(config: GAConfig, evaluate: GAEvaluator): Promise<PhotoGA> {
    const ga = new PhotoGA(config, evaluate);
    const jobs: EvalJob[] = [];
    for (let k = 0; k < config.populationSize; k++) jobs.push({ ...randomGenotype(ga.rs, config.alleles), seed: drawSeed(ga.rs) });
    const fits = await evaluate(jobs);
    ga.population = jobs.map((j, k) => ({ real: j.real, rules: j.rules, id: ga.nextId++, born: k, parents: [-1, -1], fit: fits[k] }));
    ga.record();
    return ga;
  }

  static restore(s: GASnapshot, evaluate: GAEvaluator): PhotoGA {
    const ga = new PhotoGA(s.config, evaluate);
    ga.rs = RandomState.fromSnapshot(s.rs);
    ga.births = s.births;
    ga.nextId = s.nextId;
    ga.population = structuredClone(s.population);
    ga.history = structuredClone(s.history);
    return ga;
  }

  snapshot(): GASnapshot {
    return { config: this.config, births: this.births, nextId: this.nextId, rs: this.rs.snapshot(), population: structuredClone(this.population), history: structuredClone(this.history) };
  }

  get generation(): number {
    return Math.floor(this.births / this.config.populationSize);
  }

  /** Population indices from best to worst (ties: the older individual first). */
  private order(): number[] {
    const p = this.population;
    return p.map((_, k) => k).sort((a, b) => p[b].fit.fitness - p[a].fit.fitness || p[a].id - p[b].id);
  }

  /** Individuals from best to worst. */
  ranked(): Individual[] {
    return this.order().map((k) => this.population[k]);
  }

  private record(): void {
    const r = this.ranked();
    const mean = r.reduce((s, x) => s + x.fit.fitness, 0) / r.length;
    this.history.push({ gen: this.generation, best: r[0].fit.fitness, mean, fd: r[0].fit.fd, fp: r[0].fit.fp, fh: r[0].fit.fh });
  }

  private breed(order: number[]): EvalJob & { parents: [number, number] } {
    const c = this.config, rs = this.rs, n = order.length;
    const a = this.population[order[linearRankPick(rs.ran1(), n, c.selectionBias)]];
    const b = this.population[order[linearRankPick(rs.ran1(), n, c.selectionBias)]];
    const child: Genotype = rs.ran1() < c.crossoverProbability ? recombine(a, b, rs) : { real: a.real.slice(), rules: a.rules.slice() };
    if (rs.ran1() < c.vectorMutationProbability) vectorMutate(child.real, c.mutationSigma, rs);
    ruleMutate(child.rules, c.ruleMutationRate, c.alleles, rs);
    return { ...child, seed: drawSeed(rs), parents: [a.id, b.id] };
  }

  /** `batch` births (fewer at the end of a generation). */
  private async birthBatch(count: number): Promise<void> {
    const c = this.config, order = this.order();
    const kids = Array.from({ length: count }, () => this.breed(order));
    // Re-evaluations (if configured) go in the same call as the children
    const again: number[] = [];
    for (let k = 0; k < (c.reevaluate ?? 0); k++) again.push(Math.floor(this.rs.ran1() * this.population.length));
    const againJobs = again.map((i) => ({ real: this.population[i].real, rules: this.population[i].rules, seed: drawSeed(this.rs) }));
    const all = await this.evaluate([...kids.map((k) => ({ real: k.real, rules: k.rules, seed: k.seed })), ...againJobs]);
    const fits = all.slice(0, kids.length);
    again.forEach((i, j) => {
      const ind = this.population[i], n = ind.evals ?? 1, r = all[kids.length + j];
      const avg = (a: number, b: number) => (a * n + b) / (n + 1);
      ind.fit = { ...ind.fit, fitness: avg(ind.fit.fitness, r.fitness), fd: avg(ind.fit.fd, r.fd), fp: avg(ind.fit.fp, r.fp), fh: avg(ind.fit.fh, r.fh) };
      ind.evals = n + 1;
    });
    for (let k = 0; k < kids.length; k++) {
      // Replace an individual picked by inverse rank; the best `elite` are never replaced
      const now = this.order(), n = now.length;
      let victim = n - 1;
      for (let tries = 0; tries < 100; tries++) {
        victim = n - 1 - linearRankPick(this.rs.ran1(), n, c.selectionBias);
        if (victim >= c.elite) break;
      }
      if (victim < c.elite) victim = n - 1;
      this.population[now[victim]] = { real: kids[k].real, rules: kids[k].rules, id: this.nextId++, born: c.populationSize + this.births, parents: kids[k].parents, fit: fits[k] };
      this.births++;
    }
  }

  /** One generation: populationSize births. */
  async runGeneration(): Promise<GenRecord> {
    const c = this.config;
    let left = c.populationSize - (this.births % c.populationSize);
    while (left > 0) {
      const count = Math.min(c.batch, left);
      await this.birthBatch(count);
      left -= count;
    }
    this.record();
    return this.history[this.history.length - 1];
  }
}
