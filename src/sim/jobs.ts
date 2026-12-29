// Named analysis jobs that run in a background worker (src/workers/analysis.worker.ts) so slow
// computations never freeze the page. Every job takes and returns structured-cloneable data.

import { detailOverTime, infoOverTime, laggedMI, type Ensemble, type InfoOptions } from './analysis/information';
import { equilibriumBranches, equilibriumPoints, findLimitCycle, type Branch } from './analysis/dynamics';
import { cycleBranches } from './analysis/cycles';
import { setParam } from './core/circuitParams';
import type { CTRNNParams } from './core/ctrnn';
import { RandomState } from './core/random';
import { runAllTrials as runAllVisualTrials, type VisualState } from './agents/visual';
import { heldRhythms, PAIRS, periodAt, recover, recoverAll, sampleRoles, type Targets, type Trio } from './analysis/homeorhythm';
import { visualEnsemble } from './agents/visual/ensemble';
import { meanScore, runAllGuidedTrials, type GuidedState, type TrialGrid } from './agents/visual/guided';
import { guidedEnsemble } from './agents/visual/guidedEnsemble';
import { approachCurve, boundary, correctFraction, CURVE_POSITIONS, guidedAgents, guidedTrial, type TrialOptions } from './agents/visual/guidedExplore';
import type { GuidedTask } from './agents/visual/guided';
import { relcatEnsemble, runAllRelcatTrials, type RelcatState } from './agents/relcat';
import { relAccuracy, relcatAgents, relMatrix, relTrial } from './agents/relcat/explore';
import { cueAnalysis, probeAnalysis, raceAnalysis } from './agents/infodyn/analysis';
import type { InfoNet } from './agents/infodyn/model';
import { refinedFitness as refinedChemoFitness, runAllTrials as runAllChemoTrials, trialSetFitness, type ChemoState } from './agents/chemotaxis';
import { mapCell, mapCircuit, refinedFitness, type MapCell, type MapMetric, type OscState, type ParamKey } from './agents/oscillator';
import { bifurcationCurves } from './analysis/bifurcation2';
import { PlaneSlice, type PlaneSpec } from './analysis/phasePlane';
import { centerCrossingBiases, circuitAt, classifyTwoNeuron, lineDiagram, mapCurves, mapRows, sampleCircuits, type BiasPlaneSpec } from './analysis/biasMap';
import { evolveWalkerDemo } from './agents/legged/evolveDemo';
import { lesionScores, phaseCurves } from './agents/chemotaxis/explore';
import { catchCurve, commitTrial, outcomes, switchGrid, trialPath, velocityField, type Tweak } from './agents/visual/explore';
import type { ObjectShape } from './agents/visual/body';
import type { WormParams } from './agents/chemotaxis/body';
import { orientEvalTrials, orientPerformance, randomOrientTrials, runOrientTrials, type OrientState } from './agents/minimal/orientation';
import { performance as minimalPerformance } from './agents/minimal/common';
import { memoryError, memoryEvalTrials, randomMemoryTrials, runMemoryTrials, type MemoryState } from './agents/minimal/memory';
import { attentionPerformance, randomAttentionTrials, runAttentionTrials, type AttentionState } from './agents/minimal/attention';
import { attentionEnsemble, memoryEnsemble, orientationEnsemble } from './agents/minimal/ensembles';
import { attentionStats, memoryAccuracy, memoryVelocity, minimalAgents, persistenceStats, type MinimalAgentKey } from './agents/minimal/explore';
import { agentModules } from './agents/registry';
import { pceTrialScores, type PceState } from './agents/pce';
import { ghostCompare, pair as pcePair, scores as pceScores, touchShares, type PairKey } from './agents/pce/explore';
import { forgetting, LEARNERS, memoryCorrelation, type ForgetKind } from './agents/learning/explore';
import type { Recording } from './core/recording';
import { constantCurve } from './agents/legged/neuromod';
import { landscape, learnPath } from './agents/rlctrnn/explore';
import { inputPlane } from './agents/ultrastable/analysis';
import { portraits } from './agents/ultrastable/explore';
import type { UltrastableCircuit } from './agents/ultrastable/model';
import type { Circuit, RlParams } from './agents/rlctrnn/model';
import type { TaskParams } from './agents/rlctrnn/task';
import type { WalkerParams } from './agents/legged/walker';
import { cognitiveDomain, couplingSummary, type Form as GliderForm } from './analysis/glider';
import { lifetimeSweep } from './analysis/scl';
import { portrait, PROTO_DEFAULTS, survivalMap } from './analysis/protocell';
import { crowd as anotbCrowd, recordInfant, type Setting as AnotbSetting } from './analysis/anotb';
import { newtonMap } from './analysis/computer';
import { rangeCurves } from './analysis/body';
import { scaling } from './analysis/limits';
import { reuseNet, reuseTrial, SHOW_START } from './analysis/reuse';
import type { ReuseTask } from './agents/minimal/reuse';
import { pairTrace, soloRun, tsEquilibria, tsFastRest, tsPair, worldTrace } from './analysis/timescale';
import { catchTable } from './analysis/reactive';
import { sandboxJobs } from './sandbox/jobs';
import { readModules, type ModuleOptions } from './analysis/modules';
import { distanceErrors, sweep as pointSweep } from './analysis/pointing';
import { accuracy as selfAccuracy, conditionTable, type SelfCondition } from './analysis/selfnonself';
import { blinding as refBlinding, generalization as refGeneralization, pairTable as refPairTable, timeGrid as refTimes } from './analysis/referential';
import type { RefCondition } from './agents/minimal/referential';
import { objectCentred, offsetGrid, agentTable as multiTable, playback as multiPlayback, removal as multiRemoval, switching as multiSwitching, timeGrid as multiTimes } from './analysis/onecircuit';
import { blendLine, blended, climb, randomTries, sliceMap, speed as walkSpeed, TOP, walker3, type ClimbSettings } from './analysis/evolution';
import { MULTI_CONDITIONS, type MultiCondition } from './agents/minimal/multieffector';
import { forgettingCurve, learningFitness, learningMap, stages, strobes, type LearningState } from './agents/learning';

