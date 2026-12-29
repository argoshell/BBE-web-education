// The minimally cognitive visual tasks (Beer 1996; Slocum, Downey & Beer 2000; Goldenberg et al. 2004).
// No code was published; these check the shared body against the tested VisualAgent port, the genome
// layouts against the papers' parameter counts, symmetry, and the task definitions.

import { describe, expect, it } from 'vitest';
import { CTRNN } from '../src/sim/core/ctrnn';
import { RandomState } from '../src/sim/core/random';
import { MovingCircle, ProximityAgent, runFalls } from '../src/sim/agents/minimal/body';
import { archSize, decode, genomeSize, mirror } from '../src/sim/agents/minimal/network';
import { orientArchs, orientationAgent, orientEvalTrials, orientPerformance } from '../src/sim/agents/minimal/orientation';
import { EARLY_PENALTY, memoryAgent, memoryArchs, memoryError, memoryEvalTrials, memoryPerformance, type MemoryState } from '../src/sim/agents/minimal/memory';
import { attentionAgent, attentionArch, attentionPerformance, categorize, categoryIndex, randomAttentionTrials, validTrial } from '../src/sim/agents/minimal/attention';
import { Pi, VisualAgent, VisualObject } from '../src/sim/agents/visual/body';
import attentionPresets from '../src/sim/agents/minimal/attentionPresets.json';
import memoryPresets from '../src/sim/agents/minimal/memoryPresets.json';
import orientationPresets from '../src/sim/agents/minimal/orientationPresets.json';

const randomGenome = (n: number, seed: number) => { const rs = new RandomState(seed); return Array.from({ length: n }, () => rs.uniformRandom(-1, 1)); };
/** The stored genome of the preset whose label starts with its name. */
const presetGenome = (file: { name: string; genome: number[] }[], label: string) => Float64Array.from(file.find((q) => label.startsWith(q.name))!.genome);

describe('minimal tasks: body', () => {
  it('rays match the ported VisualAgent for the same eye', () => {
    const ns = CTRNN.fromParams({ size: 14, taus: new Array(14).fill(1), biases: new Array(14).fill(0), gains: new Array(14).fill(1), weights: new Array(196).fill(0) });
    const v = new VisualAgent(ns), p = new ProximityAgent(ns, { rays: 7, length: 220, angle: Pi / 6 }, 5);
    for (const [x, ox, oy] of [[0, 20, 150], [-30, -10, 60], [12, 40, 200]]) {
      v.reset(new RandomState(1), x, 0, false); p.reset(0); p.cx = x;
      const o = new VisualObject('circle', ox, oy, -3, 26);
      v.resetRays(); v.rays.forEach((r) => o.rayIntersection(r));
      expect(p.rayLengths([o])).toEqual(v.rays.map((r) => r.length));
    }
  });

  it('removes each object when it lands and stops horizontal motion at the walls', () => {
    const ns = CTRNN.fromParams({ size: 7, taus: new Array(7).fill(1), biases: new Array(7).fill(0), gains: new Array(7).fill(1), weights: new Array(49).fill(0) });
    const o = runFalls(ns, { rays: 5, length: 220, angle: Pi / 6 }, 5, [{ x: 0, vx: 0, vy: -4, y: 215 }, { x: 150, vx: 10, vy: -1, y: 215 }], 0.1);
    expect(Math.abs(o.landT[0] - 50)).toBeLessThan(0.11);
    expect(Math.abs(o.landT[1] - 200)).toBeLessThan(0.11);
    expect(o.dx[1]).toBe(-200);
    const c = new MovingCircle(190, 100, 50, -1); c.step(1);
    expect(c.cx).toBe(200);
  });
});

