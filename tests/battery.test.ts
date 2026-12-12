// The light-powered robot of Di Paolo (2003): every formula on hand-computable cases, and the run's bookkeeping.
import { describe, expect, it } from 'vitest';
import { BatterySim, changeScale, defaultBattery, mapIndex, mapValue, PARAMS, reflect, runBattery, settledAt, SETTLE } from '../src/sim/agents/battery/model';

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
  it('starts with random maps in range and an empty battery', () => {
    const s = new BatterySim(c, 3);
    expect(s.E).toBe(0);
    for (let k = 0; k < PARAMS; k++) { expect(s.y[k]).toBeGreaterThanOrEqual(-10); expect(s.y[k]).toBeLessThanOrEqual(10); }
  });

  it('battery: with no light it decays with time constant 2500; light charges it toward 10 times the mean sensor value', () => {
    const s = new BatterySim({ ...c, intensity: [0, 0], sensorNoiseRange: 0 }, 1);
    s.E = 10;
    for (let k = 0; k < 2500 / c.dt; k++) s.step();
    expect(s.E).toBeCloseTo(10 * Math.exp(-1), 2);
    // A sensor reading 10 (saturated) on both sides: E tends to 100
    const t = new BatterySim({ ...c, intensity: [1e9, 1e9], sensorNoiseRange: 0 }, 1);
    t.nextSource();
    t.step();
    expect(t.E).toBeCloseTo((c.dt * (0 + 10 * (t.sL + t.sR) / 2)) / 2500, 12);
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

  it('is deterministic from its seed', () => {
    const a = runBattery(c, 7, { sources: 30 }), b = runBattery(c, 7, { sources: 30 });
    expect(Array.from(a.meanE)).toEqual(Array.from(b.meanE));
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
