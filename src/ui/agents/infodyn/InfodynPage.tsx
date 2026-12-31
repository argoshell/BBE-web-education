// Lab: Beer & Williams (2015), information processing and dynamics in a relational categorization agent. The agent
// and task follow the paper; every analysis runs over the current network in the analysis worker.

import { useCallback, useMemo, useState } from 'react';
import { infodynAgent, infoPresets, NEURON_NAMES, type InfoDynState } from '../../../sim/agents/infodyn';
import { sizesBetween } from '../../../sim/agents/infodyn/ensemble';
import { STAGE_TIME } from '../../../sim/agents/infodyn/model';
import { AgentDynamicsCard } from '../../components/AgentDynamicsCard';
import { Busy, Stale } from '../../components/Busy';
import { CheckField, NumberField, SelectField } from '../../components/controls';
import { PhasePortrait, type PhaseOverlay } from '../../components/PhasePortrait';
import { TraceStack, type TraceRow } from '../../components/TraceStack';
import { Transport } from '../../components/Transport';
import { EvolutionPanel } from '../../evolution/EvolutionPanel';
import { useJob } from '../../hooks/useJob';
import { fmt, fmtPct } from '../../plot';
import { neuronColor, useTheme } from '../../theme';
import { CompareCard, LoadedBanner } from '../common';
import { usePinRecordings } from '../useSimulations';
import { useExplorer } from '../useExplorer';
import { InfoArena, TimeSizeMap } from './InfodynViews';
import {
  CueInfoFigure, CueSourcesFigure, CueSpaceFigure, EntropyFigure, JointFigure, OutputTracesFigure, PositionFigure, ProbeInfoFigure, ProbeRaceFigure,
  ProbeTracesFigure, RayInfoFigure,
} from './InfodynFigures';
import { crossingCurves, decidingNeuron, INTER_NAMES, sizeColor, storingNeuron } from './figureUtils';
import './infodyn.css';

const agent = infodynAgent;
const RACE_SIZES = sizesBetween(31);

function fromUrl(s: unknown): InfoDynState | null {
  if (!s || typeof s !== 'object' || !('net' in s)) return null;
  const d = agent.defaultParams(), v = s as InfoDynState;
  return { ...d, ...v, trial: { ...d.trial, ...v.trial } };
}

const defaultAxes = (): [string, string] => ['y1', 'y3'];

