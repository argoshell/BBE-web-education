// The light-powered robot of Di Paolo (2003): every formula on hand-computable cases, and the run's bookkeeping.
import { describe, expect, it } from 'vitest';
import { RandomState } from '../src/sim/core/random';
import { APPROACH, BatterySim, changeScale, defaultBattery, mapIndex, mapValue, PARAMS, reflect, runBattery, settledAt, SETTLE } from '../src/sim/agents/battery/model';

const c = defaultBattery;

describe('maps', () => {
  const y = [5, -3, 7, 1]; // the paper's Figure 5
  it('pass through their four points, are linear between them and flat beyond the ends', () => {
    expect(mapValue(0, y, 0, c.innerX, 10)).toBe(5);
    expect(mapValue(10 / 3, y, 0, c.innerX, 10)).toBeCloseTo(-3, 12);
    expect(mapValue(20 / 3, y, 0, c.innerX, 10)).toBeCloseTo(7, 12);
    expect(mapValue(10, y, 0, c.innerX, 10)).toBe(1);
    expect(mapValue(12, y, 0, c.innerX, 10)).toBe(1);
    expect(mapValue(-1, y, 0, c.innerX, 10)).toBe(5);
    expect(mapValue(5, y, 0, c.innerX, 10)).toBeCloseTo(2, 12);
    // the zero crossing of Figure 5 between the second and third points
    expect(mapValue(10 / 3 + (3 / 10) * (10 / 3), y, 0, c.innerX, 10)).toBeCloseTo(0, 12);
  });
  it('are indexed by sensor and motor', () => {
    expect([mapIndex(0, 0), mapIndex(0, 1), mapIndex(1, 0), mapIndex(1, 1)]).toEqual([0, 1, 2, 3]);
  });
});

describe('random change', () => {
  it('none within bounds; soft bounds ramp from 0 at the bound to 1 at E1 and E2; hard bounds are all or nothing', () => {
    expect(changeScale(3, c)).toBe(0);
    expect(changeScale(20, c)).toBe(0);
    expect(changeScale(10, c)).toBe(0);
    expect(changeScale(1.75, c)).toBeCloseTo(0.5, 12);
    expect(changeScale(0.5, c)).toBe(1);
    expect(changeScale(0, c)).toBe(1);
    expect(changeScale(25, c)).toBeCloseTo(0.5, 12);
    expect(changeScale(40, c)).toBe(1);
    expect(changeScale(2.9, { ...c, soft: false })).toBe(1);
  });
  it('reflects parameters back into [0, 1]', () => {
    expect(reflect(-0.1)).toBeCloseTo(0.1, 15);
    expect(reflect(1.2)).toBeCloseTo(0.8, 15);
    expect(reflect(0.4)).toBe(0.4);
    expect(reflect(2.3)).toBeCloseTo(0.3, 12);
  });
});

