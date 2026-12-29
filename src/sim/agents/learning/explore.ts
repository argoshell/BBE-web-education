// Analyses for the "Learning without synaptic plasticity" explorable, on the circuits printed in Izquierdo, Harvey & Beer
// (2008, Tables A1 and A2): accuracy, where the memory is, editing it, and forgetting.

import { RandomState } from '../../core/random';
import { drawSequence, IGNORE_WITHIN, makeNetwork, PAIR_DELAY, phaseNames, runSequence, scoreTests, tableA1, tableA2, TEMPS, WAIT, type EnvPlan, type LearningController, type LearnMode, type StepInfo } from './index';

export const LEARNERS: Record<'discrete' | 'continuum', { ctl: LearningController; mode: LearnMode }> = {
  discrete: { ctl: tableA1, mode: 'discrete' },
  continuum: { ctl: tableA2, mode: 'continuum' },
};

/** Fraction of tests answered correctly over random sequences (3 environments, 1 to 3 tests each). */
export function accuracy(which: 'discrete' | 'continuum', sequences = 200, seed = 1): number {
  const { ctl, mode } = LEARNERS[which], rs = new RandomState(seed), ns = makeNetwork(ctl);
  let ok = 0, n = 0;
  for (let r = 0; r < sequences; r++) {
    const s = scoreTests(runSequence(ctl, drawSequence(rs, mode, 3, [1, 3]), 0.1, undefined, ns));
    ok += s.accuracy * s.n; n += s.n;
  }
  return ok / n;
}

/** Run a plan, optionally overwriting some node states just after the first pairing: one step (0.1) into the delay
 *  that follows it, the first moment the run reports that the pairing is over. Returns the tests. */
export function runEdited(ctl: LearningController, plan: EnvPlan[], setStates?: Record<number, number>) {
  let edited = false, prev = '';
  const ns = makeNetwork(ctl);
  return runSequence(ctl, plan, 0.1, (net, _t, info: StepInfo) => {
    if (setStates && !edited && prev === 'pair' && info.phase === 'delay') {
      // setNeuronState also updates the output, which the next step reads
      for (const [k, v] of Object.entries(setStates)) net.setNeuronState(Number(k), v);
      edited = true;
    }
    prev = info.phase;
  }, ns);
}

/** Node states just after a pairing with temperature T (from rest): one step (0.1) into the delay, the same moment
 *  runEdited writes at. The slow nodes move little in that step. */
export function stateAfterPairing(ctl: LearningController, T: number): number[] {
  let out: number[] = [], prev = '';
  runSequence(ctl, [{ pair: T, delay: 20, tests: [] }], 0.1, (net, _t, info) => {
    if (prev === 'pair' && info.phase === 'delay' && !out.length) out = Array.from(net.states);
    prev = info.phase;
  });
  return out;
}

/** Correlation of each node's state with the paired temperature, at the end of each phase (Figure 17). */
export function memoryCorrelation(which: 'discrete' | 'continuum', sequences = 150, seed = 2): { phase: string; r: number[] }[] {
  const { ctl, mode } = LEARNERS[which], rs = new RandomState(seed), n = ctl.circuit.size;
  const phases: string[] = phaseNames;
  const data: Record<string, { p: number[]; y: number[][] }> = {};
  const ns = makeNetwork(ctl), last = new Float64Array(n);
  for (const ph of phases) data[ph] = { p: [], y: [] };
  for (let r = 0; r < sequences; r++) {
    const plan = drawSequence(rs, mode, 1, [2, 2]);
    let prev = 'rest', have = false;
    runSequence(ctl, plan, 0.1, (net, _t, info) => {
      if (info.phase !== prev && have && data[prev]) { data[prev].p.push(plan[0].pair); data[prev].y.push(Array.from(last)); }
      prev = info.phase; last.set(net.states); have = true;
    }, ns);
  }
  const corr = (a: number[], b: number[]) => {
    const ma = a.reduce((s, v) => s + v, 0) / a.length, mb = b.reduce((s, v) => s + v, 0) / b.length;
    let c = 0, va = 0, vb = 0;
    for (let i = 0; i < a.length; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; }
    return va && vb ? c / Math.sqrt(va * vb) : 0;
  };
  return phases.filter((ph) => data[ph].p.length > 2).map((ph) => ({ phase: ph, r: Array.from({ length: n }, (_, i) => corr(data[ph].p, data[ph].y.map((y) => y[i]))) }));
}

export type ForgetKind = 'random' | 'different' | 'same';

/** Fraction correct on the k-th test after one pairing (continuum), when the earlier tests are random, all different
 *  from the paired temperature, or all the same as it (Figure 10d). The k-th test itself is same or different at random. */
export function forgetting(kind: ForgetKind, tests = 12, sequences = 300, seed = 4): number[] {
  const { ctl } = LEARNERS.continuum, rs = new RandomState(seed), ns = makeNetwork(ctl);
  const ok = new Array(tests).fill(0), n = new Array(tests).fill(0);
  for (let r = 0; r < sequences; r++) {
    const pair = rs.uniformRandom(TEMPS[0], TEMPS[1]), plan: EnvPlan = { pair, delay: rs.uniformRandom(PAIR_DELAY[0], PAIR_DELAY[1]), tests: [] };
    // One sequence per target position k, so that earlier tests follow the rule and test k is a fair same/different
    for (let k = 0; k < tests; k++) {
      const p: EnvPlan = { ...plan, tests: [] };
      for (let j = 0; j <= k; j++) {
        let temp: number;
        if (j === k) temp = rs.uniformRandom(0, 1) < 0.5 ? pair : rs.uniformRandom(TEMPS[0], TEMPS[1]);
        else if (kind === 'same') temp = pair;
        else if (kind === 'different') { do temp = rs.uniformRandom(TEMPS[0], TEMPS[1]); while (Math.abs(temp - pair) < IGNORE_WITHIN); }
        else temp = rs.uniformRandom(0, 1) < 0.5 ? pair : rs.uniformRandom(TEMPS[0], TEMPS[1]);
        p.tests.push({ temp, wait1: rs.uniformRandom(WAIT[0], WAIT[1]), wait2: rs.uniformRandom(WAIT[0], WAIT[1]) });
      }
      const res = runSequence(ctl, [p], 0.1, undefined, ns)[k];
      if (res.counts) { n[k]++; if (res.correct) ok[k]++; }
    }
  }
  return ok.map((v, k) => (n[k] ? v / n[k] : NaN));
}
