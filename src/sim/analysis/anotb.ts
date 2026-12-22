// The dynamic field model of the A-not-B error, after Dineva & Schöner (2018, Appendix 1 and Table A1), which revises
// Thelen, Schöner, Scheier & Smith (2001): an activation field over reaching direction, a memory trace of past reaches,
// and a reach decided by a self-stabilised peak that forms when the field is boosted at the end of the delay.
//
//   tau du/dt = -u + h + s_task + s_spec + S_pre u_pre + boost + ∫ w(x - x') f(u(x')) dx'
//   w(d) = w_excite exp(-d²/(2 sigma_w²)) - w_inhib,   f(u) = 1 / (1 + exp(-beta u))
//   tau_pre du_pre/dt = -u_pre + f(u)   only while the field is boosted (the reach), held otherwise
//
// Time is in steps of 10 ms (the paper's Euler step). Noise enters as fluctuating input strengths, S + q xi(t), one
// independent xi per input bump (task at A, task at B, the cue), drawn each step. The appendix doesn't say how that term is
// scaled in the Euler step. Here it is an Euler–Maruyama term added to u directly, q sqrt(dt) xi (not divided by tau),
// which gives about the paper's rate of spontaneous errors; divided by tau, the noise is too weak to cause any.
// Worker-safe: no DOM.

import { RandomState } from '../core/random';

export interface FieldParams {
  n: number;
  locA: number;
  locB: number;
  /** Resting level: -12 models young infants, -9 older ones (Appendix 2). */
  hRest: number;
  hBoost: number;
  sigmaW: number;
  wExcite: number;
  wInhib: number;
  beta: number;
  /** Strength of the fluctuations in each input's strength. */
  q: number;
  /** Multiplies the noise term in the Euler step (see the note at the top). */
  noiseGain: number;
  taskStr: number;
  /** Extra task input at A on the first A trials (the training procedure); later trials get 0. */
  taskAsym: number[];
  taskWidth: number;
  specStr: number;
  specWidth: number;
  preStr: number;
  tau: number;
  tauPre: number;
  preBeta: number;
  /** Euler step, in units of 10 ms (the paper uses 1). */
  dt: number;
  relax: number;
  cue: number;
  delay: number;
  reach: number;
}

export const DEFAULT_FIELD: FieldParams = {
  n: 201, locA: 50, locB: 150, hRest: -12, hBoost: 9, sigmaW: 10, wExcite: 2, wInhib: 1, beta: 1.5,
  q: 0.1, noiseGain: 1, taskStr: 2, taskAsym: [1.2, 0.8, 0.4], taskWidth: 10, specStr: 10, specWidth: 10, preStr: 1,
  tau: 100, tauPre: 1000, preBeta: 1.5, dt: 1, relax: 300, cue: 300, delay: 300, reach: 700,
};

export type Side = 'A' | 'B';
export type Reach = 'A' | 'B' | 'none';
export type Phase = 'relax' | 'cue' | 'delay' | 'reach';

export const sigmoid = (beta: number, u: number) => 1 / (1 + Math.exp(-beta * u));

const gauss = (n: number, at: number, width: number) =>
  Float64Array.from({ length: n }, (_, x) => Math.exp(-((x - at) ** 2) / (2 * width * width)));

/** The field and memory trace of one infant across trials: the trace carries over, the field is reset each trial. */
export interface FieldState {
  u: Float64Array;
  pre: Float64Array;
}

export const freshState = (p: FieldParams): FieldState => ({ u: new Float64Array(p.n).fill(p.hRest), pre: new Float64Array(p.n) });

export interface TrialRecord {
  cued: Side;
  reach: Reach;
  /** The field every `every` steps, rows of n values (only when recording). */
  field?: Float64Array[];
  /** The memory trace at the same times. */
  trace?: Float64Array[];
  /** u at A and at B at the end of the delay, just before the boost. */
  endOfDelay: { a: number; b: number };
}

export interface TrialOptions {
  /** Index of the trial among the A trials, for the training asymmetry (B trials and later A trials get none). */
  asymIndex?: number;
  /** Record field and trace every this many steps. */
  every?: number;
  /** Override the delay, in steps. */
  delay?: number;
  /** Override the cue strength. */
  specStr?: number;
}

