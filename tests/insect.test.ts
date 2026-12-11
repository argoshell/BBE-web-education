import { describe, expect, it } from 'vitest';
import { grownBody, hullContains, Insect, insectCircuit, type InsectController } from '../src/sim/agents/hexapod/body';
import { decodeInsect, defaultInsectRun, encodeInsect, evaluateInsect, insectFromWalker, insectGait, makeInsect, type InsectRun } from '../src/sim/agents/hexapod/insect';
import insectJson from '../src/sim/agents/hexapod/insectWalker.json';
import legsJson from '../src/sim/agents/hexapod/insectLegs.json';
import { hillSlope } from '../src/sim/agents/hexapod/terrain';
import { defaultRun, makeAgent } from '../src/sim/agents/legged/walker';
import { RandomState } from '../src/sim/core/random';
import { WALKERS, type WalkerId } from '../src/ui/explore/walker/walkers';

const mixed = WALKERS.mixed.params();
const uncoupled: InsectController = { leg: mixed.circuit, sensorWeights: mixed.sensorWeights, cross: [0, 0, 0, 0, 0], inter: [0, 0, 0, 0, 0] };

describe('six-legged insect', () => {
  it('support polygon: convex hull containment', () => {
    const tri: [number, number][] = [[10, -10], [0, 10], [-10, -10]];
    expect(hullContains(tri, 0, 0)).toBe(true);
    expect(hullContains(tri, 0, 11)).toBe(false);
    expect(hullContains(tri.slice(0, 2), 0, 0)).toBe(false);
    expect(hullContains([...tri, [0, 0], [3, -2]], 0, -9)).toBe(true);
  });

  it('the 30-neuron circuit: six copies of the leg circuit, symmetric coupling between corresponding neurons', () => {
    const c = { ...uncoupled, cross: [1, 2, 3, 4, 5], inter: [-1, -2, -3, -4, -5] };
    const p = insectCircuit(c), n = 30;
    for (let l = 0; l < 6; l++) for (let a = 0; a < 5; a++) {
      expect(p.taus[l * 5 + a]).toBe(c.leg.taus[a]);
      for (let b = 0; b < 5; b++) expect(p.weights[(l * 5 + a) * n + l * 5 + b]).toBe(c.leg.weights[a * 5 + b]);
    }
    // L2 (leg 1) <-> R2 (leg 4) across the body; L1 (0) <-> L2 (1) along the side; L1 and L3 not connected
    const idx = (leg: number, k: number) => leg * 5 + k;
    for (let k = 0; k < 5; k++) {
      expect(p.weights[idx(1, k) * n + idx(4, k)]).toBe(c.cross[k]);
      expect(p.weights[idx(4, k) * n + idx(1, k)]).toBe(c.cross[k]);
      expect(p.weights[idx(0, k) * n + idx(1, k)]).toBe(c.inter[k]);
      expect(p.weights[idx(0, k) * n + idx(2, k)]).toBe(0);
    }
  });

  it('genome round trip (50 parameters)', () => {
    const g = encodeInsect({ ...uncoupled, cross: [1, -2, 3, -4, 5], inter: [0.5, 0, -7, 2, 9] });
    expect(g.length).toBe(50);
    const back = decodeInsect(g);
    expect(back.cross[3]).toBeCloseTo(-4, 9);
    expect(back.leg.weights[7]).toBeCloseTo(mixed.circuit.weights[7], 9);
    const again = encodeInsect(back);
    for (let k = 0; k < 50; k++) expect(again[k], `gene ${k}`).toBeCloseTo(g[k], 12);
  });

  it.each(['beer', 'cpg2', 'reflex1', 'reflex3', 'mixed'] as WalkerId[])('%s: six uncoupled copies of a walker leg, started alike, move the body exactly as that walker until the support rule matters', (id) => {
    const p = WALKERS[id].params();
    const ins = new Insect(insectFromWalker(p));
    ins.resetLikeSingleLeg();
    const one = makeAgent(p);
    one.reset(0, 0, false, new RandomState(1));
    let steps = 0;
    for (let t = 0; t < defaultRun.duration; t += defaultRun.dt) {
      ins.step(defaultRun.dt); one.step(p.controller, defaultRun.dt);
      if (ins.legs[0].footState === 1 && !ins.stable) break;
      expect(ins.cx).toBeCloseTo(one.cx, 9);
      expect(ins.legs[4].angle).toBeCloseTo(one.leg.angle, 9);
      steps++;
    }
    expect(steps).toBeGreaterThan(100);
  });

  it('"in every way analogous": six identical, uncoupled legs started alike move the body exactly as the one-legged walker, until the support rule first matters', () => {
    const ins = new Insect(uncoupled);
    ins.resetLikeSingleLeg();
    const one = makeAgent(mixed);
    one.reset(0, 0, false, new RandomState(1));
    let steps = 0, sawSupport = false;
    for (let t = 0; t < defaultRun.duration; t += defaultRun.dt) {
      ins.step(defaultRun.dt); one.step('sensor', defaultRun.dt);
      // The one difference: the single leg's body may move whenever its foot is down; the insect's only while its
      // feet surround the center of mass (here lost when the body coasts past the front feet)
      if (ins.legs[0].footState === 1 && !ins.stable) break;
      if (ins.stable) sawSupport = true;
      expect(ins.cx).toBeCloseTo(one.cx, 9);
      expect(ins.legs[4].angle).toBeCloseTo(one.leg.angle, 9);
      steps++;
    }
    expect(sawSupport).toBe(true);
    expect(steps).toBeGreaterThan(300);
  });
});

