// Every background job runs on default parameters and returns structured-cloneable data (what a worker can post back),
// and returns the values of the analysis under it: what the function it wraps returns for the same arguments, and for
// the jobs that compute something themselves (grids, envelopes, basins, means) a value worked out another way.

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
  ['chemotaxis.refined', p('chemotaxis')],
  ['chemotaxis.pinFits', [p('chemotaxis')]],
  ['orientation.ensemble', p('orientation')],
  ['memory.ensemble', p('memory')],
  ['attention.ensemble', p('attention')],
  // The same jobs with another of the agents, pairs or conditions they look up by name
  ['relcat.matrix', { agent: 'B', sizes: [30, 40], setStates: { 0: 1 } }],
  ['guided.curves', { agent: 'aperture', task: 'aperture', sizes: [30, 60], opts: { bodySize: 40 } }],
  ['learning.strobes', { which: 'continuum', sequences: 2 }],
  ['minimal.memoryAccuracy', { task: 'diagonal' }],
  ['pce.ghost', { key: 'cs1_3n', shifts: [40] }],
  ['ref.general', { cond: 'continuum', n: 3 }],
  ['self.accuracy', { n: 2, cond: 'cut' }],
  ['multi.switch', { from: 'walking', n: 2, step: 110 }],
  ['reuse.trial', { net: 1, task: 'pole', unit: -1 }],
  ['reuse.trial', { net: 0, task: 'pole', unit: 0 }],
];

/** Each case's job is run once: the sweep and the comparisons below read the same result. */
const outputs = new Map<number, unknown>();
async function output(i: number): Promise<unknown> {
  if (!outputs.has(i)) outputs.set(i, await (jobs[cases[i][0]] as (a: unknown) => unknown)(cases[i][1]));
  return outputs.get(i);
}

