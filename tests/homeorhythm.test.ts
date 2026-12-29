// The claims of the explorable "Rhythms that homeostasis makes and mends" (src/ui/explore/rhythm).
import { describe, expect, it } from 'vitest';
import {
  FULL_HP, heldRhythms, LB, loneNeuron, ONE_NEURON_THRESHOLD, packPlane, PAIRS, PAIR_HP, periodAt, PlasticCircuit, push, PYLORIC, randomCircuit, recover,
  recoverAll, restBias, restCurve, rhythmOf, sampleRoles, STARTS, timingError, UB, unpackPlane, withBiases, cellAt,
} from '../src/sim/analysis/homeorhythm';
import data from '../src/sim/analysis/homeorhythmData.json';
import { RandomState } from '../src/sim/core/random';
import { TRIOS } from '../src/sim/analysis/homeorhythmTrios';

const pair = (id: string) => PAIRS.find((p) => p.id === id)!.circuit;

describe('a neuron that regulates its own bias', () => {
  it('uses the settings of Stolting, Beer & Izquierdo (2023): a target range of 0.25 to 0.75, time constants 20 for biases and 40 for weights', () => {
    // Their Methods: "the upper and lower bounds of the target range will be set to 0.25 and 0.75 and the time constants
    // for the homeostatic equations will be set to tau_w = 40 and tau_b = 20" (after Williams 2005)
    expect([LB, UB]).toEqual([0.25, 0.75]);
    expect(PAIR_HP).toEqual({ tauBias: 20, tauWeight: 40, regulates: [0] });
    expect(FULL_HP).toEqual({ tauBias: 20, tauWeight: 40, regulates: 'all' });
  });

  it('is pushed up when quiet, down when active, and left alone in range', () => {
    expect(push(0)).toBe(1); expect(push(1)).toBe(-1); expect(push(0.25)).toBeCloseTo(0); expect(push(0.5)).toBe(0); expect(push(0.125)).toBeCloseTo(0.5);
  });

  it('settles with weak self-excitation, and never with strong; without plasticity it always rests', () => {
    const swings = (w: number, on: boolean) => { const p = new PlasticCircuit(loneNeuron(w, 4), PAIR_HP); p.run(1500, 0.02, true); if (!on) p.run(200, 0.02, false); return p.oscillates(300, 0.02, on); };
    for (const w of [0, 2, 3, 4, 4.5]) expect(swings(w, true), `w ${w}`).toBe(false);
    for (const w of [5.5, 6, 8, 12]) { expect(swings(w, true), `w ${w}`).toBe(true); expect(swings(w, false), `w ${w}, off`).toBe(false); }
    expect(ONE_NEURON_THRESHOLD).toBeCloseTo(16 / 3);
  });

  it('rests where the curve on the figure says', () => {
    const p = new PlasticCircuit(loneNeuron(3, restBias(3, 0.3)), PAIR_HP); p.setStates([3 * 0.3]); p.run(50, 0.02, false);
    expect(p.o[0]).toBeCloseTo(0.3, 6);
  });
});

describe('three two-neuron circuits', () => {
  const grid = Array.from({ length: 65 }, (_, k) => -16 + k / 2);
  const own = (id: string) => { const r = heldRhythms(pair(id), grid); return grid.filter((_, k) => r[k]); };

  it('A has no rhythm of its own at any bias, B stays among its own, C goes in and out', () => {
    expect(own('needs')).toEqual([]);
    const range = (id: string) => { const p = new PlasticCircuit(pair(id), PAIR_HP); p.run(800, 0.02, true); let lo = 99, hi = -99; for (let k = 0; k < 10000; k++) { p.step(0.02, true); lo = Math.min(lo, p.bias[0]); hi = Math.max(hi, p.bias[0]); } return [lo, hi]; };
    const b = own('free'), [b0, b1] = range('free');
    expect(b[0]).toBeLessThan(b0); expect(b[b.length - 1]).toBeGreaterThan(b1);
    const c = own('some'), [c0, c1] = range('some');
    expect(c[0]).toBeLessThan(c0); expect(c[c.length - 1]).toBe(-1); expect(c0).toBeLessThan(-1.1); expect(c1).toBeGreaterThan(-0.8);
  });

  it('switching off stops A always, B never, and C sometimes', () => {
    const goesOn = (id: string) => Array.from({ length: 24 }, (_, k) => { const p = new PlasticCircuit(pair(id), PAIR_HP); p.run(600 + 3 * k, 0.02, true); p.run(1000, 0.02, false); return p.oscillates(60, 0.02, false); }).filter(Boolean).length;
    expect(goesOn('needs')).toBe(0); expect(goesOn('free')).toBe(24);
    const c = goesOn('some'); expect(c).toBeGreaterThan(3); expect(c).toBeLessThan(21);
  });

  it('A keeps the plasticity’s pace; B and C keep their own', () => {
    const [a, b, c] = ['needs', 'free', 'some'].map((id) => [20, 80].map((t) => periodAt(pair(id), t)!));
    expect(a[1] / a[0]).toBeGreaterThan(2.5); expect(b[1] / b[0]).toBeCloseTo(1, 1); expect(c[1] / c[0]).toBeLessThan(1.1);
  });

  it('the drawn curve holds real equilibria, stable where drawn solid', () => {
    for (const { circuit } of PAIRS) for (const [stable, moves] of [[true, false], [false, true]] as const) {
      const [w11, w12, w21, w22] = circuit.weights, pts = restCurve(circuit).filter((r) => r.stable === stable && r.o > 0.02 && r.o < 0.98), r = pts[pts.length >> 1];
      const y1 = Math.log(r.o / (1 - r.o)) - r.bias, o2 = (y1 - w11 * r.o) / w21, y2 = w12 * r.o + w22 * o2;
      const p = new PlasticCircuit({ ...circuit, biases: [r.bias, circuit.biases[1]] }, PAIR_HP); p.setStates([y1, y2]); p.step(0.02, false); expect(p.o[0]).toBeCloseTo(r.o, 6);
      p.setStates([y1 + 0.01, y2]); let far = 0; for (let k = 0; k < 20000; k++) { p.step(0.02, false); far = Math.max(far, Math.abs(p.o[0] - r.o)); }
      expect(far > 0.05).toBe(moves);
    }
  });
});

