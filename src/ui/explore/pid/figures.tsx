// Figures for "Partial information": logic gates and their information, the decomposition into redundant, unique and
// synergistic parts (Williams & Beer 2010), redundancy outcome by outcome, the redundancy lattice, and synergy in the
// active agent of Two lenses (Beer & Williams 2015).

import { useMemo, useState } from 'react';
import { hasse, nodeName, tableRows, type GateId } from '../../../sim/analysis/pid';
import { LineChart } from '../../components/LineChart';
import { useJob } from '../../hooks/useJob';
import { useTheme } from '../../theme';
import { presetNet } from '../../../sim/agents/infodyn';
import { Figure, Pending, Goal, Scrub } from '../widgets';
import { useGate, type GateState } from './useGate';

const f2 = (x: number) => (Math.abs(x) < 5e-5 ? '0' : x.toFixed(Math.abs(x) >= 0.995 ? 2 : 3));
const bits = (x: number) => `${f2(x)} bit${Math.abs(x - 1) < 5e-5 ? '' : 's'}`;

const PART_COLOR = { redundancy: 'var(--series-3)', uniqueA: 'var(--series-1)', uniqueB: 'var(--series-2)', synergy: 'var(--series-7)' };

function GateControls({ g, ids }: { g: GateState; ids: GateId[] }) {
  return (
    <>
      <div className="xp-controls" role="group" aria-label="Choose a gate">
        {ids.map((id) => (
          <button key={id} className="btn small" aria-pressed={g.id === id} onClick={() => g.setId(id)}>
            {GATE_LABEL[id]}
          </button>
        ))}
      </div>
      {g.gate.usesPa ? (
        <span>
          A is 1 with probability <Scrub value={g.pa} min={0.05} max={0.95} step={0.05} digits={2} label="P(A = 1)" onChange={g.setPa} />
          {g.gate.usesPb ? <>, and independently B with probability <Scrub value={g.pb} min={0.05} max={0.95} step={0.05} digits={2} label="P(B = 1)" onChange={g.setPb} /></> : ' (B is the same bit)'}.
        </span>
      ) : <span>Every row is equally likely.</span>}
    </>
  );
}

const GATE_LABEL: Record<GateId, string> = {
  copy: 'S = A', same: 'A = B = S', xor: 'XOR', and: 'AND', or: 'OR', rdnxor: 'shared bit + XOR', twobit: 'S = (A, B)',
};

