// Checks behind the claims of the homeostatic-adaptation explorable (src/ui/explore/homeostatic/): the live life
// reproduces the experiments, the single-synapse demonstration does what the text says, and the numbers the text
// quotes are what the experiments give. The numbers are stored with the presets (scripts/phototaxis-experiments.ts)
// and with the battery runs (scripts/battery-experiments.ts); each test here replays the trials its claim rests on
// from the genotype and compares them with the stored record before reading the claim off them. Where replaying
// everything would take minutes, a subset is replayed and the test says which.

import { describe, expect, it } from 'vitest';
import {
  adaptationVsInversionTime, disruptionTest, frozenInversionTest, GAIN_DISRUPTIONS, gainDisruptionTests, inversionTest, isHeld, longTermStability, PhotoLife, photoPresets, PlasticNetwork,
  presetRobot, presetWorld, synapseNet, synPreRate, synWeight, type DisruptionResult,
} from '../src/sim/agents/phototaxis';
import { BATTERY_RUNS, batterySummary, GAIN_AT, gainSeed, measured, storyPace, SWAP_AT, trialSeed, type Outcome } from '../src/ui/explore/homeostatic/homeoData';
import { defaultBattery, runBattery, SETTLE, settledAt } from '../src/sim/agents/battery/model';

const robot = presetRobot('adapts'), world = presetWorld('adapts');
/** The robots of the trials figure in "How often?" (the directional-damping robot is only in section 10 and the sandbox). */
const FIGURE_ROBOTS = photoPresets.filter((p) => p.id !== 'directional');

describe('the live life', () => {
  it('reproduces the inversion experiment step for step: the same swap, the same recovery', () => {
    for (const k of [1, 2]) {
      const d = inversionTest(robot, world, trialSeed(k), SWAP_AT, 300);
      const life = new PhotoLife(robot, world, trialSeed(k), { at: SWAP_AT, disruption: { swap: true } });
      while (life.sources.length < d.atSource + 300 && !life.recovery) life.step();
      expect(life.applied[0].source).toBe(d.atSource);
      expect(life.applied[0].time).toBeCloseTo(d.atTime, 9);
      if (d.adapted) {
        expect(life.recovery!.source).toBe(d.adaptedSource);
        expect(life.recovery!.after).toBeCloseTo(d.timeToAdaptation, 6);
      } else expect(life.recovery).toBeNull();
    }
  }, 60000);

  it('the opening figure plays trial 2 slowly through the swap and the recovery, fast between, in about half a minute', () => {
    const o = measured('adapts').inversion[1], pace = storyPace(o), rec = o.atTime + o.timeToAdaptation!;
    for (let t = 0; t <= o.atTime + 2000; t += 50) expect(pace(t)).toBe(250);
    for (let t = o.atTime + 3000; t <= rec - 3000; t += 50) expect(pace(t)).toBe(5000);
    for (let t = rec - 1000; t <= 36000; t += 50) expect(pace(t)).toBe(400);
    let real = 0, prev = Infinity;
    for (let t = 0; t < 36000; t++) { const s = pace(t); real += 1 / s; if (t > rec - 3000) { expect(s).toBeLessThanOrEqual(prev + 1e-9); prev = s; } }
    expect(real).toBeGreaterThan(25);
    expect(real).toBeLessThan(45);
    // The figure shows 36,000 time units: enough for the swap, the recovery and the ten held sources that mark it
    const life = new PhotoLife(robot, world, trialSeed(2), { at: SWAP_AT, disruption: { swap: true } });
    while (!life.recovery) life.step();
    expect(life.recovery.time).toBeCloseTo(rec, 6);
    expect(life.time).toBeLessThan(36000);
  }, 60000);

  it('and the frozen control', () => {
    const d = frozenInversionTest(robot, world, trialSeed(2), SWAP_AT, 300);
    const life = new PhotoLife(robot, world, trialSeed(2), { at: SWAP_AT, disruption: { swap: true, plastic: false } });
    while (life.sources.length < d.atSource + 300) life.step();
    expect(d.adapted).toBe(false);
    expect(life.recovery).toBeNull();
    // Frozen means frozen: no weight moved after the swap
    expect(life.sim.net.plastic).toBe(false);
    expect(life.motorW.every((a) => a[a.length - 1] === a[Math.ceil(d.atTime / 10)])).toBe(true);
    expect(life.sources.slice(d.atSource).filter(isHeld).length).toBeLessThan(30);
  }, 60000);

  it('with no swap the robot loses phototaxis by itself, after about 190 sources (around t = 75,000)', () => {
    const life = new PhotoLife(robot, world, trialSeed(1));
    let lostAt = -1;
    while (life.sources.length < 260 && lostAt < 0) {
      const n = life.sources.length;
      life.step();
      if (life.sources.length > n && life.sources.length > 60 && life.heldOfLast(10).held === 0) lostAt = life.sources.length;
    }
    // Ten sources in a row lost, the first of them about the 190th
    expect(lostAt - 10).toBeGreaterThan(180);
    expect(lostAt - 10).toBeLessThan(200);
    expect(life.sources[lostAt - 10].t0).toBeGreaterThan(70000);
    expect(life.sources[lostAt - 10].t0).toBeLessThan(80000);
    // Before that it held nearly every source
    expect(life.sources.slice(0, 100).filter(isHeld).length).toBeGreaterThanOrEqual(95);
  }, 60000);
});

