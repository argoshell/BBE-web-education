// Perceptual crossing at different timescales, against the authors' C++ (fixtures: native/harness/timescale_fixtures.cpp).
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/timescale.json';
import { decodeTs, timescaleRun, tsFitness, TsWorld } from '../src/sim/agents/timescale/body';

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