export function InfodynPage() {
  const theme = useTheme();
  const ex = useExplorer(agent, { fromUrl, defaultAxes });
  const { state, rec, cur, window } = ex;
  const [showRays, setShowRays] = useState(false);

  const net = state.net;
  const cueJob = useJob('infodyn.cue', net);
  const probeJob = useJob('infodyn.probe', net);
  const cueA = cueJob.value, probeA = probeJob.value;
  const [raceCue, setRaceCue] = useState(35);
  const [focus, setFocus] = useState(30);
  const raceArgs = useMemo(() => ({ net, cue: raceCue, probes: RACE_SIZES.filter((z) => Math.abs(z - raceCue) >= 5), focus }), [net, raceCue, focus]);
  const raceJob = useJob('infodyn.race', raceArgs);
  const [raceSample, setRaceSample] = useState(60);
  const [infoNeuron, setInfoNeuron] = useState<number | null>(null);
  const store = cueA ? storingNeuron(cueA) : 2;
  const shownNeuron = infoNeuron ?? store;
  // the ensemble at one moment starts where the shown interneuron carries the most information (paper Figure 8)
  const [jointPick, setJointK] = useState<number | null>(null);
  const jointK = jointPick ?? (cueA ? cueA.inter[shownNeuron].indexOf(Math.max(...cueA.inter[shownNeuron])) : 0);
  const [bins, setBins] = useState(50);
  const [decisionNeuron, setDecisionNeuron] = useState<number | null>(null);
  const [ray, setRay] = useState(0);
  const sizeColorOf = useCallback((z: number) => sizeColor(theme, z, 20, 50), [theme]);
  const catchColorOf = useCallback((z: number) => (z < raceCue ? theme.divNeg : theme.divPos), [theme, raceCue]);
  const probeNeuron = decisionNeuron ?? (probeA ? decidingNeuron(probeA) : 0);

  const rows: TraceRow[] = useMemo(() => {
    const out: TraceRow[] = [];
    if (showRays) for (let j = 1; j <= 7; j++) out.push({ key: `s${j}`, label: `S${j}`, color: theme.text2, range: [0, 1] });
    for (let i = 1; i <= 5; i++) out.push({ key: `o${i}`, label: NEURON_NAMES[i - 1], color: neuronColor(theme, i), range: [0, 1] });
    out.push({ key: 'x', label: 'x', color: theme.text });
    return out;
  }, [theme, showRays]);

  const pinColors = [theme.series[0], theme.series[1], theme.series[2]];
  const pinRecs = usePinRecordings(agent, ex.pins, { trial: state.trial });
  const overlays: PhaseOverlay[] = ex.pins.flatMap((p, k) => (pinRecs[k] ? [{ rec: pinRecs[k], color: pinColors[k], label: p.label }] : []));
  const setTrial = (cue: number, probe: number) => { ex.setState({ ...state, trial: { cue, probe } }); ex.setIdx(0); };
  const catchTrial = state.trial.probe < state.trial.cue;
  const t = rec.t[Math.min(cur, rec.t.length - 1)] ?? 0;
  const presetKeys = useMemo(() => agent.presets.map((p) => JSON.stringify(p.params().net)), []);
  const netKey = useMemo(() => JSON.stringify(net), [net]);
  const presetIndex = presetKeys.indexOf(netKey);
  const preset = presetIndex >= 0 ? infoPresets[presetIndex] : null;

  return (
    <div className="page">
      <aside className="card sidebar">
        <div className="card-head"><h2>Parameters</h2><div className="spacer" />
          <button className="btn small" onClick={() => ex.resetTo(agent.defaultParams())}>Reset</button>
        </div>
        <details className="section" open>
          <summary>Agent</summary>
          <div className="section-body">
            <SelectField label="agent" value={presetIndex >= 0 ? String(presetIndex) : ''} onChange={(v) => { const p = agent.presets[Number(v)]; if (p) ex.resetTo(p.params()); }}
              options={[...(presetIndex < 0 ? [{ value: '', label: 'Edited or evolved here' }] : []), ...agent.presets.map((p, i) => ({ value: String(i), label: p.name }))]} />
            {preset && <p className="note">{preset.note}</p>}
          </div>
        </details>
        <details className="section" open>
          <summary>Trial</summary>
          <div className="section-body">
            <NumberField label="cue radius" value={state.trial.cue} min={20} max={50} step={1} onChange={(v) => setTrial(v, state.trial.probe)} />
            <NumberField label="probe radius" value={state.trial.probe} min={20} max={50} step={1} onChange={(v) => setTrial(state.trial.cue, v)} />
            <p className="note">{Math.abs(state.trial.cue - state.trial.probe) < 5 ? 'Sizes closer than 5: not part of the task.' : catchTrial ? 'The probe is smaller: catch it.' : 'The probe is larger: avoid it.'}</p>
          </div>
        </details>
        <details className="section">
          <summary>Neurons</summary>
          <div className="section-body">
            {NEURON_NAMES.map((name, i) => (
              <div key={name} style={{ borderLeft: `3px solid ${neuronColor(theme, i + 1)}`, paddingLeft: 6, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div className="small secondary">{name}{i >= 3 ? ' (motor)' : ' (interneuron)'}</div>
                <NumberField label="τ (tau)" value={net.taus[i]} min={1} max={30} step={0.01} onChange={(v) => { const taus = net.taus.slice(); taus[i] = Math.max(1e-3, v); ex.setState({ ...state, net: { ...net, taus } }); }} />
                <NumberField label="θ (bias)" value={net.biases[i]} min={-16} max={16} step={0.01} onChange={(v) => { const biases = net.biases.slice(); biases[i] = v; ex.setState({ ...state, net: { ...net, biases } }); }} />
              </div>
            ))}
          </div>
        </details>
      </aside>

      <div className="main-col">
        <div className="card">
          <div className="card-head"><h2>The agent and the task</h2></div>
          <p className="infodyn-prose">
            A cue circle falls toward the agent; then a probe circle falls from the same place. The agent must <b>catch</b> the probe if it is
            smaller than the cue and <b>avoid</b> it if it is larger. Seven rays report how near the object is along each line of sight; three
            interneurons N1–N3 receive the rays and each other; two motor neurons ML and MR, driven by the interneurons, push the agent right and left.
          </p>
          <LoadedBanner loaded={ex.loaded} onPin={ex.pin} onRevert={ex.selectIndividual} />
          <div className="stats" style={{ marginBottom: 8 }}>
            <div className="stat"><span className="v num">{fmt(rec.summary.finalDx, 1)}</span><span className="l">final offset x</span></div>
            <div className="stat"><span className="v num">{fmt(rec.summary.score, 3)}</span><span className="l">trial score ({catchTrial ? 'catch' : 'avoid'})</span></div>
            {preset && <div className="stat"><span className="v num">{fmtPct(preset.random.correct, 1)}</span><span className="l">correct on 1,000 random pairs</span></div>}
          </div>
          <InfoArena rec={rec} idx={cur} cue={state.trial.cue} />
          <div style={{ marginTop: 8 }}>
            <Transport t={rec.t} idx={cur} onSeek={ex.setIdx} playing={ex.playing} onPlaying={ex.setPlaying}
              speed={ex.speed} onSpeed={ex.setSpeed} window={window} onWindow={ex.setWin} />
          </div>
        </div>

        <div className="row-2">
          <div className="card">
            <div className="card-head"><h2>Neural traces</h2><div className="spacer" /><CheckField label="rays" value={showRays} onChange={setShowRays} /></div>
            <TraceStack rec={rec} rows={rows} idx={cur} onSeek={ex.setIdx} window={window} rowHeight={30} />
          </div>
          <div className="card">
            <div className="card-head"><h2>Phase portrait</h2></div>
            <PhasePortrait rec={rec} channels={ex.channels} circuitView={ex.circuitView} idx={cur} window={window}
              xKey={ex.axes[0]} yKey={ex.axes[1]} onAxes={(x, y) => ex.setAxes([x, y])} overlays={overlays} />
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h2>Information in the cue stage</h2><span className="muted small">paper Figures 2 and 3</span><div className="spacer" /><Busy pending={cueJob.pending} ms={cueJob.ms} /></div>
          <p className="infodyn-prose">
            The ensemble is every cue radius from 20 to 50 in steps of 0.5, all equally likely. At each moment, the mutual information between the cue
            radius Zcue and a component&apos;s value across the ensemble says how much that component tells about the cue; it is divided by H(Zcue) so
            that 1 means the radius can be read off exactly. Probabilities are estimated with averaged shifted histograms (50 bins, 4 shifts).
          </p>
          {cueA ? (
            <Stale pending={cueJob.pending}>
              <CueInfoFigure a={cueA} marker={t <= STAGE_TIME ? t : undefined} />
              <h3 className="infodyn-panel-title" style={{ marginTop: 16 }}>Where the information comes from</h3>
              <p className="infodyn-prose">
                Specific information splits the mutual information by cue size. Its gain is what is new since the previous sample, and transfer
                is the part of the gain that a source already held. The colored curves mark when each ray pair first meets each cue size: the
                inner pair first, larger cues sooner.
              </p>
              <CueSourcesFigure a={cueA} onTime={(tt) => ex.setIdx(rec.t.findIndex((x) => x >= tt - 1e-9))} />
            </Stale>
          ) : <p className="small muted">Computing…</p>}
        </div>

        <div className="card">
          <div className="card-head"><h2>Information in the probe stage</h2><span className="muted small">paper Figure 4</span><div className="spacer" /><Busy pending={probeJob.pending} ms={probeJob.ms} /></div>
          <p className="infodyn-prose">
            The ensemble is every pair of radii 20, 21, …, 50 at least 5 apart, each probe starting where its cue stage ended. Three variables:
            the cue radius, the probe radius, and the relation R (catch or avoid). Information about R in the motor neurons and the position is the
            decision taking shape.
          </p>
          {probeA ? (
            <Stale pending={probeJob.pending}>
              <p className="small muted" style={{ margin: '0 0 6px' }}>This network categorizes {fmtPct(probeA.correct, 1)} of these {probeA.pairs} pairs correctly.</p>
              <ProbeInfoFigure p={probeA} marker={t >= STAGE_TIME ? t : undefined} />
            </Stale>
          ) : <p className="small muted">Computing…</p>}
        </div>

        <div className="card">
          <div className="card-head"><h2>Body and world</h2><span className="muted small">paper Figure 5</span><div className="spacer" /><Busy pending={cueJob.pending || probeJob.pending} ms={probeJob.ms} /></div>
          <p className="infodyn-prose">
            Nothing stops an agent from moving during the cue. An <b>active</b> agent does, and can then keep the cue size in where it stands rather
            than in its neurons: it offloads the memory onto its relation to the world. The information measures cover the body and the sensors in the
            same way as the neurons. The paper found that its active agent&apos;s position held the cue size at the end of the cue stage, and that a
            ray then carried the relation almost as soon as the probe came into view.
          </p>
          {cueA && probeA && raceJob.value ? (
            <Stale pending={cueJob.pending || probeJob.pending}>
              <p className="small muted" style={{ margin: '0 0 8px' }}>
                {cueA.maxMove < 1 ? <>This agent is passive: it moves at most {fmt(cueA.maxMove, 2)} during any cue.</> : <>This agent is active: it moves up to {fmt(cueA.maxMove, 0)} during a cue.</>}
              </p>
              <div className="row-2">
                <div>
                  <h3 className="infodyn-panel-title">Position during the cue</h3>
                  <PositionFigure t={cueA.t} xs={cueA.xs.filter((_, m) => m % 4 === 0)} sizes={cueA.sizes.filter((_, m) => m % 4 === 0)} colorOf={sizeColorOf} />
                  <p className="small muted infodyn-caption">One line per cue radius (darker: larger).</p>
                </div>
                <div>
                  <h3 className="infodyn-panel-title">Position during the probe</h3>
                  <PositionFigure t={raceJob.value.t} xs={raceJob.value.xs} sizes={raceJob.value.probes} colorOf={catchColorOf} />
                  <p className="small muted infodyn-caption">Every probe after the cue chosen in <i>Dynamics in the probe stage</i> (radius {raceCue}); blue: probe smaller
                    (catch), red: larger (avoid).</p>
                </div>
              </div>
              <div style={{ marginTop: 12 }}>
                <h3 className="infodyn-panel-title">Information in one ray during the probe</h3>
                <RayInfoFigure p={probeA} ray={ray} marker={t >= STAGE_TIME ? t : undefined} />
                <div className="infodyn-caption small muted">
                  <SelectField label="ray" value={String(ray)} onChange={(v) => setRay(Number(v))} options={[0, 1, 2, 3, 4, 5, 6].map((j) => ({ value: String(j), label: `S${j + 1}` }))} />
                  <span>Over all pairs. Synergy is information about the probe size available only from the ray and the position together.</span>
                </div>
              </div>
            </Stale>
          ) : <p className="small muted">Computing…</p>}
        </div>

        <div className="card">
          <div className="card-head"><h2>Dynamics in the cue stage</h2><span className="muted small">paper Figure 6</span><div className="spacer" /><Busy pending={cueJob.pending} ms={cueJob.ms} /></div>
          <p className="infodyn-prose">
            The interneurons form a three-dimensional dynamical system driven by the rays. Each cue drives it along a different path from the same
            starting state. Because the rays meet the circle abruptly, the drive changes abruptly too: the paths bend where each ray pair first
            meets the cue, and those moments differ with the cue&apos;s size.
          </p>
          {cueA ? <Stale pending={cueJob.pending}><CueSpaceFigure a={cueA} /></Stale> : <p className="small muted">Computing…</p>}
        </div>

        <div className="card">
          <div className="card-head"><h2>Dynamics in the probe stage</h2><span className="muted small">paper Figure 7</span><div className="spacer" /><Busy pending={raceJob.pending} ms={raceJob.ms} /></div>
          <p className="infodyn-prose">
            Treat the sensor inputs at one moment as fixed, constant inputs, and the interneurons become an autonomous system whose equilibria show where
            the state is being pulled at that moment; repeat for each moment as the probe falls (the quasistatic approximation). In the paper&apos;s agent, as the probe nears, this system changes from
            one stable point to two, separated by the stable manifold of a saddle, and which basin a trajectory is in when that happens, and whether it
            stays there as the boundary moves, decides catch or avoid. An evolved agent need not decide that way. The passive preset keeps a single
            stable point until the decision is made (two only now and then after it). That point would carry the agent away at first, turns toward
            staying as the probe falls, and swings back to moving away when the probe enters S7: for a larger probe the swing holds and the state
            follows; for a smaller one it is undone before the agent has gone far. The cue acts through the state it leaves and through the slow
            creep to the left that this state causes, which sets when S7 sees the probe; put in conflict (the memory of one cue, the creep of
            another), the outcome mostly follows the creep.
          </p>
          {raceJob.value ? (
            <Stale pending={raceJob.pending}>
              <ProbeRaceFigure r={raceJob.value} sample={raceSample} setSample={setRaceSample}
                ctl={{ cue: raceCue, setCue: (z) => { setRaceCue(z); if (Math.abs(focus - z) < 5) setFocus(z >= 35 ? z - 10 : z + 10); }, focus, setFocus, sizes: RACE_SIZES }} />
            </Stale>
          ) : <p className="small muted">Computing…</p>}
        </div>

        <div className="card">
          <div className="card-head"><h2>Information and dynamics together</h2><span className="muted small">paper Figures 8–10</span><div className="spacer" /><Busy pending={cueJob.pending || probeJob.pending} ms={cueJob.ms} /></div>
          <p className="infodyn-prose">
            Mutual information is the difference between how spread out a neuron&apos;s output is over the whole ensemble, H(O), and how spread
            out it stays once the cue is known, H(O | Zcue). Because each cue gives one output, the second term comes only from the finite
            resolution of the histograms, so the information measures how evenly the outputs spread over the available values. Outputs fanning out
            by size raise it; saturation, which squeezes every output to the same value, removes it.
          </p>
          {cueA ? (
            <Stale pending={cueJob.pending}>
              <div className="infodyn-caption small muted" style={{ marginBottom: 10 }}>
                <SelectField label="interneuron" value={String(shownNeuron)} onChange={(v) => setInfoNeuron(Number(v))} options={INTER_NAMES.map((n, i) => ({ value: String(i), label: n }))} />
                <span>All four cue-stage panels show this interneuron.</span>
              </div>
              <div className="row-2">
                <div>
                  <h3 className="infodyn-panel-title">Entropy and information in {INTER_NAMES[shownNeuron]}</h3>
                  <EntropyFigure a={cueA} neuron={shownNeuron} />
                  <p className="small muted infodyn-caption">The gap between the two entropies is the mutual information (paper Figure 8A).</p>
                </div>
                <div>
                  <h3 className="infodyn-panel-title">{INTER_NAMES[shownNeuron]} output for each cue</h3>
                  <OutputTracesFigure a={cueA} neuron={shownNeuron} marker={cueA.t[jointK]} />
                  <p className="small muted infodyn-caption">Every fourth cue radius, with the information they carry (paper Figures 8B and 9A).</p>
                </div>
              </div>
              <div className="row-2" style={{ marginTop: 12 }}>
                <div>
                  <h3 className="infodyn-panel-title">The ensemble at one moment</h3>
                  <JointFigure a={cueA} neuron={shownNeuron} k={jointK} bins={bins} />
                  <div className="infodyn-caption small muted">
                    <label className="infodyn-slider">time {fmt(cueA.t[jointK], 1)}
                      <input type="range" min={0} max={cueA.t.length - 1} value={jointK} onChange={(e) => setJointK(Number(e.target.value))} aria-label="time in the cue stage" />
                    </label>
                    <label className="infodyn-slider">bins {bins}
                      <input type="range" min={20} max={200} step={10} value={bins} onChange={(e) => setBins(Number(e.target.value))} aria-label="histogram bins" />
                    </label>
                    <span>Each cue&apos;s output at this time (line) and the joint distribution estimated from them (shading; paper Figure 8C). More bins
                    lower H(O | Zcue) toward 0.</span>
                  </div>
                </div>
                <div>
                  <h3 className="infodyn-panel-title">Specific information in {INTER_NAMES[shownNeuron]}, with the ray crossings</h3>
                  <TimeSizeMap values={cueA.specific[shownNeuron]} t={cueA.t} sizes={cueA.sizes} sizeLabel="cue radius" valueLabel="specific information / H"
                    curves={crossingCurves(theme, cueA)} marker={cueA.t[jointK]} onClickTime={(tt) => setJointK(cueA.t.indexOf(tt))} />
                  <p className="small muted infodyn-caption">Changes in what the output tells about each size line up with the moments a ray pair first meets
                    that size (paper Figure 9B). Click to set the time.</p>
                </div>
              </div>
            </Stale>
          ) : <p className="small muted">Computing…</p>}
          {probeA && raceJob.value && (
            <Stale pending={probeJob.pending || raceJob.pending}>
              <div className="infodyn-caption small muted" style={{ margin: '18px 0 10px' }}>
                <SelectField label="interneuron" value={String(probeNeuron)} onChange={(v) => setDecisionNeuron(Number(v))} options={INTER_NAMES.map((n, i) => ({ value: String(i), label: n }))} />
                <span>Both probe-stage panels show this interneuron; it starts at the one with the most information about R.</span>
              </div>
              <div className="row-2">
                <div>
                  <h3 className="infodyn-panel-title">{INTER_NAMES[probeNeuron]} output for each probe</h3>
                  <ProbeTracesFigure r={raceJob.value} p={probeA} neuron={probeNeuron} biases={net.biases} />
                  <p className="small muted infodyn-caption">Probes after the cue chosen in <i>Dynamics in the probe stage</i> (radius {raceCue}); the information curves are over
                    all pairs (paper Figure 10A).</p>
                </div>
                <div>
                  <h3 className="infodyn-panel-title">Specific probe information in {INTER_NAMES[probeNeuron]}</h3>
                  <TimeSizeMap values={probeA.probeSpecific[probeNeuron]} t={probeA.t} sizes={probeA.sizes} sizeLabel="probe radius" valueLabel="I(Zprobe = z; O) / H" />
                  <p className="small muted infodyn-caption">How much the output tells about each probe size, over all pairs (paper Figure 10B).</p>
                </div>
              </div>
            </Stale>
          )}
        </div>

        {ex.circuitView && <AgentDynamicsCard view={ex.circuitView} rec={rec} idx={cur}
          onCircuit={(c) => {
            const interW = net.interW.slice(), motorW = net.motorW.slice();
            for (let j = 0; j < 3; j++) {
              for (let i = 0; i < 3; i++) interW[j * 3 + i] = c.weights[j * 5 + i];
              for (let m = 0; m < 2; m++) motorW[j * 2 + m] = c.weights[j * 5 + 3 + m];
            }
            ex.setState({ ...state, net: { ...net, taus: c.taus.slice(), biases: c.biases.slice(), interW, motorW } });
          }} />}

        <CompareCard agent={agent} ctl={ex.ctl} pins={ex.pins} colors={pinColors} onSelect={ex.selectIndividual}
          onUnpin={ex.unpin} onClear={() => ex.setPins([])}
          columns={[{ label: 'final offset x (this trial)', value: (p) => fmt(pinRecs[ex.pins.indexOf(p)]?.summary.finalDx ?? NaN, 1) }]} />

        <EvolutionPanel agent={agent} evoConfig={ex.evoConfig} selectedId={ex.selectedId} onSelect={ex.selectIndividual} onPin={ex.pin}
          agentConfig={<p className="small muted">The paper&apos;s fitness: for every ordered pair of radii 20, 25, …, 50, score 1 − d for a smaller probe
            and d for a larger one (d is the final horizontal distance over 75, at most 1); average by cue and by probe, and take the smaller of the
            two averages. One evaluation runs 42 trials (about 10 ms).</p>} />
      </div>
    </div>
  );
}
