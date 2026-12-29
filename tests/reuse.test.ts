// The three-task networks of "One network, three jobs" (src/sim/agents/minimal/reuse.ts) and the page's claims about which
// hidden units each task needs (src/sim/analysis/reuse.ts). The model is the site's own implementation after Benson,
// Candadai & Izquierdo (2020); there is no reference code to compare with, so the bodies are checked for what they must do.

import { describe, expect, it } from 'vitest';
import { decodeReuse, LegBody, PendulumBody, PoleBody, ReuseBrain, REUSE_GENES, REUSE_TASKS, reuseStarts, runReuse, taskScore, N_HIDDEN } from '../src/sim/agents/minimal/reuse';
import { agreement, guessFrom, NEEDED, noneNeeded, REUSE_PRESETS, reuseCounts, reuseNet, reuseTable, reuseTrial, shareLeft, SHOW_START, tasksNeeding, type ReuseTable } from '../src/sim/analysis/reuse';
import data from '../src/sim/analysis/reuseData.json';

const tables = data as unknown as ReuseTable[];

describe('the three bodies', () => {
  it('a pendulum left alone falls from near upright and swings, and scores badly', () => {
    const p = new PendulumBody(0.05, 0), o = new Float64Array(5);
    let far = 0;
    for (let k = 0; k < p.steps; k++) { p.act(o); far = Math.max(far, Math.abs(Math.atan2(Math.sin(p.angle), Math.cos(p.angle)))); }
    expect(far).toBeGreaterThan(2.5);
    expect(p.score()).toBeLessThan(0.8);
  });

  it('a pole left alone falls within a few time units', () => {
    const p = new PoleBody(0.05, 0), o = new Float64Array(5);
    for (let k = 0; k < p.steps; k++) p.act(o);
    expect(p.fallen()).toBe(true);
    expect(p.score()).toBeLessThan(0.2);
  });

  it('a leg that never puts its foot down goes nowhere', () => {
    const l = new LegBody(0, 0), o = Float64Array.from([0, 0, -1, 1, -1]);
    for (let k = 0; k < l.steps; k++) l.act(o);
    expect(l.x).toBe(0);
  });

  it('the network has no state: the same inputs give the same activity whatever came before', () => {
    const net = reuseNet(0), a = new ReuseBrain(net), b = new ReuseBrain(net);
    a.input.set([0.3, -0.2, 1, 0, 0, 0, 0, 0, 0, 0]); a.step();
    b.input.set([0, 0, 0, 0.1, 0.2, -0.3, 0.4, 0, 0, 0]); b.step();
    b.input.set(a.input); b.step();
    expect(Array.from(b.hidden)).toEqual(Array.from(a.hidden));
    expect(Array.from(b.out)).toEqual(Array.from(a.out));
  });
});

describe('the evolved networks', () => {
  it('are nine genomes of 115 genes, each scoring over 0.9 on every task from the page’s starts', () => {
    expect(REUSE_PRESETS.length).toBe(9);
    for (const p of REUSE_PRESETS) expect(p.genes.length).toBe(REUSE_GENES);
    for (const t of tables) for (const s of t.base) expect(s).toBeGreaterThan(0.9);
  });

  it('each of the nine scores as recorded from 100 starts a task (400 for the pole)', () => {
    for (const preset of REUSE_PRESETS) {
      const net = decodeReuse(preset.genes);
      REUSE_TASKS.forEach((t, i) => expect(taskScore(net, t, reuseStarts(t, 10, true)), `seed ${preset.seed}, ${t}`).toBeCloseTo(preset.scores[i], 4));
    }
  }, 120000);

  it('the kept tables match a fresh calculation', () => {
    const fresh = reuseTable(reuseNet(0));
    for (let u = 0; u < N_HIDDEN; u++) for (let k = 0; k < 11; k++) for (let t = 0; t < 3; t++) expect(tables[0].share[u][k][t]).toBeCloseTo(fresh.share[u][k][t], 3);
    for (let u = 0; u < N_HIDDEN; u++) for (let t = 0; t < 3; t++) { expect(tables[0].variance[u][t]).toBeCloseTo(fresh.variance[u][t], 3); expect(tables[0].entropy[u][t]).toBeCloseTo(fresh.entropy[u][t], 3); }
  }, 120000);
});

