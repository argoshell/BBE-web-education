// A card of phase portraits: one to start with, more as the reader adds them, each with its own two or three axes.
// One choice of path coloring applies to all of them, so that the same color means the same thing in every picture:
// the moment, or the neurons making a transition at that moment (after Chiel, Beer and Gallagher 1999, who read a
// walking circuit as groups of neurons that make their transitions together: dynamical modules).

import { useMemo, useState } from 'react';
import type { CircuitView } from '../../sim/agent';
import { maskMembers, shareAtRest, transitionGroups, transitionMask } from '../../sim/analysis/modules';
import type { ChannelSpec, Recording } from '../../sim/core/recording';
import { useCanvas } from '../hooks/useCanvas';
import { fmt, linear } from '../plot';
import { neuronColor, useTheme, withAlpha } from '../theme';
import { PhasePortrait, type PhaseOverlay } from './PhasePortrait';
import { timeColor, type TrajectoryPaint } from './trajectoryPaint';

interface Props {
  rec: Recording;
  channels: ChannelSpec[];
  circuitView: CircuitView | null;
  idx: number;
  window: [number, number];
  /** The first portrait's axes belong to the page (they are part of its address). */
  xKey: string;
  yKey: string;
  onAxes: (x: string, y: string) => void;
  onSeek?: (idx: number) => void;
  overlays?: PhaseOverlay[];
  stanceKey?: string;
  /** Extra controls for the card's heading. */
  head?: React.ReactNode;
}

interface Panel { id: number; x: string; y: string; z: string }
type ColorBy = 'plain' | 'time' | 'moving';
const MAX_PANELS = 9;

