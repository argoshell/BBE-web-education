// Figures for "Two lenses on one agent" (Beer & Williams 2015): the relational categorization agent analysed with
// information theory and with dynamical systems theory. The analyses are the lab's (src/sim/agents/infodyn), run in
// the analysis worker for the agent the page follows.

import { useCallback, useContext, useMemo, useRef, useState } from 'react';
import { SelectField } from '../../components/controls';
import { useJob } from '../../hooks/useJob';
import { fmt } from '../../plot';
import { useTheme } from '../../theme';
import { INTER_NAMES, sizeColor, storingNeuron } from '../../agents/infodyn/figureUtils';
import {
  CueInfoFigure, CueInfoLines, CueSourcesFigure, CueSpaceFigure, EntropyFigure, JointFigure, OutputTracesFigure, PositionFigure, ProbeInfoFigure,
  ProbeRaceFigure, RayInfoFigure,
} from '../../agents/infodyn/InfodynFigures';
import '../../agents/infodyn/infodyn.css';
import { Figure } from '../widgets';
import { DataContext, pageNet, randomPair, type PageData } from './pageData';
import { useLiveInfo, type InfoPair, type LiveInfo } from './useLiveInfo';
import { World } from './World';

function Controls({ g }: { g: LiveInfo }) {
  const right = g.caught === g.pair.probe < g.pair.cue;
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => g.setPlaying(!g.playing)}>{g.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={() => g.restart()}>Restart</button>
      {g.done && <span className="xp-readout"><b>{g.caught ? 'caught' : 'avoided'}</b>{right ? ': right' : ': wrong'}</span>}
    </div>
  );
}

// ------------------------------------------------------------------ 0. hook

export function HookFigure() {
  const box = useRef<HTMLDivElement>(null);
  const net = useMemo(() => pageNet(), []);
  const [tally, setTally] = useState({ right: 0, total: 0 });
  const first = useMemo<InfoPair>(() => ({ cue: 40, probe: 30 }), []);
  const g = useLiveInfo(net, first, { box, autoNext: randomPair, onEnd: (c, p) => setTally((t) => ({ right: t.right + (c === p.probe < p.cue ? 1 : 0), total: t.total + 1 })) });
  return (
    <Figure caption={<>A cue circle falls, then a probe. The agent should catch the probe only if it is <i>smaller than the cue</i>. So far: {tally.right} of {tally.total} right.</>}>
      <div ref={box}><World g={g} /><Controls g={g} /></div>
    </Figure>
  );
}

function useData(): PageData {
  const d = useContext(DataContext);
  if (!d) throw new Error('figures need the page data');
  return d;
}

const Wait = ({ h }: { h: number }) => <div className="xp-wait" style={{ minHeight: h }}><span className="small muted">Computing…</span></div>;

// ------------------------------------------------------------------ 2. how much does a neuron know?

