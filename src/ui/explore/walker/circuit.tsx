// A live diagram of a walker's nervous system: the leg-angle sensor, the neurons and their connections, and the
// leg's effectors (foot, push the leg back, swing it forward). The mapping from motor neurons to effectors follows
// LeggedAgent.cpp: Step (neuron 1 foot, 2 push back, 3 swing forward), Step2 (1 foot and push, 2 swing) and Step1
// (one neuron: above 0.5 the foot is down and the push grows toward 1; below, the foot is up and the swing grows
// toward 0).

import { useState } from 'react';
import type { WalkerParams } from '../../../sim/agents/legged/walker';
import { neuronColor, useTheme, withAlpha } from '../../theme';
import type { LiveWalker } from './useLiveWalker';

const W = 360, R = 17;
type Pt = [number, number];

/** Neuron positions: motor neurons along the bottom (in effector order), interneurons on top. */
function layout(n: number, cy: number): Pt[] {
  if (n === 1) return [[W / 2, cy]];
  if (n === 2) return [[W / 2 - 70, cy], [W / 2 + 70, cy]];
  const r = n === 3 ? 58 : 66;
  const deg = n === 3 ? [210, 90, 330] : Array.from({ length: n }, (_, k) => 162 - (360 / n) * k);
  return deg.map((d) => [W / 2 + r * Math.cos((d * Math.PI) / 180), cy + r * Math.sin((d * Math.PI) / 180)]);
}

/** Which effectors each motor neuron drives. */
function effectorMap(kind: WalkerParams['controller'], n: number): { from: number; to: 0 | 1 | 2 }[] {
  if (kind === 'two') return [{ from: 0, to: 0 }, { from: 0, to: 1 }, { from: 1, to: 2 }];
  if (kind === 'one' || n < 3) return [];
  return [{ from: 0, to: 0 }, { from: 1, to: 1 }, { from: 2, to: 2 }];
}

function roleOf(kind: WalkerParams['controller'], i: number): string {
  if (kind === 'one') return 'everything';
  if (kind === 'two') return i === 0 ? 'foot + push' : 'swing';
  return ['foot', 'push', 'swing'][i] ?? 'inter';
}