describe('the recoveries', () => {
  const lives = [2, 4, 6].map((k) => {
    const l = new PhotoLife(robot, world, trialSeed(k), { at: SWAP_AT, disruption: { swap: true } });
    // Turning: share of steps turning left, before the swap and after recovery
    const pre = [0, 0], post = [0, 0];
    let h = l.sim.heading;
    while (!l.recovery || l.time < l.recovery.time + 8000) {
      l.step();
      const dh = l.sim.heading - h; h = l.sim.heading;
      const s = !l.applied.length ? pre : l.recovery && l.time > l.recovery.time ? post : null;
      if (s) { s[0] += dh > 0 ? 1 : 0; s[1]++; }
    }
    return { l, preLeft: pre[0] / pre[1], postLeft: post[0] / post[1] };
  });
  const change = (l: PhotoLife, from: number, to: number, side: number) => {
    const a = Math.round(from / 10), b = Math.round(to / 10);
    let s = 0;
    for (let k = 0; k < 8; k++) s += Math.abs(l.motorW[side * 8 + k][b] - l.motorW[side * 8 + k][a]);
    return s;
  };

  it('trial 2: weights into the left motor jump in the last tenth before recovery; trials 4 and 6: no motor weight moves then', () => {
    lives.forEach(({ l }, i) => {
      const t0 = l.applied[0].time, t1 = l.recovery!.time, t9 = t0 + 0.9 * (t1 - t0);
      if (i === 0) {
        expect(change(l, t9, t1, 0)).toBeGreaterThan(5);
        expect(change(l, t9, t1, 1)).toBeLessThan(0.5);
      } else expect(change(l, t9, t1, 0) + change(l, t9, t1, 1)).toBeLessThan(0.5);
    });
  });

  it('before the swap the robot turns mostly one way; after recovery almost only that way', () => {
    for (const { preLeft, postLeft } of lives) {
      expect(preLeft).toBeGreaterThan(0.05);
      expect(preLeft).toBeLessThan(0.4);
      expect(postLeft).toBeLessThan(0.01);
    }
  });
});

