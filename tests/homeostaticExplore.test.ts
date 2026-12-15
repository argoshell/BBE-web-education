// Checks behind the claims of the homeostatic-adaptation explorable (src/ui/explore/homeostatic/): the live life
// reproduces the experiments, the single-synapse demonstration does what the text says, and the numbers the text
// quotes match the measurements stored with the presets.

import { describe, expect, it } from 'vitest';
import {
  frozenInversionTest, inversionTest, isHeld, PhotoLife, photoPresets, presetRobot, presetWorld, synapseNet, synWeight,
} from '../src/sim/agents/phototaxis';
import { BATTERY_RUNS, measured, storyPace, SWAP_AT, trialSeed } from '../src/ui/explore/homeostatic/homeoData';
import { defaultBattery, runBattery, settledAt } from '../src/sim/agents/battery/model';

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

  it('the sending neuron sits at its upper bound and none of its weights change', () => {
    const r = run(4, 0, 0.5);
    expect(r.net.p[0]).toBe(0);
    expect(r.net.w[0]).toBe(0);
    expect(r.net.w[2]).toBe(0);
  });
});

describe('numbers quoted on the page', () => {
  const m = measured('adapts');

  it('the swap: the robot that recovers holds none of the ten sources after it in any trial', () => {
    expect(m.inversion).toHaveLength(10);
    for (const o of m.inversion) expect(o.early).toBe(0);
  });

  it('trials 2, 4 and 6 recover, after about 29,000, 59,000 and 42,000; trial 2 then holds 77% of sources', () => {
    const rec = m.inversion.map((o, k) => (o.adapted && o.timeToAdaptation ? k + 1 : 0)).filter(Boolean);
    expect(rec).toEqual([2, 4, 6]);
    expect(Math.round(m.inversion[1].timeToAdaptation! / 1000)).toBe(29);
    expect(Math.round(m.inversion[3].timeToAdaptation! / 1000)).toBe(59);
    expect(Math.round(m.inversion[5].timeToAdaptation! / 1000)).toBe(42);
    expect(m.inversion[1].heldAfter).toBeCloseTo(0.77, 2);
    // About 70 sources lost
    const d = inversionTest(robot, world, trialSeed(2), SWAP_AT, 300);
    expect(d.adaptedSource - d.atSource).toBeGreaterThan(65);
    expect(d.adaptedSource - d.atSource).toBeLessThan(80);
  }, 30000);

  it('with every weight frozen at the swap no trial of any robot recovers', () => {
    for (const p of photoPresets) for (const o of measured(p.id).frozenInversion) expect(o.adapted && o.timeToAdaptation! > 0).toBe(false);
  });

  it('of the robots in the trials figure, only that robot and the three-allele one recover at all; the T = 800 robot keeps phototaxis frozen and loses it plastic', () => {
    for (const p of FIGURE_ROBOTS) {
      const n = measured(p.id).inversion.filter((o) => o.adapted && o.timeToAdaptation! > 0).length;
      expect(n).toBe(p.id === 'adapts' ? 3 : p.id === 'alleles3' ? 9 : 0);
    }
    const t8 = measured('t800');
    for (const o of t8.frozenInversion) expect(o.heldAfter).toBeGreaterThanOrEqual(0.99);
    for (const o of t8.inversion) expect(o.heldAfter ?? 0).toBeLessThan(0.3);
  });

  it('the looser reading: two more trials of that robot recover, all between 21,000 and 25,000 and sooner than by the strict reading; none frozen, for any robot', () => {
    const strict = m.inversion.map((o, k) => (o.adapted && o.timeToAdaptation ? k : -1)).filter((k) => k >= 0);
    const loose = m.inversion.map((o, k) => (o.looseTime ? k : -1)).filter((k) => k >= 0);
    expect(loose.length).toBe(strict.length + 2);
    for (const k of strict) expect(loose).toContain(k);
    for (const k of loose) {
      expect(m.inversion[k].looseTime!).toBeGreaterThan(21000);
      expect(m.inversion[k].looseTime!).toBeLessThan(25000);
    }
    for (const k of strict) expect(m.inversion[k].looseTime!).toBeLessThan(m.inversion[k].timeToAdaptation!);
    for (const p of FIGURE_ROBOTS) for (const o of measured(p.id).frozenInversion) expect(o.looseTime ?? 0).toBe(0);
  });

  it('directional damping (section 10, in the sandbox): recovers in all ten trials, never frozen by the strict reading and once by the loose one; its phototaxis fades from about two thirds to about a third', () => {
    const p = photoPresets.find((x) => x.id === 'directional')!, d = measured('directional');
    expect(presetWorld('directional').dampingDirectional).toBe(true);
    expect(p.evolved.command).toContain('--directional true');
    const rec = d.inversion.filter((o) => o.adapted && o.timeToAdaptation! > 0);
    expect(d.inversion).toHaveLength(10);
    expect(rec).toHaveLength(10);
    expect(d.frozenInversion.filter((o) => o.adapted && o.timeToAdaptation! > 0)).toHaveLength(0);
    expect(d.frozenInversion.filter((o) => (o.looseTime ?? 0) > 0)).toHaveLength(1);
    const st = (p.measured as { stability: { quarters: number[]; stable: boolean }[] }).stability;
    for (const s of st) {
      expect(s.stable).toBe(false);
      expect(s.quarters[0]).toBeGreaterThan(0.6); expect(s.quarters[0]).toBeLessThan(0.72);
      expect(s.quarters[3]).toBeGreaterThan(0.24); expect(s.quarters[3]).toBeLessThan(0.4);
    }
  });

  it('three alleles: 9 of 10 trials recover, 8 of them then hold over 80% of the remaining sources; in normal life about 20 sources held, early', () => {
    const a = measured('alleles3'), rec = a.inversion.filter((o) => o.adapted && o.timeToAdaptation! > 0);
    expect(rec).toHaveLength(9);
    expect(rec.filter((o) => o.heldAfter! > 0.8)).toHaveLength(8);
    const st = (photoPresets.find((p) => p.id === 'alleles3')!.measured as { stability: { sources: number; held: number; quarters: number[] }[] }).stability;
    for (const s of st) {
      expect(s.held * s.sources).toBeGreaterThan(15);
      expect(s.held * s.sources).toBeLessThan(25);
      expect(s.quarters.slice(1).every((q) => q === 0)).toBe(true);
    }
  });

  it('under half the neurons are in bounds before the swap, and on average the swap does not push more out', () => {
    const rs = Array.from({ length: 10 }, (_, k) => inversionTest(robot, world, trialSeed(k + 1), SWAP_AT, 300));
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    for (const r of rs) expect(r.homeoBefore).toBeLessThan(0.5);
    expect(mean(rs.map((r) => r.homeoDuring))).toBeGreaterThanOrEqual(mean(rs.map((r) => r.homeoBefore)));
  }, 60000);

  it('later swaps: 0, 1, 1 and 4 of 5 trials recover, and the times do not rise', () => {
    expect(m.fig5.map((p) => p.adapted)).toEqual([0, 1, 1, 4]);
    expect(m.fig5[3].mean!).toBeLessThan(m.fig5[1].mean!);
  });

  it('of the robots kept, only the one evolved with half the noise is stable over 400 sources in every test', () => {
    for (const p of photoPresets) {
      const st = (p.measured as { stability: { stable: boolean }[] }).stability;
      expect(st.every((s) => s.stable)).toBe(p.id === 'quiet');
    }
  });

  it('gains: what the text says about the robot that recovers from the swap', () => {
    const g = (p: string, name: string) => (photoPresets.find((x) => x.id === p)!.measured as { gains: { name: string; results: { adapted: boolean; timeToAdaptation: number | null }[] }[] }).gains.find((x) => x.name === name)!.results;
    const kind = (r: { adapted: boolean; timeToAdaptation: number | null }) => (!r.adapted ? 'no' : r.timeToAdaptation === 0 ? 'kept' : 'rec');
    const k = (p: string, name: string) => g(p, name).map(kind).sort().join(',');
    expect(k('adapts', 'right sensor -25%')).toBe('kept,kept,kept');
    expect(k('adapts', 'right sensor +50%')).toBe('kept,kept,kept');
    expect(k('adapts', 'left sensor -75%')).toBe('kept,rec,rec');
    expect(k('adapts', 'left motor +50%')).toBe('kept,rec,rec');
    expect(k('adapts', 'right motor -40% (Fig. 9)')).toBe('kept,kept,rec');
    for (const n of ['left sensor +100%', 'left motor -50%', 'right motor -50%', 'right motor +50%']) expect(k('adapts', n)).toBe('no,no,no');
    for (const n of ['left sensor -75%', 'left motor +50%', 'right motor -40% (Fig. 9)']) for (const r of g('adapts', n)) if (kind(r) === 'rec') expect(r.timeToAdaptation!).toBeLessThan(4000);
    // The robot that never recovers from the swap recovers from some motor changes
    expect(g('stable', 'right motor +50%').some((r) => kind(r) === 'rec')).toBe(true);
    expect(g('stable', 'left motor -50%').some((r) => kind(r) === 'rec')).toBe(true);
  });
});