function TruthTable({ g }: { g: GateState }) {
  const rows = tableRows(g.J);
  return (
    <table className="xi-table num">
      <thead><tr><th>A</th><th>B</th><th>S</th><th>probability</th></tr></thead>
      <tbody>
        {rows.map(([a, b, s, p]) => (
          <tr key={`${a}${b}${s}`}><td className="xi-a">{g.gate.aVals[a]}</td><td className="xi-b">{g.gate.bVals[b]}</td><td>{g.gate.sVals[s]}</td><td>{p.toFixed(3)}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

/** Horizontal bars with labels, in bits. */
function Bars({ rows, max, label }: { rows: { label: string; value: number; color: string; note?: string }[]; max: number; label: string }) {
  const W = 360, rowH = 30, L = 118, scale = (W - L - 70) / max;
  return (
    <svg viewBox={`0 0 ${W} ${rows.length * rowH + 22}`} className="xi-bars" role="img" aria-label={label}>
      {[0, 0.5, 1, 1.5, 2].filter((v) => v <= max + 1e-9).map((v) => (
        <g key={v}>
          <line x1={L + v * scale} x2={L + v * scale} y1={0} y2={rows.length * rowH} stroke="var(--grid)" />
          <text x={L + v * scale} y={rows.length * rowH + 15} textAnchor="middle" className="xi-tick">{v}</text>
        </g>
      ))}
      {rows.map((r, k) => (
        <g key={r.label}>
          <text x={L - 8} y={k * rowH + 19} textAnchor="end" className="xi-label">{r.label}</text>
          <rect x={L} y={k * rowH + 6} width={Math.max(0, r.value) * scale} height={rowH - 12} fill={r.color} rx="2" />
          <text x={L + Math.max(0, r.value) * scale + 6} y={k * rowH + 19} className="xi-val">{f2(r.value)}{r.note ?? ''}</text>
        </g>
      ))}
    </svg>
  );
}

// ------------------------------------------------------------------ what each source tells

export function SourcesFigure() {
  const g = useGate('copy');
  const { d } = g;
  const max = Math.max(1, Math.ceil(Math.max(d.iAB, d.iA + d.iB) * 2) / 2);
  const solved = g.id === 'xor' && d.iA < 0.005 && d.iB < 0.005 && d.iAB > 0.99;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>A target S computed from two inputs A and B. Information is in bits: one bit settles one fair yes-or-no question.</span>
        <GateControls g={g} ids={['copy', 'same', 'xor', 'and']} />
      </div>}>
        <div className="xp-fig-grid side-wide">
          <div>
            <h3 className="xp-panel-title">Truth table</h3>
            <TruthTable g={g} />
          </div>
          <div>
            <h3 className="xp-panel-title">How much each tells about S</h3>
            <Bars label="Mutual information" max={max} rows={[
              { label: 'I(S; A)', value: d.iA, color: 'var(--series-1)' },
              { label: 'I(S; B)', value: d.iB, color: 'var(--series-2)' },
              { label: 'sum of the two', value: d.iA + d.iB, color: 'var(--text-muted)' },
              { label: 'I(S; A, B)', value: d.iAB, color: 'var(--text-secondary)' },
            ]} />
          </div>
        </div>
      </Figure>
      <Goal done={solved} hint="Choose XOR and leave both inputs at probability 0.5.">
        Make each input useless on its own, but both together enough to know S for certain.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ the decomposition

function PartsBar({ g }: { g: GateState }) {
  const { d } = g;
  const W = 360, L = 10, R = 10, max = Math.max(1, Math.ceil(d.iAB * 2) / 2), scale = (W - L - R) / max;
  const parts = [
    { key: 'redundancy', label: 'redundant', value: d.redundancy },
    { key: 'uniqueA', label: 'unique to A', value: d.uniqueA },
    { key: 'uniqueB', label: 'unique to B', value: d.uniqueB },
    { key: 'synergy', label: 'synergy', value: d.synergy },
  ] as const;
  let x = L;
  return (
    <div>
      <svg viewBox={`0 0 ${W} 62`} className="xi-bars" role="img" aria-label="The four parts of I(S; A, B)">
        {parts.map((p) => {
          const w = Math.max(0, p.value) * scale, x0 = x;
          x += w;
          return w > 0.5 ? <rect key={p.key} x={x0} y={8} width={w} height={26} fill={PART_COLOR[p.key]} stroke="var(--surface-1)" strokeWidth="1.5" /> : null;
        })}
        {[0, 0.5, 1, 1.5, 2].filter((v) => v <= max + 1e-9).map((v) => (
          <text key={v} x={L + v * scale} y={52} textAnchor="middle" className="xi-tick">{v}</text>
        ))}
      </svg>
      <ul className="xi-legend">
        {parts.map((p) => (
          <li key={p.key}><span className="xi-swatch" style={{ background: PART_COLOR[p.key] }} />{p.label}: <b className="num">{bits(p.value)}</b></li>
        ))}
      </ul>
      <p className="xi-note">
        Total I(S; A, B) = <b className="num">{bits(d.iAB)}</b>. Interaction information, I(S; A, B) − I(S; A) − I(S; B):{' '}
        <b className="num">{f2(d.interaction)}</b>{Math.abs(d.interaction) < 5e-5 ? '' : d.interaction > 0 ? ' (looks synergistic)' : ' (looks redundant)'}.
      </p>
    </div>
  );
}

export function DecompositionFigure() {
  const g = useGate('and');
  const { d } = g;
  const hidden = d.redundancy > 0.5 && d.synergy > 0.5 && Math.abs(d.interaction) < 1e-6;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>The information both inputs give about S, split into four parts by the I<sub>min</sub> measure of Williams and Beer (2010).</span>
        <GateControls g={g} ids={['copy', 'same', 'xor', 'and', 'or', 'rdnxor']} />
      </div>}>
        <div className="xp-fig-grid side-wide">
          <div>
            <h3 className="xp-panel-title">Truth table</h3>
            <TruthTable g={g} />
          </div>
          <div>
            <h3 className="xp-panel-title">Four parts</h3>
            <PartsBar g={g} />
          </div>
        </div>
      </Figure>
      <Goal done={hidden} hint="Try the gate whose inputs share one bit and XOR another.">
        Find a gate with a whole bit of redundancy and a whole bit of synergy, whose interaction information is zero.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ redundancy outcome by outcome

export function SpecificFigure() {
  const g = useGate('and');
  const { d } = g;
  const max = Math.max(1, ...d.specA, ...d.specB);
  const W = 360, rowH = 64, L = 64, scale = (W - L - 56) / max;
  const outcomes = Array.from(d.ps, (p, s) => ({ p, s })).filter((o) => o.p > 1e-12);
  return (
    <Figure caption={<div className="xf-cap">
      <span>
        For each value of S, the specific information each input gives about it (in bits), with the smaller of the two
        outlined. Redundancy is the outlined amounts averaged with the weights p(s): <b className="num">{bits(d.redundancy)}</b> here.
      </span>
      <GateControls g={g} ids={['copy', 'xor', 'and', 'or', 'twobit']} />
    </div>}>
      <div className="xp-fig-grid side-wide">
        <div>
          <h3 className="xp-panel-title">Truth table</h3>
          <TruthTable g={g} />
        </div>
        <div>
          <h3 className="xp-panel-title">Outcome by outcome</h3>
          <svg viewBox={`0 0 ${W} ${outcomes.length * rowH + 8}`} className="xi-bars" role="img" aria-label="Specific information for each outcome">
            {outcomes.map(({ p, s }, k) => {
              const a = d.specA[s], b = d.specB[s], y = k * rowH, lo = Math.min(a, b);
              return (
                <g key={s}>
                  <text x={4} y={y + 22} className="xi-label">S = {g.gate.sVals[s]}</text>
                  <text x={4} y={y + 40} className="xi-tick">p = {p.toFixed(2)}</text>
                  <rect x={L} y={y + 8} width={a * scale} height={18} fill="var(--series-1)" rx="2" />
                  <rect x={L} y={y + 30} width={b * scale} height={18} fill="var(--series-2)" rx="2" />
                  <rect x={L} y={(a <= b ? y + 8 : y + 30) - 2} width={lo * scale} height={22} fill="none" stroke="var(--text-primary)" strokeWidth="2" strokeDasharray="4 2" rx="2" />
                  <text x={L + a * scale + 6} y={y + 21} className="xi-val">A: {f2(a)}</text>
                  <text x={L + b * scale + 6} y={y + 43} className="xi-val">B: {f2(b)}</text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ the lattice

function Lattice({ n }: { n: number }) {
  const h = useMemo(() => hasse(n), [n]);
  const levels = Math.max(...h.level) + 1;
  const W = 440, rowH = n === 2 ? 56 : 46, H = levels * rowH + 10;
  const pos = h.nodes.map((_, i) => {
    const same = h.nodes.map((__, j) => j).filter((j) => h.level[j] === h.level[i]);
    const k = same.indexOf(i);
    return [((k + 0.5) / same.length) * W, H - 18 - h.level[i] * rowH] as const;
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="xi-lattice" role="img" aria-label={`The redundancy lattice for ${n} sources`}>
      {h.edges.map(([i, j]) => <line key={`${i}-${j}`} x1={pos[i][0]} y1={pos[i][1] - 8} x2={pos[j][0]} y2={pos[j][1] + 8} stroke="var(--axis)" strokeWidth="1" />)}
      {h.nodes.map((nd, i) => (
        <g key={i}>
          <rect x={pos[i][0] - 49} y={pos[i][1] - 11} width={98} height={22} rx="4" fill="var(--surface-1)" stroke="var(--grid)" />
          <text x={pos[i][0]} y={pos[i][1] + 4.5} textAnchor="middle" className="xi-node">{nodeName(nd)}</text>
        </g>
      ))}
    </svg>
  );
}

export function LatticeFigure() {
  return (
    <Figure caption={<span>
      Williams and Beer’s redundancy lattice, computed by the site. Each node is a collection of sets of sources, none
      containing another; {'{1}{2}'} stands for what sources 1 and 2 both give, {'{12}'} for what they give together. Lower
      nodes are contained in the nodes above them. Each node has its own partial information: four parts for two sources, 18
      for three, 166 for four and 7,579 for five.
    </span>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Two sources</h3>
          <Lattice n={2} />
        </div>
        <div>
          <h3 className="xp-panel-title">Three sources</h3>
          <Lattice n={3} />
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ synergy in an agent

export function AgentSynergyFigure() {
  const theme = useTheme();
  const net = useMemo(() => presetNet('active'), []);
  const job = useJob('infodyn.probe', net);
  const [ray, setRay] = useState(0);
  const a = job.value;
  const series = a ? [
    { label: `I(probe size; S${ray + 1})`, values: a.rays[ray].probe, color: theme.series[1] },
    { label: 'I(probe size; position)', values: a.probe[5], color: theme.series[0] },
    { label: `synergy of S${ray + 1} and position`, values: a.rays[ray].synergy, color: theme.series[6], width: 2.6 },
  ] : [];
  return (
    <Figure caption={<div className="xf-cap">
      <span>
        The active agent of <a href="#/explore/infodyn">Two lenses on one agent</a>, over the probe stage, from {a ? a.pairs : '…'} pairs of
        circle sizes. Each curve is a fraction of the probe size’s entropy (1 means the probe’s size is known exactly).
      </span>
      <span>
        Sensor: {Array.from({ length: 7 }, (_, j) => (
          <button key={j} className="btn small" aria-pressed={ray === j} onClick={() => setRay(j)} style={{ marginRight: 4 }}>S{j + 1}</button>
        ))}
        {job.pending ? ' computing…' : ''}
      </span>
    </div>}>
      <h3 className="xp-panel-title">Information about the probe’s size</h3>
      {a ? <LineChart x={a.t} series={series} yRange={[0, 0.4]} xLabel="time" yLabel="fraction of H(probe)" height={230} />
        : <Pending job={job} height={230}>Computing the ensemble…</Pending>}
    </Figure>
  );
}
