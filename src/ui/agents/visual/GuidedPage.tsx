// Explorer for the visually guided tasks of Izquierdo, Beer & Setzler: object-size discrimination
// and perceiving affordances (passable apertures).

import { useMemo, useState } from 'react';
import {
  CIRCUITSIZE, guidedAgent, guidedColorSlot, guidedNeuronName, meanScore, NUMRAYS, taskInfo, type GuidedState, type GuidedTask, loadedPreset, presetStateFor } from '../../../sim/agents/visual/guided';
import { BodySize } from '../../../sim/agents/visual/body';
import { PhasePortrait, type PhaseOverlay } from '../../components/PhasePortrait';
import { TraceStack, type TraceRow } from '../../components/TraceStack';
import { Transport } from '../../components/Transport';
import { EvolutionPanel } from '../../evolution/EvolutionPanel';
import { fmt } from '../../plot';
import { neuronColor, useTheme } from '../../theme';
import { CompareCard, LoadedBanner } from '../common';
import { useStateWith } from '../stateArgs';
import { AgentDynamicsCard } from '../../components/AgentDynamicsCard';
import { useSimulations, usePinRecordings } from '../useSimulations';
import { useExplorer } from '../useExplorer';
import { useJob } from '../../hooks/useJob';
import { Busy } from '../../components/Busy';
import { GuidedControls, GuidedEvoConfigPanel } from './GuidedControls';
import { GuidedInfoCard } from './GuidedInfo';
import { GuidedArena, GuidedScoreMap, GuidedTrialsOverview } from './GuidedViews';

const agent = guidedAgent;
// The trial grid does not depend on the trial shown
const anyTrial = { trial: agent.defaultParams().trial };

function fromUrl(s: unknown): GuidedState | null {
  if (!s || typeof s !== 'object' || !('circuit' in s) || !('sensorWeights' in s)) return null;
  const d = agent.defaultParams();
  const v = s as GuidedState;
  if (v.circuit.size !== CIRCUITSIZE) return null;
  return { ...d, ...v, trial: { ...d.trial, ...v.trial }, grid: { ...d.grid, ...v.grid } };
}

const defaultAxes = (): [string, string] => ['o8', 'o9'];