describe('random circuits', () => {
  it('mostly need their plasticity once they have a rhythm', () => {
    const r = sampleRoles(0, 300), rhythms = r.needs + r.free + r.some;
    expect(rhythms / 300).toBeGreaterThan(0.35); expect(rhythms / 300).toBeLessThan(0.55); expect(r.needs / rhythms).toBeGreaterThan(0.85);
  });

  it('are counted for the stored survey as this recount of its 2000 two-neuron circuits counts them', () => {
    // The survey as scripts/homeorhythm-search.ts runs it: circuit k of size n from seed 1 + k + 100000 n; five tries
    // from random states, each without plasticity (500 time units, then 50 watched for a rhythm), with it, and with
    // it switched off again. A circuit counts if any try shows a rhythm, and as "always" if all five do.
    const n = 2, dt = 0.1, out = { n, never: 0, off: 0, offAlways: 0, on: 0, onAlways: 0 };
    for (let k = 0; k < data.circuits; k++) {
      const rs = new RandomState(1 + k + n * 100000), c = randomCircuit(n, rs);
      let never = 0, on = 0, off = 0;
      for (let q = 0; q < data.tries; q++) {
        const y = Array.from({ length: n }, () => rs.uniformRandom(-16, 16));
        const a = new PlasticCircuit(c, FULL_HP); a.setStates(y); a.run(500, dt, false); if (a.oscillates(50, dt, false)) never++;
        const b = new PlasticCircuit(c, FULL_HP); b.setStates(y); b.run(500, dt, true); if (b.oscillates(50, dt, true)) on++;
        b.run(500, dt, false); if (b.oscillates(50, dt, false)) off++;
      }
      if (never) out.never++;
      if (on) out.on++;
      if (on === data.tries) out.onAlways++;
      if (off) out.off++;
      if (off === data.tries) out.offAlways++;
    }
    // Stored: 7 never regulated, 902 with plasticity (880 on every try), 44 with it switched off (20 on every try).
    // The recount gives the same numbers where this test was written; 3 either way allowed for another JS engine's rounding.
    const stored = data.sizes.find((q) => q.n === n)!;
    expect([data.circuits, data.tries]).toEqual([2000, 5]);
    for (const key of ['never', 'off', 'offAlways', 'on', 'onAlways'] as const) expect(Math.abs(out[key] - stored[key]), key).toBeLessThanOrEqual(3);
  }, 120000);

  it('give the survey’s shares, near the paper’s 48% for two neurons with plasticity and 5% for eight without', () => {
    const s = (n: number) => data.sizes.find((q) => q.n === n)!, share = (v: number) => v / data.circuits;
    expect(share(s(2).on)).toBeCloseTo(0.45, 2); expect(share(s(8).never)).toBeCloseTo(0.04, 2); expect(share(s(8).on)).toBeGreaterThan(0.99); expect(share(s(8).off)).toBeCloseTo(0.3, 2);
    for (const q of data.sizes) { expect(q.on).toBeGreaterThan(2 * q.off); if (q.n > 1) expect(q.off).toBeGreaterThan(q.never); }
  });
});

