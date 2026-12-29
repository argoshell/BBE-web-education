// "Several behaviours, one circuit" (Williams & Beer 2013): the site's evolved agents and every claim the explorable
// makes about them (src/sim/analysis/onecircuit.ts).
import { describe, expect, it } from 'vitest';
import presets from '../src/sim/agents/minimal/multiPresets.json';
import { decodeMulti, MULTI_CONDITIONS, multiScore, runMulti } from '../src/sim/agents/minimal/multieffector';
import {
  BEST_MULTI, generalization, multiAgent, offsetGrid, playback, playbackMeans, removal, switching, timeGrid,
} from '../src/sim/analysis/onecircuit';

describe('several behaviours, one circuit', () => {
  it('reproduces every stored agent’s fitness, the best above 97%', () => {
    // Within a point: another JS engine's last-digit rounding can flip a walking trial (see below)
    for (const a of presets.agents) expect(Math.abs(multiScore(decodeMulti(a.genome)) - a.fitness), `seed ${a.seed}`).toBeLessThan(0.01);
    expect(presets.agents.find((a) => a.seed === BEST_MULTI)!.fitness).toBeGreaterThan(0.97);
    for (const a of presets.agents) expect(a.fitness).toBeGreaterThan(0.95);
  });

  it('catches nearly every circle with wheels, most walking', () => {
    const g = generalization(31);
    expect(g.mean.wheels).toBeGreaterThan(0.97);
    expect(g.mean.both).toBeGreaterThan(0.97);
    expect(g.mean.walking).toBeGreaterThan(0.88);
    expect(g.mean.walking).toBeLessThan(0.95);
  });

  it('has circles it catches with wheels but misses walking, far to the right (the goal)', () => {
    const c = multiAgent();
    const hits: number[] = [];
    for (let o = -150; o <= 150; o += 5) if (runMulti(c, o, 'wheels').perf >= 0.9 && runMulti(c, o, 'walking').perf < 0.7) hits.push(o);
    expect(hits.length).toBeGreaterThanOrEqual(2);
    expect(Math.min(...hits)).toBeGreaterThan(100);
  });

  it('mirrored trials agree until rounding differences grow, then walking catches on one side only', () => {
    const c = multiAgent();
    const a = runMulti(c, 120, 'walking', {}, true, 1), b = runMulti(c, -120, 'walking', {}, true, 1);
    for (let k = 0; k < a.t.length && a.t[k] < 30; k++) expect(Math.abs(a.x[k] + b.x[k])).toBeLessThan(1e-9);
    expect(Math.abs(a.perf - b.perf)).toBeGreaterThan(0.2);
  });

  it('does worse with any condition’s commands played into another body; walking’s fail worst', () => {
    const p = playback(31), m = playbackMeans(p);
    for (const from of MULTI_CONDITIONS) for (const to of MULTI_CONDITIONS) if (to !== from)
      expect(m.played[from][to]!, `${from} > ${to}`).toBeLessThan(m.normal[to] - 0.05);
    expect(m.played.walking.wheels!).toBeLessThan(0.3);
    expect(m.played.walking.both!).toBeLessThan(0.3);
    expect(m.played.wheels.both!).toBeGreaterThan(0.8);
    expect(m.played.both.wheels!).toBeGreaterThan(0.8);
    // So wheels only and both are the most alike
    const lowest = Math.min(m.played.wheels.walking!, m.played.both.walking!, m.played.walking.wheels!, m.played.walking.both!);
    expect(lowest).toBeLessThan(Math.min(m.played.wheels.both!, m.played.both.wheels!));
  }, 60000);

  it('needs the circle in view until late: no better than standing still without it, about 80% when it vanishes halfway', () => {
    for (const cond of MULTI_CONDITIONS) {
      const r = removal(cond, [0, 110], 21);
      expect(r.perf[0], cond).toBeLessThan(0.52);
      expect(r.perf[1], cond).toBeGreaterThan(0.7);
      expect(r.perf[1], cond).toBeLessThan(0.86);
      expect(r.normal, cond).toBeGreaterThan(0.9);
    }
    // Walking gains steadily; with wheels some late removals still cost a good deal
    const walk = removal('walking', [40, 80, 120, 160], 21).perf;
    for (let k = 1; k < walk.length; k++) expect(walk[k]).toBeGreaterThan(walk[k - 1]);
    const wheels = removal('wheels', timeGrid(5).filter((t) => t >= 150 && t < 220), 21);
    expect(Math.min(...wheels.perf)).toBeLessThan(0.85);
  }, 60000);

  // Walking amplifies last-digit rounding differences between JS engines (the page says so), so these margins allow a
  // point or two either way: Node and Chromium give 85.5% and 86.8% for the worst switch.
  it('copes with every switch of body: not much below 85%, the costliest into walking only', () => {
    const times = timeGrid(5);
    const all = MULTI_CONDITIONS.map((from) => ({ from, ...switching(from, times, 21) }));
    let worst = { v: 1, to: '' };
    for (const a of all) for (const [to, v] of Object.entries(a.perf)) {
      const m = Math.min(...v!);
      expect(m, `${a.from} > ${to}`).toBeGreaterThan(0.82);
      if (m < worst.v) worst = { v: m, to };
    }
    expect(worst.to).toBe('walking');
    // Out of walking costs nothing below walking's own score
    const fromWalk = all.find((a) => a.from === 'walking')!;
    const own = generalization(21).mean.walking;
    for (const v of Object.values(fromWalk.perf)) expect(Math.min(...v!)).toBeGreaterThanOrEqual(own - 1e-9);
  }, 60000);
});

describe('the grids the figures are drawn over', () => {
  it('times run from 0 to the end of the fall (220 time units), ends included', () => {
    expect(timeGrid(55)).toEqual([0, 55, 110, 165, 220]);
    const fine = timeGrid(5);
    expect(fine.length).toBe(45);
    expect(fine[0]).toBe(0);
    expect(fine[1]).toBe(5);
    expect(fine[44]).toBe(220);
    // A step that does not divide the fall stops short of its end
    expect(timeGrid(100)).toEqual([0, 100, 200]);
  });

  it('offsets run evenly from -150 to 150, ends included', () => {
    expect(offsetGrid(7)).toEqual([-150, -100, -50, 0, 50, 100, 150]);
    expect(offsetGrid(2)).toEqual([-150, 150]);
  });

  it('a removal or a switch at each time is the trial itself with that event, averaged over the offsets', () => {
    const c = multiAgent(), offsets = offsetGrid(5);
    const r = removal('wheels', [100, 200], 5);
    expect(r.times).toEqual([100, 200]);
    [100, 200].forEach((t, k) => expect(r.perf[k]).toBeCloseTo(offsets.reduce((a, o) => a + runMulti(c, o, 'wheels', { removeAt: t }).perf, 0) / 5, 12));
    expect(r.normal).toBeCloseTo(offsets.reduce((a, o) => a + runMulti(c, o, 'wheels').perf, 0) / 5, 12);
    // Taking the circle away early costs more than taking it away late
    expect(r.perf[0]).toBeLessThan(r.perf[1]);
  });
});
