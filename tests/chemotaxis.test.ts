// The klinotaxis port against Izquierdo's CE_orientation C++ (tests/fixtures/chemotaxis.json).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import { HSP, HST, runProtocol, StepSize, WormAgent, type WormMode } from '../src/sim/agents/chemotaxis/body';
import { phaseCurves, phaseResponse, placeWorm, presetWorms } from '../src/sim/agents/chemotaxis/explore';
import {
  chemoGenomeLabels, chemoGenomeSize, chemotaxisAgent, CircuitSize, decodeWorm, defaultRun, defaultTrials,
  evaluateWorm, genPhenMapping, neuronName, neuronSlot, refinedFitness, runAllTrials, trialSetFitness, wormFromPhenotype,
} from '../src/sim/agents/chemotaxis';
import evolved from '../src/sim/agents/chemotaxis/evolvedPresets.json';
import { maxRelErr } from './helpers';

const ref = JSON.parse(readFileSync(new URL('./fixtures/chemotaxis.json', import.meta.url), 'utf8'));

const run = { transient: 250, evalDuration: 100, dt: 0.01 };

describe('chemotaxis genome', () => {
  it('has main.cpp\'s size and labels', () => {
    expect(chemoGenomeSize(CircuitSize)).toBe(ref.constants.VectSize);
    expect(chemoGenomeLabels(CircuitSize).length).toBe(ref.constants.VectSize);
  });

  for (const [k, g] of (ref.genomes as { seed: number; genome: number[]; phenotype: number[]; worm: Record<string, number | number[]> }[]).entries()) {
    it(`GenPhenMapping and SetParameters match (genome ${k})`, () => {
      expect(genPhenMapping(g.genome, CircuitSize)).toEqual(g.phenotype);
      const w = wormFromPhenotype(g.phenotype, CircuitSize);
      expect(w.circuit.taus).toEqual(g.worm.taus);
      expect(w.circuit.biases).toEqual(g.worm.biases);
      expect(w.circuit.gains).toEqual(g.worm.gains);
      expect(w.circuit.weights).toEqual(g.worm.weights);
      expect(w.wASER).toEqual(g.worm.wASER);
      expect(w.wASEL).toEqual(g.worm.wASEL);
      expect([w.wCpgV, w.wCpgD, w.sensorN, w.sensorM, w.outputGain]).toEqual([g.worm.wCpgV, g.worm.wCpgD, g.worm.sensorN, g.worm.sensorM, g.worm.outputGain]);
    });
  }
});

describe('WormAgent trajectories', () => {
  const names = Object.keys(ref).filter((k) => /^(taxis|kinesis|evolved)\d+$/.test(k));
  for (const name of names) {
    it(`matches ${name}`, () => {
      const f = ref[name];
      const genome = name.startsWith('evolved') ? ref.genomes[3 + Number(name.slice(7))].genome
        : ref.genomes[{ taxis0: 0, taxis1: 1, taxis2: 2, kinesis0: 0, kinesis1: 1 }[name as 'taxis0']!].genome;
      const w = new WormAgent(decodeWorm(genome, CircuitSize));
      const steps = new Set<number>(f.step);
      const got: Record<string, number[]> = { px: [], py: [], orient: [], chemCon: [], dist: [], on: [], off: [], theta: [], avgvel: [], avgtheta: [], forward: [], t: [] };
      const outs: number[][] = Array.from({ length: CircuitSize }, () => []), states: number[][] = Array.from({ length: CircuitSize }, () => []);
      const sample = (a: WormAgent, t: number) => {
        got.px.push(a.px); got.py.push(a.py); got.orient.push(a.orient); got.chemCon.push(a.chemCon); got.dist.push(a.distanceToCentre);
        got.on.push(a.oASEL); got.off.push(a.oASER); got.theta.push(a.theta); got.avgvel.push(a.avgvel); got.avgtheta.push(a.avgtheta);
        got.forward.push(a.forward); got.t.push(t);
        for (let i = 0; i < CircuitSize; i++) { outs[i].push(a.ns.outputs[i]); states[i].push(a.ns.states[i]); }
      };
      const mode: WormMode = f.taxis ? 'taxis' : 'kinesis';
      let total = 0;
      const scores = runProtocol(w, { orient: f.initialOrient, gradSteep: f.gradSteep, mode, repeats: f.repeats, transient: 250, evalDuration: 100, dt: 0.01 },
        new RandomState(f.seed), (a, info) => { total = info.step; if (steps.has(info.step)) sample(a, info.t); }, (a) => sample(a, 0));
      expect(total).toBe(f.totalSteps);
      expect(w.timer).toBe(f.finalTimer);
      expect(got.t).toEqual(f.t);
      const errs: Record<string, number> = {};
      for (const k of Object.keys(got)) errs[k] = maxRelErr(got[k], f[k]);
      errs.outputs = Math.max(...outs.map((o, i) => maxRelErr(o, f.outputs[i])));
      errs.states = Math.max(...states.map((s, i) => maxRelErr(s, f.states[i])));
      for (const [k, e] of Object.entries(errs)) expect(e, k).toBeLessThan(1e-9);
      expect(maxRelErr(scores, f.scores)).toBeLessThan(1e-9);
    });
  }
});

