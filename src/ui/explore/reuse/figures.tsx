// Figures for "One network, three jobs": a feed-forward network that swings up a pendulum, balances a pole and walks on one
// leg, and which of its ten hidden units each task needs (src/sim/analysis/reuse.ts; after Benson, Candadai & Izquierdo 2020).

import { useMemo, useRef, useState, type ReactNode } from 'react';
import { N_HIDDEN, REUSE_TASKS, type ReuseTask } from '../../../sim/agents/minimal/reuse';
import { agreement, CLAMPS, guessFrom, NEEDED, noneNeeded, reuseCounts, shareLeft, SWEEP, tasksNeeding, type Clamp, type ReuseTable, type ReuseTrial } from '../../../sim/analysis/reuse';
import data from '../../../sim/analysis/reuseData.json';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear } from '../../plot';
import { useTheme, withAlpha, type Theme } from '../../theme';
import { PAD, polyline } from '../ctrnn/draw';
import { reducedMotion, useFrameLoop, useVisible } from '../useLive';
import { Figure, Goal } from '../widgets';

const TABLES = data as unknown as ReuseTable[];
const T0 = TABLES[0];
const TASK_NAME: Record<ReuseTask, string> = { pendulum: 'Pendulum', pole: 'Cart and pole', leg: 'Leg' };
const taskColor = (theme: Theme, ti: number) => theme.series[[1, 0, 2][ti]];
const CLAMP_NAME: Record<Clamp, string> = { zero: 'at zero', mean: 'at its mean', kindest: 'at the kindest value', harshest: 'at the harshest value' };
const UNITS = Array.from({ length: N_HIDDEN }, (_, u) => u);
const LOG_TOP = Math.log1p(Math.max(...T0.top));
const ZERO_LEFT = shareLeft(T0, 'zero'), ZERO_NEEDS = tasksNeeding(ZERO_LEFT);
const KIND_NEEDS = tasksNeeding(shareLeft(T0, 'kindest')), HARSH_NEEDS = tasksNeeding(shareLeft(T0, 'harshest'));

// ------------------------------------------------------------------ the three bodies

function drawBody(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, tr: ReuseTrial, k: number) {
  const ground = h - 26, cx = w / 2;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const a = tr.angle[k], x = tr.x[k];
  if (tr.task === 'pendulum') {
    // Angle 0 is upright
    const L = Math.min(w, h) * 0.36, py = h / 2 + 4;
    ctx.strokeStyle = theme.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, py, L, 0, 2 * Math.PI); ctx.stroke();
    ctx.strokeStyle = theme.text; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx, py); ctx.lineTo(cx + L * Math.sin(a), py - L * Math.cos(a)); ctx.stroke();
    ctx.fillStyle = theme.text; ctx.beginPath(); ctx.arc(cx + L * Math.sin(a), py - L * Math.cos(a), 6, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = theme.text2; ctx.beginPath(); ctx.arc(cx, py, 3.5, 0, 2 * Math.PI); ctx.fill();
    return;
  }
  ctx.strokeStyle = theme.axis; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(8, ground); ctx.lineTo(w - 8, ground); ctx.stroke();
  if (tr.task === 'pole') {
    const sx = (w - 60) / 4.8, px = cx + x * sx, L = h * 0.5, fallen = tr.foot[k] === 1;
    ctx.strokeStyle = theme.grid; ctx.lineWidth = 1; for (const e of [-2.4, 2.4]) { ctx.beginPath(); ctx.moveTo(cx + e * sx, ground - 30); ctx.lineTo(cx + e * sx, ground); ctx.stroke(); }
    ctx.fillStyle = theme.text2; ctx.fillRect(px - 20, ground - 16, 40, 12);
    ctx.beginPath(); ctx.arc(px - 12, ground - 3, 3, 0, 2 * Math.PI); ctx.arc(px + 12, ground - 3, 3, 0, 2 * Math.PI); ctx.fill();
    // The pole's lean is drawn four times as large as it is, or a falling pole (12 degrees) would look upright
    const lean = Math.max(-1.4, Math.min(1.4, 4 * a));
    ctx.strokeStyle = fallen ? theme.series[7] : theme.text; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(px, ground - 16); ctx.lineTo(px + L * Math.sin(lean), ground - 16 - L * Math.cos(lean)); ctx.stroke();
    return;
  }
  // The leg: the body stays in the middle and the ground moves under it
  const s = (h - 60) / 30, hipY = ground - 15 * s, down = tr.foot[k] === 1;
  ctx.strokeStyle = theme.grid; ctx.lineWidth = 1.5;
  for (let m = Math.floor((x - w / 2 / s) / 10) * 10; m < x + w / 2 / s; m += 10) { const gx = cx + (m - x) * s; ctx.beginPath(); ctx.moveTo(gx, ground); ctx.lineTo(gx, ground + 7); ctx.stroke(); }
  // A lifted foot is drawn a little higher than it is, so that it clears the ground
  const len = tr.reach[k] * s, fx = cx + len * Math.sin(a), fy = hipY + len * Math.cos(a) - (down ? 0 : 5);
  ctx.strokeStyle = theme.text; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx, hipY); ctx.lineTo(fx, Math.min(fy, ground)); ctx.stroke();
  ctx.fillStyle = theme.text2; ctx.beginPath(); ctx.roundRect(cx - 26, hipY - 16, 52, 18, 6); ctx.fill();
  ctx.beginPath(); ctx.arc(fx, Math.min(fy, ground), 4.5, 0, 2 * Math.PI); ctx.fillStyle = down ? theme.text : theme.surface; ctx.fill(); ctx.strokeStyle = theme.text; ctx.lineWidth = 2; ctx.stroke();
}

