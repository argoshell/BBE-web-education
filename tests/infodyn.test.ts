// The relational categorization agent of Beer & Williams (2015): the model's shape, the geometry the paper's
// analysis rests on, and the information measures on it.
import { describe, expect, it } from 'vitest';
import { decode, fitness, GENOME_SIZE, InfoAgent, makeObject, randomPairs, runTrial, STAGE_STEPS, trialScore, START_HEIGHT, AGENT_TOP } from '../src/sim/agents/infodyn/model';
import { chS, chX, cueEnsemble, rangeOf, sizesBetween, X_RANGE, type Ensemble } from '../src/sim/agents/infodyn/ensemble';
import { infoCurve, synergyCurve } from '../src/sim/agents/infodyn/flow';

const still = decode(new Float64Array(GENOME_SIZE)); // every weight and bias 0: the agent never moves

describe('the model (equation 1)', () => {
  it('has 46 parameters and stages of 734 Euler steps (the lowest point falls 220 at speed 3)', () => {
    expect(GENOME_SIZE).toBe(46);
    expect(STAGE_STEPS).toBe(734);
    expect(START_HEIGHT - AGENT_TOP).toBe(220);
  });

  it('a ray reads 0 at full length: at the start only the central ray reaches the object, and only just', () => {
    const a = new InfoAgent(still);
    a.sense(makeObject(35));
    expect(Math.abs(a.s[3])).toBeLessThan(1e-12);
    for (const j of [0, 1, 2, 4, 5, 6]) expect(a.s[j]).toBe(0);
  });

  it('scores 1 - d for a smaller probe and d for a larger one; an agent that never moves catches everything', () => {
    expect(trialScore(40, 30, 0)).toBe(1);
    expect(trialScore(30, 40, 75)).toBe(1);
    expect(trialScore(30, 40, 150)).toBe(1);
    expect(runTrial(still, 40, 30).finalDx).toBe(0);
    // half the pairs right, half wrong
    expect(fitness(still)).toBeCloseTo(0.5, 12);
  });
});

describe('cue stage geometry (Sections 3.2 and 4.2)', () => {
  const e = cueEnsemble(still, sizesBetween(31));
  it('the central ray carries no size information, and the rays read in mirror pairs', () => {
    const T = e.t.length;
    for (let k = 0; k < T; k++) {
      const s4 = e.data[chS(3)];
      for (let m = 1; m < e.members; m++) expect(s4[m * T + k]).toBeCloseTo(s4[k], 12);
      for (let m = 0; m < e.members; m++)
        for (const [a, b] of [[0, 6], [1, 5], [2, 4]]) expect(e.data[chS(a)][m * T + k]).toBeCloseTo(e.data[chS(b)][m * T + k], 12);
    }
    expect(Math.max(...infoCurve(e, 'cue', chS(3)))).toBeLessThan(1e-9);
  });

  it('pairs meet the object from the inside out, larger objects sooner', () => {
    for (const z of e.stimuli.cue.values) {
      const at = (p: number) => e.crossings.find((c) => c.size === z && c.pair === p)!.t;
      expect(at(1)).toBeLessThan(at(2));
      expect(at(2)).toBeLessThan(at(3));
    }
    for (let p = 1; p <= 3; p++) {
      const ts = e.stimuli.cue.values.map((z) => e.crossings.find((c) => c.size === z && c.pair === p)!.t);
      for (let k = 1; k < ts.length; k++) expect(ts[k]).toBeLessThanOrEqual(ts[k - 1]);
    }
  });

  it('size information reaches the inner pair first, then the middle, then the outer', () => {
    const first = (j: number) => { const c = infoCurve(e, 'cue', chS(j)); return e.t[c.findIndex((v) => v > 0.05)]; };
    expect(first(2)).toBeLessThan(first(1));
    expect(first(1)).toBeLessThan(first(0));
  });
});

describe('relabelling an evolved agent', () => {
  const rnd = Float64Array.from({ length: GENOME_SIZE }, (_, k) => Math.sin(k * 12.9898) * 0.9);
  it('renumbering the interneurons changes nothing but their labels', async () => {
    const { permuteGenome } = await import('../src/sim/agents/infodyn/model');
    const a = runTrial(decode(rnd), 42, 27), b = runTrial(decode(permuteGenome(rnd, [2, 0, 1])), 42, 27);
    expect(b.finalDx).toBeCloseTo(a.finalDx, 9);
  });
  it('the mirror image moves the other way, the same distance', async () => {
    const { mirrorGenome } = await import('../src/sim/agents/infodyn/model');
    for (const [c, p] of [[42, 27], [25, 45]]) {
      const a = runTrial(decode(rnd), c, p), b = runTrial(decode(mirrorGenome(rnd)), c, p);
      expect(b.finalDx).toBeCloseTo(-a.finalDx, 9);
    }
  });
});