describe('minimal tasks: genomes', () => {
  it('reproduce the parameter counts printed in the papers', () => {
    expect(genomeSize(orientArchs.reactive)).toBe(8);
    expect(genomeSize(orientArchs.dynamical)).toBe(12);
    expect(genomeSize(memoryArchs.vertical)).toBe(56);
    expect(genomeSize(memoryArchs.diagonal)).toBe(82);
    expect(genomeSize(attentionArch(10))).toBe(146);
  });

  it('decode bilaterally symmetric circuits', () => {
    const a = attentionArch(4), N = archSize(a);
    const c = decode(randomGenome(genomeSize(a), 3), a, { weight: [-5, 5], bias: [-5, 5], sensorBias: [-10, 0], gain: [1, 5], tau: [1, 2] });
    for (let i = 0; i < N; i++) {
      expect(c.biases[mirror(a, i)]).toBe(c.biases[i]);
      for (let j = 0; j < N; j++) expect(c.weights[mirror(a, i) * N + mirror(a, j)]).toBe(c.weights[i * N + j]);
    }
    expect(c.gains[N - 1]).toBe(1);
  });

  it('a symmetric agent behaves as the mirror image on the mirror-image trial', () => {
    const s = memoryAgent.defaultParams();
    const ns = CTRNN.fromParams(s.circuit), eye = { rays: 9, length: 205, angle: Pi / 6 };
    const a = runFalls(ns, eye, 5, [{ x: 30, vx: 0.5, vy: -2 }], 0.1), b = runFalls(ns, eye, 5, [{ x: -30, vx: -0.5, vy: -2 }], 0.1);
    expect(b.dx[0]).toBeCloseTo(-a.dx[0], 6);
  });
});

