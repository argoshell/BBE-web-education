// Figures for the second half of "Rhythms that homeostasis makes and mends": a three-neuron rhythm like the crab's
// pyloric one on the plane of two biases, its recovery by plasticity, and which activity targets bring it back.

import { useMemo, useState } from 'react';
import {
  LIMIT, outputsOf, PYLORIC, rhythmOf, STARTS, withBiases, type Kind, type Plane, type Rhythm, type Trio,
} from '../../../sim/analysis/homeorhythm';
import { TRIOS } from '../../../sim/analysis/homeorhythmTrios';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, fillCell, linear } from '../../plot';
import { useTheme, type Theme } from '../../theme';
import { usePlayer } from '../usePlayer';
import { Figure, Goal, Pending, Scrub } from '../widgets';
import { yLabel } from './draw';

const NEURONS = ['LP', 'PY', 'PD'];
const KINDS = ['no neuron bursts', 'only some neurons burst', 'all burst, in another order', 'LP, PY, PD: the stomach’s order'];
const kindColors = (theme: Theme) => [theme.surface2, theme.axis, theme.muted, theme.series[6]];
const PAD = { l: 42, r: 8, t: 8, b: 36 };

/** The plane of LP's and PD's biases, with recoveries drawn over it. */
function PlaneMap({ plane, marked, paths, at, onPick, label }: {
  plane: Plane; marked?: (k: number) => boolean; paths?: { path: [number, number][]; ok?: boolean }[]; at?: [number, number]; onPick?: (lp: number, pd: number) => void; label: string;
}) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas((w) => Math.min(380, w - PAD.l - PAD.r) + PAD.t + PAD.b, (ctx, _w, h) => {
    const s = h - PAD.t - PAD.b, x = linear(-LIMIT, LIMIT, PAD.l, PAD.l + s), y = linear(-LIMIT, LIMIT, PAD.t + s, PAD.t), n = plane.n, d = (2 * LIMIT) / n, colors = kindColors(theme);
    const cell = (i: number, j: number) => fillCell(ctx, x(-LIMIT + i * d), y(-LIMIT + (j + 1) * d), x(-LIMIT + (i + 1) * d), y(-LIMIT + j * d));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { ctx.fillStyle = colors[plane.kind[j * n + i]]; cell(i, j); }
    if (marked) { ctx.fillStyle = theme.series[3]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (marked(j * n + i)) cell(i, j); }
    drawXAxis(ctx, x, PAD.t + s, PAD.l, PAD.l + s, [-16, -8, 0, 8, 16], theme.axis, theme.muted, 'bias of LP');
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of [-16, -8, 0, 8, 16]) ctx.fillText(String(v), PAD.l - 5, y(v));
    yLabel(ctx, 'bias of PD', PAD.t + s / 2, theme.muted);
    const dot = (p: [number, number], r: number, fill: string, stroke: string) => { ctx.beginPath(); ctx.arc(x(p[0]), y(p[1]), r, 0, 2 * Math.PI); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke(); };
    for (const { path } of paths ?? []) {
      for (const [color, width] of [[theme.surface, 3.5], [theme.text, 1.4]] as const) {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.beginPath();
        path.forEach((p, k) => (k ? ctx.lineTo(x(p[0]), y(p[1])) : ctx.moveTo(x(p[0]), y(p[1])))); ctx.stroke();
      }
      dot(path[0], 2.5, theme.surface, theme.text);
    }
    for (const { path, ok } of paths ?? []) if (ok !== undefined) dot(path[path.length - 1], 5, ok ? theme.text : theme.surface, ok ? theme.surface : theme.text);
    if (at) dot(at, 7, theme.text, theme.surface);
  }, [plane, marked, paths, at, theme]);
  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), s = r.height - PAD.t - PAD.b, snap = (v: number) => Math.round(Math.max(-LIMIT, Math.min(LIMIT, v)) * 2) / 2;
    onPick?.(snap(-LIMIT + ((e.clientX - r.left - PAD.l) / s) * 2 * LIMIT), snap(LIMIT - ((e.clientY - r.top - PAD.t) / s) * 2 * LIMIT));
  };
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label={label} style={onPick ? { cursor: 'crosshair', touchAction: 'pan-y' } : undefined}
        onPointerDown={onPick && ((e) => { if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId); pick(e); })} onPointerMove={onPick && ((e) => { if (e.pointerType === 'mouse' && e.buttons) pick(e); })} />
    </div>
  );
}

