// Dynamical modules, after Chiel, Beer and Gallagher (1999): when each neuron's output is in transition, which
// neurons make their transitions together, each such group on its own (its steady states with the rest of the circuit
// held where it is), and one cycle told as a chain: which group's switch took away the steady state another was
// sitting on. For an agent driven by what it senses (the visual lab) the same card reads one trial: only the neurons
// behind the sensors, all of them as one group if asked, and every transition of the trial in place of one cycle.

import { useMemo, useState } from 'react';
import type { CircuitView } from '../../sim/agent';
import {
  keepNeurons, maskMembers, outsideInput, shareAtRest, ssioCurve, transitionGroups, transitionMask,
  type ModuleSteady, type StoryStep, type TransitionEvent,
} from '../../sim/analysis/modules';
import type { Recording } from '../../sim/core/recording';
import { useCanvas } from '../hooks/useCanvas';
import { useJob } from '../hooks/useJob';
import { drawXAxis, drawYTicks, fmt, linear, niceTicks, padExtent } from '../plot';
import { neuronColor, useTheme, withAlpha } from '../theme';
import { Busy, Stale } from './Busy';

interface Props {
  rec: Recording;
  circuitView: CircuitView;
  idx: number;
  window: [number, number];
  onSeek: (idx: number) => void;
  /** An output is in transition while it changes faster than this share (in percent) of its fastest change. */
  percent: number;
  onPercent: (p: number) => void;
  /** Read only these neurons (default: all); the others, sensory neurons say, count as outside every group. */
  neurons?: number[];
  /** The run does not repeat (one trial): explain every transition in the window, not one cycle. */
  once?: boolean;
  /** Start with all the neurons taken as one group. */
  whole?: boolean;
  /** What changes a group's input when no other group is switching, in a few words. */
  outside?: string;
}

const EVERY: number[] = [];
const sameGroups = (a: number[][], b: number[][]) => a.length === b.length && a.every((g, k) => g.join() === b[k].join());

