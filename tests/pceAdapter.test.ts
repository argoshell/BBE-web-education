// The perceptual crossing lab agent (src/sim/agents/pce/index.ts) against the original PCE Simulation Toolkit's
// numbers (tests/fixtures/pce.json, made by native/harness/pce_harness.py): the adapter's fitness, genome decoding and
// recorded channels must say what the toolkit's own runs say.
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/pce.json';
import { decodePce, genomeSize, STEPS, type PceAgentParams } from '../src/sim/agents/pce/body';
import { pceAgent, pceFitness, pceTrialScores, simulatePce, trialSetup, type PceEvoConfig, type PceMode, type PceState } from '../src/sim/agents/pce';

type Case = { neurons: number; genotypes: number[][]; performances: number[]; performance: number; perf_no_shadow: number[]; records: Record<string, { pos: number[][]; signal: number[][]; states: number[][][]; motors: number[][][] }> };
const F = fixture as unknown as { positions: number[][]; objects: number[][]; cases: Record<string, Case> };
const MODE: Record<string, PceMode> = { cs1_3n: 'clones', cs1_4n: 'clones', cs2_1n: 'pair' };
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const stateOf = (c: Case, mode: PceMode, trial = 0, noShadow = false): PceState =>
  ({ mode, agents: c.genotypes.map((g) => decodePce(g, c.neurons)) as [PceAgentParams, PceAgentParams], trial, noShadow });

describe('perceptual crossing agent module: fitness', () => {
  it('the trial setups are the toolkit\'s 30 (sim_seed 0)', () => {
    for (let t = 0; t < 30; t++) { expect(trialSetup(t).pos).toEqual(F.positions[t]); expect(trialSetup(t).obj).toEqual(F.objects[t]); }
  });

  for (const [key, c] of Object.entries(F.cases)) {
    const mode = MODE[key];

    it(`${key}: 'min' is the toolkit's fitness (the worst trial), 'mean' the average over the trials used`, () => {
      const s = stateOf(c, mode);
      // The 30 trial scores of the original differ (so a swapped aggregate cannot pass): min and mean are apart
      expect(mean(c.performances) - c.performance).toBeGreaterThan(0.01);
      pceTrialScores(s).forEach((v, t) => expect(v).toBeCloseTo(c.performances[t], 8));
      expect(pceFitness(s, { aggregate: 'min', trials: 30 })).toBeCloseTo(c.performance, 8);
      expect(pceFitness(s, { aggregate: 'mean', trials: 30 })).toBeCloseTo(mean(c.performances), 8);
      // Only the first `trials` setups count
      const first = c.performances.slice(0, 7);
      expect(pceTrialScores(s, 7)).toHaveLength(7);
      expect(pceFitness(s, { aggregate: 'min', trials: 7 })).toBeCloseTo(Math.min(...first), 8);
      expect(pceFitness(s, { aggregate: 'mean', trials: 7 })).toBeCloseTo(mean(first), 8);
    });

    it(`${key}: evaluate(genome) is the fitness of the decoded agents, with the genome laid out agent by agent`, () => {
      const e: PceEvoConfig = { mode, neurons: c.neurons, aggregate: 'min', trials: 30, noShadow: false };
      const size = genomeSize(c.neurons);
      expect(pceAgent.genomeSize(e)).toBe(mode === 'clones' ? size : 2 * size);
      const genome = Float64Array.from(mode === 'clones' ? c.genotypes[0] : [...c.genotypes[0], ...c.genotypes[1]]);
      const decoded = pceAgent.decode(genome, e);
      expect(decoded.agents[0]).toEqual(decodePce(c.genotypes[0], c.neurons));
      expect(decoded.agents[1]).toEqual(decodePce(c.genotypes[1], c.neurons));
      expect(decoded.noShadow).toBe(false);
      // The toolkit's own performance of this genotype: the minimum over its 30 trials
      expect(pceAgent.evaluate(genome, e, null as never)).toBeCloseTo(c.performance, 8);
      expect(pceAgent.evaluate(genome, { ...e, aggregate: 'mean' }, null as never)).toBeCloseTo(mean(c.performances), 8);
      // The default configuration for evolution uses the toolkit's fitness
      expect(pceAgent.defaultEvoConfig(decoded)).toEqual(e);
    });
  }

  it('the no-shadow switch reaches the trials (3-neuron clones: every trial as the original without shadows)', () => {
    const c = F.cases.cs1_3n, s = stateOf(c, 'clones', 0, true);
    // With and without shadows the original's worst trials are far apart
    expect(c.performance - Math.min(...c.perf_no_shadow)).toBeGreaterThan(0.2);
    pceTrialScores(s).forEach((v, t) => expect(v).toBeCloseTo(c.perf_no_shadow[t], 8));
    expect(pceFitness(s, { aggregate: 'min', trials: 30 })).toBeCloseTo(Math.min(...c.perf_no_shadow), 8);
    const e: PceEvoConfig = { mode: 'clones', neurons: 3, aggregate: 'min', trials: 30, noShadow: true };
    expect(pceAgent.evaluate(Float64Array.from(c.genotypes[0]), e, null as never)).toBeCloseTo(Math.min(...c.perf_no_shadow), 8);
  });
});