export function PhasePortraits({ rec, channels, circuitView, idx, window, xKey, yKey, onAxes, onSeek, overlays, stanceKey, head }: Props) {
  const theme = useTheme();
  const [z0, setZ0] = useState('');
  const [extra, setExtra] = useState<Panel[]>([]);
  const [nextId, setNextId] = useState(1);
  const [colorBy, setColorBy] = useState<ColorBy>('plain');
  const [percent, setPercent] = useState(20);
  // Length of the colored trail behind the current time, as a share of the window
  const [trail, setTrail] = useState(10);

  const n = circuitView?.circuit.size ?? 0;
  const [i0, i1] = window, end = Math.min(i1, rec.t.length - 1);
  const comparing = (overlays?.length ?? 0) > 0;
  const nameOf = (i: number) => (circuitView?.name ? circuitView.name(i) : `neuron ${i + 1}`);
  const colors = useMemo(() => Array.from({ length: n }, (_, i) => {
    const slot = circuitView?.colorSlot ? circuitView.colorSlot(i) : i + 1;
    return slot > 0 ? neuronColor(theme, slot) : theme.text2;
  }), [n, circuitView, theme]);

  // Which outputs are in transition at each sample of the window
  const mask = useMemo(() => {
    if (!circuitView || n === 0 || n > 16) return null;
    const outs = Array.from({ length: n }, (_, i) => rec.channels[circuitView.outputKey(i)]);
    return outs.every(Boolean) ? transitionMask(outs, i0, end, percent / 100) : null;
  }, [rec, circuitView, n, i0, end, percent]);
  const groups = useMemo(() => (mask ? transitionGroups(mask, n) : []), [mask, n]);
  const rest = mask ? shareAtRest(mask) : 0;

  const span = Math.max(2, Math.round(((end - i0) * trail) / 100));
  const by: ColorBy = colorBy === 'moving' && !mask ? 'plain' : colorBy;
  const paint = useMemo((): TrajectoryPaint | null =>
    by === 'time' ? { kind: 'time', now: idx, span } : by === 'moving' && mask ? { kind: 'moving', mask, from: i0, colors } : null,
  [by, mask, i0, colors, idx, span]);

  const panels: Panel[] = [{ id: 0, x: xKey, y: yKey, z: z0 }, ...extra];
  const set = (id: number, change: Partial<Panel>) => {
    if (id === 0) {
      if (change.z !== undefined) setZ0(change.z);
      if (change.x !== undefined || change.y !== undefined) onAxes(change.x ?? xKey, change.y ?? yKey);
    } else setExtra((list) => list.map((p) => (p.id === id ? { ...p, ...change } : p)));
  };
  /** Replace every portrait by the given ones (the first takes the page's axes). */
  const show = (list: Omit<Panel, 'id'>[]) => {
    if (list.length === 0) return;
    onAxes(list[0].x, list[0].y);
    setZ0(list[0].z);
    setExtra(list.slice(1, MAX_PANELS).map((p, k) => ({ ...p, id: nextId + k })));
    setNextId(nextId + list.length);
  };
  const add = () => {
    // The next pair of outputs not yet on show, or a copy of the first portrait
    const outs = circuitView ? Array.from({ length: n }, (_, i) => circuitView.outputKey(i)) : [];
    const shown = new Set(panels.filter((p) => !p.z).map((p) => [p.x, p.y].sort().join()));
    let pick = { x: xKey, y: yKey };
    search: for (let a = 0; a < outs.length; a++)
      for (let b = a + 1; b < outs.length; b++)
        if (!shown.has([outs[a], outs[b]].sort().join())) { pick = { x: outs[a], y: outs[b] }; break search; }
    setExtra((list) => [...list, { id: nextId, ...pick, z: '' }]);
    setNextId(nextId + 1);
  };
  const out = (i: number) => circuitView!.outputKey(i);
  const pairs = n >= 3 && n <= 4 ? Array.from({ length: n }, (_, a) => Array.from({ length: n - a - 1 }, (_, b) => ({ x: out(a), y: out(a + b + 1), z: '' }))).flat() : [];
  // A portrait for each group of two or three neurons that make their transitions together
  const groupPanels = groups.filter((g) => g.length >= 2).map((g) => ({ x: out(g[0]), y: out(g[1]), z: g.length >= 3 ? out(g[2]) : '' }));
  const now = mask ? maskMembers(mask[Math.max(0, Math.min(mask.length - 1, idx - i0))] ?? 0) : [];

  return (
    <div className={panels.length > 1 ? 'card span-all' : 'card'}>
      <div className="card-head">
        <h2>{panels.length > 1 ? 'Phase portraits' : 'Phase portrait'}</h2>
        <div className="spacer" />
        {head}
      </div>
      <div className="inline small" style={{ marginBottom: 8 }}>
        <label className="chip">color the path by
          <select aria-label="Color the path by" value={by} onChange={(e) => setColorBy(e.target.value as ColorBy)}>
            <option value="plain">{stanceKey ? 'stance and swing' : 'nothing'}</option>
            <option value="time">how long ago</option>
            {mask && <option value="moving">neurons in transition</option>}
          </select>
        </label>
        <button className="btn small" onClick={add} disabled={panels.length >= MAX_PANELS}>Add a portrait</button>
        {pairs.length > 0 && <button className="btn small" onClick={() => show(pairs)}>Every pair of outputs</button>}
        {panels.length > 1 && <button className="btn small" onClick={() => setExtra([])}>Back to one</button>}
        {comparing && by !== 'plain' && <span className="muted">Coloring applies when pinned individuals are not shown.</span>}
      </div>

      {by === 'time' && !comparing && (
        <div className="inline small" style={{ marginBottom: 8 }}>
          <span className="chip">
            <span aria-hidden style={{ width: 90, height: 8, borderRadius: 2, background: `linear-gradient(to right, ${timeColor(theme, 0)}, ${timeColor(theme, 1)})` }} />
            <span className="num">{fmt((rec.t[Math.min(end, i0 + span)] - rec.t[i0]), 1)}</span> time units ago to now: the same color is the same moment in every portrait
          </span>
          <label className="chip">length of the trail
            <input type="range" aria-label="Length of the colored trail, as a share of the time window" min={5} max={100} step={5} value={trail}
              onChange={(e) => setTrail(Number(e.target.value))} style={{ width: 90 }} />
          </label>
          <span className="muted">Play or drag the time slider to move it.</span>
        </div>
      )}
      {by === 'moving' && mask && circuitView && (
        <div style={{ marginBottom: 10 }}>
          <TransitionStrip mask={mask} t={rec.t} i0={i0} idx={idx} names={Array.from({ length: n }, (_, i) => nameOf(i))} colors={colors} onSeek={onSeek} />
          {/* The line that changes as time moves keeps to itself, so the text under it never moves */}
          <p className="small muted" style={{ margin: '6px 0 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            In transition now: <b>{now.length ? now.map(nameOf).join(', ') : 'none (a quasistable state)'}</b>
          </p>
          <p className="small muted" style={{ margin: '2px 0 0' }}>
            Groups whose transitions overlap: <b>{groups.length ? groups.map((g) => g.map(nameOf).join(' + ')).join(' · ') : 'none'}</b>.
            {' '}No neuron is in transition for {fmt(100 * rest, 0)}% of this window.
          </p>
          <div className="inline small" style={{ marginTop: 4 }}>
            <label className="chip">in transition: changing faster than
              <input type="range" aria-label="Share of a neuron's fastest change that counts as a transition" min={5} max={50} step={5} value={percent}
                onChange={(e) => setPercent(Number(e.target.value))} style={{ width: 90 }} />
              <span className="num">{percent}%</span> of its fastest
            </label>
            <button className="btn small" disabled={groupPanels.length === 0} onClick={() => show(groupPanels)}
              title="One portrait for each group of two or three neurons that make their transitions together">A portrait for each group</button>
            <span className="muted">Path: a neuron’s color while it is in transition, alternating colors when several are, gray when none is.</span>
          </div>
        </div>
      )}

      <div className="pp-grid">
        {panels.map((p) => (
          <PhasePortrait key={p.id} rec={rec} channels={channels} circuitView={circuitView} idx={idx} window={window}
            xKey={p.x} yKey={p.y} onAxes={(x, y) => set(p.id, { x, y })} zKey={p.z} onZ={(z) => set(p.id, { z })}
            overlays={overlays} stanceKey={stanceKey} paint={paint} compact={panels.length > 1}
            tools={p.id !== 0 && <button className="btn small" aria-label="Remove this portrait" onClick={() => setExtra((list) => list.filter((q) => q.id !== p.id))}>Remove</button>} />
        ))}
      </div>
    </div>
  );
}

const ROW = 15, LABEL = 62, AXIS = 16;

/** One row for each neuron, filled while its output is in transition; the cursor marks the current time. */
function TransitionStrip({ mask, t, i0, idx, names, colors, onSeek }: { mask: Uint16Array; t: Float64Array; i0: number; idx: number; names: string[]; colors: string[]; onSeek?: (idx: number) => void }) {
  const theme = useTheme();
  const n = names.length, height = n * ROW + AXIS;
  const { boxRef, canvasRef, width } = useCanvas(() => height, (ctx, w) => {
    const x = linear(0, Math.max(1, mask.length - 1), LABEL, w - 6);
    ctx.font = '11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const y = i * ROW;
      ctx.fillStyle = theme.surface2;
      ctx.fillRect(LABEL, y + 2, w - 6 - LABEL, ROW - 4);
      ctx.fillStyle = theme.text2;
      ctx.textAlign = 'right';
      ctx.fillText(names[i].length > 9 ? `${names[i].slice(0, 8)}…` : names[i], LABEL - 6, y + ROW / 2);
      ctx.fillStyle = colors[i];
      let a = -1;
      for (let k = 0; k <= mask.length; k++) {
        const on = k < mask.length && (mask[k] >> i) & 1;
        if (on && a < 0) a = k;
        if (!on && a >= 0) { ctx.fillRect(x(a), y + 2, Math.max(1.5, x(k) - x(a)), ROW - 4); a = -1; }
      }
    }
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'left';
    ctx.fillText(`t = ${fmt(t[i0], 1)}`, LABEL, n * ROW + AXIS / 2);
    ctx.textAlign = 'right';
    ctx.fillText(fmt(t[Math.min(t.length - 1, i0 + mask.length - 1)], 1), w - 6, n * ROW + AXIS / 2);
    const cx = x(Math.max(0, Math.min(mask.length - 1, idx - i0)));
    ctx.strokeStyle = withAlpha(theme.text, 0.85);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, n * ROW); ctx.stroke();
  }, [mask, idx, i0, names.join(), colors, theme]);
  const seek = (clientX: number, el: HTMLCanvasElement) => {
    if (!onSeek) return;
    const r = el.getBoundingClientRect(), x = linear(0, Math.max(1, mask.length - 1), LABEL, width - 6);
    onSeek(i0 + Math.max(0, Math.min(mask.length - 1, Math.round(x.invert(clientX - r.left)))));
  };
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label="When each neuron's output is in transition, over the time window"
        style={{ cursor: onSeek ? 'pointer' : undefined, touchAction: 'pan-y' }}
        onPointerDown={(e) => { if (onSeek) { e.currentTarget.setPointerCapture(e.pointerId); seek(e.clientX, e.currentTarget); } }}
        onPointerMove={(e) => { if (e.buttons & 1 || e.pointerType === 'touch') { if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e.clientX, e.currentTarget); } }} />
    </div>
  );
}
