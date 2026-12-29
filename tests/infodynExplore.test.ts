// The claims of "Two lenses on one agent" and of the infodyn lab about the two presets, checked numerically.
import { describe, expect, it } from 'vitest';
import { infoPresets, NEURON_NAMES, presetNet } from '../src/sim/agents/infodyn';
import { cueAnalysis, PAIRS, probeAnalysis } from '../src/sim/agents/infodyn/analysis';
import { frozenEquilibria, probeRace, restingVelocity } from '../src/sim/agents/infodyn/dynamics';
import { chO, chS, chX, chY, cueEnsemble, sizesBetween } from '../src/sim/agents/infodyn/ensemble';
import { gainMap, infoCurve, specificMap, transferMap } from '../src/sim/agents/infodyn/flow';
import { DT, EVAL_SIZES, generalization, InfoAgent, makeObject, randomPairs, runCue, STAGE_STEPS, STAGE_TIME } from '../src/sim/agents/infodyn/model';

const passive = presetNet('passive'), active = presetNet('active');
const a = cueAnalysis(passive), end = a.t.length - 1;
const first = (t: number[], c: number[], v: number) => t[c.findIndex((x) => x > v)];

describe('the presets', () => {
  it('both get every one of 1,000 random pairs right; the passive one hardly moves during the cue, the active one does', () => {
    // the 1,000 pairs of scripts/evolve-infodyn.ts (sizes uniform in [20, 50], at least 5 apart), run again here;
    // presets.json keeps the share right and the mean score it found
    const pairs = randomPairs();
    expect(pairs).toHaveLength(1000);
    for (const p of infoPresets) {
      const r = generalization(presetNet(p.id), pairs);
      expect(r.correct).toBe(1);
      expect(p.random.correct).toBe(1);
      expect(r.mean).toBeCloseTo(p.random.mean, 9);
    }
    expect(Math.max(...EVAL_SIZES.map((z) => runCue(passive, z).maxDx))).toBeLessThan(0.1);
    expect(Math.max(...EVAL_SIZES.map((z) => runCue(active, z).maxDx))).toBeGreaterThan(100);
  });
});