export function ModulesCard({ rec, circuitView, idx, window: [i0, i1], onSeek, percent, onPercent, neurons = EVERY, once = false, whole: wholeFirst = false,
  outside = 'the body through a sensor, or a neuron drifting slowly' }: Props) {
  const theme = useTheme();
  const c = circuitView.circuit, n = c.size, end = Math.min(i1, rec.t.length - 1);
  const nameOf = (i: number) => (circuitView.name ? circuitView.name(i) : `neuron ${i + 1}`);
  const names = Array.from({ length: n }, (_, i) => nameOf(i));
  const colors = useMemo(() => Array.from({ length: n }, (_, i) => {
    const slot = circuitView.colorSlot ? circuitView.colorSlot(i) : i + 1;
    return slot > 0 ? neuronColor(theme, slot) : theme.text2;
  }), [n, circuitView, theme]);

  const outs = useMemo(() => Array.from({ length: n }, (_, i) => rec.channels[circuitView.outputKey(i)]), [rec, circuitView, n]);
  const ins = useMemo(() => Array.from({ length: n }, (_, i) => rec.channels[circuitView.inputKey(i)]), [rec, circuitView, n]);
  const ok = n > 0 && n <= 16 && outs.every(Boolean);
  const [whole, setWhole] = useState(wholeFirst);
  // The neurons read, lowest first: a row of the strip each
  const rows = useMemo(() => (neurons.length ? [...neurons].sort((a, b) => a - b) : Array.from({ length: n }, (_, i) => i)), [neurons, n]);
  const maskAt = (p: number) => { const m = transitionMask(outs, i0, end, p / 100); return neurons.length ? keepNeurons(m, neurons) : m; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mask = useMemo(() => (ok ? maskAt(percent) : new Uint16Array(0)), [ok, outs, i0, end, percent, neurons]);
  const found = useMemo(() => transitionGroups(mask, n), [mask, n]);
  const groups = useMemo(() => (whole ? [rows] : found), [whole, rows, found]);
  // Groups that are real should not move with the threshold: the same reading at half and at one and a half times it
  const lo = Math.max(5, Math.round(percent / 2)), hi = Math.min(50, Math.round(percent * 1.5));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const [atLo, atHi] = useMemo(() => (ok ? [transitionGroups(maskAt(lo), n), transitionGroups(maskAt(hi), n)] : [[], []]), [ok, outs, i0, end, lo, hi, neurons, n]);
  const args = useMemo(() => (ok ? { circuit: c, outs, ins, i0, i1: end, frac: percent / 100, neurons: neurons.length ? neurons : undefined, whole, once } : null),
    [ok, c, outs, ins, i0, end, percent, neurons, whole, once]);
  const job = useJob('modules.read', args);
  // Drawn only for the groups it was computed for (a moment behind the slider otherwise)
  const read = job.value && sameGroups(job.value.groups, groups) ? job.value : null;
  const listGroups = (gs: number[][]) => (gs.length ? gs.map((g) => g.map(nameOf).join(' + ')).join(' · ') : 'none');
  const now = maskMembers(mask[Math.max(0, Math.min(mask.length - 1, idx - i0))] ?? 0);
  const t = (k: number) => fmt(rec.t[k], 1);
  const list = (who: number[]) => who.map(nameOf).join(who.length === 2 ? ' and ' : ', ');
  const say = (e: TransitionEvent) => [e.on.length ? `${list(e.on)} ${e.on.length > 1 ? 'turn' : 'turns'} on` : '', e.off.length ? `${list(e.off)} ${e.off.length > 1 ? 'turn' : 'turns'} off` : ''].filter(Boolean).join('; ');
  const said = (e: TransitionEvent) => [e.on.length ? `${list(e.on)} turned on` : '', e.off.length ? `${list(e.off)} turned off` : ''].filter(Boolean).join(' and ');

  if (!ok) return null;
  return (
    <div className="card" id="modules-card">
      <div className="card-head">
        <h2>Dynamical modules</h2>
        <span className="muted small">which neurons switch together, and what makes each group switch</span>
        <div className="spacer" />
        <Busy pending={job.pending} ms={job.ms} />
      </div>

      <h3 style={{ marginBottom: 4 }}>When each neuron is in transition</h3>
      <TransitionStrip mask={mask} rows={rows} t={rec.t} i0={i0} idx={idx} names={names} colors={colors} onSeek={onSeek} />
      {/* The line that changes as time moves keeps to itself, so the text under it never moves */}
      <p className="small muted" style={{ margin: '6px 0 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        In transition now: <b>{now.length ? now.map(nameOf).join(', ') : 'none (a quasistable state)'}</b>
      </p>
      <p className="small muted" style={{ margin: '2px 0 0' }}>
        Groups whose transitions overlap: <b>{listGroups(found)}</b>.
        {' '}{sameGroups(atLo, found) && sameGroups(atHi, found)
          ? <>The same at {lo}% and at {hi}%: they do not hang on the threshold.</>
          : <>They move with the threshold (at {lo}%: {listGroups(atLo)}; at {hi}%: {listGroups(atHi)}), so read them with care.</>}
        {' '}No neuron is in transition for {fmt(100 * shareAtRest(mask), 0)}% of this window.
      </p>
      <div className="inline small" style={{ marginTop: 4 }}>
        <label className="chip">in transition: changing faster than
          <input type="range" aria-label="Share of a neuron's fastest change that counts as a transition" min={5} max={50} step={5} value={percent}
            onChange={(e) => onPercent(Number(e.target.value))} style={{ width: 90 }} />
          <span className="num">{percent}%</span> of its fastest
        </label>
        <span className="muted">Click the strip to go to a moment.</span>
      </div>

      <h3 style={{ margin: '14px 0 2px' }}>{whole ? 'All of them as one group' : 'Each group on its own'}</h3>
      <p className="small muted" style={{ margin: '0 0 6px' }}>
        Everything a group receives from outside at a moment ({whole ? 'what is sensed' : 'from the rest of the circuit and from the senses'}) is treated as a fixed, constant input. The dots above that moment are the group’s
        steady states: the outputs that would stay as they are if that input never changed. Bold dots are stable (the group settles there), faint dots unstable (it moves away).
        The colored line is what the neuron really did. A switch begins when the input has changed so much that the bold dot the line was resting on no longer exists.
      </p>
      <div className="inline small" style={{ marginBottom: 8 }}>
        <label className="chip"><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} />take all of them as one group</label>
        {whole && <span className="muted">Where the line is away from the bold dots, the circuit has not yet reached the steady state for its input at that moment.</span>}
      </div>
      <Stale pending={job.pending}>
        <div className="pp-grid">
          {groups.map((g, k) => (
            <div key={g.join()}>
              <div className="small" style={{ fontWeight: 600, marginBottom: 4 }}>{g.map(nameOf).join(' + ')}</div>
              <SteadyStrip rec={rec} steady={read?.steady[k] ?? null} events={read?.events.filter((e) => e.group === k) ?? []} members={g}
                outs={outs} i0={i0} end={end} idx={idx} names={names} colors={colors} onSeek={onSeek} />
              {g.length === 1 && <InputOutputPlane circuitView={circuitView} neuron={g[0]} outs={outs} ins={ins} i0={i0} end={end} idx={idx} color={colors[g[0]]} name={names[g[0]]} />}
              {g.length === 2 && <p className="small muted" style={{ margin: '4px 0 0' }}>
                For this pair at one moment, see its plane in Phase portraits: where the two nullclines cross are these steady states.
              </p>}
            </div>
          ))}
        </div>
      </Stale>

      {/* Closed until asked for: working the chain out from the pictures first is the exercise */}
      <details style={{ marginTop: 14 }}>
      <summary><h3 style={{ display: 'inline' }}>{once ? 'This trial, step by step' : 'One cycle, step by step'}</h3> <span className="muted small">{once ? 'what switched when, and what took its steady state away' : 'which switch took away whose steady state'}</span></summary>
      <Stale pending={job.pending}>
        {read && read.story.length > 0 && groups.length === 1 && (
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            Taken as one group, nothing inside it sets a step off. Each begins when the steady state the group was resting in is taken away from outside: {outside}.
          </p>
        )}
        {read && read.story.length > 0 ? (
          <ol className="small" style={{ margin: '4px 0 0', paddingLeft: 22 }}>
            {read.story.map((e: StoryStep) => (
              <li key={e.start} style={{ marginBottom: 5 }}>
                <button className="btn small" onClick={() => onSeek(e.start)} aria-label={`Go to t = ${t(e.start)}`}>t = {t(e.start)}</button>{' '}
                <b>{say(e)}</b>.{' '}
                {e.lost === null
                  ? 'It followed its steady state as that moved: a graded change, not a switch.'
                  : groups.length === 1
                    ? <>Its steady state was gone by t = {t(e.lost)}{e.start > e.lost ? <>, {fmt(rec.t[e.start] - rec.t[e.lost], 1)} before it began to move</> : null}; it reached the new one at t = {t(e.end)}.</>
                    : <>The steady state it was resting in was gone by t = {t(e.lost)}
                      {e.cause !== null && read.story[e.cause]
                        ? <>, as {said(read.story[e.cause])} (step {e.cause + 1})</>
                        : <>; no other group was switching then, so its input changed some other way: {outside}</>}
                      . It began to move {fmt(rec.t[e.start] - rec.t[e.lost], 1)} later and arrived at t = {t(e.end)}.</>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            {!read ? 'Working it out…' : once ? 'No neuron makes a transition in this window.'
              : 'No repeating chain of transitions in this window. Widen the time window to hold two full cycles, or try a circuit that settles into a rhythm.'}
          </p>
        )}
      </Stale>
      </details>
    </div>
  );
}

const ROW = 15, LABEL = 62, AXIS = 16;

/** One row for each neuron, filled while its output is in transition; the cursor marks the current time. */
function TransitionStrip({ mask, rows, t, i0, idx, names, colors, onSeek }: { mask: Uint16Array; rows: number[]; t: Float64Array; i0: number; idx: number; names: string[]; colors: string[]; onSeek: (idx: number) => void }) {
  const theme = useTheme();
  const n = rows.length, height = n * ROW + AXIS;
  const { boxRef, canvasRef, width } = useCanvas(() => height, (ctx, w) => {
    const x = linear(0, Math.max(1, mask.length - 1), LABEL, w - 6);
    ctx.font = '11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < n; r++) {
      const i = rows[r], y = r * ROW;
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
  }, [mask, rows, idx, i0, names.join(), colors, theme]);
  const seek = (clientX: number, el: HTMLCanvasElement) => {
    const r = el.getBoundingClientRect(), x = linear(0, Math.max(1, mask.length - 1), LABEL, width - 6);
    onSeek(i0 + Math.max(0, Math.min(mask.length - 1, Math.round(x.invert(clientX - r.left)))));
  };
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label="When each neuron's output is in transition, over the time window"
        style={{ cursor: 'pointer', touchAction: 'pan-y' }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e.clientX, e.currentTarget); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e.clientX, e.currentTarget); }} />
    </div>
  );
}

const SROW = 62, SPAD = { l: 44, r: 6, b: 16 };

/** A group's steady states through time (dots) under what its neurons did (lines), one row for each neuron. */
function SteadyStrip({ rec, steady, events, members, outs, i0, end, idx, names, colors, onSeek }: {
  rec: Recording; steady: ModuleSteady | null; events: TransitionEvent[]; members: number[]; outs: Float64Array[]; i0: number; end: number; idx: number;
  names: string[]; colors: string[]; onSeek: (idx: number) => void;
}) {
  const theme = useTheme();
  const height = members.length * SROW + SPAD.b;
  const { boxRef, canvasRef, width } = useCanvas(() => height, (ctx, w) => {
    const x = linear(i0, Math.max(i0 + 1, end), SPAD.l, w - SPAD.r);
    ctx.font = '11px system-ui, sans-serif';
    members.forEach((i, row) => {
      const top = row * SROW + 4, bottom = (row + 1) * SROW - 6, y = linear(0, 1, bottom, top);
      ctx.fillStyle = theme.surface2;
      ctx.fillRect(SPAD.l, top - 3, w - SPAD.l - SPAD.r, bottom - top + 6);
      // The group's transitions, shaded
      ctx.fillStyle = withAlpha(colors[i], 0.14);
      for (const e of events) ctx.fillRect(x(e.start), top - 3, Math.max(1, x(e.end) - x(e.start)), bottom - top + 6);
      ctx.fillStyle = theme.text2; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(names[i].length > 6 ? `${names[i].slice(0, 5)}…` : names[i], SPAD.l - 14, (top + bottom) / 2);
      ctx.fillStyle = theme.muted;
      ctx.fillText('1', SPAD.l - 3, top + 2); ctx.fillText('0', SPAD.l - 3, bottom - 2);
      if (steady) {
        const q = steady.members.indexOf(i);
        for (const stable of [false, true]) {
          ctx.fillStyle = stable ? theme.text : withAlpha(theme.muted, 0.6);
          const r = stable ? 1.7 : 1.2;
          steady.samples.forEach((k, s) => {
            for (const p of steady.points[s]) if (p.stable === stable) { ctx.beginPath(); ctx.arc(x(k), y(p.outputs[q]), r, 0, 2 * Math.PI); ctx.fill(); }
          });
        }
      }
      // What the neuron did
      const stride = Math.max(1, Math.floor((end - i0) / 3000));
      ctx.strokeStyle = colors[i]; ctx.lineWidth = 1.75; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let k = i0; k <= end; k += stride) (k === i0 ? ctx.moveTo : ctx.lineTo).call(ctx, x(k), y(outs[i][k]));
      ctx.stroke();
    });
    const bottom = members.length * SROW;
    ctx.fillStyle = theme.muted; ctx.textBaseline = 'middle';
    ctx.textAlign = 'left'; ctx.fillText(`t = ${fmt(rec.t[i0], 1)}`, SPAD.l, bottom + SPAD.b / 2);
    ctx.textAlign = 'right'; ctx.fillText(fmt(rec.t[end], 1), w - SPAD.r, bottom + SPAD.b / 2);
    const cx = x(Math.max(i0, Math.min(end, idx)));
    ctx.strokeStyle = withAlpha(theme.text, 0.85); ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, bottom - 3); ctx.stroke();
  }, [rec, steady, events, members.join(), outs, i0, end, idx, names.join(), colors, theme]);
  const seek = (clientX: number, el: HTMLCanvasElement) => {
    const r = el.getBoundingClientRect(), x = linear(i0, Math.max(i0 + 1, end), SPAD.l, width - SPAD.r);
    onSeek(Math.max(i0, Math.min(end, Math.round(x.invert(clientX - r.left)))));
  };
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img"
        aria-label={`Steady states of ${members.map((i) => names[i]).join(' and ')} through time, with the input from outside held constant at its value at each moment, and their actual outputs`}
        style={{ cursor: 'pointer', touchAction: 'pan-y' }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e.clientX, e.currentTarget); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e.clientX, e.currentTarget); }} />
    </div>
  );
}

