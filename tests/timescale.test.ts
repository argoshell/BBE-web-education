// Perceptual crossing at different timescales, against the authors' C++ (fixtures: native/harness/timescale_fixtures.cpp).
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/timescale.json';
import { decodeTs, runTs, timescaleRun, tsFitness, tsSensor, TsWorld, type TsCircuit } from '../src/sim/agents/timescale/body';

const near = (a: number, b: number, tol = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

describe('Evolving_Interaction port', () => {
  fixture.genomes.forEach((g, k) => {
    const c = decodeTs(g.genes);
    it(`genome ${k}: decodes and moves as the original does`, () => {
      [...c.taus, ...c.biases, ...c.w, ...c.sensorW].forEach((v, i) => near(v, g.phenotype[i], 1e-14));
      const w = new TsWorld(c, [100, 200]);
      let n = 0;
      for (let t = 0; t < 800; t += 0.01, n++) {
        w.step(0.01);
        if (n % 1000 !== 999) continue;
        const i = (n - 999) / 1000;
        near(w.pos[0], g.x1[i]); near(w.pos[1], g.x2[i]); near(w.y[2], g.y3[i]);
      }
      expect(Math.floor(n / 1000)).toBe(g.x1.length);
    });
    it(`genome ${k}: scores the same with a partner at other speeds`, () => {
      fixture.steps.forEach((h, i) => near(timescaleRun(c, h / 0.01).score, g.timescale[i], 1e-8));
    });
  });
  it('gives the original fitness', () => { near(tsFitness(decodeTs(fixture.genomes[0].genes)), fixture.genomes[0].fitness!, 1e-8); }, 60000);
});

// What a run reports besides its score, on hand-built agents. With no connections and no sensor weights a circuit's
// states stay 0, its outputs are σ(θ), and it moves at a constant 2 (σ(θ2) − σ(θ1)) (the second agent the other way).
describe('a run of the two agents: touches and crossings', () => {
  const still: TsCircuit = { taus: Float64Array.of(1, 1, 1), biases: Float64Array.of(0, 0, 0), w: new Float64Array(9), sensorW: new Float64Array(3) };
  // σ(ln 3) = 3/4 and σ(−ln 3) = 1/4: speed 2 (3/4 − 1/4) = 1, forward (toward larger positions for the first agent)
  const forward: TsCircuit = { ...still, biases: Float64Array.of(-Math.log(3), Math.log(3), 0) };
  const backward: TsCircuit = { ...still, biases: Float64Array.of(Math.log(3), -Math.log(3), 0) };
  // A step of 1/4 is exact in binary: with T = 2 and the score counted after 1, the scored steps are those starting at
  // 1.25, 1.5 and 1.75, three steps or 0.75 time units
  const short = { dt: 0.25, T: 2, from: 1 };
  const none = { partner: 0, shadow: 0, object: 0 };

  it('counts the time each sensor reads over a half, by what is nearest: the partner, its shadow, or the fixed object', () => {
    // Half a unit apart: the sensor reads 1 / (1 + e^(8 (0.5 − 1))) = 0.982 from the partner, for both
    expect(tsSensor(0.5)).toBeCloseTo(1 / (1 + Math.exp(-4)), 12);
    const together = runTs(still, [100, 100.5], short);
    expect(together.touches).toEqual([{ ...none, partner: 0.75 }, { ...none, partner: 0.75 }]);
    // Distances under 2 count as 2: the best score, 1
    expect(together.score).toBe(1);
    expect(together.crossings).toBe(0);

    // Each beside its own fixed object (the first agent's is at 450, the second's at 150), far from each other:
    // 450.5 and 150.25 are 300.25 apart, 299.75 the short way round the ring of 600
    const objects = runTs(still, [450.5, 150.25], short);
    expect(objects.touches).toEqual([{ ...none, object: 0.75 }, { ...none, object: 0.75 }]);
    expect(objects.score).toBeCloseTo(1 - (299.75 - 2) / 298, 12);
    // Without the objects neither feels anything
    expect(runTs(still, [450.5, 150.25], { ...short, noObject: true }).touches).toEqual([none, none]);

    // The first agent half a unit from the second's shadow (48 further round the ring: 100 + 48 = 148). The second is
    // 48.5 from the first, 96.5 from its shadow and 50 from its own object: it feels nothing
    const shadow = runTs(still, [148.5, 100], short);
    expect(shadow.touches).toEqual([{ ...none, shadow: 0.75 }, none]);
    expect(shadow.score).toBeCloseTo(1 - (48.5 - 2) / 298, 12);
    expect(runTs(still, [148.5, 100], { ...short, noShadow: true }).touches).toEqual([none, none]);

    // Only the scored part counts: the whole run when scoring starts before the first step's time is passed
    expect(runTs(still, [100, 100.5], { ...short, from: -1 }).touches[0].partner).toBe(2);
    // A reading of exactly a half (distance 1) is not a touch
    expect(tsSensor(1)).toBe(0.5);
    expect(runTs(still, [100, 101], short).touches).toEqual([none, none]);
  });

  it('counts a crossing each time one agent passes the other, either way round, in the scored part only', () => {
    const alone = { dt: 0.25, T: 40, noShadow: true, noObject: true };
    // The first agent moves 0.25 a step from 290.1 toward a partner standing at 300: it is at 299.85 after 39 steps and
    // at 300.1 after 40, the step that starts at 9.75
    expect(runTs([forward, still], [290.1, 300], { ...alone, from: 5 }).crossings).toBe(1);
    expect(runTs([forward, still], [290.1, 300], { ...alone, from: 9.5 }).crossings).toBe(1);
    // ...which is not counted when scoring starts at or after that step
    expect(runTs([forward, still], [290.1, 300], { ...alone, from: 9.75 }).crossings).toBe(0);
    expect(runTs([forward, still], [290.1, 300], { ...alone, from: 20 }).crossings).toBe(0);
    // From above, going down past it
    expect(runTs([backward, still], [309.9, 300], { ...alone, from: 5 }).crossings).toBe(1);
    // The second agent faces the other way: the same circuit carries it down past a still first agent, or up past it
    expect(runTs([still, forward], [300, 309.9], { ...alone, from: 5 }).crossings).toBe(1);
    expect(runTs([still, backward], [300, 290.1], { ...alone, from: 5 }).crossings).toBe(1);
    // An agent that never reaches the other does not cross it, and two that stand still do not either
    expect(runTs([forward, still], [200, 300], { ...alone, from: 5 }).crossings).toBe(0);
    expect(runTs([still, still], [290.1, 300], { ...alone, from: 5 }).crossings).toBe(0);
    // Two agents approaching head on at 1 each close 0.5 a step and pass once: 9.9 apart, on the 20th step
    expect(runTs([forward, forward], [290.1, 300], { ...alone, from: 2 }).crossings).toBe(1);
    // While they pass, the sensors read over a half for the few steps they are within 1 of each other
    const pass = runTs([forward, still], [290.1, 300], { ...alone, from: 5 });
    // Sensed before each step at distances 0.9, 0.65, 0.4, 0.15, then 0.1, 0.35, 0.6, 0.85 beyond: 8 steps of 0.25
    expect(pass.touches).toEqual([{ ...none, partner: 2 }, { ...none, partner: 2 }]);
  });
});
