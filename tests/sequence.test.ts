// Claims on the "Sequences without a clock" page (Yamauchi & Beer 1994), for this site's evolved circuits.
import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import { equilibriumPoints } from '../src/sim/analysis/dynamics';
import {
  delayRow, evenSchedule, flipWindow, makeSchedule, patternBits, quietPeriod, repeatKernel, runSeq, seqNet, silenceRun, type RewardPattern,
} from '../src/sim/analysis/sequence';

const toggle = seqNet('toggle'), once = seqNet('once'), plastic = seqNet('plastic');
const outputsOf = (y: Float64Array, biases: number[]) => Array.from(y, (v, i) => 1 / (1 + Math.exp(-(v + biases[i]))));
const rightOf = (scores: number[]) => scores.map((s) => s > 0.5);

describe('the toggle', () => {
  it('alternates on fresh random timings, and holds its place over long gaps but not short ones', () => {
    const rs = new RandomState(2024);
    for (let k = 0; k < 10; k++) expect(runSeq(toggle, makeSchedule(repeatKernel([1, 0], 12), rs)).performance).toBeGreaterThan(0.98);
    const bits = repeatKernel([1, 0], 4);
    for (const gap of [10, 40, 150, 1000]) expect(rightOf(runSeq(toggle, evenSchedule(bits, gap)).scores).every(Boolean)).toBe(true);
    for (const gap of [6, 8]) expect(rightOf(runSeq(toggle, evenSchedule(bits, gap)).scores).some((r) => !r)).toBe(true);
  });

  it('has two resting states with the trigger off and one with it on', () => {
    const off = equilibriumPoints(toggle.circuit, [0, 0, 0]).filter((e) => e.stability === 'stable').map((e) => outputsOf(e.y, toggle.circuit.biases)[0]);
    expect(off.length).toBe(2);
    expect(Math.min(...off)).toBeLessThan(0.1);
    expect(Math.max(...off)).toBeGreaterThan(0.9);
    expect(equilibriumPoints(toggle.circuit, toggle.sensor[0]).filter((e) => e.stability === 'stable').length).toBe(1);
  });

  it('switches both ways only for triggers 9 to 25 steps long', () => {
    const w = flipWindow(toggle, 40);
    const both = w.from1.map((f, i) => f && w.from0[i]);
    const lengths = both.map((b, i) => (b ? i + 1 : 0)).filter(Boolean);
    expect(lengths[0]).toBe(9);
    expect(lengths[lengths.length - 1]).toBe(25);
    expect(lengths.length).toBe(17);
    expect(w.from0[29]).toBe(true);
    expect(w.from1[29]).toBe(false);
  });
});

describe('the learners', () => {
  const trial = (net: typeof once, p: RewardPattern, seed: number) => rightOf(runSeq(net, makeSchedule(patternBits(p), new RandomState(seed), true)).scores);

  it('the one-time learner learns either answer but never changes its mind after the first trigger', () => {
    for (let seed = 1; seed <= 10; seed++) {
      expect(trial(once, 'ones', seed).filter(Boolean).length).toBeGreaterThanOrEqual(15);
      expect(trial(once, 'zeros', seed).slice(1).every(Boolean)).toBe(true);
      expect(trial(once, 'onesThenZeros', seed).slice(8).some(Boolean)).toBe(false);
      expect(trial(once, 'zerosThenOnes', seed).slice(8).some(Boolean)).toBe(false);
    }
  });

  it('the other learner switches whichever way the reward changes, usually within a trigger or two', () => {
    for (const p of ['onesThenZeros', 'zerosThenOnes'] as RewardPattern[]) {
      let lag = 0;
      const rs = new RandomState(500);
      for (let k = 0; k < 30; k++) {
        const r = rightOf(runSeq(plastic, makeSchedule(patternBits(p), rs, true)).scores).slice(8);
        const i = r.findIndex(Boolean);
        expect(i).toBeGreaterThanOrEqual(0);
        expect(r.slice(-3).every(Boolean)).toBe(true);
        lag += i;
      }
      expect(lag / 30).toBeLessThan(2.5);
    }
  });

  it('left alone, the one-time learner keeps its answer and the other oscillates, every 144 steps or so', () => {
    for (const bit of [0, 1]) for (const s of [100, 300, 600]) expect(silenceRun(once, bit, s).scores.at(-1)!).toBeGreaterThan(0.5);
    expect(Number.isNaN(quietPeriod(once))).toBe(true);
    const T = quietPeriod(plastic);
    expect(T).toBeGreaterThan(135);
    expect(T).toBeLessThan(155);
    expect(silenceRun(plastic, 1, 0).scores.at(-1)!).toBeGreaterThan(0.5);
    expect(silenceRun(plastic, 1, 200).scores.at(-1)!).toBeLessThan(0.5);
  });

  it('a late reward teaches the one-time learner the wrong answer for good', () => {
    expect(delayRow(once, 1, 20).every(Boolean)).toBe(true);
    const late = delayRow(once, 1, 80);
    expect(late[0]).toBe(true);
    expect(late.slice(1).some(Boolean)).toBe(false);
    expect(delayRow(plastic, 1, 80).filter(Boolean).length).toBeLessThan(6);
  });
});