export function GuidedPage() {
  const theme = useTheme();
  const ex = useExplorer(agent, { fromUrl, defaultAxes });
  const { state, rec, cur, window } = ex;
  const [showInputs, setShowInputs] = useState(false);
  const [showStates, setShowStates] = useState(false);
  const [compareInPhase, setCompareInPhase] = useState(true);
  // All trials of both tasks run in the background
  const trialsJob = useJob('guided.trials', useStateWith(state, anyTrial));
  const results = useMemo(() => trialsJob.value?.results ?? [], [trialsJob.value]);
  const other = state.task === 'size' ? 'aperture' : 'size';
  const otherFitness = trialsJob.value?.otherFitness ?? NaN;
  const info = taskInfo[state.task];
  const taskFitness = useMemo(() => (results.length ? meanScore(results) : NaN), [results]);
  /** Switching task with the other task's specialist preset loaded swaps in this task's specialist. */
  const switchTask = (t: GuidedTask) => {
    if (t === state.task) return;
    const lp = loadedPreset(state);
    const target = lp && lp.task !== 'both' && lp.task !== t ? presetStateFor(t) : undefined;
    if (target) ex.resetTo({ ...target, trial: state.trial, grid: state.grid, dt: state.dt, maxDistance: state.maxDistance });
    else ex.setState({ ...state, task: t });
    ex.setIdx(0);
  };
  const specialist = presetStateFor(state.task);

  const rows: TraceRow[] = useMemo(() => {
    const out: TraceRow[] = [];
    if (showInputs) for (let i = 1; i <= NUMRAYS; i++) out.push({ key: `in${i}`, label: `R${i}`, color: theme.text2, range: [0, 1] });
    for (let i = 0; i < CIRCUITSIZE; i++) out.push({ key: `o${i + 1}`, label: guidedNeuronName(i), color: neuronColor(theme, guidedColorSlot(i)), range: [0, 1] });
    if (showStates) for (let i = 0; i < CIRCUITSIZE; i++) out.push({ key: `y${i + 1}`, label: `${guidedNeuronName(i)} y`, color: neuronColor(theme, guidedColorSlot(i)) });
    out.push({ key: 'relX', label: 'Δx', color: theme.text });
    return out;
  }, [theme, showInputs, showStates]);

  const pinColors = [theme.series[0], theme.series[1], theme.series[2]];
  const pinRecs = usePinRecordings(agent, ex.pins, { task: state.task, trial: state.trial });
  const pinScoresJob = useJob('guided.pinScores', useMemo(() => (ex.pins.length ? ex.pins.map((p) => ({ ...p.params, grid: state.grid, maxDistance: state.maxDistance })) : null), [ex.pins, state.grid, state.maxDistance]));
  const pinScores = pinScoresJob.pending ? [] : pinScoresJob.value ?? [];
  const overlays: PhaseOverlay[] = ex.pins.flatMap((p, k) => (pinRecs[k] ? [{ rec: pinRecs[k], color: pinColors[k], label: p.label }] : []));
  const select = (pos: number, size: number) => { ex.setState({ ...state, trial: { pos, size } }); ex.setIdx(0); };
  const approach = (state.trial.size < BodySize) === (state.task === 'size');
  // The mirror trial: same position, size reflected about the body width, so it needs the opposite response
  const mirrorSize = 2 * BodySize - state.trial.size;
  const mirrorRec = useSimulations(agent, useMemo(() => [{ ...state, trial: { ...state.trial, size: mirrorSize } }], [state, mirrorSize])).recs![0];
  const [sideBySide, setSideBySide] = useState(true);
  const verb = (size: number) => ((size < BodySize) === (state.task === 'size') ? (state.task === 'size' ? 'catch' : 'pass through') : 'avoid');
  const pairItems = [
    { size: state.trial.size, r: rec, active: true },
    { size: mirrorSize, r: mirrorRec, active: false },
  ].sort((p, q) => (verb(p.size) === 'avoid' ? 1 : 0) - (verb(q.size) === 'avoid' ? 1 : 0));

  return (
    <div className="page">
      <aside className="card sidebar">
        <div className="card-head"><h2>Parameters</h2><div className="spacer" />
          <button className="btn small" onClick={() => ex.resetTo(agent.defaultParams())}>Reset</button>
        </div>
        <GuidedControls state={state} onChange={ex.setState} onPreset={ex.resetTo} onTask={switchTask} />
      </aside>

      <div className="main-col">
        <div className="card">
          <div className="card-head">
            <h2>{info.name}</h2>
            <div className="spacer" />
            <div className="inline">
              {(['size', 'aperture'] as const).map((t) => (
                <button key={t} className="tab" aria-current={state.task === t ? 'page' : undefined}
                  onClick={() => switchTask(t)}>{taskInfo[t].name}</button>
              ))}
            </div>
          </div>
          <p className="small muted" style={{ marginTop: 0 }}>
            Tasks, agent and fitness from Eduardo Izquierdo&apos;s <a href="https://github.com/edizquierdo/VisuallyGuidedAgent" target="_blank" rel="noreferrer">VisuallyGuidedAgent</a>,
            made with Randall Beer and Matthew Setzler: 15 rays feed 7 interneurons that drive two motor neurons, with a
            left-right symmetric genome. {state.task === 'size'
              ? 'A circle 20–40 wide falls; the agent (30 wide) must catch circles smaller than itself and avoid larger ones.'
              : 'Two line segments fall together, leaving a gap 20–40 wide; the agent must pass through gaps wider than itself and avoid narrower ones.'}
          </p>
          <LoadedBanner loaded={ex.loaded} onPin={ex.pin} onRevert={ex.selectIndividual} />
          {/* Shown for any result of this task, also while a newer one is pending: hiding it then made the page jump at every edit */}
          {(trialsJob.args as GuidedState | undefined)?.task === state.task && taskFitness < 0.75 && (
            <div className="note inline" style={{ marginBottom: 8 }}>
              <span>
                <b>⚠ This circuit scores only {fmt(taskFitness, 2)} on {info.name.toLowerCase()}</b> ({taskInfo[other].name.toLowerCase()}: {fmt(otherFitness, 2)}).
                It wasn&apos;t evolved for this task, so what it does here doesn&apos;t follow the task&apos;s rule.
              </span>
              <div style={{ flex: 1 }} />
              {specialist && <button className="btn small" onClick={() => { ex.resetTo({ ...specialist, trial: state.trial, grid: state.grid, dt: state.dt, maxDistance: state.maxDistance }); ex.setIdx(0); }}>Load the {info.name.toLowerCase()} preset</button>}
            </div>
          )}
          <div className="stats" style={{ marginBottom: 8 }}>
            <div className="stat"><span className="v num">{fmt(rec.summary.finalDistance, 1)}</span><span className="l">final distance this trial</span></div>
            <div className="stat"><span className="v num">{fmt(rec.summary.score, 3)}</span><span className="l">trial score ({approach ? (state.task === 'size' ? 'catch' : 'pass through') : 'avoid'})</span></div>
            <div className="stat"><span className="v num">{fmt(otherFitness, 3)}</span><span className="l">{taskInfo[other].name.toLowerCase()} fitness</span></div>
          </div>
          <div className="inline small" style={{ marginBottom: 8 }}>
            <span className="muted">object at x = {fmt(state.trial.pos, 1)}</span>
            <div style={{ flex: 1 }} />
            <label className="chip"><input type="checkbox" checked={sideBySide} onChange={(e) => setSideBySide(e.target.checked)} />show the mirror trial ({state.task === 'size' ? 'circle' : 'gap'} {fmt(mirrorSize, 0)}) side by side</label>
          </div>
          {sideBySide && mirrorSize !== state.trial.size ? (
            <div className="split-2">
              {pairItems.map(({ size, r, active }) => (
                <div key={size} role="button" tabIndex={active ? -1 : 0} aria-pressed={active} onClick={() => !active && select(state.trial.pos, size)}
                  onKeyDown={(e) => { if (!active && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(state.trial.pos, size); } }}
                  style={{ cursor: active ? 'default' : 'pointer', outline: active ? `2px solid ${theme.text}` : 'none', outlineOffset: 2, borderRadius: 6 }}>
                  <div className="inline small" style={{ marginBottom: 4 }}>
                    <span className="swatch" style={{ background: verb(size) === 'avoid' ? theme.series[1] : theme.series[0] }} />
                    <b>{state.task === 'size' ? 'Circle' : 'Gap'} {fmt(size, 0)}: should {verb(size)}</b>
                    <span className="num secondary">final distance {fmt(r.summary.finalDistance, 1)} · score {fmt(r.summary.score, 3)}</span>
                    <span className="muted">{active ? '(traces below)' : '(click to trace)'}</span>
                  </div>
                  <GuidedArena rec={r} idx={Math.min(cur, r.t.length - 1)} task={state.task} pos={state.trial.pos} size={size} />
                </div>
              ))}
            </div>
          ) : (
            <GuidedArena rec={rec} idx={cur} task={state.task} pos={state.trial.pos} size={state.trial.size} />
          )}
          <div style={{ marginTop: 8 }}>
            <Transport t={rec.t} idx={cur} onSeek={ex.setIdx} playing={ex.playing} onPlaying={ex.setPlaying}
              speed={ex.speed} onSpeed={ex.setSpeed} window={window} onWindow={ex.setWin} />
          </div>
        </div>

        <div className="row-2">
          <div className="card">
            <div className="card-head">
              <h2>Neural traces</h2>
              <div className="spacer" />
              <label className="chip"><input type="checkbox" checked={showInputs} onChange={(e) => setShowInputs(e.target.checked)} />ray inputs</label>
              <label className="chip"><input type="checkbox" checked={showStates} onChange={(e) => setShowStates(e.target.checked)} />states</label>
            </div>
            <TraceStack rec={rec} rows={rows} idx={cur} onSeek={ex.setIdx} window={window} rowHeight={showInputs ? 22 : 30} />
          </div>
          <div className="card">
            <div className="card-head">
              <h2>Phase portrait</h2>
              <div className="spacer" />
              {ex.pins.length > 0 && <label className="chip"><input type="checkbox" checked={compareInPhase} onChange={(e) => setCompareInPhase(e.target.checked)} />show pinned</label>}
            </div>
            <PhasePortrait rec={rec} channels={ex.channels} circuitView={ex.circuitView} idx={cur} window={window}
              xKey={ex.axes[0]} yKey={ex.axes[1]} onAxes={(x, y) => ex.setAxes([x, y])} overlays={compareInPhase ? overlays : []} />
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h2>All trials</h2><span className="muted small">{results.length} distinct trials (each counted {state.grid.reps}× in the fitness, as in main.cpp)</span><div className="spacer" /><Busy pending={trialsJob.pending} ms={trialsJob.ms} /></div>
          <div className="row-2" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', opacity: trialsJob.pending ? 0.55 : 1, transition: 'opacity 0.2s' }}>
            <GuidedTrialsOverview results={results} task={state.task} selected={state.trial} maxDistance={state.maxDistance} onSelect={select} />
            <GuidedScoreMap results={results} task={state.task} selected={state.trial} onSelect={select} />
          </div>
        </div>

        <GuidedInfoCard state={state} time={rec.t[cur]} onSeekTime={(t) => ex.setIdx(Math.max(0, Math.round(t / state.dt)))} />

        {ex.circuitView && <AgentDynamicsCard view={ex.circuitView} rec={rec} idx={cur} onCircuit={(circuit) => ex.setState({ ...state, circuit })} />}

        <CompareCard agent={agent} ctl={ex.ctl} pins={ex.pins} colors={pinColors} onSelect={ex.selectIndividual}
          onUnpin={ex.unpin} onClear={() => ex.setPins([])}
          columns={[
            { label: 'size task', value: (p) => fmt(pinScores[ex.pins.indexOf(p)]?.size ?? NaN, 3) },
            { label: 'affordance task', value: (p) => fmt(pinScores[ex.pins.indexOf(p)]?.aperture ?? NaN, 3) },
            { label: 'final distance (this trial)', value: (p) => fmt(pinRecs[ex.pins.indexOf(p)]?.summary.finalDistance ?? NaN, 1) },
          ]} />

        <EvolutionPanel agent={agent} evoConfig={ex.evoConfig} selectedId={ex.selectedId} onSelect={ex.selectIndividual} onPin={ex.pin}
          agentConfig={<GuidedEvoConfigPanel config={ex.evoConfig} onChange={ex.setEvoConfig} />} />
      </div>
    </div>
  );
}