describe('the light-powered robot (Di Paolo 2003): numbers quoted on the page', () => {
  const sw = BATTERY_RUNS.swap, alt = BATTERY_RUNS.alternate;

  it('the stored runs are reproduced: robot 4 over 20,000 lights with the swap halfway', () => {
    const rec = sw.results.find((r) => r.seed === 4)!, r = runBattery(defaultBattery, 4, { sources: sw.sources, swapAt: sw.sources / 2 });
    expect(settledAt(r.meanE, 0, sw.sources / 2, defaultBattery.Emin)).toBe(rec.settled);
    expect(settledAt(r.meanE, sw.sources / 2, sw.sources, defaultBattery.Emin)).toBe(rec.resettled);
    let a = 0;
    for (let s = sw.sources / 2 - 1000; s < sw.sources / 2; s++) a += r.approached[s];
    expect(a / 1000).toBeCloseTo(rec.approachedBefore, 3);
  }, 60000);

  it('19 of 20 settle before the swap (median 1,204 lights); the swap breaks 15, all 15 settle again (median 2,305); 5 are not broken', () => {
    const settled = sw.results.filter((r) => r.settled >= 0), lost = sw.results.filter((r) => r.lost);
    const med = (xs: number[]) => { const q = [...xs].sort((p, r) => p - r); return q.length % 2 ? q[(q.length - 1) / 2] : (q[q.length / 2 - 1] + q[q.length / 2]) / 2; };
    expect(sw.results).toHaveLength(20);
    expect(settled).toHaveLength(19);
    expect(med(settled.map((r) => r.settled))).toBe(1204);
    expect(lost).toHaveLength(15);
    expect(lost.every((r) => r.resettled >= 0)).toBe(true);
    expect(med(lost.map((r) => r.resettled))).toBe(2305);
  });

  it('robot 1, the first in the live figure: settles after about 1,200 lights and again some thousands after the swap', () => {
    const r1 = sw.results.find((r) => r.seed === 1)!;
    expect(Math.round(r1.settled / 100)).toBe(12);
    expect(r1.lost).toBe(true);
    expect(r1.resettled).toBeGreaterThan(2000);
    expect(r1.resettled).toBeLessThan(9000);
  });

  it('a settled robot approaches 5% to 63% of the lights, 38% for the median robot', () => {
    const a = sw.results.map((r) => r.approachedBefore).sort((p, q) => p - q);
    expect(Math.round(a[0] * 100)).toBe(5);
    expect(Math.round(a[a.length - 1] * 100)).toBe(63);
    expect(Math.round(((a[9] + a[10]) / 2) * 100)).toBe(38);
  });

  it('with the eyes swapped at every light all 10 robots settle, after 50 to 3,424 lights, and then stay mostly in bounds, approaching about a third of the lights', () => {
    expect(alt.results).toHaveLength(10);
    const s = alt.results.map((r) => r.settled);
    expect(Math.min(...s)).toBe(50);
    expect(Math.max(...s)).toBe(3424);
    for (const r of alt.results) { expect(r.inBoundsAfter!).toBeGreaterThan(0.97); expect(r.approachedEnd).toBeGreaterThan(0.25); expect(r.approachedEnd).toBeLessThan(0.45); }
  });
});