describe('the stomach’s rhythm', () => {
  it('is found in every evolved circuit, close to the lobster’s timing', () => {
    expect(data.trios.length).toBe(94);
    for (const t of data.trios) { const r = rhythmOf(t); expect(r.kind).toBe(PYLORIC); expect(timingError(r)).toBeLessThan(0.6); expect(Math.max(...t.taus)).toBeLessThanOrEqual(2); }
  });

  it('is on the stored planes where the model puts it', () => {
    for (const { trio, plane } of TRIOS) for (let k = 7; k < plane.kind.length; k += 397) {
      const r = rhythmOf(withBiases(trio, cellAt(plane.n, k % plane.n), cellAt(plane.n, Math.floor(k / plane.n))));
      expect(r.kind).toBe(plane.kind[k]); expect(r.avg[0]).toBeCloseTo(plane.lp[k], 1); expect(r.avg[2]).toBeCloseTo(plane.pd[k], 1);
    }
  });

  const back = (i: number, t = TRIOS[i].targets) => recoverAll(TRIOS[i].trio, t).filter((r) => r.end.kind === PYLORIC).length;
  it('comes back after every knock in circuit 1, some in circuit 2 and none in circuit 3', () => {
    expect(back(0)).toBe(STARTS.length);
    const two = back(1); expect(two).toBeGreaterThan(0); expect(two).toBeLessThan(STARTS.length);
    expect(back(2)).toBe(0);
    // Takes about 5 s on a CI runner: more than the default limit allows
  }, 30000);

  it('has averages of its own in circuit 1, few in circuit 2; in circuit 3 raising LP’s bias lowers its average', () => {
    // Share of right-order cells whose averages (to 0.02) no other kind of cell has
    const alone = (i: number) => { const p = TRIOS[i].plane, key = (k: number) => `${Math.round(p.lp[k] * 50)},${Math.round(p.pd[k] * 50)}`, wrong = new Set<string>(); let n = 0, own = 0;
      p.kind.forEach((v, k) => { if (v !== PYLORIC) wrong.add(key(k)); }); p.kind.forEach((v, k) => { if (v === PYLORIC) { n++; if (!wrong.has(key(k))) own++; } }); return own / n; };
    expect(alone(1)).toBeLessThan(0.2);
    expect(alone(0)).toBeGreaterThan(2 * alone(1));
    const slope = (i: number) => { const p = TRIOS[i].plane; let up = 0, down = 0; for (let k = 0; k < p.kind.length - 1; k++) if (k % p.n < p.n - 1 && p.kind[k] === PYLORIC && p.kind[k + 1] === PYLORIC) { if (p.lp[k + 1] > p.lp[k]) up++; else if (p.lp[k + 1] < p.lp[k]) down++; } return [up, down]; };
    expect(slope(2)[0]).toBeLessThan(0.05 * slope(2)[1]); expect(slope(0)[1]).toBeLessThan(0.05 * slope(0)[0]);
  });

  it('can be brought back from all 25 knocks in most circuits', () => {
    const n = data.trios.filter((t) => t.back === 25).length;
    expect(n).toBeGreaterThan(50); expect(n).toBeLessThan(94);
  });

  it('the stored count of knocks a circuit comes back from is what the model gives: all 25 for circuit 1, 7 for the circuit of seed 11', () => {
    // As scripts/homeorhythm-search.ts counts: LP's and PD's biases knocked to each of 25 places (-10, -5, 0, 5, 10
    // each), regulated toward the stored targets for 20000 time units; back if the rhythm at the end is pyloric
    for (const seed of [TRIOS[0].seed, 11]) {
      const t = data.trios.find((q) => q.seed === seed)!;
      let ok = 0;
      for (const a of [-10, -5, 0, 5, 10]) for (const b of [-10, -5, 0, 5, 10]) if (recover(t, [a, b], { lp: t.targets[0], pd: t.targets[1] }, 20000, 20000).end.kind === PYLORIC) ok++;
      expect(ok, `seed ${seed}`).toBe(t.back);
    }
    expect(data.trios.find((q) => q.seed === TRIOS[0].seed)!.back).toBe(25);
    expect(data.trios.find((q) => q.seed === 11)!.back).toBe(7);
  }, 120000);

  it('stores a plane as digits: kinds one each, averages rounded to hundredths (at most 99) as two each, and reads it back', () => {
    const plane = { n: 2, kind: Uint8Array.from([0, 1, 2, 3]), lp: Float32Array.from([0, 0.254, 0.5, 1]), pd: Float32Array.from([0.999, 0.012, 0.996, 0.337]) };
    const stored = packPlane(plane);
    expect(stored).toEqual({ n: 2, kind: '0123', lp: '00255099', pd: '99019934' });
    const back = unpackPlane(stored);
    expect(back.n).toBe(2);
    expect(Array.from(back.kind)).toEqual([0, 1, 2, 3]);
    expect(Array.from(back.lp)).toEqual([0, 0.25, 0.5, 0.99].map((v) => expect.closeTo(v, 6)));
    expect(Array.from(back.pd)).toEqual([0.99, 0.01, 0.99, 0.34].map((v) => expect.closeTo(v, 6)));
    // The planes stored for the page are in that form: 81 x 81 cells
    for (const { plane: p } of TRIOS) { expect(p.n).toBe(81); expect(p.kind.length).toBe(81 * 81); expect(p.lp.length).toBe(81 * 81); expect(Math.max(...p.lp)).toBeLessThanOrEqual(0.99 + 1e-6); }
  });
});