describe('information measures over the cue ensemble', () => {
  const rnd = Float64Array.from({ length: GENOME_SIZE }, (_, k) => Math.sin(k * 7.31 + 1) * 0.8);
  it('transfer into a neuron never exceeds its gain, and both are fractions of H(Zcue)', async () => {
    const { cueEnsemble: ce, chO: o, chS: s } = await import('../src/sim/agents/infodyn/ensemble');
    const { gainMap, transferMap } = await import('../src/sim/agents/infodyn/flow');
    const e = ce(decode(rnd), sizesBetween(31));
    const g = gainMap(e, 'cue', o(0)), tr = transferMap(e, 'cue', s(2), o(0));
    let maxT = 0;
    for (let k = 0; k < g.length; k++)
      for (let m = 0; m < g[k].length; m++) {
        expect(tr[k][m]).toBeLessThanOrEqual(g[k][m] + 1e-12);
        expect(g[k][m]).toBeGreaterThanOrEqual(-1e-12);
        expect(g[k][m]).toBeLessThanOrEqual(1 + 1e-9);
        maxT = Math.max(maxT, tr[k][m]);
      }
    expect(maxT).toBeGreaterThan(0);
  });
});

describe('the quasistatic analysis (Section 4)', () => {
  const rnd = Float64Array.from({ length: GENOME_SIZE }, (_, k) => Math.sin(k * 3.7 + 2) * 0.9);
  it('frozen equilibria are fixed points of the interneurons with the sensors held, and settling finds a stable one', async () => {
    const { frozenEquilibria, interCircuit, interInputs, settle, nearestStable } = await import('../src/sim/agents/infodyn/dynamics');
    const { field } = await import('../src/sim/analysis/dynamics');
    const net = decode(rnd), s = [0.1, 0.3, 0.5, 0.6, 0.5, 0.3, 0.1];
    const eq = frozenEquilibria(net, s), c = interCircuit(net), I = interInputs(net, s);
    expect(eq.length).toBeGreaterThan(0);
    for (const e of eq) for (const v of field(c, I, e.y)) expect(Math.abs(v)).toBeLessThan(1e-8);
    const stable = eq.filter((e) => e.stability === 'stable');
    const end = settle(c, I, [0, 0, 0]);
    const k = nearestStable(stable, end);
    expect(k).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 3; i++) expect(end[i]).toBeCloseTo(stable[k].y[i], 4);
  });
});

describe('the step-by-step runner used by live figures', () => {
  it('ends where runTrial ends', async () => {
    const { InfoRun } = await import('../src/sim/agents/infodyn/model');
    const g = Float64Array.from({ length: GENOME_SIZE }, (_, k) => Math.cos(k * 5.1) * 0.9);
    const net = decode(g), r = new InfoRun(net, 38, 26);
    while (!r.done) r.step();
    expect(r.agent.x).toBe(runTrial(net, 38, 26).finalDx);
  });
});

describe('ensembles of the body', () => {
  const fake = (x: number[], s: number[], stim: number[], nx: number): Ensemble => {
    const n = x.length, data = Array.from({ length: 18 }, () => new Float64Array(n));
    data[chX].set(x); data[chS(0)].set(s);
    return { t: Float64Array.of(0), members: n, data, stimuli: { probe: { index: Int32Array.from(stim), values: Array.from({ length: nx }, (_, i) => i) } } };
  };

  it('position is binned on a fixed range, so a drift of a fraction of a unit says nothing', () => {
    const sizes = sizesBetween(31);
    const e = fake(sizes.map((z) => (z - 35) * 0.003), sizes.map(() => 0.5), sizes.map((_, i) => i), 31);
    expect(rangeOf(e, chX)).toEqual([-X_RANGE, X_RANGE]);
    expect(infoCurve(e, 'probe', chX)[0]).toBeLessThan(0.05);
    // while the same order spread over tens of units does
    const wide = fake(sizes.map((z) => (z - 35) * 5), sizes.map(() => 0.5), sizes.map((_, i) => i), 31);
    expect(infoCurve(wide, 'probe', chX)[0]).toBeGreaterThan(0.5);
  });

  it('synergy finds a stimulus that only the ray and the position give together', () => {
    // stimulus = (position on the right) xor (ray reading high): each alone says nothing about it
    const xs: number[] = [], ss: number[] = [], stim: number[] = [];
    for (let k = 0; k < 40; k++) {
      const right = k % 2, high = Math.floor(k / 2) % 2;
      xs.push(right ? 100 : -100); ss.push(high ? 0.9 : 0.1); stim.push(right ^ high);
    }
    const e = fake(xs, ss, stim, 2);
    expect(infoCurve(e, 'probe', chX)[0]).toBeLessThan(1e-9);
    expect(infoCurve(e, 'probe', chS(0))[0]).toBeLessThan(1e-9);
    expect(synergyCurve(e, 'probe', chS(0), chX)[0]).toBeCloseTo(1, 6);
  });

  it('the random test pairs are the same every time, inside the range and at least 5 apart', () => {
    const a = randomPairs(200), b = randomPairs(200);
    expect(a).toEqual(b);
    for (const [c, p] of a) {
      expect(Math.abs(c - p)).toBeGreaterThanOrEqual(5);
      for (const z of [c, p]) { expect(z).toBeGreaterThanOrEqual(20); expect(z).toBeLessThanOrEqual(50); }
    }
  });
});
