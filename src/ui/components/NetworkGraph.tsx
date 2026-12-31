// A circuit drawn as a graph: neurons as nodes with their biases, connections as edges colored by the sign of their
// weight and as thick as the weight is strong (the colors of the weight table). Choosing a node leaves only its own
// connections in full, with their values, and opens its bias for editing; choosing an edge opens that weight.

import { useState, type ReactNode } from 'react';
import { fmt } from '../plot';
import { divergingColor, neuronColor, useTheme } from '../theme';
import { NumberField } from './controls';

interface Props {
  size: number;
  /** Row-major by source neuron: weights[from * size + to]. */
  weights: number[];
  biases: number[];
  /** The size at which a weight or bias has its full color and thickness. */
  range: number;
  biasRange?: number;
  onWeight: (k: number, v: number) => void;
  onBias: (i: number, v: number) => void;
  /** Name of neuron i after its number, if it has one ("FT"). */
  name?: (i: number) => string | undefined;
  /** What the circuit senses, and the weight with which each neuron gets it. */
  sensor?: { label: string; weights: number[] };
}

type Pt = [number, number];
type Pick = { node: number } | { edge: number } | null;
const W = 320, R = 23;

const signed = (v: number, d = 1) => `${v < 0 ? '−' : ''}${fmt(Math.abs(v), d)}`;

