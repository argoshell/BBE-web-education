// The evolved circuits shipped in src/sim/agents/ultrastable/evolved.json (Izquierdo, Aguilera & Beer 2013):
// each scores what its entry records, and each does what the paper reports for its condition. The circuits read
// off the paper's own figures are checked in ultrastable.test.ts.

import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import {
  ADAPT_RADIUS, cycleSequence, defaultTrial, gainsAt, runTrial, stage1Fitness, stage2Fitness, transitionTable, ultrastableAgent,
} from '../src/sim/agents/ultrastable';
import { basinGrid, basinsCrossed, constrainedInputs, equilibriaAt, limitCycleAt, readaptationTimes, stableEquilibria } from '../src/sim/agents/ultrastable/analysis';
import { evolvedPresets, presetCircuits, ultrastablePresets } from '../src/sim/agents/ultrastable/presets';

const preset = (id: string) => {
  const p = evolvedPresets.find((x) => x.id === id);
  if (!p) throw new Error(`no preset ${id}`);
  return p;
};
const long = { ...defaultTrial, envDuration: 1000 }, half = { ...defaultTrial, dt: 0.05 }, rk4 = { ...defaultTrial, method: 'rk4' as const };

describe('ultrastability: evolved presets', () => {
  it('records seed, command and fitness for each, and the fitness is what the circuit scores', () => {
    expect(evolvedPresets.map((p) => p.id).sort()).toEqual(['2c2n', '2c2n-gain', '2c2n-transient', '2c3n']);
    for (const p of evolvedPresets) {
      expect(p.seed, p.id).toBeGreaterThan(0);
      expect(p.command, p.id).toContain(`--seed ${p.seed}`);
      expect(p.command, p.id).toContain(`--size ${p.circuit.circuit.size} --constrained ${p.circuit.constrained} --target ${p.circuit.target}`);
      expect(stage1Fitness(p.circuit), p.id).toBeCloseTo(p.fitness!.stage1, 12);
      expect(stage2Fitness(p.circuit, new RandomState(11), 20, 12), p.id).toBeCloseTo(p.fitness!.stage2!, 12);
      expect(Math.min(...transitionTable(p.circuit, new RandomState(7)).map((r) => r.score)), p.id).toBeCloseTo(p.fitness!.worstTransition!, 12);
    }
    expect(presetCircuits.twoNeuron).toBe(preset('2c2n').circuit);
    expect(presetCircuits.threeNeuron).toBe(preset('2c3n').circuit);
    expect(presetCircuits.gain).toBe(preset('2c2n-gain').circuit);
    expect(presetCircuits.transient).toBe(preset('2c2n-transient').circuit);
    expect(ultrastablePresets).toHaveLength(6);
    expect(ultrastableAgent.presets).toHaveLength(6);
    expect(ultrastableAgent.defaultParams().circuit).toEqual(preset('2c2n').circuit.circuit);
  });

  describe('two neurons, both constrained (the paper\'s 2C2N, Figures 3 to 6)', () => {
    const c = preset('2c2n').circuit;

    it('was evolved with small input weights from the proxy, and has three attractors at rest: none for environment 1', () => {
      for (const w of c.proxyWeights) expect(Math.abs(w)).toBeLessThanOrEqual(0.5);
      const eq = equilibriaAt(c, 0), stable = eq.filter((e) => e.stability === 'stable');
      expect(eq).toHaveLength(5);
      expect(eq.filter((e) => e.stability === 'saddle')).toHaveLength(2);
      // "three equilibrium points in the adapted phase-portrait", each inside the 0.49 radius of its corner
      expect(stable.map((e) => e.region)).toEqual([1, 2, 3]);
      for (const e of stable) expect(e.distances[e.region]).toBeLessThan(0.42);
      expect(stable[0].distances[1]).toBeLessThan(0.12);
      expect(stable[1].distances[2]).toBeLessThan(0.17);
    });

    it('has one unstable equilibrium and a limit cycle through all four regions when unadapted, crossing all three basins', () => {
      const un = equilibriaAt(c, 1);
      expect(un).toHaveLength(1);
      expect(un[0].stability).toBe('unstable');
      const cycle = limitCycleAt(c, 1);
      expect(cycle?.stable).toBe(true);
      expect(cycle!.period).toBeGreaterThan(80);
      expect(cycle!.period).toBeLessThan(100);
      expect(cycle!.regions).toHaveLength(4);
      expect(new Set(cycle!.regions).size).toBe(4);
      for (const d of cycle!.closest) expect(d).toBeLessThan(ADAPT_RADIUS);
      // "a limit cycle in the unadapted phase-portrait that allow them to transit between the basins of attraction"
      expect(new Set(basinsCrossed(c, cycle).regions)).toEqual(new Set([1, 2, 3]));
      expect(limitCycleAt(c, 0)).toBeNull();
    }, 60000);

    it('adapts to three of the four environments in order: fitness "around 75%"', () => {
      const segs = runTrial(c, cycleSequence(2));
      // From rest in environment 1 it circles without settling; 2, 3 and 4 it holds; back in 1 it circles again
      expect(segs.map((s) => s.adaptedAtEnd)).toEqual([false, true, true, true, false]);
      expect(segs[2].readaptTime).toBeLessThan(15);
      expect(segs[3].readaptTime).toBeLessThan(45);
      expect(segs[4].unadaptedCount).toBeGreaterThan(1);
      const f = stage1Fitness(c);
      expect(f).toBeGreaterThan(0.74);
      expect(f).toBeLessThan(0.77);
    });

    it('scores the same at half the step, with RK4, and when environments last five times longer', () => {
      const f = stage1Fitness(c);
      expect(stage1Fitness(c, half)).toBeCloseTo(f, 2);
      expect(stage1Fitness(c, rk4)).toBeCloseTo(f, 2);
      expect(stage1Fitness(c, long)).toBeCloseTo(f, 2);
    });

    it('moves between environments 2, 3 and 4 in any order, and never reaches environment 1', () => {
      const table = transitionTable(c, new RandomState(7));
      expect(table).toHaveLength(12);
      for (const r of table) {
        if (r.to === 0) expect(r.score, `${r.from + 1} to 1`).toBeLessThan(0.05);
        else expect(r.score, `${r.from + 1} to ${r.to + 1}`).toBeGreaterThan(0.95);
      }
      expect(stage2Fitness(c, new RandomState(11), 20, 12)).toBeGreaterThan(0.7);
    });
  });

  describe('two neurons that score high by slow transients (not a circuit the paper describes)', () => {
    const c = preset('2c2n-transient').circuit;

    it('scores 97% on the 200-time-unit cycle, at either step, with attractors in only two regions', () => {
      const f = stage1Fitness(c);
      expect(f).toBeGreaterThan(0.96);
      expect(stage1Fitness(c, half)).toBeCloseTo(f, 2);
      expect(stage1Fitness(c, rk4)).toBeCloseTo(f, 2);
      expect(stableEquilibria(c, 0).map((e) => e.region)).toEqual([1, 2]);
      // and no exploratory limit cycle when unadapted: two more resting states instead
      expect(limitCycleAt(c, 1)).toBeNull();
      expect(stableEquilibria(c, 1).map((e) => e.region)).toEqual([0, 3]);
      // In environments 4 and 1 it is adapted at the end, with the proxy back at rest and no attractor there
      const segs = runTrial(c, cycleSequence(2));
      expect(segs.slice(1).map((s) => s.adaptedAtEnd)).toEqual([true, true, true, true]);
    }, 60000);

    it('fails when environments last longer, and in any other order', () => {
      expect(stage1Fitness(c, long)).toBeLessThan(0.05);
      expect(stage1Fitness(c, { ...defaultTrial, envDuration: 400 })).toBeLessThan(0.5);
      const table = transitionTable(c, new RandomState(7));
      expect(table.filter((r) => r.score > 0.5).length).toBeLessThan(3);
      expect(stage2Fitness(c, new RandomState(11), 20, 12)).toBeLessThan(0.4);
    });
  });

  describe('three neurons, two constrained (the paper\'s 2C3N, Figures 7 to 9)', () => {
    const c = preset('2c3n').circuit;

    it('has an attractor in every region at rest, with the free neuron off in environments 1 and 4 and on in 2 and 3', () => {
      const stable = stableEquilibria(c, 0);
      expect(stable.map((e) => e.region)).toEqual([0, 1, 2, 3]);
      for (const e of stable) expect(e.distances[e.region]).toBeLessThan(0.1);
      // (the pattern of the blue trace in the paper's Figure 7)
      expect(stable.map((e) => e.outputs[2] > 0.5)).toEqual([false, true, true, false]);
      for (const e of stable) expect(Math.min(e.outputs[2], 1 - e.outputs[2])).toBeLessThan(0.06);
    });

    it('has no resting state when unadapted, only a limit cycle that visits every region and every basin', () => {
      expect(stableEquilibria(c, 1)).toHaveLength(0);
      const cycle = limitCycleAt(c, 1);
      expect(cycle?.stable).toBe(true);
      expect(cycle!.regions).toHaveLength(4);
      expect(new Set(cycle!.regions).size).toBe(4);
      for (const d of cycle!.closest) expect(d).toBeLessThan(0.1);
      expect(new Set(basinsCrossed(c, cycle).regions)).toEqual(new Set([0, 1, 2, 3]));
      // The cycle is there for most of the proxy's range, not at rest
      expect(limitCycleAt(c, 0.5)?.regions).toHaveLength(4);
      expect(limitCycleAt(c, 0)).toBeNull();
    }, 60000);

    it('re-adapts to all four environments in order: fitness above 98%', () => {
      const segs = runTrial(c, cycleSequence(2));
      expect(segs.map((s) => s.adaptedAtEnd)).toEqual([true, true, true, true, true]);
      expect(segs.map((s) => s.unadaptedCount)).toEqual([0, 1, 1, 1, 1]);
      // The paper's Figure 7 shows re-adaptation after 12 to 14 time units
      for (const r of readaptationTimes(c, cycleSequence(2)).slice(1)) {
        expect(r.time).toBeGreaterThan(5);
        expect(r.time).toBeLessThan(20);
      }
      expect(stage1Fitness(c)).toBeGreaterThan(0.999);
    });

    it('transitions between any two environments', () => {
      const table = transitionTable(c, new RandomState(7));
      expect(table).toHaveLength(12);
      for (const r of table) {
        expect(r.score, `${r.from + 1} to ${r.to + 1}`).toBeGreaterThan(0.98);
        expect(r.readaptTime).toBeLessThan(45);
      }
      expect(stage2Fitness(c, new RandomState(3), 10, 12)).toBeGreaterThan(0.99);
    });

    it('scores the same at half the step, with RK4, and when environments last five times longer', () => {
      expect(stage1Fitness(c, half)).toBeGreaterThan(0.999);
      expect(stage1Fitness(c, rk4)).toBeGreaterThan(0.999);
      expect(stage1Fitness(c, long)).toBeGreaterThan(0.999);
      expect(Math.min(...transitionTable(c, new RandomState(7), half).map((r) => r.score))).toBeGreaterThan(0.98);
      expect(Math.min(...transitionTable(c, new RandomState(7), long).map((r) => r.score))).toBeGreaterThan(0.98);
    });

    it('moves the constrained pair through input space with the proxy and with the free neuron (Figure 9)', () => {
      const [g1, g2] = c.proxyWeights, n = 3, w31 = c.circuit.weights[2 * n], w32 = c.circuit.weights[2 * n + 1];
      expect(constrainedInputs(c, 0, [0]).map(Math.abs)).toEqual([0, 0]);   // adapted, free neuron off
      expect(constrainedInputs(c, 1, [0])).toEqual([g1, g2]);         // unadapted
      expect(constrainedInputs(c, 0, [1])).toEqual([w31, w32]);       // adapted, free neuron on
      // The proxy switches the free neuron off, so the unadapted circuit sits at (g1, g2)
      for (const o of limitCycleAt(c, 1)!.outputs) expect(o[2]).toBeLessThan(0.05);
      // A slice of the basins with the free neuron low holds the attractors of environments 1 and 4, one with it high those of 2 and 3
      const low = basinGrid(c, { res: 8, others: [0.02] }), high = basinGrid(c, { res: 8, others: [0.98] });
      const regions = (g: typeof low) => new Set(Array.from(g.labels).filter((m) => m >= 0).map((m) => g.attractors[m].region));
      expect(regions(low).has(0) && regions(low).has(3)).toBe(true);
      expect(regions(high).has(1) && regions(high).has(2)).toBe(true);
    }, 60000);
  });

  describe('two neurons with the proxy on the gains (Figure 10)', () => {
    const c = preset('2c2n-gain').circuit;

    it('has four attractors, four saddles and an unstable point at rest; a single unstable point and a limit cycle when unadapted', () => {
      const eq = equilibriaAt(c, 0);
      expect(eq.filter((e) => e.stability === 'stable').map((e) => e.region)).toEqual([0, 1, 2, 3]);
      expect(eq.filter((e) => e.stability === 'saddle')).toHaveLength(4);
      expect(eq.filter((e) => e.stability === 'unstable')).toHaveLength(1);
      for (const e of stableEquilibria(c, 0)) expect(e.distances[e.region]).toBeLessThan(0.12);
      // The proxy lowers both gains (to 0.63 and 0.53): the nullclines untwist until they cross once
      const g = gainsAt(c, 1);
      expect(g[0]).toBeGreaterThan(0.5);
      expect(g[0]).toBeLessThan(0.7);
      expect(g[1]).toBeGreaterThan(0.5);
      expect(g[1]).toBeLessThan(0.7);
      const un = equilibriaAt(c, 1);
      expect(un).toHaveLength(1);
      expect(un[0].stability).toBe('unstable');
      const cycle = limitCycleAt(c, 1);
      expect(cycle?.stable).toBe(true);
      expect(cycle!.regions).toHaveLength(4);
      for (const d of cycle!.closest) expect(d).toBeLessThan(ADAPT_RADIUS / 2);
      // "The limit cycle in the unadapted phase-portrait transits all the basins of attraction of the adapted phase-portrait"
      expect(new Set(basinsCrossed(c, cycle).regions)).toEqual(new Set([0, 1, 2, 3]));
    }, 60000);

    it('adapts to all four environments and transitions between any two of them', () => {
      const segs = runTrial(c, cycleSequence(2));
      expect(segs.every((s) => s.adaptedAtEnd && s.unadaptedCount <= 1)).toBe(true);
      expect(stage1Fitness(c)).toBeGreaterThan(0.999);
      const table = transitionTable(c, new RandomState(7));
      for (const r of table) {
        expect(r.score, `${r.from + 1} to ${r.to + 1}`).toBeGreaterThan(0.99);
        expect(r.readaptTime).toBeLessThan(20);
      }
    });

    it('scores the same at half the step, with RK4, and when environments last five times longer', () => {
      expect(stage1Fitness(c, half)).toBeGreaterThan(0.999);
      expect(stage1Fitness(c, rk4)).toBeGreaterThan(0.999);
      expect(stage1Fitness(c, long)).toBeGreaterThan(0.999);
      expect(Math.min(...transitionTable(c, new RandomState(7), half).map((r) => r.score))).toBeGreaterThan(0.99);
    });
  });
});
