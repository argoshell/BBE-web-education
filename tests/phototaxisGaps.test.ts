// Parts of the phototaxis model (Di Paolo 2000; src/sim/agents/phototaxis/) that the hand-computed suite in
// phototaxis.test.ts and the preset replays did not reach: the list of gain disruptions against the paper, the
// per-source summary and the recorded series against a direct count, and the agent module's summary.
import { describe, expect, it } from 'vitest';
import {
  adaptationVsInversionTime, applyDisruption, defaultWorld, disruptionTest, GAIN_DISRUPTIONS, gainDisruptionTests, heldFraction, inversionTest, isHeld, LIFE_WINDOW, ML, MR, PhotoLife, PhotoSim,
  fitnessTerms, presetRobot, presetWorld, runLifetime, simulatePhoto, TRAIL_STEPS, type PhotoRecording, type PhotoState, type PlasticNetParams, type RobotParams, type SourceSummary, type WorldConfig,
} from '../src/sim/agents/phototaxis';

const N = 8;
const quiet: WorldConfig = { ...defaultWorld, sensorNoiseMean: 0, sensorNoiseRange: 0, motorNoiseRange: 0, sensorJitter: 0 };
/** A network with no connections and no plasticity; the two motor neurons fire steadily at sigma(bias). */
const steady = (biasL: number, biasR: number): PlasticNetParams => ({
  size: N, taus: new Array(N).fill(1), biases: Array.from({ length: N }, (_, i) => (i === ML ? biasL : i === MR ? biasR : 0)),
  weights: new Array(N * N).fill(0), etas: new Array(N * N).fill(0), rules: new Array(N * N).fill(3),
});
/** Neurons in bounds: cell potential y + b within [-2, 2] (Figure 2), counted from the potentials. */
const inBounds = (sim: PhotoSim) => Array.from(sim.net.y).filter((y, i) => Math.abs(y + sim.net.biases[i]) <= 2).length;

describe('the gain disruptions of section 5.3', () => {
  // The paper perturbs the gain of the right motor (by -50% and +50%), the left motor (-50%, +50%), the right sensor
  // (-25%, +50%) and the left sensor (-75%, +100%); its Figure 9 shows a 40% reduction of the right motor's gain.
  const PAPER: [side: 'left' | 'right', part: 'motor' | 'sensor', percent: number][] = [
    ['right', 'motor', -50], ['right', 'motor', 50], ['right', 'motor', -40], ['left', 'motor', -50], ['left', 'motor', 50],
    ['right', 'sensor', -25], ['right', 'sensor', 50], ['left', 'sensor', -75], ['left', 'sensor', 100],
  ];

  it('are the paper\'s nine: each changes one gain by the stated percentage and leaves the other three alone', () => {
    expect(GAIN_DISRUPTIONS).toHaveLength(PAPER.length);
    const robot: RobotParams = { net: steady(1, 0.5), motorGain: 3, sensorGain: 2, gainMode: 'genetic' };
    const stepped = (d?: (typeof GAIN_DISRUPTIONS)[number]['disruption']) => {
      const s = new PhotoSim(robot, quiet, 1);
      s.x = 0; s.y = 0; s.heading = 0; s.sensorOffset = 0;
      s.nextSource();
      s.sx = 50; s.sy = 10; s.intensity = 1000;
      if (d) applyDisruption(s, d);
      s.step();
      return { 'left motor': s.vL, 'right motor': s.vR, 'left sensor': s.inL, 'right sensor': s.inR };
    };
    const plain = stepped();
    for (const v of Object.values(plain)) expect(Math.abs(v)).toBeGreaterThan(0.1);
    PAPER.forEach(([side, part, percent], i) => {
      const g = GAIN_DISRUPTIONS[i], got = stepped(g.disruption);
      expect(g.name.startsWith(`${side} ${part} ${percent > 0 ? '+' : '-'}${Math.abs(percent)}%`), g.name).toBe(true);
      for (const key of Object.keys(plain) as (keyof typeof plain)[])
        expect(got[key] / plain[key], `${g.name}: ${key}`).toBeCloseTo(key === `${side} ${part}` ? 1 + percent / 100 : 1, 12);
      // a gain change alone: no swap, plasticity untouched
      expect(g.disruption.swap).toBeUndefined(); expect(g.disruption.plastic).toBeUndefined();
    });
    expect(GAIN_DISRUPTIONS[2].name).toContain('Fig. 9');
  });

  it('gainDisruptionTests runs each of them as a disruption test, in order', () => {
    const robot = presetRobot('adapts'), world = presetWorld('adapts');
    const all = gainDisruptionTests(robot, world, 400, 700, 4);
    expect(all.map((x) => x.name)).toEqual(GAIN_DISRUPTIONS.map((g) => g.name));
    all.forEach((x, i) => expect(x.result).toEqual(disruptionTest(robot, { world, seed: 400, atTime: 700, sourcesAfter: 4, disruption: GAIN_DISRUPTIONS[i].disruption })));
    // The results differ between disruptions (the weights move differently after each)
    expect(new Set(all.map((x) => x.result.weightChange)).size).toBeGreaterThan(5);
  });
});

