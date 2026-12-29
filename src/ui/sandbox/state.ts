// What the sandbox page holds: a model's text, the parameter values and starts changed from it, and what a view
// needs to know about the model and its run.

import { ModelError } from '../../sim/sandbox/lang';
import { compileModel, type Model } from '../../sim/sandbox/model';
import type { ModelRef, RunResult, Start } from '../../sim/sandbox/jobs';
import type { Equilibrium } from '../../sim/sandbox/equilibria';
import type { LibraryEntry, ViewId } from '../../sim/sandbox/library/types';
import type { Theme } from '../theme';

export interface SandboxState {
  text: string;
  /** Parameter values changed from those written in the text, by name. */
  over: Record<string, number>;
  /** Starts changed from the model's own, by state. */
  x0: Record<string, number>;
  seed: number;
  /** The library entry the text was opened from. */
  lib?: string;
}

export interface TextError { message: string; line: number; col: number }

export function tryCompile(text: string): { model: Model; error?: undefined } | { model?: undefined; error: TextError } {
  try { return { model: compileModel(text) }; } catch (e) {
    if (e instanceof ModelError) return { error: { message: e.message, line: e.line, col: e.col } };
    return { error: { message: e instanceof Error ? e.message : String(e), line: 0, col: 0 } };
  }
}

/** A state read from an address: anything with a text. */
export function stateFromUrl(s: unknown): SandboxState | null {
  if (!s || typeof s !== 'object' || typeof (s as SandboxState).text !== 'string') return null;
  const u = s as Partial<SandboxState>;
  const nums = (o: unknown) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) as Record<string, number>;
  return { text: u.text!, over: nums(u.over), x0: nums(u.x0), seed: typeof u.seed === 'number' ? u.seed : 1, lib: typeof u.lib === 'string' ? u.lib : undefined };
}

export const entryState = (e: LibraryEntry): SandboxState => ({ text: e.text, over: {}, x0: {}, seed: 1, lib: e.id });

export const BLANK = `# My model
# A state is anything with a rate of change (x') or a next value (x(t+1)).
x' = r*x*(1 - x/K) - h      # a population, with a harvest
r = 1 in 0..3
K = 10 in 1..20
h = 1 in 0..4
x(0) = 2
duration 30
`;

/** Everything a view of the sandbox works from. */
export interface Sb {
  model: Model;
  /** The model as a job is told of it: the text and the parameters' current values. */
  ref: ModelRef;
  p: number[];
  /** The start as the reader set it (null where the model's own stands), and as it comes out. */
  x0: Start;
  start: Float64Array;
  seed: number;
  /** The run from that start, or null while the first one is on its way. */
  run: RunResult | null;
  pending: boolean;
  /** The sample the time marker is at. */
  cur: number;
  setCur: (k: number) => void;
  /** Time itself, for equations that depend on it: where the marker is (0 otherwise). */
  tNow: number;
  /** The states at the marker (the start, before the first run arrives). */
  xNow: Float64Array;
  /** States, then auxiliary quantities. */
  names: string[];
  /** The largest size each state reaches in the run (0 before it arrives): what counts as zero when one is printed. */
  scale: number[];
  color: (i: number) => string;
  setParam: (name: string, v: number | null) => void;
  setStart: (x: Record<string, number> | null) => void;
  entry: LibraryEntry | undefined;
  /** The resting states (fixed points, for a map) found, or null while the first search is on its way. */
  eq: Equilibrium[] | null;
  eqPending: boolean;
  /** Where the equilibrium searches look: seeds along the run and a range for each state. */
  seeds: number[][];
  box: [number, number][];
  show: (view: ViewId) => void;
  theme: Theme;
}

/** A recorded quantity by its index among `names`. */
export const seriesOf = (run: RunResult, n: number, i: number): Float64Array => (i < n ? run.states[i] : run.aux[i - n]);

/** The lowest and highest finite value among series (between samples `from` and `to`), widened a little. */
export function spanOf(series: ArrayLike<number>[], pad = 0.06, from = 0, to = Infinity): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const s of series) for (let k = from; k < Math.min(s.length, to); k++) { const v = s[k]; if (Math.abs(v) < 1e9) { if (v < lo) lo = v; if (v > hi) hi = v; } }
  if (!(hi >= lo)) return [-1, 1];
  if (hi - lo < 1e-9 * (1 + Math.abs(hi))) { const d = Math.max(0.5, Math.abs(hi) * 0.1); return [lo - d, hi + d]; }
  const d = (hi - lo) * pad;
  return [lo - d, hi + d];
}

/** A few states along a run, as starting points for a search. */
export function seedsOf(run: RunResult | null, start: Float64Array, count = 12): number[][] {
  const out: number[][] = [Array.from(start)];
  if (!run) return out;
  const len = run.t.length, ok = (x: number[]) => x.every((v) => Math.abs(v) < 1e6);
  for (let c = 1; c <= count; c++) {
    const k = Math.min(len - 1, Math.round((c * (len - 1)) / count)), x = run.states.map((s) => s[k]);
    if (ok(x)) out.push(x);
  }
  return out;
}

/** For each state, the range in which to scatter random starts: around what the run visits, and no less than ±10. */
export function boxOf(run: RunResult | null, start: Float64Array): [number, number][] {
  return Array.from(start, (s, i) => {
    let lo = s, hi = s;
    if (run) for (const v of run.states[i]) if (Math.abs(v) < 1e6) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const span = Math.max(hi - lo, 1);
    return [Math.min(-10, lo - span), Math.max(10, hi + span)] as [number, number];
  });
}

export const fmtComplex = (re: number, im: number, f: (v: number) => string): string =>
  Math.abs(im) < 1e-9 * (1 + Math.abs(re)) ? f(re) : `${f(re)} ${im < 0 ? '−' : '+'} ${f(Math.abs(im))}i`;

/** A value for print: one that is nothing but rounding error beside the size its quantity reaches is shown as 0. */
export const tidy = (v: number, scale: number) => (Math.abs(v) < 1e-9 * scale ? 0 : v);