describe('EvaluationFunction', () => {
  for (const [k, g] of (ref.genomes as { seed: number; genome: number[]; fitness: number; fitnessMain: number; fitnessKinesis: number }[]).entries()) {
    it(`fitness matches (genome ${k})`, () => {
      const worm = decodeWorm(g.genome, CircuitSize);
      expect(evaluateWorm(worm, defaultTrials, run, 'taxis', new RandomState(g.seed + 100))).toBeCloseTo(g.fitness, 10);
      // The untouched EvaluationFunction (uninitialized pastTheta) gives the same value here
      expect(g.fitnessMain).toBeCloseTo(g.fitness, 10);
      expect(evaluateWorm(worm, defaultTrials, run, 'kinesis', new RandomState(g.seed + 100))).toBeCloseTo(g.fitnessKinesis, 10);
    });
  }

  it('the agent module evaluates genomes like main.cpp', () => {
    const s = chemotaxisAgent.defaultParams();
    const e = chemotaxisAgent.defaultEvoConfig(s);
    const g = ref.genomes[1];
    expect(chemotaxisAgent.genomeSize(e)).toBe(93);
    expect(chemotaxisAgent.evaluate(Float64Array.from(g.genome), e, new RandomState(5))).toBeCloseTo(g.fitness, 10);
    expect(defaultRun.dt).toBe(0.01);
  });
});

describe('chemotaxis presets', () => {
  it('reproduce their recorded fitness and are not numerical artifacts', () => {
    for (const p of evolved as { name: string; fitness: number }[]) {
      const preset = chemotaxisAgent.presets.find((q) => q.name.startsWith(p.name))!;
      const s = preset.params();
      const fit = trialSetFitness(runAllTrials(s));
      expect(fit).toBeCloseTo(p.fitness, 10);
      // Half the step size (integration and sensor/speed windows rescale with dt)
      expect(Math.abs(refinedFitness(s) - fit)).toBeLessThan(0.05);
    }
  });

  it('the recording is sampled every sampleEvery steps, from the start', () => {
    const s = chemotaxisAgent.defaultParams();
    const rec = chemotaxisAgent.simulate({ ...s, run: { ...s.run, transient: 20, evalDuration: 10 } });
    expect(rec.t.length).toBe(1 + Math.floor(2999 / s.run.sampleEvery));
    expect(rec.channels.x[0]).toBe(-4.5);
    expect(rec.t[0]).toBe(0);
    expect(rec.t[1]).toBeCloseTo(s.run.sampleEvery * s.run.dt, 12);
    // Scored only after the transient: the eval flag is 0 before t = 20 and 1 after it (the step at the boundary itself falls on
    // either side, as in the C++, whose loops add up the step size)
    for (let k = 0; k < rec.t.length; k++) if (Math.abs(rec.t[k] - 20) > 0.05) expect(rec.channels.eval[k], `t = ${rec.t[k]}`).toBe(rec.t[k] > 20 ? 1 : 0);
  });
});