describe('one plastic synapse', () => {
  const run = (I: number, rule: 0 | 1 | 2 | 3, eta: number, time = 400) => {
    const net = synapseNet(I, rule, eta, 0);
    for (let t = 0; t < time; t += 0.05) net.step(0.05);
    return { x: net.y[1] + net.biases[1], w: synWeight(net), p: net.p[1], net };
  };

  it('R0 with a negative rate brings the neuron back to the edge of its bounds, from above or below', () => {
    const up = run(4, 0, -0.5), down = run(-4, 0, -0.5);
    expect(up.x).toBeLessThanOrEqual(2.05); expect(up.x).toBeGreaterThan(1.95); expect(up.w).toBeLessThan(-0.5);
    expect(down.x).toBeGreaterThanOrEqual(-2.05); expect(down.x).toBeLessThan(-1.95); expect(down.w).toBeGreaterThan(0.5);
  });

  it('R0 with a positive rate drives it further out, until damping stops the weight at the limit', () => {
    const r = run(4, 0, 0.5);
    expect(r.w).toBeGreaterThan(7.9);
    expect(r.x).toBeGreaterThan(10);
  });

  it('R1 with a positive rate can leave the neuron out of bounds with its weight at rest short of the limit', () => {
    const r = run(4, 1, 0.5, 2000);
    expect(r.x).toBeGreaterThan(2.2);
    expect(Math.abs(r.w)).toBeLessThan(7.9);
    const before = r.w;
    r.net.step(0.05);
    expect(Math.abs(synWeight(r.net) - before) / 0.05).toBeLessThan(1e-4);
  });

  it('the sending neuron fires steadily at its upper bound (0.881), whatever the receiving neuron does', () => {
    // In this run the receiving neuron ends far out of bounds, firing at nearly 1
    const r = run(4, 0, 0.5);
    expect(r.net.z[1]).toBeGreaterThan(0.999);
    expect(synPreRate).toBeCloseTo(0.881, 3);
    expect(r.net.z[0]).toBe(synPreRate);
    expect(r.net.y[0]).toBe(0);
    expect(r.net.p[0]).toBe(0);
  });

  it('with no plasticity the receiving neuron rests at y = w z1 + I, its cell potential (no bias, no other input)', () => {
    // synapseNet starts it there; 400 time units later it has not moved (the doc comment of synapseNet)
    const net = synapseNet(0.7, 0, 0, 1.5), rest = 1.5 * synPreRate + 0.7;
    expect(net.y[1]).toBeCloseTo(rest, 12);
    for (let t = 0; t < 400; t += 0.05) net.step(0.05);
    expect(net.y[1]).toBeCloseTo(rest, 12);
    expect(net.y[1] + net.biases[1]).toBeCloseTo(rest, 12);
    expect(net.z[1]).toBeCloseTo(1 / (1 + Math.exp(-rest)), 12);
    expect(synWeight(net)).toBe(1.5);
    // and moved from rest by a new input, it goes to the new rest
    net.input[1] = -1;
    for (let t = 0; t < 40; t += 0.05) net.step(0.05);
    expect(net.y[1]).toBeCloseTo(1.5 * synPreRate - 1, 9);
  });

  it('a neuron exactly at its bound facilitates nothing: a plastic connection into it does not change, and just beyond the bound it does', () => {
    // The reason the sending neuron's bias is 2: the same pair with a plastic connection back into the sender
    const pair = (bias: number) => {
      const net = new PlasticNetwork({ size: 2, taus: [1, 1], biases: [bias, 0], weights: [0, 0, 0, 0], etas: [0, 0, 0.5, 0], rules: [3, 3, 0, 3] });
      for (let t = 0; t < 20; t += 0.05) net.step(0.05);
      return net.w[2];
    };
    expect(pair(2)).toBe(0);
    expect(Math.abs(pair(2.2))).toBeGreaterThan(1e-3);
  });
});

