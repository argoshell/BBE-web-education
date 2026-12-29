// The relational categorization agent module (src/sim/agents/relcat/index.ts): its recording, overview paths, information
// ensemble and genome functions, against the traces of the original Python (tests/fixtures/relcat.json, produced by
// native/relcat/run.sh; the body itself is compared step by step in relcat.test.ts).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import { relcatAgent, relcatEnsemble, runAllRelcatTrials, type RelcatState } from '../src/sim/agents/relcat';
import { decodeNet, defaultRelcatParams, evalFitness, trialSizes } from '../src/sim/agents/relcat/body';
import { maxRelErr } from './helpers';

interface Trace { first: number; second: number; score: number; agentX: number[]; ballY: number[]; phase: number[]; sensors: number[][]; outputs: number[][]; states: number[][] }
interface Case { x: number[]; symmetric: boolean; fitness: number; network: { sensorWeights: number[][]; weights: number[][]; biases: number[]; taus: number[] }; trials: Trace[] }
const ref = JSON.parse(readFileSync(new URL('./fixtures/relcat.json', import.meta.url), 'utf8')) as { cases: Case[] };
const p = defaultRelcatParams;

// The world of the Python original: the agent (radius 15) sits at x = 200 with its center at y = 285 (y runs downward),
// so its top is at 270; circles fall at 3 per time unit in steps of 0.1 and a trial's phase ends when the circle's leading
// edge reaches the agent's top. The harness logs the agent's x before it is kept inside the walls (15 .. 385).
const X0 = 200, AGENT_TOP = 270, FALL_PER_STEP = 0.3;
const clipped = (x: number[]) => x.map((v) => Math.min(Math.max(v, 15), 385));
const column = (rows: number[][], i: number) => rows.map((r) => r[i]);
const stateOf = (c: Case, tr: { first: number; second: number }): RelcatState => ({ net: decodeNet(c.x, p, c.symmetric), trial: { first: tr.first, second: tr.second }, params: { ...p } });
/** Row nearest to fraction k / (samples − 1) of `rows` rows, in whole numbers (samples − 1 odd, so there are no ties). */
const nearestRow = (k: number, rows: number, samples: number) => Math.floor((2 * k * (rows - 1) + (samples - 1)) / (2 * (samples - 1)));