/** Run one trial from `s` (field reset to rest first), updating `s` in place. */
export function runTrial(p: FieldParams, s: FieldState, cued: Side, rs: RandomState, opt: TrialOptions = {}): TrialRecord {
  const { n } = p;
  const gA = gauss(n, p.locA, p.taskWidth), gB = gauss(n, p.locB, p.taskWidth);
  const gCue = gauss(n, cued === 'A' ? p.locA : p.locB, p.specWidth);
  const asym = opt.asymIndex !== undefined ? p.taskAsym[opt.asymIndex] ?? 0 : 0;
  const specStr = opt.specStr ?? p.specStr;
  const delay = opt.delay ?? p.delay;
  // excitation kernel, truncated at 4 widths
  const R = Math.ceil(4 * p.sigmaW);
  const k = Float64Array.from({ length: 2 * R + 1 }, (_, i) => p.wExcite * Math.exp(-((i - R) ** 2) / (2 * p.sigmaW * p.sigmaW)));
  const u = s.u, pre = s.pre;
  u.fill(p.hRest);
  const f = new Float64Array(n), du = new Float64Array(n);
  const st = (v: number) => Math.round(v / p.dt);
  const ends = [st(p.relax), st(p.relax + p.cue), st(p.relax + p.cue + delay), st(p.relax + p.cue + delay + p.reach)];
  const total = ends[3];
  const every = opt.every;
  const field: Float64Array[] | undefined = every ? [] : undefined;
  const trace: Float64Array[] | undefined = every ? [] : undefined;
  let endOfDelay = { a: 0, b: 0 };
  // Euler–Maruyama: the noise term scales with the square root of the step
  const dtTau = p.dt / p.tau, dtPre = p.dt / p.tauPre, g = p.noiseGain * p.q * Math.sqrt(p.dt);
  for (let t = 0; t < total; t++) {
    if (every && t % every === 0) { field!.push(u.slice()); trace!.push(pre.slice()); }
    if (t === ends[2]) endOfDelay = { a: u[p.locA], b: u[p.locB] };
    const phase: Phase = t < ends[0] ? 'relax' : t < ends[1] ? 'cue' : t < ends[2] ? 'delay' : 'reach';
    let total_f = 0;
    for (let x = 0; x < n; x++) { f[x] = sigmoid(p.beta, u[x]); total_f += f[x]; }
    // fluctuating strengths: each step draws one value for each input bump
    const xiA = rs.gaussianRandom(0, 1), xiB = rs.gaussianRandom(0, 1), xiC = rs.gaussianRandom(0, 1);
    const boost = phase === 'reach' ? p.hBoost : 0;
    const cue = phase === 'cue';
    const sA = cue ? 0 : p.taskStr + asym, sB = cue ? 0 : p.taskStr;
    for (let x = 0; x < n; x++) {
      let exc = 0;
      const lo = Math.max(0, x - R), hi = Math.min(n - 1, x + R);
      for (let y = lo; y <= hi; y++) exc += k[y - x + R] * f[y];
      const input = cue ? specStr * gCue[x] : sA * gA[x] + sB * gB[x];
      const noise = cue ? xiC * gCue[x] : xiA * gA[x] + xiB * gB[x];
      du[x] = dtTau * (-u[x] + p.hRest + boost + input + p.preStr * pre[x] + exc - p.wInhib * total_f) + g * noise;
    }
    if (phase === 'reach') for (let x = 0; x < n; x++) pre[x] += dtPre * (-pre[x] + sigmoid(p.preBeta, u[x]));
    for (let x = 0; x < n; x++) u[x] += du[x];
  }
  if (every) { field!.push(u.slice()); trace!.push(pre.slice()); }
  const a = u[p.locA], b = u[p.locB];
  const reach: Reach = a > 0 && a >= b ? 'A' : b > 0 ? 'B' : 'none';
  return { cued, reach, field, trace, endOfDelay };
}

export interface ParadigmOptions {
  aTrials?: number;
  bTrials?: number;
  /** Use the training asymmetry on the first A trials. */
  training?: boolean;
  every?: number;
  delay?: number;
  specStr?: number;
  /** Clear the memory trace before the B trials (a stand-in for standing the infant up; see the page). */
  standUp?: boolean;
}

/** One infant through the paradigm: A trials, then B trials, the memory trace carried across. */
export function runParadigm(p: FieldParams, seed: number, opt: ParadigmOptions = {}): TrialRecord[] {
  const { aTrials = 6, bTrials = 2, training = true } = opt;
  const rs = new RandomState(seed);
  const s = freshState(p);
  const out: TrialRecord[] = [];
  for (let i = 0; i < aTrials + bTrials; i++) {
    const cued: Side = i < aTrials ? 'A' : 'B';
    if (opt.standUp && i === aTrials) s.pre.fill(0);
    out.push(runTrial(p, s, cued, rs, { asymIndex: training && i < aTrials ? i : undefined, every: opt.every, delay: opt.delay, specStr: opt.specStr }));
  }
  return out;
}

// ------------------------------------------------------------------ what the page's figures ask for