describe('background analysis jobs', () => {
  cases.forEach(([name], i) =>
    it(`${name} returns cloneable data`, async () => {
      const out = await output(i);
      expect(out).not.toBeUndefined();
      expect(() => structuredClone(out)).not.toThrow();
    }, 60000));

  it('agent.simulate gives each agent’s own simulation, from a structured clone of its state (what a worker receives)', () => {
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

  it('covers every job except those checked further down or in other tests', () => {
    const tested = new Set(cases.map((c) => c[0]));
    // walker.evolve: above; info.*: at the foot of this file; dynamics.cycles: below and in dynamicsJobs.test.ts
    const skipped = ['walker.evolve', 'info.over', 'info.detail', 'info.lagged', 'dynamics.cycles'];
    // sandbox.*: each against the analysis under it, in sandboxJobs.test.ts (which checks that it has them all)
    for (const k of Object.keys(jobs)) expect(tested.has(k as JobName) || skipped.includes(k) || k.startsWith('sandbox.'), k).toBe(true);
  });
});

// ------------------------------------------------------------------ the values the jobs return

import type { JobArgs } from '../src/sim/jobs';
import { familyOf } from '../src/sim/jobs';
import { CTRNN, type CTRNNParams } from '../src/sim/core/ctrnn';
import { RandomState } from '../src/sim/core/random';
import { equilibriumBranches, equilibriumPoints, findLimitCycle } from '../src/sim/analysis/dynamics';
import { lineDiagram, mapCurves, mapRows, sampleCircuits } from '../src/sim/analysis/biasMap';
import { PlaneSlice } from '../src/sim/analysis/phasePlane';
import { readModules } from '../src/sim/analysis/modules';
import { constantCurve } from '../src/sim/agents/legged/neuromod';
import { landscape, learnPath } from '../src/sim/agents/rlctrnn/explore';
import { inputPlane } from '../src/sim/agents/ultrastable/analysis';
import { portraits } from '../src/sim/agents/ultrastable/explore';
import { phaseCurves } from '../src/sim/agents/chemotaxis/explore';
import { refinedFitness as refinedChemoFitness, runAllTrials as runAllChemoTrials, trialSetFitness } from '../src/sim/agents/chemotaxis';
import { pairTrace, soloRun, tsEquilibria, tsFastRest, tsPair, worldTrace } from '../src/sim/analysis/timescale';
import { runAllTrials as runAllVisualTrials, runTrial as runVisualTrial } from '../src/sim/agents/visual';
import { BodySize } from '../src/sim/agents/visual/body';
import { CATCH_DISTANCE, categorizer, commitTrial, FALL_SPEED, OUTCOME_OFFSETS, outcomes, START_Y, switchGrid, trialPath, velocityField } from '../src/sim/agents/visual/explore';
import { meanScore, runAllGuidedTrials } from '../src/sim/agents/visual/guided';
import { guidedEnsemble } from '../src/sim/agents/visual/guidedEnsemble';
import { approachCurve, boundary, correctFraction, CURVE_POSITIONS, guidedAgents, guidedTrial } from '../src/sim/agents/visual/guidedExplore';
import { relcatEnsemble, runAllRelcatTrials } from '../src/sim/agents/relcat';
import { relAccuracy, relcatAgents, relMatrix, relTrial } from '../src/sim/agents/relcat/explore';
import { attentionStats, memoryAccuracy, memoryVelocity, minimalAgents, persistenceStats } from '../src/sim/agents/minimal/explore';
import { orientEvalTrials, orientPerformance, randomOrientTrials, runOrientTrials } from '../src/sim/agents/minimal/orientation';
import { memoryEvalTrials, memoryPerformance, randomMemoryTrials, runMemoryTrials } from '../src/sim/agents/minimal/memory';
import { attentionPerformance, randomAttentionTrials, runAttentionTrials } from '../src/sim/agents/minimal/attention';
import { attentionEnsemble, memoryEnsemble, orientationEnsemble } from '../src/sim/agents/minimal/ensembles';
import { MULTI_CONDITIONS } from '../src/sim/agents/minimal/multieffector';
import { forgettingCurve, learningFitness, learningMap, stages, strobes } from '../src/sim/agents/learning';
import { forgetting, LEARNERS, memoryCorrelation } from '../src/sim/agents/learning/explore';
import { pceTrialScores } from '../src/sim/agents/pce';
import { ghostCompare, pair as pcePair, scores as pceScores, touchShares } from '../src/sim/agents/pce/explore';
import { lifetimeSweep } from '../src/sim/analysis/scl';
import { distanceErrors, sweep as pointSweep } from '../src/sim/analysis/pointing';
import { accuracy as selfAccuracy, conditionTable } from '../src/sim/analysis/selfnonself';
import { agentTable as multiTable, objectCentred, offsetGrid, playback as multiPlayback, removal as multiRemoval, switching as multiSwitching, timeGrid as multiTimes } from '../src/sim/analysis/onecircuit';
import { blinding as refBlinding, generalization as refGeneralization, pairTable as refPairTable, timeGrid as refTimes } from '../src/sim/analysis/referential';
import { catchTable } from '../src/sim/analysis/reactive';
import { scaling } from '../src/sim/analysis/limits';
import { rangeCurves } from '../src/sim/analysis/body';
import { heldRhythms, periodAt, recover, sampleRoles, STARTS } from '../src/sim/analysis/homeorhythm';
import { blendLine, climb, randomTries, sliceMap, speed as walkSpeed, TOP, walker3 } from '../src/sim/analysis/evolution';
import { crowd as anotbCrowd, recordInfant } from '../src/sim/analysis/anotb';
import { newtonMap } from '../src/sim/analysis/computer';
import { portrait, PROTO_DEFAULTS, survivalMap } from '../src/sim/analysis/protocell';
import { raceAnalysis } from '../src/sim/agents/infodyn/analysis';
import { mapCell, refinedFitness as refinedOscFitness } from '../src/sim/agents/oscillator';
import { reuseNet, reuseTrial, SHOW_START } from '../src/sim/analysis/reuse';

/**
 * What each job should return for its arguments, written as a call of the analysis functions themselves: the job
 * must pass every argument to the right place, look up the agent, pair or condition that was named, and add
 * nothing of its own. (Jobs that compute something themselves are checked in the next block instead, and six slow
 * jobs that hand their argument straight to one function are checked against numbers their own tests pin.)
 */
const direct: { [K in JobName]?: (a: JobArgs<K>) => unknown } = {
  'agent.simulateMany': (a) => a.states.map((s) => agentModules[a.agent].simulate(s)),
  'map.rows': (a) => mapRows(a.spec, a.res, a.row0, a.row1),
  'map.curves': (a) => mapCurves(a),
  'map.line': (a) => lineDiagram({ weights: a.weights, taus: a.taus }, a.from, a.to),
  'map.sample': (a) => sampleCircuits(a.n, a.mode, a.range, a.seed),
  'modules.read': (a) => readModules(a.circuit, a.outs, a.ins, a.i0, a.i1, a.frac, { neurons: a.neurons, whole: a.whole, once: a.once }),
  'dynamics.point': (a) => ({ eps: equilibriumPoints(a.circuit, a.inputs), lc: findLimitCycle(a.circuit, a.inputs, a.state) }),
  'dynamics.branches': (a) => equilibriumBranches(familyOf(a.family), a.range[0], a.range[1]),
  'nm.curves': (a) => a.walkers.map((w) => constantCurve(w, a.ms)),
  'rl.path': (a) => learnPath(a.start, a.seed, a.duration, a.net, a.task),
  'rl.landscape': (a) => landscape(a.base, a.a, a.b, a.size, a.transients),
  'ultra.portraits': (a) => portraits(a.circuit),
  'ultra.inputPlane': (a) => inputPlane(a.circuit, { others: a.others }),
  'chemo.phase': (a) => phaseCurves(a.worm, a.step),
  'chemotaxis.refined': (s) => refinedChemoFitness(s),
  'chemotaxis.pinFits': (states) => states.map((s) => trialSetFitness(runAllChemoTrials(s))),
  'timescale.rest': () => ({ whole: tsEquilibria(tsPair, 61), fast: tsFastRest(tsPair) }),
  'timescale.world': (a) => worldTrace(tsPair, a.rate),
  'timescale.pair': (a) => pairTrace(tsPair, { brain: a.brain, body: a.body }),
  'timescale.solo': (a) => soloRun(tsPair, a.answer, a.drift),
  'visual.trials': (s) => runAllVisualTrials(s),
  'visual.commit': (a) => commitTrial(a.circuit, a.shape, a.offset, a.tweak),
  'visual.outcomes': (a) => outcomes(a.circuit, a.tweak),
  'guided.curves': (a) => approachCurve(guidedAgents()[a.agent], a.task, a.sizes, a.opts),
  'guided.correct': (a) => a.agents.map((g) => a.tasks.map((t) => correctFraction(guidedAgents()[g], t, a.opts))),
  'guided.holds': (a) => a.holds.map((h) => [correctFraction(guidedAgents().size, 'size', { hold: h }), correctFraction(guidedAgents().aperture, 'aperture', { hold: h })]),
  'guided.bodies': (a) => a.bodies.map((b) => boundary(a.sizes, approachCurve(guidedAgents().aperture, 'aperture', a.sizes, { bodySize: b }))),
  'guided.paths': (a) => CURVE_POSITIONS.map((pos) => guidedTrial(guidedAgents()[a.agent], a.task, pos, a.size, { ...a.opts, every: 4 }).path),
  'guided.ensemble': (a) => guidedEnsemble(a.state, a.grid),
  'relcat.trials': (s) => runAllRelcatTrials(s),
  'relcat.ensemble': (a) => relcatEnsemble(a.state, a.sizes),
  'relcat.matrix': (a) => relMatrix(relcatAgents()[a.agent], a.sizes, { setStates: a.setStates }),
  'relcat.accuracy': (a) => relAccuracy(relcatAgents()[a.agent], a.n, a.minDiff),
  'minimal.persistence': (a) => persistenceStats(minimalAgents()[a.agent]),
  'minimal.memoryVelocity': (a) => a.xs.map((x) => memoryVelocity(minimalAgents().vertical, x)),
  'minimal.memoryAccuracy': (a) => memoryAccuracy(minimalAgents()[a.task], a.task),
  'minimal.attention': (a) => attentionStats(minimalAgents().attention, a.n),
  'learning.strobes': (a) => strobes(LEARNERS[a.which].ctl, LEARNERS[a.which].mode, a.sequences, 0.1).map((s) => ({ kind: s.kind, pair: s.pair, state: Array.from(s.state) })),
  'learning.map': (a) => learningMap(LEARNERS.continuum.ctl, a.steps, 0.1).map((r) => Array.from(r)),
  'learning.corr': (a) => memoryCorrelation(a.which),
  'learning.forget': (a) => a.kinds.map((k) => forgetting(k, a.tests, a.sequences)),
  'learning.summary': (s) => ({
    stage4: learningFitness(s, s.mode, stages[3], 100, s.dt, new RandomState(7)),
    map: learningMap(s, 21, s.dt),
    forgetting: forgettingCurve(s, s.mode, 12, 120, s.dt),
    strobes: strobes(s, s.mode, 60, s.dt),
  }),
  'pce.trials': (s) => pceTrialScores(s),
  'pce.shares': (a) => a.pairs.map((k) => touchShares(pcePair(k))),
  'pce.ghost': (a) => a.shifts.map((s) => ({ shift: s, ...ghostCompare(pcePair(a.key), s) })),
  'scl.lifetimes': (a) => lifetimeSweep(a),
  'pointing.sweep': (a) => pointSweep(['binary', 'fixed'], a.n),
  'pointing.distance': (a) => distanceErrors(['binary', 'fixed'], a.distances),
  'self.table': (a) => conditionTable(a.n),
  'self.accuracy': (a) => selfAccuracy(a.n, a.cond),
  'multi.paths': (a) => ({ offsets: offsetGrid(a.n), conditions: MULTI_CONDITIONS.map((cond) => ({ cond, ...objectCentred(cond, offsetGrid(a.n)) })) }),
  'multi.playback': (a) => multiPlayback(a.n),
  'multi.removal': (a) => MULTI_CONDITIONS.map((cond) => ({ cond, ...multiRemoval(cond, multiTimes(a.step), a.n) })),
  'multi.switch': (a) => multiSwitching(a.from, multiTimes(a.step), a.n),
  'multi.table': (a) => multiTable(a.n),
  'ref.general': (a) => refGeneralization(a.cond, a.n, a.seed),
  'ref.table': (a) => refPairTable(a.cond, a.n, a.m),
  'ref.blind': (a) => refBlinding(a.cond, refTimes(a.step)),
  'reactive.catches': (a) => catchTable(a.wc, a.n),
  'limits.scaling': (a) => ({ random: scaling(a.sizes, a.samples, 'random', a.seed), center: scaling(a.sizes, a.samples, 'center', a.seed) }),
  'body.ranges': (a) => rangeCurves(a.walkers, a.ranges),
  'hr.held': (a) => heldRhythms(a.circuit, a.biases),
  'hr.pace': (a) => PAIRS.map((pr) => a.taus.map((t) => periodAt(pr.circuit, t))),
  'hr.roles': (a) => sampleRoles(a.from, a.count),
  'hr.recover': (a) => recover(a.trio, a.from, a.targets, a.T, a.every),
  'evo.random': (a) => randomTries(a.from, a.count),
  'evo.map': (a) => sliceMap(a.n),
  'evo.climb': (a) => climb(a.st, a.gens),
  'evo.blend': (a) => blendLine(a.i, a.j, a.steps),
  'anotb.infant': (a) => recordInfant(a.st, a.seed),
  'anotb.crowd': (a) => anotbCrowd(a.st, a.from, a.count),
  'computer.newton': (a) => newtonMap(a.n, a.extent),
  'infodyn.race': (a) => raceAnalysis(a.net, a.cue, a.probes, a.focus),
  'oscillator.refined': (s) => refinedOscFitness(s),
  'orientation.ensemble': (s) => orientationEnsemble(s, 200, s.dt),
  'memory.ensemble': (s) => memoryEnsemble(s, 200),
  'attention.ensemble': (s) => attentionEnsemble(s, 300, s.dt),
  'attention.summary': (a) => ({
    evalPerf: attentionPerformance(a.state, randomAttentionTrials(a.trials, a.seed), a.state.dt),
    tests: runAttentionTrials(a.state, randomAttentionTrials(300, 2004)),
  }),
  'reuse.trial': (a) => reuseTrial(reuseNet(a.net), a.task, SHOW_START[a.task], a.unit < 0 ? null : { unit: a.unit, value: 0 }),
};

/** Jobs of the sweep that are compared with something else, further down or above. */
const checkedBelow = ['chemo.lesions', 'glider.domain', 'glider.coupling', 'hr.recoverAll', 'infodyn.cue', 'infodyn.probe', 'agent.simulate', 'phase.analysis', 'phase.basins', 'map.center', 'dynamics.envelope', 'visual.pinScores', 'visual.ensemble',
  'guided.trials', 'guided.pinScores', 'chemotaxis.trials', 'oscillator.mapRows', 'oscillator.curves', 'orientation.summary', 'memory.summary',
  'pce.swap', 'protocell.space', 'evo.halfway', 'visual.field', 'visual.switch', 'visual.catchCurve', 'relcat.mid', 'relcat.traces'];

describe('each job returns what the analysis under it returns', () => {
  cases.forEach(([name, args], i) => {
    const f = direct[name] as ((a: unknown) => unknown) | undefined;
    if (!f) return;
    it(`${name} (case ${i})`, async () => {
      const got = await output(i), want = await f(args);
      // (toEqual is slow on the ensembles' long arrays: it is asked only to describe a difference)
      if (!same(got, want)) expect(got).toEqual(want);
    }, 60000);
  });

  it('the slow jobs that pass their argument straight on give the numbers their own tests pin', async () => {
    const of = async <K extends JobName>(name: K) => (await output(cases.findIndex((c) => c[0] === name))) as Awaited<ReturnType<(typeof jobs)[K]>>;
    // Beer 2014, Figure 4 and Section 7 (tests/glider.test.ts)
    expect((await of('glider.domain')).counts).toEqual({ BLACK: 8320, BROWN: 8192, BLUE: 21112, ORANGE: 34816, GRAY: 15456, GREEN: 7040 });
    const alive = (await of('glider.coupling')).alive;
    expect([1, 2, 5, 10].map((k) => Object.values(alive).reduce((t, a) => t + a[k], 0))).toEqual([72440, 4458, 2362, 2241]);
    // The first preset worm with its sensory pathways cut (tests/neuron1d.test.ts)
    const lesions = await of('chemo.lesions');
    expect(lesions.intact).toBeGreaterThan(0.95);
    expect(lesions.both).toBeLessThan(0.3);
    expect(Math.max(lesions.cutOn, lesions.cutOff)).toBeLessThan(lesions.intact - 0.2);
    // One recovery from each of the nine starting biases, in order: each path begins at its start
    expect((await of('hr.recoverAll')).map((r) => r.path[0])).toEqual(STARTS);
    // The passive preset: 61 cue sizes from 20 to 50 and hardly any movement during the cue (tests/infodynExplore.test.ts);
    // every pair of the 31 probe sizes 20, 21, ..., 50 that differ by at least 5 judged right: 31 * 30 ordered pairs
    // less the 2 (30 + 29 + 28 + 27) that differ by 1 to 4
    const cue = await of('infodyn.cue');
    expect([cue.sizes.length, cue.sizes[0], cue.sizes[60]]).toEqual([61, 20, 50]);
    expect(cue.maxMove).toBeLessThan(0.1);
    const probe = await of('infodyn.probe');
    expect([probe.sizes.length, probe.pairs, probe.correct]).toEqual([31, 702, 1]);
  }, 60000);

  it('is asked of every job in the sweep that has no check of its own', () => {
    for (const [name] of cases) expect(name in direct || checkedBelow.includes(name), name).toBe(true);
  });
});

/**
 * Strict structural equality of plain data (numbers by Object.is, so NaN equals NaN; typed arrays by class, length and
 * element; objects by their own keys). Stricter than toEqual, and fast on long arrays.
 */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (ArrayBuffer.isView(a) || Array.isArray(a)) {
    const x = a as ArrayLike<unknown>, y = b as ArrayLike<unknown>;
    if (x.length !== y.length) return false;
    for (let i = 0; i < x.length; i++) if (!same(x[i], y[i])) return false;
    return true;
  }
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>, keys = Object.keys(x);
  if (keys.length !== Object.keys(y).length) return false;
  return keys.every((k) => k in y && same(x[k], y[k]));
}

/** How far y is from rest: the largest |sum_j w_ji sigma(g_j (y_j + theta_j)) + I_i - y_i|. */
function restResidual(c: CTRNNParams, inputs: ArrayLike<number>, y: ArrayLike<number>): number {
  let worst = 0;
  for (let i = 0; i < c.size; i++) {
    let input = inputs[i];
    for (let j = 0; j < c.size; j++) input += c.weights[j * c.size + i] / (1 + Math.exp(-c.gains[j] * (y[j] + c.biases[j])));
    worst = Math.max(worst, Math.abs(input - y[i]));
  }
  return worst;
}

/** Smallest and largest output of one neuron over 200 time units, after 600 to settle: the ported CTRNN class, RK4, step h. */
function outputRange(c: CTRNNParams, inputs: ArrayLike<number>, neuron: number, h = 0.01): [number, number] {
  const net = CTRNN.fromParams(c);
  for (let i = 0; i < c.size; i++) { net.externalInputs[i] = inputs[i]; net.setNeuronState(i, 0); }
  for (let k = 0; k < 600 / h; k++) net.rk4Step(h);
  let lo = 1, hi = 0;
  for (let k = 0; k < 200 / h; k++) { net.rk4Step(h); lo = Math.min(lo, net.outputs[neuron]); hi = Math.max(hi, net.outputs[neuron]); }
  return [lo, hi];
}

describe('jobs that compute something themselves', () => {
  // Beer's two-neuron oscillator (SimpleCTRNNMain.cpp): a rhythm for bias 1 between two Hopf bifurcations, near -3.00 and -2.50
  const beer = osc.circuit;

  it('a one-parameter family sets the named parameter, or scales the inputs', () => {
    const byKey = familyOf({ circuit: beer, key: 'w:0:1', inputs: [0.25, -0.5] });
    expect(byKey.circuit(3.5)).toEqual({ ...beer, weights: [4.5, 3.5, 1, 4.5] });
    expect(byKey.inputs(3.5)).toEqual([0.25, -0.5]);
    const byInput = familyOf({ circuit: beer, inputsPer: [2, -0.5] });
    expect(byInput.circuit(3)).toEqual(beer);
    expect(byInput.inputs(3)).toEqual([6, -1.5]);
  });

  it('dynamics.point and dynamics.branches return points at rest', () => {
    const point = jobs['dynamics.point']({ circuit: beer, inputs: [0, 0], state: [0, 0] });
    expect(point.eps).toHaveLength(1);
    for (const e of point.eps) expect(restResidual(beer, [0, 0], e.y)).toBeLessThan(1e-9);
    expect(point.lc).not.toBeNull();
    // (inputs scaled by the parameter: neuron 1 gets lambda, neuron 2 minus half of it)
    const family = { circuit: beer, inputsPer: [1, -0.5] };
    const branches = jobs['dynamics.branches']({ family, range: [-2, 2] });
    let n = 0;
    for (const b of branches) for (const q of b.points) {
      expect(q.lambda).toBeGreaterThanOrEqual(-2 - 1e-9);
      expect(q.lambda).toBeLessThanOrEqual(2 + 1e-9);
      expect(restResidual(beer, [q.lambda, -0.5 * q.lambda], q.y)).toBeLessThan(1e-9);
      n++;
    }
    expect(n).toBeGreaterThan(20);
  });

  it('dynamics.envelope gives the range of a neuron over the rhythm at 41 evenly spaced parameter values', () => {
    const runs = [
      { family: { circuit: beer, key: 'bias:0', inputs: [0, 0] }, range: [-2.9, -2.6] as [number, number], neuron: 0 },
      { family: { circuit: beer, key: 'bias:0', inputs: [0, 0] }, range: [-2.9, -2.6] as [number, number], neuron: 1 },
      { family: { circuit: beer, inputsPer: [1, 0.5] }, range: [-0.15, 0.15] as [number, number], neuron: 1 },
    ];
    const first: number[] = [];
    for (const r of runs) {
      const out = jobs['dynamics.envelope']({ ...r, state: [0, 0] });
      // The circuit oscillates over the whole of each range, so every one of the 41 values is there; every fourth
      // is compared with a simulation
      expect(out).toHaveLength(41);
      for (const e of out) { expect(e.lo).toBeGreaterThan(0.1); expect(e.hi).toBeLessThan(0.9); expect(e.hi - e.lo).toBeGreaterThan(0.3); }
      const fam = familyOf(r.family);
      out.forEach((e, s) => {
        expect(e.l).toBeCloseTo(r.range[0] + ((r.range[1] - r.range[0]) * s) / 40, 12);
        if (s % 4) return;
        const [lo, hi] = outputRange(fam.circuit(e.l), fam.inputs(e.l), r.neuron);
        expect(Math.abs(e.lo - lo)).toBeLessThan(1e-4);
        expect(Math.abs(e.hi - hi)).toBeLessThan(1e-4);
      });
      first.push(out[0].hi);
    }
    // The two neurons' ranges differ away from the middle of the range, so the neuron asked for matters
    expect(Math.abs(first[0] - first[1])).toBeGreaterThan(0.05);
  }, 60000);

  it('the limit-cycle jobs leave out time constants below 0.01, and take steps a fast neuron needs', () => {
    // Neuron 2's time constant from 0.003 to 0.083 in steps of 0.002: the four values below 0.01 are left out (their
    // step, tau / 20, would make the job crawl), and the circuit oscillates at the other 37
    const family = { circuit: beer, key: 'tau:1', inputs: [0, 0] };
    const out = jobs['dynamics.envelope']({ family, range: [0.003, 0.083], state: [0, 0], neuron: 0 });
    expect(out).toHaveLength(37);
    expect(out[0].l).toBeCloseTo(0.011, 12);
    // With neuron 2 nearly a hundred times faster than neuron 1, a simulation needs a step well under 0.011
    for (const e of [out[0], out[36]]) {
      const [lo, hi] = outputRange({ ...beer, taus: [1, e.l] }, [0, 0], 0, 0.0005);
      expect(Math.abs(e.lo - lo)).toBeLessThan(1e-4);
      expect(Math.abs(e.hi - hi)).toBeLessThan(1e-4);
      expect(hi - lo).toBeGreaterThan(0.1);
    }
    // The continuation of cycles does not start at all if either end of the range is below 0.01
    const branches = jobs['dynamics.branches']({ family, range: [0.002, 2] });
    expect(branches.length).toBeGreaterThan(0);
    expect(jobs['dynamics.cycles']({ family, range: [0.002, 2], branches, state: [0, 0] })).toEqual([]);
    expect(jobs['dynamics.cycles']({ family, range: [2, 0.002], branches, state: [0, 0] })).toEqual([]);
  }, 60000);

  it('dynamics.cycles follows the rhythm between the two Hopf bifurcations and agrees with a direct simulation', () => {
    const family = { circuit: beer, key: 'bias:0', inputs: [0, 0] };
    const branches = jobs['dynamics.branches']({ family, range: [-6, 6] });
    const hopf = branches.flatMap((b) => b.bifurcations).filter((x) => x.kind === 'hopf').map((x) => x.lambda).sort((x, y) => x - y);
    expect(hopf).toHaveLength(2);
    const cycles = jobs['dynamics.cycles']({ family, range: [-3.2, -2.3], branches, state: [0, 0] });
    expect(cycles).toHaveLength(1);
    const points = cycles[0].points;
    expect(points.length).toBeGreaterThan(50);
    for (const q of points) {
      expect(q.lambda).toBeGreaterThan(hopf[0] - 1e-3);
      expect(q.lambda).toBeLessThan(hopf[1] + 1e-3);
    }
    // The envelope over the same range has entries only where there is a rhythm: at the 23 of its 41 values
    // (-3.2 + 0.0225 s) that lie between the Hopf bifurcations, from -2.9975 to -2.5025
    const envelope = jobs['dynamics.envelope']({ family, range: [-3.2, -2.3], state: [0, 0], neuron: 0 });
    expect(envelope).toHaveLength(23);
    for (const e of envelope) { expect(e.l).toBeGreaterThan(hopf[0]); expect(e.l).toBeLessThan(hopf[1]); }
    // In the middle (bias -2.75, the oscillator's own) the continued cycle has the simulated range of neuron 1
    const mid = points.reduce((best, q) => (Math.abs(q.lambda + 2.75) < Math.abs(best.lambda + 2.75) ? q : best));
    const [lo, hi] = outputRange(beer, [0, 0], 0);
    expect(Math.abs(mid.lambda + 2.75)).toBeLessThan(0.01);
    expect(Math.abs(mid.min[0] - lo)).toBeLessThan(1e-3);
    expect(Math.abs(mid.max[0] - hi)).toBeLessThan(1e-3);
    expect(mid.stable).toBe(true);
  }, 60000);

  it('phase.basins labels each cell with the attractor its center flows to (row = neuron 2, column = neuron 1)', () => {
    // Two uncoupled neurons, each with self-weight 6 and bias -3: each is bistable about output 1/2 (the middle
    // equilibrium, unstable, by symmetry), resting near 0.07 or 0.93. So a cell goes low or high in each
    // coordinate according to the side of 1/2 it starts on: label = (column >= 4) + 2 (row >= 4) on an 8 x 8 grid.
    const twoSwitches = { size: 2, taus: [1, 1], biases: [-3, -3], gains: [1, 1], weights: [6, 0, 0, 6] };
    const corners: [number, number][] = [[0.07, 0.07], [0.93, 0.07], [0.07, 0.93], [0.93, 0.93]];
    const labels = jobs['phase.basins']({ circuit: twoSwitches, attractors: corners, res: 8 });
    const want = Array.from({ length: 64 }, (_, cell) => (cell % 8 >= 4 ? 1 : 0) + (Math.floor(cell / 8) >= 4 ? 2 : 0));
    expect(Array.from(labels)).toEqual(want);
    // With only one corner listed, the cells that go elsewhere are -1
    const one = jobs['phase.basins']({ circuit: twoSwitches, attractors: [corners[3]], res: 8 });
    expect(Array.from(one)).toEqual(want.map((v) => (v === 3 ? 0 : -1)));

    // Two coupled circuits with unequal time constants and gains, against the ported CTRNN class stepped the same
    // way (Euler, step 0.05, 200 time units) from each cell's center. The first has two attractors and a basin
    // boundary that passes close to cell centers; the second has three, with boundaries across rows and columns.
    const coupled = [
      { circuit: { size: 2, taus: [0.7, 2], biases: [-3.4, -2.2], gains: [1.25, 1.5], weights: [6, 1, -1, 5.5] }, cells: [14, 67] },
      { circuit: { size: 2, taus: [0.7, 2], biases: [-3.9, -3.6], gains: [1.5, 1.25], weights: [6, 1.5, 1.5, 6] }, cells: [33, 38, 10] },
    ];
    for (const { circuit, cells } of coupled) {
      const rest = equilibriumPoints(circuit, [0, 0]).filter((e) => e.stability === 'stable').map((e): [number, number] => [e.outputs[0], e.outputs[1]]);
      expect(rest).toHaveLength(cells.length);
      const res = 9, got = jobs['phase.basins']({ circuit, attractors: rest, res });
      const sim: number[] = [];
      for (let b = 0; b < res; b++) for (let k = 0; k < res; k++) {
        const net = CTRNN.fromParams(circuit);
        net.setNeuronOutput(0, (k + 0.5) / res);
        net.setNeuronOutput(1, (b + 0.5) / res);
        for (let s = 0; s < 4000; s++) net.eulerStep(0.05);
        sim.push(rest.findIndex(([u, v]) => Math.hypot(u - net.outputs[0], v - net.outputs[1]) < 0.03));
      }
      expect(Array.from(got)).toEqual(sim);
      // (every cell reaches an attractor, and each attractor has a basin of some size)
      expect(cells.map((_, m) => sim.filter((v) => v === m).length)).toEqual(cells);
    }
  });

  it('phase.analysis returns the nullclines, the fixed points and one pair of manifolds per saddle', () => {
    // The two switches above have 3 x 3 fixed points: 4 attractors, 1 repeller and 4 saddles (one neuron in the middle)
    const circuit = { size: 2, taus: [1, 1], biases: [-3, -3], gains: [1, 1], weights: [6, 0, 0, 6] };
    const spec = { circuit, i: 0, j: 1, space: 'output' as const, outputs: [0.5, 0.5], inputs: [0, 0], xRange: [0, 1] as [number, number], yRange: [0, 1] as [number, number] };
    const out = jobs['phase.analysis'](spec);
    const slice = new PlaneSlice(spec);
    expect(out.fixed).toHaveLength(9);
    expect(out.fixed.filter((f) => f.kind === 'saddle')).toHaveLength(4);
    expect(out.manifolds).toHaveLength(4);
    expect(out.manifolds).toEqual(slice.fixedPoints().filter((f) => f.kind === 'saddle').map((f) => slice.saddleManifolds(f)));
    expect(out.fixed).toEqual(slice.fixedPoints());
    expect(out.null).toEqual(slice.nullclines(110));
  });

  it('map.center: a center-crossing pair with cross-weights -c and c starts to oscillate at self-weight 4', () => {
    // At the center (both outputs 1/2) the Jacobian is diag(1/tau) (W^T / 4 - 1), with trace (w / 4 - 1) (1/tau1 + 1/tau2)
    // and a positive determinant: a focus that is stable below w = 4 and unstable above, and while it is the only
    // equilibrium an unstable focus means a rhythm (Poincare-Bendixson). The count of equilibria is checked against
    // the Newton search of analysis/dynamics.ts, which shares no code with the classifier.
    const ws = [3, 3.9, 4.1, 6, 12], c = 5;
    const out = jobs['map.center']({ c, ws });
    const count = (w: number) => equilibriumPoints({ size: 2, taus: [1, 1], biases: [-(w + c) / 2, -(w - c) / 2], gains: [1, 1], weights: [w, -c, c, w] }, [0, 0]).length;
    expect(out.map((k) => k.equilibria)).toEqual(ws.map(count));
    expect(out.map((k) => k.equilibria)).toEqual([1, 1, 1, 1, 9]);
    expect(out.slice(0, 4).map((k) => k.rhythm)).toEqual([false, false, true, true]);
  });

  it('visual.field returns the velocity field and the paths from six starting positions', () => {
    const out = jobs['visual.field']({ circuit: categorizer, shape: 'line' });
    expect(out.field).toEqual(velocityField(categorizer, 'line'));
    // Each path starts with the object at its offset from the agent, at the height objects fall from
    expect(out.paths.map((path) => path[0])).toEqual([-40, -25, -12, 12, 25, 40].map((off) => [off, START_Y]));
    expect(out.paths[4]).toEqual(trialPath(categorizer, 'line', 25));
    expect(out.paths[4]).not.toEqual(trialPath(categorizer, 'circle', 25));
  });

  it('visual.switch covers the figure’s axes, and a switch at the start or after the landing is no switch', () => {
    const out = jobs['visual.switch']({ circuit: categorizer, start: 'circle' });
    // The figure (explore/catch/figures.tsx) draws starting positions from -40 to 40 and says the object lands at about 87
    const landing = (START_Y - BodySize / 2) / FALL_SPEED;
    expect(out.offsets[0]).toBe(-40);
    expect(out.offsets[out.offsets.length - 1]).toBe(40);
    for (let k = 1; k < out.offsets.length; k++) expect(out.offsets[k] - out.offsets[k - 1]).toBe(out.offsets[1] - out.offsets[0]);
    expect(out.times[0]).toBe(0);
    expect(out.times[out.times.length - 1]).toBeGreaterThan(landing);
    for (let k = 1; k < out.times.length; k++) expect(out.times[k]).toBeGreaterThan(out.times[k - 1]);
    expect(out.caught).toEqual(switchGrid(categorizer, 'circle', out.offsets, out.times));
    // Switched at time 0 the object is a line all the way down; switched after it has landed it stayed a circle:
    // the two edge columns are the outcomes of ordinary trials (the visual agent's own trial runner)
    const caughtAs = (shape: 'circle' | 'line') =>
      out.offsets.map((offset) => Math.abs(runVisualTrial(CTRNN.fromParams(categorizer), { shape, offset, vy: -FALL_SPEED, size: 30 }, 0.1)) < CATCH_DISTANCE);
    expect(out.caught.map((row) => row[0])).toEqual(caughtAs('line'));
    expect(out.caught.map((row) => row[row.length - 1])).toEqual(caughtAs('circle'));
    // (this categorizer catches most circles and no line, so the two columns differ)
    expect(caughtAs('line').some((v) => v)).toBe(false);
    expect(caughtAs('circle').filter((v) => v).length).toBeGreaterThan(10);
  }, 60000);

  it('visual.catchCurve runs over diameters 10 to 50, with the ordinary outcomes at the standard diameter 30', () => {
    const out = jobs['visual.catchCurve']({ circuit: categorizer });
    expect(out.sizes).toEqual([10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50]);
    expect(out.circle).toHaveLength(21);
    expect(out.line).toHaveLength(21);
    // The smallest circles are missed like lines, the largest all caught; no size of line is caught as often as not
    expect([out.circle[0], out.circle[20]]).toEqual([0, 1]);
    expect(Math.max(...out.line)).toBeLessThan(0.5);
    // At diameter 30 the share caught over offsets -40..40 is that of the outcome figure's trials, run another way
    const all = outcomes(categorizer);
    const share = (caught: boolean[]) => {
      const inRange = caught.filter((_, k) => Math.abs(OUTCOME_OFFSETS[k]) <= 40);
      return inRange.filter((v) => v).length / inRange.length;
    };
    expect(out.circle[10]).toBe(share(all.circle));
    expect(out.line[10]).toBe(share(all.line));
    expect(out.circle[10]).toBeGreaterThan(0.7);
    expect(out.line[10]).toBe(0);
  }, 60000);

  it('visual.pinScores averages the trial scores, over all trials and over each shape', () => {
    const states = [p('visual'), { ...p('visual'), circuit: categorizer }];
    const out = jobs['visual.pinScores'](states);
    states.forEach((s, k) => {
      const sum = { circle: 0, line: 0 }, n = { circle: 0, line: 0 };
      for (const t of runAllVisualTrials(s)) {
        // (these states have circles and lines only)
        if (t.shape !== 'circle' && t.shape !== 'line') throw new Error(`a trial with a ${t.shape}`);
        sum[t.shape] += t.score; n[t.shape]++;
      }
      expect(n.circle).toBeGreaterThan(0);
      expect(n.line).toBeGreaterThan(0);
      expect(out[k].circles).toBeCloseTo(sum.circle / n.circle, 12);
      expect(out[k].lines).toBeCloseTo(sum.line / n.line, 12);
      expect(out[k].all).toBeCloseTo((sum.circle + sum.line) / (n.circle + n.line), 12);
    });
    // (the default circuit does much better on lines than on circles, so the three numbers are not interchangeable)
    expect(out[0].lines - out[0].circles).toBeGreaterThan(0.3);
    expect(out[0]).not.toEqual(out[1]);
  });

  it('visual.ensemble passes the number of trials per shape', () => {
    const state = p('visual');
    const out = jobs['visual.ensemble']({ state, perShape: 4 });
    expect(out).toEqual(visualEnsemble(state, { perShape: 4 }));
    expect(out.trials).toBe(8);
  });

  it('guided.trials and guided.pinScores score each task with that task’s trials', () => {
    const s = p('guided');
    expect(s.task).toBe('size');
    const size = meanScore(runAllGuidedTrials({ ...s, task: 'size' })), aperture = meanScore(runAllGuidedTrials({ ...s, task: 'aperture' }));
    // (the default circuit does the size task and is at chance on the other, so swapping the two would show)
    expect(size - aperture).toBeGreaterThan(0.3);
    const out = jobs['guided.trials'](s);
    expect(out.results).toEqual(runAllGuidedTrials(s));
    expect(out.otherFitness).toBe(aperture);
    expect(jobs['guided.trials']({ ...s, task: 'aperture' }).otherFitness).toBe(size);
    expect(jobs['guided.pinScores']([s, { ...s, task: 'aperture' }])).toEqual([{ size, aperture }, { size, aperture }]);
  });

  it('chemotaxis.trials returns the trials with their fitness; agent.simulateMany keeps the order of its states', () => {
    const s = p('chemotaxis');
    const out = jobs['chemotaxis.trials'](s);
    expect(out.results).toEqual(runAllChemoTrials(s));
    expect(out.fitness).toBe(trialSetFitness(out.results));
    expect(jobs['chemotaxis.pinFits']([s])).toEqual([out.fitness]);
    const a = p('oscillator'), b = { ...a, circuit: { ...a.circuit, biases: [-2.75, -1.25] } };
    const recs = jobs['agent.simulateMany']({ agent: 'oscillator', states: [a, b, a] });
    expect(recs).toHaveLength(3);
    expect(recs[1]).toEqual(agentModules.oscillator.simulate(b));
    expect(recs[2]).toEqual(agentModules.oscillator.simulate(a));
    expect(recs[1]).not.toEqual(recs[0]);
  });

  it('oscillator.mapRows evaluates each cell at its center, rows over y and columns over x', () => {
    // A 3 x 3 grid over bias 1 in [-3.5, -2] and bias 2 in [-2.5, -1]: cells 0.5 wide, centers at
    // x = -3.25, -2.75, -2.25 and y = -2.25, -1.75, -1.25. The middle cell is the oscillator itself.
    const args = { state: osc, x: 'bias:0', y: 'bias:1', xr: [-3.5, -2] as [number, number], yr: [-2.5, -1] as [number, number], res: 3 };
    const xs = [-3.25, -2.75, -2.25], ys = [-2.25, -1.75, -1.25];
    for (const metric of ['amplitude', 'stable'] as const) {
      const out = jobs['oscillator.mapRows']({ ...args, metric, row0: 0, row1: 3 });
      expect(out).toHaveLength(9);
      for (let row = 0; row < 3; row++) for (let k = 0; k < 3; k++)
        expect(out[row * 3 + k], `${metric} ${row} ${k}`).toEqual(mapCell(osc, 'bias:0', xs[k], 'bias:1', ys[row], metric));
      // A slice of rows is the same rows
      expect(jobs['oscillator.mapRows']({ ...args, metric, row0: 1, row1: 3 })).toEqual(out.slice(3));
      if (metric === 'amplitude') {
        // Only the middle cell oscillates (it is between the Hopf bifurcations, the others are outside), and no
        // two cells are alike, so a cell evaluated at another cell's center would show
        expect(out[4].amplitude).toBeGreaterThan(0.5);
        expect(Number.isFinite(out[4].period)).toBe(true);
        out.forEach((cell, k) => { if (k !== 4) expect(cell.amplitude).toBeLessThan(0.1); });
        expect(new Set(out.map((cell) => cell.amplitude)).size).toBe(9);
      }
    }
  });

  it('oscillator.curves finds the fold curves that map.curves finds for the same circuit and box', () => {
    const xr: [number, number] = [-6, 6], yr: [number, number] = [-5, 7];
    const out = jobs['oscillator.curves']({ state: osc, x: 'bias:0', y: 'bias:1', xr, yr });
    const plane = jobs['map.curves']({ weights: beer.weights, taus: beer.taus, box: { t1: xr, t2: yr } });
    expect(out).not.toBeNull();
    const folds = out!.curves.filter((c) => c.kind === 'fold').map((c) => c.points.map((q) => [q.l1, q.l2]));
    expect(folds.length).toBeGreaterThan(1);
    // (the oscillator job drops stubs of one or two points; the bias-plane job keeps them)
    expect(folds).toEqual(plane.fold.filter((f) => f.length > 2));
    for (const c of out!.curves) expect(c.points.length).toBeGreaterThan(2);
  });

  it('orientation.summary and memory.summary give the performance the task modules compute themselves', () => {
    const o = p('orientation');
    const os = jobs['orientation.summary'](o);
    expect(os.results).toEqual(runOrientTrials(o, orientEvalTrials));
    expect(os.evalPerf).toBeCloseTo(orientPerformance(o, orientEvalTrials, o.dt), 12);
    expect(os.randomPerf).toBe(orientPerformance(o, randomOrientTrials(100, 1996), o.dt));
    expect(os.evalPerf).not.toBe(os.randomPerf);
    for (const task of ['vertical', 'diagonal'] as const) {
      const m = { ...p('memory'), ...minimalAgents()[task], task };
      const ms = jobs['memory.summary'](m);
      const evalTrials = memoryEvalTrials(task), randomTrials = randomMemoryTrials(task, 200, 2000);
      expect(ms.results).toEqual(runMemoryTrials(m, evalTrials));
      expect(ms.randomResults).toEqual(runMemoryTrials(m, randomTrials));
      expect(ms.evalPerf).toBeCloseTo(memoryPerformance(m, task, evalTrials, m.dt, m.blindAfter), 12);
      expect(ms.randomPerf).toBeCloseTo(memoryPerformance(m, task, randomTrials, m.dt, m.blindAfter), 12);
      expect(ms.evalPerf).not.toBe(ms.randomPerf);
    }
  });

  it('pce.swap pairs the agents in the order it names them', () => {
    const [A, B] = pcePair('cs2_1n'), other = pcePair('cs1_3n')[0];
    const out = jobs['pce.swap']({ trials: 30 });
    expect(out).toEqual({
      AB: pceScores([A, B]).mean, AA: pceScores([A, A]).mean, BB: pceScores([B, B]).mean, BA: pceScores([B, A]).mean, A3: pceScores([A, other]).mean,
    });
    // The evolved partners cross reliably; an agent with a copy of itself, or with a stranger, is near chance
    expect(new Set(Object.values(out)).size).toBe(5);
    expect(Math.min(out.AB, out.BA)).toBeGreaterThan(0.9);
    expect(Math.max(out.AA, out.BB, out.A3)).toBeLessThan(0.6);
  });

  it('protocell.space uses the food levels it is given', () => {
    const out = jobs['protocell.space']({ F1: 20, F2: 9, n: 8 });
    const params = { ...PROTO_DEFAULTS, F1: 20, F2: 9 };
    expect(out).toEqual({ map: survivalMap(params, 8), portrait: portrait(params) });
    expect(out).not.toEqual(jobs['protocell.space']({ F1: PROTO_DEFAULTS.F1, F2: PROTO_DEFAULTS.F2, n: 8 }));
    expect(out).not.toEqual(jobs['protocell.space']({ F1: 9, F2: 20, n: 8 }));
  });

  it('evo.halfway is the speed of the walker halfway between each two of the ten fastest', () => {
    const out = jobs['evo.halfway']({ all: true });
    expect(out).toHaveLength(TOP.length);
    for (let i = 0; i < TOP.length; i++) {
      // Halfway between a walker and itself is that walker: its stored speed (four decimals in the committed runs)
      expect(out[i][i]).toBe(walkSpeed(walker3(TOP[i].genome)));
      expect(Math.abs(out[i][i] - TOP[i].speed)).toBeLessThan(1e-4);
      for (let j = 0; j < TOP.length; j++) expect(out[i][j]).toBe(out[j][i]);
    }
    // ...and between two different ones it is the middle point of the line evo.blend draws between them
    expect(out[0][1]).toBe(blendLine(0, 1, 2)[1]);
    expect(out[2][7]).toBe(blendLine(2, 7, 2)[1]);
    expect(out[0][1]).not.toBe(out[0][0]);
    expect(out[0][1]).not.toBe(out[1][1]);
  });

  it('reuse.trial silences the unit it is given, unit 0 included, and none for -1', () => {
    const intact = jobs['reuse.trial']({ net: 0, task: 'pole', unit: -1 }), lesioned = jobs['reuse.trial']({ net: 0, task: 'pole', unit: 0 });
    expect(intact).toEqual(reuseTrial(reuseNet(0), 'pole', SHOW_START.pole, null));
    expect(lesioned).toEqual(reuseTrial(reuseNet(0), 'pole', SHOW_START.pole, { unit: 0, value: 0 }));
    expect(lesioned).not.toEqual(intact);
  });

  it('relcat.mid and relcat.traces report the named agent’s trials', () => {
    for (const agent of ['A', 'B'] as const) {
      const net = relcatAgents()[agent];
      const mid = jobs['relcat.mid']({ agent, sizes: [30, 40] });
      // The state when the second circle appears does not depend on that circle's size (the job uses 35; here 50)
      [30, 40].forEach((first, k) => {
        const trial = relTrial(net, first, 50);
        expect(mid[k]).toEqual({ states: trial.midStates, outputs: trial.midOutputs });
      });
      expect(mid[0]).not.toEqual(mid[1]);
      const traces = jobs['relcat.traces']({ agent, firsts: [30, 44], second: 37 });
      [30, 44].forEach((first, k) => {
        const trial = relTrial(net, first, 37, { every: 4 });
        const second = trial.samples.filter((x) => x.phase === 2);
        expect(second.length).toBeGreaterThan(5);
        expect(second.length).toBeLessThan(trial.samples.length);
        expect(traces[k]).toEqual({ first, caught: trial.caught, gap: second.map((x) => x.gap), outputs: second.map((x) => x.outputs) });
      });
    }
    expect(jobs['relcat.mid']({ agent: 'A', sizes: [30] })).not.toEqual(jobs['relcat.mid']({ agent: 'B', sizes: [30] }));
  });
});

// ------------------------------------------------------------------ jobs with a context

import { detailOverTime, infoOverTime, laggedMI } from '../src/sim/analysis/information';
import { visualEnsemble } from '../src/sim/agents/visual/ensemble';

describe('information jobs read their context', () => {
  it('info.over and info.detail match a direct computation on the ensemble they are given', () => {
    const e = visualEnsemble(p('visual'), { perShape: 6 });
    const opts = { bins: 4, binning: 'width' as const, stride: 4 };
    for (const stim of [0, 1]) expect(jobs['info.over']({ stim, opts }, e)).toEqual(infoOverTime(e, stim, opts));
    expect(jobs['info.over']({ stim: 0, opts }, e)).not.toEqual(jobs['info.over']({ stim: 1, opts }, e));
    const d = jobs['info.detail']({ stim: 0, a: 1, b: 2, opts }, e);
    expect(d).toEqual(detailOverTime(e, 0, 1, 2, opts));
    expect(d).not.toEqual(detailOverTime(e, 0, 1, 3, opts));
    expect(d).not.toEqual(detailOverTime(e, 1, 1, 2, opts));
    expect(() => structuredClone(d)).not.toThrow();
  });

  it('info.lagged returns one row per channel, and the target’s entropy as its information about itself at lag 0', () => {
    const ch = agentModules.oscillator.simulate(osc).channels;
    const lags = [-5, 0, 5];
    const lag = jobs['info.lagged']({ keys: ['o1', 'o2'], target: 'o1', lags, bins: 4, from: 100 }, ch);
    expect(lag.rows).toEqual([laggedMI(ch.o1, ch.o1, lags, 4, 100), laggedMI(ch.o2, ch.o1, lags, 4, 100)]);
    expect(lag.rows[0]).not.toEqual(lag.rows[1]);
    // I(X; X) = H(X): with four equal-width bins of a rhythm's output, between 1 and 2 bits
    expect(lag.hT).toBe(lag.rows[0][1]);
    expect(lag.hT).toBeGreaterThan(1);
    expect(lag.hT).toBeLessThanOrEqual(2);
    // Information about the target at another time is no more than its entropy
    for (const row of lag.rows) for (const v of row) expect(v).toBeLessThanOrEqual(lag.hT + 1e-12);
  });
});
