// The walker explorer: body, neural traces, phase portrait, parameter editing,
// evolution and lineage, and comparison of pinned individuals.

import { useMemo, useState } from 'react';
import { leggedAgent, type WalkerState } from '../../../sim/agents/legged';
import { defaultBody } from '../../../sim/agents/legged/body';
import type { Recording } from '../../../sim/core/recording';
import { EquilibriumSweep } from '../../components/EquilibriumSweep';
import { DynamicsCard, type FamilyOption } from '../../components/DynamicsPanel';
import { rangeAround } from '../../../sim/core/circuitParams';
import { getParam, paramKeys, paramLabel, setParam } from '../../../sim/core/circuitParams';
import type { PhaseOverlay } from '../../components/PhasePortrait';
import { PhasePortraits } from '../../components/PhasePortraits';
import { ModulesCard } from '../../components/ModulesCard';
import { TraceStack, type TraceRow } from '../../components/TraceStack';
import { Transport } from '../../components/Transport';
import { EvolutionPanel } from '../../evolution/EvolutionPanel';
import { LaggedInfoCard } from '../../info/LaggedInfoPanel';
import { fmt } from '../../plot';
import { neuronColor, useTheme } from '../../theme';
import { CompareCard, LoadedBanner } from '../common';
import { useExplorer } from '../useExplorer';
import { useSimulations } from '../useSimulations';
import { GaitRaster, WalkerBody } from './WalkerBody';
import { WalkerControls, WalkerEvoConfigPanel } from './WalkerControls';
import { WalkerExercise } from './WalkerExercise';

const agent = leggedAgent;

function fromUrl(s: unknown): WalkerState | null {
  if (!s || typeof s !== 'object' || !('circuit' in s)) return null;
  const w = s as WalkerState;
  return { ...agent.defaultParams(), ...w, body: { ...defaultBody, ...w.body } };
}

function defaultAxes(s: WalkerState): [string, string] {
  if (s.controller === 'perfect' || s.circuit.size < 2) return ['angle', s.circuit.size >= 1 && s.controller !== 'perfect' ? 'o1' : 'omega'];
  return ['o1', 'o2'];
}

