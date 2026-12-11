// The perceptual crossing port against the original PCE Simulation Toolkit (fixtures: native/harness/pce_harness.py).
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/pce.json';
import { decodePce, genomeSize, PceWorld, runPce, type PceAgentParams } from '../src/sim/agents/pce/body';

type Case = { neurons: number; genotypes: number[][]; phenotypes: Record<string, number[] | number[][]>[]; performances: number[]; performance: number; perf_no_shadow: number[]; records: Record<string, { pos: number[][]; signal: number[][]; states: number[][][]; motors: number[][][] }> };
const F = fixture as unknown as { positions: number[][]; objects: number[][]; cases: Record<string, Case> };

describe('perceptual crossing port', () => {
  for (const [key, c] of Object.entries(F.cases)) {
    const params = c.genotypes.map((g) => decodePce(g, c.neurons)) as [PceAgentParams, PceAgentParams];

    it(`${key}: decodes the genotype as the toolkit does`, () => {
      expect(c.genotypes[0].length).toBe(genomeSize(c.neurons));
      const ph = c.phenotypes[0], p = params[0];
      expect(p.sensorGain).toBeCloseTo((ph.sensor_gains as number[])[0], 12);
      expect(p.tau).toBeCloseTo((ph.neural_taus as number[])[0], 12);
      expect(p.weights).toEqual((ph.neural_weights as number[][]).flat().map((v) => expect.closeTo(v, 12)));
      expect(p.motorWeights).toEqual((ph.motor_weights as number[][]).flat().map((v) => expect.closeTo(v, 12)));
    });

    it(`${key}: trajectories, signals and neural states match the original (trials 1 and 23)`, () => {
      for (const t of ['0', '22']) {
        const rec = c.records[t], ti = Number(t);
        // The toolkit records every tenth step: positions, signals and states before the step, motors after it
        const w = new PceWorld(params, F.positions[ti] as [number, number], F.objects[ti] as [number, number]);
        for (let s = 0; s < 2000; s++) {
          const before = w.agents.map((a) => Array.from(a.states));
          const pos = w.step();
          if (s % 10) continue;
          const k = s / 10;
          for (const a of [0, 1]) {
            expect(pos[a]).toBeCloseTo(rec.pos[k][a], 9);
            expect(w.signal[a]).toBe(rec.signal[k][a]);
            before[a].forEach((y, i) => expect(y).toBeCloseTo(rec.states[k][a][i], 9));
            w.agents[a].motors.forEach((m, i) => expect(m).toBeCloseTo(rec.motors[k][a][i], 9));
          }
        }
      }
    });

    it(`${key}: the score on all 30 trials matches, with and without shadows (min ${c.performance.toFixed(4)})`, () => {
      const scores = F.positions.map((p, t) => runPce(params, p as [number, number], F.objects[t] as [number, number]).score);
      scores.forEach((s, t) => expect(s).toBeCloseTo(c.performances[t], 8));
      expect(Math.min(...scores)).toBeCloseTo(c.performance, 8);
      // Without shadows, 3 of the 90 trials (all for the 4-neuron pair) drift apart by less than 0.001: a sensor right at
      // its overlap threshold, where Math.exp and numpy's expit can differ by one ulp, flips one step earlier or later
      F.positions.forEach((p, t) => expect(runPce(params, p as [number, number], F.objects[t] as [number, number], { noShadow: true }).score).toBeCloseTo(c.perf_no_shadow[t], 3));
    });
  }
});

describe('Finding each other (explorable claims)', () => {
  it('touches: with a live partner, nearly all touching time is on the partner; the shadow hardly ever', async () => {
    const { pair, touchShares } = await import('../src/sim/agents/pce/explore');
    const s3 = touchShares(pair('cs1_3n')), s4 = touchShares(pair('cs1_4n')), s1 = touchShares(pair('cs2_1n'));
    expect(s3.agent).toBeGreaterThan(0.96); expect(s1.agent).toBeGreaterThan(0.98);
    expect(s4.object).toBeCloseTo(0.143, 2);
    for (const s of [s1, s3, s4]) expect(s.shadow).toBeLessThan(0.02);
  });

  it('ghost: a recording, started elsewhere, loses the live agent (1-neuron pair to chance) while live partners still meet', async () => {
    const { ghostTest, ghostTouches, pair } = await import('../src/sim/agents/pce/explore');
    const g0 = ghostTest(pair('cs2_1n'), 1, 0), g = ghostTest(pair('cs2_1n'), 1, 40);
    // The job's single pass gives the same numbers as the two separate analyses
    const { ghostCompare } = await import('../src/sim/agents/pce/explore');
    expect(ghostCompare(pair('cs2_1n'), 40)).toEqual({ ...g, touches: ghostTouches(pair('cs2_1n'), 40) });
    expect(g0.ghost).toBeCloseTo(g0.live, 12);
    expect(g.live).toBeGreaterThan(0.95); expect(g.ghost).toBeLessThan(0.5);
    expect(ghostTest(pair('cs1_3n'), 1, 40).ghost).toBeLessThan(0.7);
    const t1 = ghostTouches(pair('cs2_1n'), 40), t3 = ghostTouches(pair('cs1_3n'), 40), t4 = ghostTouches(pair('cs1_4n'), 40);
    expect(t1.ghost.shadow).toBeGreaterThan(0.95);
    expect(Math.abs(t3.ghost.shadow - t3.ghost.agent)).toBeLessThan(0.1);
    expect(t4.ghost.agent).toBeGreaterThan(t4.ghost.shadow);
    for (const t of [t1, t3]) expect(t.live.agent).toBeGreaterThan(0.94);
  });

  it('the complementary 1-neuron pair only works together: each with a copy of itself scores about 0.5', async () => {
    const { pair, scores } = await import('../src/sim/agents/pce/explore');
    const [A, B] = pair('cs2_1n');
    expect(scores([A, B]).mean).toBeGreaterThan(0.95);
    expect(scores([B, A]).mean).toBeGreaterThan(0.95);
    expect(Math.abs(scores([A, A]).mean - 0.5)).toBeLessThan(0.05);
    expect(Math.abs(scores([B, B]).mean - 0.5)).toBeLessThan(0.05);
  });
});