describe('which units each task needs', () => {
  const counts = (clamp: Parameters<typeof shareLeft>[1]) => tables.map((t) => reuseCounts(shareLeft(t, clamp)));
  const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;

  it('clamped at the harshest value, nearly every unit is needed by two or three tasks', () => {
    for (const c of counts('harshest')) { expect(c.reused).toBeGreaterThanOrEqual(7); expect(c.special).toBeLessThanOrEqual(1); }
    expect(mean(counts('harshest').map((c) => c.reused))).toBeGreaterThan(9);
  });

  it('clamped at the kindest value, at most four are, and three to five are needed by no task', () => {
    for (const c of counts('kindest')) { expect(c.reused).toBeLessThanOrEqual(4); expect(c.idle).toBeGreaterThanOrEqual(3); expect(c.idle).toBeLessThanOrEqual(5); }
    expect(mean(counts('kindest').map((c) => c.reused))).toBeLessThan(3);
  });

  it('clamped at zero or at the mean, the count is in between', () => {
    for (const clamp of ['zero', 'mean'] as const) {
      const m = mean(counts(clamp).map((c) => c.reused));
      expect(m).toBeGreaterThan(3);
      expect(m).toBeLessThan(5);
    }
  });

  it('in the first network: three units reused when clamped kindly, nine when clamped harshly', () => {
    const kind = shareLeft(tables[0], 'kindest'), harsh = shareLeft(tables[0], 'harshest');
    expect(reuseCounts(kind)).toEqual({ idle: 5, special: 2, reused: 3 });
    expect(reuseCounts(harsh)).toEqual({ idle: 0, special: 1, reused: 9 });
    // Four units go from needed by none to needed by two
    expect(tasksNeeding(kind).filter((n, u) => n === 0 && tasksNeeding(harsh)[u] === 2).length).toBe(4);
    // One unit that all three need however it is clamped
    expect(tasksNeeding(kind)[0]).toBe(3);
  });

  it('activity alone guesses about two thirds of the unit-and-task pairs, and entropy no better than variance', () => {
    const truth = tables.map((t) => shareLeft(t, 'kindest'));
    const v = tables.map((t, k) => agreement(guessFrom(t.variance), truth[k])), e = tables.map((t, k) => agreement(guessFrom(t.entropy), truth[k]));
    expect(mean(v)).toBeGreaterThan(19);
    expect(mean(v)).toBeLessThan(24);
    expect(mean(e)).toBeLessThanOrEqual(mean(v));
    expect(Math.min(...v)).toBeLessThan(16);
    expect(Math.max(...v)).toBeGreaterThanOrEqual(25);
  });

  it('the guesses err mostly by calling a busy unit needed, and three of the first network’s four idle units are nearly silent', () => {
    let busy = 0, missed = 0;
    for (const t of tables) {
      const left = shareLeft(t, 'kindest'), g = guessFrom(t.variance);
      for (let u = 0; u < N_HIDDEN; u++) for (let k = 0; k < 3; k++) { const need = left[u][k] < NEEDED; if (g[u][k] && !need) busy++; if (!g[u][k] && need) missed++; }
    }
    expect(busy).toBeGreaterThan(4 * missed);
    const zero = tasksNeeding(shareLeft(tables[0], 'zero')), idle = zero.map((n, u) => (n === 0 ? u : -1)).filter((u) => u >= 0);
    expect(idle).toEqual([2, 3, 7, 9]);
    expect(idle.map((u) => tables[0].entropy[u].filter((e) => e > 0.2).length)).toEqual([0, 0, 1, 0]);
    expect(zero.filter((n) => n === 3).length).toBe(3);
    const v0 = agreement(guessFrom(tables[0].variance), shareLeft(tables[0], 'kindest')), e0 = agreement(guessFrom(tables[0].entropy), shareLeft(tables[0], 'kindest'));
    expect([v0, e0]).toEqual([22, 21]);
  });

  it('the guesses barely beat saying that no task needs any unit, however the measures are scaled', () => {
    const truth = tables.map((t) => shareLeft(t, 'kindest')), none = mean(truth.map((l) => noneNeeded(l)));
    expect(none).toBeCloseTo(20, 1);
    expect(noneNeeded(truth[0])).toBe(20);
    expect(mean(tables.map((t, k) => agreement(guessFrom(t.variance), truth[k])))).toBeCloseTo(21.6, 1);
    expect(mean(tables.map((t, k) => agreement(guessFrom(t.entropy), truth[k])))).toBeCloseTo(20.1, 1);
    for (const m of ['variance', 'entropy'] as const) expect(mean(tables.map((t, k) => agreement(guessFrom(t[m], 'network'), truth[k])))).toBeLessThan(22);
  });

  it('once the pole has fallen the played-back picture stays where it fell', () => {
    const tr = reuseTrial(reuseNet(0), 'pole', SHOW_START.pole, { unit: 0, value: 0 }), fell = tr.foot.indexOf(1);
    expect(fell).toBeGreaterThan(0);
    expect(Math.abs(tr.x[tr.x.length - 1])).toBe(Math.abs(tr.x[fell]));
    expect(Math.abs(tr.x[fell])).toBeLessThan(3);
    // Up to the fall the picture is the body's own, stepped here by hand; from the fall on, every sample is the one
    // at the fall (the body itself goes on moving)
    const body = new PoleBody(SHOW_START.pole[0], SHOW_START.pole[1]), brain = new ReuseBrain(reuseNet(0), { unit: 0, value: 0 });
    expect(fell).toBeLessThan(body.steps - 10);
    let moved = false;
    for (let k = 0; k < body.steps; k++) {
      body.sense(brain.input); brain.step(); body.act(brain.out);
      if (k <= fell) { expect(tr.angle[k]).toBe(body.angle); expect(tr.x[k]).toBe(body.x); expect(body.fallen()).toBe(k === fell); }
      else { expect(tr.angle[k]).toBe(tr.angle[fell]); expect(tr.x[k]).toBe(tr.x[fell]); if (body.angle !== tr.angle[fell]) moved = true; }
      expect(tr.foot[k]).toBe(k >= fell ? 1 : 0);
    }
    expect(moved).toBe(true);
  });

  it('a trial played back scores as the table says, with and without a unit silenced', () => {
    const net = reuseNet(0);
    for (const task of REUSE_TASKS) expect(reuseTrial(net, task, SHOW_START[task]).score).toBe(runReuse(net, task, SHOW_START[task]));
    expect(reuseTrial(net, 'pendulum', SHOW_START.pendulum, { unit: 0, value: 0 }).score).toBeLessThan(NEEDED * reuseTrial(net, 'pendulum', SHOW_START.pendulum).score);
  });

  it('a trial played back shows the body and the hidden units step by step, as stepping the body and the network by hand gives them', () => {
    const net = reuseNet(0);
    // The pendulum, every step of 0.05: its angle after each step, and the hidden units' activity in that step
    const pend = reuseTrial(net, 'pendulum', SHOW_START.pendulum), body = new PendulumBody(SHOW_START.pendulum[0], SHOW_START.pendulum[1]), brain = new ReuseBrain(net);
    expect(pend.dt).toBe(0.05);
    expect(pend.angle.length).toBe(body.steps);
    expect(pend.hidden.length).toBe(body.steps);
    for (let k = 0; k < body.steps; k++) {
      body.sense(brain.input); brain.step(); body.act(brain.out);
      expect(pend.angle[k]).toBe(body.angle);
      expect(pend.hidden[k]).toEqual(Array.from(brain.hidden));
    }
    expect(pend.hidden[0].length).toBe(N_HIDDEN);
    expect(pend.score).toBe(body.score());
    expect(pend.x.every((v) => v === 0) && pend.foot.every((v) => v === 0)).toBe(true);
    // From hanging down it ends upright: the angle changes by about pi
    expect(Math.abs(Math.cos(pend.angle[pend.angle.length - 1]) - Math.cos(pend.angle[0]))).toBeGreaterThan(1.5);
    // The leg, every fourth step of 0.1: where the body is, whether the foot is down, and how far the foot is from the hip
    const leg = reuseTrial(net, 'leg', SHOW_START.leg), lb = new LegBody(SHOW_START.leg[0], SHOW_START.leg[1]), b2 = new ReuseBrain(net);
    expect(leg.dt).toBeCloseTo(0.4, 12);
    expect(leg.x.length).toBe(lb.steps / 4);
    let down = 0;
    for (let k = 0; k < lb.steps; k++) {
      lb.sense(b2.input); b2.step(); lb.act(b2.out);
      if (k % 4) continue;
      const i = k / 4;
      expect(leg.x[i]).toBe(lb.x);
      expect(leg.angle[i]).toBe(lb.angle);
      expect(leg.foot[i]).toBe(lb.foot);
      expect(leg.reach[i]).toBe(lb.foot ? Math.hypot(lb.footX - lb.x, lb.footY - 12.5) : 15);
      if (lb.foot) { down++; expect(leg.reach[i]).toBeGreaterThan(10); expect(leg.reach[i]).toBeLessThan(25); }
    }
    expect(down).toBeGreaterThan(50);
    expect(leg.x[leg.x.length - 1]).toBeGreaterThan(50);
    // With a unit silenced the playback is of the silenced network
    const cut = reuseTrial(net, 'pendulum', SHOW_START.pendulum, { unit: 0, value: 0 });
    expect(cut.hidden.every((h) => h[0] === 0)).toBe(true);
    expect(pend.hidden.some((h) => h[0] !== 0)).toBe(true);
  });
});