describe('relational categorization: the agent module against the Python traces', () => {
  it('simulate records every step of the trial: positions, rays, neurons, and what follows from them', () => {
    for (const c of ref.cases)
      for (const tr of c.trials) {
        const rec = relcatAgent.simulate(stateOf(c, tr)), ch = rec.channels, T = tr.agentX.length, n = c.network.biases.length;
        // One sample per step, at the time after the step (there is no sample of the initial state)
        expect(rec.t.length).toBe(T);
        for (let j = 0; j < T; j += 101) expect(rec.t[j]).toBeCloseTo((j + 1) * 0.1, 9);
        expect(rec.t[T - 1]).toBeCloseTo(T * 0.1, 9);
        expect(maxRelErr(ch.agentX, clipped(tr.agentX))).toBeLessThan(1e-9);
        expect(maxRelErr(ch.ballY, tr.ballY)).toBeLessThan(1e-12);
        expect(Array.from(ch.phase)).toEqual(tr.phase);
        for (let r = 0; r < 7; r++) expect(maxRelErr(ch[`s${r + 1}`], column(tr.sensors, r))).toBeLessThan(1e-9);
        for (let i = 0; i < n; i++) {
          expect(maxRelErr(ch[`o${i + 1}`], column(tr.outputs, i))).toBeLessThan(1e-9);
          expect(maxRelErr(ch[`y${i + 1}`], column(tr.states, i))).toBeLessThan(1e-9);
          // A neuron's sensory input is the rays' readings through its sensor weights
          const input = tr.sensors.map((s) => s.reduce((sum, v, r) => sum + c.network.sensorWeights[r][i] * v, 0));
          expect(maxRelErr(ch[`I${i + 1}`], input)).toBeLessThan(1e-9);
        }
        // The circle stays above the agent's start; it has the first diameter in phase 1 and the second in phase 2
        const size = tr.phase.map((ph) => (ph === 1 ? tr.first : tr.second) / 2);
        expect(Array.from(ch.ballX)).toEqual(tr.phase.map(() => X0));
        expect(Array.from(ch.ballSize)).toEqual(size);
        expect(maxRelErr(ch.relX, clipped(tr.agentX).map((x) => x - X0))).toBeLessThan(1e-9);
        // Gap between the agent's top and the circle's leading edge: 220 + radius at the start of a phase (the rays' reach
        // plus the circle's diameter, less its radius), 0.3 less each step, and the phase ends on the step that closes it
        expect(maxRelErr(ch.gap, tr.ballY.map((y, j) => AGENT_TOP - (y + size[j])))).toBeLessThan(1e-9);
        const n1 = tr.phase.filter((ph) => ph === 1).length;
        expect(ch.gap[0]).toBeCloseTo(220 + tr.first / 2 - FALL_PER_STEP, 9);
        expect(ch.gap[n1]).toBeCloseTo(220 + tr.second / 2 - FALL_PER_STEP, 9);
        for (const last of [n1 - 1, T - 1]) {
          expect(ch.gap[last]).toBeLessThanOrEqual(0);
          expect(ch.gap[last]).toBeGreaterThan(-FALL_PER_STEP);
          expect(ch.gap[last - 1]).toBeGreaterThan(0);
        }
        // The agent is held still through phase 1
        expect(Array.from(ch.agentX.slice(0, n1))).toEqual(new Array(n1).fill(X0));
        // Summary: the original's score, and the final offset from the circle
        expect(rec.summary.score).toBeCloseTo(tr.score, 9);
        expect(rec.summary.finalDx).toBe(ch.relX[T - 1]);
      }
  });

  it('decode and evaluate give the original network and fitness for a genome', () => {
    for (const c of ref.cases) {
      const cfg = { symmetric: c.symmetric, params: { ...p } };
      expect(relcatAgent.genomeSize(cfg)).toBe(c.x.length);
      const s = relcatAgent.decode(c.x, cfg);
      expect(maxRelErr(s.net.sensorWeights, c.network.sensorWeights.flat())).toBeLessThan(1e-12);
      expect(maxRelErr(s.net.weights, c.network.weights.flat())).toBeLessThan(1e-12);
      expect(maxRelErr(s.net.biases, c.network.biases)).toBeLessThan(1e-12);
      expect(maxRelErr(s.net.taus, c.network.taus)).toBeLessThan(1e-12);
      expect(s.params).toEqual(p);
      expect(relcatAgent.evaluate(Float64Array.from(c.x), cfg, new RandomState(1))).toBeCloseTo(c.fitness, 9);
    }
  });

  it('the overview of all trials: scores that give the original fitness, and phase-2 paths sampled every fourth step', () => {
    for (const c of ref.cases.slice(0, 4)) {
      const all = runAllRelcatTrials(stateOf(c, { first: 40, second: 25 }));
      // The size grid of run_trials: every ordered pair of two different sizes, first size outermost
      const sizes = trialSizes(p), pairs = sizes.flatMap((f) => sizes.filter((s) => s !== f).map((s) => [f, s]));
      expect(all.map((r) => [r.first, r.second])).toEqual(pairs);
      expect(all).toHaveLength(90);
      const m = sizes.map((f) => sizes.map((s) => (f === s ? 0 : all.find((r) => r.first === f && r.second === s)!.score)));
      expect(evalFitness(m)).toBeCloseTo(c.fitness, 9);
      for (const tr of c.trials) {
        const r = all.find((q) => q.first === tr.first && q.second === tr.second)!;
        const n1 = tr.phase.filter((ph) => ph === 1).length, x = clipped(tr.agentX).slice(n1), y = tr.ballY.slice(n1);
        // Phase-2 steps 0, 4, 8, ...
        const every4 = <T,>(v: T[]) => v.filter((_, j) => j % 4 === 0);
        expect(r.relX.length).toBe(Math.ceil(x.length / 4));
        expect(maxRelErr(r.relX, every4(x).map((v) => v - X0))).toBeLessThan(1e-9);
        expect(maxRelErr(r.gap, every4(y).map((v) => AGENT_TOP - (v + tr.second / 2)))).toBeLessThan(1e-9);
        expect(r.gap[0]).toBeCloseTo(220 + tr.second / 2 - FALL_PER_STEP, 9);
        expect(r.score).toBeCloseTo(tr.score, 9);
        expect(r.finalDx).toBeCloseTo(x[x.length - 1] - X0, 9);
      }
    }
  });

  it('the ensemble resamples each phase onto fall progress: point k is the row nearest to k / (samples − 1) of the phase', () => {
    const samples = 6;
    for (const c of ref.cases) {
      // The sizes of this case's traced trials; the ensemble runs every ordered pair of them, first size outermost
      const sizes = [...new Set(c.trials.flatMap((tr) => [tr.first, tr.second]))].sort((a, b) => a - b);
      const pairs = sizes.flatMap((f) => sizes.filter((s) => s !== f).map((s) => [f, s]));
      const e = relcatEnsemble(stateOf(c, c.trials[0]), sizes, samples), n = c.network.biases.length;
      expect(e.trials).toBe(pairs.length);
      // 0 .. 1 is phase 1 and 1 .. 2 is phase 2, six points each
      expect(Array.from(e.t)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1, 1, 1.2, 1.4, 1.6, 1.8, 2].map((v) => expect.closeTo(v, 12)));
      expect(e.channels.map((ch) => ch.key)).toEqual([...Array.from({ length: n }, (_, i) => `o${i + 1}`), 'relX']);
      expect(Array.from(e.stimuli.find((s) => s.key === 'relation')!.values)).toEqual(pairs.map(([f, s]) => (f > s ? 0 : 1)));
      expect(e.stimuli.find((s) => s.key === 'relation')!.categories).toEqual(['catch', 'avoid']);
      for (const tr of c.trials) {
        const i = pairs.findIndex(([f, s]) => f === tr.first && s === tr.second);
        const n1 = tr.phase.filter((ph) => ph === 1).length, rows = [n1, tr.phase.length - n1], start = [0, n1];
        const relX = clipped(tr.agentX).map((x) => x - X0);
        let worst = 0;
        for (let q = 0; q < 2; q++)
          for (let k = 0; k < samples; k++) {
            const row = start[q] + nearestRow(k, rows[q], samples), at = q * samples + k;
            for (let j = 0; j < n; j++) worst = Math.max(worst, Math.abs(e.channels[j].data[i][at] - tr.outputs[row][j]) / Math.max(1, Math.abs(tr.outputs[row][j])));
            worst = Math.max(worst, Math.abs(e.channels[n].data[i][at] - relX[row]) / Math.max(1, Math.abs(relX[row])));
          }
        expect(worst).toBeLessThan(1e-9);
      }
    }
  });

  it('the resampled rows by hand, for the trial 40 then 25 (800 and 775 steps)', () => {
    // Phase 1 lasts (220 + 20) / 0.3 = 800 steps and phase 2 (220 + 12.5) / 0.3 = 775. Six points a phase take rows
    // round(k · 799 / 5) = 0, 160 (159.8), 320 (319.6), 479 (479.4), 639 (639.2), 799 of the first and
    // round(k · 774 / 5) = 0, 155 (154.8), 310 (309.6), 464 (464.4), 619 (619.2), 774 of the second.
    const c = ref.cases[0], tr = c.trials.find((t) => t.first === 40 && t.second === 25)!;
    expect(tr.phase.filter((ph) => ph === 1)).toHaveLength(800);
    expect(tr.phase.filter((ph) => ph === 2)).toHaveLength(775);
    const rows = [0, 160, 320, 479, 639, 799, ...[0, 155, 310, 464, 619, 774].map((r) => 800 + r)];
    const e = relcatEnsemble(stateOf(c, tr), [25, 40], 6), n = c.network.biases.length;
    // Pairs in order: (25, 40), (40, 25)
    const i = 1, relX = clipped(tr.agentX).map((x) => x - X0);
    for (let j = 0; j < n; j++) expect(maxRelErr(e.channels[j].data[i], rows.map((r) => tr.outputs[r][j]))).toBeLessThan(1e-9);
    expect(maxRelErr(e.channels[n].data[i], rows.map((r) => relX[r]))).toBeLessThan(1e-9);
    // The rows are told apart: no two neighboring rows of this trace agree in every channel to the tolerance used above,
    // so a point taken from the row before or after would be noticed
    for (const r of rows) {
      const differs = (a: number, b: number) => tr.outputs[a].some((v, j) => Math.abs(v - tr.outputs[b][j]) > 1e-7) || Math.abs(relX[a] - relX[b]) > 1e-7;
      if (r > 0) expect(differs(r, r - 1)).toBe(true);
      if (r < tr.phase.length - 1) expect(differs(r, r + 1)).toBe(true);
    }
  });

  it('groups the sizes into quarters of their range for the size stimuli', () => {
    // Sizes from 20 to 60: quarters of 10 (20-30, 30-40, 40-50, 50-60). None of the sizes between sits on a boundary;
    // the largest, 60, belongs to the top group
    const sizes = [20, 28, 36, 47, 60], group: Record<number, number> = { 20: 0, 28: 0, 36: 1, 47: 2, 60: 3 };
    const e = relcatEnsemble(relcatAgent.defaultParams(), sizes, 6);
    const pairs = sizes.flatMap((f) => sizes.filter((s) => s !== f).map((s) => [f, s]));
    expect(e.trials).toBe(20);
    expect(Array.from(e.stimuli.find((s) => s.key === 'first')!.values)).toEqual(pairs.map(([f]) => group[f]));
    expect(Array.from(e.stimuli.find((s) => s.key === 'second')!.values)).toEqual(pairs.map(([, s]) => group[s]));
    for (const st of e.stimuli) expect(Math.max(...st.values)).toBe(st.categories.length - 1);
  });
});