/** The lab page; `initial` + `embedded` put it inside another page (the walking explorable) without touching the URL. */
export function WalkerPage({ initial, embedded = false }: { initial?: WalkerState; embedded?: boolean } = {}) {
  const theme = useTheme();
  const ex = useExplorer(agent, { fromUrl, defaultAxes, initial, syncUrl: !embedded });
  const { state, rec, cur, window, setState } = ex;
  const [showStates, setShowStates] = useState(false);
  const [showInputs, setShowInputs] = useState<boolean | null>(null);
  // What counts as a transition (percent of an output's fastest change): shared by the modules card and the portraits' coloring
  const [percent, setPercent] = useState(20);
  const [compareInPhase, setCompareInPhase] = useState(true);
  const inputsOn = showInputs ?? (state.controller === 'sensor' || state.controller === 'one');

  const rows: TraceRow[] = useMemo(() => {
    const out: TraceRow[] = [];
    const neurons = state.controller === 'perfect' ? 0 : state.circuit.size;
    for (let i = 1; i <= neurons; i++) out.push({ key: `o${i}`, label: `o${i}`, color: neuronColor(theme, i), range: [0, 1] });
    if (showStates) for (let i = 1; i <= neurons; i++) out.push({ key: `y${i}`, label: `y${i}`, color: neuronColor(theme, i) });
    if (inputsOn) for (let i = 1; i <= neurons; i++) out.push({ key: `I${i}`, label: `I${i}`, color: neuronColor(theme, i) });
    out.push({ key: 'angle', label: 'angle', color: theme.text2, range: [state.body.backwardAngleLimit * 1.15, state.body.forwardAngleLimit * 1.15] });
    out.push({ key: 'vx', label: 'velocity', color: theme.text2 });
    return out;
  }, [state, theme, showStates, inputsOn]);

  const pinColors = [theme.series[0], theme.series[1], theme.series[2]];
  const overlays: PhaseOverlay[] = ex.pins.map((p, k) => ({ rec: p.rec, color: pinColors[k], label: p.label }));

  const sweep = useMemo(() => agent.inputSweep?.(state) ?? null, [state]);
  const fitness = rec.summary.avgVelocity;
  const nn = state.controller === 'perfect' ? 0 : state.circuit.size;
  // Keep the same array while the values are the same (no sensor: all zeros), so analyses that
  // only depend on the inputs are not requested again at every time step
  const inputsRaw = Array.from({ length: nn }, (_, i) => rec.channels[`I${i + 1}`][cur]);
  const inputsKey = inputsRaw.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const inputsNow = useMemo(() => inputsRaw, [inputsKey]);
  // The leg-angle family as plain data (the sensor input is proportional to the angle), so it is analyzed in a worker
  const angleSpec = useMemo(() => (sweep && nn > 0 ? { circuit: state.circuit, inputsPer: sweep.inputs(1) } : null), [sweep, nn, state.circuit]);
  const angleNow = rec.channels.angle[cur];
  const yNow = useMemo(() => Array.from({ length: nn }, (_, i) => rec.channels[`y${i + 1}`][cur]), [rec, nn, cur]);
  const families: FamilyOption[] = useMemo(() => {
    if (nn === 0) return [];
    const c = state.circuit;
    const out: FamilyOption[] = [];
    if (sweep && angleSpec) out.push({ key: 'angle', label: 'leg angle (via the angle sensor)', value: angleNow, range: sweep.range, family: { circuit: () => c, inputs: sweep.inputs }, spec: angleSpec });
    for (const key of paramKeys(nn)) out.push({
      key, label: paramLabel(key), value: getParam(c, key), range: rangeAround(key, getParam(c, key)),
      family: { circuit: (l: number) => setParam(c, key, l), inputs: () => inputsNow },
      spec: { circuit: c, key, inputs: inputsNow },
      apply: (v: number) => setState({ ...state, circuit: setParam(c, key, v) }),
    });
    return out;
  }, [state, nn, sweep, angleSpec, angleNow, inputsNow, setState]);
  // PerfectStep on the same body and run, simulated in the background
  const perfectStates = useMemo(() => [{ ...agent.presets[1].params(), body: state.body, run: state.run }], [state.body, state.run]);
  const perfectVel = useSimulations(agent, perfectStates).recs?.[0].summary.avgVelocity ?? NaN;
  const lagChannels = useMemo(() => Array.from({ length: state.circuit.size }, (_, i) => ({ key: `o${i + 1}`, label: `o${i + 1}`, color: neuronColor(theme, i + 1) })), [state.circuit.size, theme]);
  const lagTargets = useMemo(() => [
    { key: 'angle', label: 'leg angle' }, { key: 'footState', label: 'foot state (stance / swing)' }, { key: 'vx', label: 'body velocity' },
    ...Array.from({ length: state.circuit.size }, (_, i) => ({ key: `o${i + 1}`, label: `neuron o${i + 1}` })),
  ], [state.circuit.size]);

  return (
    <div className={embedded ? 'page embedded' : 'page'}>
      <aside className="card sidebar">
        <div className="card-head"><h2>Parameters</h2><div className="spacer" />
          <button className="btn small" onClick={() => ex.resetTo(agent.defaultParams())}>Reset</button>
        </div>
        <WalkerControls state={state} onChange={ex.setState} onPreset={ex.resetTo} />
      </aside>

      <div className="main-col">
        <WalkerExercise state={state} onState={ex.setState} onPreset={ex.resetTo}
          onEvolveThree={() => ex.setEvoConfig({ ...ex.evoConfig, spec: { ...ex.evoConfig.spec, controller: 'cpg', size: 3 } })} />
        <div className="card">
          <div className="card-head">
            <h2>One-legged walker</h2>
          </div>
          <LoadedBanner loaded={ex.loaded} onPin={ex.pin} onRevert={ex.selectIndividual} />
          <div className="stats" style={{ marginBottom: 8 }}>
            <div className="stat"><span className="v num">{fmt(fitness, 4)}</span><span className="l">average velocity (fitness)</span></div>
            <div className="stat"><span className="v num">{fmt(rec.summary.distance, 1)}</span><span className="l">distance in {fmt(state.run.duration, 0)} time units</span></div>
            <div className="stat"><span className="v num">{fmt((100 * fitness) / perfectVel, 1)}%</span><span className="l">of PerfectStep ({fmt(perfectVel, 4)})</span></div>
          </div>
          <WalkerBody rec={rec} idx={cur} body={state.body} />
          <div style={{ marginTop: 8 }}>
            <Transport t={rec.t} idx={cur} onSeek={ex.setIdx} playing={ex.playing} onPlaying={ex.setPlaying}
              speed={ex.speed} onSpeed={ex.setSpeed} window={window} onWindow={ex.setWin} />
          </div>
        </div>

        <div className="row-2">
          <div className="card">
            <div className="card-head">
              <h2>Neural &amp; body traces</h2>
              <div className="spacer" />
              <label className="chip"><input type="checkbox" checked={showStates} onChange={(e) => setShowStates(e.target.checked)} />neuron states</label>
              <label className="chip"><input type="checkbox" checked={inputsOn} onChange={(e) => setShowInputs(e.target.checked)} />inputs</label>
              <span className="chip"><span className="swatch" style={{ background: theme.stance, border: `1px solid ${theme.axis}` }} />stance</span>
            </div>
            <TraceStack rec={rec} rows={rows} idx={cur} onSeek={ex.setIdx} window={window} stanceKey="footState" />
          </div>
          <PhasePortraits rec={rec} channels={ex.channels} circuitView={ex.circuitView} idx={cur} window={window}
            xKey={ex.axes[0]} yKey={ex.axes[1]} onAxes={(x, y) => ex.setAxes([x, y])} stanceKey="footState" percent={percent}
            overlays={compareInPhase ? overlays : undefined}
            head={ex.pins.length > 0 && <label className="chip"><input type="checkbox" checked={compareInPhase} onChange={(e) => setCompareInPhase(e.target.checked)} />show pinned</label>} />
        </div>

        {ex.circuitView && <ModulesCard rec={rec} circuitView={ex.circuitView} idx={cur} window={window} onSeek={ex.setIdx} percent={percent} onPercent={setPercent} />}

        {sweep && ex.circuitView && (
          <div className="card">
            <div className="card-head"><h2>Equilibria vs. leg angle</h2><span className="muted small">how sensory feedback reshapes the circuit's dynamics</span></div>
            <EquilibriumSweep rec={rec} circuitView={ex.circuitView} sweep={sweep} idx={cur} window={window} />
          </div>
        )}

        {state.controller !== 'perfect' && (
          <LaggedInfoCard rec={rec} fromTime={Math.min(20, state.run.duration / 4)}
            description="Lagged mutual information between each neuron and the leg (angle, foot state, velocity) or another neuron, pooled over the run. Shows which neurons encode the leg's state and which anticipate it."
            channels={lagChannels} targets={lagTargets} />
        )}

        {nn > 0 && (
          <DynamicsCard circuit={state.circuit} inputs={inputsNow} state={yNow} families={families}
            neuronName={(i) => `o${i + 1}`} neuronColor={(i) => neuronColor(theme, i + 1)}
            note={state.controller === 'sensor' || state.controller === 'one' ? 'Sensory inputs are frozen at their values at the current time; choose "leg angle" to see how the equilibria change as the leg moves.' : 'This controller gets no sensory input, so the circuit is an autonomous system: its limit cycle is the walking rhythm.'} />
        )}

        <CompareCard agent={agent} ctl={ex.ctl} pins={ex.pins} colors={pinColors} onSelect={ex.selectIndividual}
          onUnpin={ex.unpin} onClear={() => ex.setPins([])}
          columns={[
            { label: 'avg velocity', value: (p) => fmt(p.rec.summary.avgVelocity, 4) },
            { label: 'steps', value: (p) => String(countSteps(p.rec)) },
          ]}>
          <h3 style={{ marginBottom: 4 }}>Gait (foot down)</h3>
          <GaitRaster items={ex.pins.map((p, k) => ({ rec: p.rec, color: pinColors[k], label: p.label }))} window={window} />
        </CompareCard>

        <div id="evolution-card">
          <EvolutionPanel agent={agent} evoConfig={ex.evoConfig} selectedId={ex.selectedId} onSelect={ex.selectIndividual} onPin={ex.pin}
            agentConfig={<WalkerEvoConfigPanel config={ex.evoConfig} onChange={ex.setEvoConfig} current={state} />} />
        </div>
      </div>
    </div>
  );
}

function countSteps(rec: Recording): number {
  const fs = rec.channels.footState;
  let c = 0;
  for (let k = 1; k < fs.length; k++) if (fs[k] === 1 && fs[k - 1] !== 1) c++;
  return c;
}