describe('minimal tasks: definitions', () => {
  it('orientation evaluation trials: eight, in mirror-image pairs, starting within ±70', () => {
    // orientation.ts reconstructs the paths drawn in Beer (1996, Figure 2) as mirror-image pairs over offsets within ±70:
    // whatever the reconstruction, each trial's mirror image (x and vx negated, same fall speed) must be in the set too
    expect(orientEvalTrials).toHaveLength(8);
    for (const t of orientEvalTrials) {
      expect(orientEvalTrials.filter((m) => m.x === -t.x && m.vx === -t.vx && m.vy === t.vy)).toHaveLength(1);
      expect(Math.abs(t.x)).toBeLessThanOrEqual(70);
      expect(t.x).not.toBe(0);
      expect(t.vy).toBeLessThan(0);
    }
  });

  it('memory trials: 12 vertical over [0, 55], 28 diagonal', () => {
    expect(memoryEvalTrials('vertical').map((t) => t.x)).toEqual(Array.from({ length: 12 }, (_, k) => (55 * k) / 11));
    expect(memoryEvalTrials('diagonal')).toHaveLength(28);
  });

  it('the memory agent goes blind on the first step that takes it 0.1 from its start, and stays blind', () => {
    const s = memoryAgent.defaultParams(), eye = { rays: 9, length: 205, angle: Pi / 6 };
    const ts: number[] = [], xs: number[] = [], blind: boolean[] = [];
    const o = runFalls(CTRNN.fromParams(s.circuit), eye, 5, [{ x: 40, vx: 0, vy: -2 }], 0.1, { blindAfter: 0.1 }, (a, _objs, _active, t) => { ts.push(t); xs.push(a.cx); blind.push(a.blind); });
    const first = xs.findIndex((x) => Math.abs(x) >= 0.1);
    // It waits before it moves (the object starts out of the rays' reach), so the first such step is not the first step
    expect(first).toBeGreaterThan(1);
    expect(o.blindT).toBe(ts[first]);
    expect(o.blindT).toBeCloseTo(first * 0.1, 9);
    expect(blind).toEqual(xs.map((_, k) => k >= first));
    // Without the option the agent never goes blind
    expect(runFalls(CTRNN.fromParams(s.circuit), eye, 5, [{ x: 40, vx: 0, vy: -2 }], 0.1).blindT).toBeNaN();
  });

  it('diagonal memory task: starting to move within the first 5 steps costs 20; at the sixth step, nothing', () => {
    // The rule as memory.ts states it from Slocum et al. (2000, section 5): 20 is added to a diagonal trial's error when the
    // agent starts to move within the first 5 integration steps. A hand-built agent makes the step exact: no connections,
    // so every state stays 0 and the motor outputs are σ(0.1) and σ(−0.1) whatever it sees. It drifts right at
    // vx = 5 (σ(0.1) − σ(−0.1)) = 5 tanh(0.05) ≈ 0.2498, and after k steps of 0.1 it is at 0.1 k vx.
    const arch = memoryArchs.diagonal, N = archSize(arch), vx = 5 * Math.tanh(0.05);
    const biases = new Array(N).fill(0);
    biases[N - 2] = 0.1; biases[N - 1] = -0.1;
    const circuit = { size: N, taus: new Array(N).fill(1), biases, gains: new Array(N).fill(1), weights: new Array(N * N).fill(0) };
    const trial = { x: 20, vx: 0 };
    const state = (stepsToBlind: number): MemoryState => ({ arch, task: 'diagonal', circuit, trial, blindAfter: (stepsToBlind - 0.5) * 0.1 * vx, dt: 0.1 });
    // "Moved" once 4.5 steps' travel from the start: that is during step 5 (t = 0.5); 5.5 steps' travel: during step 6
    const at5 = memoryAgent.simulate(state(5)).summary, at6 = memoryAgent.simulate(state(6)).summary;
    expect(at5.blindT).toBeCloseTo(0.5, 9);
    expect(at6.blindT).toBeCloseTo(0.6, 9);
    // Blindness changes nothing for this agent, so the miss is the same. The object falls 190 − 15 = 175 at speed 2, 87.5
    // time units, while the agent drifts to 87.5 vx ≈ 21.86: it ends about 1.86 right of the object at x = 20
    expect(at5.dx).toBe(at6.dx);
    expect(Math.abs(at5.dx - (87.5 * vx - 20))).toBeLessThanOrEqual(0.1 * vx + 1e-9);
    const miss = Math.abs(at5.dx);
    expect(EARLY_PENALTY).toBe(20);
    expect(at5.score).toBeCloseTo((200 - (miss + 20)) / 200, 12);
    expect(at6.score).toBeCloseTo((200 - miss) / 200, 12);
    // The same through the fitness measure used by evolution, and the error itself at the two step counts
    expect(memoryPerformance(state(5), 'diagonal', [trial], 0.1, state(5).blindAfter)).toBeCloseTo((200 - (miss + 20)) / 200, 12);
    expect(memoryPerformance(state(6), 'diagonal', [trial], 0.1, state(6).blindAfter)).toBeCloseTo((200 - miss) / 200, 12);
    expect(memoryError('diagonal', 3, at5.blindT, 0.1)).toBe(23);
    expect(memoryError('diagonal', -3, at6.blindT, 0.1)).toBe(3);
    // Straight down there is no such penalty, and an agent that never moves (blindT NaN) has none either
    expect(memoryError('vertical', 3, at5.blindT, 0.1)).toBe(3);
    expect(memoryError('diagonal', 3, NaN, 0.1)).toBe(3);
  });

  it('a trial whose object does not fall ends at the step cap instead of running forever', () => {
    const s = orientationAgent.defaultParams();
    const o = runFalls(CTRNN.fromParams(s.circuit), { rays: 5, length: 220, angle: Pi / 6 }, 5, [{ x: 0, vx: 0, vy: -0 }], 0.1);
    expect(o.dx[0]).toBeNaN();
    expect(o.landT[0]).toBeNaN();
  });

  it('random attention trials are solvable and their categories occur at about the paper\'s rates', () => {
    const trials = randomAttentionTrials(600, 5);
    expect(trials.every(validTrial)).toBe(true);
    const counts = [0, 0, 0, 0];
    for (const t of trials) counts[categoryIndex(categorize(t))]++;
    // Slocum et al. (2000), 1000 random trials: 227 neither, 152 passing only, 329 permanence only, 292 both
    [0.227, 0.152, 0.329, 0.292].forEach((f, k) => expect(Math.abs(counts[k] / 600 - f)).toBeLessThan(0.06));
  });

  it('presets reproduce their recorded fitness as the lab runs them (their own step, 0.1) and hold up at half the step size', () => {
    // Each preset's state carries the step it was evolved and scored at, 0.1 (scripts/evolve.ts, scripts/shape-attention.ts);
    // the lab pages simulate and evaluate with the state's own dt, so the labels are checked with it, not with a literal
    for (const p of orientationAgent.presets) {
      const s = p.params(), f = Number(/\(([\d.]+)%\)/.exec(p.name)![1]) / 100;
      expect(s.dt).toBe(0.1);
      expect(orientPerformance(s, orientEvalTrials, s.dt)).toBeCloseTo(f, 3);
      expect(orientPerformance(s, orientEvalTrials, 0.05)).toBeGreaterThan(f - 0.02);
      expect(orientationAgent.evaluate(presetGenome(orientationPresets, p.name), orientationAgent.defaultEvoConfig(s), new RandomState(1))).toBeCloseTo(f, 3);
    }
    for (const p of memoryAgent.presets) {
      const s = p.params(), f = Number(/\(([\d.]+)%\)/.exec(p.name)![1]) / 100;
      expect(s.dt).toBe(0.1);
      expect(memoryPerformance(s, s.task, memoryEvalTrials(s.task), s.dt, s.blindAfter)).toBeCloseTo(f, 3);
      expect(memoryAgent.evaluate(presetGenome(memoryPresets, p.name), memoryAgent.defaultEvoConfig(s), new RandomState(1))).toBeCloseTo(f, 3);
    }
    for (const p of attentionAgent.presets) {
      // The label gives performance on 300 fresh random trials (seed 2004, the set the lab page's summary uses)
      const s = p.params(), f = Number(/\(([\d.]+)%\)/.exec(p.name)![1]) / 100;
      expect(s.dt).toBe(0.1);
      expect(attentionPerformance(s, randomAttentionTrials(300, 2004), s.dt)).toBeCloseTo(f, 3);
      // Evolution in the browser scores a genome with the state's step too: the same number as the direct measure on its trials
      const cfg = attentionAgent.defaultEvoConfig(s);
      expect(cfg.dt).toBe(s.dt);
      expect(attentionAgent.evaluate(presetGenome(attentionPresets, p.name), cfg, new RandomState(1))).toBe(attentionPerformance(s, randomAttentionTrials(cfg.trials, cfg.seed), s.dt));
    }
    // The default state (what the lab opens with) is the first preset, at the same step
    expect(attentionAgent.defaultParams()).toEqual(attentionAgent.presets[0].params());
    expect(attentionAgent.defaultParams().dt).toBe(0.1);
  });
});

