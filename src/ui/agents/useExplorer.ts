// State shared by every agent explorer page: current parameters (synced to the URL),
// the simulated recording, playback, phase-portrait axes, the selected evolved
// individual and up to three pinned individuals for comparison.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { AgentModule } from '../../sim/agent';
import type { Recording } from '../../sim/core/recording';
import { controllerFor } from '../evolution/controller';
import { useJob } from '../hooks/useJob';
import { parseHash, writeHash } from '../urlState';

export interface LoadedIndividual {
  id: number;
  born: number;
  perf: number;
  modified: boolean;
}

export interface Pin<P> {
  id: number;
  label: string;
  params: P;
  rec: Recording;
}

export interface ExplorerOptions<P> {
  /** Restore state from the URL (merge into defaults); return null if invalid. */
  fromUrl: (s: unknown) => P | null;
  defaultAxes: (p: P) => [string, string];
  /** Start from these parameters instead of the URL or the defaults (an explorer embedded in another page). */
  initial?: P;
  /** Mirror the parameters in the URL (default true; off when embedded, so the host page keeps its address). */
  syncUrl?: boolean;
}

export function useExplorer<P, E>(agent: AgentModule<P, E>, opts: ExplorerOptions<P>) {
  const [state, setStateRaw] = useState<P>(() => {
    if (opts.initial) return opts.initial;
    const { page, state } = parseHash();
    return (page === agent.id && state ? opts.fromUrl(state) : null) ?? agent.defaultParams();
  });
  const [loaded, setLoaded] = useState<LoadedIndividual | null>(null);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(20);
  const [win, setWin] = useState<[number, number]>([0, Infinity]);
  const [axes, setAxes] = useState<[string, string]>(() => opts.defaultAxes(state));
  const [evoConfig, setEvoConfig] = useState<E>(() => agent.defaultEvoConfig(state));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pins, setPins] = useState<Pin<P>[]>([]);
  // Follow which run the controller holds, not its progress: the evolution panel re-renders on every
  // generation, the rest of the page only when a run is started, loaded or discarded
  const ctl = controllerFor(agent.id);
  const run = useSyncExternalStore(ctl.subscribe, () => ctl.run);
  // Ids belong to one run, so a selection or pins from the run that was replaced would point at other individuals
  const lastRun = useRef(run);
  useEffect(() => {
    if (lastRun.current === run) return;
    lastRun.current = run;
    setSelectedId(null);
    setLoaded(null);
    setPins([]);
  }, [run]);

  /** Edit the parameters (marks a loaded individual as modified). */
  const setState = useCallback((s: P) => {
    setStateRaw(s);
    setLoaded((l) => (l ? { ...l, modified: true } : l));
  }, []);

  /** Replace the parameters with a fresh configuration (preset, reset). */
  const resetTo = useCallback((s: P) => {
    setStateRaw(s);
    setLoaded(null);
    setSelectedId(null);
  }, []);

  const syncUrl = opts.syncUrl ?? true;
  useEffect(() => (syncUrl ? writeHash(agent.id, state) : undefined), [agent.id, state, syncUrl]);

  // The displayed trial is simulated in a background worker (latest wins), so editing a parameter never
  // waits for a simulation on the main thread. Channels and the circuit view follow the state the
  // recording was computed for, so they always match it. Until the worker has a recording of the
  // current shape (first render, or a preset or task with another circuit size), simulate on the main
  // thread so pages that size things from the state never read a recording of another shape.
  const job = useJob('agent.simulate', useMemo(() => ({ agent: agent.id, state }), [agent.id, state]));
  const jobState = (job.args as { state: P } | undefined)?.state;
  const shapeKey = useCallback((p: P) => agent.channels(p).map((c) => c.key).join('|'), [agent]);
  const curShape = useMemo(() => shapeKey(state), [shapeKey, state]);
  const jobFits = useMemo(() => job.value !== undefined && jobState !== undefined && shapeKey(jobState) === curShape,
    [job.value, jobState, shapeKey, curShape]);
  const syncRec = useMemo(() => (jobFits ? null : agent.simulate(state)), [agent, state, jobFits]);
  const simState = jobFits ? jobState! : state;
  const rec = jobFits ? job.value! : syncRec!;
  const recPending = job.pending;
  const channels = useMemo(() => agent.channels(simState), [agent, simState]);
  const circuitView = useMemo(() => agent.circuitView(simState), [agent, simState]);
  const n = rec.t.length;
  const window: [number, number] = [Math.max(0, Math.min(win[0], n - 2)), Math.min(win[1], n - 1)];
  const cur = Math.min(idx, n - 1);

  // Keep phase axes valid when the channels change
  useEffect(() => {
    const keys = new Set(channels.map((c) => c.key));
    if (!keys.has(axes[0]) || !keys.has(axes[1])) setAxes(opts.defaultAxes(state));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channels]);

  const decodeFromRun = useCallback((id: number): { params: P; born: number; perf: number } | null => {
    const a = run?.archive.get(id);
    if (!run || !a) return null;
    return { params: agent.decode(a.genome, run.evoConfig as E), born: a.born, perf: a.perf };
  }, [run, agent]);

  const selectIndividual = useCallback((id: number) => {
    const d = decodeFromRun(id);
    if (!d) return;
    setSelectedId(id);
    setStateRaw(d.params);
    setLoaded({ id, born: d.born, perf: d.perf, modified: false });
  }, [decodeFromRun]);

  const pin = useCallback((id: number) => {
    if (pins.some((p) => p.id === id)) return;
    const d = decodeFromRun(id);
    if (!d) return;
    const added: Pin<P> = { id, label: `#${id} (gen ${d.born})`, params: d.params, rec: agent.simulate(d.params) };
    setPins((ps) => (ps.some((p) => p.id === id) ? ps : [...ps, added].slice(-3)));
  }, [pins, decodeFromRun, agent]);

  const unpin = useCallback((id: number) => setPins((ps) => ps.filter((p) => p.id !== id)), []);

  return {
    state, setState, resetTo, loaded, rec, recState: simState, recPending, channels, circuitView, window, cur,
    idx, setIdx, playing, setPlaying, speed, setSpeed, setWin,
    axes, setAxes, evoConfig, setEvoConfig, selectedId, pins, setPins, selectIndividual, pin, unpin, ctl,
  };
}
