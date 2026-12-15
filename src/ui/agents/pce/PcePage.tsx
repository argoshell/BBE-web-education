// Lab page for the perceptual crossing experiment (Auvray, Lenay & Stewart 2009), on the port of Sangati &
// Fukushima's PCE Simulation Toolkit.

import { useMemo, useState } from 'react';
import { pceAgent, type PceState } from '../../../sim/agents/pce';
import type { PceAgentParams } from '../../../sim/agents/pce/body';
import { AgentDynamicsCard } from '../../components/AgentDynamicsCard';
import { Busy } from '../../components/Busy';
import { CheckField, NumberField, SelectField } from '../../components/controls';
import { PhasePortrait, type PhaseOverlay } from '../../components/PhasePortrait';
import { TraceStack, type TraceRow } from '../../components/TraceStack';
import { Transport } from '../../components/Transport';
import { WeightMatrix } from '../../components/WeightMatrix';
import { EvolutionPanel } from '../../evolution/EvolutionPanel';
import { useJob } from '../../hooks/useJob';
import { fmt } from '../../plot';
import { neuronColor, useTheme } from '../../theme';
import { CompareCard, LoadedBanner } from '../common';
import { EMPTY, useStateWith } from '../stateArgs';
import { usePinRecordings } from '../useSimulations';
import { useExplorer } from '../useExplorer';
import { PceRing, PceStrip, PceTrialBars } from './PceViews';

const agent = pceAgent;
// The scores of all trial setups do not depend on which one is shown
const anyTrial = { trial: 0 };

function fromUrl(s: unknown): PceState | null {
  if (!s || typeof s !== 'object' || !('agents' in s)) return null;
  return { ...agent.defaultParams(), ...(s as PceState) };
}
const defaultAxes = (s: PceState): [string, string] => (s.agents[0].n >= 2 ? ['a1o1', 'a1o2'] : ['x1', 'a1o1']);