describe('Figure 5: time to adaptation against time of inversion', () => {
  it('a point is the mean and (population) standard deviation over its trials: actual times of all, times to adaptation of those that adapted', () => {
    // Short trials of the T = 800 preset, which mostly keeps phototaxis through the swap for a while (time to
    // adaptation 0): 12 sources after the swap, four seeds, two times of inversion. The stored Figure 5 points of the
    // presets (with trials that adapt after tens of thousands of time units) are replayed in phototaxisPresets.test.ts.
    const robot = presetRobot('t800'), world = presetWorld('t800'), seeds = [300, 301, 302, 303];
    const [a, b] = adaptationVsInversionTime(robot, world, [500, 1500], seeds, 12);
    const mean = (xs: number[]) => xs.reduce((p, q) => p + q, 0) / xs.length;
    const sd = (xs: number[]) => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));
    for (const [pt, requested] of [[a, 500], [b, 1500]] as const) {
      const trials = seeds.map((seed) => inversionTest(robot, world, seed, requested, 12));
      const ok = trials.filter((t) => t.adapted).map((t) => t.timeToAdaptation);
      expect(pt.requested).toBe(requested);
      expect(pt.runs).toBe(4);
      expect(pt.time).toBeCloseTo(mean(trials.map((t) => t.atTime)), 9);
      expect(pt.timeStd).toBeCloseTo(sd(trials.map((t) => t.atTime)), 9);
      expect(pt.time).toBeGreaterThanOrEqual(requested);
      expect(pt.adapted).toBe(ok.length);
      expect(pt.times).toEqual(trials.map((t) => t.timeToAdaptation));
      if (ok.length) { expect(pt.mean).toBeCloseTo(mean(ok), 9); expect(pt.std).toBeCloseTo(sd(ok), 9); } else { expect(pt.mean).toBeNaN(); expect(pt.std).toBeNaN(); }
    }
    // The four seeds change source at different times, and at least one trial adapts (so the mean is of something)
    expect(a.timeStd).toBeGreaterThan(1);
    expect(a.adapted + b.adapted).toBeGreaterThan(0);
  }, 60000);
});

