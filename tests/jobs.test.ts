// Every background job runs on default parameters and returns structured-cloneable data (what a worker can post back).

import { PAIRS } from '../src/sim/analysis/homeorhythm';
import { describe, expect, it } from 'vitest';
import { jobs, type JobName } from '../src/sim/jobs';
import { agentModules } from '../src/sim/agents/registry';
import { defaultGrid } from '../src/sim/agents/visual/guided';
import { trialSizes } from '../src/sim/agents/relcat/body';
import { presetCircuits } from '../src/sim/agents/ultrastable/presets';
import { presetNet } from '../src/sim/agents/infodyn';
import { START2 } from '../src/sim/agents/rlctrnn/explore';
import { presetWorms } from '../src/sim/agents/chemotaxis/explore';
import { WALKERS } from '../src/ui/explore/walker/walkers';

const p = (id: string) => agentModules[id].defaultParams();
const osc = p('oscillator');
const circuit = osc.circuit, n = circuit.size;
const family = { circuit, key: 'bias:0', inputs: new Array(n).fill(0) };

const TRIO = { taus: [1, 1, 1], biases: [0, 0, 0], weights: [5, -3, 0, 0, 5, -3, -3, 0, 5] };
const cases: [JobName, unknown][] = [
  ['agent.simulate', { agent: 'visual', state: p('visual') }],
  ['agent.simulateMany', { agent: 'chemotaxis', states: [p('chemotaxis')], keys: [1] }],
  ['map.rows', { spec: { weights: [7, -5, 5, 7], taus: [1, 1], box: { t1: [-12, 0], t2: [-7, 5] } }, res: 4, row0: 0, row1: 2 }],
  ['map.curves', { weights: [7, -5, 5, 7], taus: [1, 1], box: { t1: [-12, 0], t2: [-7, 5] } }],
  ['map.line', { weights: [7, -5, 5, 7], taus: [1, 1], from: [-12, -1], to: [0, -1] }],
  ['map.sample', { n: 20, mode: 'uniform', range: 16, seed: 1 }],
  ['map.center', { c: 5, ws: [3, 6, 12] }],
  ['modules.read', { circuit, outs: Array.from({ length: n }, (_, i) => Float64Array.from({ length: 200 }, (_, k) => 0.5 + 0.5 * Math.sin(k / 10 + i))), ins: [], i0: 0, i1: 199, frac: 0.2 }],
  ['modules.read', { circuit, outs: Array.from({ length: n }, (_, i) => Float64Array.from({ length: 200 }, (_, k) => 0.5 + 0.5 * Math.sin(k / 10 + i))), ins: [], i0: 0, i1: 199, frac: 0.2, neurons: [0, 1], whole: true, once: true }],
  ['phase.analysis', { circuit, i: 0, j: 1, space: 'output', outputs: new Array(n).fill(0.5), inputs: new Array(n).fill(0), xRange: [0, 1], yRange: [0, 1] }],
  ['phase.basins', { circuit: { size: 2, taus: [1, 1], biases: [-3, -3], gains: [1, 1], weights: [6, 0, 0, 6] }, attractors: [[0.07, 0.07], [0.93, 0.93]], res: 8 }],
  ['dynamics.point', { circuit, inputs: new Array(n).fill(0), state: new Array(n).fill(0) }],
  ['dynamics.branches', { family, range: [-6, 6] }],
  ['dynamics.envelope', { family, range: [-6, 6], state: new Array(n).fill(0), neuron: 0 }],
  ['dynamics.branches', { family: { circuit, inputsPer: new Array(n).fill(1) }, range: [-2, 2] }],
  ['dynamics.envelope', { family: { circuit, inputsPer: new Array(n).fill(1) }, range: [-2, 2], state: new Array(n).fill(0), neuron: 0 }],
  ['visual.trials', p('visual')],
  ['visual.pinScores', [p('visual')]],
  ['visual.ensemble', { state: p('visual'), perShape: 4 }],
  ['guided.trials', p('guided')],
  ['guided.ensemble', { state: p('guided'), grid: { ...defaultGrid, posStep: 8, sizeStep: 8 } }],
  ['guided.pinScores', [p('guided')]],
  ['relcat.trials', p('relcat')],
  ['relcat.ensemble', { state: p('relcat'), sizes: trialSizes(p('relcat').params).slice(0, 3) }],
  ['chemotaxis.trials', p('chemotaxis')],
  ['oscillator.refined', osc],
  ['oscillator.mapRows', { state: osc, x: 'bias:0', y: 'bias:1', xr: [-6, 6], yr: [-6, 6], metric: 'amplitude', res: 4, row0: 0, row1: 2 }],
  ['oscillator.curves', { state: osc, x: 'bias:0', y: 'bias:1', xr: [-6, 6], yr: [-6, 6] }],
  ['orientation.summary', p('orientation')],
  ['memory.summary', p('memory')],
  ['attention.summary', { state: p('attention'), trials: 5, seed: 1 }],
  ['learning.summary', p('learning')],
  ['pce.trials', p('pce')],
  ['ultra.portraits', { circuit: presetCircuits.paperFigure10 }],
  ['ultra.inputPlane', { circuit: presetCircuits.paperFigure10 }],
  ['infodyn.cue', presetNet('passive')],
  ['infodyn.probe', presetNet('passive')],
  ['infodyn.race', { net: presetNet('passive'), cue: 35, probes: [25, 45], focus: 25 }],
  ['glider.domain', { forms: 'W+R' }],
  ['glider.coupling', { form: 'W' }],
  ['scl.lifetimes', { pds: [0.01], runs: 2, steps: 200 }],
  ['protocell.space', { F1: 28, F2: 6, n: 8 }],
  ['anotb.infant', { st: { hRest: -12, delay: 3, specStr: 10, training: true, standUp: false }, seed: 2 }],
  ['anotb.crowd', { st: { hRest: -12, delay: 3, specStr: 'mixed', training: true, standUp: false }, from: 0, count: 2 }],
  ['computer.newton', { n: 16, extent: 2 }],
  ['body.ranges', { walkers: [WALKERS.cpg2.params()], ranges: [0.5] }],
  ['limits.scaling', { sizes: [2], samples: 3, seed: 1 }],
  ['reactive.catches', { wc: -7, n: 2 }],
  ['pointing.sweep', { n: 3 }],
  ['pointing.distance', { distances: [45] }],
  ['self.table', { n: 2 }],
  ['multi.paths', { n: 2 }],
  ['multi.playback', { n: 2 }],
  ['multi.removal', { n: 2, step: 110 }],
  ['multi.switch', { from: 'wheels', n: 2, step: 110 }],
  ['multi.table', { n: 2 }], ['ref.general', { cond: 'discrete', n: 3 }], ['ref.table', { cond: 'discrete', n: 2, m: 3 }], ['ref.blind', { cond: 'discrete', step: 45 }],
  ['self.accuracy', { n: 2, cond: 'intact' }],
  ['visual.field', { circuit: p('visual').circuit, shape: 'circle' }],
  ['visual.switch', { circuit: p('visual').circuit, start: 'circle' }],
  ['reuse.trial', { net: 0, task: 'leg', unit: 3 }],
  ['timescale.rest', { pair: 0 }],
  ['timescale.world', { rate: 2 }],
  ['timescale.pair', { brain: 0.5, body: 0.5 }],
  ['timescale.solo', { answer: 0.8, drift: 0 }],
  ['visual.commit', { circuit: p('visual').circuit, shape: 'circle', offset: 25 }],
  ['visual.outcomes', { circuit: p('visual').circuit, tweak: { gain: 1.1 } }],
  ['visual.catchCurve', { circuit: p('visual').circuit }],
  ['guided.curves', { agent: 'size', task: 'size', sizes: [30, 60] }],
  ['guided.correct', { agents: ['both'], tasks: ['size'] }],
  ['guided.paths', { agent: 'size', task: 'size', size: 30 }],
  ['guided.holds', { holds: [0] }],
  ['guided.bodies', { bodies: [30], sizes: [30, 60] }],
  ['relcat.matrix', { agent: 'A', sizes: [30, 40] }],
  ['relcat.mid', { agent: 'A', sizes: [30, 40] }],
  ['relcat.traces', { agent: 'A', firsts: [30], second: 35 }],
  ['relcat.accuracy', { agent: 'B', n: 4, minDiff: 5 }],
  ['minimal.persistence', { agent: 'dynamical' }],
  ['minimal.memoryVelocity', { xs: [10] }],
  ['minimal.memoryAccuracy', { task: 'vertical' }],
  ['minimal.attention', { n: 4 }],
  ['learning.strobes', { which: 'discrete', sequences: 2 }],
  ['learning.map', { steps: 2 }],
  ['learning.corr', { which: 'discrete' }],
  ['learning.forget', { kinds: ['random'], tests: 2, sequences: 2 }],
  ['pce.shares', { pairs: ['cs2_1n'] }],
  ['pce.ghost', { key: 'cs2_1n', shifts: [40] }],
  ['pce.swap', { trials: 30 }],
  ['nm.curves', { walkers: [WALKERS.cpg2.params()], ms: [1] }],
  ['rl.path', { start: START2, seed: 1, duration: 20 }],
  ['rl.landscape', { base: START2, a: 0, b: 3, size: 3, transients: false }],
  ['hr.held', { circuit: PAIRS[0].circuit, biases: [-3] }],
  ['hr.pace', { taus: [5] }],
  ['hr.roles', { from: 0, count: 2 }],
  ['hr.recover', { trio: TRIO, from: [0, 0], targets: { lp: 0.3, pd: 0.4 }, T: 20, every: 10 }],
  ['hr.recoverAll', { trio: TRIO, targets: { lp: 0.3, pd: 0.4 } }],
  ['evo.random', { from: 0, count: 3 }],
  ['evo.map', { n: 4 }],
  ['evo.climb', { st: { w: 2, b: 8, variance: 0.05, seed: 1 }, gens: 2 }],
  ['evo.blend', { i: 0, j: 1, steps: 2 }],
  ['evo.halfway', { all: true }],
  ['chemo.lesions', presetWorms[0].worm],
  ['chemo.phase', { worm: presetWorms[0].worm, step: Math.PI / 2 }],
];

