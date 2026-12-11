// Owns an evolutionary run outside React so it survives re-renders and page switches.

import type { AnyAgentModule } from '../../sim/agent';
import { TSearch, type GenerationRecord, type IndividualRecord, type SearchConfig } from '../../sim/core/tsearch';
import { WorkerPool } from '../../sim/workerPool';
import { loadRun, saveRun } from './storage';

export type RunStatus = 'idle' | 'running' | 'paused' | 'done' | 'loaded';

/** A run as stored in exported JSON. */
export interface RunFile {
  format: 'beer-web-run';
  version: 1;
  agentId: string;
  evoConfig: unknown;
  search: SearchConfig;
  individuals: { id: number; born: number; parents: number[]; perf: number; genome: number[] }[];
  generations: { gen: number; ids: number[]; perfs: number[]; best: number; avg: number; variance: number; bestId: number; bestSoFar: number; bestSoFarId: number }[];
}

/** Read-only view of a run, from a live TSearch or a loaded file. */
export interface RunData {
  agentId: string;
  evoConfig: unknown;
  search: SearchConfig;
  archive: Map<number, IndividualRecord>;
  generations: GenerationRecord[];
}

export function ancestry(run: RunData, id: number): IndividualRecord[] {
  const chain: IndividualRecord[] = [];
  let rec = run.archive.get(id);
  while (rec) {
    chain.push(rec);
    rec = rec.parents.length ? run.archive.get(rec.parents[0]) : undefined;
  }
  return chain.reverse();
}

export class EvolutionController {
  status: RunStatus = 'idle';
  run: RunData | null = null;
  error: string | null = null;
  evalsPerSecond = 0;
  private search: TSearch | null = null;
  private pool: WorkerPool | null = null;
  private listeners = new Set<() => void>();
  private version = 0;
  private timer = 0;
  /** The search whose loop is running (at most one loop per search). */
  private active: TSearch | null = null;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  getVersion = () => this.version;

  /**
   * Tell the views something changed. Status changes go out at once; progress during a run is passed on at
   * most ten times a second, however fast the generations come.
   */
  private notify(immediate = false) {
    const emit = () => { this.version++; this.listeners.forEach((f) => f()); };
    if (immediate) { clearTimeout(this.timer); this.timer = 0; emit(); return; }
    if (this.timer) return;
    this.timer = window.setTimeout(() => { this.timer = 0; emit(); }, 100);
  }

  async start(agent: AnyAgentModule, evoConfig: unknown, search: Omit<SearchConfig, 'vectorSize'>) {
    this.reset();
    const vectorSize = agent.genomeSize(evoConfig);
    const config: SearchConfig = { ...search, vectorSize };
    this.pool ??= new WorkerPool();
    try {
      this.search = new TSearch(config, this.pool.evaluator(agent.id, evoConfig));
    } catch (e) {
      this.error = String(e);
      this.notify(true);
      return;
    }
    this.run = { agentId: agent.id, evoConfig, search: config, archive: this.search.archive, generations: this.search.generations };
    this.status = 'running';
    this.notify(true);
    await this.loop();
  }

  private async loop() {
    const s = this.search;
    // One loop per search: resuming while the paused loop is still finishing its generation must not start a second
    if (!s || this.active === s) return;
    this.active = s;
    try {
      if (s.generations.length === 0) await s.initialize();
      this.notify();
      while (this.status === 'running' && !s.done && this.search === s) {
        const t0 = performance.now();
        await s.step();
        const rate = s.populationSize / Math.max((performance.now() - t0) / 1000, 1e-6);
        this.evalsPerSecond = this.evalsPerSecond > 0 ? 0.8 * this.evalsPerSecond + 0.2 * rate : rate;
        this.notify();
      }
      if (this.search === s && s.done) this.status = 'done';
    } catch (e) {
      // A run that was stopped or replaced had its workers released under it: nothing to report
      if (this.search === s) { this.error = String(e); this.status = 'paused'; }
    } finally {
      if (this.active === s) this.active = null;
      // The loop has stopped (between generations, unless an evaluation failed): release the workers and save
      // the run so a reload restores it
      if (this.search === s && this.status !== 'running') {
        if (this.status === 'done' && !s.done) this.setMaxGenerations(s.gen);
        this.pool?.terminate();
        this.notify(true);
        this.persist();
      }
    }
  }