function BodyPanel({ ti, unit, clock }: { ti: number; unit: number; clock: number }) {
  const theme = useTheme();
  const task = REUSE_TASKS[ti];
  const job = useJob('reuse.trial', useMemo(() => ({ net: 0, task, unit }), [task, unit]));
  const whole = useJob('reuse.trial', useMemo(() => ({ net: 0, task, unit: -1 }), [task])).value;
  const tr = job.value;
  // Each trial plays in about five seconds, then holds its last frame for one
  const n = tr ? tr.angle.length : 1, k = Math.min(n - 1, Math.floor((clock % 6) / 5 * n));
  const { boxRef, canvasRef } = useCanvas(190, (ctx, w, h) => {
    ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
    if (!tr) { ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.fillText('computing…', 10, 18); return; }
    drawBody(ctx, theme, w, h, tr, k);
    // The ten hidden units now, each scaled by its own greatest activity
    const cw = Math.min(16, (w - 20) / N_HIDDEN), x0 = (w - cw * N_HIDDEN) / 2;
    for (let u = 0; u < N_HIDDEN; u++) {
      // One compressed scale for all ten: the busiest unit is hundreds of times more active than the quietest
      ctx.fillStyle = withAlpha(taskColor(theme, ti), Math.min(1, Math.log1p(Math.max(0, tr.hidden[k][u])) / LOG_TOP));
      ctx.fillRect(x0 + u * cw + 1, h - 13, cw - 2, 9);
      ctx.strokeStyle = u === unit ? theme.text : theme.grid; ctx.lineWidth = u === unit ? 1.5 : 1; ctx.strokeRect(x0 + u * cw + 1, h - 13, cw - 2, 9);
    }
  }, [tr, k, theme, unit, ti]);
  const share = tr && whole && whole.score > 0 ? Math.max(0, tr.score) / whole.score : null;
  return (
    <div>
      <h3 className="xp-panel-title">{TASK_NAME[task]}</h3>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`${TASK_NAME[task]}: one trial played back, with the activity of the ten hidden units along the bottom`} /></div>
      <div className="xp-panel-caption"><span className="xp-readout" aria-live="polite">
        {tr ? <>score <b>{Math.max(0, tr.score).toFixed(2)}</b>{unit >= 0 && share !== null && <> ({(100 * share).toFixed(0)}% of unharmed)</>}</> : 'computing…'}
      </span></div>
    </div>
  );
}