describe('numbers quoted on the page', () => {
  const m = measured('adapts');
  /** The stored record of a preset, with the parts homeoData does not type. */
  interface Stored {
    seeds: { stability: number; inversion: number; fig5: number; gains: number };
    protocol: { stabilitySources: number; inversionAt: number; sourcesAfter: number; gainAt: number; gainSourcesAfter: number };
    stability: { sources: number; held: number; quarters: number[]; stable: boolean }[];
    gains: { name: string; results: Outcome[] }[];
  }
  const stored = (id: string) => photoPresets.find((p) => p.id === id)!.measured as unknown as Stored;
  /** Phototaxis was lost and came back (by the strict reading: ten sources held in a row). */
  const recovers = (o: { adapted: boolean; timeToAdaptation: number | null }) => o.adapted && o.timeToAdaptation! > 0;
  /** A replayed number against a stored one (rounded when stored; null where the replay gives NaN). */
  const near = (got: number, want: number | null, tol: number) => { if (want === null) expect(got).toBeNaN(); else expect(Math.abs(got - want)).toBeLessThan(tol); };
  /** A replayed trial is the stored one (stored times are rounded to 0.1, shares to 2 or 3 places). */
  function sameTrial(r: DisruptionResult, o: Outcome): void {
    expect(r.adapted).toBe(o.adapted);
    near(r.atTime, o.atTime, 0.06);
    near(r.early, o.early, 0.006);
    near(r.timeToAdaptation, o.timeToAdaptation, 0.06);
    near(r.after, o.heldAfter, 6e-4);
    near(r.looseTime, o.looseTime, 0.06);
  }
  /** All ten stored inversion trials of a preset, replayed from its genotype (once) and compared with the record. */
  const replayed = (id: string, frozen = false) => {
    let rs: DisruptionResult[] | null = null;
    return () => (rs ??= Array.from({ length: 10 }, (_, k) => {
      const p = stored(id).protocol, rec = (frozen ? measured(id).frozenInversion : measured(id).inversion)[k];
      const r = (frozen ? frozenInversionTest : inversionTest)(presetRobot(id), presetWorld(id), trialSeed(k + 1), p.inversionAt, p.sourcesAfter);
      sameTrial(r, rec);
      return r;
    }));
  };
  const adaptsTrials = replayed('adapts'), adaptsFrozen = replayed('adapts', true), alleles3Trials = replayed('alleles3');

  it('the swap: the robot that recovers holds none of the ten sources after it in any trial (its ten stored trials, replayed)', () => {
    const rs = adaptsTrials();
    expect(m.inversion).toHaveLength(10);
    expect(stored('adapts').protocol.inversionAt).toBe(SWAP_AT);
    for (const r of rs) { expect(r.early).toBe(0); expect(r.atTime).toBeGreaterThanOrEqual(SWAP_AT); }
  }, 60000);

  it('trials 2, 4 and 6 recover, after about 29,000, 59,000 and 42,000; trial 2 then holds 77% of sources', () => {
    const rs = adaptsTrials();
    expect(rs.map((r, k) => (recovers(r) ? k + 1 : 0)).filter(Boolean)).toEqual([2, 4, 6]);
    expect(Math.round(rs[1].timeToAdaptation / 1000)).toBe(29);
    expect(Math.round(rs[3].timeToAdaptation / 1000)).toBe(59);
    expect(Math.round(rs[5].timeToAdaptation / 1000)).toBe(42);
    expect(rs[1].after).toBeCloseTo(0.77, 2);
    // About 70 sources lost
    expect(rs[1].adaptedSource - rs[1].atSource).toBeGreaterThan(65);
    expect(rs[1].adaptedSource - rs[1].atSource).toBeLessThan(80);
  }, 60000);

  it('with every weight frozen at the swap no trial of any robot recovers (that robot\'s ten frozen trials replayed)', () => {
    for (const r of adaptsFrozen()) expect(recovers(r)).toBe(false);
    // The other robots, as stored: the first three frozen trials of each are replayed in phototaxisPresets.test.ts
    // ("what each preset is for"), the ten of the directional-damping robot below
    for (const p of photoPresets) {
      expect(measured(p.id).frozenInversion).toHaveLength(10);
      for (const o of measured(p.id).frozenInversion) expect(recovers(o)).toBe(false);
    }
  }, 60000);

  it('of the robots in the trials figure, only that robot and the three-allele one recover at all; the T = 800 robot keeps phototaxis frozen and loses it plastic', () => {
    // Replayed in full: the ten trials of the two robots that recover
    expect(adaptsTrials().filter(recovers)).toHaveLength(3);
    expect(alleles3Trials().filter(recovers)).toHaveLength(9);
    // The others as stored (their first three trials, plastic and frozen, are replayed in phototaxisPresets.test.ts)
    for (const p of FIGURE_ROBOTS) {
      const n = measured(p.id).inversion.filter(recovers).length;
      expect(n).toBe(p.id === 'adapts' ? 3 : p.id === 'alleles3' ? 9 : 0);
    }
    const t8 = measured('t800');
    for (const o of t8.frozenInversion) expect(o.heldAfter).toBeGreaterThanOrEqual(0.99);
    for (const o of t8.inversion) expect(o.heldAfter ?? 0).toBeLessThan(0.3);
  }, 60000);

  it('the looser reading: two more trials of that robot recover, all between 21,000 and 25,000 and sooner than by the strict reading; none frozen, for any robot', () => {
    const rs = adaptsTrials();
    const strict = rs.map((r, k) => (recovers(r) ? k : -1)).filter((k) => k >= 0);
    const loose = rs.map((r, k) => (r.looseTime > 0 ? k : -1)).filter((k) => k >= 0);
    expect(loose.length).toBe(strict.length + 2);
    for (const k of strict) expect(loose).toContain(k);
    for (const k of loose) {
      expect(rs[k].looseTime).toBeGreaterThan(21000);
      expect(rs[k].looseTime).toBeLessThan(25000);
    }
    for (const k of strict) expect(rs[k].looseTime).toBeLessThan(rs[k].timeToAdaptation);
    for (const r of adaptsFrozen()) expect(r.looseTime > 0).toBe(false);
    // the other robots of the figure, as stored
    for (const p of FIGURE_ROBOTS) for (const o of measured(p.id).frozenInversion) expect(o.looseTime ?? 0).toBe(0);
  }, 60000);

  it('directional damping (section 10, in the sandbox): recovers in all ten trials; its phototaxis fades from about two thirds to about a third', () => {
    const p = photoPresets.find((x) => x.id === 'directional')!, s = stored('directional');
    expect(presetWorld('directional').dampingDirectional).toBe(true);
    expect(p.evolved.command).toContain('--directional true');
    expect(replayed('directional')().filter(recovers)).toHaveLength(10);
    // Normal life: the three stored runs of 400 sources, replayed
    expect(s.stability).toHaveLength(3);
    s.stability.forEach((row, k) => {
      const st = longTermStability(presetRobot('directional'), presetWorld('directional'), s.seeds.stability + k, s.protocol.stabilitySources);
      near(st.held, row.held, 6e-4);
      st.quarters.forEach((q, i) => near(q, row.quarters[i], 6e-4));
      expect(st.stable).toBe(false);
      expect(st.quarters[0]).toBeGreaterThan(0.6); expect(st.quarters[0]).toBeLessThan(0.72);
      expect(st.quarters[3]).toBeGreaterThan(0.24); expect(st.quarters[3]).toBeLessThan(0.4);
    });
  }, 60000);

  it('directional damping with every weight frozen at the swap: no trial recovers by the strict reading, one by the loose one', () => {
    const rs = replayed('directional', true)();
    expect(rs.filter(recovers)).toHaveLength(0);
    expect(rs.filter((r) => r.looseTime > 0)).toHaveLength(1);
  }, 60000);

  it('three alleles: 9 of 10 trials recover, 8 of them then hold over 80% of the remaining sources; in normal life about 20 sources held, early', () => {
    const rec = alleles3Trials().filter(recovers);
    expect(rec).toHaveLength(9);
    expect(rec.filter((r) => r.after > 0.8)).toHaveLength(8);
    // Normal life: the three stored runs of 400 sources, replayed
    const s = stored('alleles3');
    expect(s.stability).toHaveLength(3);
    s.stability.forEach((row, k) => {
      const st = longTermStability(presetRobot('alleles3'), presetWorld('alleles3'), s.seeds.stability + k, s.protocol.stabilitySources);
      expect(st.sources).toBe(row.sources);
      near(st.held, row.held, 6e-4);
      expect(st.held * st.sources).toBeGreaterThan(15);
      expect(st.held * st.sources).toBeLessThan(25);
      expect(st.quarters.slice(1).every((q) => q === 0)).toBe(true);
    });
  }, 60000);

  it('under half the neurons are in bounds before the swap, and on average the swap does not push more out', () => {
    const rs = adaptsTrials();
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    for (const r of rs) expect(r.homeoBefore).toBeLessThan(0.5);
    expect(mean(rs.map((r) => r.homeoDuring))).toBeGreaterThanOrEqual(mean(rs.map((r) => r.homeoBefore)));
  }, 60000);

  /** A stored point of the Figure 5 experiment on that robot, replayed (five trials; the record is rounded to whole time units). */
  const fig5Point = (k: number) => {
    const s = stored('adapts'), rec = m.fig5[k];
    const [pt] = adaptationVsInversionTime(robot, world, [rec.requested], [0, 1, 2, 3, 4].map((j) => s.seeds.fig5 + j), s.protocol.sourcesAfter);
    expect(pt.adapted).toBe(rec.adapted);
    near(pt.time, rec.time, 0.51); near(pt.mean, rec.mean, 0.51); near(pt.std, rec.std, 0.51);
    return pt;
  };

  it('later swaps, at 1,000 and 2,000: 0 and 1 of 5 trials recover', () => {
    expect(m.fig5.map((p) => p.requested)).toEqual([1000, 2000, 4000, 6000]);
    expect(fig5Point(0).adapted).toBe(0);
    expect(fig5Point(1).adapted).toBe(1);
  }, 60000);

  it('later swaps, at 4,000 and 6,000: 1 and 4 of 5 trials recover, and the times do not rise', () => {
    const at4000 = fig5Point(2), at6000 = fig5Point(3);
    expect(m.fig5.map((p) => p.adapted)).toEqual([0, 1, 1, 4]);
    expect([at4000.adapted, at6000.adapted]).toEqual([1, 4]);
    // against the point at 2,000 (replayed in the test before this one)
    expect(at6000.mean).toBeLessThan(m.fig5[1].mean!);
  }, 60000);

  it('of the robots kept, only the one evolved with half the noise is stable over 400 sources in every test', () => {
    // As stored. Every one of these runs is replayed against its record elsewhere: the three of each robot but the
    // directional one in phototaxisPresets.test.ts ("long-term stability: the recorded run is reproduced" and "what
    // each preset is for"), the directional robot's three in the test of directional damping above.
    for (const p of photoPresets) {
      const st = stored(p.id).stability;
      expect(st).toHaveLength(3);
      expect(st.every((s) => s.stable)).toBe(p.id === 'quiet');
    }
  });

  it('gains: what the text says about the robot that recovers from the swap (its three stored trials of each of the nine changes, replayed)', () => {
    const s = stored('adapts');
    expect(s.protocol.gainAt).toBe(GAIN_AT);
    expect(s.gains.map((g) => g.name)).toEqual(GAIN_DISRUPTIONS.map((g) => g.name));
    const kind = (r: { adapted: boolean; timeToAdaptation: number | null }) => (!r.adapted ? 'no' : r.timeToAdaptation === 0 ? 'kept' : 'rec');
    const runs: Record<string, DisruptionResult[]> = {};
    for (const trial of [1, 2, 3])
      gainDisruptionTests(robot, world, gainSeed(trial), GAIN_AT, s.protocol.gainSourcesAfter).forEach((g, i) => {
        expect(s.gains[i].results).toHaveLength(3);
        sameTrial(g.result, s.gains[i].results[trial - 1]);
        (runs[g.name] ??= []).push(g.result);
      });
    const k = (name: string) => runs[name].map(kind).sort().join(',');
    expect(k('right sensor -25%')).toBe('kept,kept,kept');
    expect(k('right sensor +50%')).toBe('kept,kept,kept');
    expect(k('left sensor -75%')).toBe('kept,rec,rec');
    expect(k('left motor +50%')).toBe('kept,rec,rec');
    expect(k('right motor -40% (Fig. 9)')).toBe('kept,kept,rec');
    for (const n of ['left sensor +100%', 'left motor -50%', 'right motor -50%', 'right motor +50%']) expect(k(n)).toBe('no,no,no');
    for (const n of ['left sensor -75%', 'left motor +50%', 'right motor -40% (Fig. 9)']) for (const r of runs[n]) if (kind(r) === 'rec') expect(r.timeToAdaptation).toBeLessThan(4000);
    // The robot that never recovers from the swap recovers from some motor changes (its three trials of these two, replayed)
    const st = stored('stable');
    for (const name of ['right motor +50%', 'left motor -50%']) {
      const disruption = GAIN_DISRUPTIONS.find((g) => g.name === name)!.disruption, recs = st.gains.find((g) => g.name === name)!.results;
      const rs = recs.map((rec, j) => {
        const r = disruptionTest(presetRobot('stable'), { world: presetWorld('stable'), seed: gainSeed(j + 1), atTime: GAIN_AT, sourcesAfter: st.protocol.gainSourcesAfter, disruption });
        sameTrial(r, rec);
        return r;
      });
      expect(rs.some((r) => kind(r) === 'rec')).toBe(true);
    }
  }, 60000);
});