/**
 * A one-parameter family that can cross to a worker: vary one parameter of a circuit with the inputs fixed,
 * or keep the circuit and scale the inputs (input i = inputsPer[i] * parameter, e.g. a sensor's reading).
 */
export type FamilySpec =
  | { circuit: CTRNNParams; key: string; inputs: number[] }
  | { circuit: CTRNNParams; inputsPer: number[] };

export function familyOf(f: FamilySpec): { circuit: (l: number) => CTRNNParams; inputs: (l: number) => number[] } {
  if ('inputsPer' in f) return { circuit: () => f.circuit, inputs: (l) => f.inputsPer.map((s) => s * l) };
  return { circuit: (l) => setParam(f.circuit, f.key, l), inputs: () => f.inputs };
}

/** Smallest time constant the limit-cycle jobs of the Dynamics card will integrate. */
const MIN_TAU = 0.01;

export const jobs = {
  ...sandboxJobs,
  // ---- simulated trials (the displayed trial, companion trials, pinned agents)
  'agent.simulate': (a: { agent: string; state: unknown }): Recording => agentModules[a.agent].simulate(a.state),
  'agent.simulateMany': (a: { agent: string; states: unknown[]; keys?: unknown[] }): Recording[] => {
    const m = agentModules[a.agent];
    return a.states.map((s) => m.simulate(s));
  },

  // ---- Dynamics card
  'dynamics.point': (a: { circuit: CTRNNParams; inputs: number[]; state: number[] }) => ({
    eps: equilibriumPoints(a.circuit, a.inputs),
    lc: findLimitCycle(a.circuit, a.inputs, a.state),
  }),
  'dynamics.branches': (a: { family: FamilySpec; range: [number, number] }): Branch[] => {
    try { return equilibriumBranches(familyOf(a.family), a.range[0], a.range[1]); } catch { return []; }
  },
  'dynamics.cycles': (a: { family: FamilySpec; range: [number, number]; branches: Branch[]; state: number[] }) => {
    const fam = familyOf(a.family);
    // A time constant at or near zero makes the integration step vanish: the continuation would never return
    if (a.range.some((l) => !(Math.min(...fam.circuit(l).taus) >= MIN_TAU))) return [];
    try { return cycleBranches(familyOf(a.family), a.range[0], a.range[1], a.branches, a.state); } catch { return []; }
  },
  'dynamics.envelope': (a: { family: FamilySpec; range: [number, number]; state: number[]; neuron: number }) => {
    const fam = familyOf(a.family), out: { l: number; lo: number; hi: number }[] = [];
    const S = 40, k = a.neuron;
    for (let s = 0; s <= S; s++) {
      const l = a.range[0] + ((a.range[1] - a.range[0]) * s) / S;
      const c = fam.circuit(l), I = fam.inputs(l);
      // The step is tau / 20: at or near zero the settling loop would never end
      if (!(Math.min(...c.taus) >= MIN_TAU)) continue;
      const lc = findLimitCycle(c, I, a.state, { settle: 100, maxPeriod: 200, h: Math.min(0.05, Math.min(...c.taus) / 20) });
      if (lc) {
        let lo = 1, hi = 0;
        for (const y of lc.trajectory) {
          const o = 1 / (1 + Math.exp(-c.gains[k] * (y[k] + c.biases[k])));
          lo = Math.min(lo, o); hi = Math.max(hi, o);
        }
        if (hi - lo > 1e-3) out.push({ l, lo, hi });
      }
    }
    return out;
  },

  // ---- phase portrait: nullclines, fixed points and saddle manifolds of a two-neuron slice
  // ---- dynamical modules: groups of neurons that switch together, each one's steady states, one cycle explained
  'modules.read': (a: { circuit: CTRNNParams; outs: Float64Array[]; ins: (Float64Array | undefined)[]; i0: number; i1: number; frac: number } & ModuleOptions) =>
    readModules(a.circuit, a.outs, a.ins, a.i0, a.i1, a.frac, { neurons: a.neurons, whole: a.whole, once: a.once }),
  'phase.analysis': (spec: PlaneSpec) => {
    const slice = new PlaneSlice(spec);
    const fixed = slice.fixedPoints();
    const manifolds = fixed.filter((p) => p.kind === 'saddle').map((p) => slice.saddleManifolds(p));
    return { null: slice.nullclines(110), fixed, manifolds };
  },

  /**
   * Basins of attraction of a two-neuron circuit (no external input) on a res x res grid of outputs in (0, 1)^2:
   * each cell is labeled with the index of the attractor (given in output coordinates) its center flows to,
   * or -1 if it doesn't settle near one (e.g. it ends on a limit cycle).
   */
  'phase.basins': (a: { circuit: CTRNNParams; attractors: [number, number][]; res: number }) => {
    const c = a.circuit, n = 2, res = a.res, dt = 0.05, labels = new Int8Array(res * res).fill(-1);
    const sig = (x: number) => 1 / (1 + Math.exp(-x));
    for (let b = 0; b < res; b++) for (let k = 0; k < res; k++) {
      const o0 = (k + 0.5) / res, o1 = (b + 0.5) / res;
      let y0 = Math.log(o0 / (1 - o0)) / c.gains[0] - c.biases[0], y1 = Math.log(o1 / (1 - o1)) / c.gains[1] - c.biases[1];
      let p0 = o0, p1 = o1;
      for (let s = 0; s < 4000; s++) {
        const i0 = c.weights[0] * p0 + c.weights[n] * p1, i1 = c.weights[1] * p0 + c.weights[n + 1] * p1;
        const d0 = (i0 - y0) / c.taus[0], d1 = (i1 - y1) / c.taus[1];
        y0 += dt * d0; y1 += dt * d1;
        p0 = sig(c.gains[0] * (y0 + c.biases[0])); p1 = sig(c.gains[1] * (y1 + c.biases[1]));
        if (s % 20 === 19 && Math.abs(d0) + Math.abs(d1) < 1e-4) break;
      }
      let best = -1, bd = 0.03;
      a.attractors.forEach(([u, v], m) => { const d = Math.hypot(u - p0, v - p1); if (d < bd) { bd = d; best = m; } });
      labels[b * res + k] = best;
    }
    return labels;
  },

  // ---- maps of two-neuron bias space (CTRNN explorable, part 2)
  'map.rows': (a: { spec: BiasPlaneSpec; res: number; row0: number; row1: number }) => mapRows(a.spec, a.res, a.row0, a.row1),
  'map.curves': (spec: BiasPlaneSpec) => { try { return mapCurves(spec); } catch { return { fold: [], hopf: [] }; } },
  'map.line': (a: { weights: number[]; taus: number[]; from: [number, number]; to: [number, number] }) => lineDiagram(a, a.from, a.to),
  'map.sample': (a: { n: number; mode: 'uniform' | 'centered'; range: number; seed: number }) => sampleCircuits(a.n, a.mode, a.range, a.seed),
  /** The class of the center-crossing circuit with cross-weights -c, +c at each self-weight in ws. */
  'map.center': (a: { c: number; ws: number[] }) => a.ws.map((w) => {
    const ww = [w, -a.c, a.c, w], [t1, t2] = centerCrossingBiases(ww), k = classifyTwoNeuron(circuitAt({ weights: ww, taus: [1, 1] }, t1, t2));
    return { rhythm: k.rhythm, equilibria: k.equilibria };
  }),

  // ---- neuromodulation explorable: speed at constant levels of modulation, one curve per walker
  'nm.curves': (a: { walkers: WalkerParams[]; ms: number[] }): number[][] => a.walkers.map((p) => constantCurve(p, a.ms)),
  // ---- RL-CTRNN explorable: one learning run in weight space, and a slice of the fitness landscape
  'rl.path': (a: { start: Circuit; seed: number; duration: number; net?: Partial<RlParams>; task?: Partial<TaskParams> }) => learnPath(a.start, a.seed, a.duration, a.net, a.task),
  // ---- ultrastability (Izquierdo, Aguilera & Beer 2013): equilibria over the proxy, basins and the exploratory cycle
  'ultra.portraits': (a: { circuit: UltrastableCircuit }) => portraits(a.circuit),
  'ultra.inputPlane': (a: { circuit: UltrastableCircuit; others?: number[][] }) => inputPlane(a.circuit, { others: a.others }),
  'rl.landscape': (a: { base: Circuit; a: number; b: number; size: number; transients: boolean }) => landscape(a.base, a.a, a.b, a.size, a.transients),
  // ---- walker explorable: a short evolutionary run, with snapshots of the best walker
  'walker.evolve': (a: Parameters<typeof evolveWalkerDemo>[0]) => evolveWalkerDemo(a),

  // ---- chemotaxis explorable
  'chemo.lesions': (w: WormParams) => lesionScores(w),
  'chemo.phase': (a: { worm: WormParams; step: number }) => phaseCurves(a.worm, a.step),

  // ---- catch-or-avoid explorable
  'visual.field': (a: { circuit: CTRNNParams; shape: ObjectShape }) => ({
    field: velocityField(a.circuit, a.shape),
    paths: [-40, -25, -12, 12, 25, 40].map((off) => trialPath(a.circuit, a.shape, off)),
  }),
  'reuse.trial': (a: { net: number; task: ReuseTask; unit: number }) => reuseTrial(reuseNet(a.net), a.task, SHOW_START[a.task], a.unit < 0 ? null : { unit: a.unit, value: 0 }),
  'timescale.rest': (_a: { pair: 0 }) => ({ whole: tsEquilibria(tsPair, 61), fast: tsFastRest(tsPair) }),
  'timescale.world': (a: { rate: number }) => worldTrace(tsPair, a.rate),
  'timescale.pair': (a: { brain: number; body: number }) => pairTrace(tsPair, { brain: a.brain, body: a.body }),
  'timescale.solo': (a: { answer: number; drift: number }) => soloRun(tsPair, a.answer, a.drift),
  'visual.commit': (a: { circuit: CTRNNParams; shape: ObjectShape; offset: number; tweak?: Tweak }) => commitTrial(a.circuit, a.shape, a.offset, a.tweak),
  'visual.outcomes': (a: { circuit: CTRNNParams; tweak?: Tweak }) => outcomes(a.circuit, a.tweak),
  'visual.switch': (a: { circuit: CTRNNParams; start: ObjectShape }) => {
    const offsets = Array.from({ length: 21 }, (_, k) => -40 + 4 * k), times = Array.from({ length: 45 }, (_, k) => k * 2);
    return { offsets, times, caught: switchGrid(a.circuit, a.start, offsets, times) };
  },
  'visual.catchCurve': (a: { circuit: CTRNNParams }) => {
    const sizes = Array.from({ length: 21 }, (_, k) => 10 + 2 * k);
    return { sizes, circle: catchCurve(a.circuit, 'circle', sizes), line: catchCurve(a.circuit, 'line', sizes) };
  },
  // Perceiving affordances (explorable): the page's agents by name, so the worker builds them itself
  'guided.curves': (a: { agent: 'size' | 'aperture' | 'both'; task: GuidedTask; sizes: number[]; opts?: TrialOptions }) => approachCurve(guidedAgents()[a.agent], a.task, a.sizes, a.opts),
  'guided.correct': (a: { agents: ('size' | 'aperture' | 'both')[]; tasks: GuidedTask[]; opts?: TrialOptions }) =>
    a.agents.map((ag) => a.tasks.map((t) => correctFraction(guidedAgents()[ag], t, a.opts))),
  'guided.holds': (a: { holds: number[] }) => a.holds.map((h) => [correctFraction(guidedAgents().size, 'size', { hold: h }), correctFraction(guidedAgents().aperture, 'aperture', { hold: h })]),
  'guided.bodies': (a: { bodies: number[]; sizes: number[] }) => a.bodies.map((b) => boundary(a.sizes, approachCurve(guidedAgents().aperture, 'aperture', a.sizes, { bodySize: b }))),
  // Relational categorization (explorable): agents by name, built in the worker
  'relcat.matrix': (a: { agent: 'A' | 'B'; sizes: number[]; setStates?: Record<number, number> }) => relMatrix(relcatAgents()[a.agent], a.sizes, { setStates: a.setStates }),
  'relcat.mid': (a: { agent: 'A' | 'B'; sizes: number[] }) => a.sizes.map((f) => { const r = relTrial(relcatAgents()[a.agent], f, 35); return { states: r.midStates, outputs: r.midOutputs }; }),
  'relcat.traces': (a: { agent: 'A' | 'B'; firsts: number[]; second: number }) => a.firsts.map((f) => {
    const r = relTrial(relcatAgents()[a.agent], f, a.second, { every: 4 });
    return { first: f, caught: r.caught, gap: r.samples.filter((x) => x.phase === 2).map((x) => x.gap), outputs: r.samples.filter((x) => x.phase === 2).map((x) => x.outputs) };
  }),
  'relcat.accuracy': (a: { agent: 'A' | 'B'; n: number; minDiff: number }) => relAccuracy(relcatAgents()[a.agent], a.n, a.minDiff),
  // Minimally cognitive behaviour (explorable): agents by name, built in the worker
  'minimal.persistence': (a: { agent: MinimalAgentKey }) => persistenceStats(minimalAgents()[a.agent]),
  'minimal.memoryVelocity': (a: { xs: number[] }) => a.xs.map((x) => memoryVelocity(minimalAgents().vertical, x)),
  'minimal.memoryAccuracy': (a: { task: 'vertical' | 'diagonal' }) => memoryAccuracy(minimalAgents()[a.task], a.task),
  'minimal.attention': (a: { n: number }) => attentionStats(minimalAgents().attention, a.n),
  // Learning without synaptic plasticity (explorable): the paper's circuits by name
  'learning.strobes': (a: { which: 'discrete' | 'continuum'; sequences: number }) => strobes(LEARNERS[a.which].ctl, LEARNERS[a.which].mode, a.sequences, 0.1).map((s) => ({ kind: s.kind, pair: s.pair, state: Array.from(s.state) })),
  'learning.map': (a: { steps: number }) => learningMap(LEARNERS.continuum.ctl, a.steps, 0.1).map((r) => Array.from(r)),
  'learning.corr': (a: { which: 'discrete' | 'continuum' }) => memoryCorrelation(a.which),
  'learning.forget': (a: { kinds: ForgetKind[]; tests: number; sequences: number }) => a.kinds.map((k) => forgetting(k, a.tests, a.sequences)),
  // Perceptual crossing (perceptual crossing explorable): published pairs by name
  'pce.trials': (s: PceState) => pceTrialScores(s),
  'pce.shares': (a: { pairs: PairKey[] }) => a.pairs.map((k) => touchShares(pcePair(k))),
  'pce.ghost': (a: { key: PairKey; shifts: number[] }) => a.shifts.map((s) => ({ shift: s, ...ghostCompare(pcePair(a.key), s) })),
  'pce.swap': (_a: { trials: number }) => {
    const [A, B] = pcePair('cs2_1n'), c3 = pcePair('cs1_3n')[0];
    return { AB: pceScores([A, B]).mean, AA: pceScores([A, A]).mean, BB: pceScores([B, B]).mean, BA: pceScores([B, A]).mean, A3: pceScores([A, c3]).mean };
  },
  // Is a glider alive? (explorable): every environment pattern of the canonical gliders, tried in the worker
  'glider.domain': (_a: { forms: 'W+R' }) => cognitiveDomain(),
  'glider.coupling': (a: { form: GliderForm }) => couplingSummary(a.form),
  // A factory that makes itself (explorable): how long a cell lasts at each decay rate, with and without bond inhibition
  'scl.lifetimes': (a: { pds: number[]; runs: number; steps: number }) => lifetimeSweep(a),
  // Seeing between the rays (explorable): where binary and graded pointers rest, and their error at other distances
  'pointing.sweep': (a: { n: number }) => pointSweep(['binary', 'fixed'], a.n),
  'pointing.distance': (a: { distances: number[] }) => distanceErrors(['binary', 'fixed'], a.distances),
  'self.table': (a: { n: number }) => conditionTable(a.n),
  'multi.paths': (a: { n: number }) => { const offsets = offsetGrid(a.n); return { offsets, conditions: MULTI_CONDITIONS.map((cond) => ({ cond, ...objectCentred(cond, offsets) })) }; },
  'multi.playback': (a: { n: number }) => multiPlayback(a.n),
  'multi.removal': (a: { n: number; step: number }) =>
    MULTI_CONDITIONS.map((cond) => ({ cond, ...multiRemoval(cond, multiTimes(a.step), a.n) })),
  'multi.switch': (a: { from: MultiCondition; n: number; step: number }) => multiSwitching(a.from, multiTimes(a.step), a.n),
  'multi.table': (a: { n: number }) => multiTable(a.n),
  'ref.general': (a: { cond: RefCondition; n: number; seed?: number }) => refGeneralization(a.cond, a.n, a.seed),
  'ref.table': (a: { cond: RefCondition; n: number; m: number }) => refPairTable(a.cond, a.n, a.m),
  'ref.blind': (a: { cond: RefCondition; step: number }) => refBlinding(a.cond, refTimes(a.step)),
  'self.accuracy': (a: { n: number; cond: SelfCondition }) => selfAccuracy(a.n, a.cond),
  // Reactive and dynamical agents (explorable): fast objects caught in two worlds
  'reactive.catches': (a: { wc: number; n?: number }) => catchTable(a.wc, a.n),
  // What the method can't do yet (explorable): random and center-crossing circuits of growing size
  'limits.scaling': (a: { sizes: number[]; samples: number; seed: number }) => ({ random: scaling(a.sizes, a.samples, 'random', a.seed), center: scaling(a.sizes, a.samples, 'center', a.seed) }),
  // What the body contributes (explorable): each walker's speed in legs with other swing ranges
  'body.ranges': (a: { walkers: WalkerParams[]; ranges: number[] }) => rangeCurves(a.walkers, a.ranges),
  // Evolved, not designed (explorable): random circuits, the landscape of one-neuron walkers, a population on it, and blends
  'hr.held': (a: { circuit: CTRNNParams; biases: number[] }) => heldRhythms(a.circuit, a.biases),
  'hr.pace': (a: { taus: number[] }) => PAIRS.map((p) => a.taus.map((t) => periodAt(p.circuit, t))),
  'hr.roles': (a: { from: number; count: number }) => sampleRoles(a.from, a.count),
  'hr.recover': (a: { trio: Trio; from: [number, number]; targets: Targets; T: number; every: number }) => recover(a.trio, a.from, a.targets, a.T, a.every),
  'hr.recoverAll': (a: { trio: Trio; targets: Targets }) => recoverAll(a.trio, a.targets),
  'evo.random': (a: { from: number; count: number }) => randomTries(a.from, a.count),
  'evo.map': (a: { n: number }) => sliceMap(a.n),
  'evo.climb': (a: { st: ClimbSettings; gens: number }) => climb(a.st, a.gens),
  'evo.blend': (a: { i: number; j: number; steps: number }) => blendLine(a.i, a.j, a.steps),
  'evo.halfway': (_a: { all: true }) => TOP.map((_, i) => TOP.map((_t, j) => walkSpeed(walker3(blended(Math.min(i, j), Math.max(i, j), 0.5))))),
  // Reaching where you reached before (explorable): one infant's field and memory trace, and many infants' reaches
  'anotb.infant': (a: { st: AnotbSetting; seed: number }) => recordInfant(a.st, a.seed),
  'anotb.crowd': (a: { st: AnotbSetting; from: number; count: number }) => anotbCrowd(a.st, a.from, a.count),
  // A computer as a dynamical system (explorable): which root Newton's method finds from each guess
  'computer.newton': (a: { n: number; extent: number }) => newtonMap(a.n, a.extent),
  // Precarious and viable (explorable): the protocell's survival map and phase portrait at given food levels
  'protocell.space': (a: { F1: number; F2: number; n: number }) => {
    const p = { ...PROTO_DEFAULTS, F1: a.F1, F2: a.F2 };
    return { map: survivalMap(p, a.n), portrait: portrait(p) };
  },
  'guided.paths': (a: { agent: 'size' | 'aperture' | 'both'; task: GuidedTask; size: number; opts?: TrialOptions }) =>
    CURVE_POSITIONS.map((pos) => guidedTrial(guidedAgents()[a.agent], a.task, pos, a.size, { ...a.opts, every: 4 }).path),

  // ---- information panels (the ensemble or recording is the hook's context, sent to the worker once)
  'info.over': (a: { stim: number; opts: InfoOptions }, e: Ensemble) => infoOverTime(e, a.stim, a.opts),
  'info.detail': (a: { stim: number; a: number; b: number; opts: InfoOptions }, e: Ensemble) => detailOverTime(e, a.stim, a.a, a.b, a.opts),
  'info.lagged': (a: { keys: string[]; target: string; lags: number[]; bins: number; from: number }, ch: Record<string, Float64Array>) => ({
    rows: a.keys.map((k) => laggedMI(ch[k], ch[a.target], a.lags, a.bins, a.from)),
    hT: laggedMI(ch[a.target], ch[a.target], [0], a.bins, a.from)[0],
  }),

  // ---- page summaries
  'visual.trials': (s: VisualState) => runAllVisualTrials(s),
  /** Mean score (all trials, circles, lines) of each pinned circuit. */
  'visual.pinScores': (states: VisualState[]) => states.map((s) => {
    const r = runAllVisualTrials(s);
    const mean = (a: typeof r) => a.reduce((t, x) => t + x.score, 0) / Math.max(1, a.length);
    return { all: mean(r), circles: mean(r.filter((x) => x.shape === 'circle')), lines: mean(r.filter((x) => x.shape === 'line')) };
  }),
  'visual.ensemble': (a: { state: VisualState; perShape: number }) => visualEnsemble(a.state, { perShape: a.perShape }),
  'guided.trials': (s: GuidedState) => {
    const results = runAllGuidedTrials(s);
    const other = s.task === 'size' ? 'aperture' : 'size';
    return { results, otherFitness: meanScore(runAllGuidedTrials({ ...s, task: other }, 1000)) };
  },
  /** Fitness on both tasks for each pinned circuit. */
  'guided.pinScores': (states: GuidedState[]) => states.map((s) => ({
    size: meanScore(runAllGuidedTrials({ ...s, task: 'size' }, 1000)), aperture: meanScore(runAllGuidedTrials({ ...s, task: 'aperture' }, 1000)),
  })),
  'guided.ensemble': (a: { state: GuidedState; grid: TrialGrid }) => guidedEnsemble(a.state, a.grid),
  'relcat.trials': (s: RelcatState) => runAllRelcatTrials(s),
  'relcat.ensemble': (a: { state: RelcatState; sizes: number[] }) => relcatEnsemble(a.state, a.sizes),
  'infodyn.cue': (net: InfoNet) => cueAnalysis(net),
  'infodyn.probe': (net: InfoNet) => probeAnalysis(net),
  'infodyn.race': (a: { net: InfoNet; cue: number; probes: number[]; focus: number }) => raceAnalysis(a.net, a.cue, a.probes, a.focus),
  'chemotaxis.trials': (s: ChemoState) => { const results = runAllChemoTrials(s); return { results, fitness: trialSetFitness(results) }; },
  'chemotaxis.pinFits': (states: ChemoState[]) => states.map((s) => trialSetFitness(runAllChemoTrials(s))),
  'chemotaxis.refined': (s: ChemoState) => refinedChemoFitness(s),
  'oscillator.refined': (s: OscState) => refinedFitness(s),
  /** Rows [row0, row1) of the two-parameter map (requested in slices so the map fills in progressively). */
  'oscillator.mapRows': (a: { state: OscState; x: ParamKey; y: ParamKey; xr: [number, number]; yr: [number, number]; metric: MapMetric; res: number; row0: number; row1: number }) => {
    const out: MapCell[] = [];
    for (let row = a.row0; row < a.row1; row++) {
      const yv = a.yr[0] + ((a.yr[1] - a.yr[0]) * (row + 0.5)) / a.res;
      for (let k = 0; k < a.res; k++) out.push(mapCell(a.state, a.x, a.xr[0] + ((a.xr[1] - a.xr[0]) * (k + 0.5)) / a.res, a.y, yv, a.metric));
    }
    return out;
  },
  'oscillator.curves': (a: { state: OscState; x: ParamKey; y: ParamKey; xr: [number, number]; yr: [number, number] }) => {
    const zeros = new Array(a.state.circuit.size).fill(0);
    try {
      const r = bifurcationCurves({ circuit: (u, v) => mapCircuit(a.state, a.x, u, a.y, v), inputs: () => zeros }, { l1: a.xr, l2: a.yr });
      // With center-crossing biases a fold is degenerate (a pitchfork) and its continuation stops at once: drop the stubs
      return { ...r, curves: r.curves.filter((c) => c.points.length > 2) };
    } catch { return null; }
  },
  'orientation.summary': (s: OrientState) => {
    // The evaluation trials are run once: their performance is the mean miss of the same results
    const results = runOrientTrials(s, orientEvalTrials);
    let miss = 0;
    for (const r of results) miss += Math.abs(r.dx);
    return { evalPerf: minimalPerformance(miss / results.length), randomPerf: orientPerformance(s, randomOrientTrials(100, 1996), s.dt), results };
  },
  'orientation.ensemble': (s: OrientState) => orientationEnsemble(s, 200, s.dt),
  'memory.summary': (s: MemoryState) => {
    const evalTrials = memoryEvalTrials(s.task), randomTrials = randomMemoryTrials(s.task, 200, 2000);
    // Each set is run once: the performance is computed from the same results (as memoryPerformance does)
    const results = runMemoryTrials(s, evalTrials), randomResults = runMemoryTrials(s, randomTrials);
    const perf = (rs: typeof results) => { let sum = 0; for (const r of rs) sum += memoryError(s.task, r.dx, r.blindT, s.dt); return minimalPerformance(sum / rs.length); };
    return { evalPerf: perf(results), results, randomResults, randomPerf: perf(randomResults) };
  },
  'memory.ensemble': (s: MemoryState) => memoryEnsemble(s, 200),
  'attention.summary': (a: { state: AttentionState; trials: number; seed: number }) => ({
    evalPerf: attentionPerformance(a.state, randomAttentionTrials(a.trials, a.seed), a.state.dt),
    tests: runAttentionTrials(a.state, randomAttentionTrials(300, 2004)),
  }),
  'attention.ensemble': (s: AttentionState) => attentionEnsemble(s, 300, s.dt),
  'learning.summary': (s: LearningState) => ({
    stage4: learningFitness(s, s.mode, stages[3], 100, s.dt, new RandomState(7)),
    map: learningMap(s, 21, s.dt),
    forgetting: forgettingCurve(s, s.mode, 12, 120, s.dt),
    strobes: strobes(s, s.mode, 60, s.dt),
  }),
};

export type JobName = keyof typeof jobs;
export type JobArgs<K extends JobName> = Parameters<(typeof jobs)[K]>[0];
/** Large data a job reads besides its arguments (sent to the worker only when it changes). */
export type JobContext<K extends JobName> = Parameters<(typeof jobs)[K]> extends [unknown, infer C] ? C : undefined;
export type JobResult<K extends JobName> = Awaited<ReturnType<(typeof jobs)[K]>>;
