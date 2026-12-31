// The figures of the Beer & Williams (2015) lab, each a card computed in the analysis worker: information in the
// cue stage (paper Figures 2-3), in the probe stage (Figure 4), the dynamics of both stages (Figures 6-7), and the
// two read together (Figures 8-10).

import { useMemo, useState } from 'react';
import type { CueAnalysis, ProbeAnalysis, RaceAnalysis } from '../../../sim/agents/infodyn/analysis';
import { entropies, joint1 } from '../../../sim/analysis/infoflow';
import { LineChart, type Series } from '../../components/LineChart';
import { SelectField } from '../../components/controls';
import { fmt } from '../../plot';
import { neuronColor, useTheme } from '../../theme';
import { crossingCurves, INTER_NAMES, PAIR_LABELS, pairColor, sizeColor, storingNeuron } from './figureUtils';
import { StateSpace3D, type Mark3, type Path3, type Vec3 } from './StateSpace3D';
import { JointView, TimeSizeMap } from './InfodynViews';

// ------------------------------------------------------------------ Figure 2

export function CueInfoFigure({ a, marker }: { a: CueAnalysis; marker?: number }) {
  const theme = useTheme();
  const sensors: Series[] = useMemo(() => ['S4', ...PAIR_LABELS].map((label, p) => ({
    label, values: a.sensors[p], color: pairColor(theme, p), dash: p === 0 ? [4, 3] : undefined,
  })), [a, theme]);
  return (
    <div className="row-2">
      <div>
        <h3 className="infodyn-panel-title">Sensors</h3>
        <LineChart x={a.t} series={sensors} yRange={[0, 1]} xLabel="time" yLabel="I(Zcue; S) / H(Zcue)" marker={marker} height={190} />
        <p className="small muted infodyn-caption">Mirror pairs carry the same information, so each pair is one line. The central ray S4 meets every cue at
          the same moment and carries none.</p>
      </div>
      <div>
        <h3 className="infodyn-panel-title">Interneurons</h3>
        <CueInfoLines a={a} marker={marker} />
        <p className="small muted infodyn-caption">Information about the cue size in each interneuron&apos;s output. Position x carries some only if the agent
          moves during the cue.</p>
      </div>
    </div>
  );
}

/** Cue information in the three interneurons and the position. */
export function CueInfoLines({ a, marker }: { a: CueAnalysis; marker?: number }) {
  const theme = useTheme();
  const inter: Series[] = useMemo(() => [
    ...INTER_NAMES.map((label, i) => ({ label, values: a.inter[i], color: neuronColor(theme, i + 1) })),
    { label: 'position x', values: a.x, color: theme.text, dash: [2, 3], width: 1.5 },
  ], [a, theme]);
  return <LineChart x={a.t} series={inter} yRange={[0, 1]} xLabel="time" yLabel="I(Zcue; O) / H(Zcue)" marker={marker} height={190} />;
}

// ------------------------------------------------------------------ Figure 3