describe('the light-powered robot (Di Paolo 2003): numbers quoted on the page', () => {
  // The stored runs (scripts/battery-experiments.ts) are 20 robots over 20,000 lights and 10 robots over 200,000
  // lights. A robot's run does not depend on its length, so its start can be replayed alone: replayed here are two
  // whole swap runs (robots 4 and 1), the start of all 20 up to the median settling time or their own, the first half of the two
  // robots that approach the fewest and the most lights, and the start of all 10 alternating runs up to settling.
  // Not replayed (about a quarter of an hour of computing): the 15 times of settling again after the swap but those
  // of robots 1 and 4, and the alternating runs after settling (their shares in bounds and of lights approached).
  const sw = BATTERY_RUNS.swap, alt = BATTERY_RUNS.alternate, half = sw.sources / 2, Emin = defaultBattery.Emin;
  const share = (a: ArrayLike<number>, from: number, to: number) => { let x = 0; for (let s = from; s < to; s++) x += a[s]; return x / (to - from); };
  const med = (xs: number[]) => { const q = [...xs].sort((p, r) => p - r); return q.length % 2 ? q[(q.length - 1) / 2] : (q[q.length / 2 - 1] + q[q.length / 2]) / 2; };

  it('the stored runs are reproduced: robot 4 over 20,000 lights with the swap halfway', () => {
    const rec = sw.results.find((r) => r.seed === 4)!, r = runBattery(defaultBattery, 4, { sources: sw.sources, swapAt: half });
    expect(settledAt(r.meanE, 0, half, Emin)).toBe(rec.settled);
    expect(settledAt(r.meanE, half, sw.sources, Emin)).toBe(rec.resettled);
    expect(share(r.approached, half - 1000, half)).toBeCloseTo(rec.approachedBefore, 3);
  }, 60000);

  it('19 of 20 settle before the swap (median 1,204 lights); the swap breaks 15, all 15 settle again (median 2,305); 5 are not broken', () => {
    const settled = sw.results.filter((r) => r.settled >= 0), lost = sw.results.filter((r) => r.lost);
    expect(sw.results).toHaveLength(20);
    expect(settled).toHaveLength(19);
    expect(med(settled.map((r) => r.settled))).toBe(1204);
    expect(lost).toHaveLength(15);
    expect(lost.every((r) => r.resettled >= 0)).toBe(true);
    expect(med(lost.map((r) => r.resettled))).toBe(2305);
    // the page takes these from batterySummary
    const b = batterySummary();
    expect([b.robots, b.settled, b.medianSettle, b.lost, b.back, b.medianBack]).toEqual([20, 19, 1204, 15, 15, 2305]);
    expect([b.settle, BATTERY_RUNS.settle]).toEqual([SETTLE, SETTLE]);
    // Replayed: the ten robots that settle by light 1,204 do so at the stored light (each run up to SETTLE lights past it)
    const early = settled.filter((r) => r.settled <= 1204);
    expect(early).toHaveLength(10);
    for (const rec of early) {
      const upTo = rec.settled + SETTLE, r = runBattery(defaultBattery, rec.seed, { sources: upTo });
      expect(settledAt(r.meanE, 0, upTo, Emin), `robot ${rec.seed}`).toBe(rec.settled);
    }
  }, 60000);

  it('the other ten robots have not settled by light 1,204 (their runs replayed that far), so 1,204 is the median of the 19 that settle', () => {
    const late = sw.results.filter((r) => !(r.settled >= 0 && r.settled <= 1204)), upTo = 1204 + SETTLE;
    expect(late).toHaveLength(10);
    for (const rec of late) {
      const r = runBattery(defaultBattery, rec.seed, { sources: upTo });
      expect(settledAt(r.meanE, 0, upTo, Emin), `robot ${rec.seed}`).toBe(-1);
    }
    // of them, robot 15 is stored as never settling before the swap (not replayed: 10,000 lights)
    expect(late.filter((r) => r.settled < 0).map((r) => r.seed)).toEqual([15]);
  }, 60000);

  it('robot 1, the first in the live figure: settles after about 1,200 lights and again some thousands after the swap (the whole run replayed)', () => {
    const r1 = sw.results.find((r) => r.seed === 1)!, r = runBattery(defaultBattery, 1, { sources: sw.sources, swapAt: half });
    expect(settledAt(r.meanE, 0, half, Emin)).toBe(r1.settled);
    expect(settledAt(r.meanE, half, sw.sources, Emin)).toBe(r1.resettled);
    // broken by the swap: the battery out of bounds at some light of the next 300
    expect(Array.from(r.meanE.slice(half, half + 300)).some((e) => e < Emin)).toBe(true);
    expect(share(r.approached, half - 1000, half)).toBeCloseTo(r1.approachedBefore, 3);
    expect(Math.round(r1.settled / 100)).toBe(12);
    expect(r1.lost).toBe(true);
    expect(r1.resettled).toBeGreaterThan(2000);
    expect(r1.resettled).toBeLessThan(9000);
  }, 60000);

  it('a settled robot approaches 5% to 63% of the lights, 38% for the median robot', () => {
    const a = sw.results.map((r) => r.approachedBefore).sort((p, q) => p - q);
    expect(Math.round(a[0] * 100)).toBe(5);
    expect(Math.round(a[a.length - 1] * 100)).toBe(63);
    expect(Math.round(((a[9] + a[10]) / 2) * 100)).toBe(38);
    // Replayed: the two extremes, robots 17 and 20, over the 1,000 lights before the swap
    for (const seed of [17, 20]) {
      const rec = sw.results.find((r) => r.seed === seed)!, r = runBattery(defaultBattery, seed, { sources: half });
      expect([a[0], a[a.length - 1]]).toContain(rec.approachedBefore);
      expect(share(r.approached, half - 1000, half)).toBeCloseTo(rec.approachedBefore, 3);
    }
  }, 60000);

  it('with the eyes swapped at every light all 10 robots settle, after 50 to 3,424 lights, and then stay mostly in bounds, approaching about a third of the lights', () => {
    expect(alt.results).toHaveLength(10);
    const s = alt.results.map((r) => r.settled);
    expect(Math.min(...s)).toBe(50);
    expect(Math.max(...s)).toBe(3424);
    const b = batterySummary();
    expect([b.alt, b.altSettled, b.altMin, b.altMax]).toEqual([10, 10, 50, 3424]);
    // Replayed: each run up to SETTLE lights past its settling
    for (const rec of alt.results) {
      const upTo = rec.settled + SETTLE, r = runBattery(defaultBattery, rec.seed, { sources: upTo, alternateFrom: 0 });
      expect(settledAt(r.meanE, 0, upTo, Emin), `robot ${rec.seed}`).toBe(rec.settled);
    }
    // As stored (the 200,000 lights of each run are not replayed)
    for (const r of alt.results) { expect(r.inBoundsAfter!).toBeGreaterThan(0.97); expect(r.approachedEnd).toBeGreaterThan(0.25); expect(r.approachedEnd).toBeLessThan(0.45); }
  }, 60000);
});