import { infoOverTime } from '../src/sim/analysis/information';
import { attentionEnsemble, memoryEnsemble, orientationEnsemble, rankGroups } from '../src/sim/agents/minimal/ensembles';

describe('minimal tasks: information ensembles', () => {
  it('rank groups are balanced', () => {
    const g = rankGroups([5, 1, 4, 2, 3, 8, 7, 6], 4);
    expect(Array.from(g)).toEqual([2, 0, 1, 0, 1, 3, 3, 2]);
  });

  it('have one series per trial and channel on a common time base', () => {
    for (const e of [
      orientationEnsemble(orientationAgent.defaultParams(), 40, 0.1, 50),
      memoryEnsemble(memoryAgent.defaultParams(), 40),
      attentionEnsemble(attentionAgent.defaultParams(), 40, 0.1, 50),
    ]) {
      for (const c of e.channels) {
        expect(c.data).toHaveLength(e.trials);
        for (const d of c.data) expect(d.length).toBe(e.t.length);
      }
      for (const st of e.stimuli) {
        expect(st.values).toHaveLength(e.trials);
        // Every group has a name and every name a group (the values run over 0 .. categories − 1)
        expect([...new Set(st.values)].sort()).toEqual(st.categories.map((_, g) => g));
      }
      // The time base starts at 0 and never runs backwards
      expect(e.t[0]).toBe(0);
      for (let k = 1; k < e.t.length; k++) expect(e.t[k]).toBeGreaterThanOrEqual(e.t[k - 1]);
    }
  });

  it('a successful attention agent ends up carrying where the slow object lands', () => {
    const e = attentionEnsemble(attentionAgent.defaultParams(), 120, 0.1, 40);
    const { mi, hS } = infoOverTime(e, 0, { bins: 4, binning: 'width', stride: 1 });
    const slow = mi[e.channels.findIndex((c) => c.key === 'relX2')];
    // At the first catch (phase boundary) the agent sits at the fast object's landing point, so Δx to the slow one reveals the side
    expect(slow[39]).toBeGreaterThan(0.3 * hS);
    expect(slow[39]).toBeGreaterThan(slow[slow.length - 1]);
    // ...and once the slow object is caught too, Δx is near 0 and carries little
    expect(slow[slow.length - 1]).toBeLessThan(0.3 * hS);
  });
});