export function NetworkGraph({ size: n, weights, biases, range, biasRange = 20, onWeight, onBias, name, sensor }: Props) {
  const theme = useTheme();
  const [picked, setPicked] = useState<Pick>(null);
  // A choice made on a larger circuit does not outlive it
  const pick = picked && ('node' in picked ? picked.node < n : picked.edge < n * n) ? picked : null;
  const node = pick && 'node' in pick ? pick.node : null, edge = pick && 'edge' in pick ? pick.edge : null;
  const full = (i: number) => (name?.(i) ? `${i + 1} (${name(i)})` : String(i + 1));

  // Neurons on a ring, clockwise from the top; the sensor in the middle, where its lines meet no other neuron
  const ring = n === 1 ? 0 : n === 2 ? 72 : n < 6 && !sensor ? 84 : 104;
  const cy = ring + R + 42;
  const mid: Pt = [W / 2, n === 2 ? 82 : cy];
  const turn = n === 2 ? Math.PI : -Math.PI / 2;
  const at = (i: number): Pt => (n === 1 ? [W / 2 + (sensor ? 50 : 0), cy] : [mid[0] + ring * Math.cos(turn + (2 * Math.PI * i) / n), mid[1] + ring * Math.sin(turn + (2 * Math.PI * i) / n)]);
  // Room for the loop under the lowest neuron
  const H = n === 2 ? (sensor ? 182 : 150) : Math.max(...Array.from({ length: n }, (_, i) => at(i)[1])) + R + (n === 1 ? 12 : 38);
  const hub: Pt = n === 1 ? [W / 2 - 80, cy] : n === 2 ? [mid[0], 158] : mid;

  const color = (w: number) => (w < 0 ? theme.divNeg : theme.divPos);
  const strength = (w: number) => Math.min(1, Math.abs(w) / range);
  const thick = (w: number) => 1 + 5 * strength(w);
  // Every value at once only where there is room for them
  const roomy = n <= (sensor ? 2 : 3);
  const labelled = (from: number, to: number, k: number) => (pick === null ? roomy : node !== null ? from === node || to === node : k === edge);
  const opacity = (from: number, to: number, k: number) => (pick === null ? 0.35 + 0.6 * strength(k < 0 ? 0 : weights[k]) : labelled(from, to, k) ? 1 : 0.08);
  /** The end of a line says the sign too, as in Chiel, Beer and Gallagher (1999, Figure 1): a short bar excites, a filled circle inhibits. */
  const head = ([x, y]: Pt, a: number, w: number) => {
    const s = 5 + 3 * strength(w), c = Math.cos(a), q = Math.sin(a);
    return w < 0
      ? <circle cx={x} cy={y} r={3.5 + 2.5 * strength(w)} fill={color(w)} />
      : <path d={`M${x + s * q},${y - s * c} L${x - s * q},${y + s * c}`} stroke={color(w)} strokeWidth={3.5} fill="none" />;
  };
  const value = ([x, y]: Pt, w: number) => (
    <text x={x} y={y + 4} textAnchor="middle" fontSize={11.5} fontWeight={600} className="num" fill={theme.text} stroke={theme.surface} strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">{signed(w)}</text>
  );

  const lines: ReactNode[] = [], labels: ReactNode[] = [];
  // Weakest first, so the strong connections lie on top
  const order = weights.slice(0, n * n).map((w, k) => ({ w, k })).filter((e) => e.w !== 0 || e.k === edge).sort((a, b) => Math.abs(a.w) - Math.abs(b.w));
  for (const { w, k } of order) {
    const i = Math.floor(k / n), j = k % n, p = at(i), q = at(j);
    let d: string, end: Pt, a: number, label: Pt;
    if (i === j) {
      // A loop on the far side from the middle
      const out = n === 1 ? -Math.PI / 2 : n === 2 ? (i === 0 ? Math.PI : 0) : Math.atan2(p[1] - mid[1], p[0] - mid[0]);
      const on = (t: number, r: number): Pt => [p[0] + r * Math.cos(out + t), p[1] + r * Math.sin(out + t)];
      const s = on(-0.5, R), c1 = on(-0.75, R + 34), c2 = on(0.75, R + 34);
      end = on(0.5, R + 4);
      a = Math.atan2(end[1] - c2[1], end[0] - c2[0]);
      d = `M${s} C${c1} ${c2} ${end}`;
      label = on(0, R + 21);
    } else {
      // Bent to one side, so that the connection back does not lie on top of it
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]), bend = n === 2 ? 34 : 0.17 * len;
      const m: Pt = [(p[0] + q[0]) / 2 - ((q[1] - p[1]) / len) * bend, (p[1] + q[1]) / 2 + ((q[0] - p[0]) / len) * bend];
      const rim = (c: Pt, r: number): Pt => { const h = Math.hypot(m[0] - c[0], m[1] - c[1]); return [c[0] + (r * (m[0] - c[0])) / h, c[1] + (r * (m[1] - c[1])) / h]; };
      const s = rim(p, R);
      end = rim(q, R + 4);
      a = Math.atan2(end[1] - m[1], end[0] - m[0]);
      d = `M${s} Q${m} ${end}`;
      label = [0.25 * s[0] + 0.5 * m[0] + 0.25 * end[0], 0.25 * s[1] + 0.5 * m[1] + 0.25 * end[1]];
    }
    lines.push(
      <g key={k} opacity={opacity(i, j, k)} style={{ cursor: 'pointer' }} onClick={() => setPicked(edge === k ? null : { edge: k })}>
        <title>{`From neuron ${full(i)} to neuron ${full(j)}: ${signed(w, 3)}`}</title>
        <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
        <path d={d} fill="none" stroke={color(w)} strokeWidth={thick(w)} />
        {head(end, a, w)}
      </g>);
    if (labelled(i, j, k)) labels.push(<g key={k} pointerEvents="none">{value(label, w)}</g>);
  }
  sensor?.weights.slice(0, n).forEach((w, i) => {
    if (w === 0) return;
    const q = at(i), a = Math.atan2(q[1] - hub[1], q[0] - hub[0]), end: Pt = [q[0] - (R + 4) * Math.cos(a), q[1] - (R + 4) * Math.sin(a)];
    const shown = pick === null || node === i;
    lines.push(<g key={`s${i}`} opacity={shown ? 0.35 + 0.6 * strength(w) : 0.08}>
      <title>{`From the sensor (${sensor.label}) to neuron ${full(i)}: ${signed(w, 3)}`}</title>
      <path d={`M${hub} L${end}`} stroke={color(w)} strokeWidth={thick(w)} strokeDasharray="5 3" fill="none" />{head(end, a, w)}
    </g>);
    if (node === i || (pick === null && roomy)) labels.push(<g key={`s${i}`} pointerEvents="none">{value([0.4 * hub[0] + 0.6 * end[0], 0.4 * hub[1] + 0.6 * end[1]], w)}</g>);
  });

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', maxWidth: 400, margin: '0 auto' }} role="group" aria-label={`Network graph: ${n} neuron${n === 1 ? '' : 's'} with their biases, and the connections between them`}>
        {lines}
        {sensor && <g opacity={pick === null || node !== null ? 1 : 0.3}>
          <rect x={hub[0] - 33} y={hub[1] - 11} width={66} height={22} rx={6} fill={theme.surface} stroke={theme.text2} />
          <text x={hub[0]} y={hub[1] + 4} textAnchor="middle" fontSize={11} fill={theme.text}>{sensor.label}</text>
        </g>}
        {Array.from({ length: n }, (_, i) => {
          const [x, y] = at(i), b = biases[i] ?? 0, title = name?.(i);
          const toggle = () => setPicked(node === i ? null : { node: i });
          return (
            <g key={i} role="button" tabIndex={0} aria-pressed={node === i} aria-label={`Neuron ${full(i)}, bias ${signed(b, 2)}: show only its connections`} style={{ cursor: 'pointer' }}
              onClick={toggle} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}>
              <circle cx={x} cy={y} r={R} fill={theme.surface} />
              {/* The bias in the same colors as the weights, kept pale so the text on it stays readable */}
              <circle cx={x} cy={y} r={R} fill={divergingColor(theme, b / biasRange)} fillOpacity={0.45} stroke={node === i ? theme.text : theme.text2} strokeWidth={node === i ? 2.5 : 1.25} />
              <text x={x} y={y - 2} textAnchor="middle" fontSize={title ? 11.5 : 13} fontWeight={700} fill={theme.text}>{full(i)}</text>
              <text x={x} y={y + 12} textAnchor="middle" fontSize={11} className="num" fill={theme.text}>{signed(b)}</text>
              {/* The neuron's own color, as in the other views */}
              <circle cx={x + R * 0.76} cy={y - R * 0.76} r={5} fill={neuronColor(theme, i + 1)} stroke={theme.surface} strokeWidth={1.5} />
            </g>
          );
        })}
        {labels}
      </svg>
      <div className="legend small" style={{ marginTop: 4 }}>
        <span className="chip"><span className="swatch" style={{ background: theme.divPos }} />excites (bar, positive)</span>
        <span className="chip"><span className="swatch" style={{ background: theme.divNeg }} />inhibits (circle, negative)</span>
      </div>
      <p className="small muted" style={{ margin: '4px 0 0' }}>
        A thicker line is a stronger weight. The number in each neuron is its bias θ, and its fill has the same colors: red positive, blue negative.
        Choose a neuron to see only its connections with their weights, or a line to change that weight.{sensor && <> Dashed lines carry what is sensed.</>}
      </p>
      {node !== null && <div style={{ marginTop: 6 }}><div className="small secondary">Bias of neuron {full(node)}</div><NumberField label="θ" value={biases[node] ?? 0} min={-biasRange} max={biasRange} step={0.01} onChange={(v) => onBias(node, v)} /></div>}
      {edge !== null && <div style={{ marginTop: 6 }}><div className="small secondary">Weight from neuron {full(Math.floor(edge / n))} to neuron {full(edge % n)}</div><NumberField label="w" value={weights[edge]} min={-range} max={range} step={0.01} onChange={(v) => onWeight(edge, v)} /></div>}
    </div>
  );
}