/** The page simulates at a 50 ms step, which gives the same decisions and rates as the paper's 10 ms (tests). */
export const PAGE_DT = 5;

/** Settings an experimenter or the reader can change; delay in seconds. specStr 'mixed' cycles through 1..11 by infant,
 * as the paper's statistics did. */
export interface Setting {
  hRest: number;
  delay: number;
  specStr: number | 'mixed';
  training: boolean;
  standUp: boolean;
}

export const YOUNG: Setting = { hRest: -12, delay: 3, specStr: 10, training: true, standUp: false };

const specFor = (st: Setting, seed: number) => (st.specStr === 'mixed' ? 1 + (seed % 11) : st.specStr);
const paramsFor = (st: Setting): FieldParams => ({ ...DEFAULT_FIELD, dt: PAGE_DT, hRest: st.hRest });

export interface Recorded {
  n: number;
  /** Rows of the field per trial (each row n values, every `every` steps). */
  rowsPerTrial: number[];
  field: Float32Array;
  trace: Float32Array;
  reaches: Reach[];
  cued: Side[];
  /** Phase boundaries within a trial, as row indices. */
  bounds: number[];
}

/** One infant, with the field and trace recorded for display. */
export function recordInfant(st: Setting, seed: number): Recorded {
  const p = paramsFor(st), every = 4;
  const trials = runParadigm(p, seed, { training: st.training, delay: 100 * st.delay, specStr: specFor(st, seed), standUp: st.standUp, every });
  const rows = trials.map((t) => t.field!.length);
  const total = rows.reduce((a, b) => a + b, 0);
  const field = new Float32Array(total * p.n), trace = new Float32Array(total * p.n);
  let r = 0;
  for (const t of trials) for (let k = 0; k < t.field!.length; k++, r++) { field.set(t.field![k], r * p.n); trace.set(t.trace![k], r * p.n); }
  const step = p.dt * every;
  const bounds = [p.relax, p.relax + p.cue, p.relax + p.cue + 100 * st.delay].map((v) => v / step);
  return { n: p.n, rowsPerTrial: rows, field, trace, reaches: trials.map((t) => t.reach), cued: trials.map((t) => t.cued), bounds };
}

/** Many infants: each one's reaches as a string such as "AAAABAAA" ("-" for no reach). */
export function crowd(st: Setting, from: number, count: number, bTrials = 2): string[] {
  const p = paramsFor(st);
  return Array.from({ length: count }, (_, i) => {
    const seed = 1 + from + i;
    return runParadigm(p, seed, { training: st.training, delay: 100 * st.delay, specStr: specFor(st, seed), standUp: st.standUp, bTrials })
      .map((t) => (t.reach === 'none' ? '-' : t.reach)).join('');
  });
}

/** Summary of many infants' reaches (6 A trials, then B trials). */
export function crowdStats(runs: string[]) {
  const spont = runs.map((r) => [...r.slice(0, 6)].filter((c) => c === 'B').length);
  const byErrors = Array.from({ length: 7 }, (_, n) => {
    const these = runs.filter((_, i) => spont[i] === n);
    return { n, count: these.length, persevere: these.filter((r) => r[6] === 'A').length };
  });
  return {
    count: runs.length,
    spontaneous: spont.reduce((a, b) => a + b, 0) / Math.max(1, 6 * runs.length),
    persevere: runs.filter((r) => r[6] === 'A').length / Math.max(1, runs.length),
    noErrors: spont.filter((n) => n === 0).length / Math.max(1, runs.length),
    byErrors,
  };
}

/** The field settling for a few seconds with lids at A and B, a memory trace at A of the given strength, and the boost on
 * or off: what the decision figure shows. Deterministic for a given seed. */
export function settle(trace: number, boost: boolean, seed: number, hRest = -12) {
  const p = { ...DEFAULT_FIELD, dt: PAGE_DT, hRest, hBoost: boost ? DEFAULT_FIELD.hBoost : 0 };
  const s = freshState(p);
  const g = gauss(p.n, p.locA, p.taskWidth);
  for (let x = 0; x < p.n; x++) s.pre[x] = trace * g[x];
  // a trial with no cue: lids only, and the boost (if on) through the reach phase
  const r = runTrial({ ...p, cue: 0, delay: 0, relax: 0 }, s, 'A', new RandomState(seed));
  const gB = gauss(p.n, p.locB, p.taskWidth);
  const input = Float64Array.from({ length: p.n }, (_, x) => p.hRest + p.taskStr * (g[x] + gB[x]) + p.preStr * trace * g[x]
    + (boost ? p.hBoost : 0));
  return { u: Array.from(s.u), input: Array.from(input), reach: r.reach };
}