describe('background analysis jobs', () => {
  for (const [name, args] of cases)
    it(`${name} returns cloneable data`, async () => {
      const out = await (jobs[name] as (a: unknown) => unknown)(args);
      expect(out).not.toBeUndefined();
      expect(() => structuredClone(out)).not.toThrow();
    }, 60000);

  it('simulates every agent in a worker exactly as on the main thread, from a structured clone of its state', () => {
    for (const [id, m] of Object.entries(agentModules)) {
      const state = structuredClone(m.defaultParams());
      const viaJob = structuredClone(jobs['agent.simulate']({ agent: id, state }));
      expect(viaJob, id).toEqual(m.simulate(m.defaultParams()));
    }
  }, 60000);

  it('walker.evolve improves the best walker and returns cloneable snapshots', async () => {
    const r = await jobs['walker.evolve']({ seed: 1, gens: 10, pop: 16, size: 3 });
    // (best-so-far never falls, so only a strict improvement says anything)
    expect(r.best[r.best.length - 1]).toBeGreaterThan(r.best[0]);
    expect(r.snapshots.length).toBeGreaterThan(2);
    expect(() => structuredClone(r)).not.toThrow();
  }, 60000);

  it('covers every job except the labs’ slow ensembles and those checked in other tests', () => {
    const tested = new Set(cases.map((c) => c[0]));
    const skipped = ['walker.evolve', 'info.over', 'info.detail', 'info.lagged', 'dynamics.cycles', 'chemotaxis.refined', 'chemotaxis.pinFits', 'orientation.ensemble', 'memory.ensemble', 'attention.ensemble'];
    for (const k of Object.keys(jobs)) expect(tested.has(k as JobName) || skipped.includes(k)).toBe(true);
  });
});

import { infoOverTime } from '../src/sim/analysis/information';
import { visualEnsemble } from '../src/sim/agents/visual/ensemble';

describe('information jobs read their context', () => {
  it('info.over and info.detail match a direct computation; info.lagged returns one row per channel', () => {
    const e = visualEnsemble(p('visual'), { perShape: 6 });
    const opts = { bins: 4, binning: 'width' as const, stride: 4 };
    const direct = infoOverTime(e, 0, opts);
    const viaJob = jobs['info.over']({ stim: 0, opts }, e);
    expect(viaJob.mi[3]).toEqual(direct.mi[3]);
    const d = jobs['info.detail']({ stim: 0, a: 1, b: 2, opts }, e);
    expect(() => structuredClone(d)).not.toThrow();
    const rec = agentModules.oscillator.simulate(osc);
    const lag = jobs['info.lagged']({ keys: ['o1', 'o2'], target: 'o1', lags: [-5, 0, 5], bins: 4, from: 100 }, rec.channels);
    expect(lag.rows).toHaveLength(2);
    expect(lag.rows[0][1]).toBeCloseTo(lag.hT, 9);
  });
});
