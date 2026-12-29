// Trial ensembles of the minimally cognitive visual tasks (src/sim/agents/minimal/ensembles.ts), which feed the information
// analysis. Each ensemble is checked against the recording of the same trial (the agent's simulate, itself checked sample by
// sample in minimalRecording.test.ts): which row of the trial each resampled point holds, the time base, and each stimulus
// against the trial it describes.

import { describe, expect, it } from 'vitest';
import type { Ensemble } from '../src/sim/analysis/information';
import { attentionAgent, categorize, randomAttentionTrials, START_Y } from '../src/sim/agents/minimal/attention';
import { attentionEnsemble, memoryEnsemble, orientationEnsemble } from '../src/sim/agents/minimal/ensembles';
import { FALL_SPEED, memoryAgent, MEMORY_START_Y, randomMemoryTrials } from '../src/sim/agents/minimal/memory';
import { ORIENT_START_Y, orientationAgent, randomOrientTrials } from '../src/sim/agents/minimal/orientation';

const DT = 0.1;
/** An object lands when its center reaches the agent's top (y = 15); the walls stop it at x = ±200. */
const TOP = 15, WALL = 200;
const landingX = (x: number, vx: number, fallSpeed: number, startY: number) => Math.max(-WALL, Math.min(WALL, x + vx * ((startY - TOP) / fallSpeed)));

/**
 * The row nearest to fraction k / (samples − 1) of a segment of `rows` rows, in whole numbers:
 * round(k (rows − 1) / (samples − 1)). With samples − 1 odd, 2k (rows − 1) / (samples − 1) is never an odd whole number,
 * so no point falls exactly halfway between two rows.
 */
function nearestRow(k: number, rows: number, samples: number): number {
  expect((samples - 1) % 2).toBe(1);
  return Math.floor((2 * k * (rows - 1) + (samples - 1)) / (2 * (samples - 1)));
}

const channel = (e: Ensemble, key: string) => e.channels.find((c) => c.key === key)!;
const stimulus = (e: Ensemble, key: string) => e.stimuli.find((s) => s.key === key)!;

/** Every stimulus uses each of its categories and no other value; rank groups hold equal numbers of trials. */
function expectStimuliWellFormed(e: Ensemble, rankKeys: string[]): void {
  for (const st of e.stimuli) {
    expect(st.values).toHaveLength(e.trials);
    expect({ key: st.key, values: [...new Set(st.values)].sort() }).toEqual({ key: st.key, values: st.categories.map((_, g) => g) });
  }
  for (const key of rankKeys) {
    const st = stimulus(e, key), counts = st.categories.map((_, g) => st.values.filter((v) => v === g).length);
    expect({ key, counts }).toEqual({ key, counts: st.categories.map(() => e.trials / st.categories.length) });
  }
}

/** Groups by rank: a trial with a smaller value is never in a higher group. */
function expectRankedBy(st: Ensemble['stimuli'][number], values: number[]): void {
  for (let a = 0; a < values.length; a++)
    for (let b = 0; b < values.length; b++)
      if (values[a] < values[b] && st.values[a] > st.values[b]) throw new Error(`${st.key}: trial ${a} (${values[a]}) is grouped above trial ${b} (${values[b]})`);
}

