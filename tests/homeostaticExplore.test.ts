// Checks behind the claims of the homeostatic-adaptation explorable (src/ui/explore/homeostatic/): the live life
// reproduces the experiments, the single-synapse demonstration does what the text says, and the numbers the text
// quotes match the measurements stored with the presets.

import { describe, expect, it } from 'vitest';
import {
  frozenInversionTest, inversionTest, isHeld, PhotoLife, photoPresets, presetRobot, presetWorld, synapseNet, synWeight,
} from '../src/sim/agents/phototaxis';
import { measured, SWAP_AT, trialSeed } from '../src/ui/explore/homeostatic/homeoData';

const robot = presetRobot('adapts'), world = presetWorld('adapts');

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

  it('only that robot and the three-allele one recover at all; the T = 800 robot keeps phototaxis frozen and loses it plastic', () => {
    for (const p of photoPresets) {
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
    for (const p of photoPresets) for (const o of measured(p.id).frozenInversion) expect(o.looseTime ?? 0).toBe(0);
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