describe('the passive agent in the cue stage', () => {
  it('cue information reaches the inner pair of rays first, then the middle, then the outer; never the central ray', () => {
    const at = a.sensors.map((c) => first(a.t, c, 0.05));
    expect(Math.max(...a.sensors[0])).toBeLessThan(1e-9);
    expect(at[1]).toBeLessThan(at[2]);
    expect(at[2]).toBeLessThan(at[3]);
  });

  it("N3's output holds the cue at the end; N1 carries a little for a while, N2 none", () => {
    expect(a.inter[2][end]).toBeGreaterThan(0.5);
    expect(a.inter[0][end]).toBeLessThan(0.1);
    expect(Math.max(...a.inter[0])).toBeLessThan(0.2);
    expect(Math.max(...a.inter[1])).toBeLessThan(0.01);
    // two rises in N3: an early peak, a dip, then the climb to the end
    const early = Math.max(...a.inter[2].filter((_, k) => a.t[k] < 25)), dip = Math.min(...a.inter[2].filter((_, k) => a.t[k] > 25 && a.t[k] < 45));
    expect(early).toBeGreaterThan(0.35);
    expect(dip).toBeLessThan(early - 0.15);
  });

  it('no pair of rays transfers information before it first meets a circle, and transfer comes inside out', () => {
    for (const to of [0, 2]) {
      const mean = ['S3/S5', 'S2/S6', 'S1/S7'].map((label, q) => {
        const tr = a.transfer.find((x) => x.from === label && x.to === to)!;
        const t0 = Math.min(...a.crossings.filter((c) => c.pair === q + 1).map((c) => c.t));
        let all = 0, before = 0, tm = 0;
        for (let k = 0; k < a.t.length; k++) for (let x = 0; x < a.sizes.length; x++) {
          const v = Math.max(0, tr.map[k][x]); all += v; tm += v * a.t[k]; if (a.t[k] < t0) before += v;
        }
        expect(before).toBeLessThan(1e-9);
        return tm / all;
      });
      expect(mean[0]).toBeLessThan(mean[1]);
      expect(mean[1]).toBeLessThan(mean[2]);
    }
  });

  it('the end states lie along a curve ordered by size, and N3 output falls with cue size', () => {
    const ys = a.states.map((s) => s[end]), o3 = a.outputs.map((s) => s[end][2]);
    for (let m = 1; m < o3.length; m++) expect(o3[m]).toBeLessThan(o3[m - 1]);
    const span = Math.hypot(...ys[0].map((v, i) => v - ys[ys.length - 1][i]));
    for (let m = 1; m < ys.length; m++) expect(Math.hypot(...ys[m].map((v, i) => v - ys[m - 1][i]))).toBeLessThan(span / 10);
  });

  it('at the end N2 is pinned at 1 and N1 near 0 though their states differ; N3 spreads over much of the range', () => {
    const col = (i: number, of: 'outputs' | 'states') => a[of].map((s) => s[end][i]);
    expect(Math.min(...col(1, 'outputs'))).toBeGreaterThan(0.9999);
    expect(Math.max(...col(1, 'states')) - Math.min(...col(1, 'states'))).toBeGreaterThan(0.5);
    expect(Math.max(...col(0, 'outputs'))).toBeLessThan(0.05);
    expect(Math.max(...col(2, 'outputs')) - Math.min(...col(2, 'outputs'))).toBeGreaterThan(0.5);
  });

  it('what the lab is handed is what it is labelled: each curve, map and transfer is the measure of the neuron or rays it names', () => {
    const e = cueEnsemble(passive), T = e.t.length;
    expect(a.t).toEqual(Array.from(e.t));
    expect(a.sizes).toEqual(sizesBetween(61));
    // ray pairs from the center out; a pair is named for its two rays, counted from 1 (rays 0 to 6 in the model)
    expect(PAIRS.map((p) => p.label)).toEqual(['S4', 'S3/S5', 'S2/S6', 'S1/S7']);
    PAIRS.forEach((p, q) => {
      if (q > 0) expect(p.label).toBe(`S${p.ray + 1}/S${7 - p.ray}`);
      expect(a.sensors[q]).toEqual(Array.from(infoCurve(e, 'cue', chS(p.ray))));
    });
    expect(a.x).toEqual(Array.from(infoCurve(e, 'cue', chX)));
    for (let i = 0; i < 3; i++) {
      expect(a.inter[i]).toEqual(Array.from(infoCurve(e, 'cue', chO(i))));
      expect(a.specific[i]).toEqual(specificMap(e, 'cue', chO(i)).map);
      expect(a.gain[i]).toEqual(gainMap(e, 'cue', chO(i)));
      // the gain is what the specific information adds to what the neuron held one sample before (equation 7)
      expect(Math.max(...a.gain[i][0])).toBe(0);
      for (let k = 1; k < T; k++) for (let x = 0; x < a.sizes.length; x += 6) {
        const now = a.specific[i][k][x];
        expect(a.gain[i][k][x]).toBeCloseTo(now - Math.min(a.specific[i][k - 1][x], now), 12);
      }
      // H(O) - H(O | Zcue) is the same information as the curve
      for (let k = 0; k < T; k++) {
        expect(a.entropy[i].mi[k]).toBeCloseTo(a.inter[i][k], 9);
        expect(a.entropy[i].hY[k] - a.entropy[i].hYgivenX[k]).toBeCloseTo(a.inter[i][k], 9);
      }
    }
    // into each interneuron: from the three pairs of rays that carry size, and from the two other interneurons
    const channel = (from: string) => (from.startsWith('S') ? chS(PAIRS.find((p) => p.label === from)!.ray) : chO(NEURON_NAMES.indexOf(from)));
    expect(a.transfer).toHaveLength(15);
    for (let to = 0; to < 3; to++) {
      const into = a.transfer.filter((x) => x.to === to);
      expect(into.map((x) => x.from).sort()).toEqual(['S3/S5', 'S2/S6', 'S1/S7', ...NEURON_NAMES.slice(0, 3).filter((_, j) => j !== to)].sort());
      for (const x of into) expect(x.map, `${x.from} to ${NEURON_NAMES[to]}`).toEqual(transferMap(e, 'cue', channel(x.from), chO(to)));
    }
  });

  it('the trajectories it is handed: one row per sample for every size, and the largest movement over all of them', () => {
    const e = cueEnsemble(passive), T = e.t.length;
    for (const rows of [a.states, a.outputs, a.xs]) { expect(rows).toHaveLength(61); for (const r of rows) expect(r).toHaveLength(T); }
    for (const m of [0, 17, 60]) for (let k = 0; k < T; k++) {
      expect(a.states[m][k]).toEqual([0, 1, 2].map((i) => e.data[chY(i)][m * T + k]));
      expect(a.outputs[m][k]).toEqual([0, 1, 2].map((i) => e.data[chO(i)][m * T + k]));
      expect(a.xs[m][k]).toBe(e.data[chX][m * T + k]);
    }
    // sampled every 5 steps, so it lies between the largest distance at the end of a cue and the largest at any step
    const ends = a.sizes.map((z) => runCue(passive, z));
    expect(a.maxMove).toBe(Math.max(...a.xs.flat().map(Math.abs)));
    expect(a.maxMove).toBeGreaterThanOrEqual(Math.max(...ends.map((c) => Math.abs(c.x))));
    expect(a.maxMove).toBeLessThanOrEqual(Math.max(...ends.map((c) => c.maxDx)));
    expect(a.maxMove).toBeLessThan(0.1);
  });

  it('finer bins give larger values but the same shape: the peak stays put from 20 to 200 bins', () => {
    const e = cueEnsemble(passive);
    const curves = [20, 50, 200].map((bins) => Array.from(infoCurve(e, 'cue', chO(2), { bins, shifts: 4 })));
    const peaks = curves.map((c) => e.t[c.indexOf(Math.max(...c))]);
    expect(Math.max(...peaks) - Math.min(...peaks)).toBeLessThan(2.5);
    expect(Math.max(...curves[2])).toBeGreaterThan(Math.max(...curves[0]) + 0.2);
  });
}, 60000);