function useClock(box: React.RefObject<HTMLElement | null>): number {
  const visible = useVisible(box);
  const [clock, setClock] = useState(() => (reducedMotion() ? 4.99 : 0));
  useFrameLoop(visible && !reducedMotion(), 1, 0.03, (T) => setClock((c) => c + T));
  return clock;
}

const damage = (theme: Theme, share: number) => withAlpha(theme.series[7], Math.max(0.04, Math.min(1, 1 - share)) * 0.85);

/** Units across, tasks down; each cell shaded by how much of the task's score is lost, with a dot where the task needs the unit. */
function Matrix({ left, marks, pick, picked, label }: { left: number[][] | null; marks: boolean[][]; pick?: (u: number) => void; picked?: number; label: string }) {
  const theme = useTheme();
  return (
    <div className="xr-matrix" role="group" aria-label={label}>
      <span />
      {UNITS.map((u) => pick
        ? <button key={u} className="xr-unit" aria-pressed={picked === u} onClick={() => pick(u)} aria-label={`unit ${u + 1}`}>{u + 1}</button>
        : <span key={u} className="xr-unit">{u + 1}</span>)}
      {REUSE_TASKS.map((t, ti) => [
        <span key={t} className="xr-task" style={{ color: taskColor(theme, ti) }}>{TASK_NAME[t]}</span>,
        ...UNITS.map((u) => (
          <span key={`${t}${u}`} className="xr-cell" title={`unit ${u + 1}, ${TASK_NAME[t].toLowerCase()}${left ? `: ${(100 * Math.max(0, left[u][ti])).toFixed(0)}% of the score left` : ''}`}
            style={{ background: left ? damage(theme, left[u][ti]) : theme.surface2, outline: picked === u ? `1.5px solid ${theme.text}` : undefined }}>{marks[u][ti] ? '●' : ''}</span>
        )),
      ])}
    </div>
  );
}

const needs = (left: number[][]) => left.map((u) => u.map((s) => s < NEEDED));

export function TasksFigure() {
  const box = useRef<HTMLDivElement>(null);
  const clock = useClock(box);
  return (
    <Figure wide caption="One network doing each of its three jobs. Along the bottom of each panel are its ten hidden units, the same ten in every panel, shaded by how active each is at that moment (on a compressed scale: the busiest is hundreds of times more active than the quietest). The pole’s lean is drawn four times as large as it is.">
      <div ref={box} className="xp-fig-grid three">{REUSE_TASKS.map((t, ti) => <BodyPanel key={t} ti={ti} unit={-1} clock={clock} />)}</div>
    </Figure>
  );
}

export function SilenceFigure() {
  const box = useRef<HTMLDivElement>(null);
  const clock = useClock(box);
  const [unit, setUnit] = useState(-1);
  const [seen, setSeen] = useState({ all: false, none: false });
  const left = ZERO_LEFT, n = ZERO_NEEDS;
  const pick = (u: number) => { setUnit(u); if (n[u] === 3) setSeen((s) => ({ ...s, all: true })); if (n[u] === 0) setSeen((s) => ({ ...s, none: true })); };
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span>
          Silence a unit by choosing its number above the grid. <button className="btn small" aria-pressed={unit < 0} onClick={() => setUnit(-1)}>None silenced</button>
        </span>
        <span>Each cell of the grid is one unit in one task, shaded by how much of the task’s score is lost when the unit is held at zero. A dot marks a task that needs the unit: less than 85% of its score is left.</span>
        {unit >= 0 && <span className="xp-readout" aria-live="polite">Unit <b>{unit + 1}</b> is needed by <b>{n[unit] === 0 ? 'none' : n[unit] === 3 ? 'all three' : n[unit]}</b> of the tasks.</span>}
      </div>}>
        <h3 className="xp-panel-title">Held at zero</h3>
        <Matrix left={left} marks={needs(left)} pick={pick} picked={unit} label="For each unit and task, how much of the task’s score is lost with the unit held at zero" />
        <div ref={box} className="xp-fig-grid three" style={{ marginTop: 14 }}>{REUSE_TASKS.map((t, ti) => <BodyPanel key={t} ti={ti} unit={unit} clock={clock} />)}</div>
      </Figure>
      <Goal done={seen.all} hint="Look for a column with three dots.">Silence a unit that all three tasks need.</Goal>
      <Goal done={seen.none} hint="Look for a column with no dots.">Silence one that none of them needs.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ clamped at what value