describe('the robot', () => {
  it('starts with an empty battery and random maps: the first sixteen draws of its seed, spread over the maps\' range', () => {
    const s = new BatterySim(c, 3);
    expect(s.E).toBe(0);
    // The environment's stream is RandomState(seed); each parameter is uniform in [0, 1] and its map value is -10 + 20 p
    const env = new RandomState(3);
    for (let k = 0; k < PARAMS; k++) {
      const p = env.uniformRandom(0, 1);
      expect(s.p[k]).toBe(p);
      expect(s.y[k]).toBeCloseTo(-10 + 20 * p, 12);
    }
    // Another range: the same parameters decode to it (lower end + width times p)
    const t = new BatterySim({ ...c, yRange: [2, 5] }, 3);
    for (let k = 0; k < PARAMS; k++) expect(t.y[k]).toBeCloseTo(2 + 3 * s.p[k], 12);
    // Sixteen different values, not one value sixteen times
    expect(new Set(Array.from(s.p)).size).toBe(PARAMS);
  });

  it('battery: with no light it decays with time constant 2500; with both sensors at their maximum it charges toward 100', () => {
    const s = new BatterySim({ ...c, intensity: [0, 0], sensorNoiseRange: 0 }, 1);
    s.E = 10;
    for (let k = 0; k < 2500 / c.dt; k++) s.step();
    expect(s.E).toBeCloseTo(10 * Math.exp(-1), 2);
    // Sensors held at 10 whatever the light (a constant 20 added to each, clipped to 10): tau dE/dt = -E + 10 (10 + 10) / 2,
    // so by Euler steps from 0, E after n steps is 100 (1 - (1 - dt / tau)^n)
    const t = new BatterySim({ ...c, sensorNoiseMean: 20, sensorNoiseRange: 0 }, 1);
    t.step();
    expect([t.sL, t.sR]).toEqual([10, 10]);
    expect(t.E).toBeCloseTo((100 * c.dt) / 2500, 12);
    for (let k = 1; k < 5000; k++) t.step();
    expect(t.E).toBeCloseTo(100 * (1 - (1 - c.dt / 2500) ** 5000), 9);
    // One sensor at 10 and the other at 0 would give half of that: the charge is the mean of the two, 5 here
    const u = new BatterySim({ ...c, sensorNoiseMean: 5, sensorNoiseRange: 0, intensity: [0, 0] }, 1);
    u.step();
    expect([u.sL, u.sR]).toEqual([5, 5]);
    expect(u.E).toBeCloseTo((50 * c.dt) / 2500, 12);
  });

  it('maps change only while the battery is out of bounds', () => {
    const s = new BatterySim(c, 2);
    s.E = 10;
    const before = Float64Array.from(s.p);
    s.nextSource();
    s.step();
    expect(Array.from(s.p)).toEqual(Array.from(before));
    s.E = 0;
    s.step();
    expect(Array.from(s.p)).not.toEqual(Array.from(before));
    // a step of the walk is small: sigma 0.001 per parameter
    for (let k = 0; k < PARAMS; k++) expect(Math.abs(s.p[k] - before[k])).toBeLessThan(0.006);
  });

  it('the random change has mean 0 and standard deviation sigma with the battery empty, and half of it halfway up the soft bound', () => {
    // The battery held at 0 (full change) for 500 steps: 8000 changes, whose root mean square is sigma = 0.001 to within
    // a few percent and whose mean is 0 to within a few standard errors (0.001 / sqrt(8000) = 1.1e-5)
    const s = new BatterySim(c, 2);
    let sum = 0, sq = 0, n = 0;
    for (let step = 0; step < 500; step++) {
      s.E = 0;
      const before = Float64Array.from(s.p);
      s.step();
      for (let k = 0; k < PARAMS; k++) { const d = s.p[k] - before[k]; sum += d; sq += d * d; n++; }
    }
    expect(n).toBe(8000);
    expect(Math.sqrt(sq / n)).toBeGreaterThan(0.00095);
    expect(Math.sqrt(sq / n)).toBeLessThan(0.00105);
    expect(Math.abs(sum / n)).toBeLessThan(5e-5);
    // Same seed, same draws: at E = 1.75, halfway between E1 = 0.5 and the lower bound 3, every change is half as large
    const a = new BatterySim(c, 2), b = new BatterySim(c, 2), start = Float64Array.from(a.p);
    a.E = 0; b.E = 1.75;
    a.step(); b.step();
    expect(b.scale).toBeCloseTo(0.5, 12);
    for (let k = 0; k < PARAMS; k++) expect(b.p[k] - start[k]).toBeCloseTo((a.p[k] - start[k]) / 2, 12);
  });

  it('swapping exchanges what each sensor sends to the maps', () => {
    const a = new BatterySim(c, 5), b = new BatterySim(c, 5);
    b.swapped = true;
    a.nextSource(); b.nextSource();
    a.step(); b.step();
    // same world, same noise draws: the swapped robot's maps see the other sensor's value
    expect(b.sL).toBe(a.sR);
    expect(b.sR).toBe(a.sL);
  });

  it('with alternation the sensors are exchanged at every new light', () => {
    const s = new BatterySim(c, 5);
    s.alternate = true;
    const seen: boolean[] = [];
    for (let k = 0; k < 4; k++) { s.nextSource(); seen.push(s.swapped); }
    expect(seen).toEqual([false, true, false, true]);
  });

  it('is deterministic from its seed, and another seed gives another run', () => {
    const a = runBattery(c, 7, { sources: 30 }), b = runBattery(c, 7, { sources: 30 });
    expect(Array.from(a.meanE)).toEqual(Array.from(b.meanE));
    expect(Array.from(runBattery(c, 8, { sources: 30 }).meanE)).not.toEqual(Array.from(a.meanE));
  });

  it('a run\'s bookkeeping: per light the mean battery level, the closest approach and whether it came within 25; samples; the share of time changing', () => {
    // The same robot stepped here one light at a time, with the sensors swapped when light 2 appears
    const run = runBattery(c, 11, { sources: 6, swapAt: 2, recordEvery: 10 });
    const sim = new BatterySim(c, 11);
    const t: number[] = [], E: number[] = [], dist: number[] = [], maps: number[] = [];
    let changing = 0, steps = 0;
    for (let s = 0; s < 6; s++) {
      sim.nextSource();
      if (s === 2) sim.swapped = true;
      expect(sim.swapped, `light ${s}`).toBe(s >= 2);
      let sum = 0, n = 0, near = Infinity;
      while (!sim.sourceDone()) {
        if (sim.E < c.Emin || sim.E > c.Emax) changing++;
        sim.step();
        steps++; n++; sum += sim.E;
        near = Math.min(near, sim.distance());
        // every 10 time units: 50 steps of 0.2
        if (steps % 50 === 0) { t.push(steps * c.dt); E.push(sim.E); dist.push(sim.distance()); maps.push(...sim.y); }
      }
      // A light lasts 75 to 125 time units
      expect(n).toBeGreaterThanOrEqual(375);
      expect(n).toBeLessThanOrEqual(625);
      expect(run.meanE[s]).toBeCloseTo(sum / n, 5);
      expect(run.closest[s]).toBeCloseTo(near, 4);
      expect(run.approached[s]).toBe(near < 25 ? 1 : 0);
    }
    expect(APPROACH).toBe(25);
    expect(t.length).toBeGreaterThan(40);
    expect(Array.from(run.t)).toEqual(t);
    expect(Array.from(run.E)).toEqual(Array.from(Float32Array.from(E)));
    expect(Array.from(run.dist)).toEqual(Array.from(Float32Array.from(dist)));
    expect(Array.from(run.maps)).toEqual(Array.from(Float32Array.from(maps)));
    expect(run.maps.length).toBe(16 * t.length);
    // The battery starts empty, below its lower bound, so the maps change for a while
    expect(changing).toBeGreaterThan(0);
    expect(run.changing).toBeCloseTo(changing / steps, 12);
    // Without recordEvery there are no samples; the per-light records are the same
    const bare = runBattery(c, 11, { sources: 6, swapAt: 2 });
    expect(bare.t.length).toBe(0);
    expect(Array.from(bare.meanE)).toEqual(Array.from(run.meanE));
  });

  it('swapAt changes the run from that light on and not before; alternateFrom makes its first exchange at the light after it', () => {
    const plain = runBattery(c, 11, { sources: 6 }), swap = runBattery(c, 11, { sources: 6, swapAt: 2 }), alt = runBattery(c, 11, { sources: 6, alternateFrom: 2 });
    expect(Array.from(swap.closest.slice(0, 2))).toEqual(Array.from(plain.closest.slice(0, 2)));
    expect(swap.closest[2]).not.toBe(plain.closest[2]);
    // Alternation set at light 2 exchanges the sensors at every NEW light after it, so light 2 itself runs as before
    // (the same robot stepped here shows the sequence), and the run departs from the plain one at light 3
    expect(Array.from(alt.closest.slice(0, 3))).toEqual(Array.from(plain.closest.slice(0, 3)));
    expect(alt.closest[3]).not.toBe(plain.closest[3]);
    const sim = new BatterySim(c, 11), seen: boolean[] = [], closest: number[] = [];
    for (let s = 0; s < 6; s++) {
      sim.nextSource();
      if (s === 2) sim.alternate = true;
      seen.push(sim.swapped);
      let near = Infinity;
      while (!sim.sourceDone()) { sim.step(); near = Math.min(near, sim.distance()); }
      closest.push(Math.fround(near));
    }
    expect(seen).toEqual([false, false, false, true, false, true]);
    expect(Array.from(alt.closest)).toEqual(closest);
  });
});

describe('settling', () => {
  it('is the first light that starts SETTLE lights in a row with the mean battery level above the lower bound', () => {
    const e = new Float32Array(2000).fill(1);
    for (let s = 300; s < 2000; s++) e[s] = 5;
    e[600] = 2; // a dip resets the count
    expect(settledAt(e, 0, 2000, 3)).toBe(601);
    expect(settledAt(e, 1000, 2000, 3)).toBe(0);
    expect(settledAt(e, 1600, 2000, 3)).toBe(-1);
    expect(SETTLE).toBe(500);
  });
});