const KindKey = () => (
  <span className="xrh-kinds">{([3, 2, 1, 0] as Kind[]).map((k) => <span key={k} className="xrh-key"><i className={`xrh-kind k${k}`} />{KINDS[k]}</span>)}</span>
);

/** The three outputs over a few cycles, one row each, with the bursts (outputs above a half) shaded. */
function Bursts({ trio, label }: { trio: Trio; label: string }) {
  const theme = useTheme();
  const T = 12, trace = useMemo(() => outputsOf(trio, T), [trio]);
  const { boxRef, canvasRef } = useCanvas(236, (ctx, w, h) => {
    const L = 34, R = w - 8, rowH = (h - 34) / 3, x = linear(0, T, L, R);
    trace.o.forEach((o, i) => {
      const top = i * rowH + 4, y = linear(0, 1, top + rowH - 8, top);
      ctx.fillStyle = theme.surface2; ctx.fillRect(L, top, R - L, rowH - 8);
      ctx.fillStyle = theme.series[i]; ctx.globalAlpha = 0.28;
      for (let k = 0, from = -1; k <= o.length; k++) { const up = k < o.length && o[k] > 0.5; if (up && from < 0) from = k; if (!up && from >= 0) { ctx.fillRect(x(trace.t[from]), top, x(trace.t[Math.min(k, o.length - 1)]) - x(trace.t[from]), rowH - 8); from = -1; } }
      ctx.globalAlpha = 1; ctx.strokeStyle = theme.series[i]; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
      o.forEach((v, k) => (k ? ctx.lineTo(x(trace.t[k]), y(v)) : ctx.moveTo(x(trace.t[k]), y(v)))); ctx.stroke();
      ctx.fillStyle = theme.text2; ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(NEURONS[i], L - 6, top + (rowH - 8) / 2);
    });
    drawXAxis(ctx, x, h - 30, L, R, [0, 3, 6, 9, 12], theme.axis, theme.muted, 'time (s)');
  }, [trace, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={label} /></div>;
}

const RULES = ['LP starts while the others are silent', 'PY starts before LP ends', 'LP ends before PY does'];
function Rules({ rhythm }: { rhythm: Rhythm }) {
  return (
    <ul className="xrh-rules">
      {RULES.map((r, i) => <li key={r} className={rhythm.rules ? (rhythm.rules[i] ? 'ok' : 'no') : ''}><span aria-hidden="true">{rhythm.rules ? (rhythm.rules[i] ? '✓' : '✗') : '–'}</span> {r}{rhythm.rules && <span className="visually-hidden">{rhythm.rules[i] ? ': yes' : ': no'}</span>}</li>)}
    </ul>
  );
}

// ------------------------------------------------------------------ 4. the rhythm, and knocking it off

export function OrderFigure() {
  const { trio, plane } = TRIOS[0];
  const [at, setAt] = useState<[number, number]>([trio.biases[0], trio.biases[2]]);
  const [seen, setSeen] = useState(false);
  const c = useMemo(() => withBiases(trio, at[0], at[1]), [trio, at]);
  const r = useMemo(() => rhythmOf(c), [c]);
  const go = (lp: number, pd: number) => { setAt([lp, pd]); if (rhythmOf(withBiases(trio, lp, pd)).kind === 2) setSeen(true); };
  return (
    <>
      <Figure wide caption={<div className="xf-cap"><span>One evolved circuit. Everything but the two biases stays as evolved. <KindKey /></span></div>}>
        <div className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">Every pair of biases</h3>
            <PlaneMap plane={plane} at={at} onPick={go} label="What the circuit does for every pair of biases of LP and PD" />
            <div className="xp-panel-caption">
              <span>Click the map to change the bias of LP, now <Scrub value={at[0]} min={-LIMIT} max={LIMIT} step={0.5} digits={1} label="bias of LP" onChange={(v) => go(v, at[1])} />, and
              of PD, <Scrub value={at[1]} min={-LIMIT} max={LIMIT} step={0.5} digits={1} label="bias of PD" onChange={(v) => go(at[0], v)} />.</span>
              <button className="btn small" onClick={() => setAt([trio.biases[0], trio.biases[2]])}>Back to the evolved biases</button>
            </div>
          </div>
          <div>
            <h3 className="xp-panel-title">The three neurons</h3>
            <Bursts trio={c} label={`Outputs of LP, PY and PD: ${KINDS[r.kind]}`} />
            <div className="xp-panel-caption"><span className="xp-readout" aria-live="polite"><b>{KINDS[r.kind][0].toUpperCase() + KINDS[r.kind].slice(1)}</b>.</span><Rules rhythm={r} /></div>
          </div>
        </div>
      </Figure>
      <Goal done={seen} hint="Look for the strongest gray, next to the purple.">Find biases for which all three neurons burst, but in the wrong order.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ 5. one recovery

const EVERY = 100, SPAN = 10000;

export function RecoverFigure() {
  const { trio, plane, targets } = TRIOS[0];
  const [from, setFrom] = useState<[number, number]>([10, 10]);
  const job = useJob('hr.recover', useMemo(() => ({ trio, from, targets, T: SPAN, every: EVERY }), [trio, from, targets]));
  const value = job.pending ? undefined : job.value, last = SPAN / EVERY;
  const player = usePlayer(last, 45);
  const k = value ? player.frame : 0, here = value ? value.path[k] : from;
  const c = useMemo(() => withBiases(trio, here[0], here[1]), [trio, here]);
  const r = useMemo(() => rhythmOf(c), [c]);
  const paths = useMemo(() => (value ? [{ path: value.path.slice(0, k + 1) }] : []), [value, k]);
  return (
    <Figure wide caption={<div className="xf-cap"><span>
      LP and PD adjust their own biases, slowly, until their average outputs reach {targets.lp.toFixed(2)} and {targets.pd.toFixed(2)}. <KindKey /></span></div>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The way back</h3>
          <PlaneMap plane={plane} paths={paths} at={here} onPick={(a, b) => { setFrom([a, b]); player.reset(); }} label="The path of the two biases as the neurons regulate them" />
          <div className="xp-panel-caption">
            <span className="xp-controls">
              <button className="btn small" disabled={!value} onClick={player.toggle}>{player.playing ? '❚❚ Pause' : '▶ Play'}</button>
              <span>Knocked to {from[0]}, {from[1]}. Click the map to knock it somewhere else.</span>
            </span>
            <label className="xf-slider xrh-time"><span>after {((k * EVERY) / 3600).toFixed(1)} hours</span>
              <input type="range" min={0} max={last} value={k} disabled={!value} aria-label="Time since the plasticity was switched on" onChange={(e) => player.seek(Number(e.target.value))} /></label>
          </div>
        </div>
        <div>
          <h3 className="xp-panel-title">The three neurons at that moment</h3>
          <Bursts trio={c} label={`Outputs of LP, PY and PD: ${KINDS[r.kind]}`} />
          <div className="xp-panel-caption"><span className="xp-readout" aria-live="polite">Average output of LP <b>{r.avg[0].toFixed(2)}</b>, of PD <b>{r.avg[2].toFixed(2)}</b>.</span><Rules rhythm={r} /></div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 6. targets

const NEAR = 0.02;

/** Average outputs of LP and PD at every pair of biases: the target is picked among them. */
function Averages({ plane, target, onPick }: { plane: Plane; target: { lp: number; pd: number }; onPick: (lp: number, pd: number) => void }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas((w) => Math.min(380, w - PAD.l - PAD.r) + PAD.t + PAD.b, (ctx, _w, h) => {
    const s = h - PAD.t - PAD.b, x = linear(0, 1, PAD.l, PAD.l + s), y = linear(0, 1, PAD.t + s, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, s, s);
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, s, s); ctx.clip();
    // The stomach's order first and larger, the rest on top as small dots, so that a mixed patch looks mixed
    for (const right of [true, false]) for (let k = 0; k < plane.kind.length; k++) {
      if ((plane.kind[k] === PYLORIC) !== right) continue;
      ctx.fillStyle = right ? theme.series[6] : theme.text2; const r = right ? 4 : 1.5;
      ctx.beginPath(); ctx.arc(x(plane.lp[k]), y(plane.pd[k]), r, 0, 2 * Math.PI); ctx.fill();
    }
    ctx.restore();
    drawXAxis(ctx, x, PAD.t + s, PAD.l, PAD.l + s, [0, 0.25, 0.5, 0.75, 1], theme.axis, theme.muted, 'average output of LP');
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of [0, 0.25, 0.5, 0.75, 1]) ctx.fillText(String(v), PAD.l - 5, y(v));
    yLabel(ctx, 'average output of PD', PAD.t + s / 2, theme.muted);
    ctx.strokeStyle = theme.series[3]; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x(target.lp), y(target.pd), 9, 0, 2 * Math.PI); ctx.stroke();
    ctx.fillStyle = theme.series[3]; ctx.beginPath(); ctx.arc(x(target.lp), y(target.pd), 2.5, 0, 2 * Math.PI); ctx.fill();
  }, [plane, target, theme]);
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label="Average outputs of LP and PD for every pair of biases, and the target" style={{ cursor: 'crosshair', touchAction: 'pan-y' }} onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect(), s = r.height - PAD.t - PAD.b, clip = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
        onPick(clip((e.clientX - r.left - PAD.l) / s), clip(1 - (e.clientY - r.top - PAD.t) / s));
      }} />
    </div>
  );
}

export function TargetsFigure() {
  const [i, setI] = useState(0);
  const { trio, plane } = TRIOS[i];
  const [target, setTarget] = useState({ lp: 0.6, pd: 0.6 });
  const [best, setBest] = useState([0, 0, 0]);
  const args = useMemo(() => ({ trio, targets: target }), [trio, target]);
  const job = useJob('hr.recoverAll', args, { onResult: (r, a) => {
    const which = TRIOS.findIndex((t) => t.trio === a.trio), back = r.filter((q) => q.end.kind === PYLORIC).length;
    if (which >= 0) setBest((b) => b.map((v, q) => (q === which ? Math.max(v, back) : v)));
  } });
  const value = job.pending ? undefined : job.value;
  const back = value?.filter((r) => r.end.kind === PYLORIC).length;
  const paths = useMemo(() => value?.map((r) => ({ path: r.path, ok: r.end.kind === PYLORIC })), [value]);
  const marked = useMemo(() => (k: number) => Math.abs(plane.lp[k] - target.lp) <= NEAR && Math.abs(plane.pd[k] - target.pd) <= NEAR, [plane, target]);
  const set = (lp: number, pd: number) => setTarget({ lp, pd });
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span className="xp-controls" role="group" aria-label="Circuit">{TRIOS.map((t, k) => <button key={t.seed} className="btn small" aria-pressed={k === i} onClick={() => setI(k)}>Circuit {k + 1}</button>)}</span>
        <span className="xp-readout" aria-live="polite">{back === undefined ? 'Recovering from nine knocks…' : <>The rhythm came back after <b>{back}</b> of {STARTS.length} knocks.</>}</span>
      </div>}>
        <div className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">Averages the circuit can have</h3>
            <Averages plane={plane} target={target} onPick={set} />
            <div className="xp-panel-caption"><span>One dot for each pair of biases. <span className="xrh-key"><i className="xrh-kind k3" />in the stomach’s order</span> <span className="xrh-key"><i className="xrh-dot" style={{ background: 'var(--text-secondary)' }} />anything else</span> Click to set the targets (the ring): an average of <Scrub value={target.lp} min={0} max={1} step={0.01} digits={2} label="target for LP" onChange={(v) => set(v, target.pd)} /> for LP and <Scrub value={target.pd} min={0} max={1} step={0.01} digits={2} label="target for PD" onChange={(v) => set(target.lp, v)} /> for PD.</span></div>
          </div>
          <div>
            <h3 className="xp-panel-title">Nine recoveries</h3>
            <PlaneMap plane={plane} marked={marked} paths={paths} label={`Paths of the biases from nine starts${back === undefined ? '' : `; ${back} end in the stomach’s order`}`} />
            <div className="xp-panel-caption"><span>Each line starts where the biases were knocked to. It ends in a filled dot if the rhythm is back, and in an open one if not. <span className="xrh-key"><i className="xrh-kind on" />biases whose averages meet both targets</span></span>{job.error && <Pending job={job} height={40} />}</div>
          </div>
        </div>
      </Figure>
      <Goal done={best[0] === STARTS.length} hint="Put the ring where there is purple and no gray, away from its edges.">Choose targets that bring circuit 1 back after all nine knocks.</Goal>
      <Goal done={best[1] > 0 && best[1] < STARTS.length} hint="Every purple dot of circuit 2 has gray ones on it. Try the ring in the middle of the purple.">Bring circuit 2 back after some of the knocks.</Goal>
    </>
  );
}