describe('minimal tasks: what the information ensembles hold', () => {
  it('orientation: each point is the nearest row of its trial, on a time base of fall progress from 0 to 1', () => {
    const s = orientationAgent.defaultParams(), count = 24, samples = 50;
    const e = orientationEnsemble(s, count, DT, samples);
    // The ensemble's fixed trial set (its seed is in ensembles.ts); the offsets at the first sample confirm these are the trials
    const trials = randomOrientTrials(count, 4242);
    expect(e.trials).toBe(count);
    expect(Array.from(e.t)).toEqual(Array.from({ length: samples }, (_, k) => expect.closeTo(k / (samples - 1), 12)));
    expect([e.t[0], e.t[samples - 1]]).toEqual([0, 1]);
    const n = s.circuit.size;
    expect(e.channels.map((c) => c.key)).toEqual([...Array.from({ length: n }, (_, i) => `o${i + 1}`), 'relX1']);
    trials.forEach((trial, i) => {
      const rec = orientationAgent.simulate({ ...s, trial, dt: DT }), rows = rec.t.length;
      expect(channel(e, 'relX1').data[i][0]).toBe(0 - trial.x);
      for (let k = 0; k < samples; k++) {
        const row = nearestRow(k, rows, samples);
        for (let j = 0; j < n; j++) expect(e.channels[j].data[i][k]).toBe(rec.channels[`o${j + 1}`][row]);
        // The offset to the object, while it is falling (the last row is the landing itself)
        if (row < rows - 1) expect(channel(e, 'relX1').data[i][k]).toBe(rec.channels.relX1[row]);
      }
      // Hand-checked ends: the first point is the resting circuit, σ(g θ) with all states 0; the last is the landing step
      for (let j = 0; j < n; j++) expect(e.channels[j].data[i][0]).toBeCloseTo(1 / (1 + Math.exp(-s.circuit.gains[j] * s.circuit.biases[j])), 12);
      expect(nearestRow(samples - 1, rows, samples)).toBe(rows - 1);
      // At the end the offset is the miss, to within one step of the agent (speed up to 5) and the object (|vx|)
      expect(Math.abs(channel(e, 'relX1').data[i][samples - 1] - rec.summary.dx)).toBeLessThanOrEqual(DT * (5 + Math.abs(trial.vx)) + 1e-9);
    });
    // Stimuli: four groups for the four names of 'landing' and of 'vx', two for 'side' and 'vy', each trial in its own
    expectStimuliWellFormed(e, ['landing', 'vx', 'vy']);
    expect(stimulus(e, 'landing').categories).toHaveLength(4);
    expectRankedBy(stimulus(e, 'landing'), trials.map((t) => landingX(t.x, t.vx, -t.vy, ORIENT_START_Y)));
    expectRankedBy(stimulus(e, 'vx'), trials.map((t) => t.vx));
    expectRankedBy(stimulus(e, 'vy'), trials.map((t) => -t.vy));
    expect(Array.from(stimulus(e, 'side').values)).toEqual(trials.map((t) => (t.x < 0 ? 0 : 1)));
    expect(stimulus(e, 'side').categories).toEqual(['left', 'right']);
  });

  it('selective attention: two segments, split where the fast object lands, each resampled on its own', () => {
    const s = attentionAgent.defaultParams(), count = 24, samples = 40;
    const e = attentionEnsemble(s, count, DT, samples);
    const trials = randomAttentionTrials(count, 909);
    expect(e.trials).toBe(count);
    // Fall progress: 0 to 1 until the first landing, 1 to 2 from there to the second
    expect(Array.from(e.t)).toEqual(Array.from({ length: 2 * samples }, (_, k) => expect.closeTo(Math.floor(k / samples) + (k % samples) / (samples - 1), 12)));
    expect([e.t[0], e.t[samples - 1], e.t[samples], e.t[2 * samples - 1]]).toEqual([0, 1, 1, 2]);
    const n = s.circuit.size;
    expect(e.channels.map((c) => c.key)).toEqual([...Array.from({ length: n }, (_, i) => `o${i + 1}`), 'relX1', 'relX2']);
    trials.forEach((trial, i) => {
      const rec = attentionAgent.simulate({ ...s, trial, dt: DT }), rows = rec.t.length;
      // The fast object (object 1) lands first: the first segment runs through that sample, the second from the next one
      const land1 = Array.from(rec.channels.act1).indexOf(0);
      expect(land1).toBeGreaterThan(0);
      expect(land1).toBeLessThan(rows - 1);
      const start = [0, land1 + 1], length = [land1 + 1, rows - land1 - 1];
      expect([channel(e, 'relX1').data[i][0], channel(e, 'relX2').data[i][0]]).toEqual([0 - trial.x1, 0 - trial.x2]);
      for (let q = 0; q < 2; q++)
        for (let k = 0; k < samples; k++) {
          const row = start[q] + nearestRow(k, length[q], samples), at = q * samples + k;
          for (let j = 0; j < n; j++) expect(e.channels[j].data[i][at]).toBe(rec.channels[`o${j + 1}`][row]);
          if (row < land1) expect(channel(e, 'relX1').data[i][at]).toBe(rec.channels.relX1[row]);
          if (row < rows - 1) expect(channel(e, 'relX2').data[i][at]).toBe(rec.channels.relX2[row]);
        }
      // After its landing the fast object's offset is held: one value through the second segment, the miss to within a step
      const held = channel(e, 'relX1').data[i].slice(samples);
      expect(new Set(held).size).toBe(1);
      expect(Math.abs(held[0] - rec.summary.dx1)).toBeLessThanOrEqual(DT * (5 + Math.abs(trial.vx1)) + 1e-9);
    });
    // Stimuli, each against its trial
    expectStimuliWellFormed(e, ['first']);
    const cats = trials.map(categorize);
    // 'op': 1 when the slow object is out of view at the first catch; in a sample of random trials both cases occur
    expect(stimulus(e, 'op').categories).toEqual(['in view', 'out of view']);
    expect(Array.from(stimulus(e, 'op').values)).toEqual(cats.map((c) => (c.op ? 1 : 0)));
    // 'po': 1 when the object that starts farther from the agent is the fast one (it lands first)
    expect(stimulus(e, 'po').categories).toEqual(['the nearer one', 'the farther one']);
    expect(Array.from(stimulus(e, 'po').values)).toEqual(trials.map((t) => (Math.abs(t.x1) > Math.abs(t.x2) ? 1 : 0)));
    const land1 = trials.map((t) => landingX(t.x1, t.vx1, t.vy1, START_Y)), land2 = trials.map((t) => landingX(t.x2, t.vx2, t.vy2, START_Y));
    expect(stimulus(e, 'second').categories).toEqual(['to the left', 'to the right']);
    expect(Array.from(stimulus(e, 'second').values)).toEqual(trials.map((_, i) => (land2[i] < land1[i] ? 0 : 1)));
    expect(stimulus(e, 'first').categories).toHaveLength(4);
    expectRankedBy(stimulus(e, 'first'), land1);
  });

  it('delayed response: real time, one sample a step, every trial lasting the same', () => {
    for (const p of memoryAgent.presets) {
      const s = p.params(), count = 24;
      const e = memoryEnsemble(s, count);
      const trials = randomMemoryTrials(s.task, count, 5150);
      const n = s.circuit.size;
      expect(e.trials).toBe(count);
      expect(e.channels.map((c) => c.key)).toEqual([...Array.from({ length: n }, (_, i) => `o${i + 1}`), 'relX1']);
      let rows = Infinity;
      trials.forEach((trial, i) => {
        const rec = memoryAgent.simulate({ ...s, trial });
        rows = Math.min(rows, rec.t.length);
        for (let j = 0; j < n; j++) expect(Array.from(e.channels[j].data[i])).toEqual(Array.from(rec.channels[`o${j + 1}`].slice(0, e.t.length)));
        expect(Array.from(channel(e, 'relX1').data[i].slice(0, e.t.length - 1))).toEqual(Array.from(rec.channels.relX1.slice(0, e.t.length - 1)));
      });
      // (190 − 15) / 2 = 87.5 time units at 0.1 a step: 875 or 876 steps, the same for every trial; time is k dt
      expect(e.t.length).toBe(rows);
      expect(Math.abs(e.t.length - 1 - (MEMORY_START_Y - TOP) / FALL_SPEED / s.dt)).toBeLessThanOrEqual(1);
      for (let k = 0; k < e.t.length; k += 25) expect(e.t[k]).toBeCloseTo(k * s.dt, 9);
      expectStimuliWellFormed(e, s.task === 'diagonal' ? ['landing', 'vx'] : ['landing']);
      expect(e.stimuli.map((st) => st.key)).toEqual(s.task === 'diagonal' ? ['landing', 'side', 'vx'] : ['landing', 'side']);
      expectRankedBy(stimulus(e, 'landing'), trials.map((t) => t.x + t.vx * ((MEMORY_START_Y - TOP) / FALL_SPEED)));
      expect(Array.from(stimulus(e, 'side').values)).toEqual(trials.map((t) => (t.x < 0 ? 0 : 1)));
      if (s.task === 'diagonal') expectRankedBy(stimulus(e, 'vx'), trials.map((t) => t.vx));
    }
  });
});