describe('a life, source by source and window by window, against a direct count', () => {
  const robot = presetRobot('adapts'), world = presetWorld('adapts');

  it('runLifetime: the per-source summaries, the weights at the end of each source and the trace (window means of the firing rates, in-bounds share, distances)', () => {
    const SOURCES = 4, EVERY = 10, steps = Math.round(EVERY / world.dt);
    const life = runLifetime(robot, { world, seed: 6, sources: SOURCES, traceEvery: EVERY, keepWeights: true });
    const sim = new PhotoSim(robot, world, 6);
    expect(Array.from(life.weights!.slice(0, 64))).toEqual(robot.net.weights);
    const want = { t: [] as number[], dist: [] as number[], maxDist: [] as number[], homeo: [] as number[], z: Array.from({ length: N }, () => [] as number[]) };
    const zSum = new Array(N).fill(0);
    let h = 0, dMax = 0, inWindow = 0;
    for (let s = 0; s < SOURCES; s++) {
      const t0 = sim.time;
      sim.nextSource();
      const di = Math.hypot(sim.sx - sim.x, sim.sy - sim.y), w0 = Array.from(sim.net.w);
      let n = 0, near = 0, homeo = 0, dist = 0;
      while (!sim.sourceDone()) {
        const d = Math.sqrt((sim.sx - sim.x) ** 2 + (sim.sy - sim.y) ** 2), bounds = inBounds(sim);
        sim.step();
        n++; dist += d; homeo += bounds; if (d <= 16) near++;
        expect(sim.dist).toBe(d);
        // trace: the state after each step
        for (let i = 0; i < N; i++) zSum[i] += sim.net.z[i];
        h += inBounds(sim); dMax = Math.max(dMax, d);
        if (++inWindow === steps) {
          want.t.push(sim.time); want.dist.push(sim.distance()); want.maxDist.push(dMax); want.homeo.push(h / (steps * N));
          for (let i = 0; i < N; i++) { want.z[i].push(zSum[i] / steps); zSum[i] = 0; }
          h = 0; dMax = 0; inWindow = 0;
        }
      }
      const got = life.sources[s];
      expect(got.index).toBe(s);
      expect(got.t0).toBe(t0);
      expect(got.duration).toBeCloseTo(n * world.dt, 9);
      expect(got.di).toBeCloseTo(di, 12);
      expect(got.df).toBeCloseTo(sim.distance(), 12);
      expect(got.near).toBeCloseTo(near / n, 12);
      expect(got.homeo).toBeCloseTo(homeo / (n * N), 12);
      expect(got.meanDist).toBeCloseTo(dist / n, 9);
      // mean absolute weight change per unit time, over the 64 connections
      expect(got.weightSpeed).toBeCloseTo(w0.reduce((a, w, k) => a + Math.abs(sim.net.w[k] - w), 0) / (64 * n * world.dt), 12);
      expect(Array.from(life.weights!.slice((s + 1) * 64, (s + 2) * 64))).toEqual(Array.from(sim.net.w));
    }
    // This robot does phototaxis and its weights move: none of the figures above is trivially 0
    expect(Math.min(...life.sources.map((x) => x.near))).toBeGreaterThan(0.3);
    expect(Math.max(...life.sources.map((x) => x.near))).toBeLessThan(1);
    expect(Math.max(...life.sources.map((x) => x.weightSpeed))).toBeGreaterThan(1e-5);
    const tr = life.trace!;
    expect(want.t.length).toBeGreaterThan(100);
    expect(Array.from(tr.t)).toEqual(want.t);
    expect(Array.from(tr.dist)).toEqual(want.dist);
    expect(Array.from(tr.maxDist)).toEqual(want.maxDist);
    expect(tr.z).toHaveLength(N);
    for (let i = 0; i < N; i++) {
      expect(tr.z[i]).toHaveLength(want.t.length);
      tr.z[i].forEach((z, k) => expect(z).toBeCloseTo(want.z[i][k], 12));
    }
    tr.homeo.forEach((v, k) => { expect(v).toBeCloseTo(want.homeo[k], 12); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); });
    // the neurons do not all fire alike, and not all the same in every window
    expect(new Set(tr.z.map((a) => a[5].toFixed(6))).size).toBeGreaterThan(4);
  });

  it('PhotoLife: its series per window of 10 time units (largest distance, share of neurons in bounds, the motor neurons\' incoming weights), its sources and its path', () => {
    const AT = 700, STEPS = 12000, win = Math.round(LIFE_WINDOW / world.dt);
    const life = new PhotoLife(robot, world, 6, { at: AT, disruption: { swap: true } });
    for (let k = 0; k < STEPS; k++) life.step();
    // The same life here: at a change of source, the swap (once, at or after its time), then the new source
    const sim = new PhotoSim(robot, world, 6), sources: SourceSummary[] = [];
    const want = { t: [] as number[], maxDist: [] as number[], homeo: [] as number[], motorW: Array.from({ length: 2 * N }, () => [] as number[]) };
    let h = 0, dMax = 0, inWindow = 0, swapAt: { source: number; time: number } | null = null;
    for (let k = 0; k < STEPS; k++) {
      if (sim.sourceDone()) {
        if (sim.sourceIndex >= 0) sources.push(sim.summary());
        if (!swapAt && sim.time >= AT) { sim.swapped = true; swapAt = { source: sim.sourceIndex + 1, time: sim.time }; }
        sim.nextSource();
      }
      sim.step();
      h += inBounds(sim); dMax = Math.max(dMax, sim.dist);
      if (++inWindow === win) {
        want.t.push(sim.time); want.maxDist.push(dMax); want.homeo.push(h / (win * N));
        for (let i = 0; i < N; i++) { want.motorW[i].push(sim.net.w[i * N + ML]); want.motorW[N + i].push(sim.net.w[i * N + MR]); }
        h = 0; dMax = 0; inWindow = 0;
      }
    }
    expect(LIFE_WINDOW).toBe(10);
    expect(life.time).toBe(sim.time);
    expect(life.t).toEqual(want.t);
    expect(life.t).toHaveLength(STEPS / win);
    expect(life.maxDist).toEqual(want.maxDist);
    life.homeo.forEach((v, k) => { expect(v).toBeCloseTo(want.homeo[k], 12); expect(v).toBeGreaterThan(0); expect(v).toBeLessThanOrEqual(1); });
    expect(life.motorW).toEqual(want.motorW);
    expect(life.sources).toEqual(sources);
    expect(life.sources.length).toBeGreaterThanOrEqual(4);
    // the swap: applied once, at the first change of source at or after its time
    expect(life.applied).toEqual([{ ...swapAt!, disruption: { swap: true } }]);
    expect(swapAt!.time).toBeGreaterThanOrEqual(AT);
    expect(life.sources[swapAt!.source - 1].t0).toBeLessThan(AT);
    expect(life.sim.swapped).toBe(true);
    expect(life.latest).toBe(life.applied[0]);
    expect(life.heldOfLast(3)).toEqual({ held: sources.slice(-3).filter(isHeld).length, of: 3 });
    // the path: the last TRAIL_STEPS positions, the newest just before the head
    expect(life.trailLen).toBe(TRAIL_STEPS);
    const newest = (life.trailHead + TRAIL_STEPS - 1) % TRAIL_STEPS;
    expect([life.trailX[newest], life.trailY[newest]]).toEqual([sim.x, sim.y]);
  });
});