describe('the passive agent deciding', () => {
  const p = probeAnalysis(passive);

  it('the relation reaches N1, then MR, then the position; N3 starts with some from the cue alone and loses it', () => {
    const at = (i: number) => first(p.t, p.relation[i], 0.5);
    expect(at(0)).toBeLessThan(at(4));
    expect(at(4)).toBeLessThan(at(5));
    expect(p.relation[2][0]).toBeGreaterThan(0.4);
    expect(p.relation[2][p.t.findIndex((t) => t >= 90)]).toBeLessThan(0.05);
  });

  // Every pair on a grid: the frozen system's heading at each step, when the outer rays first see the probe, and where the agent ends
  interface Trial { cue: number; probe: number; t: number[]; h: number[]; nStable: number[]; x: number[]; s7: number; final: number }
  const trials: Trial[] = [];
  for (const cue of [20, 25, 30, 35, 40, 45, 50]) for (const probe of [20, 25, 30, 35, 40, 45, 50]) {
    if (Math.abs(probe - cue) < 5) continue;
    const agent = new InfoAgent(passive), start = runCue(passive, cue, agent);
    agent.n.set(start.n); agent.x = start.x;
    for (let i = 0; i < agent.o.length; i++) agent.o[i] = 1 / (1 + Math.exp(-(agent.n[i] + passive.biases[i])));
    const obj = makeObject(probe), tr: Trial = { cue, probe, t: [], h: [], nStable: [], x: [], s7: NaN, final: 0 };
    for (let k = 0; k <= STAGE_STEPS; k++) {
      agent.sense(obj);
      const t = STAGE_TIME + k * DT;
      if (Number.isNaN(tr.s7) && agent.s[6] > 0) tr.s7 = t;
      if (k % 2 === 0) {
        const eq = frozenEquilibria(passive, agent.s, [Float64Array.from(agent.n.slice(0, 3))]).filter((e) => e.stability === 'stable');
        tr.t.push(t); tr.h.push(restingVelocity(passive, eq[0].outputs)); tr.nStable.push(eq.length); tr.x.push(agent.x);
      }
      if (k < STAGE_STEPS) { agent.step(obj); obj.step(DT); }
    }
    tr.final = agent.x;
    trials.push(tr);
  }
  const AWAY = -2.5, at = (tr: Trial, t: number) => tr.t.findIndex((u) => u >= t - 1e-9);
  it('one stable state through the decision, two only now and then after it; it would carry the agent away at first, but the agent stays put', () => {
    for (const tr of trials) {
      tr.nStable.forEach((n, k) => { expect(n).toBeGreaterThanOrEqual(1); if (n > 1) expect(tr.t[k]).toBeGreaterThan(tr.s7); });
      for (let k = 0; tr.t[k] < 90; k++) expect(tr.h[k]).toBeLessThan(-4.5);
      expect(Math.abs(tr.x[at(tr, 90)])).toBeLessThan(0.5);
    }
  });

  it('as the probe falls the answer turns toward staying, then swings to moving away the moment the right-hand ray S7 first sees the probe', () => {
    for (const tr of trials) {
      const k7 = at(tr, tr.s7);
      // all the way for probes up to 40, part of the way for the largest
      const most = Math.max(...tr.h.slice(at(tr, 95), k7));
      expect(most).toBeGreaterThan(tr.probe <= 40 ? -0.5 : tr.h[at(tr, 90)] + 0.5);
      if (tr.probe <= 40) expect(tr.h[k7 - 1]).toBeGreaterThan(AWAY);
      expect(tr.h[k7 + 1]).toBeLessThan(AWAY);
    }
  });

  it('for a larger probe the swing holds and the agent moves away; for a smaller one it undoes itself before the agent has gone far', () => {
    for (const tr of trials) {
      const k7 = at(tr, tr.s7);
      if (tr.probe > tr.cue) {
        for (let k = k7 + 1; k < tr.t.length; k++) expect(tr.h[k]).toBeLessThan(AWAY);
        expect(tr.final).toBeLessThan(-70);
      } else {
        const back = tr.h.findIndex((h, k) => k > k7 && h > AWAY);
        expect(back).toBeGreaterThan(k7);
        expect(tr.t[back]).toBeLessThan(137);
        expect(tr.h[tr.h.length - 1]).toBeGreaterThan(-0.5);
        // before the agent has gone far: it catches the probe
        expect(Math.max(...tr.x.map(Math.abs))).toBeLessThan(25);
      }
    }
  });

  it('probeRace, which the lab runs for its figure, traces these same trials and has a heading at every sample', () => {
    const cue = 35, probes = [20, 25, 30, 40, 45, 50], r = probeRace(passive, cue, probes);
    expect(r.probes).toEqual(probes);
    expect(r.t).toHaveLength(147);
    r.t.forEach((t, k) => expect(t).toBeCloseTo(STAGE_TIME + 5 * k * DT, 9));
    probes.forEach((probe, q) => {
      const tr = trials.find((x) => x.cue === cue && x.probe === probe)!;
      expect(r.finalDx[q]).toBe(tr.final);
      let single = 0;
      for (let k = 0; k < r.t.length; k++) {
        // one stable state or two, the heading is that of the one the frozen system settles to: never missing
        expect(r.nStable[q][k]).toBeGreaterThanOrEqual(1);
        expect(Number.isFinite(r.heading[q][k])).toBe(true);
        expect(Math.abs(r.heading[q][k])).toBeLessThanOrEqual(5);
        expect(r.states[q][k]).toHaveLength(3);
        if (k % 2) continue; // the trials above are sampled every 2 steps, the race every 5: every 10th step is in both
        const j = (5 * k) / 2;
        expect(tr.t[j]).toBeCloseTo(r.t[k], 9);
        expect(r.xs[q][k]).toBe(tr.x[j]);
        expect(r.nStable[q][k]).toBe(tr.nStable[j]);
        if (tr.nStable[j] === 1) { expect(r.heading[q][k]).toBeCloseTo(tr.h[j], 6); single++; }
      }
      expect(single).toBeGreaterThan(60);
    });
  });

  it('the cue acts through the body: after a larger cue the agent creeps left more slowly, so S7 sees the same probe later', () => {
    for (const probe of [30, 35, 40, 45, 50]) {
      const row = trials.filter((tr) => tr.probe === probe).sort((u, v) => u.cue - v.cue);
      for (let j = 1; j < row.length; j++) {
        expect(row[j].s7).toBeGreaterThanOrEqual(row[j - 1].s7);
        const k = at(row[j], Math.min(row[j - 1].s7, row[j].s7) - 1);
        expect(row[j].x[k]).toBeGreaterThanOrEqual(row[j - 1].x[k]);
      }
    }
  });

  it('given the memory of one cue but forced along the creep of another, the agent mostly does what the creep says', () => {
    const run = (memory: number, probe: number, path?: number[], until = 0) => {
      const agent = new InfoAgent(passive), start = runCue(passive, memory, agent);
      agent.n.set(start.n); agent.x = start.x;
      for (let i = 0; i < agent.o.length; i++) agent.o[i] = 1 / (1 + Math.exp(-(agent.n[i] + passive.biases[i])));
      const obj = makeObject(probe), xs: number[] = [];
      let s7 = NaN;
      for (let k = 0; k < STAGE_STEPS; k++) {
        const t = STAGE_TIME + k * DT, held = !!path && t < until;
        if (held) agent.x = path[k];
        xs.push(agent.x);
        agent.sense(obj);
        if (Number.isNaN(s7) && agent.s[6] > 0) s7 = t;
        agent.step(obj, DT, { x: held }); obj.step(DT);
      }
      return { xs, s7, caught: Math.abs(agent.x) < probe + 15 };
    };
    let creep = 0, n = 0;
    for (const probe of [25, 30, 35, 40, 45]) for (const d of [5, 10]) for (const sign of [-1, 1]) {
      const own = probe + sign * d, other = probe - sign * d;
      if (Math.min(own, other) < 20 || Math.max(own, other) > 50) continue;
      const mem = run(own, probe), body = run(other, probe), mixed = run(own, probe, body.xs, body.s7);
      expect(mem.caught).not.toBe(body.caught);
      n++;
      if (mixed.caught === body.caught) creep++;
    }
    expect(n).toBe(16);
    expect(creep).toBeGreaterThanOrEqual(12);
  });

  it('the swings for larger probes come over the stretch in which MR gains its information about the relation', () => {
    const lo = first(p.t, p.relation[4], 0.1), hi = first(p.t, p.relation[4], 0.95);
    for (const tr of trials) if (tr.probe > tr.cue && tr.probe < 50) { expect(tr.s7).toBeGreaterThan(lo); expect(tr.s7).toBeLessThan(hi); }
  });
}, 120000);

describe('the active agent', () => {
  const c = cueAnalysis(active), e2 = c.t.length - 1;

  it('moves right during the cue, mostly further for bigger cues, and keeps the size in its position more than in any interneuron', () => {
    const xe = c.xs.map((x) => x[e2]);
    let up = 0; for (let m = 1; m < xe.length; m++) if (xe[m] > xe[m - 1]) up++;
    expect(up).toBeGreaterThanOrEqual(55);
    expect(Math.min(...xe)).toBeGreaterThan(50);
    expect(c.x[e2]).toBeGreaterThan(0.35);
    for (const curve of c.inter) expect(curve[e2]).toBeLessThan(c.x[e2] / 3);
  });

  it('the outer ray carries the relation soon after the probe comes into view, while saying little about its size', () => {
    const p = probeAnalysis(active), s1 = p.rays[0];
    expect(first(p.t, s1.relation, 0.5)).toBeLessThan(82);
    expect(Math.max(...s1.probe)).toBeLessThan(0.3);
  });
}, 60000);