export function ClampFigure() {
  const theme = useTheme();
  const [unit, setUnit] = useState(2);
  const [found, setFound] = useState(false);
  const kind = KIND_NEEDS, harsh = HARSH_NEEDS;
  const pick = (u: number) => { setUnit(u); if (kind[u] === 3 && harsh[u] === 3) setFound(true); };
  const top = T0.top[unit];
  const { boxRef, canvasRef } = useCanvas(240, (ctx, w, h) => {
    const x = linear(0, top, PAD.l, w - PAD.r), y = linear(0, 1.1, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.25, 0.5, 0.75, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, [0, top / 2, top].map((v) => Number(v.toPrecision(2))), theme.axis, theme.muted, 'value the unit is held at');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.translate(11, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('share of score left', 0, 0); ctx.restore();
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(PAD.l, y(NEEDED)); ctx.lineTo(w - PAD.r, y(NEEDED)); ctx.stroke(); ctx.setLineDash([]);
    ctx.lineJoin = 'round';
    for (let ti = 0; ti < 3; ti++) {
      const pts = T0.share[unit].map((v, k): [number, number] => [x((top * k) / (SWEEP - 1)), y(Math.max(0, Math.min(1.1, v[ti])))]);
      ctx.strokeStyle = taskColor(theme, ti); ctx.lineWidth = 2.5; polyline(ctx, pts); ctx.stroke();
      // Where the unit sits on average during this task
      ctx.beginPath(); ctx.arc(x(T0.mean[unit][ti]), y(Math.max(0, Math.min(1.1, T0.atMean[unit][ti]))), 4.5, 0, 2 * Math.PI); ctx.fillStyle = taskColor(theme, ti); ctx.fill(); ctx.strokeStyle = theme.surface; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }, [unit, theme, top]);
  const rows = CLAMPS.map((c) => ({ c, n: reuseCounts(shareLeft(T0, c)), here: tasksNeeding(shareLeft(T0, c))[unit] }));
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>Unit: {UNITS.map((u) => <span key={u}><button className="btn small" aria-pressed={unit === u} onClick={() => pick(u)}>{u + 1}</button>{' '}</span>)}</span>
        <span className="xp-legend">{REUSE_TASKS.map((t, ti) => <span key={t}><i style={{ background: taskColor(theme, ti) }} />{TASK_NAME[t].toLowerCase()}</span>)}</span>
        <span>Each curve is one task’s score, as a share of the unharmed score, with the unit held at each value from zero to the most it ever reaches. The dot on each curve is the unit’s mean activity in that task. Below the dashed line the task counts as needing the unit.</span>
      </div>}>
        <h3 className="xp-panel-title">Unit {unit + 1} held at each value</h3>
        <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Each task’s score with unit ${unit + 1} held at each value from zero to its greatest activity`} /></div>
        <h3 className="xp-panel-title" style={{ marginTop: 14 }}>The same network, four ways of holding</h3>
        <table className="xr-table">
          <thead><tr><th>A unit is held…</th><th>tasks needing unit {unit + 1}</th><th>units no task needs</th><th>needed by one</th><th>needed by two or three</th></tr></thead>
          <tbody>{rows.map(({ c, n, here }) => <tr key={c}><td>{CLAMP_NAME[c]}</td><td><b>{here}</b></td><td>{n.idle}</td><td>{n.special}</td><td><b>{n.reused}</b></td></tr>)}</tbody>
        </table>
      </Figure>
      <Goal done={found} hint="Its curves stay under the dashed line all the way across.">Find a unit that all three tasks need whatever value it is held at.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ guessing from activity

export function GuessFigure() {
  const [clamp, setClamp] = useState<Clamp>('kindest');
  const left = useMemo(() => shareLeft(T0, clamp), [clamp]);
  const scaled = (m: number[][]) => m.map((u) => { const top = Math.max(...u); return u.map((v) => (top > 0 ? 1 - v / top : 1)); });
  const guesses: [string, number[][], ReactNode][] = [
    ['How much its activity varies', T0.variance, 'Variance of the unit’s activity during the task.'],
    ['How much its activity tells about the input', T0.entropy, 'Mutual information between the task’s inputs and the unit’s activity, which in a network with no state is the entropy of the activity.'],
  ];
  return (
    <Figure wide caption={<div className="xf-cap">
      <span className="xp-readout" aria-live="polite">Guessing that no task needs any unit would agree with the test on <b>{noneNeeded(left)}</b> of 30 cells.</span>
      <span>The test to guess: a unit held {CLAMPS.map((c) => <span key={c}><button className="btn small" aria-pressed={clamp === c} onClick={() => setClamp(c)}>{CLAMP_NAME[c]}</button>{' '}</span>)}</span>
      <span>In the test’s grid, shading is the score lost and a dot marks a task that needs the unit. In the two guesses, shading is the measure, scaled by the unit’s largest over the three tasks, and a dot marks a guess that the task needs the unit (more than 15% of that largest).</span>
    </div>}>
      <div className="xp-fig-grid three">
        <div>
          <h3 className="xp-panel-title">The test: silence and see</h3>
          <Matrix left={left} marks={needs(left)} label={`For each unit and task, the score lost with the unit held ${CLAMP_NAME[clamp]}`} />
        </div>
        {guesses.map(([title, m, note]) => {
          const g = guessFrom(m);
          return (
            <div key={title}>
              <h3 className="xp-panel-title">{title}</h3>
              <Matrix left={scaled(m)} marks={g} label={title} />
              <div className="xp-panel-caption"><span>{note}</span><span className="xp-readout" aria-live="polite">Agrees with the test on <b>{agreement(g, left)}</b> of 30 cells.</span></div>
            </div>
          );
        })}
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ many networks

export function ManyFigure() {
  const theme = useTheme();
  const [clamp, setClamp] = useState<Clamp>('kindest');
  const counts = useMemo(() => TABLES.map((t) => reuseCounts(shareLeft(t, clamp))), [clamp]);
  const mean = counts.reduce((s, c) => s + c.reused, 0) / counts.length;
  const parts: [keyof (typeof counts)[0], string, string][] = [['reused', 'needed by two or three tasks', theme.series[6]], ['special', 'needed by one', theme.series[3]], ['idle', 'needed by none', theme.grid]];
  return (
    <Figure caption={<div className="xf-cap">
      <span>A unit is held {CLAMPS.map((c) => <span key={c}><button className="btn small" aria-pressed={clamp === c} onClick={() => setClamp(c)}>{CLAMP_NAME[c]}</button>{' '}</span>)}</span>
      <span className="xp-legend">{parts.map(([k, label, color]) => <span key={k}><i style={{ background: k === 'idle' ? color : withAlpha(color, 0.6), height: 10, width: 10 }} />{label}</span>)}</span>
      <span className="xp-readout" aria-live="polite">On average <b>{mean.toFixed(1)}</b> of the ten units are needed by two or three tasks.</span>
    </div>}>
      <h3 className="xp-panel-title">Nine evolved networks</h3>
      <div className="xr-bars" role="img" aria-label={`For each of nine networks, how many of its ten hidden units are needed by two or three tasks, by one, and by none, with units held ${CLAMP_NAME[clamp]}`}>
        {counts.map((c, k) => (
          <div key={k} className="xr-bar" title={`network ${k + 1}: ${c.reused} needed by two or three tasks, ${c.special} by one, ${c.idle} by none`}>
            {parts.map(([key, , color]) => <span key={key} style={{ flexGrow: c[key], background: key === 'idle' ? color : withAlpha(color, 0.6) }}>{c[key] > 0 ? c[key] : ''}</span>)}
          </div>
        ))}
      </div>
      <div className="xp-panel-caption"><span>One bar for each network, its ten hidden units sorted into three kinds.</span></div>
    </Figure>
  );
}