const PPAD = { l: 44, r: 10, t: 8, b: 34 };

/** One neuron's output against its net input from everything else, over the curve of outputs it would settle to
 *  for each input (after Figure 4C of the paper). A dot for every sample: crowded dots are slow going. */
function InputOutputPlane({ circuitView, neuron, outs, ins, i0, end, idx, color, name }: {
  circuitView: CircuitView; neuron: number; outs: Float64Array[]; ins: (Float64Array | undefined)[]; i0: number; end: number; idx: number; color: string; name: string;
}) {
  const theme = useTheme();
  const c = circuitView.circuit;
  const net = useMemo(() => {
    const v = new Float64Array(Math.max(0, end - i0 + 1)), o = new Array<number>(c.size), ext = new Array<number>(c.size);
    for (let k = i0; k <= end; k++) {
      for (let j = 0; j < c.size; j++) { o[j] = outs[j][k]; ext[j] = ins[j]?.[k] ?? 0; }
      v[k - i0] = outsideInput(c, [neuron], o, ext, neuron);
    }
    return v;
  }, [c, neuron, outs, ins, i0, end]);
  const curve = useMemo(() => ssioCurve(c, neuron), [c, neuron]);
  const fold = useMemo(() => { const u = curve.filter((p) => !p.stable).map((p) => p.input); return u.length ? [Math.min(...u), Math.max(...u)] as const : null; }, [curve]);
  const range = useMemo((): [number, number] => {
    let lo = Infinity, hi = -Infinity;
    for (const v of net) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (fold) { lo = Math.min(lo, fold[0]); hi = Math.max(hi, fold[1]); }
    return hi > lo ? padExtent([lo, hi], 0.12) : [lo - 1, hi + 1];
  }, [net, fold]);
  const { boxRef, canvasRef } = useCanvas(210, (ctx, w, h) => {
    const x = linear(range[0], range[1], PPAD.l, w - PPAD.r), y = linear(-0.04, 1.04, h - PPAD.b, PPAD.t);
    ctx.fillStyle = theme.surface2;
    ctx.fillRect(PPAD.l, PPAD.t, w - PPAD.l - PPAD.r, h - PPAD.t - PPAD.b);
    drawYTicks(ctx, y, PPAD.l - 4, [0, 0.5, 1], theme.grid, theme.muted, PPAD.l, w - PPAD.r);
    drawXAxis(ctx, x, h - PPAD.b, PPAD.l, w - PPAD.r, niceTicks(range[0], range[1], 5), theme.axis, theme.muted, `net input to ${name}`);
    ctx.save();
    ctx.beginPath(); ctx.rect(PPAD.l, PPAD.t, w - PPAD.l - PPAD.r, h - PPAD.t - PPAD.b); ctx.clip();
    // Edges of the fold
    if (fold) {
      ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
      for (const f of fold) { ctx.beginPath(); ctx.moveTo(x(f), PPAD.t); ctx.lineTo(x(f), h - PPAD.b); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    // The steady-state curve: stable parts solid, the unstable part dashed
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 2;
    for (const stable of [true, false]) {
      ctx.setLineDash(stable ? [] : [4, 3]);
      ctx.beginPath();
      let pen = false;
      for (const p of curve) {
        if (p.stable !== stable) { pen = false; continue; }
        if (pen) ctx.lineTo(x(p.input), y(p.output)); else ctx.moveTo(x(p.input), y(p.output));
        pen = true;
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // The neuron, sample by sample
    ctx.fillStyle = withAlpha(color, 0.75);
    for (let k = 0; k < net.length; k++) { ctx.beginPath(); ctx.arc(x(net[k]), y(outs[neuron][i0 + k]), 1.6, 0, 2 * Math.PI); ctx.fill(); }
    const k = Math.max(0, Math.min(net.length - 1, idx - i0));
    if (net.length) {
      ctx.beginPath(); ctx.arc(x(net[k]), y(outs[neuron][i0 + k]), 5, 0, 2 * Math.PI);
      ctx.fillStyle = theme.text; ctx.fill(); ctx.strokeStyle = theme.surface; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif';
    ctx.translate(10, PPAD.t); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillText(`${name} output`, 0, 0);
    ctx.restore();
  }, [range, curve, fold, net, outs, neuron, i0, idx, color, name, theme]);
  return (
    <div style={{ marginTop: 8 }}>
      <div ref={boxRef} className="canvas-box">
        <canvas ref={canvasRef} role="img" aria-label={`${name}: output against net input, over its steady-state curve`} />
      </div>
      <p className="small muted" style={{ margin: '4px 0 0' }}>
        Gray curve: the output {name} would settle to if its net input (everything it receives except from itself) were held constant at that value (dashed: unstable, so it never settles there).
        Colored dots: what {name} really did, one for each time step, so where they crowd together it is changing slowly.
        {fold ? <> The curve folds between inputs <span className="num">{fmt(fold[0], 2)}</span> and <span className="num">{fmt(fold[1], 2)}</span>: at a constant input between them {name} can rest either on or off, depending on where it was; at any other input it has only one resting output.</>
          : <> The curve has no fold: {name} has exactly one steady output for each constant input.</>}
      </p>
    </div>
  );
}
