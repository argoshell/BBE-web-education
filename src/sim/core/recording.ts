// A time series of named channels produced by simulating an agent.

export interface ChannelSpec {
  key: string;
  label: string;
  group: string;
  /** Optional fixed display range. */
  range?: [number, number];
}

export interface Recording {
  /** Time of each sample. Sample 0 is the initial state. */
  t: Float64Array;
  channels: Record<string, Float64Array>;
  /** Scalar results, e.g. fitness or average velocity. */
  summary: Record<string, number>;
}

/** Collects samples into growable arrays, then freezes them into a Recording. */
export class Recorder {
  private t: number[] = [];
  private data: Record<string, number[]> = {};

  private keys: string[];
  private cols: number[][];
  constructor(keys: string[]) {
    this.keys = keys;
    for (const k of keys) this.data[k] = [];
    this.cols = keys.map((k) => this.data[k]);
  }

  push(t: number, values: Record<string, number>): void {
    this.t.push(t);
    for (const k of this.keys) this.data[k].push(values[k]);
  }

  /** As push, with the values in key order (no object per sample; the row can be reused). */
  pushRow(t: number, row: ArrayLike<number>): void {
    this.t.push(t);
    const cols = this.cols;
    for (let i = 0; i < cols.length; i++) cols[i].push(row[i]);
  }

  finish(summary: Record<string, number> = {}): Recording {
    const channels: Record<string, Float64Array> = {};
    for (const k of this.keys) channels[k] = Float64Array.from(this.data[k]);
    return { t: Float64Array.from(this.t), channels, summary };
  }
}