describe('the recorded run (chemotaxisAgent.simulate) against the C++', () => {
  type Fixture = { initialOrient: number; gradSteep: number; seed: number; scores: number[]; step: number[]; outputs: number[][]; states: number[][] } & Record<string, number[]>;
  // The fixture runs with one repeat: genome 1 on taxis, genome 0 on kinesis (as in 'WormAgent trajectories' above)
  for (const [name, genome, mode] of [['taxis1', 1, 'taxis'], ['taxis2', 2, 'taxis'], ['kinesis0', 0, 'kinesis']] as const) {
    it(`${name}: every body, sensor and neuron channel at the steps the fixture sampled, and the score`, () => {
      const f = ref[name] as Fixture, base = chemotaxisAgent.defaultParams();
      const rec = chemotaxisAgent.simulate({
        ...base, worm: decodeWorm(ref.genomes[genome].genome, CircuitSize),
        trial: { orient: f.initialOrient, gradSteep: f.gradSteep, mode, seed: f.seed },
        run: { transient: 250, evalDuration: 100, dt: 0.01, sampleEvery: 1 },
      });
      const ch = rec.channels, at = (key: string) => f.step.map((k) => ch[key][k]);
      // Sample k is the state after step k (sample 0 the start), at time k dt
      expect(rec.t.length).toBe(35000);
      for (const k of f.step) expect(Math.abs(rec.t[k] - 0.01 * k)).toBeLessThan(1e-9);
      const pairs: [string, string][] = [['x', 'px'], ['y', 'py'], ['dist', 'dist'], ['conc', 'chemCon'], ['on', 'on'], ['off', 'off'], ['turn', 'theta'], ['speed', 'avgvel'], ['forward', 'forward']];
      for (const [key, theirs] of pairs) expect(maxRelErr(at(key), f[theirs]), key).toBeLessThan(1e-9);
      for (let i = 0; i < CircuitSize; i++) {
        expect(maxRelErr(at(`o${i + 1}`), f.outputs[i]), `o${i + 1}`).toBeLessThan(1e-9);
        expect(maxRelErr(at(`y${i + 1}`), f.states[i]), `y${i + 1}`).toBeLessThan(1e-9);
      }
      // The heading is the C++ orientation brought into (-pi, pi]; the bearing is the direction of the peak (the origin) seen from the heading
      f.step.forEach((k, q) => {
        const o = f.orient[q];
        expect(Math.abs(Math.sin(ch.heading[k]) - Math.sin(o)) + Math.abs(Math.cos(ch.heading[k]) - Math.cos(o))).toBeLessThan(1e-9);
        expect(Math.abs(ch.heading[k])).toBeLessThanOrEqual(Math.PI);
        const want = Math.atan2(-f.py[q], -f.px[q]) - o;
        expect(Math.abs(Math.sin(ch.bearing[k]) - Math.sin(want)) + Math.abs(Math.cos(ch.bearing[k]) - Math.cos(want))).toBeLessThan(1e-8);
      });
      expect(rec.summary.score).toBeCloseTo(f.scores[0], 10);
      expect(rec.summary.finalDist).toBe(ch.dist[ch.dist.length - 1]);
      // The mean distance over the scored steps. main.cpp divides the summed distance by evalDuration / dt = 10000 whatever
      // the number of steps its loop took, so score = 1 - (mean * steps / 10000) / 4.5 (MaxDist), floored at 0
      const scored = ch.eval.reduce((m, v) => m + v, 0), mean = (rec.summary.meanDist * scored) / 10000;
      expect(scored).toBeGreaterThanOrEqual(9999);
      expect(scored).toBeLessThanOrEqual(10000);
      if (f.scores[0] > 0) expect(1 - mean / 4.5).toBeCloseTo(f.scores[0], 9);
      else expect(mean).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('chemotaxis: names, colors and the phase curves', () => {
  it('gives each of the first six interneurons and the two neck motor neurons a color slot of its own; F, B and further interneurons are muted', () => {
    for (const size of [10, 8, 12]) {
      const named = Array.from({ length: size }, (_, i) => ({ name: neuronName(i, size), slot: neuronSlot(i, size) }));
      // Layout of main.cpp: interneurons, then F, B, SMBV, SMBD
      expect(named.slice(size - 4).map((q) => q.name)).toEqual(['F', 'B', 'SMBV', 'SMBD']);
      expect(named.find((q) => q.name === 'SMBV')!.slot).toBe(7);
      expect(named.find((q) => q.name === 'SMBD')!.slot).toBe(8);
      expect(named.find((q) => q.name === 'F')!.slot).toBe(0);
      expect(named.find((q) => q.name === 'B')!.slot).toBe(0);
      for (let i = 0; i < size - 4; i++) expect(named[i].slot, `${named[i].name} of ${size}`).toBe(i < 6 ? i + 1 : 0);
      // No slot stands for two neurons (0 is the muted color, not a slot)
      const used = named.map((q) => q.slot).filter((v) => v > 0);
      expect(new Set(used).size).toBe(used.length);
    }
  });

  it('the phase curves are closed: n + 1 phases from 0 to one whole sweep, the last point the same experiment as the first', () => {
    const c = phaseCurves(presetWorms[0].worm, 0.05, 4);
    expect(c.phases).toEqual([0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, 2 * Math.PI]);
    expect(c.up.length).toBe(5);
    expect(c.down.length).toBe(5);
    expect(c.up[4]).toBe(c.up[0]);
    expect(c.down[4]).toBe(c.down[0]);
    // The step matters, and a step down is not a step up
    expect(Math.max(...c.up.map(Math.abs))).toBeGreaterThan(0.1);
    expect(c.up.some((v, k) => Math.abs(v - c.down[k]) > 0.1)).toBe(true);
  }, 60000);

  it('after a whole number of head sweeps, the phase of a step is the phase of the oscillator: the same turning as a worm stepped by hand when HSP t reaches it', () => {
    // An independent run of the same experiment, written as the page's live worm runs (useLiveWorm: one worm in a flat
    // dish from (0, 0), heading 0; the concentration at the head is pushed after each step; its phase is HSP t mod 2 pi):
    // the step arrives at the first step after `after` seconds at which that phase has passed `phase`, and the extra
    // turning is the change of heading over the next two sweeps (2 HST) against the same worm without the step.
    const w = presetWorms[0].worm, TWO_PI = 2 * Math.PI, frac = (a: number) => ((a % TWO_PI) + TWO_PI) % TWO_PI;
    const byHand = (phase: number, after: number): number => {
      const run = (withStep: boolean) => {
        const a = placeWorm(w, 0, 0, 0, 200, 0), rs = new RandomState(1);
        let t = 0, conc = 0, tStep = NaN, o0 = 0, before = 0;
        for (;;) {
          t += StepSize;
          a.updateSensors();
          a.step(StepSize, rs, t, 'taxis');
          const d = frac(HSP * t - phase);
          if (Number.isNaN(tStep) && t > after && d < before && d < 0.1) { tStep = t; o0 = a.orient; if (withStep) conc = 0.05; }
          before = d;
          a.pushConcentration(conc);
          if (t >= tStep + 2 * HST) return a.orient - o0;
        }
      };
      return run(true) - run(false);
    };
    const seen: number[] = [];
    for (const k of [1, 4, 7, 10]) {
      const phase = (TWO_PI * k) / 12, got = phaseResponse(w, phase, 0.05, 14 * HST);
      // The two differ by at most the step (0.01 s) at which the concentration changes
      expect(Math.abs(got - byHand(phase, 14 * HST - 1)), `phase ${k}/12`).toBeLessThan(1e-4);
      // The worm has settled into its rhythm: one sweep later the answer is the same
      expect(Math.abs(phaseResponse(w, phase, 0.05, 15 * HST) - got), `phase ${k}/12, a sweep later`).toBeLessThan(1e-5);
      seen.push(got);
    }
    // The phase matters (so the comparison above could fail): these four answers span more than 1.5 rad
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(1.5);
  }, 60000);

  it('whatever the settling time (the default, 60 s, is not a whole number of sweeps), the phase is still the oscillator\'s', () => {
    // The page's figure draws phaseResponse with its default against a marker at HSP t: the two must be the same phase.
    // With the step simply delivered `phase / HSP` after settling, the default was 2/7 of a sweep off (up to 1.7 rad).
    const w = presetWorms[0].worm, TWO_PI = 2 * Math.PI;
    for (const k of [0, 3, 6, 9]) {
      const phase = (TWO_PI * k) / 12, whole = phaseResponse(w, phase, 0.05, 14 * HST);
      expect(Math.abs(phaseResponse(w, phase, 0.05) - whole), `default, phase ${k}/12`).toBeLessThan(1e-4);
      expect(Math.abs(phaseResponse(w, phase, 0.05, 61.3) - whole), `61.3 s, phase ${k}/12`).toBeLessThan(1e-4);
    }
  }, 60000);
});