export function MeasureFigure() {
  const { passive } = useData();
  const a = passive.cue;
  const store = a ? storingNeuron(a) : 2;
  const [k, setK] = useState<number | null>(null);
  const [bins, setBins] = useState(50);
  if (!a) return <Wait h={320} />;
  const kk = k ?? a.inter[store].indexOf(Math.max(...a.inter[store]));
  return (
    <Figure caption={<>Each cue radius gives one output of {INTER_NAMES[store]} at this moment (line). The histograms turn these into a joint
      distribution of size and output (shading), from which the information is computed.</>}>
      <JointFigure a={a} neuron={store} k={kk} bins={bins} />
      <div className="xp-panel-caption">
        <label className="infodyn-slider">time {fmt(a.t[kk], 1)}
          <input type="range" min={0} max={a.t.length - 1} value={kk} onChange={(e) => setK(Number(e.target.value))} aria-label="time in the cue stage" />
        </label>
        <label className="infodyn-slider">bins {bins}
          <input type="range" min={20} max={200} step={10} value={bins} onChange={(e) => setBins(Number(e.target.value))} aria-label="histogram bins" />
        </label>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3-4. the flow of cue information

export function FlowFigure() {
  const { passive } = useData();
  return passive.cue ? <Figure wide><CueInfoFigure a={passive.cue} /></Figure> : <Wait h={300} />;
}

export function SourcesFigure() {
  const { passive } = useData();
  return passive.cue ? <Figure wide><CueSourcesFigure a={passive.cue} /></Figure> : <Wait h={600} />;
}

// ------------------------------------------------------------------ 5. the same events in state space

export function SpaceFigure() {
  const { passive } = useData();
  return passive.cue ? <Figure><CueSpaceFigure a={passive.cue} /></Figure> : <Wait h={400} />;
}

// ------------------------------------------------------------------ 6. the decision

const RACE_SIZES = Array.from({ length: 31 }, (_, k) => 20 + k);

export function RaceFigure() {
  const { passive } = useData();
  const [cue, setCue] = useState(35);
  const [focus, setFocus] = useState(30);
  const [sample, setSample] = useState(60);
  const args = useMemo(() => ({ net: passive.net, cue, probes: RACE_SIZES.filter((z) => Math.abs(z - cue) >= 5), focus }), [passive.net, cue, focus]);
  const r = useJob('infodyn.race', args);
  if (!r.value) return <Wait h={420} />;
  return (
    <Figure wide>
      <ProbeRaceFigure r={r.value} sample={sample} setSample={setSample}
        ctl={{ cue, setCue: (z) => { setCue(z); if (Math.abs(focus - z) < 5) setFocus(z >= 35 ? z - 10 : z + 10); }, focus, setFocus, sizes: RACE_SIZES }} />
    </Figure>
  );
}

export function DecisionInfoFigure() {
  const { passive } = useData();
  return passive.probe ? <Figure wide><ProbeInfoFigure p={passive.probe} /></Figure> : <Wait h={300} />;
}

// ------------------------------------------------------------------ 7. memory in the body

export function BodyFigure() {
  const { active } = useData();
  const theme = useTheme();
  const [ray, setRay] = useState(0);
  const a = active.cue, p = active.probe;
  const sizeOf = useCallback((z: number) => sizeColor(theme, z, 20, 50), [theme]);
  if (!a || !p) return <Wait h={520} />;
  return (
    <Figure wide>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Position during the cue</h3>
          <PositionFigure t={a.t} xs={a.xs.filter((_, m) => m % 4 === 0)} sizes={a.sizes.filter((_, m) => m % 4 === 0)} colorOf={sizeOf} />
          <p className="xp-panel-caption">One line per cue radius (darker: larger).</p>
        </div>
        <div>
          <h3 className="xp-panel-title">Information about the cue</h3>
          <CueInfoLines a={a} />
          <p className="xp-panel-caption">In the three interneurons and in the position, during the cue stage.</p>
        </div>
      </div>
      <h3 className="xp-panel-title" style={{ marginTop: 12 }}>Information in one ray during the probe</h3>
      <RayInfoFigure p={p} ray={ray} />
      <div className="xp-panel-caption">
        <SelectField label="ray" value={String(ray)} onChange={(v) => setRay(Number(v))} options={[0, 1, 2, 3, 4, 5, 6].map((j) => ({ value: String(j), label: `S${j + 1}` }))} />
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ why information disappears

export function LossFigure() {
  const { passive } = useData();
  const a = passive.cue;
  const [neuron, setNeuron] = useState<number | null>(null);
  if (!a) return <Wait h={460} />;
  const n = neuron ?? storingNeuron(a);
  return (
    <Figure wide>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Outputs, one per cue</h3>
          <OutputTracesFigure a={a} neuron={n} />
        </div>
        <div>
          <h3 className="xp-panel-title">Spread and information</h3>
          <EntropyFigure a={a} neuron={n} />
          <p className="xp-panel-caption">H(O): how spread out the outputs are over all cues. H(O | Zcue): what is left once the cue is known. Their
            difference is the information.</p>
        </div>
      </div>
      <div className="xp-panel-caption">
        <SelectField label="interneuron" value={String(n)} onChange={(v) => setNeuron(Number(v))} options={INTER_NAMES.map((l, i) => ({ value: String(i), label: l }))} />
      </div>
    </Figure>
  );
}