describe('the evolved insect on the page (walking explorable, opening)', () => {
  const c = (insectJson as unknown as { controller: InsectController }).controller;
  const avg = (run: Partial<InsectRun>, cc = c) => {
    let s = 0, u = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) { const r = evaluateInsect(cc, { ...defaultInsectRun, ...run, seed }); s += r.speed / 6; u += r.fallen / 6; }
    return { speed: s, fallen: u };
  };

  it('walks in a tripod gait: L1, L3 and R2 swing together, alternating with R1, R3 and L2', () => {
    const g = insectGait(c, { ...defaultInsectRun, seed: 1 }, 1);
    const from = Math.floor(g.t.length / 2);
    const agree = (a: number, b: number) => { let n = 0; for (let k = from; k < g.t.length; k++) if (g.feet[a][k] === g.feet[b][k]) n++; return n / (g.t.length - from); };
    expect(agree(0, 2)).toBeGreaterThan(0.9); // L1 with L3
    expect(agree(0, 4)).toBeGreaterThan(0.85); // L1 with R2
    expect(agree(3, 5)).toBeGreaterThan(0.9); // R1 with R3
    expect(agree(0, 3)).toBeLessThan(0.5); // L1 against R1
  });

  it('the gait recording runs over the same hills as the evaluation', () => {
    const run = { ...defaultInsectRun, seed: 1, hills: 20 };
    expect(insectGait(c, run).speed).toBe(evaluateInsect(c, run).speed);
    expect(insectGait(c, run).speed).not.toBe(insectGait(c, { ...run, hills: undefined }).speed);
  });

  it('keeps its support and keeps walking over hills up to 20 degrees and at sizes from 70% to 140%', () => {
    const flat = avg({});
    expect(flat.speed).toBeCloseTo(1.16, 2);
    expect(flat.fallen).toBeLessThan(0.01);
    const hills = avg({ hills: 20 });
    expect(hills.speed).toBeGreaterThan(0.9);
    expect(hills.fallen).toBeLessThan(0.01);
    for (const g of [0.7, 1.4]) {
      const r = avg({ hills: 20, body: grownBody(g) });
      expect(r.speed).toBeGreaterThan(0.6);
      expect(r.fallen).toBeLessThan(0.01);
    }
  });

  it('keeps walking while it grows from 70% to 140% over hills', () => {
    const ins = makeInsect(c, { ...defaultInsectRun, seed: 2, body: grownBody(0.7) });
    let size = 0.7, falls = 0, steps = 0;
    for (let t = 0; t < 600; t += 0.1) {
      if (steps % 40 === 0 && size < 1.4) { size = Math.min(1.4, size + 0.01); ins.resize(size); }
      ins.slope = hillSlope(ins.cx, 20);
      ins.step(0.1); steps++;
      if (!ins.stable) falls++;
    }
    expect(size).toBe(1.4);
    expect(ins.cx / 600).toBeGreaterThan(0.7);
    expect(falls / steps).toBeLessThan(0.02);
  });

  it('with the connections between legs cut, it plants all six feet and stops; with its sensors cut, it nearly stops', () => {
    const cut = avg({}, { ...c, cross: [0, 0, 0, 0, 0], inter: [0, 0, 0, 0, 0] });
    expect(Math.abs(cut.speed)).toBeLessThan(0.05);
    const g = insectGait({ ...c, cross: [0, 0, 0, 0, 0], inter: [0, 0, 0, 0, 0] }, { ...defaultInsectRun, seed: 1 }, 1);
    for (let l = 0; l < 6; l++) expect(g.feet[l].slice(-500).every((f) => f === 1)).toBe(true);
    expect(avg({ sensorCut: true }).speed).toBeLessThan(0.1);
  });
});

describe('the sandbox: six copies of each single leg, only the connections between legs evolved', () => {
  const legs = legsJson as unknown as Record<WalkerId, { cross: number[]; inter: number[] }>;
  const mean = (c: InsectController, o: Partial<InsectRun> = {}) => { let s = 0; for (const seed of [1, 2, 3]) s += evaluateInsect(c, { ...defaultInsectRun, ...o, seed }).speed / 3; return s; };
  const six = (id: WalkerId) => insectFromWalker(WALKERS[id].params(), legs[id].cross, legs[id].inter);
  const zero = (v: number[]) => v.map(() => 0);

  it('six copies of any single leg walk at 0.53 to 0.58, about half the evolved insect (1.16)', () => {
    for (const id of ['reflex1', 'cpg2', 'reflex3', 'beer', 'mixed'] as WalkerId[]) {
      const v = mean(six(id));
      expect(v).toBeGreaterThan(0.525);
      expect(v).toBeLessThan(0.585);
    }
    const insect = (insectJson as unknown as { controller: InsectController }).controller;
    expect(mean(insect)).toBeCloseTo(1.16, 2);
    expect(mean({ ...insect, cross: zero(insect.cross) })).toBeLessThan(0.05);
    expect(mean({ ...insect, inter: zero(insect.inter) })).toBeLessThan(0.05);
  });

  it('six 5-neuron CPGs: side connections cut 0.37, both cut 0.52, coupled 0.57', () => {
    const c = six('beer');
    expect(mean(c)).toBeCloseTo(0.57, 2);
    expect(mean({ ...c, inter: zero(c.inter) })).toBeCloseTo(0.37, 2);
    expect(mean({ ...c, cross: zero(c.cross), inter: zero(c.inter) })).toBeCloseTo(0.52, 2);
  });

  it('cutting the sensors stops six RPGs and six MPGs (about 0.06 or less)', () => {
    for (const id of ['reflex1', 'reflex3', 'mixed'] as WalkerId[]) expect(mean(six(id), { sensorCut: true })).toBeLessThan(0.07);
  });
});