  private setMaxGenerations(n: number) {
    if (this.search) this.search.config.maxGenerations = n;
    if (this.run) this.run.search.maxGenerations = n;
  }

  /** The loop stops after the generation being evaluated; it then saves the run. */
  pause() {
    if (this.status === 'running') { this.status = 'paused'; this.notify(true); }
  }

  /** End the run here and keep everything found so far (it can still be extended). */
  stop() {
    if (this.status !== 'running' && this.status !== 'paused') return;
    this.status = 'done';
    this.notify(true);
    // A paused run has no loop to finish up
    if (!this.active && this.search) { this.setMaxGenerations(this.search.gen); this.persist(); }
  }

  /** Save the current run so it is restored after a reload. */
  private persist() {
    const f = this.toFile();
    if (f) void saveRun(f.agentId, f);
  }

  resume() {
    if (this.status === 'paused' && this.search) { this.status = 'running'; this.notify(true); void this.loop(); }
  }

  /** Extend a finished run by more generations. */
  extend(extra: number) {
    if (!this.search || this.status !== 'done') return;
    this.setMaxGenerations(this.search.config.maxGenerations + extra);
    this.status = 'running';
    this.notify(true);
    void this.loop();
  }

  /** Discard the run, including the copy saved for the next visit. */
  reset() {
    const saved = this.run?.agentId;
    this.search = null;
    this.run = null;
    this.status = 'idle';
    this.error = null;
    this.evalsPerSecond = 0;
    this.pool?.terminate();
    if (saved) void saveRun(saved, null);
    this.notify(true);
  }

  toFile(): RunFile | null {
    const r = this.run;
    if (!r) return null;
    return {
      format: 'beer-web-run',
      version: 1,
      agentId: r.agentId,
      evoConfig: r.evoConfig,
      search: r.search,
      individuals: [...r.archive.values()].map((i) => ({ id: i.id, born: i.born, parents: i.parents, perf: i.perf, genome: Array.from(i.genome) })),
      generations: r.generations.map((g) => ({ ...g, ids: Array.from(g.ids), perfs: Array.from(g.perfs) })),
    };
  }

  /** Show a run from a file (view only). `save` keeps it for the next visit; off when it comes from that store. */
  load(file: RunFile, save = true) {
    if (file?.format !== 'beer-web-run' || !Array.isArray(file.individuals) || !Array.isArray(file.generations)) throw new Error('Not a beer-web run file');
    this.reset();
    const archive = new Map<number, IndividualRecord>();
    for (const i of file.individuals) archive.set(i.id, { ...i, genome: Float64Array.from(i.genome) });
    this.run = {
      agentId: file.agentId,
      evoConfig: file.evoConfig,
      search: file.search,
      archive,
      generations: file.generations.map((g) => ({ ...g, ids: Int32Array.from(g.ids), perfs: Float64Array.from(g.perfs) })),
    };
    this.status = 'loaded';
    this.notify(true);
    if (save) this.persist();
  }
}

const controllers = new Map<string, EvolutionController>();

/** One controller per agent page. */
export function controllerFor(agentId: string): EvolutionController {
  let c = controllers.get(agentId);
  if (!c) {
    const ctl = new EvolutionController();
    controllers.set(agentId, ctl);
    // Restore the last saved run unless a new one has started meanwhile
    // (a stored run this version can't read is ignored)
    void loadRun(agentId).then((f) => { if (f && ctl.status === 'idle') ctl.load(f, false); }).catch(() => {});
    c = ctl;
  }
  return c;
}