export function CueSourcesFigure({ a, onTime }: { a: CueAnalysis; onTime?: (t: number) => void }) {
  const theme = useTheme();
  const [neuron, setNeuron] = useState(() => storingNeuron(a));
  const sources = a.transfer.filter((x) => x.to === neuron).map((x) => x.from);
  const [source, setSource] = useState('S3/S5');
  const src = sources.includes(source) ? source : sources[0];
  const curves = useMemo(() => crossingCurves(theme, a), [theme, a]);
  const transfer = a.transfer.find((x) => x.to === neuron && x.from === src)!;
  const name = INTER_NAMES[neuron];
  const pick = <SelectField label="interneuron" value={String(neuron)} onChange={(v) => setNeuron(Number(v))}
    options={INTER_NAMES.map((n, i) => ({ value: String(i), label: n }))} />;
  return (
    <div className="infodyn-maps">
      <div>
        <h3 className="infodyn-panel-title">Specific information in {name}</h3>
        <TimeSizeMap values={a.specific[neuron]} t={a.t} sizes={a.sizes} sizeLabel="cue radius" valueLabel={`I(Zcue = z; O${neuron + 1}) / H`} curves={curves} onClickTime={onTime} />
        <div className="infodyn-caption small muted">{pick}<span>How much {name}&apos;s output tells about each particular cue size.</span></div>
      </div>
      <div>
        <h3 className="infodyn-panel-title">Information gain in {name}</h3>
        <TimeSizeMap values={a.gain[neuron]} t={a.t} sizes={a.sizes} sizeLabel="cue radius" valueLabel="specific gain / H" curves={curves} onClickTime={onTime} />
        <p className="small muted infodyn-caption">New information about each size, beyond what {name} held one sample (0.5 time units) earlier.</p>
      </div>
      <div>
        <h3 className="infodyn-panel-title">Information transfer into {name}</h3>
        <TimeSizeMap values={transfer.map} t={a.t} sizes={a.sizes} sizeLabel="cue radius" valueLabel={`transfer from ${src} / H`} curves={curves} onClickTime={onTime} />
        <div className="infodyn-caption small muted">
          <SelectField label="from" value={src} onChange={setSource} options={sources.map((s) => ({ value: s, label: s }))} />
          <span>The part of the gain that the chosen source held one sample earlier and {name} did not.</span>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Figure 4

type ProbeVar = 'relation' | 'cue' | 'probe';
const VAR_LABEL: Record<ProbeVar, string> = { relation: 'R (catch or avoid)', cue: 'Zcue', probe: 'Zprobe' };

export function ProbeInfoFigure({ p, marker }: { p: ProbeAnalysis; marker?: number }) {
  const theme = useTheme();
  const [v, setV] = useState<ProbeVar>('relation');
  const series: Series[] = useMemo(() => [
    ...['N1', 'N2', 'N3', 'ML', 'MR'].map((label, i) => ({ label, values: p[v][i], color: neuronColor(theme, i + 1) })),
    { label: 'position x', values: p[v][5], color: theme.text, dash: [2, 3], width: 1.5 },
  ], [p, v, theme]);
  return (
    <div>
      <h3 className="infodyn-panel-title">Information during the probe stage</h3>
      <LineChart x={p.t} series={series} yRange={[0, 1]} xLabel="time" yLabel={`I(${v === 'relation' ? 'R' : VAR_LABEL[v]}; ·) / H`} marker={marker} height={220} />
      <div className="infodyn-caption small muted">
        <SelectField label="about" value={v} onChange={(x) => setV(x as ProbeVar)} options={(Object.keys(VAR_LABEL) as ProbeVar[]).map((k) => ({ value: k, label: VAR_LABEL[k] }))} />
        <span>Over all {p.pairs} pairs of radii 20, 21, …, 50 at least 5 apart. R is 0 when the probe is smaller than the cue (catch) and 1 when it is larger (avoid).</span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Figure 6

export function CueSpaceFigure({ a }: { a: CueAnalysis }) {
  const theme = useTheme();
  const [showCross, setShowCross] = useState(true);
  const { paths, curves, marks } = useMemo(() => {
    const lo = a.sizes[0], hi = a.sizes[a.sizes.length - 1];
    const paths: Path3[] = a.states.filter((_, m) => m % 3 === 0).map((st, j) => ({
      points: st as Vec3[], color: sizeColor(theme, a.sizes[j * 3], lo, hi), width: 1.2,
    }));
    const curves: Path3[] = [1, 2, 3].map((p) => ({
      points: a.crossings.filter((c) => c.pair === p).sort((u, v) => u.size - v.size).map((c) => c.state as Vec3),
      color: pairColor(theme, p), width: 2.5,
    }));
    const marks: Mark3[] = [
      { at: a.states[0][0] as Vec3, color: theme.text, kind: 'ring', r: 5 },
      ...a.states.filter((_, m) => m % 3 === 0).map((st, j) => ({ at: st[st.length - 1] as Vec3, color: sizeColor(theme, a.sizes[j * 3], lo, hi), r: 2.5 })),
    ];
    return { paths, curves, marks };
  }, [a, theme]);
  return (
    <div>
      <h3 className="infodyn-panel-title">Interneuron state during the cue</h3>
      <StateSpace3D paths={paths} curves={showCross ? curves : []} marks={marks} labels={['n1', 'n2', 'n3']}
        ariaLabel="Trajectories of the three interneuron states during the cue stage, one per cue size" />
      <div className="infodyn-caption small muted">
        <label className="infodyn-check"><input type="checkbox" checked={showCross} onChange={(e) => setShowCross(e.target.checked)} /> where each ray pair first meets the cue</label>
        <span>Every cue starts from the same state (ring); darker lines are larger cues.</span>
      </div>
      <div className="legend" style={{ marginTop: 4 }}>
        {PAIR_LABELS.map((l, k) => <span key={l} className="chip"><svg width="18" height="8" aria-hidden><line x1="1" y1="4" x2="17" y2="4" stroke={pairColor(theme, k + 1)} strokeWidth={2.5} /></svg>{l}</span>)}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Figure 7

export interface RaceControls {
  cue: number;
  setCue: (z: number) => void;
  focus: number;
  setFocus: (z: number) => void;
  sizes: number[];
}

export function ProbeRaceFigure({ r, sample, setSample, ctl }: { r: RaceAnalysis; sample: number; setSample: (k: number) => void; ctl: RaceControls }) {
  const theme = useTheme();
  const catchColor = theme.divNeg, avoidColor = theme.divPos;
  const k = Math.min(sample, r.t.length - 1);
  const colorOf = (z: number) => (z < r.cue ? catchColor : avoidColor);
  const { paths, marks } = useMemo(() => {
    const paths: Path3[] = r.states.map((st, j) => ({
      points: st.slice(0, k + 1) as Vec3[], color: colorOf(r.probes[j]), width: r.probes[j] === ctl.focus ? 2.6 : 1.1, alpha: r.probes[j] === ctl.focus ? 1 : 0.65,
    }));
    const eq = r.equilibria.find((e) => e.k === k);
    const marks: Mark3[] = r.states.map((st, j) => ({ at: st[k] as Vec3, color: colorOf(r.probes[j]), r: 2.5 }));
    for (const p of eq?.points ?? []) marks.push({ at: p.y as Vec3, color: theme.text, kind: p.kind === 'stable' ? 'dot' : p.kind === 'saddle' ? 'cross' : 'ring', r: 4.5 });
    return { paths, marks };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, k, catchColor, avoidColor, theme, ctl.focus]);
  const heading: Series[] = useMemo(() => r.probes.map((z, j) => ({
    label: `probe ${fmt(z, 0)}`, values: r.heading[j], color: z < r.cue ? catchColor : avoidColor, width: z === ctl.focus ? 2.6 : 1.1,
  })), [r, catchColor, avoidColor, ctl.focus]);
  const eq = r.equilibria.find((e) => e.k === k)?.points ?? [];
  const nStable = eq.filter((p) => p.kind === 'stable').length, nSaddle = eq.filter((p) => p.kind === 'saddle').length;
  const others = ctl.sizes.filter((z) => Math.abs(z - ctl.cue) >= 5);
  const sizeOptions = (list: number[]) => list.map((z) => ({ value: String(z), label: fmt(z, 0) }));
  const chips = (
    <div className="legend" style={{ marginBottom: 4 }}>
      <span className="chip"><span className="swatch" style={{ background: catchColor }} />probe smaller than the cue (catch)</span>
      <span className="chip"><span className="swatch" style={{ background: avoidColor }} />probe larger (avoid)</span>
    </div>
  );
  return (
    <>
      <div className="infodyn-caption small muted" style={{ marginBottom: 10 }}>
        <SelectField label="cue radius" value={String(ctl.cue)} onChange={(v) => ctl.setCue(Number(v))} options={sizeOptions(ctl.sizes)} />
        <label className="infodyn-slider">time {fmt(r.t[k], 1)}
          <input type="range" min={0} max={r.t.length - 1} step={1} value={k} onChange={(e) => setSample(Number(e.target.value))} aria-label="time in the probe stage" />
        </label>
        <span>Both panels: every probe at least 5 from this cue, at the time set here.</span>
      </div>
      <div className="row-2">
        <div>
          <h3 className="infodyn-panel-title">Interneuron state during the probe</h3>
          {chips}
          <StateSpace3D paths={paths} marks={marks} labels={['n1', 'n2', 'n3']}
            ariaLabel={`Trajectories of the interneuron states during the probe stage after a cue of radius ${r.cue}, blue for probes to catch and red for probes to avoid`} />
          <div className="infodyn-caption small muted">
            <SelectField label="focus probe" value={String(ctl.focus)} onChange={(v) => ctl.setFocus(Number(v))} options={sizeOptions(others)} />
            <span>Black: equilibria of the interneurons if the sensor inputs stayed constant at the values the focus probe (thick line) gives them now: {nStable === 1 ? 'one stable point' : `${nStable} stable points`}
            {nSaddle > 0 && <>, {nSaddle === 1 ? 'a saddle' : `${nSaddle} saddles`}</>} (dots stable, crosses saddles, rings unstable).</span>
          </div>
        </div>
        <div>
          <h3 className="infodyn-panel-title">Where each probe is heading</h3>
          {chips}
          <LineChart x={r.t} series={heading} xLabel="time" yLabel="velocity at the attractor" marker={r.t[k]} height={260} legend={false}
            onClickX={(t) => setSample(Math.max(0, r.t.indexOf(t)))} />
          <p className="small muted infodyn-caption">The velocity the agent would settle to if the sensor inputs stayed constant at their values now: the stable point the
            interneurons would then settle to from their current state, with the motor neurons at rest there. Positive is to the right. Click to set the time.</p>
        </div>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ Figures 8-10

export function EntropyFigure({ a, neuron }: { a: CueAnalysis; neuron: number }) {
  const theme = useTheme();
  const e = a.entropy[neuron];
  const series: Series[] = [
    { label: `H(O${neuron + 1})`, values: e.hY, color: theme.text2, dash: [4, 3] },
    { label: `H(O${neuron + 1} | Zcue)`, values: e.hYgivenX, color: theme.muted, dash: [1, 3] },
    { label: `I(Zcue; O${neuron + 1})`, values: e.mi, color: neuronColor(theme, neuron + 1) },
  ];
  return <LineChart x={a.t} series={series} xLabel="time" yLabel="bits / H(Zcue)" height={200} />;
}

export function OutputTracesFigure({ a, neuron, marker }: { a: CueAnalysis; neuron: number; marker?: number }) {
  const theme = useTheme();
  const series: Series[] = useMemo(() => {
    const lo = a.sizes[0], hi = a.sizes[a.sizes.length - 1];
    const out: Series[] = a.outputs.filter((_, m) => m % 4 === 0).map((o, j) => ({
      label: `radius ${fmt(a.sizes[j * 4], 1)}`, values: o.map((v) => v[neuron]), color: sizeColor(theme, a.sizes[j * 4], lo, hi), width: 1,
    }));
    out.push({ label: `I(Zcue; O${neuron + 1}) / H`, values: a.inter[neuron], color: neuronColor(theme, neuron + 1), width: 3 });
    return out;
  }, [a, neuron, theme]);
  return (
    <>
      <div className="legend" style={{ marginBottom: 4 }}>
        <span className="chip"><svg width="18" height="8" aria-hidden><line x1="1" y1="4" x2="17" y2="4" stroke={sizeColor(theme, 35, 20, 50)} strokeWidth={1.5} /></svg>output, one line per cue (darker: larger)</span>
        <span className="chip"><svg width="18" height="8" aria-hidden><line x1="1" y1="4" x2="17" y2="4" stroke={neuronColor(theme, neuron + 1)} strokeWidth={3} /></svg>I(Zcue; O{neuron + 1}) / H</span>
      </div>
      <LineChart x={a.t} series={series} yRange={[0, 1]} xLabel="time" yLabel={`O${neuron + 1}`} height={220} legend={false} marker={marker} />
    </>
  );
}

/** The ensemble at one moment: each cue's output, and the joint distribution the histograms make of it (Figure 8C). */
export function JointFigure({ a, neuron, k, bins }: { a: CueAnalysis; neuron: number; k: number; bins: number }) {
  const { density, ys, info } = useMemo(() => {
    const ys = a.outputs.map((o) => o[k][neuron]);
    const index = Int32Array.from(a.sizes, (_, i) => i), nx = a.sizes.length, opts = { bins, shifts: 4 };
    const j = joint1(index, nx, ys, [0, 1], opts);
    const F = bins * 4, density = Array.from({ length: F }, () => new Float64Array(nx));
    for (const [cell, col] of j.cells) density[cell].set(col);
    const h = Math.log2(nx), e = entropies(j);
    return { density, ys, info: { hY: e.hY / h, hYgX: e.hYgivenX / h, mi: Math.max(0, e.hY - e.hYgivenX) / h } };
  }, [a, neuron, k, bins]);
  return (
    <>
      <JointView xs={a.sizes} ys={ys} density={density} xLabel="cue radius" yLabel={`O${neuron + 1} at time ${fmt(a.t[k], 1)}`} />
      <p className="small muted num" style={{ margin: '4px 0 0' }}>
        H(O{neuron + 1}) = {fmt(info.hY, 3)}, H(O{neuron + 1} | Zcue) = {fmt(info.hYgX, 3)}, so I = {fmt(info.mi, 3)} (each over H(Zcue))
      </p>
    </>
  );
}

/** Probe-stage outputs of one interneuron for every probe after one cue, with the information they carry (Figure 10A). */
export function ProbeTracesFigure({ r, p, neuron, biases }: { r: RaceAnalysis; p: ProbeAnalysis; neuron: number; biases: number[] }) {
  const theme = useTheme();
  const series: Series[] = useMemo(() => {
    const out: Series[] = r.states.map((st, j) => ({
      label: `probe ${fmt(r.probes[j], 0)}`, values: st.map((y) => 1 / (1 + Math.exp(-(y[neuron] + biases[neuron])))),
      color: r.probes[j] < r.cue ? theme.divNeg : theme.divPos, width: 1,
    }));
    out.push({ label: `I(R; O${neuron + 1}) / H`, values: p.relation[neuron], color: theme.text, width: 3 });
    out.push({ label: `I(Zprobe; O${neuron + 1}) / H`, values: p.probe[neuron], color: theme.text2, width: 2.5, dash: [5, 3] });
    return out;
  }, [r, p, neuron, biases, theme]);
  return (
    <>
      <div className="legend" style={{ marginBottom: 4 }}>
        <span className="chip"><span className="swatch" style={{ background: theme.divNeg }} />output, probe smaller (catch)</span>
        <span className="chip"><span className="swatch" style={{ background: theme.divPos }} />output, probe larger (avoid)</span>
        <span className="chip"><svg width="18" height="8" aria-hidden><line x1="1" y1="4" x2="17" y2="4" stroke={theme.text} strokeWidth={3} /></svg>I(R; O{neuron + 1}) / H</span>
        <span className="chip"><svg width="18" height="8" aria-hidden><line x1="1" y1="4" x2="17" y2="4" stroke={theme.text2} strokeWidth={2.5} strokeDasharray="5 3" /></svg>I(Zprobe; O{neuron + 1}) / H</span>
      </div>
      <LineChart x={r.t} series={series} yRange={[0, 1]} xLabel="time" yLabel={`O${neuron + 1}`} height={220} legend={false} />
    </>
  );
}

// ------------------------------------------------------------------ Figure 5

/** Positions over time for a family of trials, colored by a size (Figure 5B, D). */
export function PositionFigure({ t, xs, sizes, colorOf, yLabel = 'position x' }: { t: number[]; xs: number[][]; sizes: number[]; colorOf: (z: number, j: number) => string; yLabel?: string }) {
  const series: Series[] = useMemo(() => xs.map((x, j) => ({ label: `radius ${fmt(sizes[j], 1)}`, values: x, color: colorOf(sizes[j], j), width: 1.1 })), [xs, sizes, colorOf]);
  return <LineChart x={t} series={series} xLabel="time" yLabel={yLabel} height={200} legend={false} />;
}

export function RayInfoFigure({ p, ray, marker }: { p: ProbeAnalysis; ray: number; marker?: number }) {
  const theme = useTheme();
  const r = p.rays[ray];
  const series: Series[] = [
    { label: `I(R; S${ray + 1})`, values: r.relation, color: theme.text, width: 2.5 },
    { label: `I(Zprobe; S${ray + 1})`, values: r.probe, color: theme.text2, dash: [5, 3] },
    { label: `ISyn(Zprobe; S${ray + 1}, X)`, values: r.synergy, color: theme.accent },
  ];
  return <LineChart x={p.t} series={series} yRange={[0, 1]} xLabel="time" yLabel="bits / H" height={200} marker={marker} />;
}