export function WalkerCircuit({ params, walker }: { params: WalkerParams; walker: LiveWalker }) {
  const theme = useTheme();
  const [focus, setFocus] = useState<number | null>(null);
  const c = params.circuit, n = c.size, kind = params.controller;
  const hasSensor = kind === 'one' || kind === 'sensor';
  const cut = !!params.sensorCut;
  const sensorW = kind === 'one' ? [5] : params.sensorWeights;
  const top = hasSensor ? 58 : 8;
  const cy = top + (n >= 3 ? 92 : 50);
  const pos = layout(n, cy);
  const ringBottom = Math.max(...pos.map((p) => p[1])) + R;
  const effY = ringBottom + (n === 2 ? 56 : 44);
  const H = kind === 'one' ? cy + R + 128 : effY + 46;
  const center: Pt = [W / 2, cy];
  const f = focus !== null && focus < n ? focus : null;
  const dense = n >= 3;
  const lit = (a: number, b: number) => f === null || a === f || b === f;
  const edgeOpacity = (a: number, b: number) => (f === null ? (dense ? 0.5 : 0.85) : lit(a, b) ? 0.95 : 0.07);
  const showBadge = (a: number, b: number) => (f === null ? !dense : lit(a, b));
  const stroke = (w: number) => Math.min(4.5, 0.8 + Math.abs(w) * 0.22);
  const ink = theme.text2;
  const col = (i: number) => neuronColor(theme, i + 1);
  const o = walker.outputs, sn = walker.snapshot;

  // A short bar excites, a filled circle inhibits, as Chiel, Beer and Gallagher (1999) draw it
  const head = (x: number, y: number, ang: number, w: number, color: string) => w < 0
    ? <circle cx={x} cy={y} r={4} fill={color} />
    : <path d={`M${x + 6 * Math.sin(ang)},${y - 6 * Math.cos(ang)} L${x - 6 * Math.sin(ang)},${y + 6 * Math.cos(ang)}`} stroke={color} strokeWidth={4} />;
  const badge = (x: number, y: number, w: number, color: string) => (
    <g>
      <circle cx={x} cy={y} r={6} fill={theme.surface} stroke={color} strokeWidth={1.2} />
      <path d={w >= 0 ? `M${x - 3.2},${y} h6.4 M${x},${y - 3.2} v6.4` : `M${x - 3.2},${y} h6.4`} stroke={color} strokeWidth={1.5} />
    </g>
  );
  const arrowHead = (x: number, y: number, ang: number, color: string) =>
    <path d={`M${x},${y} l${-8 * Math.cos(ang - 0.45)},${-8 * Math.sin(ang - 0.45)} M${x},${y} l${-8 * Math.cos(ang + 0.45)},${-8 * Math.sin(ang + 0.45)}`} stroke={color} strokeWidth={1.8} fill="none" />;

  // Neuron-to-neuron connections: curved so that i->j and j->i don't overlap; self-loops point away from the center
  const edges: React.ReactNode[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const w = c.weights[i * n + j];
    if (Math.abs(w) < 1e-9) continue;
    const color = col(i), op = edgeOpacity(i, j);
    const [x1, y1] = pos[i];
    if (i === j) {
      // Away from the center; the lone neuron's loop goes to the side (the sensor comes in from above), and loops
      // that would point down into the effector arrows are turned to the side
      let out = n === 1 ? 0 : n === 2 ? -Math.PI / 2 : Math.atan2(y1 - center[1], x1 - center[0]);
      if (Math.sin(out) > 0.7) out = x1 < center[0] - 1 ? Math.PI - 0.35 : 0.35;
      const at = (a: number, r: number): Pt => [x1 + r * Math.cos(a), y1 + r * Math.sin(a)];
      const [sx, sy] = at(out - 0.45, R + 1), [ex, ey] = at(out + 0.45, R + 5);
      const [c1x, c1y] = at(out - 0.6, R + 34), [c2x, c2y] = at(out + 0.6, R + 34);
      const bx = 0.125 * sx + 0.375 * c1x + 0.375 * c2x + 0.125 * ex, by = 0.125 * sy + 0.375 * c1y + 0.375 * c2y + 0.125 * ey;
      edges.push(<g key={`e${i}-${j}`} opacity={op}><path d={`M${sx},${sy} C${c1x},${c1y} ${c2x},${c2y} ${ex},${ey}`} fill="none" stroke={color} strokeWidth={stroke(w)} />{head(ex, ey, Math.atan2(ey - c2y, ex - c2x), w, color)}{showBadge(i, j) && badge(bx, by, w, color)}</g>);
      continue;
    }
    const [x2, y2] = pos[j];
    const d = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / d, ny = (x2 - x1) / d;
    const bend = n === 2 ? 30 : 0.16 * d;
    const mx = (x1 + x2) / 2 + nx * bend, my = (y1 + y2) / 2 + ny * bend;
    const onCircle = (px: number, py: number, r: number): Pt => { const k = Math.hypot(mx - px, my - py); return [px + (r * (mx - px)) / k, py + (r * (my - py)) / k]; };
    const [sx, sy] = onCircle(x1, y1, R + 1), [ex, ey] = onCircle(x2, y2, R + 5);
    const bx = 0.25 * sx + 0.5 * mx + 0.25 * ex, by = 0.25 * sy + 0.5 * my + 0.25 * ey;
    edges.push(<g key={`e${i}-${j}`} opacity={op}><path d={`M${sx},${sy} Q${mx},${my} ${ex},${ey}`} fill="none" stroke={color} strokeWidth={stroke(w)} />{head(ex, ey, Math.atan2(ey - my, ex - mx), w, color)}{showBadge(i, j) && badge(bx, by, w, color)}</g>);
  }

  // Sensor: one box on top, fanning out to the neurons it feeds (weight s_i)
  const sensorBox = hasSensor && (() => {
    const bx = W / 2, by = 24, deg = (sn.angle * 180) / Math.PI;
    return (
      <g>
        {sensorW.map((w, i) => {
          if (Math.abs(w) < 1e-9 || i >= n) return null;
          const [x, y] = pos[i];
          const a = Math.atan2(y - by - 14, x - bx), ex = x - (R + 3) * Math.cos(a), ey = y - (R + 3) * Math.sin(a);
          const op = cut ? 0.25 : f === null ? (dense ? 0.55 : 0.9) : f === i ? 0.95 : 0.07;
          return <g key={`s${i}`} opacity={op}><line x1={bx} y1={by + 14} x2={ex} y2={ey} stroke={ink} strokeWidth={stroke(w)} strokeDasharray={cut ? '4 4' : undefined} />{arrowHead(ex, ey, a, ink)}
            {!cut && (f === null ? !dense || n === 3 : f === i) && badge(bx + 0.55 * (ex - bx), by + 14 + 0.55 * (ey - by - 14), w, ink)}</g>;
        })}
        <rect x={bx - 80} y={by - 16} width={160} height={30} rx={8} fill={theme.surface} stroke={ink} strokeWidth={1.4} strokeDasharray={cut ? '5 4' : undefined} />
        <text x={bx} y={by + 4} textAnchor="middle" fontSize={12.5} fill={cut ? theme.muted : theme.text}>
          {cut ? 'leg-angle sensor: cut' : <>leg angle <tspan className="num" fontWeight={600}>{deg >= 0 ? '+' : '−'}{Math.abs(deg).toFixed(0)}°</tspan></>}
        </text>
      </g>
    );
  })();

  // Effectors (all walkers but the one-neuron walker)
  const effX = [W / 2 - 118, W / 2, W / 2 + 118];
  const effectors = kind !== 'one' && (
    <g>
      {effectorMap(kind, n).map(({ from, to }) => {
        const [x, y] = pos[from], tx = effX[to], ty = effY - 15;
        const a = Math.atan2(ty - y, tx - x), sx = x + (R + 1) * Math.cos(a), sy = y + (R + 1) * Math.sin(a);
        return <g key={`m${from}-${to}`} opacity={f === null || f === from ? 0.9 : 0.15}><line x1={sx} y1={sy} x2={tx} y2={ty} stroke={col(from)} strokeWidth={2} />{arrowHead(tx, ty, a, col(from))}</g>;
      })}
      {[
        { label: 'foot', value: sn.down ? 1 : 0, text: sn.down ? 'down' : 'up' },
        { label: 'push leg back', value: sn.push, text: `${Math.round(100 * sn.push)}%` },
        { label: 'swing leg forward', value: sn.swing, text: `${Math.round(100 * sn.swing)}%` },
      ].map((e, k) => (
        <g key={e.label}>
          <rect x={effX[k] - 55} y={effY - 15} width={110} height={42} rx={7} fill={theme.surface2} stroke={theme.axis} />
          <text x={effX[k]} y={effY} textAnchor="middle" fontSize={11.5} fill={theme.text}>{e.label}</text>
          <rect x={effX[k] - 48} y={effY + 9} width={62} height={7} rx={2} fill={withAlpha(theme.text2, 0.15)} />
          <rect x={effX[k] - 48} y={effY + 9} width={62 * Math.max(0, Math.min(1, e.value))} height={7} rx={2} fill={theme.text2} />
          <text x={effX[k] + 48} y={effY + 16} textAnchor="end" fontSize={11} fontWeight={600} fill={theme.text} className="num">{e.text}</text>
        </g>
      ))}
    </g>
  );

  // The one-neuron walker: its output is the whole motor command, read off this strip
  const strip = kind === 'one' && (() => {
    const x0 = 30, x1 = W - 30, y0 = cy + R + 40, hgt = 46, xm = (x0 + x1) / 2;
    const X = (v: number) => x0 + (x1 - x0) * v, v = Math.max(0, Math.min(1, o[0] ?? 0));
    const up = withAlpha(theme.text2, 0.12), down = withAlpha(col(0), 0.18);
    return (
      <g>
        <line x1={pos[0][0]} y1={pos[0][1] + R + 1} x2={X(v)} y2={y0 - 4} stroke={col(0)} strokeWidth={2} />
        {arrowHead(X(v), y0 - 4, Math.atan2(y0 - 4 - pos[0][1] - R, X(v) - pos[0][0]), col(0))}
        <rect x={x0} y={y0} width={xm - x0} height={hgt} fill={up} />
        <rect x={xm} y={y0} width={x1 - xm} height={hgt} fill={down} />
        {/* Force wedges: swing grows toward 0, push grows toward 1 */}
        <path d={`M${x0},${y0 + hgt} L${xm},${y0 + hgt} L${x0},${y0 + hgt - 18} z`} fill={withAlpha(theme.text2, 0.35)} />
        <path d={`M${xm},${y0 + hgt} L${x1},${y0 + hgt} L${x1},${y0 + hgt - 18} z`} fill={withAlpha(col(0), 0.55)} />
        <text x={(x0 + xm) / 2} y={y0 + 15} textAnchor="middle" fontSize={11.5} fill={theme.text}>foot up</text>
        <text x={(x0 + xm) / 2} y={y0 + 28} textAnchor="middle" fontSize={10.5} fill={theme.text2}>swing leg forward</text>
        <text x={(xm + x1) / 2} y={y0 + 15} textAnchor="middle" fontSize={11.5} fill={theme.text}>foot down</text>
        <text x={(xm + x1) / 2} y={y0 + 28} textAnchor="middle" fontSize={10.5} fill={theme.text2}>push leg back</text>
        <line x1={xm} y1={y0 - 2} x2={xm} y2={y0 + hgt + 2} stroke={theme.axis} strokeWidth={1.5} />
        {[0, 0.5, 1].map((t) => <text key={t} x={X(t)} y={y0 + hgt + 14} textAnchor="middle" fontSize={10.5} fill={theme.muted} className="num">{t}</text>)}
        <text x={xm} y={y0 + hgt + 30} textAnchor="middle" fontSize={11} fill={theme.muted}>neuron output (force grows toward each end)</text>
        <line x1={X(v)} y1={y0 - 3} x2={X(v)} y2={y0 + hgt + 3} stroke={theme.text} strokeWidth={2.5} />
      </g>
    );
  })();

  return (
    <svg className="xp-wcirc" viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 440, display: 'block', margin: '0 auto' }} role="group"
      aria-label={`Nervous system of the ${n}-neuron walker${hasSensor ? (cut ? ' with its sensor cut' : ' with a leg-angle sensor') : ''}, with live neuron outputs and leg effectors`}>
      {sensorBox}
      {edges}
      {effectors}
      {strip}
      {pos.map(([x, y], i) => {
        const out = Math.max(0, Math.min(1, o[i] ?? 0));
        const dim = f !== null && f !== i && !(c.weights[f * n + i] || c.weights[i * n + f]);
        const role = roleOf(kind, i);
        const outward = n >= 3 ? Math.atan2(y - center[1], x - center[0]) : Math.PI / 2;
        // Beside the neuron, away from the center (its self-loop points outward and up)
        const lx = n >= 3 ? x + Math.sign(Math.cos(outward)) * (R + 22) : x, ly = n >= 3 ? y + 4 : y + R + 15;
        return (
          <g key={i} onClick={() => setFocus(focus === i ? null : i)} style={{ cursor: 'pointer' }} opacity={dim ? 0.35 : 1}
            role="button" tabIndex={0} aria-pressed={focus === i} aria-label={`Neuron ${i + 1} (${role}), output ${out.toFixed(2)}. ${focus === i ? 'Show all connections' : 'Show only its connections'}`}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFocus(focus === i ? null : i); } }}>
            <circle cx={x} cy={y} r={R + 6} fill="transparent" />
            <circle cx={x} cy={y} r={R} fill={withAlpha(col(i), 0.08 + 0.92 * out)} stroke={col(i)} strokeWidth={focus === i ? 3.5 : 2} />
            <text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill={out > 0.55 ? theme.surface : theme.text}>{i + 1}</text>
            {n >= 3 && i >= 3 && <text x={lx} y={ly} textAnchor="middle" fontSize={10.5} fill={theme.muted}>{role}</text>}
          </g>
        );
      })}
    </svg>
  );
}