describe('the agent module\'s summary', () => {
  it('is the fitness terms of the run\'s sources and the share of them held; a source with exactly half its time near the light is held', () => {
    // A robot that drives straight at a steady speed (no connections, both motor neurons at sigma(1), no noise) past
    // a source that appears 10 away: it is within 4 body radii (16) for the first k steps and never again. With a
    // presentation of exactly 2k steps the time near is exactly a half, which counts as held ("at least half").
    const robot: RobotParams = { net: steady(1, 1), motorGain: 1, sensorGain: 1, gainMode: 'genetic' };
    const state = (T: number): PhotoState => ({
      robot, world: { ...quiet, T, durationJitter: 0, distance: [10, 10] },
      run: { seed: 3, sources: 1, events: [], sampleEvery: 1, recordWeights: 'none' }, weights: { fd: 0.21, fp: 0.64, fh: 0.15 },
    });
    const long = simulatePhoto(state(400)) as PhotoRecording, c = long.channels;
    // the steps within 16 of the source, counted from the recorded path
    const within = Array.from(long.t, (_, k) => Math.hypot(c.sx[k] - c.x[k], c.sy[k] - c.y[k]) <= 16);
    const k = within.filter(Boolean).length;
    expect(k).toBeGreaterThan(20); expect(k).toBeLessThan(400);
    expect(within.lastIndexOf(true)).toBe(k - 1);
    expect(long.t).toHaveLength(2000);
    expect(long.sources![0].near).toBeCloseTo(k / 2000, 12);
    expect(long.summary.held).toBe(0);

    const half = simulatePhoto(state(2 * k * quiet.dt)) as PhotoRecording, src = half.sources!;
    expect(half.t).toHaveLength(2 * k);
    expect(src[0].near).toBe(0.5);
    expect(isHeld(src[0])).toBe(true);
    expect(half.summary.held).toBe(1);
    expect(half.summary.held).toBe(heldFraction(src));
    // one step fewer near the light and it is not
    const short = simulatePhoto(state((2 * k + 2) * quiet.dt)) as PhotoRecording;
    expect(short.sources![0].near).toBeLessThan(0.5);
    expect(short.summary.held).toBe(0);
    // the other entries are the paper's terms over the sources
    const terms = fitnessTerms(src, { fd: 0.21, fp: 0.64, fh: 0.15 });
    expect(half.summary.fp).toBe(0.5);
    expect(half.summary).toMatchObject({ fitness: terms.fitness, fd: terms.fd, fp: terms.fp, fh: terms.fh, sensorOffset: 0 });
  });

  it('on an evolved robot: held is the share of sources with at least half their time near the light, and the samples are one Euler step apart', () => {
    const s: PhotoState = { robot: presetRobot('adapts'), world: presetWorld('adapts'), run: { seed: 11, sources: 5, events: [], sampleEvery: 1, recordWeights: 'motors' }, weights: { fd: 0.21, fp: 0.64, fh: 0.15 } };
    const rec = simulatePhoto(s) as PhotoRecording, src = rec.sources!;
    expect(src).toHaveLength(5);
    expect(rec.summary.held).toBe(src.filter((x) => x.near >= 0.5).length / 5);
    expect(rec.summary.held).toBeGreaterThan(0.5);
    rec.t.forEach((t, k) => expect(t).toBeCloseTo(k * s.world.dt, 9));
    expect(rec.t.length * s.world.dt).toBeCloseTo(src.reduce((a, x) => a + x.duration, 0), 6);
    // the recorded in-bounds share is the count of potentials within [-2, 2], in [0, 1]
    const ch = rec.channels;
    for (let k = 0; k < rec.t.length; k += 37) {
      let n = 0;
      for (let i = 1; i <= N; i++) if (Math.abs(ch[`y${i}`][k] + s.robot.net.biases[i - 1]) <= 2) n++;
      expect(ch.homeo[k]).toBe(n / N);
    }
  });
});