describe('perceptual crossing agent module: the recording', () => {
  const RING = 300, WIDTH = 4, DELTA = 75;
  /** Distance along a ring of length 300, written out here (not the module's helper). */
  const ring = (a: number, b: number) => { const d = Math.abs(a - b) % RING; return d > RING / 2 ? RING - d : d; };
  const sig = (x: number) => 1 / (1 + Math.exp(-x));

  for (const [key, c] of Object.entries(F.cases)) {
    for (const trial of [0, 22]) {
      it(`${key}, trial ${trial + 1}: positions, touches, neural states and motors are the original's; the derived channels follow from them`, () => {
        const s = stateOf(c, MODE[key], trial), rec = simulatePce(s), ch = rec.channels, fx = c.records[String(trial)];
        expect(rec.t).toHaveLength(STEPS);
        expect(rec.t[0]).toBe(0);
        expect(rec.summary.score).toBeCloseTo(c.performances[trial], 8);
        // The toolkit records every tenth step: positions, signals and states before the step, motors after it. A
        // sample here holds the positions before step k and the neural state after it, so the states before step k
        // are those of sample k - 1 (and 0 before the first step).
        for (let j = 0; j < fx.pos.length; j++) {
          const k = 10 * j;
          for (const a of [0, 1]) {
            expect(ch[`x${a + 1}`][k]).toBeCloseTo(fx.pos[j][a], 9);
            expect(ch[`sig${a + 1}`][k]).toBe(fx.signal[j][a]);
            expect(ch[`a${a + 1}mL`][k]).toBeCloseTo(fx.motors[j][a][0], 9);
            expect(ch[`a${a + 1}mR`][k]).toBeCloseTo(fx.motors[j][a][1], 9);
            for (let i = 0; i < c.neurons; i++) expect(k ? ch[`a${a + 1}y${i + 1}`][k - 1] : 0).toBeCloseTo(fx.states[j][a][i], 9);
          }
        }
        // Every sample: what the other channels must be given positions, motors and states
        const obj = F.objects[trial];
        for (let k = 0; k < STEPS; k++) {
          const x = [ch.x1[k], ch.x2[k]];
          expect(ch.dist[k]).toBeCloseTo(ring(x[0], x[1]), 9);
          expect(ch.ob1[k]).toBe(obj[0]); expect(ch.ob2[k]).toBe(obj[1]);
          for (const a of [0, 1]) {
            const n = a + 1, o = 1 - a, p = s.agents[a];
            // The shadow trails its agent by 75
            const sh = ch[`sh${n}`][k];
            expect(sh).toBeGreaterThanOrEqual(0); expect(sh).toBeLessThan(RING);
            expect(((x[a] - sh) % RING + RING) % RING).toBeCloseTo(DELTA, 9);
            // Velocity: the displacement of this step, right motor minus left, reversed for the agent facing out (the first)
            const v = ch[`v${n}`][k], drive = ch[`a${n}mR`][k] - ch[`a${n}mL`][k];
            expect(v).toBeCloseTo(a === 0 ? -drive : drive, 9);
            if (k + 1 < STEPS) expect(ring(x[a] + v, ch[`x${n}`][k + 1])).toBeLessThan(1e-9);
            // What is touched: the partner first, then its shadow, then the agent's own object; the sensor is on for any
            const touching = ring(x[a], x[o]) <= WIDTH ? 1 : ring(x[a], x[o] - DELTA) <= WIDTH ? 2 : ring(x[a], obj[a]) <= WIDTH ? 3 : 0;
            expect(ch[`src${n}`][k]).toBe(touching);
            expect(ch[`sig${n}`][k]).toBe(touching ? 1 : 0);
            for (let i = 0; i < c.neurons; i++) {
              expect(ch[`a${n}I${i + 1}`][k]).toBeCloseTo(p.sensorGain * sig(ch[`sig${n}`][k] + p.sensorBias) * p.sensorWeights[i], 9);
              expect(ch[`a${n}o${i + 1}`][k]).toBeCloseTo(sig(ch[`a${n}y${i + 1}`][k] + p.bias), 9);
            }
          }
        }
      });
    }
  }
});