export function PcePage() {
  const theme = useTheme();
  const ex = useExplorer(agent, { fromUrl, defaultAxes });
  const { state, rec, cur, window } = ex;
  const [edit, setEdit] = useState<0 | 1>(0);
  const [showStates, setShowStates] = useState(false);
  const trialsJob = useJob('pce.trials', useStateWith(state, anyTrial));
  const scores = trialsJob.value ?? EMPTY;
  const p = state.agents[edit], n = p.n, clones = state.mode === 'clones';

  const setAgent = (patch: Partial<PceAgentParams>) => {
    const next = { ...state.agents[edit], ...patch };
    // Clones share one genotype: editing one edits both
    const agents: [PceAgentParams, PceAgentParams] = clones ? [next, next] : edit === 0 ? [next, state.agents[1]] : [state.agents[0], next];
    ex.setState({ ...state, agents });
  };
  const num = (label: string, key: 'sensorGain' | 'sensorBias' | 'tau' | 'bias' | 'motorGain' | 'motorBias', min: number, max: number) => (
    <NumberField label={label} value={p[key]} min={min} max={max} step={0.01} onChange={(v) => setAgent({ [key]: v } as Partial<PceAgentParams>)} />
  );
  const vec = (label: string, key: 'sensorWeights' | 'motorWeights', i: number) => (
    <NumberField key={`${key}${i}`} label={label} value={p[key][i]} min={-8} max={8} step={0.01} onChange={(v) => { const a = p[key].slice(); a[i] = v; setAgent({ [key]: a } as Partial<PceAgentParams>); }} />
  );

  const rows: TraceRow[] = useMemo(() => {
    const out: TraceRow[] = [
      { key: 'dist', label: 'distance', color: theme.text, range: [0, 150] },
      { key: 'sig1', label: 'touch 1', color: neuronColor(theme, 1), range: [0, 1] },
      { key: 'sig2', label: 'touch 2', color: neuronColor(theme, 2), range: [0, 1] },
    ];
    for (let a = 1; a <= 2; a++) for (let i = 1; i <= state.agents[a - 1].n; i++) {
      out.push({ key: `a${a}o${i}`, label: `A${a} n${i}`, color: neuronColor(theme, i + 2), range: [0, 1] });
      if (showStates) out.push({ key: `a${a}y${i}`, label: `A${a} y${i}`, color: neuronColor(theme, i + 2) });
    }
    out.push({ key: 'v1', label: 'velocity 1', color: neuronColor(theme, 1) }, { key: 'v2', label: 'velocity 2', color: neuronColor(theme, 2) });
    return out;
  }, [theme, state.agents, showStates]);

  const pinColors = [theme.series[0], theme.series[1], theme.series[2]];
  const pinRecs = usePinRecordings(agent, ex.pins, { trial: state.trial, noShadow: state.noShadow });
  const overlays: PhaseOverlay[] = ex.pins.flatMap((pp, k) => (pinRecs[k] ? [{ rec: pinRecs[k], color: pinColors[k], label: pp.label }] : []));
  const mean = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : NaN, worst = scores.length ? Math.min(...scores) : NaN;

  return (
    <div className="page">
      <aside className="card sidebar">
        <div className="card-head"><h2>Parameters</h2><div className="spacer" />
          <button className="btn small" onClick={() => ex.resetTo(agent.defaultParams())}>Reset</button>
        </div>
        <details className="section" open>
          <summary>Trial</summary>
          <div className="section-body">
            <SelectField label="preset" value="" onChange={(v) => { const pr = agent.presets[Number(v)]; if (pr) ex.resetTo(pr.params()); }}
              options={[{ value: '', label: 'Load a preset…' }, ...agent.presets.map((pr, i) => ({ value: String(i), label: pr.name }))]} />
            <NumberField label="trial setup (1–30)" value={state.trial + 1} min={1} max={30} step={1} onChange={(v) => { ex.setState({ ...state, trial: Math.max(0, Math.min(29, Math.round(v) - 1)) }); ex.setIdx(0); }} />
            <CheckField label="remove the shadows" value={state.noShadow} onChange={(v) => ex.setState({ ...state, noShadow: v })} />
            <p className="note">{clones ? 'Clones: both agents have the same parameters.' : 'Two different agents, evolved in separate populations.'} Agent 1 faces out of the ring, agent 2 in.</p>
          </div>
        </details>
        <details className="section" open>
          <summary>Agent {clones ? '(both)' : edit + 1}</summary>
          <div className="section-body">
            {!clones && <div className="xp-controls" style={{ margin: 0 }}>{([0, 1] as const).map((k) => <button key={k} className="btn small" aria-pressed={edit === k} onClick={() => setEdit(k)}>agent {k + 1}</button>)}</div>}
            {num('sensor gain', 'sensorGain', 1, 10)}
            {num('sensor bias', 'sensorBias', -3, 3)}
            {Array.from({ length: n }, (_, i) => vec(`sensor → n${i + 1}`, 'sensorWeights', i))}
            {num('τ (all neurons)', 'tau', 1, 2)}
            {num('θ (all neurons)', 'bias', -3, 3)}
            {num('motor gain', 'motorGain', 1, 10)}
            {num('motor bias', 'motorBias', -3, 3)}
            {Array.from({ length: n }, (_, i) => [vec(`n${i + 1} → left motor`, 'motorWeights', i * 2), vec(`n${i + 1} → right motor`, 'motorWeights', i * 2 + 1)])}
          </div>
        </details>
        <details className="section">
          <summary>Neural weights</summary>
          <div className="section-body">
            <WeightMatrix size={n} weights={p.weights} range={8} onChange={(weights) => setAgent({ weights })} />
            <p className="small muted">Rows: from n1.. ; the toolkit's ranges are ±8.</p>
          </div>
        </details>
      </aside>

      <div className="main-col">
        <div className="card">
          <div className="card-head"><h2>Perceptual crossing</h2><span className="muted small">{agent.citation}</span></div>
          <p className="small secondary" style={{ marginBottom: 8 }}>
            Two agents on a ring of length 300, each with one binary touch sensor that responds to the other agent, the other agent&apos;s shadow
            (75 units behind it) and the fixed object facing it. Scored on staying close: 1 − mean distance / 150 (0.5 is about what random
            positions give). Ported from the <a href="https://github.com/oist/ecsu-cnru-pce-simulation" target="_blank" rel="noreferrer">PCE Simulation Toolkit</a> and checked against it.
            The <a href="#/explore/pce">Perceptual crossing</a> explorable walks through the experiment.
          </p>
          <LoadedBanner loaded={ex.loaded} onPin={ex.pin} onRevert={ex.selectIndividual} />
          <div className="stats" style={{ marginBottom: 8 }}>
            <div className="stat"><span className="v num">{fmt(rec.summary.score, 3)}</span><span className="l">score, trial {state.trial + 1}</span></div>
            <div className="stat"><span className="v num">{fmt(mean, 3)}</span><span className="l">mean over 30 trials</span></div>
            <div className="stat"><span className="v num">{fmt(worst, 3)}</span><span className="l">worst trial (fitness)</span></div>
          </div>
          <div className="row-2">
            <PceRing rec={rec} idx={cur} />
            <div><h3 style={{ marginBottom: 4 }}>The whole trial</h3><PceStrip rec={rec} idx={cur} onSeek={ex.setIdx} height={280} /></div>
          </div>
          <div style={{ marginTop: 8 }}>
            <Transport t={rec.t} idx={cur} onSeek={ex.setIdx} playing={ex.playing} onPlaying={ex.setPlaying}
              speed={ex.speed} onSpeed={ex.setSpeed} window={window} onWindow={ex.setWin} />
          </div>
        </div>

        <div className="row-2">
          <div className="card">
            <div className="card-head"><h2>Traces</h2><div className="spacer" /><CheckField label="neuron states" value={showStates} onChange={setShowStates} /></div>
            <TraceStack rec={rec} rows={rows} idx={cur} onSeek={ex.setIdx} window={window} rowHeight={28} />
          </div>
          <div className="card">
            <div className="card-head"><h2>Phase portrait</h2><span className="muted small">agent 1&apos;s circuit</span></div>
            <PhasePortrait rec={rec} channels={ex.channels} circuitView={ex.circuitView} idx={cur} window={window}
              xKey={ex.axes[0]} yKey={ex.axes[1]} onAxes={(x, y) => ex.setAxes([x, y])} overlays={overlays} />
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h2>All trials</h2><span className="muted small">the toolkit&apos;s 30 trial setups (random starts for agents and objects); click one to run it</span><div className="spacer" /><Busy pending={trialsJob.pending} ms={trialsJob.ms} /></div>
          <PceTrialBars scores={scores} selected={state.trial} onSelect={(t) => { ex.setState({ ...state, trial: t }); ex.setIdx(0); }} />
        </div>

        {ex.circuitView && <AgentDynamicsCard view={ex.circuitView} rec={rec} idx={cur}
          note="Agent 1's circuit, with its sensory input frozen at its value at the current time. All its neurons share one time constant and one bias." />}

        <CompareCard agent={agent} ctl={ex.ctl} pins={ex.pins} colors={pinColors} onSelect={ex.selectIndividual}
          onUnpin={ex.unpin} onClear={() => ex.setPins([])}
          columns={[{ label: 'score (this trial)', value: (pp) => fmt(pinRecs[ex.pins.indexOf(pp)]?.summary.score ?? NaN, 3) }]} />

        <EvolutionPanel agent={agent} evoConfig={ex.evoConfig} selectedId={ex.selectedId} onSelect={ex.selectIndividual} onPin={ex.pin}
          agentConfig={<>
            <SelectField label="pairing" value={ex.evoConfig.mode} onChange={(v) => ex.setEvoConfig({ ...ex.evoConfig, mode: v as PceState['mode'] })}
              options={[{ value: 'clones', label: 'clones (one genotype for both)' }, { value: 'pair', label: 'two different agents (one genome holds both)' }]} />
            <NumberField label="neurons" value={ex.evoConfig.neurons} min={1} max={6} step={1} onChange={(v) => ex.setEvoConfig({ ...ex.evoConfig, neurons: Math.max(1, Math.min(6, Math.round(v))) })} />
            <SelectField label="combine trials by" value={ex.evoConfig.aggregate} onChange={(v) => ex.setEvoConfig({ ...ex.evoConfig, aggregate: v as 'min' | 'mean' })}
              options={[{ value: 'min', label: 'worst trial (as in the toolkit)' }, { value: 'mean', label: 'mean' }]} />
            <NumberField label="trial setups" value={ex.evoConfig.trials} min={1} max={30} step={1} onChange={(v) => ex.setEvoConfig({ ...ex.evoConfig, trials: Math.max(1, Math.min(30, Math.round(v))) })} />
            <CheckField label="no shadows" value={ex.evoConfig.noShadow} onChange={(v) => ex.setEvoConfig({ ...ex.evoConfig, noShadow: v })} />
            <p className="small muted">The toolkit evolved two populations of 48 for 2,000 generations; a pair from two populations is evolved here as one genome holding both agents. One evaluation runs each trial for 2,000 steps (30 trials ≈ 20 ms).</p>
          </>} />
      </div>
    </div>
  );
}
